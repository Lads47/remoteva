// Financeur d'une inscription (Qualiopi V10, indicateur 30).
//
// Module sans accès base : importable côté client (formulaires) comme côté
// serveur (cron, enquêtes).

// Modes de financement où un organisme EXTÉRIEUR paie la formation, donc où
// LADS doit recueillir l'appréciation du financeur. « Fonds propres entreprise »
// est couvert par l'enquête entreprise ; « Financement personnel » par celle du
// stagiaire.
export const FINANCEUR_EXTERNE_MODES = [
  "AFDAS (Intermittents)",
  "OPCO entreprise",
  "France Travail",
] as const;

export function hasFinanceurExterne(modeFinancement: string | null | undefined): boolean {
  return (FINANCEUR_EXTERNE_MODES as readonly string[]).includes((modeFinancement || "").trim());
}

/** Nom court du financeur, pour les mails et la synthèse : « AFDAS », « ATLAS », « France Travail »… */
export function financeurLabel(modeFinancement: string | null | undefined, opcoDetecte?: string | null): string {
  const mode = (modeFinancement || "").trim();
  const opco = (opcoDetecte || "").trim();
  if (mode === "AFDAS (Intermittents)") return "AFDAS";
  if (mode === "France Travail") return "France Travail";
  if (mode === "OPCO entreprise") return opco && opco !== "GENERIQUE" ? opco : "OPCO";
  return opco && opco !== "GENERIQUE" ? opco : mode;
}

/** « Prénom Nom (dossier n° 123) » : permet au financeur de retrouver le dossier. */
export function financeurDossierLine(t: {
  prenom: string;
  nom: string;
  idOpco?: string | null;
  kairosId?: string | null;
}): string {
  const name = `${t.prenom} ${t.nom}`.trim();
  const dossier = (t.idOpco || "").trim() || (t.kairosId || "").trim();
  return dossier ? `${name} (dossier n° ${dossier})` : name;
}
