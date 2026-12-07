"use client";

// Sous-onglets de configuration d'UNE formation (/admin/formations/<id>/...).
// Ajouté — ne modifie aucune page existante. Permet de passer d'un volet de
// config à l'autre (pré-requis, grille, questionnaires) sans repasser par le
// Catalogue. S'imbrique sous la barre d'onglets Formation + le fil d'Ariane.
// Masqué sur les pages document (grille vierge / impression).

import Link from "next/link";
import { usePathname } from "next/navigation";

const CONFIGS: { seg: string; label: string }[] = [
  { seg: "prerequis", label: "Pré-requis" },
  { seg: "evaluation-grid", label: "Grille d'évaluation" },
  { seg: "satisfaction-config", label: "Éval à chaud" },
  { seg: "trainer-eval-config", label: "Éval formateur" },
  { seg: "cold-eval-config", label: "Éval à froid" },
];

export default function FormationConfigLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Pages document : pas de sous-onglets (rendu propre pour l'impression).
  if (pathname.endsWith("/grille-vierge") || pathname.endsWith("/print")) {
    return <>{children}</>;
  }

  // /admin/formations/<id>/<config>
  const m = pathname.match(/^\/admin\/formations\/([^/]+)\/([^/]+)/);
  const id = m?.[1];
  const activeSeg = m?.[2];
  if (!id) return <>{children}</>;

  return (
    <div>
      <div className="mb-6 border-b" style={{ borderColor: "#e5e7eb" }}>
        <nav className="flex gap-1 flex-wrap -mb-px">
          {CONFIGS.map((c) => {
            const active = c.seg === activeSeg;
            return (
              <Link
                key={c.seg}
                href={`/admin/formations/${id}/${c.seg}`}
                className="px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer"
                style={{
                  borderBottomColor: active ? "#7dcef5" : "transparent",
                  color: active ? "#1f2244" : "#727485",
                  backgroundColor: active ? "#f0fafe" : "transparent",
                  fontWeight: active ? 600 : 500,
                }}
              >
                {c.label}
              </Link>
            );
          })}
        </nav>
      </div>
      {children}
    </div>
  );
}
