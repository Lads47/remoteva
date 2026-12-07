import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RESPECT_SECURITE_TEXT,
  REFERENTE_VIOLENCES,
  SECOND_CONTACT_VIOLENCES,
  consignesFormateurText,
  respectSecuriteHtml,
} from "../prevention-violences";
import { sendConvocationToStagiaire, sendTrainerContractEmail, sendTrainerSessionAssignment } from "../mailer";

type SentBody = { html: string; text: string; attachments?: { filename: string; content: string }[] };

describe("textes de la procédure violences (ind. 12)", () => {
  it("l'annexe A donne la référente, le second contact et les urgences", () => {
    expect(RESPECT_SECURITE_TEXT).toContain(REFERENTE_VIOLENCES.nom);
    expect(RESPECT_SECURITE_TEXT).toContain(REFERENTE_VIOLENCES.telephone);
    expect(RESPECT_SECURITE_TEXT).toContain(REFERENTE_VIOLENCES.email);
    expect(RESPECT_SECURITE_TEXT).toContain(SECOND_CONTACT_VIOLENCES.email);
    expect(RESPECT_SECURITE_TEXT).toContain("17 ou 112");
  });

  it("le bloc HTML échappe les apostrophes", () => {
    const html = respectSecuriteHtml();
    expect(html).not.toContain("l'avoir");
    expect(html).toContain("l&#39;avoir");
  });

  it("les consignes formateur demandent de prévenir la référente le jour même", () => {
    const t = consignesFormateurText();
    expect(t).toContain("le jour même");
    expect(t).toContain(REFERENTE_VIOLENCES.telephone);
  });
});

describe("mails qui reprennent la procédure", () => {
  const sent: SentBody[] = [];

  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("RESEND_FROM", "test@example.com");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body) as SentBody);
        return new Response(JSON.stringify({ id: "msg_1" }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const session = {
    formationNomLong: "Concevoir et piloter une régie vidéo virtuelle avec vMix",
    sessionDateDebut: "2027-03-01",
    sessionDateFin: "2027-03-05",
  };

  it("la convocation contient l'annexe A, en HTML et en texte", async () => {
    const res = await sendConvocationToStagiaire({
      to: "stagiaire@example.com",
      prenom: "Alex",
      nom: "Test",
      ...session,
      sessionLieu: "Marmande",
      sessionHoraires: "9h-17h",
      convocationPdfBuffer: Buffer.from("pdf"),
      convocationPdfFilename: "convocation.pdf",
    });
    expect(res.success).toBe(true);
    const [mail] = sent;
    expect(mail.html).toContain("Respect et sécurité pendant la formation");
    expect(mail.html).toContain(REFERENTE_VIOLENCES.telephone);
    expect(mail.text).toContain(RESPECT_SECURITE_TEXT);
  });

  it("le mail d'assignation et le mail de contrat donnent les consignes au formateur", async () => {
    await sendTrainerSessionAssignment({
      to: "formateur@example.com",
      prenom: "Sam",
      ...session,
      sessionCode: "VMIX-2703",
      sessionLieu: "Marmande",
      sessionHoraires: "9h-17h",
      sessionCapacite: 8,
      sessionUrl: "https://evaremote.com/formateur/sessions/x",
    });
    await sendTrainerContractEmail({
      to: "formateur@example.com",
      prenom: "Sam",
      ...session,
      sessionCode: "VMIX-2703",
      montantHt: 1000,
      contractPdfBuffer: Buffer.from("pdf"),
      contractPdfFilename: "contrat.pdf",
      sessionUrl: "https://evaremote.com/formateur/sessions/x",
    });
    expect(sent).toHaveLength(2);
    for (const mail of sent) {
      expect(mail.html).toContain("Prévention des violences, du harcèlement et des discriminations");
      expect(mail.text).toContain(consignesFormateurText());
    }
  });

  const contrat = {
    to: "formateur@example.com",
    prenom: "Sam",
    ...session,
    sessionCode: "VMIX-2703",
    montantHt: 1000,
    contractPdfBuffer: Buffer.from("pdf"),
    contractPdfFilename: "contrat.pdf",
    sessionUrl: "https://evaremote.com/formateur/sessions/x",
  };

  it("le mail de contrat joint la procédure quand elle est fournie (art. 2, point 9)", async () => {
    await sendTrainerContractEmail({
      ...contrat,
      procedurePdfBuffer: Buffer.from("procedure"),
      procedurePdfFilename: "Procédure violences LADS.pdf",
    });
    const [mail] = sent;
    expect(mail.attachments?.map((a) => a.filename)).toEqual(["contrat.pdf", "Procédure violences LADS.pdf"]);
    expect(mail.attachments?.[1].content).toBe(Buffer.from("procedure").toString("base64"));
    expect(mail.html).toContain("en pièces jointes</strong> votre contrat de sous-traitance et notre procédure");
    expect(mail.text).toContain("(article 2, point 9)");
  });

  it("sans procédure, le mail de contrat part avec le contrat seul et ne l'annonce pas", async () => {
    await sendTrainerContractEmail(contrat);
    const [mail] = sent;
    expect(mail.attachments?.map((a) => a.filename)).toEqual(["contrat.pdf"]);
    expect(mail.html).toContain("en pièce jointe</strong> votre contrat de sous-traitance.");
    expect(mail.text).not.toContain("point 9");
  });
});
