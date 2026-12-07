"use client";

// Grille d'évaluation accessible directement depuis une FORMATION (sans passer
// par une session). Le périmètre et les appels API sont identiques à l'accès
// par session — on délègue à l'éditeur partagé. Retour via l'en-tête
// « ← Mes sessions » de l'espace formateur.

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import EvaluationGridEditor from "@/components/formateur/EvaluationGridEditor";
import { FormateurHeader } from "@/app/formateur/_components/FormateurNav";

function FormationGridInner({ formationId }: { formationId: string }) {
  const params = useSearchParams();
  const token = params.get("token") || "";
  return (
    <>
      <FormateurHeader token={token} />
      <EvaluationGridEditor formationId={formationId} token={token} />
    </>
  );
}

export default function FormateurFormationGridPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Cadre commun de l'espace formateur (cette page n'en avait pas).
  return (
    <div className="min-h-screen py-10 px-4" style={{ backgroundColor: "#f8fafc" }}>
      <div className="max-w-3xl mx-auto">
        <Suspense fallback={<div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>}>
          <FormationGridInner formationId={id} />
        </Suspense>
      </div>
    </div>
  );
}
