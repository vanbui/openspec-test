import assert from "node:assert/strict";
import test from "node:test";

import { AssessmentWorkflowError } from "../src/api/csrm-assessment/services/assessment-workflow";
import { parseRiskDecisionBatch, RISK_DECISION_BATCH_MAX } from "../src/api/csrm-assessment/services/risk-decisions";

/*
 * Phase 17.1 code review TS-06 (T-17.1-33; record 2, "The decision item"): the decision batch's closed body is
 * exactly `{ items: [...] }` with 1 to 200 items, each risk once. Anything else is the batch's 400 before any read.
 */

const TODAY = "2026-11-15";
const accept = (riskId: string, extra: Record<string, unknown> = {}) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it.", ...extra });
const distinct = (count: number) => Array.from({ length: count }, (_, index) => accept(`risk-${index + 1}`));

function refused(body: unknown, label: string): void {
  assert.throws(() => parseRiskDecisionBatch(body, { today: TODAY }), (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 400, label);
}

test("the batch takes 1 and 200 distinct items, in order (T-17.1-33)", () => {
  assert.equal(RISK_DECISION_BATCH_MAX, 200, "THE_BOUND");
  assert.deepEqual(parseRiskDecisionBatch({ items: distinct(1) }, { today: TODAY }).map((item) => item.riskId), ["risk-1"]);
  const most = parseRiskDecisionBatch({ items: distinct(200) }, { today: TODAY });
  assert.equal(most.length, 200, "TWO_HUNDRED_ITEMS");
  assert.deepEqual(most.map((item) => item.riskId), distinct(200).map((item) => item.riskId), "THE_ORDER");
});

test("no items, 201 items, a risk twice, an unknown top-level key, a non-array items or no object is refused (T-17.1-33)", () => {
  refused({ items: [] }, "NO_ITEMS");
  refused({ items: distinct(201) }, "TWO_HUNDRED_AND_ONE_ITEMS");
  refused({ items: [accept("risk-1"), accept("risk-1", { rationale: "Again, for another reason." })] }, "A_RISK_TWICE");
  refused({ items: [accept("risk-1"), accept("risk-2"), accept("risk-1", { rationale: "A third look." })] }, "A_RISK_TWICE_APART");
  // Each item alone is valid: only the repeat refuses the batch.
  for (const item of [accept("risk-1", { rationale: "Again, for another reason." }), accept("risk-1", { rationale: "A third look." })]) {
    assert.equal(parseRiskDecisionBatch({ items: [item] }, { today: TODAY }).length, 1, "EACH_ITEM_ALONE_PARSES");
  }
  refused({ items: [accept("risk-1")], extra: true }, "AN_UNKNOWN_TOP_LEVEL_KEY");
  refused({ items: {} }, "ITEMS_NOT_AN_ARRAY");
  refused({ items: "risk-1" }, "ITEMS_A_STRING");
  refused({}, "NO_ITEMS_KEY");
  for (const body of [null, undefined, [accept("risk-1")], "items"]) refused(body, `NOT_AN_OBJECT_${JSON.stringify(body)}`);
});
