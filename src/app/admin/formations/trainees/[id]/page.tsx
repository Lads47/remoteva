"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { PrerequisField } from "@/lib/formation-prerequis";
import TraineeStatusDropdown from "@/components/TraineeStatusDropdown";
import { apiFetch, apiErrorMessage, isAbortError } from "@/lib/api-client";
import { hasFinanceurExterne } from "@/lib/financeur";

interface TraineeEvent {
  id: string;
  type: string;
  message: string;
  payload: string;
  createdAt: string;
}

interface TraineeDocument {
  id: string;
  type: string;
  fileName: string;
  driveFileId: string;
  driveFileUrl: string;
  generatedAt: string;
  sentAt: string | null;
  signedAt: string | null;
}

interface TraineeDetail {
  id: string;
  sessionId: string;
  status: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  inscriptionType: string;
  raisonSociale: string;
  siret: string;
  adresseSiege: string;
  domaineActivite: string;
  contactAdmin: string;
  adressePostale: string;
  statutActuel: string;
  modeFinancement: string;
  opcoDetecte: string;
  financeurEmail?: string;
  motifHeuresNonRealisees?: string;
  psh: boolean;
  besoinsAdaptation: string;
  isTest: boolean;
  objectifsAtteintsOverride: string;
  evalEntree: string;
  attentes: string;
  sellsyCompanyId: number | null;
  sellsyIndividualId: number | null;
  sellsyOpportunityId: number | null;
  sellsyEstimateId: number | null;
  driveFolderId: string | null;
  createdAt: string;
  updatedAt: string;
  session: {
    id: string;
    code: string;
    dateDebut: string;
    dateFin: string;
    lieu: string;
    horaires: string;
    status: string;
  };
  formation: {
    id: string;
    code: string;
    nomLong: string;
    configForm: string;
    hasTemplateConvention: boolean;
    hasTemplateContrat: boolean;
    hasTemplateConvocation: boolean;
    hasTemplateCertificat: boolean;
    hasTemplateAttestation: boolean;
  };
  events: TraineeEvent[];
  documents: TraineeDocument[];
}

const STATUS_LABELS: Record<string, string> = {
  inscrit: "Inscrit",
  devis_envoye: "Devis envoyé",
  devis_signe: "Devis signé",
  convention_envoyee: "Convention envoyée",
  convention_signee: "Convention signée",
  convoque: "Convoqué",
  en_formation: "En formation",
  termine: "Terminé",
  abandonne: "Abandonné",
};

const EVENT_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  status_change: { label: "Changement de statut", color: "#3730a3" },
  rgpd_consent: { label: "Consentement RGPD", color: "#166534" },
  opco_detected: { label: "Détection OPCO", color: "#92400e" },
  email_sent: { label: "Email envoyé", color: "#166534" },
  email_failed: { label: "Échec email", color: "#991b1b" },
  note: { label: "Note", color: "#727485" },
};

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}
function fmtDateTime(s: string) {
  return new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function TraineeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [trainee, setTrainee] = useState<TraineeDetail | null>(null);
  const [prerequisSchema, setPrerequisSchema] = useState<PrerequisField[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [generating, setGenerating] = useState<string | null>(null);
  const [docFeedback, setDocFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  async function refresh() {
    try {
      const data = await apiFetch<{ trainee: TraineeDetail; prerequisSchema?: PrerequisField[] }>(
        `/api/admin/trainees/${id}`
      );
      setTrainee(data.trainee);
      setPrerequisSchema(Array.isArray(data.prerequisSchema) ? data.prerequisSchema : []);
    } catch {
      // Rafraîchissement silencieux : on garde les données déjà affichées
    }
  }

  useEffect(() => {
    const ac = new AbortController();
    apiFetch<{ trainee: TraineeDetail; prerequisSchema?: PrerequisField[] }>(`/api/admin/trainees/${id}`, {
      signal: ac.signal,
    })
      .then((data) => {
        setTrainee(data.trainee);
        setPrerequisSchema(Array.isArray(data.prerequisSchema) ? data.prerequisSchema : []);
      })
      .catch((err) => {
        if (isAbortError(err)) return;
        setError(apiErrorMessage(err, "Stagiaire introuvable"));
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [id]);

  async function handleGenerateDoc(type: "convention" | "contrat" | "convocation" | "certificat" | "attestation") {
    if (!trainee || generating) return;
    setGenerating(type);
    setDocFeedback(null);
    try {
      const data = await apiFetch<{ success?: boolean; error?: string; fileName?: string }>(
        `/api/admin/trainees/${id}/generate-document`,
        { method: "POST", body: { type } }
      );
      if (!data.success) {
        setDocFeedback({ type: "error", msg: data.error || "Échec de la génération" });
        return;
      }
      setDocFeedback({
        type: "success",
        msg: `${data.fileName} généré ✓`,
      });
      await refresh();
    } catch (err) {
      setDocFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur réseau") });
    } finally {
      setGenerating(null);
      setTimeout(() => setDocFeedback(null), 8000);
    }
  }

  async function handleSendEndOfTraining() {
    if (!trainee || generating) return;
    if (!confirm(`Générer le certificat de réalisation + l'attestation de fin de formation pour ${trainee.prenom} ${trainee.nom} et lui envoyer par mail ?`)) return;
    setGenerating("end_of_training");
    setDocFeedback(null);
    try {
      const data = await apiFetch<{ success?: boolean; error?: string; emailSent?: boolean }>(
        `/api/admin/trainees/${id}/send-end-of-training`,
        { method: "POST" }
      );
      if (!data.success) {
        setDocFeedback({ type: "error", msg: data.error || "Échec" });
        return;
      }
      setDocFeedback({
        type: "success",
        msg: data.emailSent
          ? "Documents fin de formation envoyés par mail ✓"
          : "Documents générés mais l'envoi du mail a échoué — vérifie les logs.",
      });
      await refresh();
    } catch (err) {
      setDocFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur réseau") });
    } finally {
      setGenerating(null);
      setTimeout(() => setDocFeedback(null), 8000);
    }
  }

  async function handleUpdateObjectifs(value: string) {
    if (!trainee) return;
    try {
      await apiFetch(`/api/admin/trainees/${id}/objectifs-atteints`, {
        method: "PUT",
        body: { value },
      });
      await refresh();
    } catch (err) {
      setDocFeedback({ type: "error", msg: apiErrorMessage(err, "Échec") });
    }
  }

  async function handleSendDevis(send = true) {
    if (!trainee) return;
    const confirmMsg = send
      ? `Créer la fiche Sellsy + l'opportunité + le devis pour ${trainee.prenom} ${trainee.nom}, et lui envoyer le devis par email ?`
      : `Générer le devis pour ${trainee.prenom} ${trainee.nom} (fiche Sellsy + opportunité + devis archivé sur Drive) SANS l'envoyer au stagiaire ?\n\nLe statut ne changera pas : tu pourras l'envoyer plus tard avec « Envoyer le devis ».`;
    if (!confirm(confirmMsg)) return;
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const data = await apiFetch<{ emailSent?: boolean; sent?: boolean }>(`/api/admin/trainees/${id}/send-devis`, {
        method: "POST",
        body: { send },
      });
      setActionFeedback({
        type: "success",
        msg: !send
          ? "Devis généré dans Sellsy + archivé sur Drive (non envoyé au stagiaire) ✓"
          : data.emailSent
          ? "Devis créé dans Sellsy et envoyé par email au stagiaire ✓"
          : "Devis créé dans Sellsy, mais l'envoi du mail a échoué — vérifie les logs.",
      });
      await refresh();
    } catch (err) {
      setActionFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSendConvocation() {
    if (!trainee) return;
    const isResend = trainee.status === "convoque" || trainee.status === "en_formation";
    const verb = isResend ? "Renvoyer" : "Envoyer";
    if (!confirm(`${verb} la convocation à ${trainee.prenom} ${trainee.nom} (${trainee.email}) ?\nLa convocation sera générée à partir du template Drive et envoyée par mail (avec RI en PJ).`)) {
      return;
    }
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const data = await apiFetch<{ emailSent?: boolean }>(`/api/admin/trainees/${id}/send-convocation`, {
        method: "POST",
      });
      setActionFeedback({
        type: "success",
        msg: data.emailSent
          ? `Convocation ${isResend ? "renvoyée" : "envoyée"} par email au stagiaire ✓`
          : "Convocation générée mais l'envoi du mail a échoué — vérifie les logs.",
      });
      await refresh();
    } catch (err) {
      setActionFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSendConvention() {
    if (!trainee) return;
    const docWord = trainee.inscriptionType === "entreprise" ? "convention" : "contrat";
    const isResend = ["convention_envoyee", "convention_signee", "convoque", "en_formation", "termine"].includes(
      trainee.status
    );
    const verb = isResend ? "Renvoyer" : "Envoyer";
    if (
      !confirm(
        `${verb} la ${docWord} à ${trainee.prenom} ${trainee.nom} (${trainee.email}) ?\n` +
          `Le document sera généré à partir du template Drive et envoyé par mail (avec CGV + RI en PJ).`
      )
    ) {
      return;
    }
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const data = await apiFetch<{ emailSent?: boolean }>(`/api/admin/trainees/${id}/send-convention`, {
        method: "POST",
      });
      setActionFeedback({
        type: "success",
        msg: data.emailSent
          ? `${docWord === "convention" ? "Convention" : "Contrat"} ${isResend ? "renvoyé(e)" : "envoyé(e)"} par email au stagiaire ✓`
          : "Document généré mais l'envoi du mail a échoué — vérifie les logs.",
      });
      await refresh();
    } catch (err) {
      setActionFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleRegenerateEndOfTraining(envoyerMail = true) {
    if (!trainee) return;
    const question = envoyerMail
      ? `Re-générer le certificat de réalisation + l'attestation de fin de formation pour ${trainee.prenom} ${trainee.nom} et lui re-envoyer par mail ?\n\n` +
        "Utile après :\n" +
        "  • Mise à jour du template (formulation, charte…)\n" +
        "  • Correction de données (nom, dates, atteinte des objectifs…)\n\n" +
        "Le stagiaire recevra un nouveau mail avec les 2 PDF mis à jour."
      : `Re-générer le certificat de réalisation + l'attestation de fin de formation pour ${trainee.prenom} ${trainee.nom}, SANS lui envoyer de mail ?\n\n` +
        "Les nouveaux documents seront rangés dans le dossier Drive de la session (04_ATTESTATIONS_BILAN).";
    if (!confirm(question)) {
      return;
    }
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const data = await apiFetch<{ emailSent?: boolean }>(
        `/api/admin/trainees/${id}/regenerate-end-of-training`,
        { method: "POST", body: { envoyerMail } }
      );
      setActionFeedback({
        type: "success",
        msg: !envoyerMail
          ? "Certificat + attestation re-générés sur Drive, sans mail au stagiaire ✓"
          : data.emailSent
            ? "Certificat + attestation re-générés et re-envoyés au stagiaire ✓"
            : "Documents re-générés mais l'envoi du mail a échoué — vérifie les logs.",
      });
      await refresh();
    } catch (err) {
      setActionFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
    } finally {
      setActionLoading(false);
    }
  }

  const prerequisAnswers = useMemo<Record<string, unknown>>(() => {
    if (!trainee) return {};
    try {
      return JSON.parse(trainee.evalEntree || "{}");
    } catch {
      return {};
    }
  }, [trainee]);

  if (loading) {
    return <div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>;
  }
  if (error || !trainee) {
    return (
      <div className="text-center py-12">
        <p className="text-sm" style={{ color: "#727485" }}>{error || "Stagiaire introuvable"}</p>
        <Link href="/admin/formations/sessions" className="mt-4 inline-block underline text-sm" style={{ color: "#1f2244" }}>
          ← Retour aux sessions
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <Link
            href={`/admin/formations/sessions/${trainee.session.id}`}
            className="text-xs underline"
            style={{ color: "#727485" }}
          >
            ← Session {trainee.session.code}
          </Link>
          <div className="flex items-center gap-3 flex-wrap mt-2">
            <span
              className="px-2 py-0.5 rounded text-xs"
              style={{ backgroundColor: "#e0e7ff", color: "#3730a3" }}
            >
              {STATUS_LABELS[trainee.status] ?? trainee.status}
            </span>
            {trainee.psh && (
              <span
                className="px-2 py-0.5 rounded text-xs"
                style={{ backgroundColor: "#fef3c7", color: "#92400e" }}
              >
                PSH
              </span>
            )}
          </div>
          <h1 className="text-3xl font-bold mt-1 flex items-center gap-2 flex-wrap" style={{ color: "#1f2244" }}>
            {trainee.prenom} {trainee.nom}
            {trainee.isTest && (
              <span
                className="px-2 py-0.5 rounded text-xs font-medium"
                style={{ backgroundColor: "#fef3c7", color: "#92400e" }}
                title="Stagiaire de test : exclu des stats Qualiopi, du BPF et des relances automatiques"
              >
                TEST
              </span>
            )}
          </h1>
          <p className="text-sm mt-1" style={{ color: "#727485" }}>
            {trainee.formation.nomLong} · session du {fmtDate(trainee.session.dateDebut)} au{" "}
            {fmtDate(trainee.session.dateFin)}
          </p>
        </div>
        <div className="flex flex-col gap-2 items-end mt-2">
          <div className="flex items-center gap-2">
            <label className="text-xs" style={{ color: "#727485" }}>
              Statut :
            </label>
            <TraineeStatusDropdown
              traineeId={trainee.id}
              currentStatus={trainee.status}
              hasSellsyOpportunity={!!trainee.sellsyOpportunityId}
              onChanged={() => refresh()}
              onFeedback={(msg) => {
                setActionFeedback({ type: msg.type, msg: msg.text });
                setTimeout(() => setActionFeedback(null), msg.type === "error" ? 7000 : 5000);
              }}
            />
          </div>
          <Link
            href={`/admin/formations/trainees/${trainee.id}/edit`}
            className="text-xs px-3 py-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: "#7dcef5", color: "#1f2244" }}
          >
            Modifier
          </Link>
        </div>
      </div>

      <MoveSessionControl
        traineeId={trainee.id}
        currentSessionId={trainee.session.id}
        formationId={trainee.formation.id}
        onMoved={() => refresh()}
        onFeedback={(f) => {
          setActionFeedback(f);
          setTimeout(() => setActionFeedback(null), f.type === "error" ? 7000 : 5000);
        }}
      />

      {/* Bandeau d'action — uniquement si statut = inscrit */}
      {trainee.status === "inscrit" && (
        <div className="p-5 rounded-xl border flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: "#fde68a", backgroundColor: "#fffbeb" }}>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold" style={{ color: "#92400e" }}>
              Prochaine étape : envoyer le devis
            </div>
            <div className="text-xs mt-0.5" style={{ color: "#b45309" }}>
              Crée la fiche {trainee.inscriptionType === "entreprise" ? "entreprise" : "particulier"} dans Sellsy,
              ajoute l&apos;opportunité, génère le devis et l&apos;envoie au stagiaire par mail (avec PDF en pièce jointe).
              « Générer sans envoyer » crée tout mais n&apos;envoie rien au stagiaire (à envoyer plus tard).
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => handleSendDevis(false)}
              disabled={actionLoading}
              className="px-4 py-2 rounded-full text-sm font-medium cursor-pointer disabled:opacity-50 border"
              style={{ borderColor: "#7dcef5", color: "#1f2244", backgroundColor: "white" }}
            >
              {actionLoading ? "…" : "Générer sans envoyer"}
            </button>
            <button
              onClick={() => handleSendDevis(true)}
              disabled={actionLoading}
              className="px-4 py-2 rounded-full text-sm font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
            >
              {actionLoading ? "Création en cours..." : "Envoyer le devis"}
            </button>
          </div>
        </div>
      )}
      {trainee.status !== "inscrit" && trainee.sellsyEstimateId && (
        <div className="p-3 rounded-lg border text-sm flex items-center gap-2" style={{ borderColor: "#dcfce7", backgroundColor: "#f0fdf4", color: "#166534" }}>
          ✓ Devis Sellsy <strong>#{trainee.sellsyEstimateId}</strong> envoyé. Opportunité Sellsy : #{trainee.sellsyOpportunityId}.
        </div>
      )}

      {/* Bandeau convention/contrat — envoi ou renvoi manuel par mail (avec
          CGV + RI). Se déclenche aussi automatiquement au passage "Devis signé". */}
      {(trainee.inscriptionType === "entreprise"
        ? trainee.formation.hasTemplateConvention
        : trainee.formation.hasTemplateContrat) &&
        ["devis_signe", "convention_envoyee", "convention_signee", "convoque", "en_formation"].includes(
          trainee.status
        ) &&
        (() => {
          const docWord = trainee.inscriptionType === "entreprise" ? "convention" : "contrat";
          const Doc = docWord === "convention" ? "Convention" : "Contrat";
          const sent = ["convention_envoyee", "convention_signee", "convoque", "en_formation"].includes(
            trainee.status
          );
          return (
            <div
              className="p-5 rounded-xl border flex items-center justify-between gap-3 flex-wrap"
              style={
                sent
                  ? { borderColor: "#bfdbfe", backgroundColor: "#eff6ff" }
                  : { borderColor: "#fde68a", backgroundColor: "#fffbeb" }
              }
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold" style={{ color: sent ? "#1d4ed8" : "#92400e" }}>
                  {sent ? `${Doc} envoyé(e) — renvoi possible` : `Envoyer la ${docWord} par mail`}
                </div>
                <div className="text-xs mt-0.5" style={{ color: sent ? "#1e40af" : "#b45309" }}>
                  {sent
                    ? `Le stagiaire a déjà reçu sa ${docWord}. Tu peux la renvoyer (correction email, document perdu…).`
                    : `Génère la ${docWord} depuis le template Drive et l'envoie au stagiaire par mail (avec CGV + RI en PJ).`}
                </div>
              </div>
              <button
                onClick={handleSendConvention}
                disabled={actionLoading}
                className="px-4 py-2 rounded-full text-sm font-medium border cursor-pointer disabled:opacity-50 whitespace-nowrap"
                style={{
                  // Envoyer = action principale (cyan plein) ; Renvoyer = secondaire (contour cyan)
                  borderColor: "#7dcef5",
                  color: "#1f2244",
                  backgroundColor: sent ? "white" : "#7dcef5",
                }}
              >
                {actionLoading ? "Envoi en cours..." : sent ? `Renvoyer la ${docWord}` : `Envoyer la ${docWord}`}
              </button>
            </div>
          );
        })()}

      {/* Bandeau convocation — disponible dès convention envoyée. Permet
          envoi manuel hors fenêtre normale du cron J-14 (last-minute, ré-envoi). */}
      {trainee.formation.hasTemplateConvocation &&
        ["convention_envoyee", "convention_signee", "convoque", "en_formation"].includes(trainee.status) && (
        <div
          className="p-5 rounded-xl border flex items-center justify-between gap-3 flex-wrap"
          style={
            trainee.status === "convoque" || trainee.status === "en_formation"
              ? { borderColor: "#bfdbfe", backgroundColor: "#eff6ff" }
              : { borderColor: "#fde68a", backgroundColor: "#fffbeb" }
          }
        >
          <div className="flex-1 min-w-0">
            <div
              className="text-sm font-semibold"
              style={{
                color: trainee.status === "convoque" || trainee.status === "en_formation" ? "#1d4ed8" : "#92400e",
              }}
            >
              {trainee.status === "convoque" || trainee.status === "en_formation"
                ? "Convocation envoyée — renvoi possible"
                : "Convocation manuelle (hors cron J-14)"}
            </div>
            <div
              className="text-xs mt-0.5"
              style={{
                color: trainee.status === "convoque" || trainee.status === "en_formation" ? "#1e40af" : "#b45309",
              }}
            >
              {trainee.status === "convoque" || trainee.status === "en_formation"
                ? "Le stagiaire a déjà reçu sa convocation. Tu peux la renvoyer (correction email, document perdu…)."
                : "Le cron quotidien envoie automatiquement les convocations à J-14. Utilise ce bouton pour les cas exceptionnels (inscription last-minute, ré-envoi)."}
            </div>
          </div>
          <button
            onClick={handleSendConvocation}
            disabled={actionLoading}
            className="px-4 py-2 rounded-full text-sm font-medium border cursor-pointer disabled:opacity-50 whitespace-nowrap"
            style={{
              // Envoyer = action principale (cyan plein) ; Renvoyer = secondaire (contour cyan)
              borderColor: "#7dcef5",
              color: "#1f2244",
              backgroundColor: trainee.status === "convoque" || trainee.status === "en_formation" ? "white" : "#7dcef5",
            }}
          >
            {actionLoading
              ? "Envoi en cours..."
              : trainee.status === "convoque" || trainee.status === "en_formation"
              ? "Renvoyer la convocation"
              : "Envoyer la convocation"}
          </button>
        </div>
      )}

      {/* Bandeau re-génération docs de fin — disponible quand statut = termine.
          Permet de re-générer + re-envoyer certif + attestation après modif
          de template ou correction de données. */}
      {trainee.status === "termine" && (
        <div
          className="p-5 rounded-xl border flex items-center justify-between gap-3 flex-wrap"
          style={{ borderColor: "#bbf7d0", backgroundColor: "#f0fdf4" }}
        >
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold" style={{ color: "#166534" }}>
              Documents de fin envoyés — re-génération possible
            </div>
            <div className="text-xs mt-0.5" style={{ color: "#15803d" }}>
              Re-génère le certificat + l&apos;attestation et les renvoie au stagiaire — ou seulement sur Drive, sans mail.
              Utile après mise à jour de template ou correction de données (override objectifs, dates, etc.).
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => handleRegenerateEndOfTraining(false)}
              disabled={actionLoading}
              className="px-4 py-2 rounded-full text-sm font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap border"
              style={{ color: "#166534", borderColor: "#166534", backgroundColor: "white" }}
            >
              Re-générer sans envoyer
            </button>
            <button
              onClick={() => handleRegenerateEndOfTraining(true)}
              disabled={actionLoading}
              className="px-4 py-2 rounded-full text-sm font-medium text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
              style={{ backgroundColor: "#166534" }}
            >
              {actionLoading ? "Re-génération..." : "🔄 Re-générer les docs de fin"}
            </button>
          </div>
        </div>
      )}

      {actionFeedback && (
        <div
          className={`p-3 rounded-lg text-sm ${
            actionFeedback.type === "success" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
          }`}
        >
          {actionFeedback.msg}
        </div>
      )}

      {/* Documents administratifs */}
      <div className="p-5 rounded-xl border" style={{ borderColor: "#e5e7eb", backgroundColor: "white" }}>
        <div className="flex items-baseline justify-between mb-3 flex-wrap gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "#1f2244" }}>
            Documents administratifs
          </h2>
          <span className="text-xs" style={{ color: "#727485" }}>
            {trainee.documents?.length ?? 0} document{(trainee.documents?.length ?? 0) > 1 ? "s" : ""} généré{(trainee.documents?.length ?? 0) > 1 ? "s" : ""}
          </span>
        </div>
        <p className="text-xs mb-3" style={{ color: "#727485" }}>
          Génère le document depuis le template Google Doc défini globalement dans
          {" "}<Link href="/admin/formations/parametres-communs/drive" className="underline" style={{ color: "#1f2244" }}>« Templates Drive »</Link>.
          Les variables <code>{"{{NOM}}"}</code>, <code>{"{{FORMATION}}"}</code>, <code>{"{{SESSION_DATES}}"}</code>... sont remplacées automatiquement.
          Le fichier est archivé dans <code>01_INSCRIPTIONS_CONVENTIONS / {trainee.prenom} {trainee.nom}</code> sur Drive.
          {trainee.inscriptionType === "entreprise" ? (
            <> Stagiaire inscrit en <strong>entreprise</strong> : une <strong>convention de formation</strong> (signée OF + employeur) est requise.</>
          ) : (
            <> Stagiaire inscrit en <strong>particulier</strong> : un <strong>contrat de formation</strong> (signé OF + stagiaire individuel, L.6353-3 du Code du travail) est requis.</>
          )}
        </p>
        <div className="flex gap-2 flex-wrap mb-3">
          {trainee.inscriptionType === "entreprise" ? (
            <DocGenerateButton
              label="Convention"
              available={trainee.formation.hasTemplateConvention}
              disabled={generating !== null}
              loading={generating === "convention"}
              onClick={() => handleGenerateDoc("convention")}
            />
          ) : (
            <DocGenerateButton
              label="Contrat"
              available={trainee.formation.hasTemplateContrat}
              disabled={generating !== null}
              loading={generating === "contrat"}
              onClick={() => handleGenerateDoc("contrat")}
            />
          )}
          <DocGenerateButton
            label="Convocation"
            available={trainee.formation.hasTemplateConvocation}
            disabled={generating !== null}
            loading={generating === "convocation"}
            onClick={() => handleGenerateDoc("convocation")}
          />
          <DocGenerateButton
            label="Certificat"
            available={trainee.formation.hasTemplateCertificat}
            disabled={generating !== null}
            loading={generating === "certificat"}
            onClick={() => handleGenerateDoc("certificat")}
          />
          <DocGenerateButton
            label="Attestation"
            available={trainee.formation.hasTemplateAttestation}
            disabled={generating !== null}
            loading={generating === "attestation"}
            onClick={() => handleGenerateDoc("attestation")}
          />
          <button
            type="button"
            onClick={handleSendEndOfTraining}
            disabled={
              generating !== null ||
              !trainee.formation.hasTemplateCertificat ||
              !trainee.formation.hasTemplateAttestation
            }
            className="text-xs px-3 py-1.5 rounded-full cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
            title="Génère certificat + attestation et envoie en un mail unique"
          >
            {generating === "end_of_training" ? "Envoi..." : "🎓 Envoyer fin de formation"}
          </button>
        </div>

        {/* Bloc objectifs atteints — utilisé par certificat / attestation */}
        <div className="mb-3 p-3 rounded-lg border" style={{ borderColor: "#e5e7eb", backgroundColor: "#fafbff" }}>
          <label className="block text-xs font-medium mb-1" style={{ color: "#374151" }}>
            Atteinte des objectifs pédagogiques (utilisé sur l&apos;attestation)
          </label>
          <select
            value={trainee.objectifsAtteintsOverride}
            onChange={(e) => handleUpdateObjectifs(e.target.value)}
            className="px-3 py-1.5 border rounded-lg text-sm"
            style={{ borderColor: "#d1d5db", backgroundColor: "white" }}
          >
            <option value="">⚙ Auto (depuis les grilles d&apos;éval pratique)</option>
            <option value="atteints">Objectifs atteints</option>
            <option value="partiellement_atteints">Objectifs partiellement atteints</option>
            <option value="non_atteints">Objectifs non atteints</option>
          </select>
          <p className="text-xs mt-1" style={{ color: "#9ca3af" }}>
            « Auto » utilise les notes des grilles d&apos;évaluation pratique :
            tous « acquis » → atteints, mix → partiellement, au moins un « non_acquis » → non atteints.
            Si tu choisis une valeur ici, elle force cette mention sur le PDF de l&apos;attestation.
          </p>
        </div>
        {docFeedback && (
          <div
            className={`p-2.5 mb-3 rounded-lg text-xs ${
              docFeedback.type === "success" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
            }`}
          >
            {docFeedback.msg}
          </div>
        )}
        {trainee.documents && trainee.documents.length > 0 ? (
          <div className="space-y-1.5">
            {trainee.documents.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg border flex-wrap"
                style={{ borderColor: "#e5e7eb", backgroundColor: "#fafbff" }}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs" style={{ color: "#1f2244" }}>
                    <strong>{d.fileName}</strong>
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: "#9ca3af" }}>
                    {d.type} · généré le {fmtDateTime(d.generatedAt)}
                    {d.sentAt && ` · envoyé le ${fmtDateTime(d.sentAt)}`}
                    {d.signedAt && ` · signé le ${fmtDateTime(d.signedAt)}`}
                  </div>
                </div>
                {d.driveFileUrl && (
                  <a
                    href={d.driveFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs px-3 py-1 rounded-full border cursor-pointer"
                    style={{ borderColor: "#7dcef5", color: "#1f2244" }}
                  >
                    Ouvrir dans Drive ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs italic" style={{ color: "#9ca3af" }}>
            Aucun document généré pour ce stagiaire.
          </p>
        )}

        <UploadSignedForm
          traineeId={trainee.id}
          onUploaded={refresh}
        />
      </div>

      {/* Identité */}
      <Section title="Identité et contact">
        <Grid>
          <Info label="Email" value={trainee.email} mono />
          <Info label="Téléphone" value={trainee.telephone || "—"} mono />
          <Info label="Statut actuel" value={trainee.statutActuel || "—"} />
          <Info label="Inscrit le" value={fmtDateTime(trainee.createdAt)} mono />
        </Grid>
      </Section>

      {/* Type inscription + Facturation */}
      {trainee.inscriptionType === "entreprise" ? (
        <Section title="Inscription — Entreprise">
          <Grid>
            <Info label="Raison sociale" value={trainee.raisonSociale || "—"} />
            <Info label="SIRET" value={trainee.siret || "—"} mono />
            <Info label="Adresse du siège" value={trainee.adresseSiege || "—"} full />
            <Info label="Domaine d'activité" value={trainee.domaineActivite || "—"} />
            <Info label="Contact administratif" value={trainee.contactAdmin || "—"} full />
          </Grid>
        </Section>
      ) : (
        <Section title="Inscription — Particulier">
          <Grid>
            <Info label="Adresse postale" value={trainee.adressePostale || "—"} full />
          </Grid>
        </Section>
      )}

      {/* Financement */}
      <Section title="Financement">
        <Grid>
          <Info label="Mode" value={trainee.modeFinancement || "—"} />
          <Info
            label="OPCO détecté"
            value={trainee.opcoDetecte && trainee.opcoDetecte !== "GENERIQUE" ? trainee.opcoDetecte : "—"}
            mono
          />
          {(hasFinanceurExterne(trainee.modeFinancement) || trainee.financeurEmail) && (
            <Info
              label="Contact financeur (enquête ind. 30)"
              value={trainee.financeurEmail || "⚠ À renseigner (Modifier) : sinon le financeur n'est pas sollicité"}
              full
            />
          )}
        </Grid>
      </Section>

      {/* Accessibilité */}
      <Section title="Accessibilité">
        <Grid>
          <Info label="Situation de handicap" value={trainee.psh ? "Oui" : "Non"} />
          <Info
            label="Besoins d'adaptation"
            value={trainee.besoinsAdaptation || "Aucun"}
            full
          />
        </Grid>
      </Section>

      {/* Pré-requis */}
      <Section title="Pré-requis et analyse du besoin">
        {prerequisSchema.length === 0 ? (
          <p className="text-sm" style={{ color: "#727485" }}>
            Aucun schéma de pré-requis défini pour cette formation.
          </p>
        ) : (
          <div className="space-y-4">
            {prerequisSchema
              // "attentes" a sa propre section dédiée plus bas (champ Trainee.attentes en BDD)
              .filter((field) => field.name !== "attentes")
              .map((field) => {
                const raw = prerequisAnswers[field.name];
                return (
                  <div key={field.name}>
                    <div className="text-xs font-medium mb-1" style={{ color: "#374151" }}>
                      {field.label}
                    </div>
                    <div className="text-sm" style={{ color: "#1f2244" }}>
                      {formatPrerequisAnswer(field, raw)}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </Section>

      {/* Attentes */}
      <Section title="Attentes du stagiaire">
        <p className="text-sm whitespace-pre-wrap" style={{ color: "#1f2244" }}>
          {trainee.attentes || "—"}
        </p>
      </Section>

      {/* Sellsy / Drive (debug, utile en Phase 3) */}
      {(trainee.sellsyCompanyId || trainee.sellsyIndividualId || trainee.sellsyOpportunityId || trainee.driveFolderId) && (
        <Section title="Liens externes">
          <Grid>
            {trainee.sellsyCompanyId && <Info label="Sellsy company" value={String(trainee.sellsyCompanyId)} mono />}
            {trainee.sellsyIndividualId && <Info label="Sellsy individual" value={String(trainee.sellsyIndividualId)} mono />}
            {trainee.sellsyOpportunityId && <Info label="Sellsy opportunity" value={String(trainee.sellsyOpportunityId)} mono />}
            {trainee.sellsyEstimateId && <Info label="Sellsy devis" value={String(trainee.sellsyEstimateId)} mono />}
            {trainee.driveFolderId && <Info label="Drive folder" value={trainee.driveFolderId} mono full />}
          </Grid>
        </Section>
      )}

      {/* Timeline événements */}
      <Section title="Historique (audit interne)">
        {trainee.events.length === 0 ? (
          <p className="text-sm" style={{ color: "#727485" }}>
            Aucun événement enregistré.
          </p>
        ) : (
          <ul className="space-y-2">
            {trainee.events.map((e) => {
              const meta = EVENT_TYPE_LABELS[e.type] ?? { label: e.type, color: "#727485" };
              return (
                <li key={e.id} className="flex gap-3 items-start text-sm">
                  <span
                    className="text-xs px-2 py-0.5 rounded mt-0.5 whitespace-nowrap"
                    style={{ backgroundColor: meta.color + "20", color: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div style={{ color: "#1f2244" }}>{e.message}</div>
                    <div className="text-xs mt-0.5" style={{ color: "#9ca3af" }}>
                      {fmtDateTime(e.createdAt)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="p-5 rounded-xl border" style={{ borderColor: "#e5e7eb", backgroundColor: "white" }}>
      <h2 className="text-sm font-semibold uppercase tracking-wide mb-3" style={{ color: "#1f2244" }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">{children}</div>;
}

function Info({ label, value, full, mono }: { label: string; value: string; full?: boolean; mono?: boolean }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <div className="text-xs font-medium mb-0.5" style={{ color: "#727485" }}>
        {label}
      </div>
      <div className={`text-sm ${mono ? "" : ""}`} style={{ color: "#1f2244" }}>
        {value}
      </div>
    </div>
  );
}

function DocGenerateButton({
  label,
  available,
  disabled,
  loading,
  onClick,
}: {
  label: string;
  available: boolean;
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  if (!available) {
    return (
      <span
        className="text-xs px-3 py-1.5 rounded-full border cursor-not-allowed"
        style={{ borderColor: "#e5e7eb", color: "#9ca3af", backgroundColor: "#f9fafb" }}
        title="Template Drive non configuré sur la formation"
      >
        {label} <span className="ml-1">⚠ template manquant</span>
      </span>
    );
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="text-xs px-3 py-1.5 rounded-full cursor-pointer disabled:opacity-50"
      style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
    >
      {loading ? "Génération..." : `Générer ${label}`}
    </button>
  );
}

function UploadSignedForm({
  traineeId,
  onUploaded,
}: {
  traineeId: string;
  onUploaded: () => void | Promise<void>;
}) {
  const [type, setType] = useState("convention_signed");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("type", type);
      const d = await apiFetch<{
        success?: boolean;
        error?: string;
        statusChange?: { to?: string; sellsySynced?: boolean; contractEmailSent?: boolean; error?: string } | null;
      }>(`/api/admin/trainees/${traineeId}/upload-signed`, { method: "POST", body: form });
      if (!d.success) {
        setFeedback({ type: "error", msg: d.error || "Échec de l'upload" });
        return;
      }
      let msg = "Document archivé sur Drive ✓";
      const sc = d.statusChange;
      if (sc && sc.to) {
        const label = sc.to === "devis_signe" ? "Devis signé" : sc.to === "convention_signee" ? "Convention signée" : sc.to;
        msg = `Archivé ✓ — statut → « ${label} »`;
        if (sc.to === "devis_signe") msg += sc.contractEmailSent ? ", convention/contrat envoyé(e)" : " (convention : vérifier les logs)";
        if (sc.sellsySynced) msg += ", Sellsy synchronisé";
      }
      setFeedback({ type: "success", msg });
      setFile(null);
      await onUploaded();
    } catch (err) {
      setFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur réseau") });
    } finally {
      setUploading(false);
      setTimeout(() => setFeedback(null), 6000);
    }
  }

  return (
    <div className="mt-4 pt-4 border-t" style={{ borderColor: "#e5e7eb" }}>
      <h3 className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "#1f2244" }}>
        Déposer un document signé / autre PJ
      </h3>
      <form onSubmit={handleSubmit} className="flex gap-2 flex-wrap items-center">
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="text-xs px-2 py-1.5 rounded border"
          style={{ borderColor: "#e5e7eb", color: "#1f2244" }}
        >
          <option value="convention_signed">Convention signée</option>
          <option value="contrat_signed">Contrat signé</option>
          <option value="devis_signed">Devis signé</option>
          <option value="convocation_signed">Convocation signée</option>
          <option value="attestation">Attestation</option>
          <option value="other">Autre</option>
        </select>
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/heic,image/heif"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="text-xs"
        />
        <button
          type="submit"
          disabled={!file || uploading}
          className="text-xs px-3 py-1.5 rounded-full cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
        >
          {uploading ? "Upload..." : "Déposer"}
        </button>
      </form>
      <p className="text-[10px] mt-1" style={{ color: "#9ca3af" }}>
        Le fichier est archivé dans <code>01_INSCRIPTIONS_CONVENTIONS / Prénom Nom</code> sur Drive et apparaît dans la liste ci-dessus. Max 25 MB · PDF, JPEG, PNG ou HEIC.
      </p>
      {feedback && (
        <div
          className={`mt-2 p-2 rounded-lg text-xs ${
            feedback.type === "success" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
          }`}
        >
          {feedback.msg}
        </div>
      )}
    </div>
  );
}

function formatPrerequisAnswer(field: PrerequisField, raw: unknown): string {
  if (raw === undefined || raw === null || raw === "") return "— (non renseigné)";
  if (field.type === "yes_no") return raw === true ? "Oui" : raw === false ? "Non" : String(raw);
  if (field.type === "scale_1_5") {
    const n = Number(raw);
    if (!Number.isFinite(n)) return String(raw);
    return `${n}/5 (${field.leftLabel} → ${field.rightLabel})`;
  }
  return String(raw);
}

interface SessionOption {
  id: string;
  code: string;
  dateDebut: string;
  dateFin: string;
  capacite: number;
  traineeCount: number;
  status: string;
}

// Contrôle de déplacement d'un stagiaire vers une autre session de la même
// formation. Charge les sessions candidates et déclenche /move-session.
function MoveSessionControl({
  traineeId,
  currentSessionId,
  formationId,
  onMoved,
  onFeedback,
}: {
  traineeId: string;
  currentSessionId: string;
  formationId: string;
  onMoved: () => void;
  onFeedback: (f: { type: "success" | "error"; msg: string }) => void;
}) {
  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [target, setTarget] = useState("");
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    apiFetch<{ sessions?: SessionOption[] }>(
      `/api/admin/sessions?formationId=${encodeURIComponent(formationId)}`,
      { signal: ac.signal }
    )
      .then((d) => setSessions(Array.isArray(d.sessions) ? d.sessions : []))
      .catch(() => {});
    return () => ac.abort();
  }, [formationId]);

  const candidates = sessions.filter((s) => s.id !== currentSessionId && s.status !== "cancelled");
  if (candidates.length === 0) return null;

  async function handleMove() {
    const t = candidates.find((s) => s.id === target);
    if (!t) return;
    if (
      !confirm(
        `Déplacer ce stagiaire vers la session ${t.code} (du ${fmtDate(t.dateDebut)} au ${fmtDate(t.dateFin)}) ?\n\n` +
          "Les documents déjà générés (devis, convocation…) référencent encore l'ancienne session : pense à les régénérer si besoin."
      )
    ) {
      return;
    }
    setMoving(true);
    try {
      const data = await apiFetch<{ to?: string }>(`/api/admin/trainees/${traineeId}/move-session`, {
        method: "POST",
        body: { sessionId: target },
      });
      onFeedback({ type: "success", msg: `Stagiaire déplacé vers la session ${data.to} ✓` });
      setTarget("");
      onMoved();
    } catch (err) {
      onFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur lors du déplacement") });
    } finally {
      setMoving(false);
    }
  }

  return (
    <div
      className="p-3 rounded-xl border flex items-center gap-3 flex-wrap"
      style={{ borderColor: "#e5e7eb", backgroundColor: "#fafbff" }}
    >
      <span className="text-xs" style={{ color: "#727485" }}>
        Changer de session :
      </span>
      <select
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        className="text-sm border rounded-lg px-2 py-1"
        style={{ borderColor: "#d1d5db", backgroundColor: "white", color: "#1f2244" }}
      >
        <option value="">— choisir une autre session —</option>
        {candidates.map((s) => {
          const places = Math.max(0, s.capacite - s.traineeCount);
          return (
            <option key={s.id} value={s.id}>
              {s.code} · du {fmtDate(s.dateDebut)} au {fmtDate(s.dateFin)} ·{" "}
              {places > 0 ? `${places} place${places > 1 ? "s" : ""}` : "complète"}
            </option>
          );
        })}
      </select>
      <button
        onClick={handleMove}
        disabled={!target || moving}
        className="text-xs px-3 py-1.5 rounded-full cursor-pointer disabled:opacity-50"
        style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
      >
        {moving ? "Déplacement..." : "Déplacer"}
      </button>
    </div>
  );
}
