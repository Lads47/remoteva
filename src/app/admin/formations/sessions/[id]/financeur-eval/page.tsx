"use client";

// Synthèse admin de la satisfaction financeur (OPCO, AFDAS, France Travail)
// d'une session — Qualiopi V10, indicateur 30.

import { use } from "react";
import PartyEvalSynthesis from "@/components/admin/PartyEvalSynthesis";

export default function FinanceurEvalSynthesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PartyEvalSynthesis sessionId={id} kind="financeur" />;
}
