import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import type { ImportCell } from "../src/csrm/spreadsheets/import-file";
import {
  convertCell,
  PHASE19_VALUE_KINDS,
  VALUE_CONVERTERS,
  type ConvertedCell,
  type ConvertLookups,
  type ConvertSource,
  type ImportMode,
  type ImportValueColumn,
  type ImportValueKind,
  type LookupResult,
} from "../src/csrm/spreadsheets/value-convert";

/*
 * Phase 18 (D-19, D-23; 19 D-29; F-W5): the converters Phase 19's value-conversion module was built to take, for paste
 * and import: dates, the scales, people, records and controls, each through an injected lookup that never guesses. The
 * cases live in the parity fixture's `conversions`, which the web's paste mirror (18-13) reproduces. Phase 19's three
 * kinds convert exactly as before through an unparameterised ImportValueColumn, as its caller csv-import.ts names it.
 */

type Conversion = {
  name: string;
  column: ImportValueColumn<ImportValueKind>;
  raw: ImportCell;
  mode: ImportMode;
  /** Pilot amendment 16 (ruling E-3): where the cell came from; absent is a paste. */
  source?: ConvertSource;
  lookups: {
    people: Record<string, LookupResult>;
    records: Record<string, LookupResult>;
    controls: Record<string, LookupResult>;
  };
  expected: ConvertedCell;
};

const FIXTURE = path.resolve(__dirname, "../../../tests/fixtures/risk-table-parity.json");
const fixture = JSON.parse(readFileSync(FIXTURE, "utf8")) as { schemaVersion: number; conversions: Conversion[] };

function lookupsOf(tables: Conversion["lookups"]): ConvertLookups {
  const none: LookupResult = { kind: "none" };
  return {
    person: (name) => tables.people[name] ?? none,
    record: (kind, name) => tables.records[`${kind}|${name}`] ?? none,
    control: (number) => tables.controls[number] ?? none,
  };
}

test("the parity fixture holds at least 30 conversions", () => {
  assert.equal(fixture.schemaVersion, 1);
  assert.ok(fixture.conversions.length >= 30);
  const kinds = new Set(fixture.conversions.map((entry) => entry.column.kind));
  for (const kind of Object.keys(VALUE_CONVERTERS)) assert.ok(kinds.has(kind as ImportValueKind), `no conversion of kind ${kind}`);
});

for (const entry of fixture.conversions) {
  test(`convertCell: ${entry.name}`, () => {
    const result = convertCell(entry.raw, entry.column, { mode: entry.mode, lookups: lookupsOf(entry.lookups), ...(entry.source ? { source: entry.source } : {}) });
    assert.deepEqual(result, entry.expected);
  });
}

test("Phase 19's kinds convert as before through an unparameterised ImportValueColumn, with no lookups", () => {
  assert.deepEqual(PHASE19_VALUE_KINDS, ["text", "flag", "enum"]);
  const name: ImportValueColumn = { field: "name", label: "Name", kind: "text", required: true, maxLength: 10 };
  const flag: ImportValueColumn = { field: "internetFacing", label: "Internet facing", kind: "flag", required: true, maxLength: 5 };
  const environment: ImportValueColumn = { field: "environment", label: "Environment", kind: "enum", required: false, maxLength: 20, values: ["Production", "Non-production"] };
  // The narrow overload: a Phase 19 column's value is still a string or a boolean, as csv-import.ts stores it.
  const narrow: ConvertedCell<string | boolean> = convertCell("  text  ", name, { mode: "update" });
  assert.deepEqual(narrow, { kind: "value", value: "text" });
  assert.deepEqual(convertCell("Y", flag, { mode: "create" }), { kind: "value", value: true });
  assert.deepEqual(convertCell("production", environment, { mode: "update" }), { kind: "value", value: "Production" });
  assert.deepEqual(convertCell("#clear", environment, { mode: "update" }), { kind: "clear" });
  assert.deepEqual(convertCell(42, name, { mode: "update" }), { kind: "value", value: "42" });
});

test("a new kind converted without the lookup it needs is a caller defect, never a guess", () => {
  const person: ImportValueColumn<"person"> = { field: "riskOwner", label: "Risk owner", kind: "person", required: false, maxLength: 255 };
  const record: ImportValueColumn<"record"> = { field: "riskType", label: "Risk type", kind: "record", required: false, maxLength: 255 };
  const controls: ImportValueColumn<"controls"> = { field: "mitigationControls", label: "Mitigation controls", kind: "controls", required: false, maxLength: 65536 };
  assert.throws(() => convertCell("Jane Citizen", person, { mode: "update" }), /lookup/);
  assert.throws(() => convertCell("CTL-01", controls, { mode: "update", lookups: {} }), /lookup/);
  assert.throws(() => convertCell("Payroll", record, { mode: "update", lookups: { record: () => ({ kind: "none" }) } }), /record kind/);
  // A blank or a clear needs no lookup.
  assert.deepEqual(convertCell(null, person, { mode: "update" }), { kind: "blank" });
  assert.deepEqual(convertCell("#CLEAR", person, { mode: "update" }), { kind: "clear" });
});

test("a person lookup receives the cell's trimmed, unmarked text", () => {
  const person: ImportValueColumn<"person"> = { field: "riskOwner", label: "Risk owner", kind: "person", required: false, maxLength: 255 };
  const seen: string[] = [];
  const result = convertCell("  Jane Citizen ", person, { mode: "update", lookups: { person: (name) => { seen.push(name); return { kind: "match", id: "user-jane", label: name }; } } });
  assert.deepEqual(result, { kind: "value", value: "user-jane" });
  assert.deepEqual(seen, ["Jane Citizen"]);
});

test("the converters read the scales from risk-scale, keep no Date case and import nothing from Strapi", () => {
  const source = readFileSync(path.resolve(__dirname, "../../../src/csrm/spreadsheets/value-convert.ts"), "utf8");
  assert.match(source, /from\s+["']\.\.\/risk-scale["']/);
  assert.doesNotMatch(source, /instanceof Date/);
  assert.doesNotMatch(source, /from\s+["']@strapi/);
});

test("a linked record's messages name what the column links, never \"record\" (pilot amendment 16; ruling E-3)", () => {
  const riskType: ImportValueColumn<"record"> = { field: "riskType", label: "Risk type", kind: "record", required: false, maxLength: 255, recordKind: "risk-type" };
  const many: ConvertLookups = { record: () => ({ kind: "many" }) };
  const none: ConvertLookups = { record: () => ({ kind: "none" }) };
  assert.deepEqual(convertCell("Fraud", riskType, { mode: "update", lookups: none }), { kind: "issue", code: "RECORD_NOT_FOUND", message: "No risk type is called “Fraud”." });
  assert.deepEqual(convertCell("Fraud", riskType, { mode: "update", lookups: many, source: "paste" }), {
    kind: "issue", code: "RECORD_NOT_FOUND", message: "More than one risk type is called “Fraud”. Choose in the cell after pasting.",
  });
  assert.deepEqual(convertCell("Fraud", riskType, { mode: "update", lookups: many, source: "import" }), {
    kind: "issue", code: "RECORD_NOT_FOUND", message: "More than one risk type is called “Fraud”. Choose in the risk table after the import.",
  });
  for (const entry of fixture.conversions) {
    if (entry.expected.kind === "issue" && entry.expected.code === "RECORD_NOT_FOUND") assert.doesNotMatch(entry.expected.message, /\brecord\b/u, entry.name);
  }
});
