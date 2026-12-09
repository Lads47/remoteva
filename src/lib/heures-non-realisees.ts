// Suivi des heures non réalisées (Qualiopi V10, indicateur 32).
//
// Source : l'émargement (une demi-journée « présent » = 3,5 h). Heures prévues
// = durée nominale de la formation (dureeJours × 7 h), comme le certificat de
// réalisation et les stats d'activité.
//
// Différence volontaire avec le certificat et getActivityStats : un stagiaire
// SANS AUCUNE saisie d'émargement n'est pas supposé présent à 100 %. Il est
// signalé « émargement non saisi », et ses heures restent hors des totaux tant
// que la saisie n'est pas faite.
//
// Population : stagiaires engagés (ASSURED_STATUSES) et abandons en cours de
// formation (statut « abandonne » avec au moins une saisie). Un « abandonne »
// sans aucune saisie s'est désisté avant le début : hors suivi. Stagiaires de
// test exclus.

import type { Prisma } from "@/generated/prisma/client";
import prisma from "./db";
import { ASSURED_STATUSES } from "./trainee";

export const HEURES_PAR_DEMI_JOURNEE = 3.5;

const EXCLUDED_SESSION_STATUSES = ["cancelled"];

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export interface TraineeHeures {
  prevues: number;
  realisees: number | null;      // null = émargement non saisi
  nonRealisees: number | null;   // null = émargement non saisi
  saisie: boolean;
}

/**
 * Heures d'un stagiaire.
 * - Session terminée : non réalisées = prévues − présentes.
 * - Session en cours : non réalisées = demi-journées déjà marquées « absent »
 *   (les demi-journées à venir ne comptent pas encore).
 */
export function computeTraineeHeures(input: {
  dureeJours: number;
  presentSlots: number;
  absentSlots: number;
  sessionTerminee: boolean;
}): TraineeHeures {
  const prevues = round1(Math.max(0, input.dureeJours) * 7);
  if (input.presentSlots + input.absentSlots === 0) {
    return { prevues, realisees: null, nonRealisees: null, saisie: false };
  }
  const realisees = round1(Math.min(prevues, input.presentSlots * HEURES_PAR_DEMI_JOURNEE));
  const nonRealisees = input.sessionTerminee
    ? round1(Math.max(0, prevues - realisees))
    : round1(Math.min(prevues, input.absentSlots * HEURES_PAR_DEMI_JOURNEE));
  return { prevues, realisees, nonRealisees, saisie: true };
}

/** Le stagiaire fait-il partie du suivi ? (cf. population en tête de fichier) */
export function isInHeuresScope(status: string, attendanceCount: number): boolean {
  if (status === "abandonne") return attendanceCount > 0;
  return ASSURED_STATUSES.includes(status);
}

export interface HeuresRow {
  traineeId: string;
  prenom: string;
  nom: string;
  status: string;
  prevues: number;
  realisees: number | null;
  nonRealisees: number | null;
  saisie: boolean;
  absentSlots: number;
  motif: string;
}

export interface HeuresTotals {
  stagiaires: number;
  prevues: number;              // stagiaires saisis uniquement
  realisees: number;
  nonRealisees: number;
  stagiairesConcernes: number;  // au moins une heure non réalisée
  nonSaisis: number;
  motifsManquants: number;      // heures non réalisées sans motif renseigné
}

export interface SessionHeures {
  sessionId: string;
  code: string;
  formationNomLong: string;
  dateDebut: Date;
  dateFin: Date;
  commencee: boolean;
  terminee: boolean;
  rows: HeuresRow[];
  totals: HeuresTotals;
}

type SessionWithTrainees = {
  id: string;
  code: string;
  dateDebut: Date;
  dateFin: Date;
  formation: { nomLong: string; dureeJours: number };
  trainees: Array<{
    id: string;
    prenom: string;
    nom: string;
    status: string;
    motifHeuresNonRealisees: string;
    attendances: Array<{ status: string }>;
  }>;
};

const SESSION_SELECT = {
  id: true,
  code: true,
  dateDebut: true,
  dateFin: true,
  formation: { select: { nomLong: true, dureeJours: true } },
  trainees: {
    where: { isTest: false },
    select: {
      id: true,
      prenom: true,
      nom: true,
      status: true,
      motifHeuresNonRealisees: true,
      attendances: { select: { status: true } },
    },
    orderBy: [{ nom: "asc" }, { prenom: "asc" }],
  },
} satisfies Prisma.SessionSelect;

export function totalsOf(rows: HeuresRow[]): HeuresTotals {
  const saisis = rows.filter((r) => r.saisie);
  const concernes = saisis.filter((r) => (r.nonRealisees ?? 0) > 0);
  return {
    stagiaires: rows.length,
    prevues: round1(saisis.reduce((s, r) => s + r.prevues, 0)),
    realisees: round1(saisis.reduce((s, r) => s + (r.realisees ?? 0), 0)),
    nonRealisees: round1(saisis.reduce((s, r) => s + (r.nonRealisees ?? 0), 0)),
    stagiairesConcernes: concernes.length,
    nonSaisis: rows.length - saisis.length,
    motifsManquants: concernes.filter((r) => r.motif.trim() === "").length,
  };
}

function buildSessionHeures(s: SessionWithTrainees, now: Date): SessionHeures {
  const commencee = s.dateDebut.getTime() <= now.getTime();
  // dateFin = jour de fin à minuit : la session est terminée le lendemain.
  const terminee = s.dateFin.getTime() + 24 * 3600 * 1000 <= now.getTime();
  const rows: HeuresRow[] = [];
  if (commencee) {
    for (const t of s.trainees) {
      if (!isInHeuresScope(t.status, t.attendances.length)) continue;
      const presentSlots = t.attendances.filter((a) => a.status === "present").length;
      const absentSlots = t.attendances.filter((a) => a.status === "absent").length;
      const h = computeTraineeHeures({
        dureeJours: s.formation.dureeJours,
        presentSlots,
        absentSlots,
        sessionTerminee: terminee,
      });
      rows.push({
        traineeId: t.id,
        prenom: t.prenom,
        nom: t.nom,
        status: t.status,
        ...h,
        absentSlots,
        motif: t.motifHeuresNonRealisees,
      });
    }
  }
  return {
    sessionId: s.id,
    code: s.code,
    formationNomLong: s.formation.nomLong,
    dateDebut: s.dateDebut,
    dateFin: s.dateFin,
    commencee,
    terminee,
    rows,
    totals: totalsOf(rows),
  };
}

export async function getSessionHeures(sessionId: string, now: Date = new Date()): Promise<SessionHeures | null> {
  const s = await prisma.session.findUnique({ where: { id: sessionId }, select: SESSION_SELECT });
  if (!s) return null;
  return buildSessionHeures(s, now);
}

export interface YearHeures {
  year: number;
  sessions: SessionHeures[];   // sessions terminées dans l'année, plus récentes d'abord
  totals: HeuresTotals;
}

/** Bilan annuel : sessions dont la date de fin tombe dans l'année et déjà passée. */
export async function getYearHeures(year: number, now: Date = new Date()): Promise<YearHeures> {
  const sessions = await prisma.session.findMany({
    where: {
      dateFin: { gte: new Date(year, 0, 1), lt: new Date(year + 1, 0, 1), lte: now },
      status: { notIn: EXCLUDED_SESSION_STATUSES },
    },
    select: SESSION_SELECT,
    orderBy: { dateFin: "desc" },
  });
  const built = sessions.map((s) => buildSessionHeures(s, now)).filter((s) => s.rows.length > 0);
  return { year, sessions: built, totals: totalsOf(built.flatMap((s) => s.rows)) };
}
