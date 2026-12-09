"use client";

// Questionnaire de satisfaction entreprise (référent commanditaire).

import PartyEvalConfigEditor from "@/components/admin/PartyEvalConfigEditor";

export default function SponsorEvalConfigPage() {
  return (
    <PartyEvalConfigEditor
      kind="entreprise"
      title="Questionnaire de satisfaction entreprise"
      description={
        <>
          Envoyé automatiquement au <strong>référent de l&apos;entreprise</strong> qui a inscrit ses salariés,
          <strong> en même temps que l&apos;évaluation à froid</strong> des stagiaires, avec relances à J+7 et J+14.
          Couvre le recueil des appréciations des parties prenantes (Qualiopi indicateur 30).
          Une enquête par entreprise et par session.
        </>
      }
    />
  );
}
