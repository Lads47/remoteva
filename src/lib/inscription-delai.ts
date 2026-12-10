// Délai d'inscription en ligne.
//
// Le formulaire public ferme DELAI_INSCRIPTION_JOURS_OUVRES jours ouvrés avant
// le début de la session : en dessous, il n'y a plus le temps de faire signer
// devis et convention ni d'obtenir l'accord du financeur. Les inscriptions de
// dernière minute passent par un appel, puis sont saisies à la main par
// l'équipe (formulaire ouvert avec ?manuel=1 depuis la page session de l'admin).
//
// Ce délai est publié (« Délais d'accès », Qualiopi ind. 1) : le changer ici
// oblige à corriger les pages formations du site et les programmes détaillés.
//
// Fichier utilisable côté client ET serveur : aucun import serveur ici.

/** Jours ouvrés (lundi-vendredi hors fériés) minimum entre l'inscription et le début. */
export const DELAI_INSCRIPTION_JOURS_OUVRES = 11;

/** Contact donné au public pour une inscription de dernière minute (celui des pages formations du site). */
export const CONTACT_INSCRIPTION = {
  telephone: "06 46 65 65 77",
  telephoneLien: "+33646656577",
  email: "formation@lesateliersdustream.fr",
} as const;

const JOUR_MS = 24 * 3600 * 1000;

// Les jours civils sont manipulés comme un numéro de jour (jours depuis 1970) :
// pas d'heure, donc pas de décalage de fuseau ni de changement d'heure.

/** Numéro du jour civil à Paris. */
function jourParis(d: Date | string): number {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d));
  return Date.parse(`${iso}T00:00:00.000Z`) / JOUR_MS;
}

function numeroJour(annee: number, mois: number, jour: number): number {
  return Date.UTC(annee, mois - 1, jour) / JOUR_MS;
}

/** Dimanche de Pâques (algorithme grégorien de Meeus). */
function paques(annee: number): number {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return numeroJour(annee, Math.floor(n / 31), (n % 31) + 1);
}

/** Les 11 jours fériés légaux en France métropolitaine (hors Alsace-Moselle). */
function estFerie(jour: number): boolean {
  const annee = new Date(jour * JOUR_MS).getUTCFullYear();
  const p = paques(annee);
  return [
    numeroJour(annee, 1, 1),
    p + 1, // lundi de Pâques
    numeroJour(annee, 5, 1),
    numeroJour(annee, 5, 8),
    p + 39, // Ascension
    p + 50, // lundi de Pentecôte
    numeroJour(annee, 7, 14),
    numeroJour(annee, 8, 15),
    numeroJour(annee, 11, 1),
    numeroJour(annee, 11, 11),
    numeroJour(annee, 12, 25),
  ].includes(jour);
}

function estOuvre(jour: number): boolean {
  const jourSemaine = new Date(jour * JOUR_MS).getUTCDay(); // 0 = dimanche
  return jourSemaine !== 0 && jourSemaine !== 6 && !estFerie(jour);
}

/** Le 11e jour ouvré avant le début (le jour du début ne compte pas). */
function limiteInscription(dateDebut: Date | string): number {
  let jour = jourParis(dateDebut);
  for (let restants = DELAI_INSCRIPTION_JOURS_OUVRES; restants > 0; ) {
    jour -= 1;
    if (estOuvre(jour)) restants -= 1;
  }
  return jour;
}

/** Vrai tant que le public peut encore s'inscrire en ligne à une session débutant à cette date. */
export function inscriptionEnLigneOuverte(dateDebut: Date | string, now: Date = new Date()): boolean {
  return jourParis(now) <= limiteInscription(dateDebut);
}

/** Dernier jour où l'inscription en ligne est possible (inclus). */
export function dernierJourInscription(dateDebut: Date | string): Date {
  // Midi UTC : même jour civil à Paris, été comme hiver.
  return new Date(limiteInscription(dateDebut) * JOUR_MS + JOUR_MS / 2);
}

export const MESSAGE_DELAI_DEPASSE =
  `Les inscriptions en ligne ferment ${DELAI_INSCRIPTION_JOURS_OUVRES} jours ouvrés avant le début de la session : ` +
  `elles sont closes pour cette date. ` +
  `Appelez-nous au ${CONTACT_INSCRIPTION.telephone} pour voir si vous pouvez encore la rejoindre.`;
