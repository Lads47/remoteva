// Veille Qualiopi — accès base (serveur uniquement). La logique pure (types,
// statut, CSV) est dans ./veille.ts.

import prisma from "./db";
import { parseActionsJson, veilleToCsv, type VeilleAction } from "./veille";

export const veilleInclude = {
  formation: { select: { id: true, code: true, nomLong: true } },
} as const;

export interface VeilleEntryDTO {
  id: string;
  date: string;
  source: string;
  type: string;
  resume: string;
  lien: string;
  actions: VeilleAction[];
  statut: string;
  notes: string;
  formation: { id: string; code: string; nomLong: string } | null;
  createdAt: string;
  updatedAt: string;
}

type VeilleRow = {
  id: string;
  date: Date;
  source: string;
  type: string;
  resume: string;
  lien: string;
  actions: string;
  statut: string;
  notes: string;
  formation: { id: string; code: string; nomLong: string } | null;
  createdAt: Date;
  updatedAt: Date;
};

export function serializeVeilleEntry(e: VeilleRow): VeilleEntryDTO {
  return {
    id: e.id,
    date: e.date.toISOString(),
    source: e.source,
    type: e.type,
    resume: e.resume,
    lien: e.lien,
    actions: parseActionsJson(e.actions),
    statut: e.statut,
    notes: e.notes,
    formation: e.formation,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

/** Toutes les entrées, de la plus récente à la plus ancienne. */
export async function listVeilleEntries(opts: { until?: Date } = {}): Promise<VeilleEntryDTO[]> {
  const rows = await prisma.veilleEntry.findMany({
    where: opts.until ? { date: { lte: opts.until } } : undefined,
    include: veilleInclude,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(serializeVeilleEntry);
}

/** CSV de la veille (bouton « Exporter » et dossier d'audit ZIP). */
export async function buildVeilleCsv(opts: { until?: Date } = {}): Promise<{ csv: string; count: number }> {
  const entries = await listVeilleEntries(opts);
  const csv = veilleToCsv(
    entries.map((e) => ({ ...e, formation: e.formation ? `${e.formation.code} — ${e.formation.nomLong}` : "" }))
  );
  return { csv, count: entries.length };
}
