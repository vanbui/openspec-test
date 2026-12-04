import { assertFixtureGate } from "./gates";

export const scenarioNames = ["published-writing", "unpublished-advisory", "reset-writing", "approved-enrolment", "rejected-enrolment", "exam-link"] as const;
export type ScenarioName = typeof scenarioNames[number];
export type ScenarioStatus = "running" | "verified" | "blocked" | "partial" | "conflict" | "failed" | "issued-link-unrecoverable";
export type ScenarioReport = { scenario: ScenarioName; status: ScenarioStatus; code: string; ids?: string[] };
export type FixtureReport = { exitCode: 0 | 1; scenarios: ScenarioReport[] };

/** Reconstruct an allowlisted report instead of serializing service errors or rows. */
export function fixtureReport(records: readonly ScenarioReport[]): FixtureReport {
  assertFixtureGate();
  const scenarios = records.map(record => {
    if (!scenarioNames.includes(record.scenario)
      || !["running", "verified", "blocked", "partial", "conflict", "failed", "issued-link-unrecoverable"].includes(record.status)
      || !/^FIXTURE_[A-Z_]+$/.test(record.code)) throw new Error("FIXTURE_REPORT_INVALID");
    return { scenario: record.scenario, status: record.status, code: record.code,
      ...(record.ids ? { ids: record.ids.filter(id => /^[a-z0-9]{24}$/.test(id)) } : {}) };
  });
  return { exitCode: scenarios.length > 0 && scenarios.every(record => record.status === "verified") ? 0 : 1, scenarios };
}
