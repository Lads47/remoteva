import { describe, expect, it } from "vitest";
import {
  dateToDay,
  dayToDate,
  deriveStatut,
  frDateToIso,
  parseActionsJson,
  parseChecklistText,
  staleVeilleTypes,
  statutFromLabel,
  summarizeVeille,
  typeFromLabel,
  veilleToCsv,
} from "../veille";

describe("parseChecklistText (import de l'ancien Sheet)", () => {
  it("lit les cases cochées et non cochées, avec ou sans « : »", () => {
    expect(parseChecklistText("[x] : Prendre connaissance\n[ ] Adapter le programme")).toEqual([
      { label: "Prendre connaissance", done: true },
      { label: "Adapter le programme", done: false },
    ]);
  });

  it("tolère un crochet ouvrant manquant et un X majuscule", () => {
    expect(parseChecklistText("x] Informer l'équipe\nX] Mettre à jour le site")).toEqual([
      { label: "Informer l'équipe", done: true },
      { label: "Mettre à jour le site", done: true },
    ]);
  });

  it("retire les guillemets autour de la cellule et ignore les lignes vides", () => {
    expect(parseChecklistText('"[x] : A\n\n[ ] : B"')).toEqual([
      { label: "A", done: true },
      { label: "B", done: false },
    ]);
  });

  it("une ligne sans case devient une action non faite", () => {
    expect(parseChecklistText("Relire la circulaire")).toEqual([{ label: "Relire la circulaire", done: false }]);
  });

  it("gère les fins de ligne Windows", () => {
    expect(parseChecklistText("[x] A\r\n[ ] B")).toHaveLength(2);
  });
});

describe("parseActionsJson", () => {
  it("relit le JSON stocké", () => {
    expect(parseActionsJson('[{"label":"A","done":true},{"label":"B","done":false}]')).toEqual([
      { label: "A", done: true },
      { label: "B", done: false },
    ]);
  });

  it("ne lève jamais d'exception sur une valeur corrompue", () => {
    expect(parseActionsJson("pas du json")).toEqual([]);
    expect(parseActionsJson('{"label":"A"}')).toEqual([]);
    expect(parseActionsJson(null)).toEqual([]);
  });

  it("écarte les actions sans libellé et force done en booléen strict", () => {
    expect(parseActionsJson('[{"label":"  "},{"label":"A","done":"yes"},null]')).toEqual([{ label: "A", done: false }]);
  });
});

describe("deriveStatut", () => {
  const a = (done: boolean) => ({ label: "x", done });

  it("tout coché = effectué, une partie = en cours, rien = à faire", () => {
    expect(deriveStatut([a(true), a(true)])).toBe("effectue");
    expect(deriveStatut([a(true), a(false)])).toBe("en_cours");
    expect(deriveStatut([a(false), a(false)])).toBe("a_faire");
  });

  it("sans action, garde le statut saisi à la main", () => {
    expect(deriveStatut([], "effectue")).toBe("effectue");
    expect(deriveStatut([])).toBe("a_faire");
  });
});

describe("typeFromLabel / statutFromLabel", () => {
  it("reconnaît les libellés de l'ancien Sheet", () => {
    expect(typeFromLabel("Veille réglementaire")).toBe("reglementaire");
    expect(typeFromLabel("Veille métier")).toBe("metier");
    expect(typeFromLabel("Veille compétences & emplois")).toBe("metier");
    expect(typeFromLabel("Veille pédagogique")).toBe("pedagogique");
    expect(typeFromLabel("Innovation technologique")).toBe("pedagogique");
  });

  it("statuts : accents et casse ignorés", () => {
    expect(statutFromLabel("Effectué")).toBe("effectue");
    expect(statutFromLabel("EN COURS")).toBe("en_cours");
    expect(statutFromLabel("A faire")).toBe("a_faire");
    expect(statutFromLabel("")).toBe("a_faire");
  });
});

describe("dates", () => {
  it("JJ/MM/AAAA → ISO à midi UTC (même jour civil en France)", () => {
    expect(frDateToIso("3/2/2025")).toBe("2025-02-03T12:00:00.000Z");
    expect(frDateToIso("31/12/2024")).toBe("2024-12-31T12:00:00.000Z");
  });

  it("rejette les formats inattendus", () => {
    expect(frDateToIso("2025-02-03")).toBeNull();
    expect(frDateToIso("")).toBeNull();
  });

  it("aller-retour champ date ↔ Date sans décalage d'un jour", () => {
    expect(dateToDay(dayToDate("2025-01-01"))).toBe("2025-01-01");
    expect(dateToDay(dayToDate("2025-07-15"))).toBe("2025-07-15"); // heure d'été
  });
});

describe("summarizeVeille", () => {
  it("compte par statut et retient la dernière date par type", () => {
    const s = summarizeVeille([
      { type: "reglementaire", statut: "effectue", date: "2025-01-10T12:00:00.000Z" },
      { type: "reglementaire", statut: "en_cours", date: "2025-03-10T12:00:00.000Z" },
      { type: "pedagogique", statut: "a_faire", date: "2024-11-02T12:00:00.000Z" },
    ]);
    expect(s).toMatchObject({ total: 3, aFaire: 1, enCours: 1, effectue: 1, lastDate: "2025-03-10T12:00:00.000Z" });
    expect(s.byType.reglementaire).toEqual({ count: 2, lastDate: "2025-03-10T12:00:00.000Z" });
    expect(s.byType.metier).toEqual({ count: 0, lastDate: null });
    expect(s.byType.pedagogique.count).toBe(1);
  });

  it("ignore un type inconnu dans byType sans planter", () => {
    const s = summarizeVeille([{ type: "autre", statut: "a_faire", date: "2025-01-01T12:00:00.000Z" }]);
    expect(s.total).toBe(1);
    expect(Object.values(s.byType).every((t) => t.count === 0)).toBe(true);
  });
});

describe("staleVeilleTypes", () => {
  it("signale les types sans veille depuis plus de 180 jours, ou jamais faits", () => {
    const s = summarizeVeille([
      { type: "reglementaire", statut: "effectue", date: "2026-11-01T12:00:00.000Z" },
      { type: "metier", statut: "effectue", date: "2026-01-01T12:00:00.000Z" },
    ]);
    expect(staleVeilleTypes(s, new Date("2026-12-07T12:00:00.000Z"))).toEqual(["metier", "pedagogique"]);
  });

  it("le seuil est paramétrable", () => {
    const s = summarizeVeille([{ type: "reglementaire", statut: "effectue", date: "2026-11-01T12:00:00.000Z" }]);
    expect(staleVeilleTypes(s, new Date("2026-12-07T12:00:00.000Z"), 30)).toContain("reglementaire");
  });
});

describe("veilleToCsv", () => {
  const row = {
    date: "2025-02-03T12:00:00.000Z",
    type: "metier",
    source: 'Rapport "AFDAS"',
    resume: "Ligne 1\nLigne 2; avec point-virgule",
    lien: "https://example.org",
    actions: [
      { label: "Lire", done: true },
      { label: "Adapter", done: false },
    ],
    statut: "en_cours",
    notes: "",
    formation: "VMIX — Formation vMix",
  };

  it("commence par le BOM UTF-8 et utilise « ; » comme séparateur", () => {
    const csv = veilleToCsv([row]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [header] = csv.slice(1).split("\r\n");
    expect(header.split(";")).toHaveLength(10);
    expect(header).toContain('"Indicateur Qualiopi"');
  });

  it("échappe guillemets, retours à la ligne et point-virgules", () => {
    const csv = veilleToCsv([row]);
    expect(csv).toContain('"Rapport ""AFDAS"""');
    expect(csv).toContain('"Ligne 1\nLigne 2; avec point-virgule"');
    expect(csv).toContain('"[x] Lire\n[ ] Adapter"');
  });

  it("traduit type, indicateur, statut et date en libellés lisibles", () => {
    const csv = veilleToCsv([row]);
    expect(csv).toContain('"03/02/2025";"Ind. 24";"Évolutions des compétences, des métiers et des emplois"');
    expect(csv).toContain('"En cours"');
    expect(csv).toContain('"VMIX — Formation vMix"');
  });

  it("sans ligne : juste l'en-tête", () => {
    expect(veilleToCsv([]).slice(1).split("\r\n")).toHaveLength(1);
  });
});
