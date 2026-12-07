// GET / PUT /api/admin/qualiopi-links
//
// Stocke et expose l'URL du document Drive externe des partenaires handicap
// (indicateur Qualiopi 26), affiché sur le tableau de bord Formations.
//
// La veille (ind. 23-24-25) n'est plus un Sheet externe : elle est gérée dans
// EVA (onglet Formations → Veille, table veille_entries). L'ancienne clé
// AppConfig `qualiopi.veille_sheet_url` n'est plus lue ni modifiée.
//
// AppConfig key : qualiopi.partenaires_doc_url

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

const PARTENAIRES_KEY = "qualiopi.partenaires_doc_url";

export async function GET() {
  try {
    const row = await prisma.appConfig.findUnique({ where: { key: PARTENAIRES_KEY } });
    return NextResponse.json({ partenaires: row?.value ?? "" });
  } catch (error) {
    console.error("[/api/admin/qualiopi-links] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const partenaires = typeof body?.partenaires === "string" ? body.partenaires.trim() : "";

    // Validation légère : doit ressembler à une URL si non vide
    if (partenaires && !/^https?:\/\//i.test(partenaires)) {
      return NextResponse.json(
        { error: "Le lien doit commencer par http:// ou https://" },
        { status: 400 }
      );
    }

    if (partenaires) {
      await prisma.appConfig.upsert({
        where: { key: PARTENAIRES_KEY },
        update: { value: partenaires },
        create: { key: PARTENAIRES_KEY, value: partenaires },
      });
    } else {
      // Suppression si vide pour ne pas garder de chaîne vide en base
      await prisma.appConfig.deleteMany({ where: { key: PARTENAIRES_KEY } });
    }

    return NextResponse.json({ partenaires });
  } catch (error) {
    console.error("[/api/admin/qualiopi-links] PUT error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
