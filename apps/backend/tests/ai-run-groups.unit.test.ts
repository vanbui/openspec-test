import assert from "node:assert/strict";
import test from "node:test";

import { AI_RUN_STATUSES } from "../src/api/csrm-ai-run/services/ai-run-record";
import {
  AI_FAILED_STATUSES,
  RUN_PROPOSAL_OUTCOMES,
  editShareOf,
  failedWindowStart,
  foldAiHealth,
  groupRunsByJob,
  inFailedWindow,
  laterCompletedForTarget,
  laterCompletedIndex,
  recoveryOf,
  runOutcomeOf,
} from "../src/csrm/insights/ai-run-groups";
import type { AiHealthRun, AiRunFacts, AiRunTargetFacts, RunDecisionSignal } from "../src/csrm/insights/ai-run-groups";
import { AI_FAILED_WINDOW_DAYS } from "../src/csrm/insights/insight-constants";
import { throughputMonths } from "../src/csrm/insights/report-math";

const TODAY = "2026-12-03";

let sequence = 0;
function run(overrides: Partial<AiRunFacts> = {}): AiRunFacts {
  sequence += 1;
  return {
    documentId: `run-${sequence}`,
    operation: "assessment-draft",
    status: "failed",
    jobId: "job-a",
    attempt: 1,
    startedAt: new Date("2026-12-02T10:00:00.000Z"),
    ...overrides,
  };
}

const none = { laterCompletedForTarget: false, targetReleased: false };
const v1 = (kind: string): RunDecisionSignal => ({ kind });
const v2 = (action: string, edits?: string[]): RunDecisionSignal => (edits === undefined ? { action } : { action, edits });

test("the failed statuses and outcomes are closed vocabularies", () => {
  assert.deepEqual([...AI_FAILED_STATUSES], ["failed", "interrupted"]);
  for (const status of AI_FAILED_STATUSES) assert.ok((AI_RUN_STATUSES as readonly string[]).includes(status));
  assert.deepEqual([...RUN_PROPOSAL_OUTCOMES], ["confirmed", "edited", "dismissed-or-rejected", "lapsed", "still-proposed"]);
  assert.ok(Object.isFrozen(AI_FAILED_STATUSES));
  assert.ok(Object.isFrozen(RUN_PROPOSAL_OUTCOMES));
});

test("the window starts at today minus six days, 00:00 UTC (D-21)", () => {
  assert.equal(AI_FAILED_WINDOW_DAYS, 7);
  const start = failedWindowStart(TODAY);
  assert.equal(start.toISOString(), "2026-11-27T00:00:00.000Z");
  assert.equal(inFailedWindow(new Date("2026-11-27T00:00:00.000Z"), TODAY), true);
  assert.equal(inFailedWindow(new Date(start.getTime() - 1), TODAY), false, "one millisecond earlier is outside");
  assert.equal(inFailedWindow(new Date("2026-12-03T23:59:59.999Z"), TODAY), true);
  assert.equal(inFailedWindow(new Date(Number.NaN), TODAY), false);
  assert.throws(() => failedWindowStart("2026-12-03T00:00:00Z"), RangeError);
});

test("a failed attempt whose job later completed with a higher attempt is completed on retry", () => {
  const failed = run({ attempt: 1, status: "failed" });
  const retried = run({ attempt: 2, status: "completed", startedAt: new Date("2026-12-04T00:00:01.000Z") });
  const groups = groupRunsByJob([failed, retried]);
  assert.equal(groups.size, 1);
  const group = [...groups.values()][0];
  assert.deepEqual(group.map(({ documentId }) => documentId), [failed.documentId, retried.documentId]);
  assert.equal(recoveryOf(failed, group), "completed-on-retry", "even when the retry started after the window");
  assert.equal(recoveryOf(retried, group), null, "a completed run is not recovered");
  assert.equal(recoveryOf(failed, [failed, run({ attempt: 1, status: "completed" })]), null, "the same attempt is not a retry");
  assert.equal(recoveryOf(failed, [failed, run({ attempt: 2, status: "failed" })]), null, "a later failure is not a recovery");
});

test("the same jobId under another operation is another group", () => {
  const failed = run({ operation: "assessment-draft", attempt: 1 });
  const other = run({ operation: "questionnaire-generation", attempt: 2, status: "completed" });
  const groups = groupRunsByJob([failed, other]);
  assert.equal(groups.size, 2);
  for (const group of groups.values()) assert.equal(group.length, 1);
  assert.equal(recoveryOf(failed, [failed, other]), null, "the other operation's completion never recovers it");
});

test("an interrupted run is never recovered", () => {
  const interrupted = run({ status: "interrupted", attempt: 1 });
  const completed = run({ status: "completed", attempt: 2 });
  assert.equal(recoveryOf(interrupted, [interrupted, completed]), null);
});

test("a null jobId is its own group and never recovered (F-W19)", () => {
  const failed = run({ jobId: null, attempt: 1 });
  const completed = run({ jobId: null, attempt: 2, status: "completed" });
  const groups = groupRunsByJob([failed, completed]);
  assert.equal(groups.size, 2);
  for (const group of groups.values()) assert.equal(group.length, 1);
  assert.equal(recoveryOf(failed, [failed, completed]), null);
  assert.equal(recoveryOf(run({ attempt: null }), [run({ attempt: 2, status: "completed" })]), null, "no attempt to compare");
});

test("a completed run has exactly one proposal outcome from its decisions", () => {
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v1("accepted"), v1("edited"), v1("dismissed")] }, none), "edited");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v1("accepted"), v1("restored")] }, none), "confirmed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v1("accepted"), v1("dismissed")] }, none), "confirmed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v1("dismissed")] }, none), "dismissed-or-rejected");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v2("rejected")] }, none), "dismissed-or-rejected", "a rejection");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v2("accepted")] }, none), "confirmed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v2("accepted", ["questionText"])] }, none), "edited", "accepted with edits");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v2("accepted", [])] }, none), "confirmed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [] }, { laterCompletedForTarget: true, targetReleased: false }), "lapsed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [] }, { laterCompletedForTarget: false, targetReleased: true }), "lapsed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v2("superseded")] }, { laterCompletedForTarget: true, targetReleased: false }), "lapsed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [] }, none), "still-proposed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v1("restored")] }, none), "still-proposed");
  assert.equal(runOutcomeOf({ status: "completed", decisions: [v1("dismissed")] }, { laterCompletedForTarget: true, targetReleased: true }), "dismissed-or-rejected", "a decision outranks lapsing");
  for (const status of ["failed", "interrupted", "running"]) assert.equal(runOutcomeOf({ status, decisions: [v1("accepted")] }, none), null, status);
});

test("a run whose proposed items the system has all closed reads lapsed (record 2 as amended by the pilot at G-6)", () => {
  const event = (action: string, item: string) => ({ action, item });
  const allClosed = {
    status: "completed",
    proposedItems: ["i-1", "i-2", "i-3"],
    decisions: [event("superseded", "i-1"), event("lapsed", "i-2"), event("restored", "i-3"), event("lapsed", "i-3")],
  };
  assert.equal(runOutcomeOf(allClosed, none), "lapsed", "every proposed item's latest event is a system closure, with no later run and an unreleased target");
  const mixed = { status: "completed", proposedItems: ["i-1", "i-2"], decisions: [event("superseded", "i-1")] };
  assert.equal(runOutcomeOf(mixed, none), "still-proposed", "i-2 is still open and nothing was decided");
  const reopened = { status: "completed", proposedItems: ["i-1"], decisions: [event("lapsed", "i-1"), event("restored", "i-1")] };
  assert.equal(runOutcomeOf(reopened, none), "still-proposed", "an item whose latest event is not a closure is open");
  const nothingProposed = { status: "completed", proposedItems: [] as string[], decisions: [] };
  assert.equal(runOutcomeOf(nothingProposed, none), "still-proposed", "a run that proposed no item has nothing the system closed");
  const decided = { status: "completed", proposedItems: ["i-1", "i-2"], decisions: [event("rejected", "i-1"), event("superseded", "i-2")] };
  assert.equal(runOutcomeOf(decided, none), "dismissed-or-rejected", "a decision outranks the closure");
});

test("a later completed run of the same operation and target lapses a proposal", () => {
  const target = (overrides: Partial<AiRunTargetFacts>): AiRunTargetFacts => ({ ...run({ status: "completed" }), targetDocumentId: "assessment-1", ...overrides });
  const first = target({ startedAt: new Date("2026-11-01T09:00:00.000Z") });
  const later = target({ startedAt: new Date("2026-11-02T09:00:00.000Z") });
  const laterFailed = target({ startedAt: new Date("2026-11-03T09:00:00.000Z"), status: "failed" });
  const otherTarget = target({ startedAt: new Date("2026-11-04T09:00:00.000Z"), targetDocumentId: "assessment-2" });
  const otherOperation = target({ startedAt: new Date("2026-11-05T09:00:00.000Z"), operation: "risk-suggestions" });
  assert.equal(laterCompletedForTarget(first, [first, later]), true);
  assert.equal(laterCompletedForTarget(later, [first, later, laterFailed, otherTarget, otherOperation]), false);
  assert.equal(laterCompletedForTarget(target({ targetDocumentId: null }), [first, later]), false);
});

test("foldAiHealth gives per-month runs, failures and a rate, per operation and provider counts, and outcomes", () => {
  const months = throughputMonths(TODAY, 6);
  const at = (iso: string) => new Date(iso);
  const runs: AiHealthRun[] = [
    { operation: "assessment-draft", providerName: "openai", status: "completed", startedAt: at("2026-11-02T09:00:00.000Z"), outcome: "confirmed" },
    { operation: "assessment-draft", providerName: "openai", status: "failed", startedAt: at("2026-11-03T09:00:00.000Z"), outcome: null },
    { operation: "assessment-draft", providerName: "openai", status: "interrupted", startedAt: at("2026-11-30T23:59:59.999Z"), outcome: null },
    { operation: "assessment-draft", providerName: "local", status: "completed", startedAt: at("2026-12-01T00:00:00.000Z"), outcome: "edited" },
    { operation: "questionnaire-generation", providerName: "openai", status: "completed", startedAt: at("2026-10-15T09:00:00.000Z"), outcome: "lapsed" },
    { operation: "questionnaire-generation", providerName: "openai", status: "completed", startedAt: at("2026-10-16T09:00:00.000Z"), outcome: "still-proposed" },
    { operation: "questionnaire-generation", providerName: "openai", status: "running", startedAt: at("2026-12-03T09:00:00.000Z"), outcome: null },
    { operation: "risk-suggestions", providerName: "openai", status: "completed", startedAt: at("2026-12-02T09:00:00.000Z"), outcome: "dismissed-or-rejected" },
    { operation: "risk-suggestions", providerName: "openai", status: "completed", startedAt: at("2026-05-31T23:59:59.999Z"), outcome: "confirmed" },
  ];
  const health = foldAiHealth(runs, months);
  assert.deepEqual(health.months, [
    { monthStart: "2026-07-01", partial: false, runs: 0, failedOrInterrupted: 0, failureRate: null },
    { monthStart: "2026-08-01", partial: false, runs: 0, failedOrInterrupted: 0, failureRate: null },
    { monthStart: "2026-09-01", partial: false, runs: 0, failedOrInterrupted: 0, failureRate: null },
    { monthStart: "2026-10-01", partial: false, runs: 2, failedOrInterrupted: 0, failureRate: 0 },
    { monthStart: "2026-11-01", partial: false, runs: 3, failedOrInterrupted: 2, failureRate: 66.7 },
    { monthStart: "2026-12-01", partial: true, runs: 3, failedOrInterrupted: 0, failureRate: 0 },
  ]);
  assert.deepEqual(health.byOperationProvider, [
    { operation: "assessment-draft", providerName: "local", runs: 1, completed: 1, failed: 0, interrupted: 0, failureRate: 0 },
    { operation: "assessment-draft", providerName: "openai", runs: 3, completed: 1, failed: 1, interrupted: 1, failureRate: 66.7 },
    { operation: "questionnaire-generation", providerName: "openai", runs: 3, completed: 2, failed: 0, interrupted: 0, failureRate: 0 },
    { operation: "risk-suggestions", providerName: "openai", runs: 1, completed: 1, failed: 0, interrupted: 0, failureRate: 0 },
  ]);
  assert.deepEqual(health.outcomes, { confirmed: 1, edited: 1, dismissedOrRejected: 1, lapsed: 1, stillProposed: 1 }, "May's run is outside the period");
});

test("editShareOf reads the newest cap decided fields and reports truncated", () => {
  const field = (state: string, day: number) => ({ state, at: `2026-11-${String(day).padStart(2, "0")}T09:00:00.000Z` });
  const fields = [field("edited", 1), field("accepted", 2), field("accepted", 3), field("edited", 4), field("proposed", 5), { state: "edited", at: "not a date" }, field("accepted", 6)];
  assert.deepEqual(editShareOf(fields, 1_000), { share: 40, sampleSize: 5, truncated: false });
  assert.deepEqual(editShareOf(fields, 3), { share: 33.3, sampleSize: 3, truncated: true }, "the newest three: 6, 4 and 3");
  assert.deepEqual(editShareOf([field("proposed", 1)], 10), { share: null, sampleSize: 0, truncated: false });
  assert.deepEqual(editShareOf([], 10), { share: null, sampleSize: 0, truncated: false });
  assert.throws(() => editShareOf(fields, 0), RangeError);
});

/*
 * Phase 21 code review MD-04 (part): the later-completed rule is read through a per-target index built in one pass, so
 * the health read's runs are classified in linear time; it answers exactly as laterCompletedForTarget over the same runs.
 */
test("the later-completed index answers as laterCompletedForTarget for every run, in one pass over the runs (MD-04)", () => {
  const statuses = ["completed", "failed", "interrupted", "running"] as const;
  const operations = ["assessment-draft", "risk-rewrite"] as const;
  const runs: AiRunTargetFacts[] = [];
  for (let index = 0; index < 240; index += 1) {
    runs.push({
      documentId: `idx-${index}`,
      operation: operations[index % 2],
      status: statuses[(index * 7) % 4],
      jobId: null,
      attempt: null,
      // Some instants repeat, so equal starts are covered; some are invalid.
      startedAt: index % 37 === 0 ? new Date(Number.NaN) : new Date(Date.UTC(2026, 10, 1 + (index % 13), (index * 5) % 24)),
      targetDocumentId: index % 11 === 0 ? null : `target-${index % 5}`,
    });
  }
  const later = laterCompletedIndex(runs);
  for (const run of runs) assert.equal(later(run), laterCompletedForTarget(run, runs), `INDEX_DIFFERS_${run.documentId}`);
  assert.ok(runs.some((run) => later(run)) && runs.some((run) => !later(run)), "BOTH_ANSWERS_COVERED");
});
