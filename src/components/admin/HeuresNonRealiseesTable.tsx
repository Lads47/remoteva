"use client";

// Tableau des heures non réalisées (Qualiopi V10, ind. 32) : par stagiaire,
// heures prévues / réalisées / non réalisées (déduites de l'émargement) et
// motif + suite donnée, saisissable ici. Utilisé sur la page session et sur le
// bilan annuel.

import { useState } from "react";
import Link from "next/link";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";

export interface HeuresRow {
  traineeId: string;
  prenom: string;
  nom: string;
  status: string;
  prevues: number;
  realisees: number | null;
  nonRealisees: number | null;
  saisie: boolean;
  absentSlots: number;
  motif: string;
}

export interface HeuresTotals {
  stagiaires: number;
  prevues: number;
  realisees: number;
  nonRealisees: number;
  stagiairesConcernes: number;
  nonSaisis: number;
  motifsManquants: number;
}

export function fmtHeures(h: number | null): string {
  if (h === null) return "—";
  return `${h.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h`;
}

export function HeuresSummary({ totals, terminee = true }: { totals: HeuresTotals; terminee?: boolean }) {
  return (
    <div className="text-xs space-y-1" style={{ color: "#727485" }}>
      <p>
        <strong style={{ color: totals.nonRealisees > 0 ? "#92400e" : "#166534" }}>
          {fmtHeures(totals.nonRealisees)} non réalisée{totals.nonRealisees > 1 ? "s" : ""}
        </strong>{" "}
        sur {fmtHeures(totals.prevues)} prévues
        {totals.stagiairesConcernes > 0 &&
          ` · ${totals.stagiairesConcernes} stagiaire${totals.stagiairesConcernes > 1 ? "s" : ""} concerné${totals.stagiairesConcernes > 1 ? "s" : ""}`}
        {!terminee && " · session en cours : seules les demi-journées déjà marquées absentes comptent"}
      </p>
      {totals.nonSaisis > 0 && (
        <p style={{ color: "#92400e" }}>
          ⚠ {totals.nonSaisis} stagiaire{totals.nonSaisis > 1 ? "s" : ""} sans émargement saisi : heures inconnues,
          hors totaux. Compléter l&apos;émargement.
        </p>
      )}
      {totals.motifsManquants > 0 && (
        <p style={{ color: "#92400e" }}>
          ⚠ {totals.motifsManquants} motif{totals.motifsManquants > 1 ? "s" : ""} à renseigner.
        </p>
      )}
    </div>
  );
}

export default function HeuresNonRealiseesTable({
  rows,
  onMotifSaved,
}: {
  rows: HeuresRow[];
  onMotifSaved?: (traineeId: string, motif: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="text-center py-6 border rounded-lg text-xs" style={{ borderColor: "#e5e7eb", color: "#9ca3af" }}>
        Aucun stagiaire à suivre.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "#e5e7eb" }}>
      <table className="w-full text-sm">
        <thead>
          <tr style={{ backgroundColor: "#fafbff" }}>
            <Th>Stagiaire</Th>
            <Th right>Prévues</Th>
            <Th right>Réalisées</Th>
            <Th right>Non réalisées</Th>
            <Th>Motif et suite donnée</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <Row key={r.traineeId} row={r} onMotifSaved={onMotifSaved} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ row, onMotifSaved }: { row: HeuresRow; onMotifSaved?: (traineeId: string, motif: string) => void }) {
  const [motif, setMotif] = useState(row.motif);
  const [saved, setSaved] = useState(row.motif);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const aSuivre = (row.nonRealisees ?? 0) > 0;
  const dirty = motif.trim() !== saved.trim();

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await apiFetch(`/api/admin/trainees/${row.traineeId}`, {
        method: "PUT",
        body: { motifHeuresNonRealisees: motif.trim() },
      });
      setSaved(motif.trim());
      setMsg({ ok: true, text: "Enregistré ✓" });
      onMotifSaved?.(row.traineeId, motif.trim());
      setTimeout(() => setMsg(null), 3000);
    } catch (err) {
      setMsg({ ok: false, text: apiErrorMessage(err, "Erreur réseau") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="border-t align-top" style={{ borderColor: "#f0f0f5" }}>
      <td className="px-3 py-2">
        <Link href={`/admin/formations/trainees/${row.traineeId}`} className="hover:underline cursor-pointer" style={{ color: "#1f2244" }}>
          {row.prenom} {row.nom}
        </Link>
        {row.status === "abandonne" && (
          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: "#fef2f2", color: "#991b1b" }}>
            Abandon
          </span>
        )}
        {!row.saisie && (
          <div className="text-[11px] mt-0.5" style={{ color: "#92400e" }}>Émargement non saisi</div>
        )}
      </td>
      <td className="px-3 py-2 text-xs text-right tabular-nums" style={{ color: "#727485" }}>{fmtHeures(row.prevues)}</td>
      <td className="px-3 py-2 text-xs text-right tabular-nums" style={{ color: "#727485" }}>{fmtHeures(row.realisees)}</td>
      <td className="px-3 py-2 text-xs text-right tabular-nums font-semibold" style={{ color: aSuivre ? "#92400e" : "#166534" }}>
        {fmtHeures(row.nonRealisees)}
      </td>
      <td className="px-3 py-2 text-xs" style={{ minWidth: 240 }}>
        {aSuivre || saved ? (
          <div className="flex flex-col gap-1">
            <textarea
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="Ex. : malade le 2e jour ; rattrapage proposé sur la session suivante"
              className="w-full px-2 py-1 rounded border text-xs"
              style={{ borderColor: aSuivre && !saved ? "#f59e0b" : "#e5e7eb", color: "#1f2244" }}
            />
            <div className="flex items-center gap-2">
              {dirty && (
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="text-[11px] px-2.5 py-1 rounded-full cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
                >
                  {saving ? "..." : "Enregistrer"}
                </button>
              )}
              {msg && <span className="text-[11px]" style={{ color: msg.ok ? "#166534" : "#991b1b" }}>{msg.text}</span>}
            </div>
          </div>
        ) : (
          <span style={{ color: "#9ca3af" }}>—</span>
        )}
      </td>
    </tr>
  );
}

function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return (
    <th className={`px-3 py-2 text-xs ${right ? "text-right" : "text-left"}`} style={{ color: "#727485" }}>
      {children}
    </th>
  );
}
