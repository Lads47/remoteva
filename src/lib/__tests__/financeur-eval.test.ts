import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ default: {}, prisma: {} }));

import { financeurDossierLine, financeurLabel, hasFinanceurExterne } from "@/lib/financeur";
import { groupPartyContacts, parsePartyKind } from "@/lib/sponsor-eval";

describe("financeur", () => {
  it("financeur extérieur : OPCO, AFDAS, France Travail", () => {
    expect(hasFinanceurExterne("OPCO entreprise")).toBe(true);
    expect(hasFinanceurExterne("AFDAS (Intermittents)")).toBe(true);
    expect(hasFinanceurExterne("France Travail")).toBe(true);
    expect(hasFinanceurExterne("Fonds propres entreprise")).toBe(false);
    expect(hasFinanceurExterne("Financement personnel")).toBe(false);
    expect(hasFinanceurExterne("")).toBe(false);
  });

  it("nom court du financeur", () => {
    expect(financeurLabel("AFDAS (Intermittents)", "")).toBe("AFDAS");
    expect(financeurLabel("OPCO entreprise", "ATLAS")).toBe("ATLAS");
    expect(financeurLabel("OPCO entreprise", "GENERIQUE")).toBe("OPCO");
    expect(financeurLabel("France Travail", "")).toBe("France Travail");
  });

  it("ligne de dossier : n° OPCO, sinon n° Kairos", () => {
    expect(financeurDossierLine({ prenom: "Léa", nom: "Martin", idOpco: "A-12", kairosId: "" })).toBe("Léa Martin (dossier n° A-12)");
    expect(financeurDossierLine({ prenom: "Léa", nom: "Martin", idOpco: "", kairosId: "K9" })).toBe("Léa Martin (dossier n° K9)");
    expect(financeurDossierLine({ prenom: "Léa", nom: "Martin" })).toBe("Léa Martin");
  });
});

const base = {
  prenom: "",
  nom: "",
  inscriptionType: "particulier",
  referentEmail: "",
  raisonSociale: "",
  contactAdmin: "",
  financeurEmail: "",
  modeFinancement: "",
  opcoDetecte: "",
  idOpco: "",
  kairosId: "",
};

describe("groupPartyContacts", () => {
  it("un contact entreprise et un contact financeur par e-mail, dossiers regroupés", () => {
    const contacts = groupPartyContacts([
      {
        ...base,
        prenom: "Léa",
        nom: "Martin",
        inscriptionType: "entreprise",
        referentEmail: "RH@Studio.fr",
        raisonSociale: "Studio",
        financeurEmail: "conseil@afdas.com",
        modeFinancement: "AFDAS (Intermittents)",
        idOpco: "111",
      },
      {
        ...base,
        prenom: "Tom",
        nom: "Petit",
        inscriptionType: "entreprise",
        referentEmail: "rh@studio.fr",
        raisonSociale: "Studio",
        financeurEmail: " Conseil@AFDAS.com ",
        modeFinancement: "AFDAS (Intermittents)",
        idOpco: "222",
      },
      { ...base, prenom: "Zoé", nom: "Roy", financeurEmail: "agent@francetravail.fr", modeFinancement: "France Travail", kairosId: "K1" },
      { ...base, prenom: "Sans", nom: "Contact", modeFinancement: "OPCO entreprise" },
    ]);
    expect(contacts).toEqual([
      { kind: "entreprise", email: "rh@studio.fr", companyName: "Studio", contactName: "", reference: "" },
      {
        kind: "financeur",
        email: "conseil@afdas.com",
        companyName: "AFDAS",
        contactName: "",
        reference: "Léa Martin (dossier n° 111) ; Tom Petit (dossier n° 222)",
      },
      {
        kind: "financeur",
        email: "agent@francetravail.fr",
        companyName: "France Travail",
        contactName: "",
        reference: "Zoé Roy (dossier n° K1)",
      },
    ]);
  });

  it("un particulier n'a pas d'enquête entreprise, même avec un referentEmail", () => {
    expect(groupPartyContacts([{ ...base, referentEmail: "x@y.fr" }])).toEqual([]);
  });

  it("type inconnu → entreprise (rétrocompatibilité des anciennes réponses)", () => {
    expect(parsePartyKind("financeur")).toBe("financeur");
    expect(parsePartyKind("entreprise")).toBe("entreprise");
    expect(parsePartyKind(null)).toBe("entreprise");
  });
});
