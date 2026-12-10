import { NextRequest, NextResponse } from "next/server";
import { getFormationByCode } from "@/lib/formation";
import { getSessionsByFormation } from "@/lib/session";
import { resolvePrerequisForFormation } from "@/lib/formation-prerequis";
import { inscriptionEnLigneOuverte } from "@/lib/inscription-delai";
import { getSession, hasUniverse } from "@/lib/auth";

// GET /api/public/formations/[code]
// Renvoie la formation (vue publique) + ses sessions ouvertes (status === "open").
// `inscriptionEnLigne` = false quand la session débute trop tôt pour une
// inscription en ligne (cf. lib/inscription-delai) : elle reste visible, mais le
// formulaire renvoie vers un appel.
// ?manuel=1 : saisie à la main par l'équipe. `manuel` n'est vrai dans la réponse
// que pour un compte EVA connecté avec l'univers formations.
export async function GET(request: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await ctx.params;
    const formation = await getFormationByCode(code);
    if (!formation || !formation.active) {
      return NextResponse.json({ error: "Formation introuvable" }, { status: 404 });
    }

    const allSessions = await getSessionsByFormation(formation.id);
    const sessions = allSessions
      .filter((s) => s.status === "open")
      .map((s) => ({
        id: s.id,
        code: s.code,
        dateDebut: s.dateDebut,
        dateFin: s.dateFin,
        lieu: s.lieu,
        horaires: s.horaires,
        capacite: s.capacite,
        placesRestantes: Math.max(0, s.capacite - s.traineeCount),
        inscriptionEnLigne: inscriptionEnLigneOuverte(s.dateDebut),
      }))
      // Vue publique : ordre chronologique (la prochaine session d'abord).
      // getSessionsByFormation trie en desc pour l'admin, on inverse ici.
      .sort((a, b) => new Date(a.dateDebut).getTime() - new Date(b.dateDebut).getTime());

    const prerequisSchema = resolvePrerequisForFormation({
      code: formation.code,
      configForm: formation.configForm,
    });

    const manuel =
      new URL(request.url).searchParams.get("manuel") === "1" &&
      hasUniverse(await getSession(), "formations");

    return NextResponse.json({
      manuel,
      formation: {
        code: formation.code,
        nomLong: formation.nomLong,
        description: formation.description,
        prixHT: formation.prixHT,
        dureeJours: formation.dureeJours,
      },
      sessions,
      prerequisSchema,
    });
  } catch (error) {
    console.error("[/api/public/formations/[code]] GET error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
