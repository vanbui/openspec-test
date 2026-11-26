import assert from "node:assert/strict";
import test from "node:test";

import {
  CONTEST_ENTRY_KINDS,
  CONTEST_POINT_STATUSES,
  deriveContestPointStatus,
  lastContestEntry,
  type ContestEntryKind,
} from "../src/csrm/contest-point-status";

/*
 * Phase 17.2 (D-05, D-09; docs/contract-gaps/phase-17.2-contest-points.md "Statuses, the Thread and Undo"): a point's
 * status is one fold over its entries, so the cached `status` is provably this derivation's result.
 */

function entries(...kinds: ContestEntryKind[]): { sequence: number; kind: ContestEntryKind }[] {
  return kinds.map((kind, index) => ({ sequence: index + 1, kind }));
}

test("the statuses and entry kinds are closed", () => {
  assert.deepEqual([...CONTEST_POINT_STATUSES], ["open", "answered", "resolved", "withdrawn"]);
  assert.deepEqual([...CONTEST_ENTRY_KINDS], ["reply", "answer", "resolved", "withdrawn", "undo"]);
  assert.equal(Object.isFrozen(CONTEST_POINT_STATUSES), true);
  assert.equal(Object.isFrozen(CONTEST_ENTRY_KINDS), true);
});

test("the fold: open when raised, answered after an answer, resolved and withdrawn by the raiser", () => {
  assert.equal(deriveContestPointStatus([]), "open");
  assert.equal(deriveContestPointStatus(entries("answer")), "answered");
  assert.equal(deriveContestPointStatus(entries("answer", "resolved")), "resolved");
  assert.equal(deriveContestPointStatus(entries("withdrawn")), "withdrawn");
  assert.equal(deriveContestPointStatus(entries("answer", "withdrawn")), "withdrawn");
  assert.equal(deriveContestPointStatus(entries("answer", "reply", "answer")), "answered");
  assert.equal(deriveContestPointStatus(entries("reply")), "open");
  assert.equal(deriveContestPointStatus(entries("answer", "reply")), "answered");
});

test("an undo restores the status before the entry it undoes", () => {
  assert.equal(deriveContestPointStatus(entries("answer", "resolved", "undo")), "answered");
  assert.equal(deriveContestPointStatus(entries("withdrawn", "undo")), "open");
  assert.equal(deriveContestPointStatus(entries("answer", "withdrawn", "undo")), "answered");
  assert.equal(deriveContestPointStatus(entries("answer", "resolved", "undo", "resolved")), "resolved");
});

test("resolve only from answered: a resolved entry on an open point leaves it open", () => {
  assert.equal(deriveContestPointStatus(entries("resolved")), "open");
});

test("a closed point stays closed: no answer reopens it", () => {
  assert.equal(deriveContestPointStatus(entries("answer", "resolved", "answer")), "resolved");
  assert.equal(deriveContestPointStatus(entries("withdrawn", "reply")), "withdrawn");
});

test("the fold reads entries in sequence order, whatever order they arrive in", () => {
  const shuffled = [{ sequence: 3, kind: "undo" as const }, { sequence: 1, kind: "answer" as const }, { sequence: 2, kind: "resolved" as const }];
  assert.equal(deriveContestPointStatus(shuffled), "answered");
});

test("lastContestEntry is the entry with the highest sequence, or null", () => {
  assert.equal(lastContestEntry([]), null);
  const list = [{ sequence: 2, kind: "reply" as const, id: "e2" }, { sequence: 5, kind: "answer" as const, id: "e5" }, { sequence: 1, kind: "reply" as const, id: "e1" }];
  assert.deepEqual(lastContestEntry(list), { sequence: 5, kind: "answer", id: "e5" });
});
