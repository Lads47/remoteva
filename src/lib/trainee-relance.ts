// Détection des stagiaires "bloqués" et tracking des relances automatiques.
//
// Un stagiaire est bloqué s'il est en statut `devis_envoye` OU
// `convention_envoyee` depuis plus de BLOCAGE_DAYS jours sans avancer.
//
// Anti-spam :
//   - Max MAX_RELANCES relances automatiques par stagiaire (toutes confondues)
//   - Min RELANCE_INTERVAL_DAYS jours entre 2 relances pour le même stagiaire
//
// Tracking : on enregistre chaque relance comme un TraineeEvent de type
// `relance_blocage_envoyee`. Le cron lit ces events pour décider de relancer
// ou pas. Pas de nouvelle colonne sur Trainee (TraineeEvent suffit).

import prisma from "./db";

export const BLOCAGE_DAYS = 14;
const RELANCE_INTERVAL_DAYS = 7;
export const MAX_RELANCES = 2;
const TRAINEE_EVENT_TYPE = "relance_blocage_envoyee";

// Statuts "bloqués" — intermédiaires entre l'envoi d'un doc et son retour signé
const BLOCKED_STATUSES = ["devis_envoye", "convention_envoyee"] as const;
type BlockedStatus = (typeof BLOCKED_STATUSES)[number];

export interface TraineeDueForRelance {
  id: string;
  email: string;
  prenom: string;
  nom: string;
  status: BlockedStatus;
  sessionDateDebut: Date;
  formationNomLong: string;
  reminderNumber: 1 | 2;       // numéro de la prochaine relance à envoyer
  blockedOn: "devis" | "convention";
}

/**
 * Renvoie les stagiaires qui doivent recevoir une relance maintenant :
 *   - statut bloqué depuis >= 14j (basé sur updatedAt qui est mis à jour à
 *     chaque changement de statut, donc reflète "depuis quand au statut actuel")
 *   - 0 ou 1 relance déjà envoyée (pas 2)
 *   - dernière relance >= 7j (ou aucune)
 *   - session future (pas la peine de relancer si la session est passée)
 */
export async function findTraineesDueForRelance(): Promise<TraineeDueForRelance[]> {
  const now = new Date();
  const blocageThreshold = new Date(now.getTime() - BLOCAGE_DAYS * 24 * 3600 * 1000);
  const relanceThreshold = new Date(now.getTime() - RELANCE_INTERVAL_DAYS * 24 * 3600 * 1000);

  const trainees = await prisma.trainee.findMany({
    where: {
      status: { in: [...BLOCKED_STATUSES] },
      updatedAt: { lte: blocageThreshold },
      // Session encore à venir : pas de relance sur session déjà commencée
      session: { dateDebut: { gte: now } },
      isTest: false, // pas de relance auto pour les stagiaires de test
    },
    select: {
      id: true,
      email: true,
      prenom: true,
      nom: true,
      status: true,
      session: {
        select: { dateDebut: true, formation: { select: { nomLong: true } } },
      },
      events: {
        where: { type: TRAINEE_EVENT_TYPE },
        select: { createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const due: TraineeDueForRelance[] = [];
  for (const t of trainees) {
    const nbRelances = t.events.length;
    if (nbRelances >= MAX_RELANCES) continue;

    // Si une relance existe, vérifier le délai minimum depuis la dernière
    if (nbRelances > 0 && t.events[0].createdAt > relanceThreshold) continue;

    const status = t.status as BlockedStatus;
    if (!BLOCKED_STATUSES.includes(status)) continue;

    due.push({
      id: t.id,
      email: t.email,
      prenom: t.prenom,
      nom: t.nom,
      status,
      sessionDateDebut: t.session.dateDebut,
      formationNomLong: t.session.formation.nomLong,
      reminderNumber: (nbRelances + 1) as 1 | 2,
      blockedOn: status === "devis_envoye" ? "devis" : "convention",
    });
  }
  return due;
}

/**
 * Enregistre qu'une relance a été envoyée pour ce stagiaire. À appeler
 * après l'envoi mail OK pour éviter de spammer si le mail échoue.
 */
export async function recordRelanceSent(
  traineeId: string,
  status: BlockedStatus,
  reminderNumber: 1 | 2
): Promise<void> {
  await prisma.traineeEvent.create({
    data: {
      traineeId,
      type: TRAINEE_EVENT_TYPE,
      message: `Relance automatique #${reminderNumber} envoyée (statut: ${status})`,
      payload: JSON.stringify({ status, reminderNumber, automated: true }),
    },
  });
}

// === Liste des stagiaires bloqués (alerte du tableau de bord) ===

export type RelanceAutoEtat =
  | "en_cours"            // il reste une relance auto à envoyer
  | "terminee"            // MAX_RELANCES relances déjà envoyées : à relancer à la main
  | "session_commencee";  // session commencée : le cron ne relance plus

export interface BlockedTrainee {
  id: string;
  prenom: string;
  nom: string;
  status: BlockedStatus;
  depuis: string;          // ISO : dernier changement (updatedAt)
  joursBloque: number;
  sessionId: string;
  sessionCode: string;
  sessionDateDebut: string; // ISO
  formationNomLong: string;
  relancesEnvoyees: number;
  relanceAuto: RelanceAutoEtat;
}

/**
 * Stagiaires en statut intermédiaire depuis au moins BLOCAGE_DAYS jours, avec
 * leur session et l'état des relances automatiques, triés par date de début
 * de session (le plus urgent d'abord). Même périmètre que le compteur du
 * tableau de bord : toutes sessions, hors stagiaires de test.
 */
export async function listBlockedTrainees(now: Date = new Date()): Promise<BlockedTrainee[]> {
  const blocageThreshold = new Date(now.getTime() - BLOCAGE_DAYS * 24 * 3600 * 1000);
  const trainees = await prisma.trainee.findMany({
    where: {
      status: { in: [...BLOCKED_STATUSES] },
      updatedAt: { lte: blocageThreshold },
      isTest: false,
    },
    select: {
      id: true,
      prenom: true,
      nom: true,
      status: true,
      updatedAt: true,
      session: {
        select: {
          id: true,
          code: true,
          dateDebut: true,
          formation: { select: { nomLong: true } },
        },
      },
      _count: { select: { events: { where: { type: TRAINEE_EVENT_TYPE } } } },
    },
    orderBy: [{ session: { dateDebut: "asc" } }, { updatedAt: "asc" }],
  });

  return trainees.map((t) => {
    const relancesEnvoyees = t._count.events;
    const relanceAuto: RelanceAutoEtat =
      t.session.dateDebut < now
        ? "session_commencee"
        : relancesEnvoyees >= MAX_RELANCES
          ? "terminee"
          : "en_cours";
    return {
      id: t.id,
      prenom: t.prenom,
      nom: t.nom,
      status: t.status as BlockedStatus,
      depuis: t.updatedAt.toISOString(),
      joursBloque: Math.floor((now.getTime() - t.updatedAt.getTime()) / (24 * 3600 * 1000)),
      sessionId: t.session.id,
      sessionCode: t.session.code,
      sessionDateDebut: t.session.dateDebut.toISOString(),
      formationNomLong: t.session.formation.nomLong,
      relancesEnvoyees,
      relanceAuto,
    };
  });
}
