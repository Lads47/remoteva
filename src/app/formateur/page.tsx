"use client";

// Accueil de l'espace formateur (lien magique ?token=).
// Ordre : session du jour (ou prochaine) mise en avant avec accès direct à
// l'émargement → autres sessions à venir → mes formations → sessions passées.

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, apiErrorMessage, isAbortError } from "@/lib/api-client";
import { FormateurHeader, InfoItem, tokenQs } from "@/app/formateur/_components/FormateurNav";

interface Trainer {
  id: string;
  prenom: string;
  nom: string;
  email: string;
}

interface TrainerSession {
  id: string;
  code: string;
  formationCode: string;
  formationNomLong: string;
  dateDebut: string;
  dateFin: string;
  lieu: string;
  horaires: string;
  status: string;
  traineeCount: number;
  capacite: number;
  isPast: boolean;
}

interface TrainerFormation {
  id: string;
  code: string;
  nomLong: string;
  description: string;
  dureeJours: number;
}

const STATUS_LABELS: Record<string, string> = {
  planned: "Planifiée",
  open: "Ouverte aux inscriptions",
  full: "Complète",
  closed: "Clôturée",
  cancelled: "Annulée",
};

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

function fmtShort(s: string) {
  return new Date(s).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
}

// Jour civil à Paris (YYYY-MM-DD) : les dates sont stockées à minuit Paris,
// une comparaison en UTC décalerait d'un jour.
function parisDay(d: string | Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d));
}

function daysBetween(fromIso: string, toIso: string) {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

function FormateurHomeInner() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";

  const [trainer, setTrainer] = useState<Trainer | null>(null);
  const [sessions, setSessions] = useState<TrainerSession[]>([]);
  const [formations, setFormations] = useState<TrainerFormation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setError("Lien invalide : token manquant. Contactez Les Ateliers du Stream.");
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    apiFetch<{ trainer: Trainer; sessions?: TrainerSession[]; formations?: TrainerFormation[] }>(
      `/api/formateur/me?token=${encodeURIComponent(token)}`,
      { signal: ac.signal }
    )
      .then((data) => {
        setTrainer(data.trainer);
        setSessions(Array.isArray(data.sessions) ? data.sessions : []);
        setFormations(Array.isArray(data.formations) ? data.formations : []);
      })
      .catch((err) => {
        if (isAbortError(err)) return;
        setError(apiErrorMessage(err, "Accès refusé"));
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#f8fafc" }}>
        <p className="text-sm" style={{ color: "#727485" }}>Chargement...</p>
      </div>
    );
  }

  if (error || !trainer) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: "#f8fafc" }}>
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold" style={{ color: "#1f2244" }}>Accès refusé</h1>
          <p className="mt-2 text-sm" style={{ color: "#727485" }}>
            {error || "Lien invalide."}
          </p>
        </div>
      </div>
    );
  }

  const upcoming = sessions
    .filter((s) => !s.isPast)
    .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  const past = sessions.filter((s) => s.isPast);

  // Session mise en avant : celle en cours aujourd'hui, sinon la prochaine.
  const today = parisDay(new Date());
  const current = upcoming.find((s) => parisDay(s.dateDebut) <= today && today <= parisDay(s.dateFin));
  const next = current ? undefined : upcoming.find((s) => parisDay(s.dateDebut) > today);
  const highlight = current ?? next;
  const otherUpcoming = upcoming.filter((s) => s.id !== highlight?.id);

  return (
    <div className="min-h-screen py-10 px-4" style={{ backgroundColor: "#f8fafc" }}>
      <div className="max-w-3xl mx-auto">
        <FormateurHeader token={token} home />

        <div className="mb-6">
          <h1 className="text-3xl sm:text-4xl font-bold" style={{ color: "#1f2244" }}>
            Bonjour {trainer.prenom}
          </h1>
          <p className="mt-2 text-sm" style={{ color: "#727485" }}>
            Vos sessions de formation : stagiaires, émargement, évaluations et éval à chaud.
          </p>
        </div>

        {highlight && (
          <HighlightCard
            session={highlight}
            token={token}
            inProgress={!!current}
            daysUntil={next ? daysBetween(today, parisDay(next.dateDebut)) : 0}
          />
        )}

        <Section title={highlight ? `Autres sessions à venir (${otherUpcoming.length})` : "Sessions à venir"}>
          {otherUpcoming.length === 0 ? (
            <p className="text-sm" style={{ color: "#727485" }}>
              {highlight ? "Pas d'autre session programmée." : "Aucune session à venir pour le moment."}
            </p>
          ) : (
            <div className="space-y-3">
              {otherUpcoming.map((s) => (
                <SessionCard key={s.id} session={s} token={token} />
              ))}
            </div>
          )}
        </Section>

        {/* Mes formations : contenu pédagogique (grille d'éval + pré-requis),
            indépendamment des sessions. */}
        {formations.length > 0 && (
          <Section title={`Mes formations (${formations.length})`}>
            <div className="space-y-3">
              {formations.map((f) => (
                <FormationCard key={f.id} formation={f} token={token} />
              ))}
            </div>
          </Section>
        )}

        {past.length > 0 && (
          <Section title={`Sessions passées (${past.length})`}>
            <div className="space-y-3">
              {past.map((s) => (
                <SessionCard key={s.id} session={s} token={token} dimmed />
              ))}
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h2 className="text-sm font-semibold uppercase tracking-wide mb-3" style={{ color: "#1f2244" }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function HighlightCard({
  session,
  token,
  inProgress,
  daysUntil,
}: {
  session: TrainerSession;
  token: string;
  inProgress: boolean;
  daysUntil: number;
}) {
  const base = `/formateur/sessions/${session.id}`;
  const badge = inProgress
    ? { text: "En cours aujourd'hui", bg: "#dcfce7", fg: "#166534" }
    : {
        text: daysUntil <= 1 ? "Prochaine session · demain" : `Prochaine session · dans ${daysUntil} jours`,
        bg: "#e0f2fe",
        fg: "#075985",
      };
  return (
    <div className="mb-8 p-5 rounded-xl border-2" style={{ borderColor: "#7dcef5", backgroundColor: "white" }}>
      <span className="inline-block text-xs font-medium px-2.5 py-0.5 rounded-full" style={{ backgroundColor: badge.bg, color: badge.fg }}>
        {badge.text}
      </span>
      <h2 className="mt-2 text-xl font-semibold" style={{ color: "#1f2244" }}>
        {session.formationNomLong}
      </h2>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <InfoItem label="Dates">
          {fmtShort(session.dateDebut)} → {fmtShort(session.dateFin)}
        </InfoItem>
        {session.lieu && <InfoItem label="Lieu">{session.lieu}</InfoItem>}
        {session.horaires && <InfoItem label="Horaires">{session.horaires}</InfoItem>}
        <InfoItem label="Stagiaires">
          {session.traineeCount} / {session.capacite}
        </InfoItem>
      </div>
      <div className="mt-4 flex gap-2 flex-wrap">
        {inProgress ? (
          <>
            {/* Action la plus fréquente sur place : l'émargement du jour */}
            <Link
              href={`${base}/emargement${tokenQs(token)}`}
              className="px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
            >
              ✓ Faire l&apos;émargement
            </Link>
            <Link
              href={`${base}${tokenQs(token)}`}
              className="px-5 py-2.5 rounded-full text-sm font-medium border cursor-pointer"
              style={{ borderColor: "#7dcef5", color: "#1f2244" }}
            >
              Ouvrir la session
            </Link>
          </>
        ) : (
          <Link
            href={`${base}${tokenQs(token)}`}
            className="px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
          >
            Ouvrir la session
          </Link>
        )}
      </div>
    </div>
  );
}

function SessionCard({
  session,
  token,
  dimmed,
}: {
  session: TrainerSession;
  token: string;
  dimmed?: boolean;
}) {
  return (
    <Link
      href={`/formateur/sessions/${session.id}${tokenQs(token)}`}
      className="block p-4 rounded-xl border transition-shadow hover:shadow-md"
      style={{
        borderColor: "#e5e7eb",
        backgroundColor: "white",
        opacity: dimmed ? 0.7 : 1,
      }}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span
          className="font-jetbrains text-[11px] px-2 py-0.5 rounded"
          style={{ backgroundColor: "#eef1f6", color: "#1f2244" }}
        >
          {session.code}
        </span>
        <span className="text-xs" style={{ color: "#727485" }}>
          {STATUS_LABELS[session.status] ?? session.status}
        </span>
      </div>
      <h3 className="mt-1.5 font-semibold text-[15px]" style={{ color: "#1f2244" }}>
        {session.formationNomLong}
      </h3>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <InfoItem label="Dates">
          {fmtDate(session.dateDebut)} → {fmtDate(session.dateFin)}
        </InfoItem>
        {session.lieu && <InfoItem label="Lieu">{session.lieu}</InfoItem>}
        <InfoItem label="Stagiaires">
          {session.traineeCount} / {session.capacite}
        </InfoItem>
      </div>
    </Link>
  );
}

function FormationCard({ formation, token }: { formation: TrainerFormation; token: string }) {
  const qs = tokenQs(token);
  return (
    <div className="p-4 rounded-xl border" style={{ borderColor: "#e5e7eb", backgroundColor: "white" }}>
      <div className="flex items-center gap-2 flex-wrap">
        <span
          className="font-jetbrains text-[11px] px-2 py-0.5 rounded"
          style={{ backgroundColor: "#eef1f6", color: "#1f2244" }}
        >
          {formation.code}
        </span>
        <span className="text-xs" style={{ color: "#9ca3af" }}>
          {formation.dureeJours} jour{formation.dureeJours > 1 ? "s" : ""}
        </span>
      </div>
      <h3 className="mt-1.5 font-semibold text-[15px]" style={{ color: "#1f2244" }}>
        {formation.nomLong}
      </h3>
      <div className="mt-3 flex gap-2 flex-wrap">
        <Link
          href={`/formateur/formations/${formation.id}/evaluation-grid${qs}`}
          className="text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-colors hover:bg-[#eaf6fd]"
          style={{ borderColor: "#7dcef5", color: "#1f2244" }}
        >
          ⚙ Grille d&apos;évaluation
        </Link>
        <Link
          href={`/formateur/formations/${formation.id}/prerequis${qs}`}
          className="text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-colors hover:bg-[#eaf6fd]"
          style={{ borderColor: "#7dcef5", color: "#1f2244" }}
        >
          📋 Pré-requis
        </Link>
      </div>
    </div>
  );
}

export default function FormateurHomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#f8fafc" }}>
          <p className="text-sm" style={{ color: "#727485" }}>Chargement...</p>
        </div>
      }
    >
      <FormateurHomeInner />
    </Suspense>
  );
}
