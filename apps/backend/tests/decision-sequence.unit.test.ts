import assert from "node:assert/strict";
import test from "node:test";

import {
  ACCEPTANCE_STATES,
  DECISION_ACTS,
  DECISION_PARTS,
  DECISION_REVISION_MAX,
  allowedActFor,
  deriveAcceptanceState,
  nextRevisionOf,
  releasedDecisionOf,
  standingActs,
  validDecisionOf,
  type DecisionRowFacts,
} from "../src/csrm/acceptance/decision-sequence";
import { DEFAULT_RISK_APPETITE, type RiskAppetite } from "../src/csrm/risk-scale";

/*
 * Phase 17.1 (D-26, D-29, D-30, D-33, D-35; research "The Risk Decision", Pitfalls 19 and 20): the act sequence and
 * the decision state, one pure definition. Every row, state, review date and refusal below is written out as a
 * literal, never computed the way the module computes it (D-67).
 */

const FP = "sha256:1111111111111111111111111111111111111111111111111111111111111111";
const CHANGED = "sha256:2222222222222222222222222222222222222222222222222222222222222222";
const same = () => FP;
const changed = () => CHANGED;

function row(fields: Partial<DecisionRowFacts> & Pick<DecisionRowFacts, "id" | "act">): DecisionRowFacts {
  return {
    part: fields.act === "void" ? null : "risk-owner",
    actorId: "riley",
    choice: fields.act === "void" || fields.act === "approve" ? null : "Accept",
    revision: 1,
    supersedesId: null,
    approvesId: null,
    voidsIds: null,
    fingerprint: fields.act === "void" ? null : FP,
    fingerprintVersion: fields.act === "void" ? null : 1,
    roundNumber: 1,
    reviewDate: null,
    recordedAt: "2026-11-08T09:00:00.000Z",
    ...fields,
  };
}

const owner = { isOwner: true, isExecutive: false } as const;
const executive = { isOwner: false, isExecutive: true } as const;
const nobody = { isOwner: false, isExecutive: false } as const;

test("the vocabularies are closed and pinned", () => {
  assert.deepEqual(DECISION_ACTS, ["decide", "propose", "approve", "void"]);
  assert.deepEqual(DECISION_PARTS, ["risk-owner", "executive-approver"]);
  assert.deepEqual(ACCEPTANCE_STATES, ["awaiting-owner", "awaiting-executive", "decided"]);
  assert.equal(DECISION_REVISION_MAX, 20);
});

test("Low and Moderate: the owner's decide alone, while its fingerprint matches (D-26)", () => {
  const decide = row({ id: "d1", act: "decide", reviewDate: "2027-11-08" });
  assert.equal(deriveAcceptanceState({ rating: "Low", rows: [], currentFingerprint: same }), "awaiting-owner");
  assert.equal(deriveAcceptanceState({ rating: "Low", rows: [decide], currentFingerprint: same }), "decided");
  assert.equal(deriveAcceptanceState({ rating: "Low", rows: [decide], currentFingerprint: changed }), "awaiting-owner", "a fingerprint-changed act does not count");
  assert.equal(deriveAcceptanceState({ rating: "Moderate", rows: [decide], currentFingerprint: same }), "decided");
  assert.deepEqual(validDecisionOf({ rating: "Low", rows: [decide], currentFingerprint: same }), {
    decision: decide, approval: null, authority: "risk-owner", reviewDate: "2027-11-08",
  });
  assert.equal(validDecisionOf({ rating: "Low", rows: [decide], currentFingerprint: changed }), null);

  assert.deepEqual(allowedActFor({ rating: "Low", standing: [], actor: owner, act: "decide", roundNumber: 1 }), { allowed: true });
  assert.deepEqual(allowedActFor({ rating: "Moderate", standing: [], actor: owner, act: "propose", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" });
  assert.deepEqual(allowedActFor({ rating: "Low", standing: [decide], actor: executive, act: "approve", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" });
  assert.deepEqual(allowedActFor({ rating: "Low", standing: [], actor: nobody, act: "decide", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_PERMITTED", because: null });
});

test("a decision row stored under another fingerprint version is compared under that version", () => {
  const decide = row({ id: "d1", act: "decide", fingerprintVersion: 7, fingerprint: "sha256:v7" });
  const byVersion = (version: number) => (version === 7 ? "sha256:v7" : FP);
  assert.equal(deriveAcceptanceState({ rating: "Low", rows: [decide], currentFingerprint: byVersion }), "decided");
  const unfingerprinted = row({ id: "d2", act: "decide", fingerprint: null, fingerprintVersion: null });
  assert.equal(deriveAcceptanceState({ rating: "Low", rows: [unfingerprinted], currentFingerprint: same }), "awaiting-owner", "an act with no fingerprint never counts");
});

test("High: the owner decides, then the executive approver approves that decide; a revision supersedes the approval (D-29, D-35)", () => {
  const decide = row({ id: "d1", act: "decide", choice: "Treat" });
  const approve = row({ id: "a1", act: "approve", part: "executive-approver", actorId: "morgan", approvesId: "d1", reviewDate: "2027-05-08" });
  const revision = row({ id: "d2", act: "decide", choice: "Accept", revision: 2, supersedesId: "d1" });

  assert.equal(deriveAcceptanceState({ rating: "High", rows: [], currentFingerprint: same }), "awaiting-owner");
  assert.equal(deriveAcceptanceState({ rating: "High", rows: [decide], currentFingerprint: same }), "awaiting-executive");
  assert.equal(deriveAcceptanceState({ rating: "High", rows: [decide, approve], currentFingerprint: same }), "decided");
  assert.equal(deriveAcceptanceState({ rating: "High", rows: [decide, approve, revision], currentFingerprint: same }), "awaiting-executive", "the approval names a superseded row");
  assert.equal(deriveAcceptanceState({ rating: "High", rows: [decide, approve], currentFingerprint: changed }), "awaiting-owner");

  assert.deepEqual(validDecisionOf({ rating: "High", rows: [decide, approve], currentFingerprint: same }), {
    decision: decide, approval: approve, authority: "risk-owner-with-executive-approval", reviewDate: "2027-05-08",
  });
  assert.equal(validDecisionOf({ rating: "High", rows: [decide, approve, revision], currentFingerprint: same }), null);
  assert.deepEqual(standingActs([decide, approve, revision]).map((act) => act.id), ["d2"], "the superseded decide and its approval no longer stand");

  assert.deepEqual(allowedActFor({ rating: "High", standing: [], actor: executive, act: "approve", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "owner-has-not-decided" });
  assert.deepEqual(allowedActFor({ rating: "High", standing: [decide], actor: executive, act: "approve", roundNumber: 1 }), { allowed: true });
  assert.deepEqual(allowedActFor({ rating: "High", standing: [decide, approve], actor: owner, act: "decide", roundNumber: 1 }), { allowed: true }, "the owner may revise until release");
  assert.deepEqual(allowedActFor({ rating: "High", standing: [decide], actor: executive, act: "decide", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" }, "the approver cannot substitute a choice");
  assert.deepEqual(allowedActFor({ rating: "High", standing: [], actor: owner, act: "propose", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" });
  assert.deepEqual(allowedActFor({ rating: "High", standing: [decide], actor: nobody, act: "approve", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_PERMITTED", because: null });
});

test("Critical: the owner proposes, then only the executive approver decides (D-30; Pitfall 19)", () => {
  const propose = row({ id: "p1", act: "propose", choice: "Treat" });
  // Recorded on 30 November 2026: three months on clamps to 28 February 2027 (D-36).
  const decide = row({ id: "e1", act: "decide", part: "executive-approver", actorId: "morgan", choice: "Accept", reviewDate: "2027-02-28", recordedAt: "2026-11-30T15:00:00.000Z" });

  assert.equal(deriveAcceptanceState({ rating: "Critical", rows: [], currentFingerprint: same }), "awaiting-owner");
  assert.equal(deriveAcceptanceState({ rating: "Critical", rows: [propose], currentFingerprint: same }), "awaiting-executive");
  assert.equal(deriveAcceptanceState({ rating: "Critical", rows: [propose, decide], currentFingerprint: same }), "decided");
  assert.deepEqual(validDecisionOf({ rating: "Critical", rows: [propose, decide], currentFingerprint: same }), {
    decision: decide, approval: null, authority: "executive-exception", reviewDate: "2027-02-28",
  });

  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [], actor: executive, act: "decide", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "owner-proposal-missing" });
  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [propose], actor: executive, act: "decide", roundNumber: 1 }), { allowed: true });
  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [propose, decide], actor: owner, act: "propose", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "executive-has-decided" });
  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [propose], actor: owner, act: "propose", roundNumber: 1 }), { allowed: true }, "the owner revises the proposal until the approver decides");
  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [propose, decide], actor: executive, act: "decide", roundNumber: 1 }), { allowed: true }, "the approver may revise until release");
  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [], actor: owner, act: "decide", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" });
  assert.deepEqual(allowedActFor({ rating: "Critical", standing: [propose], actor: executive, act: "approve", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" });
});

test("a void row removes the acts it names from standingActs (D-38, D-39)", () => {
  const decide = row({ id: "d1", act: "decide" });
  const other = row({ id: "d9", act: "decide", actorId: "someone-else", roundNumber: 2 });
  const voided = row({ id: "v1", act: "void", voidsIds: ["d1"], roundNumber: 2 });
  assert.deepEqual(standingActs([decide, voided]), []);
  assert.deepEqual(standingActs([decide, voided, other]).map((act) => act.id), ["d9"]);
  assert.equal(deriveAcceptanceState({ rating: "Low", rows: [decide, voided], currentFingerprint: same }), "awaiting-owner");
  const propose = row({ id: "p1", act: "propose" });
  const executiveDecide = row({ id: "e1", act: "decide", part: "executive-approver", actorId: "morgan" });
  const voidBoth = row({ id: "v2", act: "void", voidsIds: ["p1", "e1"], roundNumber: 2 });
  assert.equal(deriveAcceptanceState({ rating: "Critical", rows: [propose, executiveDecide, voidBoth], currentFingerprint: same }), "awaiting-owner");
});

test("the 21st revision of one actor's act on one risk in one round is refused (revision-limit)", () => {
  const twentieth = row({ id: "d20", act: "decide", revision: 20, roundNumber: 1 });
  const nineteenth = row({ id: "d19", act: "decide", revision: 19, roundNumber: 1 });
  assert.deepEqual(allowedActFor({ rating: "Low", standing: [twentieth], actor: owner, act: "decide", roundNumber: 1 }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "revision-limit" });
  assert.deepEqual(allowedActFor({ rating: "Low", standing: [nineteenth], actor: owner, act: "decide", roundNumber: 1 }), { allowed: true });
  assert.deepEqual(allowedActFor({ rating: "Low", standing: [twentieth], actor: owner, act: "decide", roundNumber: 2 }), { allowed: true }, "a new round counts afresh");
  assert.equal(nextRevisionOf(null, 1), 1);
  assert.equal(nextRevisionOf(nineteenth, 1), 20);
  assert.equal(nextRevisionOf(twentieth, 2), 1);
});

test("the sequence reads authority from the appetite passed last (D-58)", () => {
  const widened: RiskAppetite = {
    ...DEFAULT_RISK_APPETITE,
    High: { authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false },
  };
  const decide = row({ id: "d1", act: "decide", reviewDate: "2027-11-08" });
  assert.equal(deriveAcceptanceState({ rating: "High", rows: [decide], currentFingerprint: same, appetite: widened }), "decided");
  assert.deepEqual(validDecisionOf({ rating: "High", rows: [decide], currentFingerprint: same, appetite: widened }), {
    decision: decide, approval: null, authority: "risk-owner", reviewDate: "2027-11-08",
  });
  assert.deepEqual(allowedActFor({ rating: "High", standing: [decide], actor: executive, act: "approve", roundNumber: 1, appetite: widened }), { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" });
});

/*
 * Phase 17.1 (17.1-12; D-44, D-46, D-51): a released risk's decision is read from its standing acts in the authority they
 * recorded, without the fingerprint (release froze the risk), so a fingerprint the code no longer computes still reads.
 */
test("releasedDecisionOf reads the standing acts in the recorded authority's sequence, without the fingerprint (17.1-12)", () => {
  const unreadable = { fingerprint: "sha256:unreadable", fingerprintVersion: 99 };
  const owner = row({ id: "d1", act: "decide", reviewDate: "2027-11-08", ...unreadable });
  assert.deepEqual(releasedDecisionOf([owner], "risk-owner"), { decision: owner, approval: null, authority: "risk-owner", reviewDate: "2027-11-08" });

  const treat = row({ id: "d2", act: "decide", choice: "Treat", ...unreadable });
  const approve = row({ id: "d3", act: "approve", part: "executive-approver", actorId: "morgan", approvesId: "d2", reviewDate: "2027-05-08", ...unreadable });
  assert.deepEqual(releasedDecisionOf([treat, approve], "risk-owner-with-executive-approval"), {
    decision: treat, approval: approve, authority: "risk-owner-with-executive-approval", reviewDate: "2027-05-08",
  });
  assert.equal(releasedDecisionOf([treat], "risk-owner-with-executive-approval"), null, "AN_UNAPPROVED_HIGH_DECISION");

  const propose = row({ id: "d4", act: "propose", ...unreadable });
  const exception = row({ id: "d5", act: "decide", part: "executive-approver", actorId: "morgan", reviewDate: "2027-02-08", ...unreadable });
  assert.deepEqual(releasedDecisionOf([propose, exception], "executive-exception"), { decision: exception, approval: null, authority: "executive-exception", reviewDate: "2027-02-08" });

  // A superseded or voided act never stands; no rows is a release before this flow.
  const revised = row({ id: "d6", act: "decide", revision: 2, supersedesId: "d1", reviewDate: "2027-11-09", ...unreadable });
  assert.equal(releasedDecisionOf([owner, revised], "risk-owner")?.decision, revised, "THE_REVISION_STANDS");
  assert.equal(releasedDecisionOf([owner, row({ id: "v1", act: "void", voidsIds: ["d1"] })], "risk-owner"), null, "A_VOIDED_ACT_STANDS");
  assert.equal(releasedDecisionOf([], "risk-owner"), null, "NO_ROWS");
});
