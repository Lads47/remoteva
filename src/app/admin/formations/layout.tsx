"use client";

// Couche de navigation de la rubrique Formation (ne modifie AUCUNE page, URL,
// API ni automatisation). Elle remplace l'ancienne grille de cartes « Gérer » :
//   1. Barre d'onglets PERSISTANTE (pills), section active mise en évidence,
//      présente sur toutes les pages Formation → navigation en un clic.
//   2. Fil d'Ariane sur les pages profondes (session → stagiaire,
//      formation → config), pour toujours savoir où l'on est.
// Chrome masqué sur les pages document (grille vierge / impression).

import Link from "next/link";
import { usePathname } from "next/navigation";

const BASE = "/admin/formations";

// Onglets de section — chacun pointe vers une page EXISTANTE (aucune route créée).
// `external: true` = page hors de la rubrique Formation (Réclamations a son
// propre espace) : lien simple, pas de mise en évidence active.
const SECTIONS: { key: string; label: string; icon: string; href: string; external?: boolean }[] = [
  { key: "dashboard", label: "Tableau de bord", icon: "🏠", href: BASE },
  { key: "sessions", label: "Sessions", icon: "📅", href: `${BASE}/sessions` },
  { key: "catalogue", label: "Catalogue", icon: "📚", href: `${BASE}/catalogue` },
  { key: "trainers", label: "Formateurs", icon: "👤", href: `${BASE}/trainers` },
  { key: "finances", label: "Finances", icon: "💶", href: `${BASE}/finances` },
  { key: "veille", label: "Veille", icon: "🔎", href: `${BASE}/veille` },
  { key: "non-evalues", label: "Non évalués", icon: "📋", href: `${BASE}/non-evalues` },
  { key: "reclamations", label: "Réclamations", icon: "⚠", href: "/admin/reclamations", external: true },
  { key: "parametres", label: "Paramètres", icon: "⚙", href: `${BASE}/parametres-communs` },
];

// Quelle section mettre en évidence selon l'URL courante.
// Les fiches stagiaires relèvent de Sessions ; la config d'une formation
// (/admin/formations/<id>/...) relève du Catalogue.
function activeSection(pathname: string): string {
  const rest = pathname.replace(BASE, "").replace(/^\//, "");
  if (rest === "") return "dashboard";
  const first = rest.split("/")[0];
  if (first === "sessions" || first === "trainees") return "sessions";
  if (first === "catalogue") return "catalogue";
  if (first === "trainers") return "trainers";
  if (first === "finances") return "finances";
  if (first === "veille") return "veille";
  if (first === "non-evalues") return "non-evalues";
  if (first === "heures-non-realisees") return "dashboard"; // ouverte depuis le tableau de bord
  if (first === "parametres-communs") return "parametres";
  // Tout autre 1er segment = identifiant de formation → config → Catalogue
  return "catalogue";
}

const EVAL_LABELS: Record<string, string> = {
  "cold-eval": "Éval à froid",
  satisfaction: "Satisfaction (à chaud)",
  "trainer-eval": "Éval formateur",
  "sponsor-eval": "Satisfaction entreprise",
  "financeur-eval": "Satisfaction financeur",
  "heures-non-realisees": "Heures non réalisées",
};
const CONFIG_LABELS: Record<string, string> = {
  prerequis: "Pré-requis",
  "evaluation-grid": "Grille d'évaluation",
  "satisfaction-config": "Éval à chaud",
  "trainer-eval-config": "Éval formateur",
  "cold-eval-config": "Éval à froid",
};
const PARAM_LABELS: Record<string, string> = {
  sellsy: "Sellsy",
  drive: "Templates Drive",
  questionnaire: "Éval à chaud",
  "questionnaire-froid": "Éval à froid",
  "questionnaire-entreprise": "Satisfaction entreprise",
  "questionnaire-financeur": "Satisfaction financeur",
  "eval-formateur": "Éval formateur",
  "qualiopi-liens": "Liens Qualiopi",
};

interface Crumb {
  label: string;
  href?: string;
}

// Construit le fil d'Ariane à partir de l'URL. Les segments dynamiques
// (identifiants) sont étiquetés génériquement (« Session », « Fiche
// stagiaire », « Formation ») : lisible sans toucher les pages.
function buildCrumbs(pathname: string): Crumb[] {
  const home: Crumb = { label: "Formations", href: BASE };
  const rest = pathname.replace(BASE, "").replace(/^\//, "");
  if (!rest) return []; // tableau de bord : pas de fil d'Ariane
  const segs = rest.split("/").filter(Boolean);
  const first = segs[0];
  const crumbs: Crumb[] = [home];

  if (first === "sessions") {
    crumbs.push({ label: "Sessions", href: `${BASE}/sessions` });
    if (segs[1]) {
      crumbs.push({ label: "Session", href: segs[2] ? `${BASE}/sessions/${segs[1]}` : undefined });
      if (segs[2]) crumbs.push({ label: EVAL_LABELS[segs[2]] ?? "Détail" });
    }
  } else if (first === "trainees") {
    crumbs.push({ label: "Sessions", href: `${BASE}/sessions` });
    if (segs[1]) {
      crumbs.push({ label: "Fiche stagiaire", href: segs[2] ? `${BASE}/trainees/${segs[1]}` : undefined });
      if (segs[2] === "edit") crumbs.push({ label: "Modifier" });
    }
  } else if (first === "catalogue") {
    crumbs.push({ label: "Catalogue" });
  } else if (first === "trainers") {
    crumbs.push({ label: "Formateurs", href: `${BASE}/trainers` });
    if (segs[1]) crumbs.push({ label: "Formateur" });
  } else if (first === "finances") {
    crumbs.push({ label: "Finances" });
  } else if (first === "veille") {
    crumbs.push({ label: "Veille" });
  } else if (first === "non-evalues") {
    crumbs.push({ label: "Non évalués" });
  } else if (first === "heures-non-realisees") {
    crumbs.push({ label: "Heures non réalisées" });
  } else if (first === "parametres-communs") {
    crumbs.push({ label: "Paramètres", href: `${BASE}/parametres-communs` });
    if (segs[1]) crumbs.push({ label: PARAM_LABELS[segs[1]] ?? "Réglage" });
  } else {
    // /admin/formations/<formationId>/<config> → config d'une formation
    crumbs.push({ label: "Catalogue", href: `${BASE}/catalogue` });
    crumbs.push({ label: "Formation" });
    if (segs[1]) crumbs.push({ label: CONFIG_LABELS[segs[1]] ?? "Configuration" });
  }
  return crumbs;
}

export default function FormationsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Pages document (grille vierge / impression) : pas de chrome.
  if (pathname.endsWith("/grille-vierge") || pathname.endsWith("/print")) {
    return <>{children}</>;
  }

  const active = activeSection(pathname);
  const crumbs = buildCrumbs(pathname);
  // Fil d'Ariane seulement sur les pages profondes : sur une page de section,
  // l'onglet actif indique déjà où l'on est.
  const showCrumbs = crumbs.length > 2;

  return (
    <div>
      {/* Barre d'onglets Formation (pills, persistante) */}
      <nav className="mb-5 flex gap-1.5 flex-wrap">
        {SECTIONS.map((s) => {
          const isActive = s.key === active;
          return (
            <Link
              key={s.key}
              href={s.href}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm transition-colors cursor-pointer ${
                isActive
                  ? "font-semibold"
                  : "bg-gray-100 text-gray-600 font-medium hover:bg-[#eaf6fd] hover:text-[#1f2244]"
              }`}
              style={isActive ? { backgroundColor: "#7dcef5", color: "#1f2244" } : undefined}
            >
              <span aria-hidden className="text-[13px] leading-none">{s.icon}</span>
              {s.label}
            </Link>
          );
        })}
      </nav>

      {/* Fil d'Ariane (pages profondes uniquement) */}
      {showCrumbs && (
        <nav className="mb-5 flex items-center gap-1.5 flex-wrap text-xs" style={{ color: "#9ca3af" }}>
          {crumbs.map((c, i) => {
            const isLast = i === crumbs.length - 1;
            return (
              <span key={i} className="flex items-center gap-1.5">
                {c.href && !isLast ? (
                  <Link href={c.href} className="underline hover:no-underline" style={{ color: "#727485" }}>
                    {c.label}
                  </Link>
                ) : (
                  <span style={{ color: isLast ? "#1f2244" : "#727485" }}>{c.label}</span>
                )}
                {!isLast && <span aria-hidden>›</span>}
              </span>
            );
          })}
        </nav>
      )}

      {children}
    </div>
  );
}
