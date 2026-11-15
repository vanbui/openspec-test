import assert from "node:assert/strict";
import test from "node:test";

import { appendReviewLogEntry, parseMarkReviewed, parseReviewToken } from "../src/api/csrm-assessment/services/assessment-review";
import { AssessmentWorkflowError } from "../src/api/csrm-assessment/services/assessment-workflow";
import { REVIEW_LOG_MAX_ENTRIES } from "../src/csrm/acceptance/review-currency";

/*
 * Phase 17.1 (record 1 "Bounds" and "Write Discipline"; the pilot's G-6 ruling 2 at 17.1-01's checkpoint): the review
 * log holds at most 1,000 entries. An act that would append the 1,001st, or append to a log that does not parse, is
 * refused with 409 HISTORY_UNAVAILABLE before anything is written, so no review fact ever changes without its entry.
 * The log is append-only and written back as v1.
 */

const BY = "analyst-document-id";
const AT = "2026-11-07T09:00:00.000Z";

function logOf(length: number): { schemaVersion: 1; entries: Array<{ action: "undone"; by: string; at: string }> } {
  return { schemaVersion: 1, entries: Array.from({ length }, () => ({ action: "undone" as const, by: BY, at: AT })) };
}

function historyUnavailable(error: unknown): boolean {
  return error instanceof AssessmentWorkflowError && error.status === 409 && error.reason === "HISTORY_UNAVAILABLE";
}

test("the review log takes its 1,000th entry and refuses the 1,001st with HISTORY_UNAVAILABLE (ruling 2)", () => {
  assert.equal(REVIEW_LOG_MAX_ENTRIES, 1000);
  const below = appendReviewLogEntry(logOf(999), { action: "undone", by: BY, at: AT });
  assert.equal(below.schemaVersion, 1);
  assert.equal(below.entries.length, 1000, "THE_1000TH_ENTRY_WAS_REFUSED");
  const atCap = logOf(1000);
  const snapshot = JSON.stringify(atCap);
  assert.throws(() => appendReviewLogEntry(atCap, { action: "undone", by: BY, at: AT }), historyUnavailable, "THE_1001ST_ENTRY_WAS_TAKEN");
  assert.equal(JSON.stringify(atCap), snapshot, "A_REFUSED_APPEND_CHANGED_THE_LOG");
});

test("an append to an unreadable log is refused, and an append to no log starts one, append-only (record 1)", () => {
  for (const unreadable of [{ schemaVersion: 2, entries: [] }, { schemaVersion: 1, entries: [{ action: "erased", by: BY, at: AT }] }, "log", [], { entries: [] }]) {
    assert.throws(() => appendReviewLogEntry(unreadable, { action: "undone", by: BY, at: AT }), historyUnavailable, JSON.stringify(unreadable));
  }
  for (const empty of [null, undefined]) {
    assert.deepEqual(appendReviewLogEntry(empty, { action: "undone", by: BY, at: AT }), { schemaVersion: 1, entries: [{ action: "undone", by: BY, at: AT }] });
  }
  const earlier = logOf(2);
  const appended = appendReviewLogEntry(earlier, { action: "peer-approval-given", by: BY, at: AT });
  assert.deepEqual(appended.entries.slice(0, 2), earlier.entries, "AN_APPEND_REWROTE_AN_ENTRY");
  assert.deepEqual(appended.entries[2], { action: "peer-approval-given", by: BY, at: AT });
});

test("Mark reviewed takes no body and the review token is exactly an ISO 8601 reviewedAt (record 1, closed bodies)", () => {
  parseMarkReviewed(undefined);
  parseMarkReviewed(null);
  parseMarkReviewed({});
  for (const body of [{ reviewedAt: AT }, { note: "x" }, "body", [], 1]) {
    assert.throws(() => parseMarkReviewed(body), (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 400, JSON.stringify(body));
  }
  assert.deepEqual(parseReviewToken({ reviewedAt: AT }), { reviewedAt: AT });
  assert.deepEqual(parseReviewToken({ reviewedAt: "2026-11-07T10:00:00+01:00" }), { reviewedAt: AT }, "THE_TOKEN_IS_NOT_NORMALISED");
  for (const body of [undefined, null, {}, { reviewedAt: AT, extra: 1 }, { reviewedAt: "yesterday" }, { reviewedAt: 1 }, { reviewedAt: null }, [AT]]) {
    assert.throws(() => parseReviewToken(body), (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 400, JSON.stringify(body));
  }
});
