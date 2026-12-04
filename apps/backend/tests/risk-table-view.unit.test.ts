import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  applyRiskTableView,
  OFF_SCALE_TAG,
  parseRiskTableViewDefinition,
  RISK_TABLE_FILTER_KINDS,
  RISK_TABLE_VIEW_KEYS,
  RISK_TABLE_VIEW_MAX_BYTES,
  RISK_TABLE_VIEW_SCHEMA_VERSION,
  serialiseRiskTableViewDefinition,
  type RiskTableRow,
  type RiskTableViewDefinition,
} from "../src/csrm/risk-table/risk-table-view";

/*
 * Phase 18 (D-08, D-09; docs/contract-gaps/phase-18-saved-views.md "The View Definition"): one filter-and-sort
 * definition, which the export uses here and the web's mirror (18-12) reproduces from the same fixture's `rows` and
 * `views` (the 19 D-29 pattern), and the fail-safe reading of a stored view definition.
 */

type ViewCase = {
  name: string;
  definition: RiskTableViewDefinition;
  search: string;
  show: "active" | "withdrawn";
  expectedOrder: string[];
};

const FIXTURE = path.resolve(__dirname, "../../../tests/fixtures/risk-table-parity.json");
const fixture = JSON.parse(readFileSync(FIXTURE, "utf8")) as { schemaVersion: number; rows: RiskTableRow[]; views: ViewCase[] };
const OFFERED = ["riskStatement", "riskCause", "residualLikelihood", "residualRating", "targetDate", "riskOwner", "mitigationControls", "treatmentStatus"];

test("the vocabulary is pinned", () => {
  assert.equal(RISK_TABLE_VIEW_SCHEMA_VERSION, 1);
  // Phase 20 (20-10; D-23): the Risk register's views join the closed vocabulary.
  assert.deepEqual(RISK_TABLE_VIEW_KEYS, ["assessment-risks", "risk-register"]);
  assert.deepEqual(RISK_TABLE_FILTER_KINDS, ["contains", "oneOf", "dateRange", "isEmpty", "present"]);
  assert.equal(OFF_SCALE_TAG, "__off_scale__");
  assert.equal(RISK_TABLE_VIEW_MAX_BYTES, 16_384);
});

test("the parity fixture holds the minimum rows and views", () => {
  assert.equal(fixture.schemaVersion, 1);
  assert.ok(fixture.rows.length >= 12);
  assert.ok(fixture.views.length >= 12);
  assert.ok(fixture.rows.some((row) => row.withdrawn));
  assert.ok(fixture.rows.some((row) => Object.values(row.values).every((cell) => cell.text === null)));
});

for (const view of fixture.views) {
  test(`applyRiskTableView: ${view.name}`, () => {
    const definition = parseRiskTableViewDefinition(view.definition, { offeredKeys: OFFERED });
    assert.deepEqual(definition, view.definition, "the fixture's definition parses to itself");
    const rows = applyRiskTableView(fixture.rows, { definition, search: view.search, show: view.show });
    assert.deepEqual(rows.map((row) => row.id), view.expectedOrder);
  });
}

test("applyRiskTableView never changes its input and reads no view as no filter or sort", () => {
  const before = JSON.stringify(fixture.rows);
  const rows = applyRiskTableView(fixture.rows, { definition: null, search: "", show: "active" });
  assert.equal(JSON.stringify(fixture.rows), before);
  assert.deepEqual(rows.map((row) => row.id), ["r01", "r02", "r03", "r04", "r05", "r07", "r08", "r09", "r11", "r12", "new-1"]);
});

test("the module uses no locale comparison and imports nothing from Strapi", () => {
  const source = readFileSync(path.resolve(__dirname, "../../../src/csrm/risk-table/risk-table-view.ts"), "utf8");
  const code = source.split("\n").filter((line) => !/^\s*(\/\/|\*)/.test(line)).join("\n");
  assert.doesNotMatch(code, /localeCompare|Intl\.Collator|toLocaleLowerCase|toLocaleUpperCase/);
  assert.doesNotMatch(source, /from\s+["']@strapi/);
});

const BASE: RiskTableViewDefinition = {
  schemaVersion: 1,
  columns: [{ key: "riskStatement", width: 240 }, { key: "residualRating" }],
  sort: [{ key: "residualRating", direction: "desc" }],
  filters: [{ key: "riskOwner", kind: "isEmpty" }],
};

test("parseRiskTableViewDefinition drops a column not offered and an unknown filter kind, and keeps the rest", () => {
  const parsed = parseRiskTableViewDefinition({
    ...BASE,
    columns: [...BASE.columns, { key: "retiredColumn" }],
    filters: [...BASE.filters, { key: "riskStatement", kind: "regex", value: ".*" }, { key: "retiredColumn", kind: "isEmpty" }],
    sort: [...BASE.sort, { key: "retiredColumn", direction: "asc" }],
  }, { offeredKeys: OFFERED });
  assert.deepEqual(parsed, BASE);
});

test("parseRiskTableViewDefinition reads an unknown version, a non-object or an unreadable definition as no view", () => {
  for (const raw of [
    { ...BASE, schemaVersion: 2 },
    { ...BASE, schemaVersion: "1" },
    { columns: BASE.columns, sort: [], filters: [] },
    null,
    undefined,
    [],
    "view",
    42,
    { ...BASE, columns: "riskStatement" },
    { ...BASE, sort: {} },
    { ...BASE, filters: null },
    { ...BASE, columns: [{ key: "retiredColumn" }] },
  ]) {
    assert.equal(parseRiskTableViewDefinition(raw, { offeredKeys: OFFERED }), null, JSON.stringify(raw));
  }
});

test("parseRiskTableViewDefinition: 16,384 serialised bytes read, 16,385 are no view", () => {
  const padded = (bytes: number) => {
    const raw = { ...BASE, note: "" };
    const size = new TextEncoder().encode(JSON.stringify(raw)).length;
    return { ...BASE, note: "é".repeat(Math.floor((bytes - size) / 2)) + "x".repeat((bytes - size) % 2) };
  };
  const atLimit = padded(16_384);
  const overLimit = padded(16_385);
  assert.equal(new TextEncoder().encode(JSON.stringify(atLimit)).length, 16_384);
  assert.equal(new TextEncoder().encode(JSON.stringify(overLimit)).length, 16_385);
  assert.deepEqual(parseRiskTableViewDefinition(atLimit, { offeredKeys: OFFERED }), BASE);
  assert.equal(parseRiskTableViewDefinition(overLimit, { offeredKeys: OFFERED }), null);
});

test("parseRiskTableViewDefinition drops out-of-bound entries and keeps the rest", () => {
  const parsed = parseRiskTableViewDefinition({
    schemaVersion: 1,
    columns: [
      { key: "riskStatement", width: 95 },
      { key: "riskCause", width: 96 },
      { key: "riskOwner", width: 448 },
      { key: "targetDate", width: 449 },
      { key: "treatmentStatus", width: 120.5 },
      { key: "riskStatement" },
      "residualRating",
    ],
    sort: [
      { key: "riskOwner", direction: "up" },
      { key: "riskCause", direction: "asc" },
      { key: "riskCause", direction: "desc" },
      { key: "targetDate", direction: "desc" },
      { key: "riskStatement", direction: "asc" },
      { key: "treatmentStatus", direction: "asc" },
    ],
    filters: [
      { key: "riskStatement", kind: "contains", value: "x".repeat(201) },
      { key: "riskStatement", kind: "contains", value: "" },
      { key: "riskCause", kind: "contains", value: "y".repeat(200) },
      { key: "treatmentStatus", kind: "oneOf", value: [] },
      { key: "treatmentStatus", kind: "oneOf", value: Array.from({ length: 51 }, (_, index) => `v${index}`) },
      { key: "treatmentStatus", kind: "oneOf", value: ["Overdue", 3] },
      { key: "residualRating", kind: "oneOf", value: ["High", OFF_SCALE_TAG] },
      { key: "targetDate", kind: "dateRange", value: {} },
      { key: "targetDate", kind: "dateRange", value: { from: "2026-02-30" } },
      { key: "targetDate", kind: "dateRange", value: { from: "30/11/2026" } },
      { key: "targetDate", kind: "dateRange", value: { to: "2026-11-30", from: "2026-11-01" } },
      { key: "riskOwner", kind: "isEmpty", value: "ignored" },
      { key: "mitigationControls", kind: "present" },
    ],
  }, { offeredKeys: OFFERED });
  assert.deepEqual(parsed, {
    schemaVersion: 1,
    columns: [{ key: "riskStatement" }, { key: "riskCause", width: 96 }, { key: "riskOwner", width: 448 }, { key: "targetDate" }, { key: "treatmentStatus" }],
    sort: [{ key: "riskCause", direction: "asc" }, { key: "targetDate", direction: "desc" }, { key: "riskStatement", direction: "asc" }],
    filters: [
      { key: "riskCause", kind: "contains", value: "y".repeat(200) },
      { key: "residualRating", kind: "oneOf", value: ["High", OFF_SCALE_TAG] },
      { key: "targetDate", kind: "dateRange", value: { from: "2026-11-01", to: "2026-11-30" } },
      { key: "riskOwner", kind: "isEmpty" },
      { key: "mitigationControls", kind: "present" },
    ],
  });
});

test("parseRiskTableViewDefinition keeps at most 60 columns and 30 filters", () => {
  const keys = Array.from({ length: 70 }, (_, index) => `column${index}`);
  const parsed = parseRiskTableViewDefinition({
    schemaVersion: 1,
    columns: keys.map((key) => ({ key })),
    sort: [],
    filters: keys.slice(0, 35).map((key) => ({ key, kind: "isEmpty" })),
  }, { offeredKeys: keys });
  assert.ok(parsed);
  assert.equal(parsed.columns.length, 60);
  assert.equal(parsed.filters.length, 30);
});

test("serialiseRiskTableViewDefinition writes the canonical form, which parses to itself", () => {
  const scrambled = {
    filters: [{ value: { to: "2026-11-30", from: "2026-11-01" }, kind: "dateRange", key: "targetDate" }],
    sort: [{ direction: "asc", key: "riskOwner" }],
    columns: [{ width: 200, key: "riskStatement" }],
    schemaVersion: 1,
  };
  const parsed = parseRiskTableViewDefinition(scrambled, { offeredKeys: OFFERED });
  assert.ok(parsed);
  const text = serialiseRiskTableViewDefinition(parsed);
  assert.equal(text, '{"schemaVersion":1,"columns":[{"key":"riskStatement","width":200}],"sort":[{"key":"riskOwner","direction":"asc"}],"filters":[{"key":"targetDate","kind":"dateRange","value":{"from":"2026-11-01","to":"2026-11-30"}}]}');
  assert.deepEqual(parseRiskTableViewDefinition(JSON.parse(text), { offeredKeys: OFFERED }), parsed);
  assert.equal(serialiseRiskTableViewDefinition(parseRiskTableViewDefinition(JSON.parse(text), { offeredKeys: OFFERED }) as RiskTableViewDefinition), text);
});
