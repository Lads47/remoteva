"use client";

// Synthèse admin de la satisfaction entreprise (référent commanditaire) d'une session.

import { use } from "react";
import PartyEvalSynthesis from "@/components/admin/PartyEvalSynthesis";

export default function SponsorEvalSynthesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PartyEvalSynthesis sessionId={id} kind="entreprise" />;
}
