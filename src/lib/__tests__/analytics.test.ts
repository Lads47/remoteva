import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  session: { findMany: vi.fn() },
  trainee: { findMany: vi.fn() },
  formation: { findUnique: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ default: prismaMock, prisma: prismaMock }));
vi.mock("@/lib/complaint", () => ({ getComplaintStats: vi.fn() }));

import {
  getActivityStats,
  getFormationPublicResults,
  getPedagogyStats,
  getSatisfactionChaudStats,
} from "@/lib/analytics";

beforeEach(() => {
  prismaMock.session.findMany.mockReset();
  prismaMock.trainee.findMany.mockReset();
  prismaMock.formation.findUnique.mockReset();
});

// === Activité ===

describe("getActivityStats", () => {
  it("calcule heures réelles depuis l'émargement (1 demi-journée = 3,5 h)", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      {
        formationId: "f1",
        formation: { dureeJours: 2 }, // nominal 14 h / stagiaire
        trainees: [
          // 4 demi-journées émargées → 14 h réalisées
          { id: "t1", psh: false, attendances: [{ id: "a1" }, { id: "a2" }, { id: "a3" }, { id: "a4" }] },
          // 2 demi-journées émargées → 7 h réalisées
          { id: "t2", psh: true, attendances: [{ id: "a5" }, { id: "a6" }] },
        ],
      },
    ]);

    const stats = await getActivityStats(2026);

    expect(stats.sessionsCount).toBe(1);
    expect(stats.traineesAccueillis).toBe(2);
    expect(stats.stagiairesPSH).toBe(1);
    expect(stats.heuresStagiairesNominales).toBe(28);
    expect(stats.heuresStagiairesRealisees).toBe(21);
    expect(stats.tauxAssiduiteMoyen).toBe(75); // 21/28
  });

  it("fallback sur les heures nominales si aucun émargement saisi", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      {
        formationId: "f1",
        formation: { dureeJours: 3 },
        trainees: [{ id: "t1", psh: false, attendances: [] }],
      },
    ]);

    const stats = await getActivityStats(2026);

    expect(stats.heuresStagiairesRealisees).toBe(21); // 3 × 7
    expect(stats.heuresStagiairesNominales).toBe(21);
    expect(stats.tauxAssiduiteMoyen).toBe(100);
  });

  it("compte les formations distinctes sur plusieurs sessions", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      { formationId: "f1", formation: { dureeJours: 1 }, trainees: [] },
      { formationId: "f1", formation: { dureeJours: 1 }, trainees: [] },
      { formationId: "f2", formation: { dureeJours: 1 }, trainees: [] },
    ]);

    const stats = await getActivityStats(2026);

    expect(stats.sessionsCount).toBe(3);
    expect(stats.formationsDistinctesCount).toBe(2);
    expect(stats.tauxAssiduiteMoyen).toBe(0); // aucun stagiaire → pas de division
  });
});

// === Satisfaction à chaud ===

function chaudSession(answersPerResponse: { questionName: string; value: string }[][], invited = 0) {
  return {
    _count: { trainees: invited },
    satisfactionResponses: answersPerResponse.map((answers) => ({ answers })),
  };
}

describe("getSatisfactionChaudStats", () => {
  it("classe le NPS : ≥9 promoteur, 7-8 passif, <7 détracteur", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      chaudSession(
        [
          [{ questionName: "recommandation_nps", value: "10" }],
          [{ questionName: "recommandation_nps", value: "9" }],
          [{ questionName: "recommandation_nps", value: "7" }],
          [{ questionName: "recommandation_nps", value: "3" }],
        ],
        4
      ),
    ]);

    const stats = await getSatisfactionChaudStats(2026);

    expect(stats.npsPromoters).toBe(2);
    expect(stats.npsPassives).toBe(1);
    expect(stats.npsDetractors).toBe(1);
    expect(stats.npsTotal).toBe(4);
    expect(stats.npsScore).toBe(25); // (2-1)/4 = 25
    expect(stats.responseRate).toBe(1);
  });

  it("npsScore null sans aucune réponse NPS", async () => {
    prismaMock.session.findMany.mockResolvedValue([chaudSession([], 5)]);

    const stats = await getSatisfactionChaudStats(2026);

    expect(stats.npsScore).toBeNull();
    expect(stats.invitedTotal).toBe(5);
    expect(stats.submittedTotal).toBe(0);
    expect(stats.responseRate).toBe(0);
  });

  it("moyenne Likert sur les questions du set chaud uniquement", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      chaudSession(
        [
          [
            { questionName: "satisfaction_globale", value: "5" },
            { questionName: "attentes", value: "4" },
            { questionName: "commentaire_libre", value: "super" }, // ignoré
          ],
        ],
        1
      ),
    ]);

    const stats = await getSatisfactionChaudStats(2026);

    expect(stats.globalCount).toBe(2);
    expect(stats.globalAverage).toBe(4.5);
  });

  it("ignore les valeurs hors bornes ou non numériques", async () => {
    prismaMock.session.findMany.mockResolvedValue([
      chaudSession(
        [
          [
            { questionName: "recommandation_nps", value: "11" },   // hors bornes
            { questionName: "recommandation_nps", value: "abc" },  // non numérique
            { questionName: "satisfaction_globale", value: "6" },  // hors bornes Likert
            { questionName: "satisfaction_globale", value: "0" },  // hors bornes Likert
          ],
        ],
        1
      ),
    ]);

    const stats = await getSatisfactionChaudStats(2026);

    expect(stats.npsTotal).toBe(0);
    expect(stats.npsScore).toBeNull();
    expect(stats.globalCount).toBe(0);
    expect(stats.globalAverage).toBeNull();
  });
});

// === Pédagogie ===

function pedagogyTrainee(opts: {
  override?: string | null;
  expectedExerciseIds?: string[];
  evaluations?: { exerciseId: string; globalNote: string | null }[];
}) {
  return {
    id: "t",
    objectifsAtteintsOverride: opts.override ?? null,
    exerciseEvaluations: opts.evaluations ?? [],
    session: {
      formation: {
        evaluationExercises: (opts.expectedExerciseIds ?? []).map((id) => ({ id })),
      },
    },
  };
}

describe("getPedagogyStats", () => {
  it("répartit les stagiaires selon le verdict pondéré", async () => {
    prismaMock.trainee.findMany.mockResolvedValue([
      // tous acquis → atteints
      pedagogyTrainee({
        expectedExerciseIds: ["e1", "e2"],
        evaluations: [
          { exerciseId: "e1", globalNote: "acquis" },
          { exerciseId: "e2", globalNote: "acquis" },
        ],
      }),
      // 1 acquis + 1 en_cours → partiellement (ratio 0.75, pas complet)
      pedagogyTrainee({
        expectedExerciseIds: ["e1", "e2"],
        evaluations: [
          { exerciseId: "e1", globalNote: "acquis" },
          { exerciseId: "e2", globalNote: "en_cours" },
        ],
      }),
      // override manuel prime malgré les notes acquises
      pedagogyTrainee({
        override: "non_atteints",
        expectedExerciseIds: ["e1"],
        evaluations: [{ exerciseId: "e1", globalNote: "acquis" }],
      }),
      // aucune note → non évalué
      pedagogyTrainee({ expectedExerciseIds: ["e1"] }),
      // aucun exercice attendu → non évalué
      pedagogyTrainee({}),
    ]);

    const stats = await getPedagogyStats(2026);

    expect(stats.traineesTotal).toBe(5);
    expect(stats.atteints).toBe(1);
    expect(stats.partiellementAtteints).toBe(1);
    expect(stats.nonAtteints).toBe(1);
    expect(stats.nonEvalues).toBe(2);
    expect(stats.tauxAtteinte).toBe(33); // 1/3 évalués
  });

  it("dédoublonne les évaluations multiples d'un même exercice", async () => {
    prismaMock.trainee.findMany.mockResolvedValue([
      pedagogyTrainee({
        expectedExerciseIds: ["e1"],
        evaluations: [
          { exerciseId: "e1", globalNote: "non_acquis" },
          { exerciseId: "e1", globalNote: "acquis" }, // dernière note conservée
        ],
      }),
    ]);

    const stats = await getPedagogyStats(2026);

    expect(stats.atteints).toBe(1);
    expect(stats.nonAtteints).toBe(0);
  });

  it("tauxAtteinte = 0 quand personne n'est évalué", async () => {
    prismaMock.trainee.findMany.mockResolvedValue([
      pedagogyTrainee({ expectedExerciseIds: ["e1"] }),
    ]);

    const stats = await getPedagogyStats(2026);

    expect(stats.nonEvalues).toBe(1);
    expect(stats.tauxAtteinte).toBe(0);
  });
});

// 27/11 — le BPF ne compte que les stagiaires réellement formés.
import { getBpfStats, stagiaireFormePourBpf } from "../analytics";

describe("BPF : stagiaires réellement formés", () => {
  it("terminé, ou au moins une présence ; jamais un simple inscrit", () => {
    expect(stagiaireFormePourBpf({ status: "termine", presences: 0 })).toBe(true);
    expect(stagiaireFormePourBpf({ status: "abandonne", presences: 2 })).toBe(true);
    expect(stagiaireFormePourBpf({ status: "devis_envoye", presences: 0 })).toBe(false);
    expect(stagiaireFormePourBpf({ status: "abandonne", presences: 0 })).toBe(false);
  });

  it("une session passée sans stagiaire formé ne compte ni stagiaire, ni session, ni formation", async () => {
    const stagiaire = (status: string, presences: number) => ({
      status, psh: false, statutActuel: "Salarié", inscriptionType: "entreprise",
      modeFinancement: "OPCO", opcoDetecte: "", montantHT: 1000,
      attendances: Array.from({ length: presences }, (_, i) => ({ id: `a${i}` })),
    });
    prismaMock.session.findMany.mockResolvedValue([
      { id: "ia", formationId: "fIA", formation: { code: "IAN1", nomLong: "IA", dureeJours: 1, prixHT: 900 }, trainees: [stagiaire("devis_envoye", 0)] },
      { id: "vmix", formationId: "fV", formation: { code: "vMixV1", nomLong: "vMix", dureeJours: 5, prixHT: 2500 }, trainees: [stagiaire("termine", 10)] },
    ]);
    const bpf = await getBpfStats(2026);
    expect(bpf.totalTrainees).toBe(1);
    expect(bpf.totalSessions).toBe(1);
    expect(bpf.totalFormations).toBe(1);
    expect(bpf.byFormation.map((f) => f.code)).toEqual(["vMixV1"]);
    expect(bpf.totalHeuresStagiaires).toBe(35);
  });

  it("CA HT : montantHT du stagiaire si renseigné, sinon prix catalogue formation", async () => {
    const stagiaire = (montantHT: number | null) => ({
      status: "termine", psh: false, statutActuel: "Salarié", inscriptionType: "entreprise",
      modeFinancement: "OPCO", opcoDetecte: "", montantHT,
      attendances: [{ id: "a1" }],
    });
    prismaMock.session.findMany.mockResolvedValue([
      {
        id: "vmix", formationId: "fV",
        formation: { code: "vMixV1", nomLong: "vMix", dureeJours: 1, prixHT: 1200 },
        // 1 sans montant → 1200 (prix catalogue) ; 1 avec montant → 900
        trainees: [stagiaire(null), stagiaire(900)],
      },
    ]);
    const bpf = await getBpfStats(2026);
    expect(bpf.totalCaHt).toBe(2100);
    expect(bpf.byFormation[0].ca).toBe(2100);
  });
});

// === Résultats publics (site) : méthode de calcul, Qualiopi V10 ind. 2 ===

describe("getFormationPublicResults", () => {
  const trainee = (notes: string[]) => ({
    objectifsAtteintsOverride: null,
    exerciseEvaluations: notes.map((globalNote, i) => ({ globalNote, exerciseId: `e${i + 1}` })),
  });
  const response = (nps: string | null, likert: string[]) => ({
    answers: [
      ...(nps === null ? [] : [{ questionName: "recommandation_nps", value: nps }]),
      ...likert.map((value) => ({ questionName: "satisfaction_globale", value })),
    ],
  });
  const formation = { evaluationExercises: [{ id: "e1" }, { id: "e2" }] };

  it("renvoie la période couverte et le nombre de répondants de chaque chiffre", async () => {
    prismaMock.formation.findUnique.mockResolvedValue({ id: "f1", code: "vMixV1", nomLong: "vMix", active: true });
    prismaMock.session.findMany.mockResolvedValue([
      {
        dateDebut: new Date("2027-03-01T08:00:00Z"),
        dateFin: new Date("2027-03-05T16:00:00Z"),
        _count: { trainees: 3 },
        satisfactionResponses: [response("10", ["5"]), response("9", ["4"])],
        trainees: [trainee(["acquis", "acquis"]), trainee(["acquis", "en_cours"]), trainee([])],
        formation,
      },
      {
        dateDebut: new Date("2027-01-11T08:00:00Z"),
        dateFin: new Date("2027-01-15T16:00:00Z"),
        _count: { trainees: 2 },
        satisfactionResponses: [response(null, ["3"]), response("4", ["5"])],
        trainees: [trainee(["acquis", "acquis"]), trainee(["non_acquis", "non_acquis"])],
        formation,
      },
    ]);

    const r = await getFormationPublicResults("vMixV1");

    expect(r?.hasEnoughData).toBe(true);
    expect(r?.traineesAccueillisTotal).toBe(5);
    expect(r?.periodStart).toBe("2027-01-11T08:00:00.000Z");
    expect(r?.periodEnd).toBe("2027-03-05T16:00:00.000Z");
    expect(r?.satisfactionRespondents).toBe(4);
    expect(r?.responseRate).toBe(80); // 4 questionnaires / 5 stagiaires
    expect(r?.npsRespondents).toBe(3); // un questionnaire sans réponse NPS
    expect(r?.npsScore).toBe(33); // 2 promoteurs, 1 détracteur sur 3
    expect(r?.objectifsEvaluated).toBe(4); // le stagiaire sans note est exclu
    expect(r?.objectifsAtteintsRate).toBe(50); // 2 atteints sur 4 évalués
  });

  it("ne publie ni période ni effectifs sous 5 stagiaires", async () => {
    prismaMock.formation.findUnique.mockResolvedValue({ id: "f1", code: "IAN1", nomLong: "IA", active: true });
    prismaMock.session.findMany.mockResolvedValue([
      {
        dateDebut: new Date("2027-02-01T08:00:00Z"),
        dateFin: new Date("2027-02-01T16:00:00Z"),
        _count: { trainees: 2 },
        satisfactionResponses: [response("10", ["5"])],
        trainees: [trainee(["acquis", "acquis"]), trainee(["acquis", "acquis"])],
        formation,
      },
    ]);

    const r = await getFormationPublicResults("IAN1");

    expect(r?.hasEnoughData).toBe(false);
    expect(r?.periodStart).toBeNull();
    expect(r?.periodEnd).toBeNull();
    expect(r?.satisfactionRespondents).toBe(0);
    expect(r?.npsRespondents).toBe(0);
    expect(r?.objectifsEvaluated).toBe(0);
  });
});
