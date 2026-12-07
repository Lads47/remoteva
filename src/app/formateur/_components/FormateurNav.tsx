"use client";

// Navigation commune de l'espace formateur (accès par lien magique ?token=).
//  - FormateurHeader : bandeau « Espace formateur » + retour « Mes sessions ».
//  - SessionTabs : onglets d'une session. Ils remplacent les 5 boutons
//    disparates de la page session et les liens « ← Retour à la session » des
//    sous-pages. Défilables horizontalement sur téléphone.
//  - InfoItem : libellé discret + valeur (même lecture que les cartes admin).
// Le jeton est propagé dans tous les liens : sans lui, l'accès est refusé.
// Dossier `_components` = privé pour le routeur Next (aucune route créée).

import Link from "next/link";

export type SessionTab = "stagiaires" | "emargement" | "evaluations" | "grille" | "satisfaction";

const TABS: { key: SessionTab; label: string; path: string }[] = [
  { key: "stagiaires", label: "Stagiaires", path: "" },
  { key: "emargement", label: "Émargement", path: "/emargement" },
  { key: "evaluations", label: "Évaluations", path: "/evaluations" },
  { key: "grille", label: "Grille", path: "/evaluation-grid" },
  { key: "satisfaction", label: "Éval à chaud", path: "/satisfaction" },
];

// Cyan de marque assombri pour du TEXTE (le #7dcef5 est trop clair sur fond clair)
const CYAN_TEXT = "#1a76a6";

export function tokenQs(token: string) {
  return `?token=${encodeURIComponent(token)}`;
}

export function FormateurHeader({ token, home = false }: { token: string; home?: boolean }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-3 flex-wrap">
      <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: CYAN_TEXT }}>
        Espace formateur
      </span>
      {home ? (
        <span className="text-xs" style={{ color: "#9ca3af" }}>
          Les Ateliers du Stream
        </span>
      ) : (
        <Link
          href={`/formateur${tokenQs(token)}`}
          className="text-sm font-medium hover:underline"
          style={{ color: CYAN_TEXT }}
        >
          ← Mes sessions
        </Link>
      )}
    </div>
  );
}

export function SessionTabs({
  sessionId,
  token,
  active,
}: {
  sessionId: string;
  token: string;
  active: SessionTab;
}) {
  return (
    <nav
      aria-label="Sections de la session"
      // Défilement horizontal sur téléphone ; barre de défilement masquée
      // (l'onglet coupé en bord d'écran suffit à signaler la suite).
      className="mb-6 flex gap-1.5 overflow-x-auto whitespace-nowrap pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {TABS.map((t) => {
        const isActive = t.key === active;
        return (
          <Link
            key={t.key}
            href={`/formateur/sessions/${sessionId}${t.path}${tokenQs(token)}`}
            aria-current={isActive ? "page" : undefined}
            className={`shrink-0 inline-flex items-center px-3.5 py-2 rounded-full text-sm transition-colors cursor-pointer ${
              isActive
                ? "font-semibold"
                : "bg-gray-100 text-gray-600 font-medium hover:bg-[#eaf6fd] hover:text-[#1f2244]"
            }`}
            style={isActive ? { backgroundColor: "#7dcef5", color: "#1f2244" } : undefined}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** En-tête + onglets d'une session, à placer en haut du conteneur de la page. */
export function SessionNav({ sessionId, token, active }: { sessionId: string; token: string; active: SessionTab }) {
  return (
    <>
      <FormateurHeader token={token} />
      <SessionTabs sessionId={sessionId} token={token} active={active} />
    </>
  );
}

export function InfoItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span>
      <span style={{ color: "#9ca3af" }}>{label} </span>
      <span style={{ color: "#374151" }}>{children}</span>
    </span>
  );
}
