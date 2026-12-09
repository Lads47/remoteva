import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  trainee: { findMany: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ default: prismaMock, prisma: prismaMock }));

import { listBlockedTrainees } from "@/lib/trainee-relance";

const NOW = new Date("2026-12-09T10:00:00Z");
const DAY = 24 * 3600 * 1000;

function row(over: { id: string; status?: string; joursBloque: number; debutDansJours: number; relances: number }) {
  return {
    id: over.id,
    prenom: "Prénom",
    nom: over.id,
    status: over.status ?? "devis_envoye",
    updatedAt: new Date(NOW.getTime() - over.joursBloque * DAY),
    session: {
      id: `s-${over.id}`,
      code: `CODE-${over.id}`,
      dateDebut: new Date(NOW.getTime() + over.debutDansJours * DAY),
      formation: { nomLong: "Formation" },
    },
    _count: { events: over.relances },
  };
}

beforeEach(() => prismaMock.trainee.findMany.mockReset());

describe("listBlockedTrainees", () => {
  it("cherche les statuts intermédiaires inchangés depuis 14 jours, hors tests", async () => {
    prismaMock.trainee.findMany.mockResolvedValue([]);
    await listBlockedTrainees(NOW);
    const where = prismaMock.trainee.findMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ["devis_envoye", "convention_envoyee"] });
    expect(where.updatedAt).toEqual({ lte: new Date(NOW.getTime() - 14 * DAY) });
    expect(where.isTest).toBe(false);
  });

  it("donne la session, la durée de blocage et l'état des relances", async () => {
    prismaMock.trainee.findMany.mockResolvedValue([
      row({ id: "a", joursBloque: 43, debutDansJours: 6, relances: 2 }),
      row({ id: "b", status: "convention_envoyee", joursBloque: 15, debutDansJours: 30, relances: 0 }),
      row({ id: "c", joursBloque: 20, debutDansJours: 10, relances: 1 }),
      row({ id: "d", joursBloque: 60, debutDansJours: -3, relances: 0 }),
    ]);
    const list = await listBlockedTrainees(NOW);
    expect(list.map((t) => [t.id, t.joursBloque, t.relanceAuto])).toEqual([
      ["a", 43, "terminee"],
      ["b", 15, "en_cours"],
      ["c", 20, "en_cours"],
      ["d", 60, "session_commencee"],
    ]);
    expect(list[0]).toMatchObject({
      sessionId: "s-a",
      sessionCode: "CODE-a",
      status: "devis_envoye",
      relancesEnvoyees: 2,
      sessionDateDebut: new Date(NOW.getTime() + 6 * DAY).toISOString(),
    });
    expect(list[1].status).toBe("convention_envoyee");
  });
});
