"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, apiErrorMessage, isAbortError } from "@/lib/api-client";

interface Session {
  id: string;
  formationId: string;
  formationCode: string;
  formationNomLong: string;
  code: string;
  dateDebut: string;
  dateFin: string;
  capacite: number;
  lieu: string;
  horaires: string;
  status: string;
  driveFolderId: string | null;
  trainerId: string | null;
  trainerNomComplet: string | null;
  trainerIsExternal: boolean;
  trainerFeeAmount: number | null;
  trainerContractDriveFileId: string | null;
  trainerContractSentAt: string | null;
  notes: string;
  traineeCount: number;
}

interface Formation {
  id: string;
  code: string;
  nomLong: string;
  active: boolean;
  dureeJours: number;
}

interface TrainerOption {
  id: string;
  prenom: string;
  nom: string;
  active: boolean;
  isExternal: boolean;
}

function addDays(yyyyMmDd: string, days: number): string {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function openDatePicker(e: React.MouseEvent<HTMLInputElement> | React.FocusEvent<HTMLInputElement>) {
  const input = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
  input.showPicker?.();
}

const SESSION_STATUSES = [
  { value: "planned", label: "Planifiée" },
  { value: "open", label: "Ouverte aux inscriptions" },
  { value: "full", label: "Complète" },
  { value: "closed", label: "Clôturée" },
  { value: "cancelled", label: "Annulée" },
];

function statusBadge(status: string) {
  const colors: Record<string, { bg: string; fg: string }> = {
    planned: { bg: "#e0e7ff", fg: "#3730a3" },
    open: { bg: "#dcfce7", fg: "#166534" },
    full: { bg: "#fef3c7", fg: "#92400e" },
    closed: { bg: "#e5e7eb", fg: "#374151" },
    cancelled: { bg: "#fee2e2", fg: "#991b1b" },
  };
  const c = colors[status] ?? colors.planned;
  const label = SESSION_STATUSES.find((s) => s.value === status)?.label ?? status;
  return (
    <span
      className="px-2 py-0.5 rounded text-xs font-medium"
      style={{ backgroundColor: c.bg, color: c.fg }}
    >
      {label}
    </span>
  );
}

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function fmtDateInput(s: string) {
  // Extrait la date (YYYY-MM-DD) en fuseau Europe/Paris, cohérent avec
  // l'affichage de la liste (fmtDate). Un simple slice(0,10) lirait la date
  // UTC : comme les dates sont stockées à minuit Paris (= 22:00 UTC la veille
  // en été), on récupérait le jour précédent → décalage d'un jour dans le form.
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(s));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

type FormState = {
  formationId: string;
  code: string;
  dateDebut: string;
  dateFin: string;
  capacite: string;
  lieu: string;
  horaires: string;
  status: string;
  trainerId: string;
  trainerFeeAmount: string;  // saisie texte, parsée en number à l'envoi
  notes: string;
};

const DEFAULT_LIEU = "39 bis rue Robert Creuzet, 47200 MARMANDE";
const DEFAULT_HORAIRES = "9h00 - 17h00";

function emptyForm(formationId = ""): FormState {
  return {
    formationId,
    code: "",
    dateDebut: "",
    dateFin: "",
    capacite: "8",
    lieu: DEFAULT_LIEU,
    horaires: DEFAULT_HORAIRES,
    status: "planned",
    trainerId: "",
    trainerFeeAmount: "",
    notes: "",
  };
}

function SessionsPageInner() {
  const searchParams = useSearchParams();
  const filterFormationId = searchParams.get("formationId") ?? "";

  const [sessions, setSessions] = useState<Session[]>([]);
  const [formations, setFormations] = useState<Formation[]>([]);
  const [loading, setLoading] = useState(true);
  const [trainers, setTrainers] = useState<TrainerOption[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(filterFormationId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    Promise.all([
      fetchSessions(filterFormationId, ac.signal),
      fetchFormations(ac.signal),
      fetchTrainers(ac.signal),
    ]).finally(() => setLoading(false));
    return () => ac.abort();
  }, [filterFormationId]);

  async function fetchSessions(formationId?: string, signal?: AbortSignal) {
    try {
      const url = formationId
        ? `/api/admin/sessions?formationId=${formationId}`
        : "/api/admin/sessions";
      const data = await apiFetch<{ sessions?: Session[] }>(url, { signal });
      if (Array.isArray(data.sessions)) setSessions(data.sessions);
    } catch (err) {
      if (isAbortError(err)) return;
      console.error(err);
    }
  }

  async function fetchFormations(signal?: AbortSignal) {
    try {
      const data = await apiFetch<{ formations?: Formation[] }>("/api/admin/formations", { signal });
      if (Array.isArray(data.formations)) setFormations(data.formations);
    } catch (err) {
      if (isAbortError(err)) return;
      console.error(err);
    }
  }

  async function fetchTrainers(signal?: AbortSignal) {
    try {
      const data = await apiFetch<{ trainers?: TrainerOption[] }>("/api/admin/trainers", { signal });
      if (Array.isArray(data.trainers)) setTrainers(data.trainers);
    } catch (err) {
      if (isAbortError(err)) return;
      console.error(err);
    }
  }

  function toFormState(s: Session): FormState {
    return {
      formationId: s.formationId,
      code: s.code,
      dateDebut: fmtDateInput(s.dateDebut),
      dateFin: fmtDateInput(s.dateFin),
      capacite: s.capacite.toString(),
      lieu: s.lieu,
      horaires: s.horaires,
      status: s.status,
      trainerId: s.trainerId ?? "",
      trainerFeeAmount: s.trainerFeeAmount != null ? String(s.trainerFeeAmount) : "",
      notes: s.notes,
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      // Si formateur externe sélectionné, on parse le montant HT à persister
      // sur la session (le contrat de sous-traitance sera envoyé plus tard, au
      // seuil d'inscrits ou manuellement — Qualiopi ind. 27).
      const selectedTrainer = trainers.find((t) => t.id === form.trainerId);
      const feeRaw = form.trainerFeeAmount.replace(",", ".").trim();
      const feeNumber = feeRaw === "" ? null : parseFloat(feeRaw);
      const trainerFeeAmount =
        selectedTrainer?.isExternal && feeNumber != null && !Number.isNaN(feeNumber) && feeNumber > 0
          ? feeNumber
          : null;

      const payload = {
        formationId: form.formationId,
        code: form.code.trim(),
        // Dates civiles (jour seul) stockées à MIDI UTC : ainsi la date est
        // identique quel que soit le fuseau de lecture (UTC serveur comme
        // Europe/Paris) → plus de décalage d'un jour dans le formulaire, les
        // mails ou les documents générés (convention, contrat, convocation…).
        dateDebut: new Date(form.dateDebut + "T12:00:00.000Z").toISOString(),
        dateFin: new Date(form.dateFin + "T12:00:00.000Z").toISOString(),
        capacite: parseInt(form.capacite, 10) || 8,
        lieu: form.lieu.trim(),
        horaires: form.horaires.trim(),
        status: form.status,
        trainerId: form.trainerId === "" ? null : form.trainerId,
        trainerFeeAmount,
        notes: form.notes.trim(),
      };
      const method = editingId ? "PUT" : "POST";
      const body = editingId
        ? {
            id: editingId,
            code: payload.code,
            dateDebut: payload.dateDebut,
            dateFin: payload.dateFin,
            capacite: payload.capacite,
            lieu: payload.lieu,
            horaires: payload.horaires,
            status: payload.status,
            trainerId: payload.trainerId,
            trainerFeeAmount: payload.trainerFeeAmount,
            notes: payload.notes,
          }
        : payload;
      const data = await apiFetch<{
        trainerNotified?:
          | { status: "sent"; emailSent?: boolean; error?: string }
          | { status: "deferred" }
          | { status: "already_sent" }
          | null;
      }>("/api/admin/sessions", { method, body });
      // Le mail formateur ne part qu'à l'ouverture des inscriptions. On
      // l'indique dans le toast pour que l'admin sache à quoi s'attendre.
      const notif = data.trainerNotified;
      let trainerNote = "";
      if (notif?.status === "deferred") {
        trainerNote = " · Le formateur sera prévenu par mail à l'ouverture des inscriptions";
      } else if (notif?.status === "sent") {
        if (notif.emailSent) {
          trainerNote = " · Formateur prévenu par mail ✓";
        } else if (notif.error) {
          trainerNote = ` · Mail formateur en erreur (${String(notif.error).slice(0, 60)})`;
        }
      }
      setFeedback({
        type: "success",
        msg: (editingId ? "Session mise à jour" : "Session créée") + trainerNote,
      });
      setForm(emptyForm(filterFormationId));
      setEditingId(null);
      setShowForm(false);
      await fetchSessions(filterFormationId);
      setTimeout(() => setFeedback(null), 5000);
    } catch (err) {
      console.error(err);
      setError(apiErrorMessage(err, "Erreur connexion"));
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(s: Session) {
    setEditingId(s.id);
    setForm(toFormState(s));
    setShowForm(true);
    setError("");
  }

  async function handleRegenerateTrainerContract(s: Session) {
    // Si la session n'a pas encore de montant HT saisi, on prompt à la volée.
    let amount = s.trainerFeeAmount;
    if (amount == null || amount <= 0) {
      const input = prompt(
        `Montant HT du contrat de sous-traitance pour ${s.trainerNomComplet || "ce formateur"} (€) ?`,
        ""
      );
      if (!input) return;
      const parsed = parseFloat(input.replace(",", "."));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFeedback({ type: "error", msg: "Montant invalide" });
        setTimeout(() => setFeedback(null), 4000);
        return;
      }
      amount = parsed;
    }
    if (!confirm(`Générer + envoyer le contrat de sous-traitance (${amount} € HT) à ${s.trainerNomComplet} ?`)) return;
    try {
      const data = await apiFetch<{
        contractGenerated?: boolean;
        contractSkipReason?: string;
        emailSent?: boolean;
        procedureAttached?: boolean;
        error?: string;
      }>(`/api/admin/sessions/${s.id}/regenerate-trainer-contract`, {
        method: "POST",
        body: { trainerFeeAmount: amount },
      });
      let msg = "Contrat ST ";
      if (data.contractGenerated) {
        msg += data.procedureAttached
          ? "généré + mail envoyé avec la procédure violences ✓"
          : "généré + mail envoyé ✓ — ⚠ SANS la procédure violences (ID non configuré ou fichier inaccessible, voir Paramètres communs → Drive)";
      }
      else if (data.contractSkipReason) msg += `non généré : ${data.contractSkipReason}`;
      else if (data.emailSent) msg += "mail envoyé (sans PJ)";
      else msg += `erreur : ${data.error || "?"}`;
      setFeedback({ type: data.contractGenerated || data.emailSent ? "success" : "error", msg });
      await fetchSessions(filterFormationId);
      setTimeout(() => setFeedback(null), 6000);
    } catch (err) {
      console.error(err);
      setFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
      setTimeout(() => setFeedback(null), 4000);
    }
  }

  async function handlePreviewTrainerContract(s: Session) {
    // Génère le contrat SANS l'envoyer au formateur ni marquer comme envoyé :
    // il part à une adresse de prévisualisation (par défaut l'admin).
    let amount = s.trainerFeeAmount;
    if (amount == null || amount <= 0) {
      const input = prompt(
        `Montant HT du contrat de sous-traitance pour ${s.trainerNomComplet || "ce formateur"} (€) ?`,
        ""
      );
      if (!input) return;
      const parsed = parseFloat(input.replace(",", "."));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFeedback({ type: "error", msg: "Montant invalide" });
        setTimeout(() => setFeedback(null), 4000);
        return;
      }
      amount = parsed;
    }
    const to = prompt(
      "Adresse pour recevoir la prévisualisation du contrat (laisser vide = adresse admin par défaut) :",
      ""
    );
    if (to === null) return; // Annulé
    try {
      const data = await apiFetch<{
        success?: boolean;
        previewSentTo?: string;
        filename?: string;
        procedureAttached?: boolean;
        error?: string;
      }>(
        `/api/admin/sessions/${s.id}/preview-trainer-contract`,
        {
          method: "POST",
          body: { trainerFeeAmount: amount, ...(to.trim() ? { to: to.trim() } : {}) },
        }
      );
      setFeedback({
        type: data.success ? "success" : "error",
        msg: data.success
          ? `Prévisualisation envoyée à ${data.previewSentTo} ✓ (formateur non notifié)${
              data.procedureAttached ? "" : " — ⚠ SANS la procédure violences (voir Paramètres communs → Drive)"
            }`
          : `Erreur : ${data.error || "?"}`,
      });
      setTimeout(() => setFeedback(null), 6000);
    } catch (err) {
      console.error(err);
      setFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
      setTimeout(() => setFeedback(null), 5000);
    }
  }

  async function handleDelete(id: string, traineeCount: number) {
    const msg = traineeCount > 0
      ? `Supprimer cette session ? ${traineeCount} stagiaire(s) liés seront aussi supprimés.`
      : "Supprimer cette session ?";
    if (!confirm(msg)) return;
    try {
      await apiFetch(`/api/admin/sessions?id=${id}`, { method: "DELETE" });
      setFeedback({ type: "success", msg: "Session supprimée" });
      await fetchSessions(filterFormationId);
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      console.error(err);
      setFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur suppression") });
      setTimeout(() => setFeedback(null), 5000);
    }
  }

  function handleCancel() {
    setForm(emptyForm(filterFormationId));
    setEditingId(null);
    setShowForm(false);
    setError("");
  }

  const filterFormation = filterFormationId
    ? formations.find((f) => f.id === filterFormationId)
    : null;

  // Suggestion live du code session (sans gérer la collision côté client — le serveur le fait)
  const selectedFormation = formations.find((f) => f.id === form.formationId);
  const suggestedCode = selectedFormation && form.dateDebut
    ? `${selectedFormation.code}-${form.dateDebut.slice(0, 7)}`
    : "";

  if (loading) {
    return <div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold" style={{ color: "#1f2244" }}>
            {filterFormation
              ? <>Sessions <span style={{ color: "#727485", fontWeight: 400 }}>· {filterFormation.nomLong}</span></>
              : "Sessions de formation"}
          </h1>
          {!filterFormation && (
            <p className="text-sm mt-1" style={{ color: "#727485" }}>
              Toutes les sessions, toutes formations confondues
            </p>
          )}
          {filterFormationId && (
            <Link
              href="/admin/formations/sessions"
              className="text-xs mt-1 inline-block underline"
              style={{ color: "#727485" }}
            >
              ← Voir toutes les sessions
            </Link>
          )}
        </div>
        <div className="flex gap-2">
          {!showForm && formations.length > 0 && (
            <button
              onClick={() => {
                setForm(emptyForm(filterFormationId || formations[0]?.id || ""));
                setShowForm(true);
              }}
              className="px-4 py-2 rounded-full text-sm font-medium"
              style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
            >
              + Nouvelle session
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-4 p-3 rounded-lg text-sm ${
            feedback.type === "success" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {formations.length === 0 && (
        <div className="mb-6 p-4 rounded-lg bg-yellow-50 text-yellow-800 text-sm">
          Aucune formation dans le catalogue.{" "}
          <Link href="/admin/formations/catalogue" className="underline">
            Crée une formation
          </Link>{" "}
          avant d&apos;ajouter une session.
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-8 p-6 rounded-lg border space-y-4"
          style={{ borderColor: "#e5e7eb", backgroundColor: "#fafbff" }}
        >
          <h2 className="text-xl font-semibold" style={{ color: "#1f2244" }}>
            {editingId ? "Modifier la session" : "Nouvelle session"}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Formation" required>
              <select
                value={form.formationId}
                onChange={(e) => {
                  const formationId = e.target.value;
                  const f = formations.find((x) => x.id === formationId);
                  setForm((prev) => {
                    if (!f || !prev.dateDebut || editingId) return { ...prev, formationId };
                    return { ...prev, formationId, dateFin: addDays(prev.dateDebut, f.dureeJours - 1) };
                  });
                }}
                disabled={!!editingId}
                className="input"
                required
              >
                <option value="">— Sélectionner —</option>
                {formations
                  // Cache les formations archivées du sélecteur — sauf si on
                  // édite une session déjà liée à une formation archivée
                  // (sinon le select se vide et la formation actuelle disparaît).
                  .filter((f) => f.active || f.id === form.formationId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} — {f.nomLong}
                      {!f.active ? " (archivée)" : ""}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Code session">
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder={suggestedCode || "auto-généré"}
                className="input"
              />
              {!editingId && !form.code && suggestedCode && (
                <p className="text-xs mt-1" style={{ color: "#727485" }}>
                  Sera généré : <code>{suggestedCode}</code>
                  {" (suffixe -2, -3... si déjà pris)"}
                </p>
              )}
            </Field>
            <Field label="Date début" required>
              <input
                type="date"
                value={form.dateDebut}
                onChange={(e) => {
                  const dateDebut = e.target.value;
                  setForm((prev) => {
                    const f = formations.find((x) => x.id === prev.formationId);
                    if (!f || !dateDebut || editingId) return { ...prev, dateDebut };
                    return { ...prev, dateDebut, dateFin: addDays(dateDebut, f.dureeJours - 1) };
                  });
                }}
                onClick={openDatePicker}
                onFocus={openDatePicker}
                className="input"
                required
              />
            </Field>
            <Field label="Date fin" required>
              <input
                type="date"
                value={form.dateFin}
                onChange={(e) => setForm({ ...form, dateFin: e.target.value })}
                onClick={openDatePicker}
                onFocus={openDatePicker}
                className="input"
                required
              />
            </Field>
            <Field label="Capacité (places)">
              <input
                type="number"
                min="1"
                value={form.capacite}
                onChange={(e) => setForm({ ...form, capacite: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Statut">
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="input"
              >
                {SESSION_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Formateur" full>
              <select
                value={form.trainerId}
                onChange={(e) => setForm({ ...form, trainerId: e.target.value })}
                className="input"
              >
                <option value="">— Aucun formateur assigné —</option>
                {trainers
                  .filter((t) => t.active || t.id === form.trainerId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.prenom} {t.nom}
                      {t.isExternal ? " — externe" : ""}
                      {!t.active ? " (désactivé)" : ""}
                    </option>
                  ))}
              </select>
            </Field>

            {/* === Qualiopi ind. 27 — Montant HT si formateur externe ===
                On saisit le montant HT du contrat. Le contrat n'est PAS envoyé
                à l'assignation : il part automatiquement quand le seuil
                d'inscrits de la formation est atteint (formation confirmée),
                ou manuellement via le bouton « contrat de sous-traitance ». */}
            {(() => {
              const selected = trainers.find((t) => t.id === form.trainerId);
              if (!selected?.isExternal) return null;
              return (
                <Field label="Montant HT du contrat de sous-traitance (€)" full>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.trainerFeeAmount}
                    onChange={(e) => setForm({ ...form, trainerFeeAmount: e.target.value })}
                    placeholder="ex : 1250.00"
                    className="input"
                  />
                  <p className="text-xs mt-1.5" style={{ color: "#92400e" }}>
                    📎 Formateur externe : le contrat de sous-traitance sera envoyé
                    automatiquement quand la formation atteint son seuil d&apos;inscrits
                    (réglable dans le catalogue), ou manuellement via le bouton dédié.
                    Renseigne le montant HT dès maintenant.
                  </p>
                </Field>
              );
            })()}
            <Field label="Lieu" full>
              <input
                type="text"
                value={form.lieu}
                onChange={(e) => setForm({ ...form, lieu: e.target.value })}
                placeholder="39 bis rue Robert Creuzet, 47200 MARMANDE"
                className="input"
              />
            </Field>
            <Field label="Horaires" full>
              <input
                type="text"
                value={form.horaires}
                onChange={(e) => setForm({ ...form, horaires: e.target.value })}
                placeholder="9h00 - 17h30"
                className="input"
              />
            </Field>
            <Field label="Notes internes" full>
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
                className="input"
              />
            </Field>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-full text-sm font-medium disabled:opacity-50"
              style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
            >
              {saving ? "Enregistrement..." : editingId ? "Mettre à jour" : "Créer"}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-full text-sm font-medium border"
              style={{ borderColor: "#d1d5db", color: "#374151" }}
            >
              Annuler
            </button>
          </div>

          <style jsx>{`
            .input {
              width: 100%;
              padding: 0.5rem 0.75rem;
              border: 1px solid #d1d5db;
              border-radius: 0.5rem;
              font-size: 0.875rem;
              background-color: white;
            }
            .input:focus {
              outline: 2px solid #7dcef5;
              outline-offset: 1px;
            }
            .input:disabled {
              background-color: #f3f4f6;
              color: #9ca3af;
            }
          `}</style>
        </form>
      )}

      {showForm ? null : sessions.length === 0 ? (
        <div
          className="text-center py-12 border rounded-lg text-sm"
          style={{ borderColor: "#e5e7eb", color: "#727485" }}
        >
          {filterFormationId
            ? "Aucune session pour cette formation."
            : "Aucune session. Crée la première via « + Nouvelle session »."}
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="p-4 rounded-xl border flex items-start justify-between gap-4 flex-wrap"
              style={{ borderColor: "#e5e7eb", backgroundColor: "white" }}
            >
              <div className="flex-1 min-w-0">
                {/* En-tête : code de session (mono, = identifiant) + statut */}
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span
                    className="font-jetbrains text-[11px] px-2 py-0.5 rounded"
                    style={{ backgroundColor: "#eef1f6", color: "#1f2244" }}
                  >
                    {s.code}
                  </span>
                  {statusBadge(s.status)}
                </div>
                {/* Titre : nom de la formation (ce qu'on cherche du regard) */}
                <h3 className="text-[15px] font-semibold leading-snug" style={{ color: "#1f2244" }}>
                  {s.formationNomLong}
                  <span className="ml-2 text-xs font-normal font-jetbrains" style={{ color: "#9ca3af" }}>
                    {s.formationCode}
                  </span>
                </h3>
                {/* Infos structurées (sans-serif, libellé clair + valeur) */}
                <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2.5 text-sm">
                  <span>
                    <span style={{ color: "#9ca3af" }}>Dates </span>
                    <span style={{ color: "#374151" }}>{fmtDate(s.dateDebut)} → {fmtDate(s.dateFin)}</span>
                  </span>
                  <span>
                    <span style={{ color: "#9ca3af" }}>Lieu </span>
                    <span style={{ color: "#374151" }}>
                      {s.lieu || "non précisé"}{s.horaires && ` · ${s.horaires}`}
                    </span>
                  </span>
                  <span>
                    <span style={{ color: "#9ca3af" }}>Stagiaires </span>
                    <span className="font-medium" style={{ color: s.traineeCount >= s.capacite ? "#166534" : "#1f2244" }}>
                      {s.traineeCount} / {s.capacite}
                    </span>
                  </span>
                  <span>
                    <span style={{ color: "#9ca3af" }}>Formateur </span>
                    {s.trainerNomComplet
                      ? <span style={{ color: "#374151" }}>{s.trainerNomComplet}</span>
                      : <span style={{ color: "#9ca3af" }}>—</span>}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Primaire = cyan plein */}
                <Link
                  href={`/admin/formations/sessions/${s.id}`}
                  className="text-xs px-3.5 py-1.5 rounded-full font-medium cursor-pointer"
                  style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
                >
                  Détails
                </Link>
                {s.trainerIsExternal && (
                  <>
                    <button
                      onClick={() => handlePreviewTrainerContract(s)}
                      className="text-xs px-3 py-1.5 rounded-full cursor-pointer"
                      style={{ backgroundColor: "#e0e7ff", color: "#3730a3" }}
                      title="Générer le contrat et me l'envoyer pour relecture, SANS l'envoyer au formateur (n'affecte pas l'envoi auto)"
                    >
                      👁 Prévisualiser
                    </button>
                    <button
                      onClick={() => handleRegenerateTrainerContract(s)}
                      className="text-xs px-3 py-1.5 rounded-full cursor-pointer"
                      style={{ backgroundColor: "#fef3c7", color: "#92400e" }}
                      title="(Re)générer + envoyer le contrat de sous-traitance au formateur externe"
                    >
                      📎 Contrat ST
                    </button>
                  </>
                )}
                {/* Secondaire = contour cyan */}
                <button
                  onClick={() => handleEdit(s)}
                  className="text-xs px-3.5 py-1.5 rounded-full cursor-pointer"
                  style={{ backgroundColor: "transparent", border: "1px solid #7dcef5", color: "#1f2244" }}
                >
                  Modifier
                </button>
                <button
                  onClick={() => handleDelete(s.id, s.traineeCount)}
                  className="text-xs px-3 py-1.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Supprimer
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  required,
  full,
  children,
}: {
  label: string;
  required?: boolean;
  full?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="block text-xs font-medium mb-1" style={{ color: "#374151" }}>
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      {children}
    </div>
  );
}

export default function SessionsPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>}>
      <SessionsPageInner />
    </Suspense>
  );
}
