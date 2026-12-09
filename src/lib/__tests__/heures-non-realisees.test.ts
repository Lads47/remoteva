import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  session: { findUnique: vi.fn(), findMany: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ default: prismaMock, prisma: prismaMock }));

import {
  computeTraineeHeures,
  getSessionHeures,
  getYearHeures,
  isInHeuresScope,
} from "@/lib/heures-non-realisees";

beforeEach(() => {
  prismaMock.session.findUnique.mockReset();
  prismaMock.session.findMany.mockReset();
});

describe("computeTraineeHeures", () => {
  it("session terminée : non réalisées = prévues − présentes", () => {
    // 5 jours = 35 h ; 8 demi-journées présentes = 28 h
    expect(computeTraineeHeures({ dureeJours: 5, presentSlots: 8, absentSlots: 2, sessionTerminee: true })).toEqual({
      prevues: 35,
      realisees: 28,
      nonRealisees: 7,
      saisie: true,
    });
  });

  it("session terminée : les demi-journées jamais saisies comptent comme non réalisées (abandon)", () => {
    // Parti après 3 demi-journées, la suite n'a pas été émargée
    expect(computeTraineeHeures({ dureeJours: 2, presentSlots: 3, absentSlots: 0, sessionTerminee: true })).toEqual({
      prevues: 14,
      realisees: 10.5,
      nonRealisees: 3.5,
      saisie: true,
    });
  });

  it("session en cours : seules les absences déjà saisies comptent", () => {
    expect(computeTraineeHeures({ dureeJours: 5, presentSlots: 3, absentSlots: 1, sessionTerminee: false })).toEqual({
      prevues: 35,
      realisees: 10.5,
      nonRealisees: 3.5,
      saisie: true,
    });
  });

  it("aucune saisie : heures inconnues (pas de présence supposée à 100 %)", () => {
    expect(computeTraineeHeures({ dureeJours: 1, presentSlots: 0, absentSlots: 0, sessionTerminee: true })).toEqual({
      prevues: 7,
      realisees: null,
      nonRealisees: null,
      saisie: false,
    });
  });

  it("plafonne les présences à la durée prévue", () => {
    const h = computeTraineeHeures({ dureeJours: 1, presentSlots: 4, absentSlots: 0, sessionTerminee: true });
    expect(h.realisees).toBe(7);
    expect(h.nonRealisees).toBe(0);
  });
});

describe("isInHeuresScope", () => {
  it("stagiaires engagés suivis, abandon suivi seulement s'il a commencé", () => {
    expect(isInHeuresScope("termine", 0)).toBe(true);
    expect(isInHeuresScope("convoque", 0)).toBe(true);
    expect(isInHeuresScope("abandonne", 3)).toBe(true);
    expect(isInHeuresScope("abandonne", 0)).toBe(false);
    expect(isInHeuresScope("inscrit", 4)).toBe(false);
    expect(isInHeuresScope("devis_envoye", 0)).toBe(false);
  });
});

const NOW = new Date("2026-12-09T10:00:00Z");

function slots(present: number, absent: number) {
  return [
    ...Array.from({ length: present }, () => ({ status: "present" })),
    ...Array.from({ length: absent }, () => ({ status: "absent" })),
  ];
}

describe("getSessionHeures", () => {
  it("détail par stagiaire, totaux et signalements", async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: "s1",
      code: "VMIX-2611",
      dateDebut: new Date("2026-11-16T00:00:00Z"),
      dateFin: new Date("2026-11-20T00:00:00Z"),
      formation: { nomLong: "vMix", dureeJours: 5 },
      trainees: [
        { id: "t1", prenom: "A", nom: "Assidu", status: "termine", motifHeuresNonRealisees: "", attendances: slots(10, 0) },
        { id: "t2", prenom: "B", nom: "Absent", status: "termine", motifHeuresNonRealisees: "", attendances: slots(8, 2) },
        { id: "t3", prenom: "C", nom: "Parti", status: "abandonne", motifHeuresNonRealisees: "Raison familiale", attendances: slots(4, 0) },
        { id: "t4", prenom: "D", nom: "Desiste", status: "abandonne", motifHeuresNonRealisees: "", attendances: [] },
        { id: "t5", prenom: "E", nom: "Oubli", status: "termine", motifHeuresNonRealisees: "", attendances: [] },
      ],
    });
    const res = await getSessionHeures("s1", NOW);
    expect(res).not.toBeNull();
    expect(res!.terminee).toBe(true);
    // t4 (désisté avant le début) hors suivi
    expect(res!.rows.map((r) => r.traineeId)).toEqual(["t1", "t2", "t3", "t5"]);
    expect(res!.totals).toEqual({
      stagiaires: 4,
      prevues: 105,          // 3 stagiaires saisis × 35 h (t5 non saisi, hors totaux)
      realisees: 77,         // 35 + 28 + 14
      nonRealisees: 28,      // 0 + 7 + 21
      stagiairesConcernes: 2,
      nonSaisis: 1,
      motifsManquants: 1,    // t2 sans motif ; t3 a son motif
    });
  });

  it("session pas commencée : aucun stagiaire à suivre", async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: "s2",
      code: "IA-2701",
      dateDebut: new Date("2027-01-15T00:00:00Z"),
      dateFin: new Date("2027-01-15T00:00:00Z"),
      formation: { nomLong: "IA", dureeJours: 1 },
      trainees: [{ id: "t1", prenom: "A", nom: "B", status: "convoque", motifHeuresNonRealisees: "", attendances: [] }],
    });
    const res = await getSessionHeures("s2", NOW);
    expect(res!.commencee).toBe(false);
    expect(res!.rows).toEqual([]);
  });

  it("session introuvable → null", async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);
    expect(await getSessionHeures("x", NOW)).toBeNull();
  });
});

describe("getYearHeures", () => {
  it("agrège les sessions de l'année et ignore celles sans stagiaire suivi", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      {
        id: "s1",
        code: "A",
        dateDebut: new Date("2026-11-16T00:00:00Z"),
        dateFin: new Date("2026-11-17T00:00:00Z"),
        formation: { nomLong: "F", dureeJours: 2 },
        trainees: [{ id: "t1", prenom: "A", nom: "A", status: "termine", motifHeuresNonRealisees: "", attendances: slots(3, 1) }],
      },
      {
        id: "s2",
        code: "B",
        dateDebut: new Date("2026-10-01T00:00:00Z"),
        dateFin: new Date("2026-10-01T00:00:00Z"),
        formation: { nomLong: "G", dureeJours: 1 },
        trainees: [{ id: "t2", prenom: "B", nom: "B", status: "inscrit", motifHeuresNonRealisees: "", attendances: [] }],
      },
    ]);
    const res = await getYearHeures(2026, NOW);
    expect(res.sessions.map((s) => s.sessionId)).toEqual(["s1"]);
    expect(res.totals.nonRealisees).toBe(3.5);
    expect(res.totals.stagiairesConcernes).toBe(1);
    const where = prismaMock.session.findMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ notIn: ["cancelled"] });
  });
});
