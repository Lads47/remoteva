// API admin : bilan annuel des heures non réalisées (Qualiopi V10, ind. 32).
//   GET ?year=2026 → sessions terminées dans l'année, détail par stagiaire.

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getYearHeures } from "@/lib/heures-non-realisees";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const raw = Number(request.nextUrl.searchParams.get("year"));
    const year = Number.isInteger(raw) && raw >= 2020 && raw <= 2100 ? raw : new Date().getFullYear();
    return NextResponse.json(await getYearHeures(year));
  } catch (error) {
    console.error("[/api/admin/formations/heures-non-realisees] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
