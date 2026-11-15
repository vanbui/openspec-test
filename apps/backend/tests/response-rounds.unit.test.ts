import assert from "node:assert/strict";
import test from "node:test";

/*
 * Phase 17 release-for-response readiness (D-10; ASSESS-21 criterion 2; SC1; docs/contract-gaps/phase-17-response-rounds.md
 * "Release-for-Response Readiness and the Editable Guard"). The projection is pure: the caller reads the facts (the
 * assessment with its Risks, the assigned analyst, which owners are eligible people, the open AI proposals, whether an
 * AI job runs, whether a round is open, and the undecided items of earlier rounds) and the projection names each
 * requirement with its state and destination. The rounds module is read at call time, so this file compiles before it
 * exists and the RED step fails on its assertions.
 */

type Requirement = { key: string; label: string; state: "met" | "outstanding"; destination: string; riskId?: string };
type Readiness = { ready: boolean; requirements: Requirement[]; undecidedFromEarlierRounds: number };
type ReadinessFacts = {
  assessment: unknown;
  assignedAnalystId: string | null;
  eligibleOwnerIds: ReadonlySet<string>;
  openAiProposals: number;
  aiJobRunning: boolean;
  responseRoundOpen: boolean;
  acceptanceRoundOpen: boolean;
  undecidedFromEarlierRounds: number;
};
type RoundsModule = {
  RESPONSE_ROUND_MAX: number;
  ROUND_MESSAGE_MAX_LENGTH: number;
  projectReleaseForResponseReadiness: (facts: ReadinessFacts) => Readiness;
};

function rounds(): RoundsModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("../src/api/csrm-assessment/services/response-rounds") as RoundsModule;
}

const ASSIGNEE = "analyst-bob";
const JANE = "requestor-jane";
const RILEY = "owner-riley";

function risk(documentId: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    documentId,
    riskNumber: `RSK-${documentId}`,
    riskStatement: "Unsigned payment files could be altered before the pay run.",
    inherentRating: "High",
    residualRating: "Moderate",
    riskOwner: { documentId: JANE },
    withdrawnAt: null,
    aiProvenance: null,
    ...overrides,
  };
}

function readyFacts(overrides: Partial<ReadinessFacts> = {}, assessmentOverrides: Record<string, unknown> = {}): ReadinessFacts {
  return {
    assessment: {
      assessmentStatus: "in-review",
      approvedBy: null,
      approvalDate: null,
      aiProvenance: null,
      risks: [risk("r1"), risk("r2", { riskOwner: { documentId: RILEY } })],
      ...assessmentOverrides,
    },
    assignedAnalystId: ASSIGNEE,
    eligibleOwnerIds: new Set([JANE, RILEY]),
    openAiProposals: 0,
    aiJobRunning: false,
    responseRoundOpen: false,
    acceptanceRoundOpen: false,
    undecidedFromEarlierRounds: 0,
    ...overrides,
  };
}

const outstanding = (readiness: Readiness): string[] => [...new Set(readiness.requirements.filter((row) => row.state === "outstanding").map((row) => row.key))];
const proposed = { state: "proposed" };

test("the bounds: at most 20 rounds and a 2,000-character round message (D-13; research §B)", () => {
  assert.equal(rounds().RESPONSE_ROUND_MAX, 20);
  assert.equal(rounds().ROUND_MESSAGE_MAX_LENGTH, 2000);
});

test("a ready assessment lists every requirement met in the UI-SPEC order, per active risk, with its destination (D-10)", () => {
  const readiness = rounds().projectReleaseForResponseReadiness(readyFacts());
  assert.equal(readiness.ready, true);
  assert.equal(readiness.undecidedFromEarlierRounds, 0);
  assert.deepEqual(readiness.requirements.map(({ key, label, state, destination, riskId }) => [key, label, state, destination, riskId ?? null]), [
    ["activeRisk", "At least one Risk", "met", "identified-risks", null],
    ["riskStatement", "Risk statement", "met", "risk-r1", "r1"],
    ["inherentRating", "Inherent risk rating", "met", "risk-r1", "r1"],
    ["residualRating", "Residual risk rating", "met", "risk-r1", "r1"],
    ["eligibleOwner", "Eligible risk owner", "met", "risk-r1", "r1"],
    ["riskStatement", "Risk statement", "met", "risk-r2", "r2"],
    ["inherentRating", "Inherent risk rating", "met", "risk-r2", "r2"],
    ["residualRating", "Residual risk rating", "met", "risk-r2", "r2"],
    ["eligibleOwner", "Eligible risk owner", "met", "risk-r2", "r2"],
    ["aiValuesConfirmed", "Review of AI proposals", "met", "assessment-details", null],
    ["aiProposalsDecided", "Decisions on AI proposals", "met", "ai-proposals", null],
    ["noAiJobRunning", "No AI request running", "met", "ai-proposals", null],
    ["noRoundOpen", "No response round open", "met", "response-round", null],
    ["noAcceptanceRoundOpen", "No acceptance round open", "met", "acceptance-round", null],
    ["assessmentEditable", "Assessment can be changed", "met", "assessment-details", null],
    ["requestAssigned", "Request assigned to a Security Analyst", "met", "assignment", null],
  ]);
});

test("an assessment with no active risk has activeRisk outstanding and no per-risk rows; a withdrawn risk has none (D-10; Phase 16 D-13)", () => {
  const empty = rounds().projectReleaseForResponseReadiness(readyFacts({}, { risks: [] }));
  assert.equal(empty.ready, false);
  assert.deepEqual(outstanding(empty), ["activeRisk"]);
  const withdrawnOnly = rounds().projectReleaseForResponseReadiness(readyFacts({}, { risks: [risk("r1", { withdrawnAt: "2026-11-01T00:00:00.000Z", riskOwner: null })] }));
  assert.deepEqual(outstanding(withdrawnOnly), ["activeRisk"]);
  assert.equal(withdrawnOnly.requirements.some((row) => row.riskId !== undefined), false, "A_WITHDRAWN_RISK_HAS_A_ROW");
  // A withdrawn incomplete risk beside a ready one blocks nothing.
  const mixed = rounds().projectReleaseForResponseReadiness(readyFacts({}, { risks: [risk("r1"), risk("rw", { withdrawnAt: "2026-11-01T00:00:00.000Z", riskOwner: null, riskStatement: null })] }));
  assert.equal(mixed.ready, true);
});

test("every other key is outstanding when its fact fails, each per-risk key on its own risk (D-10)", () => {
  const facts = readyFacts({
    assignedAnalystId: null,
    eligibleOwnerIds: new Set(),
    openAiProposals: 2,
    aiJobRunning: true,
    responseRoundOpen: true,
    acceptanceRoundOpen: true,
  }, {
    assessmentStatus: "approved",
    approvedBy: { documentId: ASSIGNEE },
    approvalDate: "2026-11-01T00:00:00.000Z",
    aiProvenance: { schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields: { summary: proposed } },
    risks: [risk("r1", { riskStatement: "  ", inherentRating: null, residualRating: "Unknown", riskOwner: null })],
  });
  const readiness = rounds().projectReleaseForResponseReadiness(facts);
  assert.equal(readiness.ready, false);
  assert.deepEqual(outstanding(readiness), [
    "riskStatement", "inherentRating", "residualRating", "eligibleOwner", "aiValuesConfirmed", "aiProposalsDecided", "noAiJobRunning",
    "noRoundOpen", "noAcceptanceRoundOpen", "assessmentEditable", "requestAssigned",
  ]);
  for (const row of readiness.requirements.filter((candidate) => candidate.riskId !== undefined)) {
    assert.equal(row.riskId, "r1");
    assert.equal(row.destination, "risk-r1");
  }
});

test("an open proposal, a running job, an open round, a released assessment and an unassigned request each make only their own key outstanding (D-10)", () => {
  const released = { assessmentStatus: "approved", approvedBy: { documentId: ASSIGNEE }, approvalDate: "2026-11-01T00:00:00.000Z" };
  for (const [key, facts] of [
    ["aiProposalsDecided", readyFacts({ openAiProposals: 1 })],
    ["noAiJobRunning", readyFacts({ aiJobRunning: true })],
    ["noRoundOpen", readyFacts({ responseRoundOpen: true })],
    // Phase 17.1 (D-22; 17.1-07): an open acceptance round, the second kind of round, at most one of either open.
    ["noAcceptanceRoundOpen", readyFacts({ acceptanceRoundOpen: true })],
    ["assessmentEditable", readyFacts({}, released)],
    ["requestAssigned", readyFacts({ assignedAnalystId: null })],
  ] as Array<[string, ReadinessFacts]>) {
    const readiness = rounds().projectReleaseForResponseReadiness(facts);
    assert.equal(readiness.ready, false, key);
    assert.deepEqual(outstanding(readiness), [key], key);
  }
});

test("a risk without an owner, owned by the assigned analyst or by an ineligible person has eligibleOwner outstanding with its riskId (D-10; G-11)", () => {
  for (const [label, owner, eligible] of [
    ["NO_OWNER", null, [JANE, RILEY]],
    ["ASSIGNED_ANALYST", { documentId: ASSIGNEE }, [JANE, RILEY, ASSIGNEE]],
    ["INELIGIBLE", { documentId: "inactive-person" }, [JANE, RILEY]],
  ] as Array<[string, unknown, string[]]>) {
    const readiness = rounds().projectReleaseForResponseReadiness(readyFacts({ eligibleOwnerIds: new Set(eligible) }, { risks: [risk("r1"), risk("r2", { riskOwner: owner })] }));
    assert.equal(readiness.ready, false, label);
    const rows = readiness.requirements.filter((row) => row.state === "outstanding");
    assert.deepEqual(rows.map(({ key, riskId }) => [key, riskId]), [["eligibleOwner", "r2"]], label);
  }
});

/*
 * Worker instruction 1 (D-10, 17-07's finding): the participant projection masks only Risks (D-26), so an assessment-level
 * AI-proposed value (the summary, the overall rating, a rationale) would reach first-line people. Review of AI proposals
 * counts the assessment's own values as well as each active risk's, as v1 release readiness does.
 */
test("an assessment whose only unreviewed AI value is assessment-level is not ready: aiValuesConfirmed is outstanding (D-10)", () => {
  const assessmentOnly = rounds().projectReleaseForResponseReadiness(readyFacts({}, {
    aiProvenance: { schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields: { overallRating: proposed, summary: { state: "accepted" } } },
  }));
  assert.equal(assessmentOnly.ready, false);
  assert.deepEqual(outstanding(assessmentOnly), ["aiValuesConfirmed"]);
  assert.equal(assessmentOnly.requirements.find((row) => row.key === "aiValuesConfirmed")?.destination, "assessment-details");
  // A risk-level unreviewed value is outstanding too, and leads to that risk.
  const riskOnly = rounds().projectReleaseForResponseReadiness(readyFacts({}, {
    risks: [risk("r1"), risk("r2", { aiProvenance: { schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields: { issueStatement: proposed }, uncitedClaims: [], suggestions: [], adjustments: [] } })],
  }));
  assert.deepEqual(outstanding(riskOnly), ["aiValuesConfirmed"]);
  assert.equal(riskOnly.requirements.find((row) => row.key === "aiValuesConfirmed")?.destination, "risk-r2");
  // A withdrawn risk's unreviewed value blocks nothing.
  const withdrawn = rounds().projectReleaseForResponseReadiness(readyFacts({}, {
    risks: [risk("r1"), risk("rw", { withdrawnAt: "2026-11-01T00:00:00.000Z", aiProvenance: { schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields: { issueStatement: proposed }, uncitedClaims: [], suggestions: [], adjustments: [] } })],
  }));
  assert.equal(withdrawn.ready, true);
  // An unreadable stored record fails closed, as release readiness does (CR-01).
  const unreadable = rounds().projectReleaseForResponseReadiness(readyFacts({}, { aiProvenance: { schemaVersion: 99 } }));
  assert.deepEqual(outstanding(unreadable), ["aiValuesConfirmed"]);
});

test("undecidedFromEarlierRounds carries the earlier rounds' undecided items and blocks nothing (D-13)", () => {
  const readiness = rounds().projectReleaseForResponseReadiness(readyFacts({ undecidedFromEarlierRounds: 3 }));
  assert.equal(readiness.ready, true);
  assert.equal(readiness.undecidedFromEarlierRounds, 3);
});

/*
 * D-43 to D-45 (ASSESS-11 criterion 2): while a response round is open the one guard refuses every analyst content
 * mutation with 409 RESPONSE_ROUND_OPEN, between the record check and the actor check, and isAssessmentEditable reports
 * the round, so an AI job finishing during it lapses. Read through the module namespace, as the guard's other tests do.
 */
type GuardInput = { assessment: unknown; actor: { documentId: string } };
type GuardModule = {
  assertAssessmentEditable: (input: GuardInput) => void;
  isAssessmentEditable: (input: GuardInput) => boolean;
  AssessmentWorkflowError: new (...args: never[]) => Error & { status: number; reason?: string };
};
function guard(): GuardModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("../src/api/csrm-assessment/services/assessment-workflow") as GuardModule;
}
const OPEN_ROUND = { documentId: "round-1", number: 1 };
const refused = (status: number, reason: string | undefined) => (error: unknown) =>
  error instanceof guard().AssessmentWorkflowError && (error as { status: number }).status === status && (error as { reason?: string }).reason === reason;

test("the guard checks not editable, then round open, then owner: each refusal with its own reason (D-45)", () => {
  const { assertAssessmentEditable, isAssessmentEditable } = guard();
  const ownerActor = { documentId: RILEY };
  const owned = [risk("r1", { riskOwner: { documentId: RILEY } })];
  const released = { assessmentStatus: "approved", approvedBy: { documentId: ASSIGNEE }, approvalDate: "2026-11-01T00:00:00.000Z", risks: owned, openResponseRound: OPEN_ROUND, openAcceptanceRound: null };
  assert.throws(() => assertAssessmentEditable({ assessment: released, actor: ownerActor }), refused(409, "ASSESSMENT_NOT_MUTABLE"), "ROUND_BEFORE_RECORD");
  const openOwned = { assessmentStatus: "in-review", approvedBy: null, approvalDate: null, risks: owned, openResponseRound: OPEN_ROUND, openAcceptanceRound: null };
  assert.throws(() => assertAssessmentEditable({ assessment: openOwned, actor: ownerActor }), refused(409, "RESPONSE_ROUND_OPEN"), "OWNER_BEFORE_ROUND");
  assert.throws(() => assertAssessmentEditable({ assessment: openOwned, actor: { documentId: ASSIGNEE } }), refused(409, "RESPONSE_ROUND_OPEN"), "ROUND_ADMITTED");
  assert.equal(isAssessmentEditable({ assessment: openOwned, actor: { documentId: ASSIGNEE } }), false, "ROUND_READ_AS_EDITABLE");
  const closedOwned = { ...openOwned, openResponseRound: null, openAcceptanceRound: null };
  assert.throws(() => assertAssessmentEditable({ assessment: closedOwned, actor: ownerActor }), refused(409, "ACTOR_IS_RISK_OWNER"), "OWNER_ADMITTED");
  assert.doesNotThrow(() => assertAssessmentEditable({ assessment: closedOwned, actor: { documentId: ASSIGNEE } }), "NO_ROUND_REFUSED");
  assert.equal(isAssessmentEditable({ assessment: closedOwned, actor: ownerActor }), true, "NO_ROUND_NOT_EDITABLE");
});

/*
 * D-12 (B-I1): closing a round reads the guard without its round check, never a bare record check, so a close passes
 * the record and actor rules (and every rule a later phase adds) while its own round is open.
 */
test("assertAssessmentEditableForRoundClose passes a mutable assessment with a round open and refuses a released one and a named owner (B-I1)", () => {
  const variant = (guard() as unknown as { assertAssessmentEditableForRoundClose?: (input: GuardInput) => void }).assertAssessmentEditableForRoundClose;
  assert.equal(typeof variant, "function", "ROUND_CLOSE_VARIANT_NOT_EXPORTED");
  const close = variant as (input: GuardInput) => void;
  const bob = { documentId: ASSIGNEE };
  const open = { assessmentStatus: "in-review", approvedBy: null, approvalDate: null, risks: [risk("r1")], openResponseRound: OPEN_ROUND, openAcceptanceRound: null };
  assert.doesNotThrow(() => close({ assessment: open, actor: bob }), "OPEN_ROUND_REFUSED_ITS_CLOSE");
  const released = { ...open, assessmentStatus: "approved", approvedBy: { documentId: ASSIGNEE }, approvalDate: "2026-11-01T00:00:00.000Z" };
  assert.throws(() => close({ assessment: released, actor: bob }), refused(409, "ASSESSMENT_NOT_MUTABLE"), "RELEASED_CLOSED");
  const owned = { ...open, risks: [risk("r1", { riskOwner: { documentId: ASSIGNEE } })] };
  assert.throws(() => close({ assessment: owned, actor: bob }), refused(409, "ACTOR_IS_RISK_OWNER"), "OWNER_CLOSED");
  assert.throws(() => close({ assessment: open, actor: { documentId: "" } }), refused(400, undefined), "BLANK_ACTOR_CLOSED");
});

/*
 * D-14, D-41: the field-completeness check gains "No response round open" and "Responses decided" from the round facts;
 * without them neither is missing (the request lifecycle's and the queue's read). Phase 17.1 (17.1-10): the analyst's
 * checklist is release-and-close readiness, which keeps both rows (assessment-workflow.unit.test.ts).
 */
type V1Module = {
  validateReleaseReadiness: (value: unknown, facts?: unknown) => { ready: boolean; missing: string[] };
};
const v1Assessment = {
  // Phase 17.1 (D-10): the check counts an explicit review only.
  assessmentStatus: "in-review", reviewedBy: "analyst-1", reviewedAt: "2026-11-07T09:00:00.000Z", summary: "Reviewed", overallRating: "High", overallRiskRationale: "Exposure remains.",
  approvedBy: null, approvalDate: null,
  risks: [{
    documentId: "r1", riskNumber: "RSK-001", riskStatement: "A threat could compromise payroll.", inherentLikelihood: "Likely", highestInherentConsequence: "Major",
    inherentRating: "High", residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate", riskOwner: "owner-1",
    treatmentAction: "Accept", targetDate: "2027-08-30", controlImplementations: [], withdrawnAt: null,
  }],
};

test("the field-completeness check misses noResponseRoundOpen and responsesDecided from the round facts, and neither without them (D-14, D-41)", () => {
  const { validateReleaseReadiness } = guard() as unknown as V1Module;
  const quiet = { openAiProposals: 0, responseRounds: { openRoundNumber: null, undecidedCount: 0, firstUndecidedRiskId: null } };
  assert.deepEqual(validateReleaseReadiness(v1Assessment, quiet), { ready: true, missing: [] });
  const open = { openAiProposals: 0, responseRounds: { openRoundNumber: 2, undecidedCount: 0, firstUndecidedRiskId: null } };
  assert.deepEqual(validateReleaseReadiness(v1Assessment, open), { ready: false, missing: ["noResponseRoundOpen"] });
  const undecided = { openAiProposals: 0, responseRounds: { openRoundNumber: null, undecidedCount: 3, firstUndecidedRiskId: "r1" } };
  assert.deepEqual(validateReleaseReadiness(v1Assessment, undecided), { ready: false, missing: ["responsesDecided"] });
  for (const facts of [undefined, { openAiProposals: 0 }]) assert.equal(validateReleaseReadiness(v1Assessment, facts).ready, true);
});
