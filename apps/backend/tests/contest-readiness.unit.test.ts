import assert from "node:assert/strict";
import test from "node:test";

import { hasOpenContestPoint, openContestPointItems } from "../src/csrm/contest-readiness";

/*
 * Phase 17.2 (D-12; docs/contract-gaps/phase-17.2-contest-points.md "Sending Back and Readiness"): one predicate, "no
 * contest point of the assessment is open", serves submission readiness, Mark reviewed and release-and-close readiness.
 * An answered point never blocks; a recalled or returned round's open points count like any other.
 */

test("an answered or closed point never blocks", () => {
  assert.equal(hasOpenContestPoint([]), false);
  assert.equal(hasOpenContestPoint([{ number: 1, status: "answered", roundNumber: 1 }, { number: 2, status: "resolved", roundNumber: 1 }]), false);
  assert.equal(hasOpenContestPoint([{ number: 3, status: "withdrawn", roundNumber: 2 }]), false);
});

test("an open point blocks, whichever round raised it", () => {
  // Raised in round 1, which was returned: it still needs an answer before resubmission.
  assert.equal(hasOpenContestPoint([{ number: 1, status: "open", roundNumber: 1 }]), true);
  assert.equal(hasOpenContestPoint([{ number: 1, status: "withdrawn", roundNumber: 1 }, { number: 2, status: "open", roundNumber: 2 }]), true);
});

test("openContestPointItems lists the open points by number, with their target labels", () => {
  const points = [
    { number: 7, status: "open" as const },
    { number: 2, status: "answered" as const },
    { number: 3, status: "open" as const },
    { number: 5, status: "withdrawn" as const },
  ];
  const labels = { 7: "R-002 · Treatment plan", 2: "R-001", 3: "Assessment details · Overall rating", 5: "R-004" };
  assert.deepEqual(openContestPointItems(points, labels), [
    { number: 3, targetLabel: "Assessment details · Overall rating" },
    { number: 7, targetLabel: "R-002 · Treatment plan" },
  ]);
  assert.deepEqual(openContestPointItems([], labels), []);
  assert.deepEqual(openContestPointItems([{ number: 1, status: "resolved" as const }], {}), []);
});

test("an open point without its stored label is a caller error, never a blank item", () => {
  assert.throws(() => openContestPointItems([{ number: 4, status: "open" as const }], {}), RangeError);
});
