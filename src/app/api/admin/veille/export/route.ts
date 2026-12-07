// GET /api/admin/veille/export → CSV de toute la veille (preuve Qualiopi
// ind. 23/24/25). Séparateur « ; » + BOM : s'ouvre directement dans Excel FR.

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dateToDay } from "@/lib/veille";
import { buildVeilleCsv } from "@/lib/veille-server";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  try {
    const { csv } = await buildVeilleCsv();
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="veille-qualiopi-${dateToDay(new Date())}.csv"`,
      },
    });
  } catch (error) {
    console.error("[/api/admin/veille/export] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
