"use client";

// Questionnaire de satisfaction financeur (OPCO, AFDAS, France Travail) —
// Qualiopi V10, indicateur 30.

import PartyEvalConfigEditor from "@/components/admin/PartyEvalConfigEditor";

export default function FinanceurEvalConfigPage() {
  return (
    <PartyEvalConfigEditor
      kind="financeur"
      title="Questionnaire de satisfaction financeur"
      description={
        <>
          Envoyé automatiquement au <strong>contact chez le financeur</strong> (OPCO, AFDAS, France Travail),
          <strong> en même temps que l&apos;évaluation à froid</strong> des stagiaires, avec relances à J+7 et J+14.
          Le contact se renseigne sur la fiche stagiaire, rubrique Financement. Une enquête par contact et par
          session, qui liste les stagiaires et numéros de dossier concernés. Couvre l&apos;appréciation des
          financeurs (Qualiopi indicateur 30).
        </>
      }
    />
  );
}
