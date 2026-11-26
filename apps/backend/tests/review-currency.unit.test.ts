import assert from "node:assert/strict";
import test from "node:test";

import { riskEditDescriptor } from "../src/api/csrm-assessment/services/assessment-workflow";

import {
  PEER_APPROVAL_STATES,
  REVIEW_EDIT_RISK_KINDS,
  REVIEW_LOG_MAX_ENTRIES,
  REVIEW_STATES,
  changedSections,
  latestReviewedEntry,
  parseReviewLog,
  peerApprovalState,
  reviewCurrency,
} from "../src/csrm/acceptance/review-currency";

/*
 * Phase 17.1 (D-08 to D-10, D-14; research "Explicit Review", "Peer Approval", Code Example 4): when a review counts,
 * what changed since it, and when a peer approval stands. Every expected state is a literal.
 */

const FP_A = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const FP_B = "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const FP_C = "sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
const FP_D = "sha256:dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd";

const REVIEWED_AT = "2026-11-02T10:00:00.000Z";
const reviewed = { reviewedAt: REVIEWED_AT, reviewedById: "ana", reviewWithdrawnAt: null, assigneeId: "ana", latestAcceptanceRoundClosedAt: null };

test("the state vocabularies are pinned", () => {
  assert.deepEqual(REVIEW_STATES, ["not-reviewed", "current", "withdrawn", "reviewed-before-reassignment", "reviewed-before-recall"]);
  assert.deepEqual(PEER_APPROVAL_STATES, ["not-required", "not-asked", "asked", "approved"]);
  assert.equal(REVIEW_LOG_MAX_ENTRIES, 1000);
});

test("D-10 legacy: reviewedBy without reviewedAt is v1's save stamp, read as not-reviewed", () => {
  assert.deepEqual(reviewCurrency({ ...reviewed, reviewedAt: null }), { state: "not-reviewed" });
  assert.deepEqual(reviewCurrency({ ...reviewed, reviewedAt: null, reviewedById: null }), { state: "not-reviewed" });
  assert.deepEqual(reviewCurrency({ ...reviewed, reviewedAt: "not a time" }), { state: "not-reviewed" }, "an unreadable stamp fails closed");
});

test("reviewCurrency: current only when recorded by the current assignee after the latest round closed (D-09)", () => {
  assert.deepEqual(reviewCurrency(reviewed), { state: "current" });
  assert.deepEqual(reviewCurrency({ ...reviewed, reviewWithdrawnAt: "2026-11-03T08:00:00.000Z" }), { state: "withdrawn" });
  assert.deepEqual(reviewCurrency({ ...reviewed, assigneeId: "bob" }), { state: "reviewed-before-reassignment" });
  assert.deepEqual(reviewCurrency({ ...reviewed, assigneeId: null }), { state: "reviewed-before-reassignment" });
  assert.deepEqual(reviewCurrency({ ...reviewed, latestAcceptanceRoundClosedAt: "2026-11-04T09:00:00.000Z" }), { state: "reviewed-before-recall" });
  assert.deepEqual(reviewCurrency({ ...reviewed, latestAcceptanceRoundClosedAt: REVIEWED_AT }), { state: "reviewed-before-recall" }, "a review at the close does not follow it");
  assert.deepEqual(reviewCurrency({ ...reviewed, latestAcceptanceRoundClosedAt: "2026-11-01T09:00:00.000Z" }), { state: "current" }, "reviewed after that close");
  assert.deepEqual(reviewCurrency({ ...reviewed, reviewedAt: new Date(REVIEWED_AT), latestAcceptanceRoundClosedAt: Date.parse("2026-11-01T09:00:00.000Z") }), { state: "current" }, "driver forms of a datetime");
});

const v1Log = {
  schemaVersion: 1,
  entries: [
    { action: "reviewed", by: "ana", at: "2026-11-02T10:00:00.000Z", sections: { assessment: FP_A, risks: [{ riskId: "risk-1", riskNumber: "RSK-0001", fingerprint: FP_B }, { riskId: "risk-2", riskNumber: "RSK-0002", fingerprint: FP_C }] } },
    { action: "peer-approval-requested", by: "ana", at: "2026-11-02T10:05:00.000Z", approverId: "carla" },
    { action: "peer-approval-given", by: "carla", at: "2026-11-02T11:00:00.000Z" },
    { action: "withdrawn", by: "ana", at: "2026-11-03T08:00:00.000Z", edit: { target: "risk", riskId: "risk-2", riskNumber: "RSK-0002", kind: "fields" } },
    { action: "withdrawn", by: "ana", at: "2026-11-03T09:00:00.000Z", edit: { target: "assessment", kind: "fields" } },
    { action: "reviewed", by: "ana", at: "2026-11-03T10:00:00.000Z", sections: { assessment: FP_D, risks: [] } },
    { action: "undone", by: "ana", at: "2026-11-03T10:01:00.000Z" },
  ],
};

test("parseReviewLog returns a v1 log's entries and fails safe on anything else, never throwing", () => {
  assert.deepEqual(parseReviewLog(v1Log), { readable: true, entries: v1Log.entries });
  assert.deepEqual(parseReviewLog(null), { readable: true, entries: [] }, "never reviewed");
  assert.deepEqual(parseReviewLog(undefined), { readable: true, entries: [] });
  const unreadable = { readable: false, entries: [] };
  assert.deepEqual(parseReviewLog({ ...v1Log, schemaVersion: 2 }), unreadable, "an unknown version");
  assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [{ action: "rejected", by: "ana", at: REVIEWED_AT }] }), unreadable, "an unknown action");
  assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [{ action: "undone", by: "ana", at: REVIEWED_AT, note: "x" }] }), unreadable, "an unknown key");
  assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [{ action: "undone", by: "ana", at: "yesterday" }] }), unreadable, "an unreadable time");
  assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [{ action: "reviewed", by: "ana", at: REVIEWED_AT, sections: { assessment: "md5:x", risks: [] } }] }), unreadable, "a malformed fingerprint");
  assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [{ action: "withdrawn", by: "ana", at: REVIEWED_AT, edit: { target: "risk", riskId: "r", riskNumber: "R", kind: "shuffled" } }] }), unreadable, "an unknown edit kind");
  assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [], extra: true }), unreadable);
  for (const value of ["log", 42, [], true]) assert.deepEqual(parseReviewLog(value), unreadable, `non-object ${JSON.stringify(value)}`);
  const tooMany = { schemaVersion: 1, entries: Array.from({ length: 1001 }, () => ({ action: "undone", by: "ana", at: REVIEWED_AT })) };
  assert.deepEqual(parseReviewLog(tooMany), unreadable, "beyond the 1,000-entry bound");
});

/*
 * Phase 18 (18-PLAN-CHECK ruling 11; the Phase 18 amendment to docs/contract-gaps/phase-17.1-review-and-peer-approval.md):
 * a risk table save and an import commit name themselves in the review log, so the log says truthfully what withdrew
 * the review. Only the kind list grows: the envelope's shape is unchanged and every stored entry parses as before.
 */
test("the review log's risk edit kinds end with the table save and the import commit, and a withdrawn entry with either parses", () => {
  assert.deepEqual([...REVIEW_EDIT_RISK_KINDS], [
    "fields", "created", "withdrawn", "reinstated", "owner", "executive-approver", "control-added", "control-updated", "control-removed",
    "ai-accepted", "response-accepted", "table-saved", "import-committed",
  ]);
  assert.ok(Object.isFrozen(REVIEW_EDIT_RISK_KINDS));
  for (const kind of ["table-saved", "import-committed"]) {
    const entry = { action: "withdrawn", by: "ana", at: REVIEWED_AT, edit: { target: "risk", riskId: "risk-1", riskNumber: "RSK-0001", kind } };
    assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [entry] }), { readable: true, entries: [entry] }, kind);
    // The assessment target keeps its one kind: a bulk act always names its first changed risk.
    assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [{ ...entry, edit: { target: "assessment", kind } }] }), { readable: false, entries: [] }, `assessment ${kind}`);
  }
});

/*
 * 18-REVIEW WD-15: a table save's or an import commit's withdrawal always names its first changed risk by number, so the
 * history never reads it as a change to the assessment details: the descriptor refuses a risk without a number, and a
 * logged withdrawal of either kind without one is not read.
 */
test("18-REVIEW WD-15: a table save or an import commit always serves its first changed risk's number", () => {
  for (const kind of ["table-saved", "import-committed"] as const) {
    assert.deepEqual(riskEditDescriptor({ documentId: "risk-1", riskNumber: "RSK-0001" }, kind), { target: "risk", riskId: "risk-1", riskNumber: "RSK-0001", kind }, `${kind}: DESCRIPTOR`);
    for (const riskNumber of [null, "", undefined]) {
      assert.throws(() => riskEditDescriptor({ documentId: "risk-1", riskNumber }, kind), /CSRM Risk persistence is invalid\./, `${kind} ${String(riskNumber)}: A_DESCRIPTOR_WITHOUT_A_NUMBER`);
      const edit = riskNumber === undefined ? { target: "risk", riskId: "risk-1", kind } : { target: "risk", riskId: "risk-1", riskNumber, kind };
      const entry = { action: "withdrawn", by: "ana", at: REVIEWED_AT, edit };
      assert.deepEqual(parseReviewLog({ schemaVersion: 1, entries: [entry] }), { readable: false, entries: [] }, `${kind} ${String(riskNumber)}: A_LOGGED_WITHDRAWAL_WITHOUT_A_NUMBER`);
    }
  }
});

test("latestReviewedEntry is the last reviewed entry, or null", () => {
  const log = parseReviewLog(v1Log);
  assert.deepEqual(latestReviewedEntry(log), v1Log.entries[5]);
  assert.equal(latestReviewedEntry(parseReviewLog(null)), null);
  assert.equal(latestReviewedEntry(parseReviewLog({ schemaVersion: 1, entries: [{ action: "undone", by: "ana", at: REVIEWED_AT }] })), null);
});

test("changedSections marks each section that differs from the latest review, and nothing for a reverted edit (D-08)", () => {
  const latestReviewed = { assessment: FP_A, risks: [{ riskId: "risk-1", riskNumber: "RSK-0001", fingerprint: FP_B }, { riskId: "risk-2", riskNumber: "RSK-0002", fingerprint: FP_C }] };
  const nothing = { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] };
  assert.deepEqual(changedSections({ latestReviewed, current: latestReviewed }), nothing, "an edit reverted to the reviewed values marks nothing");
  assert.deepEqual(changedSections({ latestReviewed, current: { ...latestReviewed, assessment: FP_D } }), { ...nothing, assessmentChanged: true });
  assert.deepEqual(changedSections({ latestReviewed, current: { assessment: FP_A, risks: [{ riskId: "risk-1", riskNumber: "RSK-0001", fingerprint: FP_D }, latestReviewed.risks[1]] } }), { ...nothing, changedRiskNumbers: ["RSK-0001"] });
  assert.deepEqual(changedSections({ latestReviewed, current: { assessment: FP_A, risks: [...latestReviewed.risks, { riskId: "risk-3", riskNumber: "RSK-0003", fingerprint: FP_A }] } }), { ...nothing, addedRiskNumbers: ["RSK-0003"] });
  assert.deepEqual(changedSections({ latestReviewed, current: { assessment: FP_A, risks: [latestReviewed.risks[0]] } }), { ...nothing, withdrawnRiskNumbers: ["RSK-0002"] });
  assert.deepEqual(changedSections({ latestReviewed: null, current: latestReviewed }), nothing, "no review to compare with");
});

const asked = {
  required: true,
  peerApproverId: "carla",
  peerApprovalRequestedAt: "2026-11-02T10:05:00.000Z",
  peerApprovedById: null,
  peerApprovedAt: null,
  reviewedAt: REVIEWED_AT,
  reviewIsCurrent: true,
  approverEligible: true,
};
const approved = { ...asked, peerApprovedById: "carla", peerApprovedAt: "2026-11-02T11:00:00.000Z" };

test("peerApprovalState: an approval counts only for the review it approved, by the still-named, still-eligible colleague (D-14)", () => {
  assert.equal(peerApprovalState({ ...approved, required: false }), "not-required");
  assert.equal(peerApprovalState({ ...asked, peerApproverId: null, peerApprovalRequestedAt: null }), "not-asked");
  assert.equal(peerApprovalState(asked), "asked");
  assert.equal(peerApprovalState({ ...asked, peerApprovalRequestedAt: REVIEWED_AT }), "asked", "asked at the review's own instant");
  assert.equal(peerApprovalState({ ...asked, peerApprovalRequestedAt: "2026-11-01T09:00:00.000Z" }), "not-asked", "asked before the latest review");
  assert.equal(peerApprovalState(approved), "approved");
  assert.equal(peerApprovalState({ ...approved, peerApprovedById: "dev" }), "asked", "approved by someone else");
  assert.equal(peerApprovalState({ ...approved, peerApprovedAt: "2026-11-02T09:00:00.000Z", peerApprovalRequestedAt: "2026-11-02T10:05:00.000Z" }), "asked", "approved before the review");
  assert.notEqual(peerApprovalState({ ...approved, reviewIsCurrent: false }), "approved", "the review withdrawn");
  assert.notEqual(peerApprovalState({ ...approved, approverEligible: false }), "approved", "no longer eligible");
  assert.equal(peerApprovalState({ ...approved, reviewedAt: null }), "not-asked", "no review");
});
