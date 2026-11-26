import assert from "node:assert/strict";
import test from "node:test";

import {
  HISTORY_ANALYST_ONLY_KINDS,
  HISTORY_EVENTS_PER_READ_MAX,
  HISTORY_EVENT_KINDS,
  HISTORY_RECENT_WINDOWS,
  buildHistoryWindows,
  placeHistoryEvent,
  selectHistoryWindows,
  splitAnalystWindow,
  splitPartOf,
} from "../src/csrm/history-windows";
import { projectAssessmentHistory } from "../src/api/csrm-assessment/services/assessment-history";

/*
 * Phase 17.2 (D-15; research §4 and Pitfall 4; 17.2-UI-SPEC §9; docs/contract-gaps/phase-17.2-contest-points.md
 * "Comparisons and History"): the rounds of both kinds, sorted by their opening, partition time into windows, so an act
 * between rounds reads as the end of its round's story; analysts see each window split at its close; one read holds
 * whole windows, newest first, up to 5,000 events.
 */

const t0 = "2026-10-01T09:00:00.000Z";
const t1 = "2026-10-05T09:00:00.000Z";
const t2 = "2026-10-08T09:00:00.000Z";
const t3 = "2026-10-12T09:00:00.000Z";
const t4 = "2026-10-14T09:00:00.000Z";
const t5 = "2026-10-20T09:00:00.000Z";
const now = "2026-10-25T09:00:00.000Z";

const response1 = { kind: "response" as const, number: 1, openedAt: t0, closedAt: t1, outcome: "closed" };
const acceptance1 = { kind: "acceptance" as const, number: 1, openedAt: t2, closedAt: t3, outcome: "returned" };
const acceptance2 = { kind: "acceptance" as const, number: 2, openedAt: t5, closedAt: null, outcome: null };

function windows() {
  // Given out of order: the partition sorts by opening, whatever the kind.
  return buildHistoryWindows({ rounds: [acceptance2, response1, acceptance1], now });
}

test("the event kinds are closed, and exactly two are analyst-only", () => {
  assert.deepEqual([...HISTORY_EVENT_KINDS], [
    "response-round-opened", "response-submitted", "response-round-closed",
    "acceptance-round-opened", "acceptance-round-recalled", "acceptance-round-returned", "acceptance-round-completed",
    "decision-recorded", "decision-voided",
    "contest-point-raised", "contest-point-replied", "contest-point-answered", "contest-point-resolved", "contest-point-withdrawn", "contest-point-undone",
    "review-logged", "rework-risks-changed",
  ]);
  assert.deepEqual([...HISTORY_ANALYST_ONLY_KINDS], ["review-logged", "rework-risks-changed"]);
  for (const kind of HISTORY_ANALYST_ONLY_KINDS) assert.equal((HISTORY_EVENT_KINDS as readonly string[]).includes(kind), true);
  assert.equal(Object.isFrozen(HISTORY_EVENT_KINDS), true);
  assert.equal(HISTORY_RECENT_WINDOWS, 2);
  assert.equal(HISTORY_EVENTS_PER_READ_MAX, 5_000);
});

test("rounds of both kinds partition time from each opening to the next, the last to now", () => {
  const list = windows();
  assert.deepEqual(list.map((window) => [window.index, window.round.kind, window.round.number, window.from, window.to]), [
    [0, "response", 1, t0, t2],
    [1, "acceptance", 1, t2, t5],
    [2, "acceptance", 2, t5, now],
  ]);
  assert.equal(list[1].round.outcome, "returned", "the round's own facts are kept");
  assert.deepEqual(buildHistoryWindows({ rounds: [], now }), []);
});

test("an answer between rounds lands in the window it happened in", () => {
  const list = windows();
  // An answer "changed" at t4: after round 1's return, before round 2 opened.
  assert.equal(placeHistoryEvent(list, t4), 1);
  assert.equal(placeHistoryEvent(list, t0), 0);
  assert.equal(placeHistoryEvent(list, t2), 1, "an opening starts its own window");
  assert.equal(placeHistoryEvent(list, t5), 2);
  assert.equal(placeHistoryEvent(list, now), 2);
  assert.equal(placeHistoryEvent(list, "2026-09-01T00:00:00.000Z"), null, "nothing before the first round is in a window");
  assert.equal(placeHistoryEvent([], t4), null);
});

test("an analyst's window splits at the round's close into the round and Between rounds n and n+1", () => {
  const list = windows();
  const split = splitAnalystWindow(list[1], acceptance1.closedAt);
  assert.deepEqual(split.round, { from: t2, to: t3 });
  assert.deepEqual(split.between, { from: t3, to: t5, roundNumber: 1, nextRoundNumber: 2 });
  assert.equal(splitPartOf(split, t4), "between");
  assert.equal(splitPartOf(split, "2026-10-10T09:00:00.000Z"), "round");
  assert.equal(splitPartOf(split, t3), "between", "the close itself starts the between part");
  // The open round has no between part yet.
  const open = splitAnalystWindow(list[2], null);
  assert.deepEqual(open.round, { from: t5, to: now });
  assert.equal(open.between, null);
  assert.equal(splitPartOf(open, now), "round");
});

test("selection: the newest two windows by default, every window on request", () => {
  const list = windows();
  const recent = selectHistoryWindows({ windows: list, mode: "recent", eventCounts: [10, 20, 30] });
  assert.deepEqual(recent.selected.map((window) => window.index), [1, 2]);
  assert.equal(recent.earlierWindowCount, 1);
  const all = selectHistoryWindows({ windows: list, mode: "all", eventCounts: [10, 20, 30] });
  assert.deepEqual(all.selected.map((window) => window.index), [0, 1, 2]);
  assert.equal(all.earlierWindowCount, 0);
  assert.deepEqual(selectHistoryWindows({ windows: [], mode: "all", eventCounts: [] }), { selected: [], earlierWindowCount: 0 });
});

test("selection under the cap adds whole windows newest first and never splits one", () => {
  const list = windows();
  // Oldest to newest: 3,000, 2,500 and 100 events. The newest two hold 2,600; the third would pass 5,000.
  const capped = selectHistoryWindows({ windows: list, mode: "all", eventCounts: [3_000, 2_500, 100] });
  assert.deepEqual(capped.selected.map((window) => window.index), [1, 2]);
  assert.equal(capped.earlierWindowCount, 1);
  const exact = selectHistoryWindows({ windows: list, mode: "all", eventCounts: [2_400, 2_500, 100] });
  assert.deepEqual(exact.selected.map((window) => window.index), [0, 1, 2], "exactly 5,000 fits");
  // One window over the cap is still returned whole.
  const single = buildHistoryWindows({ rounds: [acceptance2], now });
  const heavy = selectHistoryWindows({ windows: single, mode: "all", eventCounts: [6_000] });
  assert.deepEqual(heavy.selected.map((window) => window.index), [0]);
  assert.equal(heavy.earlierWindowCount, 0);
  const newestHeavy = selectHistoryWindows({ windows: list, mode: "recent", eventCounts: [1, 2, 6_000] });
  assert.deepEqual(newestHeavy.selected.map((window) => window.index), [2]);
  assert.equal(newestHeavy.earlierWindowCount, 2);
});

test("a count list that does not match the windows is a caller error", () => {
  assert.throws(() => selectHistoryWindows({ windows: windows(), mode: "all", eventCounts: [1, 2] }), RangeError);
});

/*
 * R3 (BR-06; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): the windows still start at the first
 * round's opening, but the analyst-only review-log events recorded before it (reviewed, peer approval asked for and
 * given) join the first window, oldest first, before the round's opening. Participants never read the review log.
 */
/*
 * Phase 18 (the re-check at 17.2's close, ruling 2; 18-UI-SPEC pilot amendment 13): a withdrawn entry whose descriptor
 * names a risk serves its edit kind as reviewEditKind, so the history says a table save or an import withdrew the
 * review; an assessment-field withdrawal serves none, and a participant reads no review-log event at all.
 */
test("a withdrawn review-log event that names a risk serves its edit kind; an assessment-field one and every participant event serve none (ruling 2)", () => {
  const sections = { assessment: `sha256:${"a".repeat(64)}`, risks: [] };
  const facts = {
    rounds: [{ kind: "acceptance" as const, number: 1, openedAt: t2, closedAt: t3, openedByName: "Bob Doe", closedByName: "Bob Doe", message: null, outcome: "recalled", outcomeReason: null, closedByParts: [] }],
    responses: [], decisionRows: [], points: [], entries: [], riskChanges: [],
    peopleNames: { "user-bob": "Bob Doe" },
  };
  const edit = (kind: string) => ({ target: "risk", riskId: "risk-2", riskNumber: "R-002", kind });
  const reviewLog = { schemaVersion: 1, entries: [
    { action: "reviewed", by: "user-bob", at: t4, sections },
    { action: "withdrawn", by: "user-bob", at: t4, edit: edit("table-saved") },
    { action: "withdrawn", by: "user-bob", at: t4, edit: edit("import-committed") },
    { action: "withdrawn", by: "user-bob", at: t4, edit: edit("fields") },
    { action: "withdrawn", by: "user-bob", at: t4, edit: { target: "assessment", kind: "fields" } },
  ] };
  const read = (viewer: "analyst" | "participant") => projectAssessmentHistory({
    viewer, query: { rounds: "all", show: "everything" }, facts: facts as never, decisionViews: [], reviewLog, now: new Date(now),
  }).windows.flatMap((window) => window.events).filter((event) => event.kind === "review-logged");
  assert.deepEqual(read("analyst").map((event) => [event.reviewAction, event.riskNumber ?? null, event.reviewEditKind ?? null]), [
    ["reviewed", null, null],
    ["withdrawn", "R-002", "table-saved"],
    ["withdrawn", "R-002", "import-committed"],
    ["withdrawn", "R-002", "fields"],
    ["withdrawn", null, null],
  ], "THE_EDIT_KINDS");
  assert.ok(!read("analyst").some((event) => event.reviewAction !== "withdrawn" && (event.reviewEditKind ?? null) !== null), "A_KIND_ON_ANOTHER_ACTION");
  assert.deepEqual(read("participant"), [], "A_PARTICIPANT_READS_THE_REVIEW_LOG");
});

test("the analyst's review and peer approval before the first round join round 1's group, oldest first, before its opening; participants read none (R3, BR-06)", () => {
  const sections = { assessment: `sha256:${"a".repeat(64)}`, risks: [] };
  const round = (number: number, openedAt: string, closedAt: string | null, outcome: string | null) => ({
    kind: "acceptance" as const, number, openedAt, closedAt, openedByName: "Bob Doe", closedByName: closedAt === null ? null : "Bob Doe",
    message: null, outcome, outcomeReason: null, closedByParts: [],
  });
  const facts = {
    rounds: [round(1, t2, t3, "recalled"), round(2, t5, null, null)],
    responses: [], decisionRows: [], points: [], entries: [], riskChanges: [],
    peopleNames: { "user-bob": "Bob Doe", "user-peer": "Peer Analyst" },
  };
  const reviewLog = { schemaVersion: 1, entries: [
    { action: "reviewed", by: "user-bob", at: "2026-10-07T09:00:00.000Z", sections },
    { action: "peer-approval-requested", by: "user-bob", at: "2026-10-07T10:00:00.000Z", approverId: "user-peer" },
    { action: "peer-approval-given", by: "user-peer", at: "2026-10-07T11:00:00.000Z" },
    { action: "reviewed", by: "user-bob", at: t4, sections },
  ] };
  const read = (viewer: "analyst" | "participant") => projectAssessmentHistory({
    viewer, query: { rounds: "all", show: "everything" }, facts: facts as never, decisionViews: [], reviewLog, now: new Date(now),
  });
  const analyst = read("analyst");
  assert.deepEqual(analyst.windows.map((window) => [window.kind, window.round.number]), [["round", 2], ["between", 1], ["round", 1]], "THE_WINDOWS");
  const first = analyst.windows[2].events;
  assert.deepEqual(first.map((event) => [event.kind, event.reviewAction ?? null, event.actorName]), [
    ["review-logged", "reviewed", "Bob Doe"],
    ["review-logged", "peer-approval-requested", "Bob Doe"],
    ["review-logged", "peer-approval-given", "Peer Analyst"],
    ["acceptance-round-opened", null, "Bob Doe"],
    ["acceptance-round-recalled", null, "Bob Doe"],
  ], "THE_PRE_ROUND_REVIEW_OPENS_ROUND_1");
  // A review after the first round opened stays where it happened.
  assert.deepEqual(analyst.windows[1].events.map((event) => [event.kind, event.at]), [["review-logged", t4]], "THE_LATER_REVIEW_READS_BETWEEN_ROUNDS");
  // The amendment lists only reviewed and peer approval asked for and given (the validation audit of 2026-11-18; B1's
  // executor decision 3): a review withdrawn by an edit, or undone, before the first round is not carried into it.
  const withPreRoundWithdrawal = { schemaVersion: 1, entries: [
    { action: "reviewed", by: "user-bob", at: "2026-10-07T09:00:00.000Z", sections },
    { action: "withdrawn", by: "user-bob", at: "2026-10-07T09:30:00.000Z", edit: { target: "assessment", kind: "fields" } },
    { action: "undone", by: "user-bob", at: "2026-10-07T09:45:00.000Z" },
  ] };
  const narrowed = projectAssessmentHistory({
    viewer: "analyst", query: { rounds: "all", show: "everything" }, facts: facts as never, decisionViews: [], reviewLog: withPreRoundWithdrawal, now: new Date(now),
  });
  assert.deepEqual(narrowed.windows.flatMap((window) => window.events).filter((event) => event.kind === "review-logged").map((event) => event.reviewAction), ["reviewed"], "ONLY_THE_LISTED_KINDS_JOIN_ROUND_1");
  const participant = read("participant");
  assert.ok(!participant.windows.flatMap((window) => window.events).some((event) => event.kind === "review-logged"), "NO_REVIEW_LOG_FOR_A_PARTICIPANT");
  assert.deepEqual(participant.windows[1].events.map((event) => event.kind), ["acceptance-round-opened", "acceptance-round-recalled"], "PARTICIPANT_ROUND_1");
});
