"use client";

// Saisie de l'URL du document Drive externe des partenaires handicap
// (indicateur Qualiopi 26), affiché sur le dashboard /admin/formations.
// La veille (ind. 23-24-25) est gérée dans EVA : onglet Formations → Veille.

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";

export default function QualiopiLiensPage() {
  const [partenaires, setPartenaires] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    apiFetch<{ partenaires?: string }>("/api/admin/qualiopi-links", { signal: ac.signal })
      .then((d) => setPartenaires(d.partenaires ?? ""))
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch("/api/admin/qualiopi-links", {
        method: "PUT",
        body: { partenaires },
      });
      setFeedback({ type: "success", msg: "Lien enregistré ✓" });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({ type: "error", msg: apiErrorMessage(err, "Erreur de connexion") });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-sm" style={{ color: "#727485" }}>Chargement...</div>;
  }

  return (
    <div className="max-w-3xl">
      <h2 className="text-xl font-semibold mb-2" style={{ color: "#1f2244" }}>
        Documents Qualiopi externes
      </h2>
      <p className="text-sm mb-6" style={{ color: "#727485" }}>
        Lie ici le document Drive que tu maintiens en dehors d&apos;EVA Remote.
        Il est affiché sur le tableau de bord pour faciliter sa consultation pendant un audit.
      </p>

      <form onSubmit={handleSave} className="space-y-5">
        <div className="p-4 rounded-xl text-sm" style={{ border: "0.5px solid #7dcef5", backgroundColor: "#f0fafe", color: "#1f2244" }}>
          🔎 La <strong>veille</strong> (indicateurs 23, 24 et 25) se tient désormais directement dans EVA :{" "}
          <Link href="/admin/formations/veille" className="underline font-medium" style={{ color: "#1a76a6" }}>
            onglet Veille
          </Link>
          . L&apos;ancien Google Sheet y a été importé.
        </div>

        <div className="p-5 rounded-xl border" style={{ borderColor: "#e5e7eb", backgroundColor: "#fafbff" }}>
          <label className="block text-sm font-semibold mb-1" style={{ color: "#1f2244" }}>
            ♿ Document partenaires handicap (PSH)
          </label>
          <p className="text-xs mb-3" style={{ color: "#727485" }}>
            Couvre l&apos;indicateur <strong>26</strong> (expertise, outils et réseaux pour
            accueillir et accompagner les personnes en situation de handicap), adapté au
            périmètre d&apos;activité de LADS : la dimension <em>handicap</em> est ce qui a été
            demandé à l&apos;audit initial. Liste des partenaires PSH (Cap Emploi, AGEFIPH,
            MDPH locale…). Si le périmètre s&apos;élargit, tu peux étoffer le doc avec d&apos;autres
            acteurs (prescripteurs, financeurs, réseaux professionnels).
          </p>
          <input
            type="url"
            value={partenaires}
            onChange={(e) => setPartenaires(e.target.value)}
            placeholder="https://docs.google.com/document/d/.../edit"
            className="w-full px-3 py-2 rounded-lg border text-xs"
            style={{ borderColor: "#d1d5db" }}
          />
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg text-sm ${
              feedback.type === "success" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
            }`}
          >
            {feedback.msg}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-full text-sm font-medium disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: "#7dcef5", color: "#1f2244" }}
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
    </div>
  );
}
