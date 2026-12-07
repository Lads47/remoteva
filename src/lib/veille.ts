// Veille Qualiopi — logique PURE (aucun accès base) : types et indicateurs,
// checklist d'actions, statut dérivé, résumé, export CSV.
// Utilisée par l'API, la page admin, le dossier d'audit ZIP et la migration
// d'import de l'ancien Google Sheet « Veilles ».
//
// Indicateurs du référentiel national Qualiopi (critère 6) :
//   23 — veille légale et réglementaire
//   24 — veille sur les évolutions des compétences, des métiers et des emplois
//   25 — veille sur les innovations pédagogiques et technologiques
// ⚠ Qualiopi v10 : si la numérotation change, ne modifier QUE `indicateur` ici.

export const VEILLE_TYPES = [
  {
    key: "reglementaire",
    label: "Réglementaire",
    long: "Veille légale et réglementaire",
    indicateur: 23,
    color: { bg: "#e0e7ff", fg: "#3730a3" },
  },
  {
    key: "metier",
    label: "Métiers & compétences",
    long: "Évolutions des compétences, des métiers et des emplois",
    indicateur: 24,
    color: { bg: "#dcfce7", fg: "#166534" },
  },
  {
    key: "pedagogique",
    label: "Pédagogique & techno",
    long: "Innovations pédagogiques et technologiques",
    indicateur: 25,
    color: { bg: "#fef3c7", fg: "#92400e" },
  },
] as const;

export type VeilleType = (typeof VEILLE_TYPES)[number]["key"];
export const VEILLE_TYPE_KEYS = VEILLE_TYPES.map((t) => t.key) as [VeilleType, ...VeilleType[]];

export function veilleTypeInfo(key: string) {
  return VEILLE_TYPES.find((t) => t.key === key) ?? VEILLE_TYPES[0];
}

export const VEILLE_STATUTS = [
  { key: "a_faire", label: "À faire", color: { bg: "#fee2e2", fg: "#991b1b" } },
  { key: "en_cours", label: "En cours", color: { bg: "#fef3c7", fg: "#92400e" } },
  { key: "effectue", label: "Effectué", color: { bg: "#dcfce7", fg: "#166534" } },
] as const;

export type VeilleStatut = (typeof VEILLE_STATUTS)[number]["key"];
export const VEILLE_STATUT_KEYS = VEILLE_STATUTS.map((s) => s.key) as [VeilleStatut, ...VeilleStatut[]];

export function veilleStatutInfo(key: string) {
  return VEILLE_STATUTS.find((s) => s.key === key) ?? VEILLE_STATUTS[0];
}

export interface VeilleAction {
  label: string;
  done: boolean;
}

/** Lit la colonne JSON `actions` sans jamais lever d'exception. */
export function parseActionsJson(raw: string | null | undefined): VeilleAction[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((a): a is { label: unknown; done: unknown } => typeof a === "object" && a !== null)
      .map((a) => ({ label: String(a.label ?? "").trim(), done: a.done === true }))
      .filter((a) => a.label.length > 0);
  } catch {
    return [];
  }
}

/**
 * Checklist texte de l'ancien Sheet → actions. Tolère les variantes saisies à
 * la main : « [x] : … », « [ ] … », « x] … » (crochet manquant), cellule
 * entourée de guillemets. Une ligne sans case devient une action non faite.
 */
export function parseChecklistText(text: string): VeilleAction[] {
  const cleaned = text.trim().replace(/^"+|"+$/g, "");
  return cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^\[?\s*([xX ]?)\s*\]\s*:?\s*(.*)$/);
      if (m) return { label: m[2].trim(), done: m[1].toLowerCase() === "x" };
      return { label: line, done: false };
    })
    .filter((a) => a.label.length > 0);
}

/**
 * Statut dérivé de la checklist (même logique que l'ancien Sheet) :
 * tout coché = effectué, une partie = en cours, rien = à faire.
 * Sans action, on garde le statut saisi à la main.
 */
export function deriveStatut(actions: VeilleAction[], fallback: VeilleStatut = "a_faire"): VeilleStatut {
  if (actions.length === 0) return fallback;
  const done = actions.filter((a) => a.done).length;
  if (done === actions.length) return "effectue";
  if (done > 0) return "en_cours";
  return "a_faire";
}

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Libellé de l'ancien Sheet (« Veille réglementaire »…) → clé de type. */
export function typeFromLabel(label: string): VeilleType {
  const n = normalize(label);
  if (n.includes("metier") || n.includes("competence") || n.includes("emploi")) return "metier";
  if (n.includes("pedag") || n.includes("techno") || n.includes("innovation")) return "pedagogique";
  return "reglementaire";
}

/** Libellé de statut de l'ancien Sheet → clé. */
export function statutFromLabel(label: string): VeilleStatut {
  const n = normalize(label);
  if (n.startsWith("effectu") || n === "fait" || n === "termine") return "effectue";
  if (n.includes("cours")) return "en_cours";
  return "a_faire";
}

/**
 * « JJ/MM/AAAA » → ISO à 12:00 UTC : le même jour civil en France quel que
 * soit le fuseau (évite le décalage d'un jour des dates stockées à minuit).
 */
export function frDateToIso(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const t = Date.parse(`${iso}T12:00:00.000Z`);
  return Number.isNaN(t) ? null : `${iso}T12:00:00.000Z`;
}

/** « AAAA-MM-JJ » (champ date du formulaire) → Date à 12:00 UTC. */
export function dayToDate(day: string): Date {
  return new Date(`${day}T12:00:00.000Z`);
}

/** Date → « AAAA-MM-JJ » (jour civil à Paris), pour pré-remplir un champ date. */
export function dateToDay(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d));
}

export function fmtVeilleDate(d: Date | string): string {
  return new Date(d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

// ---------------------------------------------------------------------------
// Résumé (tableau de bord) et export
// ---------------------------------------------------------------------------

export interface VeilleSummary {
  total: number;
  aFaire: number;
  enCours: number;
  effectue: number;
  lastDate: string | null;
  byType: Record<VeilleType, { count: number; lastDate: string | null }>;
}

export function summarizeVeille(entries: { type: string; statut: string; date: Date | string }[]): VeilleSummary {
  const byType = Object.fromEntries(
    VEILLE_TYPE_KEYS.map((k) => [k, { count: 0, lastDate: null as string | null }])
  ) as VeilleSummary["byType"];
  const s: VeilleSummary = { total: 0, aFaire: 0, enCours: 0, effectue: 0, lastDate: null, byType };
  for (const e of entries) {
    const iso = new Date(e.date).toISOString();
    s.total++;
    if (e.statut === "a_faire") s.aFaire++;
    else if (e.statut === "en_cours") s.enCours++;
    else if (e.statut === "effectue") s.effectue++;
    if (!s.lastDate || iso > s.lastDate) s.lastDate = iso;
    const t = byType[e.type as VeilleType];
    if (t) {
      t.count++;
      if (!t.lastDate || iso > t.lastDate) t.lastDate = iso;
    }
  }
  return s;
}

/** Au-delà de ce délai sans nouvelle veille, un type est signalé « à actualiser ». */
export const VEILLE_STALE_DAYS = 180;

/** Types dont la dernière veille date de plus de `days` jours (ou jamais faite). */
export function staleVeilleTypes(summary: VeilleSummary, now: Date, days = VEILLE_STALE_DAYS): VeilleType[] {
  const limit = now.getTime() - days * 86_400_000;
  return VEILLE_TYPE_KEYS.filter((k) => {
    const last = summary.byType[k].lastDate;
    return !last || new Date(last).getTime() < limit;
  });
}

export interface VeilleCsvRow {
  date: Date | string;
  type: string;
  source: string;
  resume: string;
  lien: string;
  actions: VeilleAction[];
  statut: string;
  notes: string;
  formation?: string | null;
}

function csvCell(v: string): string {
  return `"${v.replace(/"/g, '""')}"`;
}

/**
 * Export CSV (séparateur « ; » + BOM UTF-8 : s'ouvre proprement dans Excel FR).
 * Sert au bouton « Exporter » et au dossier d'audit Qualiopi.
 */
export function veilleToCsv(rows: VeilleCsvRow[]): string {
  const header = [
    "Date",
    "Indicateur Qualiopi",
    "Type de veille",
    "Source",
    "Résumé",
    "Lien",
    "Actions",
    "Statut",
    "Notes",
    "Formation concernée",
  ];
  const lines = rows.map((r) => {
    const t = veilleTypeInfo(r.type);
    const actions = r.actions.map((a) => `[${a.done ? "x" : " "}] ${a.label}`).join("\n");
    return [
      new Date(r.date).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
      `Ind. ${t.indicateur}`,
      t.long,
      r.source,
      r.resume,
      r.lien,
      actions,
      veilleStatutInfo(r.statut).label,
      r.notes,
      r.formation ?? "",
    ]
      .map((c) => csvCell(String(c ?? "")))
      .join(";");
  });
  return "﻿" + [header.map(csvCell).join(";"), ...lines].join("\r\n");
}
