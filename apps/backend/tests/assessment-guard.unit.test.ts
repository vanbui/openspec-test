import assert from "node:assert/strict";
import test from "node:test";

import * as assessmentWorkflowModule from "../src/api/csrm-assessment/services/assessment-workflow";
import { AssessmentWorkflowError } from "../src/api/csrm-assessment/services/assessment-workflow";

/*
 * Phase 17 G-11 (D-18, D-45; ASSESS-21 criterion 4): the one editable guard's fixed order. A blank actor is the 400; an
 * assessment that is not mutable is 409 ASSESSMENT_NOT_MUTABLE before any rule about the actor; then a current owner of
 * an active Risk of the assessment is 409 ACTOR_IS_RISK_OWNER. The owner of withdrawn Risks only is no owner (the one
 * active-risk rule). The non-throwing form answers the record-level rules only, so a job's lapse never depends on who
 * started it. Phase 17.1 (D-18, D-23, D-56; 17.1-06) adds the executive approver rule after the owner rule: a person
 * named executive approver of an active Risk of the assessment is 409 ACTOR_IS_EXECUTIVE_APPROVER.
 */

type GuardInput = { assessment: unknown; actor: { documentId: string } };
type GuardModule = {
  assertAssessmentEditable: (input: GuardInput) => void;
  assertAssessmentEditableForRoundClose: (input: GuardInput) => void;
  isAssessmentEditable: (input: GuardInput) => boolean;
};

const { assertAssessmentEditable, assertAssessmentEditableForRoundClose, isAssessmentEditable } = assessmentWorkflowModule as unknown as GuardModule;

const releaseDate = "2026-11-01T09:00:00.000Z";
const owner = { documentId: "analyst-owner" };
const other = { documentId: "analyst-other" };

function risk(documentId: string, ownerId: string | null, withdrawnAt: string | null = null, approverId: string | null = null): Record<string, unknown> {
  return { documentId, riskOwner: ownerId === null ? null : { documentId: ownerId }, executiveApprover: approverId === null ? null : { documentId: approverId }, withdrawnAt };
}

function assessment(status: "draft" | "in-review" | "approved", risks: Array<Record<string, unknown>>): Record<string, unknown> {
  return status === "approved"
    ? { assessmentStatus: "approved", approvedBy: { documentId: "analyst-releaser" }, approvalDate: releaseDate, risks, openResponseRound: null, openAcceptanceRound: null }
    : { assessmentStatus: status, approvedBy: null, approvalDate: null, risks, openResponseRound: null, openAcceptanceRound: null };
}

const refusedWith = (status: number, reason: string | undefined) => (error: unknown) =>
  error instanceof AssessmentWorkflowError && error.status === status && error.reason === reason;

test("an editable assessment whose active risk the actor owns refuses them 409 ACTOR_IS_RISK_OWNER (D-18)", () => {
  for (const status of ["draft", "in-review"] as const) {
    const owned = assessment(status, [risk("risk-1", "requestor-1"), risk("risk-2", owner.documentId)]);
    assert.throws(() => assertAssessmentEditable({ assessment: owned, actor: owner }), refusedWith(409, "ACTOR_IS_RISK_OWNER"), `OWNER_ADMITTED_${status}`);
  }
});

test("a released assessment the actor owns a risk of answers ASSESSMENT_NOT_MUTABLE: the record-level check comes first (D-45)", () => {
  const released = assessment("approved", [risk("risk-1", owner.documentId)]);
  assert.throws(() => assertAssessmentEditable({ assessment: released, actor: owner }), refusedWith(409, "ASSESSMENT_NOT_MUTABLE"), "OWNER_CHECK_BEFORE_MUTABILITY");
  assert.equal(isAssessmentEditable({ assessment: released, actor: owner }), false, "RELEASED_IS_EDITABLE");
});

test("the owner of a withdrawn risk only, and another analyst, pass the guard (the one active-risk rule)", () => {
  const withdrawnOnly = assessment("in-review", [risk("risk-1", owner.documentId, releaseDate), risk("risk-2", "requestor-1")]);
  assert.doesNotThrow(() => assertAssessmentEditable({ assessment: withdrawnOnly, actor: owner }), "WITHDRAWN_OWNER_REFUSED");
  const owned = assessment("draft", [risk("risk-1", owner.documentId)]);
  assert.doesNotThrow(() => assertAssessmentEditable({ assessment: owned, actor: other }), "OTHER_ANALYST_REFUSED");
  const unowned = assessment("draft", [risk("risk-1", null)]);
  assert.doesNotThrow(() => assertAssessmentEditable({ assessment: unowned, actor: owner }), "UNOWNED_REFUSED");
});

test("isAssessmentEditable answers the record-level rules only: true for an owner of an editable assessment (D-45)", () => {
  for (const status of ["draft", "in-review"] as const) {
    const owned = assessment(status, [risk("risk-1", owner.documentId)]);
    assert.equal(isAssessmentEditable({ assessment: owned, actor: owner }), true, `OWNER_LAPSES_A_JOB_${status}`);
    assert.equal(isAssessmentEditable({ assessment: owned, actor: other }), true, `OTHER_LAPSES_A_JOB_${status}`);
  }
});

test("a blank actor is still the 400, before the record-level check", () => {
  const released = assessment("approved", [risk("risk-1", owner.documentId)]);
  for (const blank of [{ documentId: "" }, { documentId: "  " }, {} as { documentId: string }]) {
    assert.throws(() => assertAssessmentEditable({ assessment: released, actor: blank }), refusedWith(400, undefined), "BLANK_ACTOR_ADMITTED");
  }
});

/*
 * Plan 17-09 (W13, RB-B1): the round fact fails closed. An assessment loaded without `openResponseRound` is refused with
 * a plain error by both forms of the guard, never read as "no round open" and never answered as a 409.
 */
test("an assessment whose round fact was not loaded is refused with a plain error by both forms of the guard (W13)", () => {
  const { openResponseRound: _absent, ...unloaded } = assessment("draft", [risk("risk-1", "requestor-1")]);
  const notLoaded = (error: unknown) => error instanceof Error && !(error instanceof AssessmentWorkflowError)
    && error.message === "CSRM assessment round state was not loaded.";
  assert.throws(() => assertAssessmentEditable({ assessment: unloaded, actor: other }), notLoaded, "GUARD_READ_A_MISSING_ROUND_FACT");
  assert.throws(() => isAssessmentEditable({ assessment: unloaded, actor: other }), notLoaded, "IS_EDITABLE_READ_A_MISSING_ROUND_FACT");
});

/*
 * Phase 17.1 (D-18, D-23, D-56; G-11; 17.1-06): the guard's order after this plan is ASSESSMENT_NOT_MUTABLE,
 * RESPONSE_ROUND_OPEN, ACTOR_IS_RISK_OWNER, ACTOR_IS_EXECUTIVE_APPROVER. A person named executive approver of an active
 * Risk is never an analyst on that assessment; the approver of withdrawn Risks only is no approver; the non-throwing
 * form applies no actor rule.
 */
const approver = { documentId: "analyst-approver" };
const roundOpen = (value: Record<string, unknown>) => ({ ...value, openResponseRound: { documentId: "round-1", roundNumber: 1 } });

test("the guard's order: not mutable, then a round open, then the owner rule, then the executive approver rule (D-18, D-45, D-56)", () => {
  const both = [risk("risk-1", approver.documentId), risk("risk-2", "requestor-1", null, approver.documentId)];
  const order: Array<[string, Record<string, unknown>, number, string]> = [
    ["NOT_MUTABLE_FIRST", assessment("approved", both), 409, "ASSESSMENT_NOT_MUTABLE"],
    ["ROUND_BEFORE_THE_ACTOR", roundOpen(assessment("in-review", both)), 409, "RESPONSE_ROUND_OPEN"],
    ["OWNER_BEFORE_APPROVER", assessment("in-review", both), 409, "ACTOR_IS_RISK_OWNER"],
    ["APPROVER_ONLY", assessment("in-review", [risk("risk-1", "requestor-1", null, approver.documentId)]), 409, "ACTOR_IS_EXECUTIVE_APPROVER"],
  ];
  const seen: string[] = [];
  for (const [label, value, status, reason] of order) {
    assert.throws(() => assertAssessmentEditable({ assessment: value, actor: approver }), refusedWith(status, reason), label);
    seen.push(reason);
  }
  assert.deepEqual(seen, ["ASSESSMENT_NOT_MUTABLE", "RESPONSE_ROUND_OPEN", "ACTOR_IS_RISK_OWNER", "ACTOR_IS_EXECUTIVE_APPROVER"], "GUARD_ORDER");
});

test("an executive approver of an active risk is refused ACTOR_IS_EXECUTIVE_APPROVER in draft and in review; the approver of a withdrawn risk only, and an actor named on nothing, pass (G-11)", () => {
  for (const status of ["draft", "in-review"] as const) {
    const named = assessment(status, [risk("risk-1", "requestor-1"), risk("risk-2", "requestor-1", null, approver.documentId)]);
    assert.throws(() => assertAssessmentEditable({ assessment: named, actor: approver }), refusedWith(409, "ACTOR_IS_EXECUTIVE_APPROVER"), `APPROVER_ADMITTED_${status}`);
    assert.doesNotThrow(() => assertAssessmentEditable({ assessment: named, actor: other }), `UNNAMED_REFUSED_${status}`);
  }
  const withdrawnOnly = assessment("in-review", [risk("risk-1", "requestor-1", releaseDate, approver.documentId), risk("risk-2", "requestor-1")]);
  assert.doesNotThrow(() => assertAssessmentEditable({ assessment: withdrawnOnly, actor: approver }), "WITHDRAWN_APPROVER_REFUSED");
});

test("the round-close variant applies the executive approver rule too, and isAssessmentEditable applies no actor rule (B-I1, D-45)", () => {
  const named = roundOpen(assessment("in-review", [risk("risk-1", "requestor-1", null, approver.documentId)]));
  assert.throws(() => assertAssessmentEditableForRoundClose({ assessment: named, actor: approver }), refusedWith(409, "ACTOR_IS_EXECUTIVE_APPROVER"), "ROUND_CLOSE_ADMITS_THE_APPROVER");
  assert.doesNotThrow(() => assertAssessmentEditableForRoundClose({ assessment: named, actor: other }), "ROUND_CLOSE_REFUSES_THE_UNNAMED");
  const editable = assessment("draft", [risk("risk-1", "requestor-1", null, approver.documentId)]);
  assert.equal(isAssessmentEditable({ assessment: editable, actor: approver }), true, "APPROVER_LAPSES_A_JOB");
});

/*
 * Phase 17.1 (D-23; 17.1-PLAN-CHECK iteration 2, B3; 17.1-07): the acceptance-round lock is the guard's step after the
 * response round. While an acceptance round is open every analyst content change is 409 ACCEPTANCE_ROUND_OPEN, ahead of
 * the actor rules and behind the record check and an open response round. The round-close variant keeps it (it skips
 * only the response round rule), the non-throwing form reads it, and a record loaded without the fact fails closed.
 */
const acceptanceOpen = (value: Record<string, unknown>) => ({ ...value, openAcceptanceRound: { documentId: "acceptance-1", number: 1 } });

test("the guard's order with an acceptance round: not mutable, a response round, the acceptance round, then the owner and the approver rules (D-23)", () => {
  const both = [risk("risk-1", approver.documentId), risk("risk-2", "requestor-1", null, approver.documentId)];
  const order: Array<[string, Record<string, unknown>, string]> = [
    ["NOT_MUTABLE_FIRST", acceptanceOpen(assessment("approved", both)), "ASSESSMENT_NOT_MUTABLE"],
    ["RESPONSE_ROUND_BEFORE_ACCEPTANCE", roundOpen(acceptanceOpen(assessment("in-review", both))), "RESPONSE_ROUND_OPEN"],
    ["ACCEPTANCE_BEFORE_THE_OWNER", acceptanceOpen(assessment("in-review", both)), "ACCEPTANCE_ROUND_OPEN"],
    ["ACCEPTANCE_BEFORE_THE_APPROVER", acceptanceOpen(assessment("in-review", [risk("risk-1", "requestor-1", null, approver.documentId)])), "ACCEPTANCE_ROUND_OPEN"],
  ];
  for (const [label, value, reason] of order) {
    assert.throws(() => assertAssessmentEditable({ assessment: value, actor: approver }), refusedWith(409, reason), label);
  }
  assert.throws(() => assertAssessmentEditable({ assessment: acceptanceOpen(assessment("draft", [risk("risk-1", "requestor-1")])), actor: other }),
    refusedWith(409, "ACCEPTANCE_ROUND_OPEN"), "AN_UNNAMED_ANALYST_EDITS_DURING_THE_ROUND");
});

test("the round-close variant refuses with ACCEPTANCE_ROUND_OPEN too, and isAssessmentEditable is false while an acceptance round is open (D-23, B3)", () => {
  const open = acceptanceOpen(assessment("in-review", [risk("risk-1", "requestor-1")]));
  assert.throws(() => assertAssessmentEditableForRoundClose({ assessment: open, actor: other }), refusedWith(409, "ACCEPTANCE_ROUND_OPEN"), "ROUND_CLOSE_SKIPS_THE_ACCEPTANCE_ROUND");
  assert.equal(isAssessmentEditable({ assessment: open, actor: other }), false, "AN_AI_JOB_FINISHES_DURING_THE_ACCEPTANCE_ROUND");
  assert.equal(isAssessmentEditable({ assessment: assessment("in-review", [risk("risk-1", "requestor-1")]), actor: other }), true, "NO_ROUND_IS_NOT_EDITABLE");
});

test("an assessment whose acceptance round fact was not loaded is refused with a plain error by the guard, the round-close variant and isAssessmentEditable (B3)", () => {
  const { openAcceptanceRound: _absent, ...unloaded } = assessment("draft", [risk("risk-1", "requestor-1")]);
  const notLoaded = (error: unknown) => error instanceof Error && !(error instanceof AssessmentWorkflowError)
    && error.message === "CSRM assessment acceptance round state was not loaded.";
  assert.throws(() => assertAssessmentEditable({ assessment: unloaded, actor: other }), notLoaded, "GUARD_READ_A_MISSING_ACCEPTANCE_FACT");
  assert.throws(() => assertAssessmentEditableForRoundClose({ assessment: unloaded, actor: other }), notLoaded, "ROUND_CLOSE_READ_A_MISSING_ACCEPTANCE_FACT");
  assert.throws(() => isAssessmentEditable({ assessment: unloaded, actor: other }), notLoaded, "IS_EDITABLE_READ_A_MISSING_ACCEPTANCE_FACT");
});

/*
 * Phase 17.1 (D-25; 17.1-07): the guard's recall variant, in the form of the round-close variant: every step but the
 * acceptance round check, so a recall passes while the round is open and still refuses a released assessment, an open
 * response round and the G-11 actor rules. A record loaded without the acceptance fact still fails closed.
 */
type RecallModule = { assertAssessmentEditableForAcceptanceRecall: (input: GuardInput) => void };
const { assertAssessmentEditableForAcceptanceRecall } = assessmentWorkflowModule as unknown as RecallModule;

test("the recall variant passes with an acceptance round open and still refuses ASSESSMENT_NOT_MUTABLE, an open response round and the G-11 rules (D-25)", () => {
  assert.doesNotThrow(() => assertAssessmentEditableForAcceptanceRecall({ assessment: acceptanceOpen(assessment("in-review", [risk("risk-1", "requestor-1")])), actor: other }), "RECALL_REFUSED_DURING_ITS_ROUND");
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ["NOT_MUTABLE", acceptanceOpen(assessment("approved", [risk("risk-1", "requestor-1")])), "ASSESSMENT_NOT_MUTABLE"],
    ["RESPONSE_ROUND", roundOpen(acceptanceOpen(assessment("in-review", [risk("risk-1", "requestor-1")]))), "RESPONSE_ROUND_OPEN"],
    ["OWNER", acceptanceOpen(assessment("in-review", [risk("risk-1", approver.documentId)])), "ACTOR_IS_RISK_OWNER"],
    ["APPROVER", acceptanceOpen(assessment("in-review", [risk("risk-1", "requestor-1", null, approver.documentId)])), "ACTOR_IS_EXECUTIVE_APPROVER"],
  ];
  for (const [label, value, reason] of cases) {
    assert.throws(() => assertAssessmentEditableForAcceptanceRecall({ assessment: value, actor: approver }), refusedWith(409, reason), label);
  }
  const { openAcceptanceRound: _absent, ...unloaded } = assessment("draft", [risk("risk-1", "requestor-1")]);
  assert.throws(() => assertAssessmentEditableForAcceptanceRecall({ assessment: unloaded, actor: other }),
    (error: unknown) => error instanceof Error && !(error instanceof AssessmentWorkflowError) && error.message === "CSRM assessment acceptance round state was not loaded.", "RECALL_READ_A_MISSING_ACCEPTANCE_FACT");
});
