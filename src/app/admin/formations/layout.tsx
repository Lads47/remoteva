"use client";

// Couche de navigation de la rubrique Formation (ajoutée — ne modifie AUCUNE
// page, URL, API ni automatisation existante).
//
// Elle apporte deux repères manquants qui faisaient qu'on se perdait dans
// l'arborescence :
//   1. Une barre d'onglets PERSISTANTE (section active mise en évidence) —
//      présente sur toutes les pages Formation, pour changer de section d'un
//      clic sans repasser par le tableau de bord.
//   2. Un fil d'Ariane sur les pages profondes (session → stagiaire,
//      formation → config), pour toujours savoir où l'on est.
//
// Le chrome est masqué sur les pages document (grille vierge / impression) qui
// doivent rester propres pour l'impression.

import Link from "next/link";
import { usePathname } from "next/navigation";

const BASE = "/admin/formations";

// Onglets de section — chacun pointe vers une page EXISTANTE (aucune route créée).
const SECTIONS: { key: string; label: string; href: string }[] = [
  { key: "dashboard", label: "🏠 Tableau de bord", href: BASE },
  { key: "sessions", label: "📅 Sessions", href: `${BASE}/sessions` },
  { key: "catalogue", label: "📚 Catalogue", href: `${BASE}/catalogue` },
  { key: "trainers", label: "👤 Formateurs", href: `${BASE}/trainers` },
  { key: "finances", label: "💶 Finances", href: `${BASE}/finances` },
  { key: "parametres", label: "⚙ Paramètres", href: `${BASE}/parametres-communs` },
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
  if (first === "parametres-communs") return "parametres";
  if (first === "non-evalues") return ""; // pas d'onglet dédié (phase 1)
  // Tout autre 1er segment = identifiant de formation → config → Catalogue
  return "catalogue";
}

const EVAL_LABELS: Record<string, string> = {
  "cold-eval": "Éval à froid",
  satisfaction: "Satisfaction (à chaud)",
  "trainer-eval": "Éval formateur",
  "sponsor-eval": "Satisfaction entreprise",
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
  "eval-formateur": "Éval formateur",
  "qualiopi-liens": "Liens Qualiopi",
};

interface Crumb {
  label: string;
  href?: string;
}

// Construit le fil d'Ariane à partir de l'URL. Les segments dynamiques
// (identifiants) sont étiquetés génériquement (« Session », « Fiche
// stagiaire », « Formation ») : lisible et sans avoir à toucher les pages.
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
      const sessionHref = `${BASE}/sessions/${segs[1]}`;
      crumbs.push({ label: "Session", href: segs[2] ? sessionHref : undefined });
      if (segs[2]) crumbs.push({ label: EVAL_LABELS[segs[2]] ?? "Détail" });
    }
  } else if (first === "trainees") {
    crumbs.push({ label: "Sessions", href: `${BASE}/sessions` });
    if (segs[1]) {
      const tHref = `${BASE}/trainees/${segs[1]}`;
      crumbs.push({ label: "Fiche stagiaire", href: segs[2] ? tHref : undefined });
      if (segs[2] === "edit") crumbs.push({ label: "Modifier" });
    }
  } else if (first === "catalogue") {
    crumbs.push({ label: "Catalogue" });
  } else if (first === "trainers") {
    crumbs.push({ label: "Formateurs", href: `${BASE}/trainers` });
    if (segs[1]) crumbs.push({ label: "Formateur" });
  } else if (first === "finances") {
    crumbs.push({ label: "Finances" });
  } else if (first === "parametres-communs") {
    crumbs.push({ label: "Paramètres", href: `${BASE}/parametres-communs` });
    if (segs[1]) crumbs.push({ label: PARAM_LABELS[segs[1]] ?? "Réglage" });
  } else if (first === "non-evalues") {
    crumbs.push({ label: "Non évalués" });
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

  // Pages document (grille vierge / impression) : pas de chrome, elles doivent
  // rester propres à l'impression.
  if (pathname.endsWith("/grille-vierge") || pathname.endsWith("/print")) {
    return <>{children}</>;
  }

  const active = activeSection(pathname);
  const crumbs = buildCrumbs(pathname);
  // On n'affiche le fil d'Ariane que sur les pages profondes : sur une page de
  // section (ex. /sessions), l'onglet actif indique déjà où l'on est.
  const showCrumbs = crumbs.length > 2;

  return (
    <div>
      {/* Barre d'onglets Formation (persistante) */}
      <div className="mb-5 border-b" style={{ borderColor: "#e5e7eb" }}>
        <nav className="flex gap-1 flex-wrap -mb-px">
          {SECTIONS.map((s) => {
            const isActive = s.key === active;
            return (
              <Link
                key={s.key}
                href={s.href}
                className="px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer"
                style={{
                  borderBottomColor: isActive ? "#1f2244" : "transparent",
                  color: isActive ? "#1f2244" : "#727485",
                  backgroundColor: isActive ? "#fafbff" : "transparent",
                  fontWeight: isActive ? 600 : 500,
                }}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Fil d'Ariane (pages profondes uniquement) */}
      {showCrumbs && (
        <nav className="mb-5 flex items-center gap-1.5 flex-wrap text-xs font-jetbrains" style={{ color: "#9ca3af" }}>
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
