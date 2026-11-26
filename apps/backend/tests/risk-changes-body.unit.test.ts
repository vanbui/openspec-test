import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { compareCellBases, DATE_FIELDS, normaliseBaseValue } from "../src/csrm/risk-table/compare-and-set";
import {
  parseRiskChangesBody,
  RISK_CELL_REASONS,
  RISK_CHANGES_KEY_MAX_LENGTH,
  RISK_CHANGES_MAX_CONTROLS,
  RISK_CHANGES_MAX_CONTROLS_PER_ROW,
  RISK_CHANGES_MAX_ENTRIES,
  RiskChangesBodyError,
} from "../src/csrm/risk-table/risk-changes-body";

/*
 * Phase 18 (D-13, D-14; research Answer 3; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Per-Cell
 * Compare-and-Set" and "Bounds"): stale cells are found per cell, compared only where the editor sent a base, and every
 * bulk body is bounded and shaped before any database read. Where the plan's text and the approved record differ, the
 * record wins: a duplicate riskId or key is 400 RISK_CHANGES_INVALID, and a base may be sent for a field the row does
 * not change (the stage's rating and reason beside a changed likelihood).
 */

const WRITABLE = ["riskStatement", "riskCause", "residualLikelihood", "residualRating", "residualRatingOverrideReason", "riskOwner", "targetDate"] as const;
const CONTROL_FIELDS = ["controlStatus", "controlOwner", "implementationDueDate"] as const;
const OPTIONS = { writableFields: WRITABLE, controlFields: CONTROL_FIELDS };

function refusal(body: unknown): RiskChangesBodyError {
  try {
    parseRiskChangesBody(body, OPTIONS);
  } catch (error) {
    assert.ok(error instanceof RiskChangesBodyError, `not a RiskChangesBodyError: ${String(error)}`);
    return error;
  }
  assert.fail("the body was accepted");
}

function updates(count: number) {
  return Array.from({ length: count }, (_, index) => ({ riskId: `risk-${index}`, fields: { riskStatement: `S${index}` }, bases: {} }));
}

test("the bounds and the cell reasons are pinned", () => {
  assert.equal(RISK_CHANGES_MAX_ENTRIES, 1000);
  assert.equal(RISK_CHANGES_MAX_CONTROLS_PER_ROW, 50);
  assert.equal(RISK_CHANGES_MAX_CONTROLS, 1000);
  assert.equal(RISK_CHANGES_KEY_MAX_LENGTH, 64);
  assert.deepEqual(RISK_CELL_REASONS, [
    "SCALE_VALUE_INVALID",
    "RATING_SCALE_VALUES_REQUIRED",
    "RATING_OVERRIDE_REASON_REQUIRED",
    "DATE_INVALID",
    "VALUE_REQUIRED",
    "VALUE_TOO_LONG",
    "VALUE_NOT_ALLOWED",
    "RECORD_NOT_FOUND",
    "OWNER_NOT_ELIGIBLE",
    "OWNER_IS_ASSIGNED_ANALYST",
    "EXECUTIVE_APPROVER_NOT_ELIGIBLE",
    "EXECUTIVE_APPROVER_NOT_NEEDED",
    "DECISION_FIELD_NOT_WRITABLE",
    "CONTROL_ALREADY_ON_RISK",
  ]);
  assert.ok(Object.isFrozen(RISK_CELL_REASONS));
});

test("compareCellBases: a base equal to the stored value after normalising is no conflict", () => {
  assert.deepEqual(compareCellBases({ current: { riskStatement: " A ", residualLikelihood: "Likely" }, bases: { riskStatement: "A" } }), []);
});

test("compareCellBases: a differing base is one conflict naming the field, the base and the current value", () => {
  assert.deepEqual(compareCellBases({ current: { riskStatement: "B", residualLikelihood: "Likely" }, bases: { riskStatement: "A" } }), [
    { field: "riskStatement", base: "A", current: "B" },
  ]);
});

test("compareCellBases: a field absent from the bases is never compared, and every mismatch is returned", () => {
  const current = { riskStatement: "B", riskCause: "C2", residualLikelihood: "Rare", residualRating: "Low" };
  assert.deepEqual(compareCellBases({ current, bases: {} }), []);
  assert.deepEqual(compareCellBases({ current, bases: { riskCause: "C1", residualRating: "High", residualLikelihood: "Rare" } }), [
    { field: "riskCause", base: "C1", current: "C2" },
    { field: "residualRating", base: "High", current: "Low" },
  ]);
});

test("compareCellBases: relations compare by documentId, dates by calendar date, blanks as null", () => {
  assert.deepEqual(compareCellBases({ current: { riskOwner: { id: 7, documentId: "user-1", displayName: "Jane Citizen" } }, bases: { riskOwner: "user-1" } }), []);
  assert.deepEqual(compareCellBases({ current: { riskOwner: { documentId: "user-2" } }, bases: { riskOwner: "user-1" } }), [
    { field: "riskOwner", base: "user-1", current: "user-2" },
  ]);
  assert.deepEqual(compareCellBases({ current: { targetDate: "2026-11-30T00:00:00.000Z" }, bases: { targetDate: "2026-11-30" } }), []);
  assert.deepEqual(compareCellBases({ current: { exemptionReviewDate: "2026-12-01T09:30:00.000Z" }, bases: { exemptionReviewDate: "2026-12-01" } }), []);
  assert.deepEqual(compareCellBases({ current: { targetDate: "2026-12-01" }, bases: { targetDate: "2026-11-30" } }), [
    { field: "targetDate", base: "2026-11-30", current: "2026-12-01" },
  ]);
  assert.deepEqual(compareCellBases({ current: { riskCause: null }, bases: { riskCause: "" } }), []);
  assert.deepEqual(compareCellBases({ current: {}, bases: { riskCause: null, riskOwner: null } }), []);
  assert.deepEqual(compareCellBases({ current: { riskOwner: null }, bases: { riskOwner: "user-1" } }), [
    { field: "riskOwner", base: "user-1", current: null },
  ]);
});

test("normaliseBaseValue normalises as stored", () => {
  assert.equal(normaliseBaseValue(undefined), null);
  assert.equal(normaliseBaseValue(""), null);
  assert.equal(normaliseBaseValue("   "), null);
  assert.equal(normaliseBaseValue("  text "), "text");
  assert.equal(normaliseBaseValue({ documentId: "doc-1", name: "x" }), "doc-1");
  assert.equal(normaliseBaseValue("2026-11-30T13:00:00.000Z", "targetDate"), "2026-11-30");
  assert.equal(normaliseBaseValue("2026-11-30T13:00:00.000Z"), "2026-11-30T13:00:00.000Z");
  assert.equal(normaliseBaseValue(new Date("2026-11-30T00:00:00.000Z"), "treatmentResolveDate"), "2026-11-30");
  assert.equal(normaliseBaseValue(true), true);
  assert.equal(normaliseBaseValue(3), 3);
  assert.equal(normaliseBaseValue(Number.NaN), null);
  for (const field of ["targetDate", "treatmentResolveDate", "exemptionReviewDate"]) assert.ok(DATE_FIELDS.includes(field), field);
});

test("parseRiskChangesBody: a valid body with two updates, one create and two controls parses into the typed shape", () => {
  const parsed = parseRiskChangesBody({
    updates: [
      { riskId: "risk-1", fields: { riskStatement: "New" }, bases: { riskStatement: "Old" } },
      { riskId: "risk-2", fields: { residualLikelihood: "Likely" }, bases: { residualLikelihood: "Rare", residualRating: "Low", residualRatingOverrideReason: null } },
    ],
    creates: [{ key: "new-1", fields: { riskStatement: "Created" } }],
    controls: [
      { riskId: "risk-1", controlId: "control-1" },
      { newRowKey: "new-1", controlId: "control-2", fields: { controlStatus: "Implemented" }, bases: {} },
    ],
  }, OPTIONS);
  assert.deepEqual(parsed, {
    updates: [
      { riskId: "risk-1", fields: { riskStatement: "New" }, bases: { riskStatement: "Old" } },
      { riskId: "risk-2", fields: { residualLikelihood: "Likely" }, bases: { residualLikelihood: "Rare", residualRating: "Low", residualRatingOverrideReason: null } },
    ],
    creates: [{ key: "new-1", fields: { riskStatement: "Created" } }],
    controls: [
      { target: { kind: "risk", riskId: "risk-1" }, controlId: "control-1", fields: {}, bases: {} },
      { target: { kind: "new-row", newRowKey: "new-1" }, controlId: "control-2", fields: { controlStatus: "Implemented" }, bases: {} },
    ],
  });
});

test("parseRiskChangesBody: an empty body, or one naming only some arrays, parses with nothing to apply", () => {
  assert.deepEqual(parseRiskChangesBody({ updates: [], creates: [], controls: [] }, OPTIONS), { updates: [], creates: [], controls: [] });
  assert.deepEqual(parseRiskChangesBody({ updates: [{ riskId: "risk-1", fields: { riskCause: null } }] }, OPTIONS), {
    updates: [{ riskId: "risk-1", fields: { riskCause: null }, bases: {} }],
    creates: [],
    controls: [],
  });
});

test("parseRiskChangesBody: 1,001 entries, 51 controls on one row and 1,001 controls are RISK_CHANGES_TOO_LARGE", () => {
  for (const body of [
    { updates: updates(1001) },
    { updates: updates(600), creates: Array.from({ length: 401 }, (_, index) => ({ key: `k${index}`, fields: {} })) },
    { updates: updates(1), controls: Array.from({ length: 51 }, (_, index) => ({ riskId: "risk-0", controlId: `control-${index}` })) },
    { updates: updates(25), controls: Array.from({ length: 1001 }, (_, index) => ({ riskId: `risk-${index % 25}`, controlId: `control-${index}` })) },
  ]) {
    const error = refusal(body);
    assert.equal(error.status, 400);
    assert.equal(error.reason, "RISK_CHANGES_TOO_LARGE");
  }
  assert.doesNotThrow(() => parseRiskChangesBody({ updates: updates(1000) }, OPTIONS));
  assert.doesNotThrow(() => parseRiskChangesBody({ updates: updates(1), controls: Array.from({ length: 50 }, (_, index) => ({ riskId: "risk-0", controlId: `c${index}` })) }, OPTIONS));
});

test("parseRiskChangesBody: a duplicate riskId or key, or a key out of bounds, is RISK_CHANGES_INVALID with every cell", () => {
  const duplicate = refusal({ updates: [{ riskId: "risk-1", fields: {} }, { riskId: "risk-1", fields: {} }], creates: [{ key: "a", fields: {} }, { key: "a", fields: {} }] });
  assert.equal(duplicate.status, 400);
  assert.equal(duplicate.reason, "RISK_CHANGES_INVALID");
  assert.deepEqual(duplicate.cells, [
    { riskId: "risk-1", field: "riskId", reason: "VALUE_NOT_ALLOWED" },
    { newRowKey: "a", field: "key", reason: "VALUE_NOT_ALLOWED" },
  ]);
  const long = refusal({ creates: [{ key: "k".repeat(65), fields: {} }, { key: "", fields: {} }] });
  assert.equal(long.reason, "RISK_CHANGES_INVALID");
  assert.deepEqual(long.cells, [
    { newRowKey: "k".repeat(65), field: "key", reason: "VALUE_TOO_LONG" },
    { newRowKey: "", field: "key", reason: "VALUE_REQUIRED" },
  ]);
});

test("parseRiskChangesBody: a body of the wrong shape is 400 with no reason", () => {
  const shapes: unknown[] = [
    null,
    [],
    "body",
    { updates: [], extra: [] },
    { updates: {} },
    { updates: [{ riskId: "risk-1", fields: { notAField: "x" } }] },
    { updates: [{ riskId: "risk-1", fields: {}, bases: { notAField: "x" } }] },
    { updates: [{ riskId: "risk-1", fields: {}, other: 1 }] },
    { updates: [{ riskId: "", fields: {} }] },
    { updates: [{ riskId: "r".repeat(65), fields: {} }] },
    { updates: [{ riskId: 7, fields: {} }] },
    { updates: [{ riskId: "risk-1", fields: [] }] },
    { updates: [{ riskId: "risk-1" }] },
    { creates: [{ key: 1, fields: {} }] },
    { creates: [{ key: "a", fields: { riskStatement: "x" }, bases: {} }] },
    { creates: [{ key: "a", fields: {} }], controls: [{ riskId: "risk-1", newRowKey: "a", controlId: "control-1" }] },
    { controls: [{ controlId: "control-1" }] },
    { controls: [{ newRowKey: "missing", controlId: "control-1" }] },
    { controls: [{ riskId: "risk-1", controlId: "" }] },
    { controls: [{ riskId: "risk-1", controlId: "control-1", fields: { riskStatement: "x" } }] },
    { controls: [{ riskId: "risk-1", controlId: "control-1", bases: { notAField: 1 } }] },
  ];
  for (const body of shapes) {
    const error = refusal(body);
    assert.equal(error.status, 400, JSON.stringify(body));
    assert.equal(error.reason, null, JSON.stringify(body));
    assert.deepEqual(error.cells, [], JSON.stringify(body));
  }
});

test("parseRiskChangesBody: a base may name a field the row does not change (the record's rating and reason bases)", () => {
  assert.deepEqual(parseRiskChangesBody({ updates: [{ riskId: "risk-1", fields: { residualLikelihood: "Likely" }, bases: { residualRating: "Low" } }] }, OPTIONS).updates, [
    { riskId: "risk-1", fields: { residualLikelihood: "Likely" }, bases: { residualRating: "Low" } },
  ]);
});

test("the compare-and-set and body modules import nothing from Strapi or a service", () => {
  for (const file of ["compare-and-set.ts", "risk-changes-body.ts"]) {
    const source = readFileSync(path.resolve(__dirname, "../../../src/csrm/risk-table", file), "utf8");
    assert.doesNotMatch(source, /from\s+["']@strapi/);
    assert.doesNotMatch(source, /from\s+["'][^"']*\/api\//);
  }
});
