// API admin : heures non réalisées d'une session (Qualiopi V10, ind. 32).
//   GET → par stagiaire : prévues, réalisées, non réalisées, motif.

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getSessionHeures } from "@/lib/heures-non-realisees";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const { id } = await ctx.params;
    const data = await getSessionHeures(id);
    if (!data) return NextResponse.json({ error: "Session introuvable" }, { status: 404 });
    return NextResponse.json(data);
  } catch (error) {
    console.error("[/api/admin/sessions/[id]/heures-non-realisees] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
