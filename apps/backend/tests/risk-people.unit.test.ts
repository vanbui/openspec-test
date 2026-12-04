import assert from "node:assert/strict";
import test from "node:test";

import {
  ANALYST_ACTS,
  RISK_PARTS,
  TREATMENT_ACTS,
  allowedRiskActs,
  analystActWithholding,
  decideRiskAct,
  riskPartsOf,
  type RiskAct,
  type RiskActInput,
  type RiskActState,
  type RiskPart,
  type RiskPeopleFacts,
} from "../src/csrm/treatment/risk-people";

/*
 * 20-02 Task 1 (D-13, D-21; research Pitfall 7): who holds which part on a released risk, what D-13's act table lets
 * each part and a Security Analyst do, the analyst acts withheld for G-1 and G-11, and the first refusal of any act
 * in the fixed order 404, 403, 400, 409.
 */

const ALICE = "user-alice";
const BOB = "user-bob";
const CARLA = "user-carla";
const DEV = "user-dev";

const PEOPLE: RiskPeopleFacts = { riskOwner: ALICE, executiveApprover: BOB, treatmentOwner: CARLA, controlOwners: [DEV, "user-erin"] };

const CHANGE_ACTS: readonly RiskAct[] = ["change-resolve-date", "change-plan", "change-treatment-owner"];
const WORK_ACTS: readonly RiskAct[] = ["set-progress", "add-note", "complete", "undo-completion", "reopen-treatment", "add-evidence"];

function state(overrides: Partial<RiskActState> = {}): RiskActState {
  return {
    released: true,
    withdrawn: false,
    applicable: true,
    tracked: true,
    closed: false,
    complete: false,
    completedByViewerWithinUndo: false,
    reviewable: false,
    viewerIsReviewer: false,
    reviewApplicable: false,
    reviewerMissing: false,
    ...overrides,
  };
}

function input(overrides: Partial<RiskActInput> = {}): RiskActInput {
  return {
    act: "set-progress",
    canRead: true,
    isServiceIdentity: false,
    isHumanAnalyst: false,
    raisedRequest: false,
    parts: [],
    bodyRefusal: null,
    factsMatch: true,
    state: state(),
    ...overrides,
  };
}

test("the part and act vocabularies are the ones record 1 names", () => {
  assert.deepEqual([...RISK_PARTS], ["risk-owner", "executive-approver", "treatment-owner", "control-owner"]);
  assert.deepEqual([...TREATMENT_ACTS], [
    "set-progress", "add-note", "complete", "undo-completion", "reopen-treatment",
    "change-resolve-date", "change-plan", "change-treatment-owner", "add-evidence", "review-decision",
  ]);
  assert.deepEqual([...ANALYST_ACTS], ["record-residual-review", "close-risk", "reopen-risk", "record-control-delivery"]);
});

test("parts: one viewer who is risk owner and treatment owner holds both, in RISK_PARTS order", () => {
  const people: RiskPeopleFacts = { riskOwner: ALICE, executiveApprover: BOB, treatmentOwner: ALICE, controlOwners: [] };
  assert.deepEqual(riskPartsOf(ALICE, people), ["risk-owner", "treatment-owner"]);
});

test("parts: the control owner of one implementation holds control-owner", () => {
  assert.deepEqual(riskPartsOf(DEV, PEOPLE), ["control-owner"]);
  assert.deepEqual(riskPartsOf(BOB, PEOPLE), ["executive-approver"]);
});

test("parts: nobody else holds a part, and an empty viewer never matches an empty slot", () => {
  assert.deepEqual(riskPartsOf("user-zed", PEOPLE), []);
  const empty: RiskPeopleFacts = { riskOwner: null, executiveApprover: null, treatmentOwner: null, controlOwners: [] };
  assert.deepEqual(riskPartsOf("", empty), []);
  assert.deepEqual(riskPartsOf(null, PEOPLE), []);
});

test("acts: a treatment owner works the treatment but never gets a change act", () => {
  const parts: RiskPart[] = ["treatment-owner"];
  const open = allowedRiskActs({ parts, isHumanAnalyst: false, raisedRequest: false, state: state() });
  assert.deepEqual(open, ["set-progress", "add-note", "complete", "add-evidence"]);
  for (const act of CHANGE_ACTS) assert.ok(!open.includes(act), act);
  const done = allowedRiskActs({ parts, isHumanAnalyst: false, raisedRequest: false, state: state({ complete: true, completedByViewerWithinUndo: true }) });
  assert.deepEqual(done, ["add-note", "undo-completion", "reopen-treatment", "add-evidence"]);
});

test("acts: the risk owner adds the three change acts", () => {
  const acts = allowedRiskActs({ parts: ["risk-owner"], isHumanAnalyst: false, raisedRequest: false, state: state() });
  assert.deepEqual(acts, ["set-progress", "add-note", "complete", "change-resolve-date", "change-plan", "change-treatment-owner", "add-evidence"]);
});

test("acts: a control owner and an executive approver get no treatment act", () => {
  for (const part of ["control-owner", "executive-approver"] as const) {
    assert.deepEqual(allowedRiskActs({ parts: [part], isHumanAnalyst: false, raisedRequest: false, state: state() }), [], part);
  }
});

test("acts: a human analyst gets every treatment act but the decision review (G-14), and the analyst acts", () => {
  const open = allowedRiskActs({ parts: [], isHumanAnalyst: true, raisedRequest: false, state: state() });
  const done = allowedRiskActs({ parts: [], isHumanAnalyst: true, raisedRequest: false, state: state({ complete: true, completedByViewerWithinUndo: true }) });
  const union = new Set([...open, ...done]);
  for (const act of TREATMENT_ACTS) {
    if (act === "review-decision") assert.ok(!union.has(act));
    else assert.ok(union.has(act), act);
  }
  for (const act of ["record-residual-review", "close-risk", "record-control-delivery"] as const) assert.ok(open.includes(act), act);
  assert.ok(!open.includes("reopen-risk"));
});

test("acts: no treatment act once the risk is closed or the treatment is not tracked", () => {
  const closed = allowedRiskActs({ parts: ["risk-owner", "treatment-owner"], isHumanAnalyst: false, raisedRequest: false, state: state({ tracked: false, closed: true }) });
  assert.deepEqual(closed, []);
  const accepted = allowedRiskActs({ parts: ["risk-owner"], isHumanAnalyst: false, raisedRequest: false, state: state({ applicable: false, tracked: false }) });
  assert.deepEqual(accepted, []);
  const analystClosed = allowedRiskActs({ parts: [], isHumanAnalyst: true, raisedRequest: false, state: state({ tracked: false, closed: true }) });
  assert.deepEqual(analystClosed, ["reopen-risk"]);
});

test("acts: the reviewer gets review-decision only while the review is open to them", () => {
  const due = state({ applicable: false, tracked: false, reviewApplicable: true, reviewable: true, viewerIsReviewer: true });
  assert.deepEqual(allowedRiskActs({ parts: ["risk-owner"], isHumanAnalyst: false, raisedRequest: false, state: due }), ["review-decision"]);
  assert.deepEqual(allowedRiskActs({ parts: ["risk-owner"], isHumanAnalyst: false, raisedRequest: false, state: { ...due, reviewable: false } }), []);
  assert.deepEqual(allowedRiskActs({ parts: ["treatment-owner"], isHumanAnalyst: false, raisedRequest: false, state: { ...due, viewerIsReviewer: false } }), []);
});

test("acts: undo-completion only for the completer within the window", () => {
  const acts = allowedRiskActs({ parts: ["treatment-owner"], isHumanAnalyst: false, raisedRequest: false, state: state({ complete: true }) });
  assert.ok(!acts.includes("undo-completion"));
  assert.ok(acts.includes("reopen-treatment"));
});

test("acts: a withheld analyst gets no analyst act, but keeps the acts of the part they hold", () => {
  const own = allowedRiskActs({ parts: [], isHumanAnalyst: true, raisedRequest: true, state: state() });
  for (const act of ANALYST_ACTS) assert.ok(!own.includes(act), act);
  assert.ok(own.includes("set-progress"));
  const owner = allowedRiskActs({ parts: ["risk-owner"], isHumanAnalyst: true, raisedRequest: false, state: state() });
  for (const act of ANALYST_ACTS) assert.ok(!owner.includes(act), act);
  assert.ok(owner.includes("change-plan"));
  const controlOwner = allowedRiskActs({ parts: ["control-owner"], isHumanAnalyst: true, raisedRequest: false, state: state() });
  assert.ok(controlOwner.includes("close-risk"));
});

test("withholding: own-request before holds-part, and a control owner is not withheld (G-1, G-11)", () => {
  assert.equal(analystActWithholding({ raisedRequest: true, parts: ["risk-owner"] }), "own-request");
  assert.equal(analystActWithholding({ raisedRequest: false, parts: ["risk-owner"] }), "holds-part");
  assert.equal(analystActWithholding({ raisedRequest: false, parts: ["executive-approver"] }), "holds-part");
  assert.equal(analystActWithholding({ raisedRequest: false, parts: ["treatment-owner"] }), "holds-part");
  assert.equal(analystActWithholding({ raisedRequest: false, parts: ["control-owner"] }), null);
  assert.equal(analystActWithholding({ raisedRequest: false, parts: [] }), null);
});

test("allowedRiskActs answers exactly the acts decideRiskAct permits", () => {
  const partSets: RiskPart[][] = [[], ["risk-owner"], ["treatment-owner"], ["executive-approver"], ["control-owner"], ["risk-owner", "treatment-owner"]];
  const states: RiskActState[] = [
    state(), state({ complete: true }), state({ complete: true, completedByViewerWithinUndo: true }),
    state({ tracked: false, closed: true }), state({ applicable: false, tracked: false }),
    state({ released: false, applicable: false, tracked: false }),
    state({ applicable: false, tracked: false, reviewApplicable: true, reviewable: true, viewerIsReviewer: true }),
  ];
  for (const parts of partSets) for (const isHumanAnalyst of [false, true]) for (const raisedRequest of [false, true]) for (const s of states) {
    const allowed = allowedRiskActs({ parts, isHumanAnalyst, raisedRequest, state: s });
    const expected = [...TREATMENT_ACTS, ...ANALYST_ACTS].filter((act) =>
      decideRiskAct(input({ act, parts, isHumanAnalyst, raisedRequest, state: s })).ok);
    assert.deepEqual(allowed, expected, JSON.stringify({ parts, isHumanAnalyst, raisedRequest, s }));
  }
});

test("refusal: anyone who cannot read the risk gets 404 on every act", () => {
  for (const act of [...TREATMENT_ACTS, ...ANALYST_ACTS]) {
    assert.deepEqual(decideRiskAct(input({ act, canRead: false, isHumanAnalyst: true, parts: ["risk-owner"] })), { ok: false, status: 404 }, act);
  }
});

test("refusal: the service identity is refused every act with 403, whatever it holds", () => {
  for (const act of [...TREATMENT_ACTS, ...ANALYST_ACTS]) {
    assert.deepEqual(decideRiskAct(input({ act, isServiceIdentity: true, isHumanAnalyst: true, parts: ["risk-owner"] })), { ok: false, status: 403 }, act);
  }
});

test("refusal: a participant without a part gets 403 NOT_RISK_PERSON, even on an unreleased risk", () => {
  assert.deepEqual(decideRiskAct(input()), { ok: false, status: 403, reason: "NOT_RISK_PERSON" });
  const unreleased = state({ released: false, applicable: false, tracked: false });
  assert.deepEqual(decideRiskAct(input({ state: unreleased })), { ok: false, status: 403, reason: "NOT_RISK_PERSON" });
  assert.deepEqual(decideRiskAct(input({ act: "close-risk", state: unreleased })), { ok: false, status: 403, reason: "NOT_RISK_PERSON" });
});

test("refusal: a treatment owner at a change act gets 403 TREATMENT_FIELD_NOT_PERMITTED even with an invalid body", () => {
  for (const act of CHANGE_ACTS) {
    assert.deepEqual(
      decideRiskAct(input({ act, parts: ["treatment-owner"], bodyRefusal: "REASON_REQUIRED", factsMatch: false })),
      { ok: false, status: 403, reason: "TREATMENT_FIELD_NOT_PERMITTED" },
      act,
    );
  }
});

test("refusal: a control owner or an executive approver at a treatment act gets 403 TREATMENT_ACT_NOT_PERMITTED", () => {
  for (const part of ["control-owner", "executive-approver"] as const) {
    for (const act of [...WORK_ACTS, ...CHANGE_ACTS]) {
      assert.deepEqual(decideRiskAct(input({ act, parts: [part] })), { ok: false, status: 403, reason: "TREATMENT_ACT_NOT_PERMITTED" }, `${part} ${act}`);
    }
  }
});

test("refusal: a body refusal is the caller's 400 once authority holds", () => {
  assert.deepEqual(
    decideRiskAct(input({ act: "complete", parts: ["treatment-owner"], bodyRefusal: "TREATMENT_EVIDENCE_REQUIRED", state: state({ complete: true }) })),
    { ok: false, status: 400, reason: "TREATMENT_EVIDENCE_REQUIRED" },
  );
});

test("refusal: a risk owner on an accepted risk gets 409 TREATMENT_NOT_TRACKED", () => {
  assert.deepEqual(
    decideRiskAct(input({ parts: ["risk-owner"], state: state({ applicable: false, tracked: false }) })),
    { ok: false, status: 409, reason: "TREATMENT_NOT_TRACKED" },
  );
});

test("refusal: on an unreleased risk a risk owner gets 409 RISK_NOT_RELEASED", () => {
  const unreleased = state({ released: false, applicable: false, tracked: false });
  assert.deepEqual(decideRiskAct(input({ parts: ["risk-owner"], state: unreleased })), { ok: false, status: 409, reason: "RISK_NOT_RELEASED" });
  assert.deepEqual(decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, state: unreleased })), { ok: false, status: 409, reason: "RISK_NOT_RELEASED" });
});

test("refusal: treatment acts on a closed risk read RISK_CLOSED, and evidence reads ATTACHMENTS_CLOSED", () => {
  const closed = state({ tracked: false, closed: true });
  assert.deepEqual(decideRiskAct(input({ parts: ["treatment-owner"], state: closed })), { ok: false, status: 409, reason: "RISK_CLOSED" });
  assert.deepEqual(decideRiskAct(input({ act: "add-evidence", parts: ["treatment-owner"], state: closed })), { ok: false, status: 409, reason: "ATTACHMENTS_CLOSED" });
  assert.deepEqual(decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, state: closed })), { ok: false, status: 409, reason: "RISK_CLOSED" });
});

test("refusal: reopen-risk on an open risk reads RISK_NOT_CLOSED, and is open on a closed one", () => {
  assert.deepEqual(decideRiskAct(input({ act: "reopen-risk", isHumanAnalyst: true })), { ok: false, status: 409, reason: "RISK_NOT_CLOSED" });
  assert.deepEqual(decideRiskAct(input({ act: "reopen-risk", isHumanAnalyst: true, state: state({ tracked: false, closed: true }) })), { ok: true });
});

test("refusal: completion and reopening follow the treatment's completeness", () => {
  const owner = { parts: ["treatment-owner"] as RiskPart[] };
  assert.deepEqual(decideRiskAct(input({ ...owner, act: "complete", state: state({ complete: true }) })), { ok: false, status: 409, reason: "TREATMENT_COMPLETE" });
  assert.deepEqual(decideRiskAct(input({ ...owner, act: "set-progress", state: state({ complete: true }) })), { ok: false, status: 409, reason: "TREATMENT_COMPLETE" });
  assert.deepEqual(decideRiskAct(input({ ...owner, act: "reopen-treatment" })), { ok: false, status: 409, reason: "TREATMENT_NOT_COMPLETE" });
  assert.deepEqual(decideRiskAct(input({ ...owner, act: "undo-completion" })), { ok: false, status: 409, reason: "TREATMENT_NOT_COMPLETE" });
  assert.deepEqual(decideRiskAct(input({ ...owner, act: "undo-completion", state: state({ complete: true }) })), { ok: false, status: 409, reason: "COMPLETION_UNDO_UNAVAILABLE" });
  assert.deepEqual(decideRiskAct(input({ ...owner, act: "undo-completion", state: state({ complete: true, completedByViewerWithinUndo: true }) })), { ok: true });
});

test("refusal: a stale base is the last refusal, 409 TREATMENT_CHANGED", () => {
  assert.deepEqual(decideRiskAct(input({ parts: ["treatment-owner"], factsMatch: false })), { ok: false, status: 409, reason: "TREATMENT_CHANGED" });
  assert.deepEqual(
    decideRiskAct(input({ parts: ["treatment-owner"], factsMatch: false, state: state({ complete: true }) })),
    { ok: false, status: 409, reason: "TREATMENT_COMPLETE" },
  );
  assert.deepEqual(decideRiskAct(input({ parts: ["treatment-owner"] })), { ok: true });
});

test("refusal: an analyst who raised the request gets 403 OWN_REQUEST before any part conflict", () => {
  assert.deepEqual(
    decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, raisedRequest: true, parts: ["risk-owner"] })),
    { ok: false, status: 403, reason: "OWN_REQUEST" },
  );
});

test("refusal: an analyst who holds a part gets 409 in the order risk owner, approver, treatment owner", () => {
  assert.deepEqual(
    decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, parts: ["risk-owner", "treatment-owner"] })),
    { ok: false, status: 409, reason: "ACTOR_IS_RISK_OWNER" },
  );
  assert.deepEqual(
    decideRiskAct(input({ act: "record-residual-review", isHumanAnalyst: true, parts: ["executive-approver", "treatment-owner"] })),
    { ok: false, status: 409, reason: "ACTOR_IS_EXECUTIVE_APPROVER" },
  );
  assert.deepEqual(
    decideRiskAct(input({ act: "record-control-delivery", isHumanAnalyst: true, parts: ["treatment-owner"] })),
    { ok: false, status: 409, reason: "ACTOR_IS_TREATMENT_OWNER" },
  );
  assert.deepEqual(decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, parts: ["control-owner"] })), { ok: true });
});

test("refusal: an analyst act by a part holder who is not an analyst is refused 403 without a treatment reason", () => {
  assert.deepEqual(decideRiskAct(input({ act: "close-risk", parts: ["risk-owner"] })), { ok: false, status: 403 });
});

test("refusal: Bob, who is not the reviewer, gets 403 DECISION_NOT_PERMITTED whether or not the review is due", () => {
  const due = state({ applicable: false, tracked: false, reviewApplicable: true, reviewable: true });
  for (const s of [due, { ...due, reviewable: false }]) {
    assert.deepEqual(decideRiskAct(input({ act: "review-decision", parts: ["executive-approver"], state: s })), { ok: false, status: 403, reason: "DECISION_NOT_PERMITTED" });
    assert.deepEqual(decideRiskAct(input({ act: "review-decision", parts: [], isHumanAnalyst: true, state: s })), { ok: false, status: 403, reason: "DECISION_NOT_PERMITTED" });
  }
  assert.deepEqual(decideRiskAct(input({ act: "review-decision", state: due })), { ok: false, status: 403, reason: "DECISION_NOT_PERMITTED" });
});

test("refusal: the decision review's own order for its reviewer", () => {
  const base = state({ applicable: false, tracked: false, reviewApplicable: true, reviewable: true, viewerIsReviewer: true });
  const review = (s: RiskActState, extra: Partial<RiskActInput> = {}) => decideRiskAct(input({ act: "review-decision", parts: ["risk-owner"], state: s, ...extra }));
  assert.deepEqual(review(base), { ok: true });
  assert.deepEqual(review(base, { bodyRefusal: "REVIEW_RATIONALE_REQUIRED" }), { ok: false, status: 400, reason: "REVIEW_RATIONALE_REQUIRED" });
  assert.deepEqual(review({ ...base, closed: true }), { ok: false, status: 409, reason: "RISK_CLOSED" });
  assert.deepEqual(review({ ...base, reviewApplicable: false, reviewable: false }), { ok: false, status: 409, reason: "REVIEW_NOT_APPLICABLE" });
  assert.deepEqual(review({ ...base, reviewable: false }), { ok: false, status: 409, reason: "REVIEW_NOT_DUE" });
  assert.deepEqual(review(base, { factsMatch: false }), { ok: false, status: 409, reason: "TREATMENT_CHANGED" });
});

test("refusal: with the required reviewer missing, the risk owner or approver gets 409 REVIEW_AUTHORITY_MISSING, after the body's 400 (record 1: 404, 403, 400, 409)", () => {
  const missing = state({ applicable: false, tracked: false, reviewApplicable: true, reviewable: true, reviewerMissing: true });
  for (const part of ["risk-owner", "executive-approver"] as const) {
    assert.deepEqual(decideRiskAct(input({ act: "review-decision", parts: [part], state: missing })), { ok: false, status: 409, reason: "REVIEW_AUTHORITY_MISSING" }, part);
    assert.deepEqual(
      decideRiskAct(input({ act: "review-decision", parts: [part], state: missing, bodyRefusal: "REVIEW_RATIONALE_REQUIRED" })),
      { ok: false, status: 400, reason: "REVIEW_RATIONALE_REQUIRED" },
      `${part} with an invalid body`,
    );
    assert.deepEqual(decideRiskAct(input({ act: "review-decision", parts: [part], state: { ...missing, closed: true } })), { ok: false, status: 409, reason: "RISK_CLOSED" }, `${part} on a closed risk`);
  }
  assert.deepEqual(decideRiskAct(input({ act: "review-decision", parts: ["treatment-owner"], state: missing })), { ok: false, status: 403, reason: "DECISION_NOT_PERMITTED" });
  assert.deepEqual(
    decideRiskAct(input({ act: "review-decision", parts: ["treatment-owner"], state: missing, bodyRefusal: "REVIEW_RATIONALE_REQUIRED" })),
    { ok: false, status: 403, reason: "DECISION_NOT_PERMITTED" },
  );
});

test("refusal: an analyst who holds a part gets the body's 400 before G-11's 409 ACTOR_IS_* (record 1: 404, 403, 400, 409)", () => {
  for (const [part, reason] of [["risk-owner", "ACTOR_IS_RISK_OWNER"], ["executive-approver", "ACTOR_IS_EXECUTIVE_APPROVER"], ["treatment-owner", "ACTOR_IS_TREATMENT_OWNER"]] as const) {
    assert.deepEqual(decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, parts: [part], bodyRefusal: "BODY_INVALID" })), { ok: false, status: 400, reason: "BODY_INVALID" }, part);
    assert.deepEqual(decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, parts: [part] })), { ok: false, status: 409, reason }, `${part} with a valid body`);
  }
  assert.deepEqual(
    decideRiskAct(input({ act: "close-risk", isHumanAnalyst: true, raisedRequest: true, parts: ["risk-owner"], bodyRefusal: "BODY_INVALID" })),
    { ok: false, status: 403, reason: "OWN_REQUEST" },
  );
});

test("refusal: a risk withdrawn before release takes no analyst act (409 RISK_WITHDRAWN) and no decision review (409 REVIEW_NOT_APPLICABLE) (BT-05)", () => {
  const withdrawn = state({ withdrawn: true, applicable: false, tracked: false });
  for (const act of ["close-risk", "record-residual-review", "record-control-delivery"] as const) {
    assert.deepEqual(decideRiskAct(input({ act, isHumanAnalyst: true, state: withdrawn })), { ok: false, status: 409, reason: "RISK_WITHDRAWN" }, act);
  }
  assert.deepEqual(decideRiskAct(input({ act: "reopen-risk", isHumanAnalyst: true, state: { ...withdrawn, closed: true } })), { ok: false, status: 409, reason: "RISK_WITHDRAWN" });
  const reviewable = { ...withdrawn, reviewApplicable: true, reviewable: true, viewerIsReviewer: true };
  assert.deepEqual(decideRiskAct(input({ act: "review-decision", parts: ["risk-owner"], isHumanAnalyst: true, state: reviewable })), { ok: false, status: 409, reason: "REVIEW_NOT_APPLICABLE" });
  assert.deepEqual(allowedRiskActs({ parts: [], isHumanAnalyst: true, raisedRequest: false, state: withdrawn }), []);
});
