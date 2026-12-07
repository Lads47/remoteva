// GET  /api/admin/veille → { entries, summary }
// POST /api/admin/veille → crée une entrée de veille Qualiopi
//
// Le statut est dérivé de la checklist d'actions (cf. deriveStatut) ; il n'est
// pris tel quel que si l'entrée n'a aucune action.

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSession } from "@/lib/auth";
import { veilleCreateSchema } from "@/lib/validation";
import { dayToDate, deriveStatut, summarizeVeille } from "@/lib/veille";
import { listVeilleEntries, serializeVeilleEntry, veilleInclude } from "@/lib/veille-server";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const entries = await listVeilleEntries();
    return NextResponse.json({ entries, summary: summarizeVeille(entries) });
  } catch (error) {
    console.error("[/api/admin/veille] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const parsed = veilleCreateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides" }, { status: 400 });
    }
    const d = parsed.data;
    if (d.formationId) {
      const f = await prisma.formation.findUnique({ where: { id: d.formationId }, select: { id: true } });
      if (!f) return NextResponse.json({ error: "Formation introuvable" }, { status: 400 });
    }
    const actions = d.actions ?? [];
    const created = await prisma.veilleEntry.create({
      data: {
        date: dayToDate(d.date),
        type: d.type,
        source: d.source ?? "",
        resume: d.resume ?? "",
        lien: d.lien ?? "",
        actions: JSON.stringify(actions),
        statut: deriveStatut(actions, d.statut ?? "a_faire"),
        notes: d.notes ?? "",
        formationId: d.formationId ?? null,
      },
      include: veilleInclude,
    });
    return NextResponse.json({ entry: serializeVeilleEntry(created) }, { status: 201 });
  } catch (error) {
    console.error("[/api/admin/veille] POST error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
