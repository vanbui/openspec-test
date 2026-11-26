import assert from "node:assert/strict";
import test from "node:test";

import { projectParticipantReviewDisclosure } from "../src/api/csrm-assessment/services/assessment-scope";

/*
 * Phase 17.1 code review BA-02 (record 1 "Approving": an approval counts only for the review it approved, by the named
 * colleague, after the review, on an ask made at or after it; record 2 "What Participants Read"): the participant's
 * review disclosure reads `peerApproved` by the analyst's own rule (review-currency.ts peerApprovalState), so a
 * participant never reads "a second Security Analyst approved" where the analyst detail reads the approval as not given.
 */

const T = "2026-11-10T09:00:00.000Z";
const at = (offsetSeconds: number) => new Date(Date.parse(T) + offsetSeconds * 1_000).toISOString();
const A = { documentId: "colleague-a" };
const B = { documentId: "colleague-b" };

function document(fields: Record<string, unknown>): Record<string, unknown> {
  return { reviewedAt: T, reviewWithdrawnAt: null, peerApprover: B, peerApprovalRequestedAt: at(30), peerApprovedBy: B, peerApprovedAt: at(60), ...fields };
}

test("the named colleague's approval after the review, on an ask made at or after it, reads as peer approved (BA-02)", () => {
  assert.deepEqual(projectParticipantReviewDisclosure(document({})), { reviewed: true, peerApproved: true });
  assert.deepEqual(projectParticipantReviewDisclosure(document({ peerApprovalRequestedAt: T })), { reviewed: true, peerApproved: true }, "AN_ASK_AT_THE_REVIEW_COUNTS");
});

test("an approval by a colleague who is no longer the one asked is not peer approved (BA-02: A approved, then B was asked)", () => {
  assert.deepEqual(projectParticipantReviewDisclosure(document({ peerApprovedBy: A })), { reviewed: true, peerApproved: false });
});

test("an approval at the review's own instant is not after it, so it is not peer approved (BA-02)", () => {
  assert.deepEqual(projectParticipantReviewDisclosure(document({ peerApprovedAt: T })), { reviewed: true, peerApproved: false });
});

test("an approval on an ask made before the review, no ask, no named colleague or no approver is not peer approved (BA-02)", () => {
  for (const [label, fields] of [
    ["ASK_BEFORE_THE_REVIEW", { peerApprovalRequestedAt: at(-30) }],
    ["NO_ASK", { peerApprovalRequestedAt: null }],
    ["NO_NAMED_COLLEAGUE", { peerApprover: null }],
    ["NO_APPROVER", { peerApprovedBy: null }],
    ["NO_APPROVAL_TIME", { peerApprovedAt: null }],
  ] as const) {
    assert.deepEqual(projectParticipantReviewDisclosure(document(fields)), { reviewed: true, peerApproved: false }, label);
  }
});

test("a withdrawn or absent review is neither reviewed nor peer approved (BA-02)", () => {
  assert.deepEqual(projectParticipantReviewDisclosure(document({ reviewWithdrawnAt: at(90) })), { reviewed: false, peerApproved: false });
  assert.deepEqual(projectParticipantReviewDisclosure(document({ reviewedAt: null })), { reviewed: false, peerApproved: false });
});
