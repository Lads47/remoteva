"use client";

// Bilan annuel des heures non réalisées (Qualiopi V10, indicateur 32) :
// sessions terminées dans l'année, stagiaires concernés, motifs et suites
// données. Sert de support à la revue annuelle (audit interne).

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, apiErrorMessage, isAbortError } from "@/lib/api-client";
import HeuresNonRealiseesTable, {
  HeuresSummary,
  type HeuresRow,
  type HeuresTotals,
} from "@/components/admin/HeuresNonRealiseesTable";

interface SessionHeures {
  sessionId: string;
  code: string;
  formationNomLong: string;
  dateDebut: string;
  dateFin: string;
  terminee: boolean;
  rows: HeuresRow[];
  totals: HeuresTotals;
}
interface YearHeures {
  year: number;
  sessions: SessionHeures[];
  totals: HeuresTotals;
}

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

export default function HeuresNonRealiseesPage() {
  // useSearchParams exige une frontière Suspense (prérendu Next).
  return (
    <Suspense fallback={<p className="text-sm" style={{ color: "#727485" }}>Chargement...</p>}>
      <HeuresNonRealiseesInner />
    </Suspense>
  );
}

function HeuresNonRealiseesInner() {
  const searchParams = useSearchParams();
  const currentYear = new Date().getFullYear();
  const initial = Number(searchParams.get("year")) || currentYear;
  const [year, setYear] = useState(initial);
  const [data, setData] = useState<YearHeures | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    apiFetch<YearHeures>(`/api/admin/formations/heures-non-realisees?year=${year}`, { signal: ac.signal })
      .then(setData)
      .catch((err) => {
        if (isAbortError(err)) return;
        setError(apiErrorMessage(err, "Erreur de chargement"));
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [year]);

  const years = [currentYear, currentYear - 1, currentYear - 2];
  if (!years.includes(year)) years.push(year);

  return (
    <div>
      <div className="flex items-start justify-between gap-4 flex-wrap mb-2">
        <h1 className="text-3xl font-bold" style={{ color: "#1f2244" }}>Heures non réalisées</h1>
        <select
          value={year}
          onChange={(e) => {
            setLoading(true);
            setError("");
            setYear(Number(e.target.value));
          }}
          className="px-3 py-1.5 rounded-full border text-sm cursor-pointer"
          style={{ borderColor: "#e5e7eb", color: "#1f2244" }}
        >
          {years.sort((a, b) => b - a).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
      <p className="text-sm mb-6" style={{ color: "#727485" }}>
        Absences et départs anticipés relevés à l&apos;émargement, sessions terminées en {year}. Pour chaque stagiaire
        concerné : le motif et la suite donnée (rattrapage, report, relance…). Ce bilan alimente la revue annuelle
        (Qualiopi indicateur 32).
      </p>

      {loading && <p className="text-sm" style={{ color: "#727485" }}>Chargement...</p>}
      {error && <p className="text-sm" style={{ color: "#991b1b" }}>{error}</p>}

      {!loading && data && (
        <>
          <div className="mb-6 p-4 rounded-xl border" style={{ borderColor: "#e5e7eb", backgroundColor: "#fafbff" }}>
            <p className="text-sm font-semibold mb-1" style={{ color: "#1f2244" }}>
              Bilan {data.year} · {data.sessions.length} session{data.sessions.length > 1 ? "s" : ""} ·{" "}
              {data.totals.stagiaires} stagiaire{data.totals.stagiaires > 1 ? "s" : ""}
            </p>
            <HeuresSummary totals={data.totals} />
          </div>

          {data.sessions.length === 0 ? (
            <div className="text-center py-12 border rounded-lg text-sm" style={{ borderColor: "#e5e7eb", color: "#727485" }}>
              Aucune session terminée en {data.year}.
            </div>
          ) : (
            <>
              <label className="inline-flex items-center gap-2 text-xs mb-4 cursor-pointer" style={{ color: "#727485" }}>
                <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
                Afficher aussi les stagiaires sans heure manquante
              </label>
              <div className="space-y-8">
                {data.sessions.map((s) => {
                  const rows = showAll ? s.rows : s.rows.filter((r) => !r.saisie || (r.nonRealisees ?? 0) > 0 || r.motif.trim());
                  return (
                    <section key={s.sessionId}>
                      <div className="flex items-baseline justify-between gap-3 flex-wrap mb-2">
                        <h2 className="text-base font-semibold" style={{ color: "#1f2244" }}>
                          <Link href={`/admin/formations/sessions/${s.sessionId}`} className="hover:underline cursor-pointer">
                            {s.formationNomLong}
                          </Link>
                        </h2>
                        <span className="text-xs font-jetbrains" style={{ color: "#727485" }}>
                          {s.code} · du {fmtDate(s.dateDebut)} au {fmtDate(s.dateFin)}
                        </span>
                      </div>
                      <div className="mb-2">
                        <HeuresSummary totals={s.totals} terminee={s.terminee} />
                      </div>
                      {rows.length > 0 ? (
                        <HeuresNonRealiseesTable rows={rows} />
                      ) : (
                        <p className="text-xs" style={{ color: "#166534" }}>
                          ✓ Aucune heure non réalisée ({s.totals.stagiaires} stagiaire{s.totals.stagiaires > 1 ? "s" : ""}).
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
