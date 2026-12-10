import assert from "node:assert/strict";
import test from "node:test";

import { throughputMonths } from "../src/csrm/insights/report-math";
import { foldRiskAsAt, foldTrend } from "../src/csrm/insights/trend-as-at";
import type { TrendCandidate, TrendHistoryRow } from "../src/csrm/insights/trend-as-at";
import { utcDateToInstant } from "../src/csrm/insights/utc-date";

const TODAY = "2026-12-03";
/** The end of June 2026: the first instant of July, exclusive. */
const END_OF_JUNE = utcDateToInstant("2026-07-01");

function candidate(overrides: Partial<TrendCandidate> = {}): TrendCandidate {
  return {
    riskDocumentId: "risk-1",
    riskNumber: "RSK-0001",
    liveResidualRating: "High",
    approvalDate: new Date("2026-02-10T10:00:00.000Z"),
    closureDate: null,
    ...overrides,
  };
}

const changes = (...fields: Array<[string, unknown, unknown]>) => ({ schemaVersion: 1, fields: fields.map(([field, from, to]) => ({ field, from, to })) });

function row(kind: string, occurredAt: string, envelope: unknown, riskDocumentId = "risk-1"): TrendHistoryRow {
  return { riskDocumentId, kind, occurredAt: new Date(occurredAt), changes: envelope };
}

const closed = (at: string, day: string, risk = "risk-1") => row("risk-closed", at, changes(["closureDate", null, day], ["closureReason", null, "Accepted"]), risk);
const reopened = (at: string, day: string | null, risk = "risk-1") =>
  row("risk-reopened", at, day === null ? changes(["closureReason", "Accepted", null]) : changes(["closureDate", day, null], ["closureReason", "Accepted", null]), risk);
const reviewed = (at: string, from: unknown, to: unknown) => row("residual-reviewed", at, changes(["residualRating", from, to], ["residualRatingRationale", null, "Reviewed"]));

test("a risk counts only once released before the instant", () => {
  assert.deepEqual(foldRiskAsAt(candidate({ approvalDate: new Date("2026-07-15T00:00:00.000Z") }), [], END_OF_JUNE, TODAY), { counted: false });
  assert.deepEqual(foldRiskAsAt(candidate({ approvalDate: new Date("2026-07-01T00:00:00.000Z") }), [], END_OF_JUNE, TODAY), { counted: false }, "released at the instant is not before it");
  assert.deepEqual(foldRiskAsAt(candidate({ approvalDate: new Date("2026-06-30T23:59:59.999Z") }), [], END_OF_JUNE, TODAY), { counted: true, rating: "High" });
  assert.deepEqual(foldRiskAsAt(candidate(), [], END_OF_JUNE, TODAY), { counted: true, rating: "High" }, "no closure: the live rating");
});

test("closure and reopen rows decide whether the risk is closed then", () => {
  assert.deepEqual(foldRiskAsAt(candidate(), [closed("2026-05-10T09:00:00.000Z", "2026-05-10")], END_OF_JUNE, TODAY), { counted: false });
  assert.deepEqual(
    foldRiskAsAt(candidate(), [closed("2026-05-10T09:00:00.000Z", "2026-05-10"), reopened("2026-06-20T09:00:00.000Z", "2026-05-10")], END_OF_JUNE, TODAY),
    { counted: true, rating: "High" },
    "reopened before the instant counts again",
  );
  assert.deepEqual(
    foldRiskAsAt(candidate({ closureDate: "2026-05-10" }), [closed("2026-05-10T09:00:00.000Z", "2026-05-10"), reopened("2026-06-20T09:00:00.000Z", "2026-05-10"), closed("2026-08-02T09:00:00.000Z", "2026-08-02")], END_OF_JUNE, TODAY),
    { counted: true, rating: "High" },
    "a later closure does not reach back",
  );
  assert.deepEqual(foldRiskAsAt(candidate(), [reopened("2026-08-01T09:00:00.000Z", "2026-06-15")], END_OF_JUNE, TODAY), { counted: false }, "closed from a day before the instant, reopened after it");
  assert.deepEqual(foldRiskAsAt(candidate(), [reopened("2026-08-01T09:00:00.000Z", "2026-07-10")], END_OF_JUNE, TODAY), { counted: true, rating: "High" }, "closed only after the instant");
  assert.deepEqual(foldRiskAsAt(candidate(), [reopened("2026-08-01T09:00:00.000Z", null)], END_OF_JUNE, TODAY), { counted: false }, "a reopening with no closure day: closed before it");
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2026-06-01" }), [closed("2026-08-02T09:00:00.000Z", "2026-08-02")], END_OF_JUNE, TODAY), { counted: true, rating: "High" }, "a first later closure means open at the instant");
});

/*
 * Phase 21 code review LW-03: a closure written without a row after the latest reopen (a legacy or import path) still
 * closes the risk from its UTC day, as the live register reads it; before that day the risk is open, and a reopen
 * followed by a recorded closure row is read from the rows alone.
 */
test("a closure date set after the latest reopen, with no row, closes the risk from its day (LW-03)", () => {
  const rows = [closed("2026-05-10T09:00:00.000Z", "2026-05-10"), reopened("2026-06-20T09:00:00.000Z", "2026-05-10")];
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2026-06-25" }), rows, END_OF_JUNE, TODAY), { counted: false }, "closed on 25 June, after the reopen");
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2026-06-25" }), rows, utcDateToInstant("2026-06-23"), TODAY), { counted: true, rating: "High" }, "open between the reopen and the closure day");
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2026-06-20" }), rows, END_OF_JUNE, TODAY), { counted: false }, "closed again on the reopen's own day");
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2027-01-10" }), rows, utcDateToInstant("2026-12-04"), TODAY), { counted: false }, "a future closure counts from today, as the register reads it now");
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2027-01-10" }), rows, END_OF_JUNE, TODAY), { counted: true, rating: "High" }, "open before today");
  assert.deepEqual(foldRiskAsAt(candidate(), rows, END_OF_JUNE, TODAY), { counted: true, rating: "High" }, "no closure date: open after the reopen");
});

test("a closure with no row counts from its UTC day, a future one from today", () => {
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2026-06-30" }), [], END_OF_JUNE, TODAY), { counted: false }, "the month's last day");
  assert.deepEqual(foldRiskAsAt(candidate({ closureDate: "2026-07-01" }), [], END_OF_JUNE, TODAY), { counted: true, rating: "High" });
  const future = candidate({ closureDate: "2027-03-01" });
  assert.deepEqual(foldRiskAsAt(future, [], END_OF_JUNE, TODAY), { counted: true, rating: "High" }, "open before today");
  assert.deepEqual(foldRiskAsAt(future, [], utcDateToInstant("2026-12-04"), TODAY), { counted: false }, "at now it equals the register's live closure");
  assert.deepEqual(foldRiskAsAt(future, [], utcDateToInstant("2026-12-03"), TODAY), { counted: true, rating: "High" }, "today's midnight is not after today");
});

test("the rating then: the latest review's to, else the first later review's from, else live", () => {
  const rows = [
    reviewed("2026-03-10T09:00:00.000Z", "High", "Moderate"),
    row("residual-reviewed", "2026-06-01T09:00:00.000Z", changes(["residualRatingRationale", "Reviewed", "Reviewed again"])),
    reviewed("2026-09-05T09:00:00.000Z", "Moderate", "Low"),
  ];
  const risk = candidate({ liveResidualRating: "Low" });
  assert.deepEqual(foldRiskAsAt(risk, rows, END_OF_JUNE, TODAY), { counted: true, rating: "Moderate" }, "the March review; June's left the rating");
  assert.deepEqual(foldRiskAsAt(risk, rows, utcDateToInstant("2026-03-01"), TODAY), { counted: true, rating: "High" }, "before any review: the first later review's from");
  assert.deepEqual(foldRiskAsAt(risk, rows, utcDateToInstant("2026-12-01"), TODAY), { counted: true, rating: "Low" });
  assert.deepEqual(foldRiskAsAt(candidate({ liveResidualRating: null }), [], END_OF_JUNE, TODAY), { counted: true, rating: "notRated" });
  assert.deepEqual(foldRiskAsAt(candidate({ liveResidualRating: "Severe" }), [], END_OF_JUNE, TODAY), { counted: true, rating: "notRated" }, "off the ladder");
  assert.deepEqual(foldRiskAsAt(risk, [reviewed("2026-04-01T09:00:00.000Z", "High", null)], END_OF_JUNE, TODAY), { counted: true, rating: "notRated" });
  assert.deepEqual(foldRiskAsAt(risk, [reviewed("2026-04-01T09:00:00.000Z", "High", "Critical")], END_OF_JUNE, TODAY), { counted: true, rating: "Critical" });
});

test("rows of other kinds and other risks are not read; a malformed row the fold reads makes it unable to say", () => {
  assert.deepEqual(
    foldRiskAsAt(candidate(), [row("progress-set", "2026-04-01T09:00:00.000Z", { broken: true }), closed("2026-04-01T09:00:00.000Z", "2026-04-01", "risk-2")], END_OF_JUNE, TODAY),
    { counted: true, rating: "High" },
  );
  assert.equal(foldRiskAsAt(candidate(), [row("residual-reviewed", "2026-04-01T09:00:00.000Z", { schemaVersion: 2, fields: [] })], END_OF_JUNE, TODAY), null);
  assert.equal(foldRiskAsAt(candidate(), [row("risk-closed", "2026-04-01T09:00:00.000Z", "not an envelope")], END_OF_JUNE, TODAY), null);
  assert.equal(foldRiskAsAt(candidate(), [row("risk-reopened", "2026-08-01T09:00:00.000Z", changes(["closureDate", "last spring", null]))], END_OF_JUNE, TODAY), null);
  assert.equal(foldRiskAsAt(candidate(), [row("risk-closed", "not a date", changes(["closureDate", null, "2026-04-01"]))], END_OF_JUNE, TODAY), null);
  assert.equal(foldRiskAsAt(candidate({ approvalDate: new Date(Number.NaN) }), [], END_OF_JUNE, TODAY), null);
  assert.equal(foldRiskAsAt(candidate({ closureDate: "2026-02-30" }), [], END_OF_JUNE, TODAY), null);
  assert.throws(() => foldRiskAsAt(candidate(), [], new Date(Number.NaN), TODAY), RangeError);
  assert.throws(() => foldRiskAsAt(candidate(), [], END_OF_JUNE, "2026-12-03T00:00:00Z"), RangeError);
});

test("foldTrend returns one point per complete month, oldest first", () => {
  const months = throughputMonths(TODAY, 13);
  const candidates = [
    candidate({ riskDocumentId: "risk-1", liveResidualRating: "Low", approvalDate: new Date("2026-02-10T10:00:00.000Z") }),
    candidate({ riskDocumentId: "risk-2", liveResidualRating: "Critical", approvalDate: new Date("2025-11-20T10:00:00.000Z"), closureDate: null }),
    candidate({ riskDocumentId: "risk-3", liveResidualRating: null, approvalDate: new Date("2026-10-31T23:00:00.000Z") }),
  ];
  const rowsByRisk = new Map<string, TrendHistoryRow[]>([
    ["risk-1", [reviewed("2026-03-10T09:00:00.000Z", "High", "Moderate"), reviewed("2026-09-05T09:00:00.000Z", "Moderate", "Low")]],
    ["risk-2", [reopened("2026-06-02T09:00:00.000Z", "2026-04-15", "risk-2"), closed("2026-04-15T09:00:00.000Z", "2026-04-15", "risk-2")]],
  ]);
  const fold = foldTrend(candidates, rowsByRisk, months, TODAY);
  assert.equal(fold.available, true);
  if (!fold.available) return;
  assert.deepEqual(fold.points.map(({ monthStart }) => monthStart), [
    "2025-12-01", "2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01", "2026-05-01",
    "2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01",
  ]);
  const byMonth = new Map(fold.points.map(({ monthStart, counts }) => [monthStart, counts]));
  assert.deepEqual(byMonth.get("2025-12-01"), { Critical: 1, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 1 });
  assert.deepEqual(byMonth.get("2026-02-01"), { Critical: 1, High: 1, Moderate: 0, Low: 0, notRated: 0, total: 2 }, "risk-1 released in February at its first review's from");
  assert.deepEqual(byMonth.get("2026-03-01"), { Critical: 1, High: 0, Moderate: 1, Low: 0, notRated: 0, total: 2 });
  assert.deepEqual(byMonth.get("2026-04-01"), { Critical: 0, High: 0, Moderate: 1, Low: 0, notRated: 0, total: 1 }, "risk-2 closed in April");
  assert.deepEqual(byMonth.get("2026-06-01"), { Critical: 1, High: 0, Moderate: 1, Low: 0, notRated: 0, total: 2 }, "risk-2 reopened in June");
  assert.deepEqual(byMonth.get("2026-09-01"), { Critical: 1, High: 0, Moderate: 0, Low: 1, notRated: 0, total: 2 });
  assert.deepEqual(byMonth.get("2026-10-01"), { Critical: 1, High: 0, Moderate: 0, Low: 1, notRated: 1, total: 3 }, "risk-3 released on 31 October");
  assert.deepEqual(foldTrend([], new Map(), throughputMonths(TODAY, 12), TODAY), {
    available: true,
    points: throughputMonths(TODAY, 12).filter(({ partial }) => !partial).map(({ monthStart }) => ({ monthStart, counts: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 } })),
  }, "the partial month is the caller's live point");
});

test("one malformed changes value makes the whole trend Not available", () => {
  const months = throughputMonths(TODAY, 13);
  const candidates = [candidate({ riskDocumentId: "risk-1" }), candidate({ riskDocumentId: "risk-2" })];
  const rowsByRisk = new Map<string, TrendHistoryRow[]>([
    ["risk-1", [reviewed("2026-03-10T09:00:00.000Z", "High", "Moderate")]],
    ["risk-2", [row("residual-reviewed", "2026-11-30T09:00:00.000Z", { schemaVersion: 1, fields: [{ field: "residualRating", from: "High" }] }, "risk-2")]],
  ]);
  assert.deepEqual(foldTrend(candidates, rowsByRisk, months, TODAY), { available: false });
});
