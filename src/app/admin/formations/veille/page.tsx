"use client";

// Veille Qualiopi (indicateurs 23 réglementaire, 24 métiers & compétences,
// 25 pédagogique & techno). Remplace l'ancien Google Sheet « Veilles ».
// Le statut suit la checklist d'actions : cocher une action met à jour le
// statut automatiquement (même règle que dans le Sheet).

import { useEffect, useMemo, useState } from "react";
import { apiFetch, apiErrorMessage, isAbortError } from "@/lib/api-client";
import {
  VEILLE_STATUTS,
  VEILLE_TYPES,
  dateToDay,
  fmtVeilleDate,
  staleVeilleTypes,
  summarizeVeille,
  veilleStatutInfo,
  veilleTypeInfo,
  type VeilleAction,
} from "@/lib/veille";
import type { VeilleEntryDTO } from "@/lib/veille-server";

interface FormationOption {
  id: string;
  code: string;
  nomLong: string;
  active: boolean;
}

interface FormState {
  id: string | null;
  date: string;
  type: string;
  source: string;
  lien: string;
  resume: string;
  actions: VeilleAction[];
  notes: string;
  formationId: string;
  statut: string;
}

function emptyForm(): FormState {
  return {
    id: null,
    date: dateToDay(new Date()),
    type: "reglementaire",
    source: "",
    lien: "",
    resume: "",
    actions: [{ label: "Prendre connaissance", done: false }],
    notes: "",
    formationId: "",
    statut: "a_faire",
  };
}

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}


export default function VeillePage() {
  const [entries, setEntries] = useState<VeilleEntryDTO[]>([]);
  const summary = useMemo(() => summarizeVeille(entries), [entries]);
  // Date de référence pour « à actualiser », figée au chargement (pas de Date.now() au rendu)
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const staleTypes = useMemo(() => (loadedAt ? staleVeilleTypes(summary, loadedAt) : []), [summary, loadedAt]);
  const [formations, setFormations] = useState<FormationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  const [typeFilter, setTypeFilter] = useState<string>("");
  const [statutFilter, setStatutFilter] = useState<string>("");
  const [search, setSearch] = useState("");

  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    Promise.all([
      apiFetch<{ entries: VeilleEntryDTO[] }>("/api/admin/veille", { signal: ac.signal }),
      apiFetch<{ formations: FormationOption[] }>("/api/admin/formations", { signal: ac.signal }).catch((err) => {
        if (isAbortError(err)) throw err;
        return { formations: [] as FormationOption[] }; // le sélecteur de formation reste vide, pas bloquant
      }),
    ])
      .then(([v, f]) => {
        setEntries(v.entries);
        setFormations(f.formations);
        setLoadedAt(new Date());
      })
      .catch((err) => {
        if (isAbortError(err)) return;
        setError(apiErrorMessage(err, "Impossible de charger la veille"));
      })
      // Requête annulée (démontage) : ne pas afficher « aucune veille » à tort
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  // Remplace une entrée par sa version à jour (mise à jour fonctionnelle : sûre
  // même si plusieurs cases sont cochées sur des veilles différentes en parallèle)
  function replaceEntry(next: VeilleEntryDTO) {
    setEntries((prev) => prev.map((e) => (e.id === next.id ? next : e)));
  }

  function flash(type: "success" | "error", msg: string) {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), type === "error" ? 6000 : 3500);
  }

  const visible = useMemo(() => {
    const q = normalize(search.trim());
    return entries.filter((e) => {
      if (typeFilter && e.type !== typeFilter) return false;
      if (statutFilter && e.statut !== statutFilter) return false;
      if (q && !normalize(`${e.source} ${e.resume} ${e.notes} ${e.actions.map((a) => a.label).join(" ")}`).includes(q))
        return false;
      return true;
    });
  }, [entries, typeFilter, statutFilter, search]);

  async function toggleAction(entry: VeilleEntryDTO, index: number) {
    const actions = entry.actions.map((a, i) => (i === index ? { ...a, done: !a.done } : a));
    // Mise à jour optimiste, puis valeur serveur (statut recalculé)
    replaceEntry({ ...entry, actions });
    setBusyId(entry.id);
    try {
      const res = await apiFetch<{ entry: VeilleEntryDTO }>(`/api/admin/veille/${entry.id}`, {
        method: "PATCH",
        body: { actions },
      });
      replaceEntry(res.entry);
    } catch (err) {
      replaceEntry(entry); // retour à l'état précédent
      flash("error", apiErrorMessage(err, "Échec de la mise à jour"));
    } finally {
      setBusyId(null);
    }
  }

  async function saveForm() {
    if (!form) return;
    setSaving(true);
    const payload = {
      date: form.date,
      type: form.type,
      source: form.source,
      lien: form.lien,
      resume: form.resume,
      actions: form.actions.filter((a) => a.label.trim()).map((a) => ({ label: a.label.trim(), done: a.done })),
      notes: form.notes,
      formationId: form.formationId || null,
      statut: form.statut,
    };
    try {
      if (form.id) {
        const res = await apiFetch<{ entry: VeilleEntryDTO }>(`/api/admin/veille/${form.id}`, {
          method: "PATCH",
          body: payload,
        });
        // La date a pu changer → on retrie
        setEntries((prev) =>
          prev.map((e) => (e.id === res.entry.id ? res.entry : e)).sort((a, b) => b.date.localeCompare(a.date))
        );
        flash("success", "Veille mise à jour");
      } else {
        const res = await apiFetch<{ entry: VeilleEntryDTO }>("/api/admin/veille", { method: "POST", body: payload });
        setEntries((prev) => [res.entry, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
        flash("success", "Veille ajoutée");
      }
      setForm(null);
    } catch (err) {
      flash("error", apiErrorMessage(err, "Échec de l'enregistrement"));
    } finally {
      setSaving(false);
    }
  }

  async function remove(entry: VeilleEntryDTO) {
    if (!confirm(`Supprimer définitivement la veille « ${entry.source || "sans source"} » du ${fmtVeilleDate(entry.date)} ?`)) return;
    setBusyId(entry.id);
    try {
      await apiFetch(`/api/admin/veille/${entry.id}`, { method: "DELETE" });
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      flash("success", "Veille supprimée");
    } catch (err) {
      flash("error", apiErrorMessage(err, "Échec de la suppression"));
    } finally {
      setBusyId(null);
    }
  }

  function editEntry(e: VeilleEntryDTO) {
    setForm({
      id: e.id,
      date: dateToDay(e.date),
      type: e.type,
      source: e.source,
      lien: e.lien,
      resume: e.resume,
      actions: e.actions,
      notes: e.notes,
      formationId: e.formation?.id ?? "",
      statut: e.statut,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (loading) {
    return <div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>;
  }
  if (error) {
    return <div className="p-4 rounded-lg text-sm bg-red-50 text-red-800">{error}</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-start gap-3 flex-wrap mb-6">
        <div>
          <h1 className="text-3xl font-bold" style={{ color: "#1f2244" }}>
            Veille
          </h1>
          <p className="text-sm mt-1" style={{ color: "#727485" }}>
            Preuves Qualiopi des indicateurs {VEILLE_TYPES.map((t) => t.indicateur).join(", ")} — réglementaire, métiers
            &amp; compétences, pédagogique &amp; techno.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <a
            href="/api/admin/veille/export"
            download
            className="px-4 py-2 rounded-full text-sm font-medium border cursor-pointer"
            style={{ borderColor: "#7dcef5", color: "#1f2244", backgroundColor: "white" }}
            title="Télécharger toute la veille (CSV, s'ouvre dans Excel)"
          >
            Exporter (CSV)
          </a>
          {!form && (
            <button
              onClick={() => setForm(emptyForm())}
              className="px-4 py-2 rounded-full text-sm font-medium cursor-pointer"
              style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
            >
              + Nouvelle veille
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

      {/* Cartes par type (indicateur) — cliquables pour filtrer */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        {VEILLE_TYPES.map((t) => {
          const s = summary.byType[t.key];
          const active = typeFilter === t.key;
          const stale = staleTypes.includes(t.key);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(active ? "" : t.key)}
              className="text-left p-4 rounded-xl cursor-pointer transition-shadow hover:shadow-md"
              style={{
                backgroundColor: active ? "#f0fafe" : "#f8fafc",
                border: `${active ? 1.5 : 0.5}px solid ${active ? "#7dcef5" : "#e5e7eb"}`,
              }}
              aria-pressed={active}
              title={active ? "Retirer le filtre" : `Afficher seulement : ${t.long}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: t.color.bg, color: t.color.fg }}>
                  Ind. {t.indicateur}
                </span>
                <span className="text-2xl font-bold tabular-nums" style={{ color: "#1f2244" }}>
                  {s.count}
                </span>
              </div>
              <div className="mt-2 text-sm font-semibold" style={{ color: "#1f2244" }}>
                {t.label}
              </div>
              <div className="text-xs mt-0.5" style={{ color: stale ? "#92400e" : "#727485" }}>
                {s.lastDate ? `Dernière : ${fmtVeilleDate(s.lastDate)}` : "Aucune veille"}
                {stale && " · à actualiser"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Formulaire d'ajout / modification */}
      {form && (
        <VeilleForm
          form={form}
          setForm={setForm}
          formations={formations}
          saving={saving}
          onSave={saveForm}
          onCancel={() => setForm(null)}
        />
      )}

      {/* Filtres */}
      <div className="flex items-center gap-2 flex-wrap mb-4">
        {[
          { key: "", label: "Tous", n: summary.total },
          { key: "a_faire", label: veilleStatutInfo("a_faire").label, n: summary.aFaire },
          { key: "en_cours", label: veilleStatutInfo("en_cours").label, n: summary.enCours },
          { key: "effectue", label: veilleStatutInfo("effectue").label, n: summary.effectue },
        ].map((f) => {
          const active = statutFilter === f.key;
          return (
            <button
              key={f.key || "all"}
              type="button"
              onClick={() => setStatutFilter(f.key)}
              className={`px-3 py-1.5 rounded-full text-sm cursor-pointer transition-colors ${
                active ? "font-semibold" : "bg-gray-100 text-gray-600 hover:bg-[#eaf6fd]"
              }`}
              style={active ? { backgroundColor: "#7dcef5", color: "#1f2244" } : undefined}
            >
              {f.label} <span className="opacity-70">({f.n})</span>
            </button>
          );
        })}
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher (source, résumé, actions…)"
          className="ml-auto px-3 py-1.5 border rounded-full text-sm w-full sm:w-72"
          style={{ borderColor: "#d1d5db" }}
        />
      </div>

      {/* Liste */}
      {visible.length === 0 ? (
        <div className="text-center py-12 border rounded-xl text-sm" style={{ borderColor: "#e5e7eb", color: "#727485", backgroundColor: "white" }}>
          {entries.length === 0 ? "Aucune veille pour l'instant. Ajoute la première avec « + Nouvelle veille »." : "Aucune veille ne correspond à ces filtres."}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((e) => (
            <VeilleCard
              key={e.id}
              entry={e}
              busy={busyId === e.id}
              onToggle={(i) => toggleAction(e, i)}
              onEdit={() => editEntry(e)}
              onDelete={() => remove(e)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function VeilleCard({
  entry,
  busy,
  onToggle,
  onEdit,
  onDelete,
}: {
  entry: VeilleEntryDTO;
  busy: boolean;
  onToggle: (index: number) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const t = veilleTypeInfo(entry.type);
  const s = veilleStatutInfo(entry.statut);
  const long = entry.resume.length > 280;

  return (
    <div className="p-4 rounded-xl border" style={{ borderColor: "#e5e7eb", backgroundColor: "white", opacity: busy ? 0.7 : 1 }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span style={{ color: "#727485" }}>{fmtVeilleDate(entry.date)}</span>
            <span className="font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: t.color.bg, color: t.color.fg }}>
              {t.label} · Ind. {t.indicateur}
            </span>
            <span className="font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: s.color.bg, color: s.color.fg }}>
              {s.label}
            </span>
            {entry.formation && (
              <span className="px-2 py-0.5 rounded-full" style={{ backgroundColor: "#eef1f6", color: "#1f2244" }} title={entry.formation.nomLong}>
                {entry.formation.code}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 font-semibold text-[15px]" style={{ color: "#1f2244" }}>
            {entry.source || "Source non précisée"}
            {entry.lien && (
              <a
                href={entry.lien}
                target="_blank"
                rel="noreferrer"
                className="ml-2 text-xs font-normal underline"
                style={{ color: "#1a76a6" }}
              >
                Ouvrir ↗
              </a>
            )}
          </h3>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onEdit}
            className="text-xs px-3 py-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: "#7dcef5", color: "#1f2244" }}
          >
            Modifier
          </button>
          <button
            onClick={onDelete}
            disabled={busy}
            className="text-xs px-3 py-1.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
          >
            Supprimer
          </button>
        </div>
      </div>

      {entry.resume && (
        <div className="mt-2 text-sm" style={{ color: "#374151" }}>
          <p className={`whitespace-pre-line ${long && !expanded ? "line-clamp-3" : ""}`}>{entry.resume}</p>
          {long && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 text-xs underline cursor-pointer"
              style={{ color: "#1a76a6" }}
            >
              {expanded ? "Réduire" : "Lire la suite"}
            </button>
          )}
        </div>
      )}

      {entry.actions.length > 0 && (
        <ul className="mt-3 space-y-1">
          {entry.actions.map((a, i) => (
            <li key={i}>
              <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: a.done ? "#727485" : "#1f2244" }}>
                <input
                  type="checkbox"
                  checked={a.done}
                  disabled={busy}
                  onChange={() => onToggle(i)}
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-[#1a76a6]"
                />
                <span className={a.done ? "line-through" : ""}>{a.label}</span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {entry.notes && (
        <p className="mt-3 text-xs whitespace-pre-line p-2.5 rounded-lg" style={{ backgroundColor: "#f8fafc", color: "#4b5563" }}>
          <span className="font-semibold">Notes · </span>
          {entry.notes}
        </p>
      )}
    </div>
  );
}

function VeilleForm({
  form,
  setForm,
  formations,
  saving,
  onSave,
  onCancel,
}: {
  form: FormState;
  setForm: (f: FormState) => void;
  formations: FormationOption[];
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const hasActions = form.actions.some((a) => a.label.trim());
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm({ ...form, [k]: v });
  const input = "w-full px-3 py-2 border rounded-lg text-sm bg-white";
  const label = "block text-xs font-medium mb-1";

  return (
    <div className="mb-6 p-5 rounded-xl border-2" style={{ borderColor: "#7dcef5", backgroundColor: "white" }}>
      <h2 className="text-lg font-semibold mb-4" style={{ color: "#1f2244" }}>
        {form.id ? "Modifier la veille" : "Nouvelle veille"}
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className={label} style={{ color: "#374151" }}>Date</label>
          <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className={input} style={{ borderColor: "#d1d5db" }} />
        </div>
        <div>
          <label className={label} style={{ color: "#374151" }}>Type de veille</label>
          <select value={form.type} onChange={(e) => set("type", e.target.value)} className={input} style={{ borderColor: "#d1d5db" }}>
            {VEILLE_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label} (ind. {t.indicateur})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} style={{ color: "#374151" }}>Source</label>
          <input
            value={form.source}
            onChange={(e) => set("source", e.target.value)}
            placeholder="AFDAS, vMix, Certifopac…"
            className={input}
            style={{ borderColor: "#d1d5db" }}
          />
        </div>
        <div>
          <label className={label} style={{ color: "#374151" }}>Lien</label>
          <input
            type="url"
            value={form.lien}
            onChange={(e) => set("lien", e.target.value)}
            placeholder="https://…"
            className={input}
            style={{ borderColor: "#d1d5db" }}
          />
        </div>
      </div>

      <div className="mt-3">
        <label className={label} style={{ color: "#374151" }}>Résumé</label>
        <textarea
          value={form.resume}
          onChange={(e) => set("resume", e.target.value)}
          rows={4}
          placeholder="Ce que dit la source, et en quoi ça concerne nos formations."
          className={input}
          style={{ borderColor: "#d1d5db" }}
        />
      </div>

      <div className="mt-3">
        <label className={label} style={{ color: "#374151" }}>Actions à entreprendre</label>
        <div className="space-y-2">
          {form.actions.map((a, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={a.done}
                onChange={(e) => set("actions", form.actions.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))}
                className="h-4 w-4 cursor-pointer accent-[#1a76a6]"
                aria-label="Action faite"
              />
              <input
                value={a.label}
                onChange={(e) => set("actions", form.actions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                placeholder="Ex : adapter le programme de la formation"
                className={input}
                style={{ borderColor: "#d1d5db" }}
              />
              <button
                type="button"
                onClick={() => set("actions", form.actions.filter((_, j) => j !== i))}
                className="text-sm px-2 cursor-pointer"
                style={{ color: "#9ca3af" }}
                aria-label="Retirer cette action"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => set("actions", [...form.actions, { label: "", done: false }])}
          className="mt-2 text-xs px-3 py-1.5 rounded-full border cursor-pointer"
          style={{ borderColor: "#7dcef5", color: "#1f2244" }}
        >
          + Ajouter une action
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label} style={{ color: "#374151" }}>Formation concernée (optionnel)</label>
          <select value={form.formationId} onChange={(e) => set("formationId", e.target.value)} className={input} style={{ borderColor: "#d1d5db" }}>
            <option value="">— Toutes / aucune en particulier —</option>
            {formations.map((f) => (
              <option key={f.id} value={f.id}>
                {f.code} — {f.nomLong}
                {f.active ? "" : " (archivée)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} style={{ color: "#374151" }}>Statut</label>
          <select
            value={form.statut}
            onChange={(e) => set("statut", e.target.value)}
            disabled={hasActions}
            className={`${input} disabled:opacity-60`}
            style={{ borderColor: "#d1d5db" }}
          >
            {VEILLE_STATUTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          {hasActions && (
            <p className="text-xs mt-1" style={{ color: "#727485" }}>
              Calculé depuis les actions : toutes cochées = effectué, certaines = en cours.
            </p>
          )}
        </div>
      </div>

      <div className="mt-3">
        <label className={label} style={{ color: "#374151" }}>Notes</label>
        <textarea
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          rows={2}
          placeholder="Ce qui a été mis en place, points d'attention…"
          className={input}
          style={{ borderColor: "#d1d5db" }}
        />
      </div>

      <div className="mt-4 flex gap-2 justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-full text-sm font-medium border cursor-pointer"
          style={{ borderColor: "#7dcef5", color: "#1f2244" }}
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="px-4 py-2 rounded-full text-sm font-medium cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
        >
          {saving ? "Enregistrement…" : form.id ? "Enregistrer" : "Ajouter la veille"}
        </button>
      </div>
    </div>
  );
}
