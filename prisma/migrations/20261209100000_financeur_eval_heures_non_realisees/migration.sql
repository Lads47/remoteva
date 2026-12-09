-- Qualiopi V10 : enquête de satisfaction financeur (ind. 30) et suivi des
-- heures non réalisées (ind. 32). Ajouts seulement, aucune donnée modifiée.

-- Stagiaire : contact chez le financeur + motif des heures non réalisées
ALTER TABLE "trainees" ADD COLUMN "financeur_email" TEXT NOT NULL DEFAULT '';
ALTER TABLE "trainees" ADD COLUMN "motif_heures_non_realisees" TEXT NOT NULL DEFAULT '';

-- Enquête partie prenante : type (entreprise | financeur) + référence du dossier
ALTER TABLE "sponsor_eval_responses" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'entreprise';
ALTER TABLE "sponsor_eval_responses" ADD COLUMN "reference" TEXT NOT NULL DEFAULT '';

-- Unicité par session, type et contact (un même e-mail peut être référent et financeur)
DROP INDEX "sponsor_eval_responses_session_id_contact_email_key";
CREATE UNIQUE INDEX "sponsor_eval_responses_session_id_kind_contact_email_key" ON "sponsor_eval_responses"("session_id", "kind", "contact_email");
