import { beforeEach, describe, expect, it, vi } from "vitest";

// loadProcedureViolencesPdf ne touche ni à la BDD ni aux Docs : on neutralise
// les modules importés par trainer-contract pour tester le chargement seul.
const mocks = vi.hoisted(() => ({
  getDriveAttachments: vi.fn(),
  getFileAsPdf: vi.fn(),
  isDriveConfigured: vi.fn(),
}));

vi.mock("../db", () => ({ default: {} }));
vi.mock("../google-docs", () => ({ replaceTextInDoc: vi.fn() }));
vi.mock("../drive-provisioning", () => ({ provisionSessionDriveFolder: vi.fn() }));
vi.mock("../appConfig", () => ({
  getDriveAttachments: mocks.getDriveAttachments,
  getDriveDefaultTemplates: vi.fn(async () => ({})),
}));
vi.mock("../google-drive", () => ({
  copyDriveFile: vi.fn(),
  exportDriveDocAsPdf: vi.fn(),
  findOrCreateFolder: vi.fn(),
  getFileAsPdf: mocks.getFileAsPdf,
  isDriveConfigured: mocks.isDriveConfigured,
  trashFile: vi.fn(),
}));

import { loadProcedureViolencesPdf } from "../trainer-contract";

describe("loadProcedureViolencesPdf (procédure jointe au contrat de sous-traitance)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.isDriveConfigured.mockReturnValue(true);
  });

  it("renvoie le PDF configuré", async () => {
    mocks.getDriveAttachments.mockResolvedValue({ procedureViolences: "proc-id" });
    mocks.getFileAsPdf.mockResolvedValue({ buffer: Buffer.from("pdf"), name: "Procédure violences LADS.pdf" });

    const res = await loadProcedureViolencesPdf();

    expect(mocks.getFileAsPdf).toHaveBeenCalledWith("proc-id");
    expect(res).toEqual({ buffer: Buffer.from("pdf"), filename: "Procédure violences LADS.pdf" });
  });

  it("renvoie null si la procédure n'est pas configurée", async () => {
    mocks.getDriveAttachments.mockResolvedValue({ ri: "ri-id" });

    expect(await loadProcedureViolencesPdf()).toBeNull();
    expect(mocks.getFileAsPdf).not.toHaveBeenCalled();
  });

  it("renvoie null si Drive n'est pas configuré", async () => {
    mocks.isDriveConfigured.mockReturnValue(false);

    expect(await loadProcedureViolencesPdf()).toBeNull();
    expect(mocks.getDriveAttachments).not.toHaveBeenCalled();
  });

  it("renvoie null (sans planter l'envoi du contrat) si le fichier est inaccessible", async () => {
    mocks.getDriveAttachments.mockResolvedValue({ procedureViolences: "proc-id" });
    mocks.getFileAsPdf.mockRejectedValue(new Error("Drive get metadata failed (HTTP 404)"));

    expect(await loadProcedureViolencesPdf()).toBeNull();
  });
});
