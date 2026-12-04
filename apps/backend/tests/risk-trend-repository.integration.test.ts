import assert from "node:assert/strict";
import test, { after, before } from "node:test";

import { foldRiskAsAt, type TrendCandidate, type TrendHistoryRow } from "../src/csrm/insights/trend-as-at";
import {
  createInsightAssessment,
  createInsightHistoryRow,
  createInsightRequest,
  createInsightRisk,
  historyChanges,
  injectedToday,
  mountedModule,
} from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (21-06; D-13, D-14, D-25, D-26; 21-RESEARCH R6, Pitfall 5; F-W12): open released Risks by residual rating
 * at each month end, over a year of releases, reviews, closures with and without a row, a reopen and an analyst's
 * future-dated closure, read with an injected today. The current point is the Risk Register's live count, which the
 * fold at now equals; every past point's records total the point and list no withdrawn Risk. The fixtures live in a
 * division of their own, read as the report's scope (Phase 20 D-22).
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type RiskTrendModule = typeof import("../src/api/csrm-analyst-insight/services/risk-trend-repository");

/** Wednesday 18 November 2026: twelve months run from December 2025, November 2026 the partial one. */
const clock = injectedToday("2026-11-18");
const DIVISION = "RT trend";
const at = (date: string, hours = 0): Date => new Date(Date.parse(`${date}T00:00:00.000Z`) + hours * 3_600_000);

type RiskSpec = { key: string; assessment: string; rating: string; closureDate?: string; withdrawnAt?: Date };
const risks = new Map<string, string>();
const candidates: TrendCandidate[] = [];
const historyRows: TrendHistoryRow[] = [];

function repository(harness: AuthorizationHttpHarness, options?: { riskCap?: number }) {
  return harness.withBackendFixture(async (backend) => mountedModule<RiskTrendModule>("api/csrm-analyst-insight/services/risk-trend-repository.js")
    .createRiskTrendRepository(backend, options));
}

async function seedAssessment(harness: AuthorizationHttpHarness, key: string, input: { type: "Project" | "BAU"; releasedAt?: Date; division?: string }): Promise<string> {
  const requestId = await createInsightRequest(harness, {
    number: `REQ-RT-${key}`,
    status: input.releasedAt ? "approved" : "under-review",
    assessmentType: input.type,
    division: input.division ?? DIVISION,
  });
  return createInsightAssessment(harness, { requestDocumentId: requestId, number: `ASM-RT-${key}`, ...(input.releasedAt ? { releasedAt: input.releasedAt } : {}) });
}

async function seedRisk(harness: AuthorizationHttpHarness, spec: RiskSpec, releasedAt: Date | null): Promise<void> {
  const riskId = await createInsightRisk(harness, {
    assessmentDocumentId: spec.assessment,
    number: `RSK-RT-${spec.key}`,
    residualRating: spec.rating,
    closureDate: spec.closureDate ?? null,
    withdrawnAt: spec.withdrawnAt ?? null,
  });
  risks.set(spec.key, riskId);
  if (releasedAt && !spec.withdrawnAt) {
    candidates.push({ riskDocumentId: riskId, riskNumber: `RSK-RT-${spec.key}`, liveResidualRating: spec.rating, approvalDate: releasedAt, closureDate: spec.closureDate ?? null });
  }
}

async function seedHistory(harness: AuthorizationHttpHarness, key: string, kind: string, occurredAt: Date, fields: ReadonlyArray<{ field: string; from: unknown; to: unknown }>): Promise<void> {
  const riskDocumentId = risks.get(key) as string;
  const changes = historyChanges(fields);
  await createInsightHistoryRow(harness, { riskDocumentId, kind, occurredAt, changes });
  historyRows.push({ riskDocumentId, kind, occurredAt, changes });
}

before(async () => {
  const harness = await harnessPromise;
  const a1Released = at("2026-01-15", 10);
  const a2Released = at("2026-09-10", 10);
  const a4Released = at("2026-02-03", 10);
  const a1 = await seedAssessment(harness, "A1", { type: "Project", releasedAt: a1Released });
  const a2 = await seedAssessment(harness, "A2", { type: "Project", releasedAt: a2Released });
  const a3 = await seedAssessment(harness, "A3", { type: "Project" });
  const a4 = await seedAssessment(harness, "A4", { type: "BAU", releasedAt: a4Released });
  await seedRisk(harness, { key: "K1", assessment: a1, rating: "High" }, a1Released);
  await seedRisk(harness, { key: "K2", assessment: a1, rating: "Moderate" }, a1Released);
  await seedRisk(harness, { key: "K3", assessment: a1, rating: "Low", closureDate: "2026-06-05" }, a1Released);
  await seedRisk(harness, { key: "K4", assessment: a1, rating: "Critical", closureDate: "2026-08-20" }, a1Released);
  await seedRisk(harness, { key: "K5", assessment: a1, rating: "Moderate" }, a1Released);
  await seedRisk(harness, { key: "K6", assessment: a1, rating: "High", closureDate: "2026-12-31" }, a1Released);
  await seedRisk(harness, { key: "K7", assessment: a2, rating: "Low" }, a2Released);
  // Withdrawn before its release: in no month and no list (F-W12).
  await seedRisk(harness, { key: "K8", assessment: a1, rating: "High", withdrawnAt: at("2026-01-10") }, a1Released);
  // Under assessment: never counted.
  await seedRisk(harness, { key: "K9", assessment: a3, rating: "High" }, null);
  await seedRisk(harness, { key: "K10", assessment: a4, rating: "High" }, a4Released);
  // A residual review (High to Moderate), a closure with its row, and a closure then a reopening.
  await seedHistory(harness, "K2", "residual-reviewed", at("2026-04-10", 9), [{ field: "residualRating", from: "High", to: "Moderate" }]);
  await seedHistory(harness, "K3", "risk-closed", at("2026-06-05", 9), [{ field: "closureDate", from: null, to: "2026-06-05" }]);
  await seedHistory(harness, "K5", "risk-closed", at("2026-03-03", 9), [{ field: "closureDate", from: null, to: "2026-03-03" }]);
  await seedHistory(harness, "K5", "risk-reopened", at("2026-07-07", 9), [{ field: "closureDate", from: "2026-03-03", to: null }]);
});

const counts = (Critical: number, High: number, Moderate: number, Low: number) => ({ Critical, High, Moderate, Low, notRated: 0, total: Critical + High + Moderate + Low });

test("each complete month's point is exact and the current point is the register's live count, which the fold at now equals", async () => {
  const harness = await harnessPromise;
  const trend = await (await repository(harness)).riskTrend({ today: clock.today, period: 12, scope: { division: DIVISION } });
  assert.equal(trend.available, true, "THE_TREND_IS_NOT_AVAILABLE");
  if (!trend.available) return;
  assert.deepEqual(trend.months.map((month) => [month.monthStart, month.partial, month.counts]), [
    ["2025-12-01", false, counts(0, 0, 0, 0)],
    ["2026-01-01", false, counts(1, 3, 1, 1)],
    ["2026-02-01", false, counts(1, 4, 1, 1)],
    ["2026-03-01", false, counts(1, 4, 0, 1)],
    ["2026-04-01", false, counts(1, 3, 1, 1)],
    ["2026-05-01", false, counts(1, 3, 1, 1)],
    ["2026-06-01", false, counts(1, 3, 1, 0)],
    ["2026-07-01", false, counts(1, 3, 2, 0)],
    ["2026-08-01", false, counts(0, 3, 2, 0)],
    ["2026-09-01", false, counts(0, 3, 2, 1)],
    ["2026-10-01", false, counts(0, 3, 2, 1)],
    ["2026-11-01", true, counts(0, 2, 2, 1)],
  ], "TREND_MONTHS");
  // The oracle: the fold at now, over the same candidates and rows, equals the live point per rating.
  const now = clock.instant(1);
  const folded = counts(0, 0, 0, 0);
  for (const candidate of candidates) {
    const asAt = foldRiskAsAt(candidate, historyRows.filter((row) => row.riskDocumentId === candidate.riskDocumentId), now, clock.today);
    assert.ok(asAt, `UNREADABLE_${candidate.riskNumber}`);
    if (!asAt.counted) continue;
    folded[asAt.rating] += 1;
    folded.total += 1;
  }
  assert.deepEqual(trend.months[11].counts, folded, "THE_FOLD_AT_NOW_IS_NOT_THE_LIVE_COUNT");
});

test("every past point's records total the point, with the rating then and now, and list no withdrawn Risk", async () => {
  const harness = await harnessPromise;
  const repo = await repository(harness);
  const scope = { division: DIVISION };
  const trend = await repo.riskTrend({ today: clock.today, period: 12, scope });
  assert.ok(trend.available);
  if (!trend.available) return;
  for (const month of trend.months.filter((candidate) => !candidate.partial)) {
    for (const rating of ["Critical", "High", "Moderate", "Low", "notRated"] as const) {
      const records = await repo.trendPointRecords({ today: clock.today, period: 12, scope, point: month.monthStart.slice(0, 7), rating });
      assert.equal(records.figure.available, true);
      assert.equal(records.rows.length, month.counts[rating], `RECORDS_${month.monthStart}_${rating}`);
      for (const row of records.rows) {
        assert.equal(row.withdrawn, false, "A_WITHDRAWN_ROW_IS_LISTED");
        assert.notEqual(row.riskNumber, "RSK-RT-K8", "THE_WITHDRAWN_RISK_IS_LISTED");
        assert.notEqual(row.riskNumber, "RSK-RT-K9", "A_RISK_UNDER_ASSESSMENT_IS_LISTED");
        assert.equal(row.ratingThen, rating);
      }
    }
  }
  const march = await repo.trendPointRecords({ today: clock.today, period: 12, scope, point: "2026-03", rating: "High" });
  assert.deepEqual(march.rows.map((row) => [row.riskNumber, row.ratingThen, row.ratingNow, row.closed]), [
    ["RSK-RT-K1", "High", "High", false],
    ["RSK-RT-K10", "High", "High", false],
    ["RSK-RT-K2", "High", "Moderate", false],
    ["RSK-RT-K6", "High", "High", true],
  ], "MARCH_HIGH_RECORDS");
  assert.deepEqual(march.figure, { available: true, monthStart: "2026-03-01", rating: "High", count: 4 }, "MARCH_HIGH_FIGURE");
  await assert.rejects(() => repo.trendPointRecords({ today: clock.today, period: 12, scope, point: "2026-11", rating: "High" }), /point is invalid/, "THE_CURRENT_POINT_HAS_RECORDS");
  await assert.rejects(() => repo.trendPointRecords({ today: clock.today, period: 6, scope, point: "2026-03", rating: "High" }), /point is invalid/, "A_POINT_OUTSIDE_THE_PERIOD");
});

test("the assessment type narrows both the trend and its records", async () => {
  const harness = await harnessPromise;
  const repo = await repository(harness);
  const scope = { division: DIVISION, assessmentType: "Project" as const };
  const trend = await repo.riskTrend({ today: clock.today, period: 12, scope });
  assert.ok(trend.available);
  if (!trend.available) return;
  assert.deepEqual(trend.months.find((month) => month.monthStart === "2026-02-01")?.counts, counts(1, 3, 1, 1), "PROJECT_FEBRUARY");
  assert.deepEqual(trend.months[11].counts, counts(0, 1, 2, 1), "PROJECT_LIVE");
  const records = await repo.trendPointRecords({ today: clock.today, period: 12, scope, point: "2026-02", rating: "High" });
  assert.deepEqual(records.rows.map((row) => row.riskNumber), ["RSK-RT-K1", "RSK-RT-K2", "RSK-RT-K6"], "PROJECT_FEBRUARY_HIGH");
});

test("over the risk cap, or with one malformed history row, the trend is Not available", async () => {
  const harness = await harnessPromise;
  const capped = await (await repository(harness, { riskCap: 2 })).riskTrend({ today: clock.today, period: 12, scope: { division: DIVISION } });
  assert.deepEqual(capped, { available: false }, "OVER_THE_CAP");
  const division = "RT malformed";
  const assessment = await seedAssessment(harness, "M1", { type: "Project", releasedAt: at("2026-03-01", 12), division });
  const riskId = await createInsightRisk(harness, { assessmentDocumentId: assessment, number: "RSK-RT-M1", residualRating: "High" });
  await createInsightHistoryRow(harness, { riskDocumentId: riskId, kind: "residual-reviewed", occurredAt: at("2026-05-01"), changes: { schemaVersion: 99, fields: [] } });
  const repo = await repository(harness);
  assert.deepEqual(await repo.riskTrend({ today: clock.today, period: 12, scope: { division } }), { available: false }, "MALFORMED_HISTORY");
  assert.deepEqual(await repo.trendPointRecords({ today: clock.today, period: 12, scope: { division }, point: "2026-06", rating: "High" }), { figure: { available: false }, rows: [] }, "MALFORMED_RECORDS");
  // The trend of the other division still reads.
  assert.equal((await repo.riskTrend({ today: clock.today, period: 12, scope: { division: DIVISION } })).available, true, "ONE_DIVISION_SPOILS_ANOTHER");
});
