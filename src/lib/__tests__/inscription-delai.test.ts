import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getSessionById: vi.fn(),
  createTrainee: vi.fn(),
  recordTraineeEvent: vi.fn(),
}));

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getSession: mocks.getSession,
}));
vi.mock("@/lib/session", () => ({
  getSessionById: mocks.getSessionById,
  syncSessionStatusOnRosterChange: vi.fn(),
  maybeSendTrainerContractOnThreshold: vi.fn(),
}));
vi.mock("@/lib/trainee", () => ({
  createTrainee: mocks.createTrainee,
  recordTraineeEvent: mocks.recordTraineeEvent,
}));
vi.mock("@/lib/opco", () => ({ detectOpcoBySiret: vi.fn() }));
vi.mock("@/lib/mailer", () => ({
  sendInscriptionConfirmation: vi.fn().mockResolvedValue({ success: true }),
  sendInscriptionAdminNotif: vi.fn().mockResolvedValue({ success: true }),
}));

import { POST } from "@/app/api/public/inscriptions/route";
import { dernierJourInscription, inscriptionEnLigneOuverte } from "@/lib/inscription-delai";

describe("délai d'inscription en ligne (11 jours ouvrés)", () => {
  const dernier = (debut: string) => dernierJourInscription(debut).toISOString().slice(0, 10);

  it("recule de 11 jours ouvrés, sans compter les week-ends", () => {
    expect(dernier("2026-12-15T12:00:00.000Z")).toBe("2026-11-30"); // mardi → lundi
    expect(dernier("2026-12-21T12:00:00.000Z")).toBe("2026-12-04"); // lundi → vendredi
    expect(dernier("2026-12-20T12:00:00.000Z")).toBe("2026-12-04"); // début un dimanche
  });

  it("ne compte pas les jours fériés", () => {
    expect(dernier("2027-01-11T12:00:00.000Z")).toBe("2026-12-23"); // Noël et 1er janvier
    expect(dernier("2027-04-05T12:00:00.000Z")).toBe("2027-03-18"); // lundi de Pâques (29 mars) sauté
    expect(dernier("2027-05-18T12:00:00.000Z")).toBe("2027-04-29"); // Ascension (6) et lundi de Pentecôte (17) sautés
    expect(dernier("2026-11-23T12:00:00.000Z")).toBe("2026-11-05"); // 11 novembre sauté
  });

  it("ferme à minuit, heure de Paris, après le dernier jour", () => {
    const debut = "2026-12-14T23:00:00.000Z"; // mardi 15 déc. stocké à minuit Paris
    expect(inscriptionEnLigneOuverte(debut, new Date("2026-11-30T22:59:00Z"))).toBe(true); // 30 nov., 23 h 59
    expect(inscriptionEnLigneOuverte(debut, new Date("2026-11-30T23:00:00Z"))).toBe(false); // 1er déc., 0 h
  });

  it("compte pareil que la date soit stockée à minuit Paris ou à midi UTC", () => {
    expect(dernier("2026-12-14T23:00:00.000Z")).toBe(dernier("2026-12-15T12:00:00.000Z"));
    expect(dernier("2027-07-04T22:00:00.000Z")).toBe(dernier("2027-07-05T12:00:00.000Z")); // heure d'été
  });

  it("refuse l'inscription du vendredi pour le lundi, et une session déjà commencée", () => {
    expect(inscriptionEnLigneOuverte("2026-12-07T12:00:00.000Z", new Date("2026-12-04T09:00:00Z"))).toBe(false);
    expect(inscriptionEnLigneOuverte("2026-12-07T12:00:00.000Z", new Date("2026-12-08T09:00:00Z"))).toBe(false);
  });
});

describe("POST /api/public/inscriptions", () => {
  const ADMIN = {
    userId: "u",
    email: "equipe@exemple.fr",
    status: "validated",
    isSuperAdmin: false,
    universes: ["formations"],
  };

  // Session du mardi 15 décembre 2026 : dernier jour en ligne, le lundi 30 novembre.
  function inscrire(aujourdhui: string, extra: Record<string, unknown> = {}) {
    vi.setSystemTime(new Date(`${aujourdhui}T10:00:00Z`));
    mocks.getSessionById.mockResolvedValue({
      id: "s1",
      status: "open",
      capacite: 8,
      traineeCount: 1,
      dateDebut: new Date("2026-12-15T12:00:00.000Z"),
    });
    const body = {
      sessionId: "s1",
      nom: "Dupont",
      prenom: "Marie",
      email: "marie@exemple.fr",
      inscriptionType: "particulier",
      consentementRgpd: true,
      ...extra,
    };
    return POST({ json: async () => body } as unknown as NextRequest);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.createTrainee.mockResolvedValue({ id: "t1" });
    mocks.getSession.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("inscrit en ligne à 11 jours ouvrés", async () => {
    expect((await inscrire("2026-11-30")).status).toBe(201);
    expect(mocks.createTrainee).toHaveBeenCalledOnce();
  });

  it("refuse à 10 jours ouvrés, sans créer de stagiaire, et invite à appeler", async () => {
    const res = await inscrire("2026-12-01");
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("06 46 65 65 77");
    expect(mocks.createTrainee).not.toHaveBeenCalled();
  });

  it("refuse aussi à un compte EVA connecté qui n'est pas en saisie manuelle", async () => {
    mocks.getSession.mockResolvedValue(ADMIN);
    expect((await inscrire("2026-12-11")).status).toBe(409);
  });

  it("refuse la saisie manuelle sans compte EVA, ou sans l'univers formations", async () => {
    expect((await inscrire("2026-12-11", { manuel: true })).status).toBe(403);
    mocks.getSession.mockResolvedValue({ ...ADMIN, universes: ["flow"] });
    expect((await inscrire("2026-12-11", { manuel: true })).status).toBe(403);
    mocks.getSession.mockResolvedValue({ ...ADMIN, status: "pending" });
    expect((await inscrire("2026-12-11", { manuel: true })).status).toBe(403);
    expect(mocks.createTrainee).not.toHaveBeenCalled();
  });

  it("accepte la saisie manuelle de l'équipe et en garde la trace", async () => {
    mocks.getSession.mockResolvedValue(ADMIN);
    expect((await inscrire("2026-12-11", { manuel: true })).status).toBe(201);
    expect(mocks.recordTraineeEvent).toHaveBeenCalledWith(
      "t1",
      "status_change",
      "Inscription saisie à la main par equipe@exemple.fr",
      { status: "inscrit", source: "manuel" }
    );
  });
});
