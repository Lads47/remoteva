// PATCH  /api/admin/veille/[id] → mise à jour partielle (statut recalculé)
// DELETE /api/admin/veille/[id] → suppression

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSession } from "@/lib/auth";
import { veilleUpdateSchema } from "@/lib/validation";
import { dayToDate, deriveStatut, parseActionsJson, type VeilleStatut } from "@/lib/veille";
import { serializeVeilleEntry, veilleInclude } from "@/lib/veille-server";

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const { id } = await ctx.params;
    const existing = await prisma.veilleEntry.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Entrée introuvable" }, { status: 404 });

    const parsed = veilleUpdateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides" }, { status: 400 });
    }
    const d = parsed.data;
    if (d.formationId) {
      const f = await prisma.formation.findUnique({ where: { id: d.formationId }, select: { id: true } });
      if (!f) return NextResponse.json({ error: "Formation introuvable" }, { status: 400 });
    }

    // Le statut suit toujours la checklist (nouvelle ou existante).
    const actions = d.actions ?? parseActionsJson(existing.actions);
    const statut = deriveStatut(actions, (d.statut ?? existing.statut) as VeilleStatut);

    const updated = await prisma.veilleEntry.update({
      where: { id },
      data: {
        ...(d.date !== undefined && { date: dayToDate(d.date) }),
        ...(d.type !== undefined && { type: d.type }),
        ...(d.source !== undefined && { source: d.source }),
        ...(d.resume !== undefined && { resume: d.resume }),
        ...(d.lien !== undefined && { lien: d.lien }),
        ...(d.notes !== undefined && { notes: d.notes }),
        ...(d.formationId !== undefined && { formationId: d.formationId }),
        actions: JSON.stringify(actions),
        statut,
      },
      include: veilleInclude,
    });
    return NextResponse.json({ entry: serializeVeilleEntry(updated) });
  } catch (error) {
    console.error("[/api/admin/veille/[id]] PATCH error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const { id } = await ctx.params;
    const res = await prisma.veilleEntry.deleteMany({ where: { id } });
    if (res.count === 0) return NextResponse.json({ error: "Entrée introuvable" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[/api/admin/veille/[id]] DELETE error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
