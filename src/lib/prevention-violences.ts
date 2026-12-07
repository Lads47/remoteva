// Procédure de prévention et de traitement des violences, du harcèlement et
// des discriminations (Qualiopi V10, indicateur 12).
//
// Source unique des contacts et des textes repris dans :
// - le mail de convocation du stagiaire (annexe A de la procédure) ;
// - les mails au formateur (assignation, contrat de sous-traitance) ;
// - l'espace formateur de la session (rappel oral d'ouverture, annexe B).
// Changer de référente = modifier ce fichier puis redéployer.

export const REFERENTE_VIOLENCES = {
  nom: "Noémie Marphay",
  telephone: "06 46 65 65 77",
  email: "formation@lesateliersdustream.fr",
} as const;

/** Contact à utiliser quand le signalement vise la référente. */
export const SECOND_CONTACT_VIOLENCES = {
  nom: "Jérôme Garin",
  email: "jerome@lesateliersdustream.fr",
} as const;

export const URGENCES_TEXT =
  "En cas de danger immédiat : 17 ou 112 (114 par SMS pour les personnes sourdes ou malentendantes).";

export const RESPECT_SECURITE_TITRE = "Respect et sécurité pendant la formation";

const R = REFERENTE_VIOLENCES;
const S = SECOND_CONTACT_VIOLENCES;

/** Annexe A — paragraphe pour la convocation et le livret d'accueil. */
export const RESPECT_SECURITE_TEXT =
  "Les Ateliers du Stream ne tolèrent aucune violence, aucun harcèlement, aucun propos ou comportement sexiste " +
  "et aucune discrimination : pendant la formation, aux pauses comme dans les échanges en ligne. " +
  "Si vous en êtes victime ou témoin, parlez-en au formateur ou contactez directement notre référente : " +
  `${R.nom}, ${R.telephone}, ${R.email}. ` +
  `Si votre signalement la concerne, contactez ${S.nom} : ${S.email}. ` +
  "Votre signalement est traité de façon confidentielle, et aucune mesure ne peut être prise contre vous " +
  "pour l'avoir fait de bonne foi. " +
  URGENCES_TEXT;

/** Annexe B — rappel oral du formateur à l'ouverture, le premier jour. */
export const RAPPEL_ORAL_OUVERTURE =
  "Avant de commencer : ici, chacun doit pouvoir apprendre en sécurité. Pas de remarques sexistes, " +
  "pas de moqueries, pas de gestes déplacés, pas de discrimination, ni en salle, ni aux pauses, " +
  "ni dans les groupes de discussion. Si quelque chose vous met mal à l'aise, venez m'en parler, " +
  "ou contactez la référente dont le nom et le numéro sont affichés ici. C'est confidentiel.";

/** Consignes au formateur (mails d'assignation et de contrat). */
export const CONSIGNES_FORMATEUR_TITRE = "Prévention des violences, du harcèlement et des discriminations";

export const CONSIGNES_FORMATEUR_LIGNES: readonly string[] = [
  "Le premier jour, faites le rappel oral d'ouverture (texte dans votre espace formateur) et montrez où est affichée la procédure.",
  "Si un fait vous est signalé ou si vous le constatez : faites cesser la situation et mettez les personnes en sécurité (17 ou 112 en cas de danger immédiat).",
  `Prévenez la référente le jour même : ${R.nom}, ${R.telephone}, ${R.email}. Si cela la concerne : ${S.nom}, ${S.email}.`,
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Bloc HTML de l'annexe A, au style des mails EVA. */
export function respectSecuriteHtml(): string {
  return `<div style="margin: 20px 0; padding: 14px 16px; background: #f0f4ff; border-left: 4px solid #1f2244; border-radius: 8px;">
    <p style="margin: 0 0 6px; font-weight: 600;">${escapeHtml(RESPECT_SECURITE_TITRE)}</p>
    <p style="margin: 0; font-size: 14px;">${escapeHtml(RESPECT_SECURITE_TEXT)}</p>
  </div>`;
}

export function respectSecuriteText(): string {
  return `${RESPECT_SECURITE_TITRE.toUpperCase()}\n${RESPECT_SECURITE_TEXT}`;
}

/** Bloc HTML des consignes au formateur. */
export function consignesFormateurHtml(): string {
  const items = CONSIGNES_FORMATEUR_LIGNES.map((l) => `<li style="margin-bottom: 4px;">${escapeHtml(l)}</li>`).join("");
  return `<div style="margin: 20px 0; padding: 14px 16px; background: #f0f4ff; border-left: 4px solid #1f2244; border-radius: 8px;">
    <p style="margin: 0 0 6px; font-weight: 600;">${escapeHtml(CONSIGNES_FORMATEUR_TITRE)}</p>
    <ul style="margin: 0; padding-left: 20px; font-size: 13px;">${items}</ul>
  </div>`;
}

export function consignesFormateurText(): string {
  return `${CONSIGNES_FORMATEUR_TITRE.toUpperCase()}\n${CONSIGNES_FORMATEUR_LIGNES.map((l) => `- ${l}`).join("\n")}`;
}
