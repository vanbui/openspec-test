import assert from "node:assert/strict";
import test from "node:test";

import {
  RECORDS_REPORT_KEYS,
  REPORT_RECORDS_PAGE_SIZES,
  ReportNotFoundError,
  ReportRecordsQueryError,
  parseReportRecordsRequest,
} from "../src/api/csrm-analyst-insight/services/report-query";
import { EPISODE_STAGES, ROUND_MEASURES, ROUND_OUTCOME_FILTERS } from "../src/api/csrm-analyst-insight/services/cycle-times-repository";
import { REPORT_KEYS } from "../src/api/csrm-analyst-insight/services/report-definitions";

/*
 * Phase 21 (21-09; D-03 item 7; docs/contract-gaps/phase-21-stage-history.md "Drill-downs"): the drill-down's query is
 * closed and exact. Every parameter is one text value from its own list, given once; cycle-times takes exactly one of a
 * stage or a round measure, and the acceptance outcome only with the acceptance rounds. Anything else is one 400 with
 * REPORT_RECORDS_QUERY_INVALID, and a key with no drill-down is the read's 404.
 */

const PAGING = { period: 6, scope: {}, page: 1, pageSize: 25 };

function refused(query: unknown, label: string): void {
  assert.throws(
    () => parseReportRecordsRequest("cycle-times", query),
    (error: unknown) => error instanceof ReportRecordsQueryError
      && error.status === 400
      && error.reason === "REPORT_RECORDS_QUERY_INVALID"
      && error.message === "CSRM report records query is invalid.",
    label,
  );
}

test("cycle-times, risk-trend and ai-assistance have drill-downs, with the four page sizes", () => {
  // Phase 21 (21-11; D-14): risk-trend's trend points. Phase 21 (21-14; D-22): ai-assistance's runs.
  assert.deepEqual([...RECORDS_REPORT_KEYS], ["cycle-times", "risk-trend", "ai-assistance"]);
  assert.deepEqual([...REPORT_RECORDS_PAGE_SIZES], [5, 10, 25, 50]);
});

test("every stage but released, every measure and each acceptance outcome parse, with the paging defaults", () => {
  assert.deepEqual([...EPISODE_STAGES], ["intake", "questionnaire", "drafting", "response", "rework", "acceptance", "returned-to-draft"]);
  for (const stage of EPISODE_STAGES) {
    assert.deepEqual(parseReportRecordsRequest("cycle-times", { stage }), { key: "cycle-times", kind: "stage-episodes", stage, ...PAGING }, stage);
  }
  for (const measure of ROUND_MEASURES) {
    assert.deepEqual(parseReportRecordsRequest("cycle-times", { measure }), { key: "cycle-times", kind: "round-measure", measure, roundOutcome: null, ...PAGING }, measure);
  }
  for (const roundOutcome of ROUND_OUTCOME_FILTERS) {
    assert.deepEqual(parseReportRecordsRequest("cycle-times", { measure: "acceptance-rounds", roundOutcome }), {
      key: "cycle-times", kind: "round-measure", measure: "acceptance-rounds", roundOutcome, ...PAGING,
    }, roundOutcome);
  }
});

test("the period, the report's scope, the page and each page size parse once each", () => {
  assert.deepEqual(parseReportRecordsRequest("cycle-times", {
    stage: "drafting", period: "12", assessmentType: "none", division: " Retail Banking ", businessUnit: "Cards", page: "3", pageSize: "50",
  }), {
    key: "cycle-times", kind: "stage-episodes", stage: "drafting",
    period: 12, scope: { assessmentType: "none", division: "Retail Banking", businessUnit: "Cards" }, page: 3, pageSize: 50,
  });
  for (const size of REPORT_RECORDS_PAGE_SIZES) {
    assert.equal(parseReportRecordsRequest("cycle-times", { stage: "intake", pageSize: String(size) }).pageSize, size, String(size));
  }
  assert.equal(parseReportRecordsRequest("cycle-times", { stage: "intake", page: "1000000" }).page, 1_000_000);
});

test("every query outside the closed set is one 400 with REPORT_RECORDS_QUERY_INVALID", () => {
  const cases: ReadonlyArray<readonly [string, unknown]> = [
    ["released is not a stage with episodes", { stage: "released" }],
    ["an unknown stage", { stage: "triage" }],
    ["both a stage and a measure", { stage: "intake", measure: "response-rounds" }],
    ["neither a stage nor a measure", {}],
    ["neither, with only the paging", { period: "6", page: "1" }],
    ["an unknown measure", { measure: "days-in-review" }],
    ["roundOutcome with a stage", { stage: "intake", roundOutcome: "any" }],
    ["roundOutcome with another measure", { measure: "response-rounds", roundOutcome: "returned" }],
    ["roundOutcome alone", { roundOutcome: "returned" }],
    ["an unknown outcome", { measure: "acceptance-rounds", roundOutcome: "completed" }],
    ["a page size outside the four", { stage: "intake", pageSize: "20" }],
    ["page zero", { stage: "intake", page: "0" }],
    ["a page past the highest", { stage: "intake", page: "1000001" }],
    ["a fractional page", { stage: "intake", page: "1.5" }],
    ["a signed page", { stage: "intake", page: "+2" }],
    ["a repeated stage", { stage: ["intake", "rework"] }],
    ["a repeated measure", { measure: ["response-rounds", "response-rounds"] }],
    ["a repeated page", { stage: "intake", page: ["1", "2"] }],
    ["an operator object", { stage: { $eq: "intake" } }],
    ["a number for a text value", { stage: "intake", pageSize: 25 }],
    ["a period outside six and twelve", { stage: "intake", period: "3" }],
    ["a repeated period", { stage: "intake", period: ["6", "12"] }],
    ["an unknown type", { stage: "intake", assessmentType: "Programme" }],
    ["a blank division", { stage: "intake", division: "   " }],
    ["an unknown key", { stage: "intake", viewer: "1" }],
    ["a key of another drill-down", { stage: "intake", point: "2026-10" }],
    ["sort", { stage: "intake", sort: "durationDays:asc" }],
    ["a query that is not an object", "stage=intake"],
    ["no query at all", null],
  ];
  for (const [label, query] of cases) refused(query, label);
});

test("a report with no drill-down, or no report, is the read's 404 before the query is read", () => {
  for (const key of [...REPORT_KEYS.filter((key) => !(RECORDS_REPORT_KEYS as readonly string[]).includes(key)), "nonsense", "Cycle-Times", "Risk-Trend", "", undefined, ["cycle-times"]]) {
    assert.throws(() => parseReportRecordsRequest(key, { stage: "intake" }), ReportNotFoundError, JSON.stringify(key) ?? "undefined");
    assert.throws(() => parseReportRecordsRequest(key, { anything: "x" }), ReportNotFoundError, `${JSON.stringify(key) ?? "undefined"} with a bad query`);
  }
});

/* Phase 21 (21-11; D-14, D-26): a trend point is a month written YYYY-MM and a rating from the drill-down's vocabulary. */
test("a trend point parses with its rating, the period twelve by default, and refuses anything else", () => {
  assert.deepEqual(parseReportRecordsRequest("risk-trend", { point: "2026-03", rating: "High" }), {
    key: "risk-trend", kind: "trend-point", point: "2026-03", rating: "High", period: 12, scope: {}, page: 1, pageSize: 25,
  });
  assert.deepEqual(parseReportRecordsRequest("risk-trend", { point: "2026-03", rating: "not-rated", period: "6", division: "Retail", page: "2", pageSize: "5" }), {
    key: "risk-trend", kind: "trend-point", point: "2026-03", rating: "not-rated", period: 6, scope: { division: "Retail" }, page: 2, pageSize: 5,
  });
  for (const query of [
    {}, { point: "2026-03" }, { rating: "High" }, { point: "2026-3", rating: "High" }, { point: "2026-13", rating: "High" },
    { point: ["2026-03", "2026-04"], rating: "High" }, { point: "2026-03", rating: ["High", "Low"] }, { point: "2026-03", rating: "notRated" },
    { point: "2026-03", rating: "none" }, { point: "2026-03", rating: "High", stage: "intake" }, { point: "2026-03", rating: "High", period: "9" },
  ]) {
    assert.throws(() => parseReportRecordsRequest("risk-trend", query), ReportRecordsQueryError, JSON.stringify(query));
  }
  // cycle-times takes no point.
  assert.throws(() => parseReportRecordsRequest("cycle-times", { stage: "intake", point: "2026-03" }), ReportRecordsQueryError);
});

/* Phase 21 (21-14; D-22, D-26; T-21-C6): the AI runs' filters, each once, closed and exact; the defaults when absent. */
test("the AI runs parse their outcome, operation, provider and window with the defaults, the period six by default, and refuse anything else", () => {
  assert.deepEqual(parseReportRecordsRequest("ai-assistance", {}), {
    key: "ai-assistance", kind: "ai-runs", outcome: "failed-or-interrupted", operation: null, provider: null, window: "7d", ...PAGING,
  });
  assert.deepEqual(parseReportRecordsRequest("ai-assistance", { outcome: "any", operation: "assessment-draft", provider: "open.ai_1-x", window: "2026-09", period: "12", page: "2", pageSize: "5" }), {
    key: "ai-assistance", kind: "ai-runs", outcome: "any", operation: "assessment-draft", provider: "open.ai_1-x", window: "2026-09", period: 12, scope: {}, page: 2, pageSize: 5,
  });
  for (const outcome of ["failed", "interrupted", "completed", "confirmed", "edited", "dismissed-or-rejected", "lapsed", "still-proposed"]) {
    assert.equal((parseReportRecordsRequest("ai-assistance", { outcome, window: "period" }) as { outcome: string }).outcome, outcome, outcome);
  }
  for (const query of [
    { outcome: "running" }, { outcome: "Failed" }, { outcome: ["failed", "interrupted"] }, { outcome: { $eq: "failed" } },
    { operation: "unknown" }, { operation: "Assessment-draft" }, { provider: "a".repeat(201) }, { provider: "" },
    { provider: ["alpha", "beta"] }, { provider: { $eq: "alpha" } },
    { window: "7days" }, { window: "2026-13" }, { window: ["7d", "period"] }, { period: "9" }, { assessmentType: "Project" },
    { division: "Retail" }, { stage: "intake" }, { point: "2026-03", rating: "High" },
  ]) {
    assert.throws(() => parseReportRecordsRequest("ai-assistance", query), ReportRecordsQueryError, JSON.stringify(query));
  }
  // Phase 21 code review MD-03: any stored provider name, up to 200 characters, is taken exactly as given (a bound value).
  for (const provider of ["Azure OpenAI", "OpenAI", "ollama:llama3", "Alpha", "a".repeat(200)]) {
    assert.equal((parseReportRecordsRequest("ai-assistance", { provider }) as { provider: string | null }).provider, provider, provider);
  }
  // No other report takes the AI runs' filters.
  assert.throws(() => parseReportRecordsRequest("cycle-times", { stage: "intake", outcome: "failed" }), ReportRecordsQueryError);
  assert.throws(() => parseReportRecordsRequest("risk-trend", { point: "2026-03", rating: "High", window: "7d" }), ReportRecordsQueryError);
});
