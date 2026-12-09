"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, apiErrorMessage, isAbortError } from "@/lib/api-client";
import { hasFinanceurExterne } from "@/lib/financeur";

interface TraineeDetail {
  id: string;
  inscriptionType: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  statutActuel: string;
  modeFinancement: string;
  kairosId: string;
  financeurEmail: string;
  raisonSociale: string;
  siret: string;
  adresseSiege: string;
  domaineActivite: string;
  contactAdmin: string;
  referentEmail: string;
  adressePostale: string;
  psh: boolean;
  besoinsAdaptation: string;
  isTest: boolean;
  attentes: string;
  formation: { code: string; nomLong: string };
  session: { code: string };
}

const STATUTS_ACTUELS = [
  "Salarié (CDI, CDD)",
  "Intermittent du spectacle",
  "Indépendant / Auto-entrepreneur / Libéral",
  "Demandeur d'emploi",
  "Particulier (Étudiant, autre)",
];

const MODES_FINANCEMENT = [
  "Fonds propres entreprise",
  "AFDAS (Intermittents)",
  "OPCO entreprise",
  "France Travail",
  "Financement personnel",
];

export default function TraineeEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [trainee, setTrainee] = useState<TraineeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    apiFetch<{ trainee: TraineeDetail }>(`/api/admin/trainees/${id}`, { signal: ac.signal })
      .then((data) => setTrainee(data.trainee))
      .catch((err) => {
        if (isAbortError(err)) return;
        setError(apiErrorMessage(err, "Stagiaire introuvable"));
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!trainee) return;
    setSaving(true);
    setError("");
    try {
      const payload = {
        nom: trainee.nom,
        prenom: trainee.prenom,
        email: trainee.email,
        telephone: trainee.telephone,
        statutActuel: trainee.statutActuel,
        modeFinancement: trainee.modeFinancement,
        kairosId: trainee.kairosId,
        financeurEmail: (trainee.financeurEmail || "").trim(),
        raisonSociale: trainee.raisonSociale,
        siret: trainee.siret,
        adresseSiege: trainee.adresseSiege,
        domaineActivite: trainee.domaineActivite,
        contactAdmin: trainee.contactAdmin,
        referentEmail: trainee.referentEmail,
        adressePostale: trainee.adressePostale,
        psh: trainee.psh,
        besoinsAdaptation: trainee.besoinsAdaptation,
        isTest: trainee.isTest,
        attentes: trainee.attentes,
      };
      await apiFetch(`/api/admin/trainees/${id}`, { method: "PUT", body: payload });
      setFeedback({ type: "success", msg: "Fiche mise à jour" });
      setTimeout(() => router.push(`/admin/formations/trainees/${id}`), 800);
    } catch (err) {
      setError(apiErrorMessage(err, "Erreur de connexion"));
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof TraineeDetail>(field: K, value: TraineeDetail[K]) {
    setTrainee((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  if (loading) {
    return <div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>;
  }
  if (error || !trainee) {
    return (
      <div className="text-center py-12">
        <p className="text-sm" style={{ color: "#727485" }}>{error || "Stagiaire introuvable"}</p>
        <Link href="/admin/formations/sessions" className="mt-4 inline-block underline text-sm" style={{ color: "#1f2244" }}>
          ← Retour
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold" style={{ color: "#1f2244" }}>
          Modifier · {trainee.prenom} {trainee.nom}
        </h1>
        <p className="text-sm mt-1" style={{ color: "#727485" }}>
          {trainee.formation.nomLong} · session {trainee.session.code}
        </p>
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
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-800 text-sm">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Section title="Identité et contact">
          <Grid>
            <Field label="Prénom" required>
              <input type="text" value={trainee.prenom} onChange={(e) => update("prenom", e.target.value)} className="input" required />
            </Field>
            <Field label="Nom" required>
              <input type="text" value={trainee.nom} onChange={(e) => update("nom", e.target.value)} className="input" required />
            </Field>
            <Field label="Email" required>
              <input type="email" value={trainee.email} onChange={(e) => update("email", e.target.value)} className="input" required />
            </Field>
            <Field label="Téléphone">
              <input type="tel" value={trainee.telephone} onChange={(e) => update("telephone", e.target.value)} className="input" />
            </Field>
            <Field label="Statut actuel" full>
              <select value={trainee.statutActuel} onChange={(e) => update("statutActuel", e.target.value)} className="input">
                <option value="">—</option>
                {STATUTS_ACTUELS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
          </Grid>
        </Section>

        {trainee.inscriptionType === "entreprise" ? (
          <Section title="Entreprise (facturation)">
            <Grid>
              <Field label="Raison sociale">
                <input type="text" value={trainee.raisonSociale} onChange={(e) => update("raisonSociale", e.target.value)} className="input" />
              </Field>
              <Field label="SIRET">
                <input
                  type="text"
                  value={trainee.siret}
                  onChange={(e) => update("siret", e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Adresse du siège" full>
                <input type="text" value={trainee.adresseSiege} onChange={(e) => update("adresseSiege", e.target.value)} className="input" />
              </Field>
              <Field label="Domaine d'activité" full>
                <input type="text" value={trainee.domaineActivite} onChange={(e) => update("domaineActivite", e.target.value)} className="input" />
              </Field>
              <Field label="Contact administratif" hint="Nom, téléphone et email du référent si différent du stagiaire" full>
                <input type="text" value={trainee.contactAdmin} onChange={(e) => update("contactAdmin", e.target.value)} className="input" />
              </Field>
              <Field label="E-mail du référent / commanditaire (employeur)" hint="Destinataire de la CONVENTION de formation (c'est l'employeur qui la signe) et de l'enquête de satisfaction entreprise. À compléter ici si non renseigné à l'inscription." full>
                <input type="email" value={trainee.referentEmail} onChange={(e) => update("referentEmail", e.target.value)} className="input" placeholder="referent@entreprise.fr" />
              </Field>
            </Grid>
          </Section>
        ) : (
          <Section title="Particulier (facturation)">
            <Grid>
              <Field label="Adresse postale" full>
                <input type="text" value={trainee.adressePostale} onChange={(e) => update("adressePostale", e.target.value)} className="input" />
              </Field>
            </Grid>
          </Section>
        )}

        <Section title="Financement">
          <Field label="Mode de financement">
            <select value={trainee.modeFinancement} onChange={(e) => update("modeFinancement", e.target.value)} className="input">
              <option value="">—</option>
              {MODES_FINANCEMENT.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </Field>
          {trainee.modeFinancement === "France Travail" && (
            <div className="mt-3">
              <Field
                label="Identifiant Kairos (AIF)"
                hint="N° de dossier Kairos / France Travail. Sert à déposer le devis sur la plateforme pour signature en ligne."
              >
                <input
                  type="text"
                  value={trainee.kairosId}
                  onChange={(e) => update("kairosId", e.target.value)}
                  className="input"
                />
              </Field>
            </div>
          )}
          {(hasFinanceurExterne(trainee.modeFinancement) || trainee.financeurEmail) && (
            <div className="mt-3">
              <Field
                label="E-mail du contact chez le financeur"
                hint="Conseiller OPCO, AFDAS ou France Travail qui suit le dossier. Il reçoit l'enquête de satisfaction financeur (Qualiopi ind. 30), en même temps que l'éval à froid. Sans ce contact, le financeur n'est pas sollicité."
                full
              >
                <input
                  type="email"
                  value={trainee.financeurEmail || ""}
                  onChange={(e) => update("financeurEmail", e.target.value)}
                  className="input"
                  placeholder="conseiller@opco.fr"
                />
              </Field>
            </div>
          )}
        </Section>

        <Section title="Accessibilité">
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={trainee.psh}
                onChange={(e) => update("psh", e.target.checked)}
              />
              <span style={{ color: "#1f2244" }}>Situation de handicap signalée</span>
            </label>
            <Field label="Besoins d'adaptation" full>
              <textarea
                value={trainee.besoinsAdaptation}
                onChange={(e) => update("besoinsAdaptation", e.target.value)}
                rows={2}
                className="input"
              />
            </Field>
          </div>
        </Section>

        <Section title="Attentes du stagiaire">
          <textarea
            value={trainee.attentes}
            onChange={(e) => update("attentes", e.target.value)}
            rows={3}
            className="input"
          />
        </Section>

        <Section title="Stagiaire de test">
          <label className="inline-flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={trainee.isTest}
              onChange={(e) => update("isTest", e.target.checked)}
              className="mt-1"
            />
            <span style={{ color: "#1f2244" }}>
              Marquer comme stagiaire de test
              <span className="block text-xs mt-0.5" style={{ color: "#727485" }}>
                Le parcours reste pleinement fonctionnel (devis, documents…), mais ce stagiaire
                est exclu des statistiques Qualiopi, du BPF, du dashboard et des relances automatiques.
              </span>
            </span>
          </label>
        </Section>

        <div className="flex justify-between gap-2">
          <Link
            href={`/admin/formations/trainees/${id}`}
            className="px-4 py-2 rounded-full text-sm font-medium border cursor-pointer"
            style={{ borderColor: "#d1d5db", color: "#374151" }}
          >
            Annuler
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-full text-sm font-medium cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
          >
            {saving ? "Enregistrement..." : "Enregistrer les modifications"}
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
        `}</style>
      </form>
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
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>;
}

function Field({
  label,
  hint,
  required,
  full,
  children,
}: {
  label: string;
  hint?: string;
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
      {hint && (
        <p className="text-xs mt-1" style={{ color: "#9ca3af" }}>{hint}</p>
      )}
    </div>
  );
}
