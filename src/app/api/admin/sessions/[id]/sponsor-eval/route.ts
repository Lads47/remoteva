// API admin synthèse satisfaction entreprise ou financeur :
//   GET ?kind=entreprise|financeur → synthèse JSON (stats par question +
//   tableau par contact ; financeur : dossiers sans contact renseigné)

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { buildSponsorEvalSynthesis, parsePartyKind } from "@/lib/sponsor-eval";

async function requireAuth() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  return null;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const authError = await requireAuth();
  if (authError) return authError;
  try {
    const { id } = await ctx.params;
    const kind = parsePartyKind(req.nextUrl.searchParams.get("kind"));
    const synth = await buildSponsorEvalSynthesis(id, kind);
    if (!synth) return NextResponse.json({ error: "Session introuvable" }, { status: 404 });
    return NextResponse.json(synth);
  } catch (error) {
    console.error("[/api/admin/sessions/[id]/sponsor-eval] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
