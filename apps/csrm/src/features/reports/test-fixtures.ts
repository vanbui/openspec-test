import type { AiRunRecordOutcome } from './report-schema';

/*
 * Phase 21 (21-08): one served cycle-times report, as GET /api/v1/reports/cycle-times returns it, shared by the report
 * service's and the Cycle times view's tests. Every figure is invented; the shape is the contract's.
 */

const zeroBands = { '0-2': 0, '3-5': 0, '6-10': 0, 'over-10': 0, 'not-recorded': 0 };

const slowest = (number: string, days: number, leftAt: string, round: { kind: 'response' | 'acceptance'; number: number } | null = null) => ({
  requestDocumentId: `request-${number}`,
  requestNumber: `REQ-2026-${number}`,
  title: `Request ${number}`,
  assessmentDocumentId: round ? `assessment-${number}` : null,
  assessmentNumber: round ? `ASM-2026-${number}` : null,
  round,
  durationDays: days,
  leftAt,
});

const stage = (name: string, medianDays: number | null, p90Days: number | null, sampleSize: number, rows: ReturnType<typeof slowest>[] = []) => ({
  stage: name,
  medianDays,
  p90Days,
  sampleSize,
  truncated: false,
  slowest: rows,
});

/** A populated cycle-times report for `period`, with a capped intake sample and a seven-episode drafting stage. */
export function cycleTimesReportFixture(period: 6 | 12 = 6) {
  return {
    key: 'cycle-times' as const,
    today: '2026-11-18',
    period,
    scope: { assessmentType: null, division: null, businessUnit: null },
    history: { recordedFrom: '2026-07-01', predatingOpen: 2 },
    timeToRelease: { medianDays: 24.5, p90Days: 41, sampleSize: 12, truncated: false, submissionFallbackCount: 3 },
    stages: [
      { ...stage('intake', 2.5, 6, 5000, [slowest('0101', 9.5, '2026-11-02T09:00:00.000Z'), slowest('0102', 8, '2026-10-20T09:00:00.000Z')]), truncated: true },
      stage('questionnaire', 6, 12.5, 14, [slowest('0103', 20, '2026-10-12T09:00:00.000Z')]),
      stage('drafting', 3, null, 7, [slowest('0104', 7.5, '2026-11-10T09:00:00.000Z')]),
      stage('response', 5, 9, 11, [slowest('0105', 12, '2026-11-01T09:00:00.000Z', { kind: 'response', number: 2 })]),
      stage('rework', null, null, 0),
      stage('acceptance', 4, 7, 10, [slowest('0106', 9, '2026-11-11T09:00:00.000Z', { kind: 'acceptance', number: 1 })]),
      stage('returned-to-draft', null, null, 0),
    ],
    rounds: [
      { measure: 'response-rounds', unit: 'count', median: 1, p90: 2, sampleSize: 12, truncated: false },
      { measure: 'days-to-response', unit: 'days', median: 4.5, p90: 9, sampleSize: 15, truncated: false },
      { measure: 'acceptance-rounds', unit: 'count', median: 1, p90: null, sampleSize: 8, truncated: false },
      { measure: 'contest-points', unit: 'count', median: 0, p90: 3, sampleSize: 11, truncated: false },
      { measure: 'days-to-first-answer', unit: 'days', median: 1.5, p90: null, sampleSize: 4, truncated: false },
      { measure: 'days-to-decision', unit: 'days', median: 6, p90: 11, sampleSize: 10, truncated: false },
    ],
    acceptanceRoundOutcomes: { any: 9, recalled: 2, returned: 1 },
    queueAgeing: {
      team: {
        rows: [
          { stage: 'intake' as const, bands: { ...zeroBands, '0-2': 3, 'over-10': 1 }, total: 4 },
          { stage: 'drafting' as const, bands: { ...zeroBands, '3-5': 2, 'over-10': 2 }, total: 4 },
        ],
        total: 10,
        notRecorded: 2,
      },
      yours: {
        rows: [{ stage: 'drafting' as const, bands: { ...zeroBands, '3-5': 1 }, total: 1 }],
        total: 1,
        notRecorded: 0,
      },
    },
  };
}

/** The same report with no recorded episode, release, round or open request. */
export function emptyCycleTimesReportFixture() {
  const report = cycleTimesReportFixture();
  return {
    ...report,
    history: { recordedFrom: '2026-11-01', predatingOpen: 0 },
    timeToRelease: { medianDays: null, p90Days: null, sampleSize: 0, truncated: false, submissionFallbackCount: 0 },
    stages: report.stages.map((entry) => ({ ...entry, medianDays: null, p90Days: null, sampleSize: 0, truncated: false, slowest: [] })),
    rounds: report.rounds.map((entry) => ({ ...entry, median: null, p90: null, sampleSize: 0 })),
    acceptanceRoundOutcomes: { any: 0, recalled: 0, returned: 0 },
    queueAgeing: { team: { rows: [], total: 0, notRecorded: 0 }, yours: { rows: [], total: 0, notRecorded: 0 } },
  };
}

/*
 * Phase 21 (21-10): the records behind a cycle-times figure, as GET /api/v1/reports/cycle-times/records returns them,
 * shared by the drill-down's presentation and page tests. Rows are in the served order, slowest or largest first.
 */
type FixtureRound = { kind: 'response' | 'acceptance'; number: number } | null;

const roundStageNames = new Set(['response', 'rework', 'acceptance']);

const recordsMeta = (total: number, page: number, pageSize: 5 | 10 | 25 | 50, period: 6 | 12, scope: { division?: string } = {}) => ({
  pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total },
  scope: { asAt: '2026-11-18', period, scope: { assessmentType: null, division: scope.division ?? null, businessUnit: null } },
});

/** One stage's episodes: `total` episodes, the page's rows slowest first (the first 30.5 days, each next one day less). */
export function stageEpisodeRecordsFixture({ division, page = 1, pageSize = 25, period = 6, stage = 'intake', total = 12 }: {
  division?: string;
  page?: number;
  pageSize?: 5 | 10 | 25 | 50;
  period?: 6 | 12;
  stage?: 'intake' | 'questionnaire' | 'drafting' | 'response' | 'rework' | 'acceptance' | 'returned-to-draft';
  total?: number;
} = {}) {
  const round: FixtureRound = roundStageNames.has(stage) ? { kind: stage === 'acceptance' ? 'acceptance' : 'response', number: 1 } : null;
  const first = (page - 1) * pageSize;
  const count = Math.max(0, Math.min(pageSize, total - first));
  const rows = Array.from({ length: count }, (_, index) => {
    const number = String(first + index + 1).padStart(4, '0');
    return {
      requestDocumentId: `request-${number}`,
      requestNumber: `REQ-2026-${number}`,
      title: `Request ${number}`,
      assessmentDocumentId: round ? `assessment-${number}` : null,
      assessmentNumber: round ? `ASM-2026-${number}` : null,
      round,
      enteredAt: '2026-10-01T09:00:00.000Z',
      leftAt: '2026-11-02T10:30:00.000Z',
      durationDays: 30.5 - (first + index),
    };
  });
  return {
    data: { kind: 'stage-episodes' as const, figure: { stage, medianDays: 12.5, p90Days: 24, sampleSize: total, truncated: false }, rows },
    meta: recordsMeta(total, page, pageSize, period, { division }),
  };
}

/** One round measure's rows: `days-to-response` in days, `contest-points` as counts, an acceptance outcome's rounds. */
export function roundMeasureRecordsFixture({ measure = 'contest-points', period = 6, roundOutcome = null }: {
  measure?: 'response-rounds' | 'days-to-response' | 'acceptance-rounds' | 'contest-points' | 'days-to-first-answer' | 'days-to-decision';
  period?: 6 | 12;
  roundOutcome?: 'any' | 'recalled' | 'returned' | null;
} = {}) {
  const days = measure.startsWith('days-');
  const outcome = roundOutcome !== null;
  const rows = [3, 2].map((value, index) => ({
    assessmentDocumentId: `assessment-030${index + 1}`,
    assessmentNumber: `ASM-2026-030${index + 1}`,
    requestDocumentId: `request-030${index + 1}`,
    requestNumber: `REQ-2026-030${index + 1}`,
    title: `Request 030${index + 1}`,
    round: { kind: measure === 'days-to-response' ? 'response' as const : 'acceptance' as const, number: index + 1 },
    value: outcome ? null : days ? value + 0.5 : value,
    unit: days ? 'days' as const : 'count' as const,
    at: '2026-11-03T08:00:00.000Z',
  }));
  return {
    data: {
      kind: 'round-measure' as const,
      figure: { measure, roundOutcome, unit: days ? 'days' as const : 'count' as const, median: outcome ? null : 2.5, p90: null, sampleSize: 2, truncated: false },
      rows,
    },
    meta: recordsMeta(2, 1, 25, period),
  };
}

/*
 * Phase 21 (21-11): one served risk-trend report, as GET /api/v1/reports/risk-trend returns it, shared by the report
 * service's and the Risk trend view's tests, and one page of a past point's Risks. Every figure is invented; the shape is
 * the contract's. Today is 4 December 2026, so twelve months run from January 2026, December the partial one.
 */
const trendCounts = (Critical: number, High: number, Moderate: number, Low: number, notRated = 0) => ({ Critical, High, Moderate, Low, notRated, total: Critical + High + Moderate + Low + notRated });

/** A populated risk-trend report for `period`, Not rated zero at every point unless `notRated` is given. */
export function riskTrendReportFixture(period: 6 | 12 = 12, notRated = 0) {
  const all = [
    trendCounts(2, 5, 4, 1), trendCounts(2, 5, 4, 1), trendCounts(3, 5, 3, 1), trendCounts(3, 6, 3, 2),
    trendCounts(3, 6, 3, 2), trendCounts(2, 6, 4, 2), trendCounts(2, 7, 4, 2), trendCounts(2, 7, 5, 2),
    trendCounts(1, 7, 5, 3), trendCounts(1, 6, 5, 3), trendCounts(1, 6, 6, 3), trendCounts(1, 4, 6, 3, notRated),
  ];
  const months = all.slice(12 - period).map((counts, index) => ({
    monthStart: `2026-${String(13 - period + index).padStart(2, '0')}-01`,
    partial: index === period - 1,
    counts,
  }));
  return { key: 'risk-trend' as const, today: '2026-12-04', period, available: true, months };
}

/** The trend over its caps: Not available, never a partial figure. */
export function unavailableRiskTrendReportFixture(period: 6 | 12 = 12) {
  return { key: 'risk-trend' as const, today: '2026-12-04', period, available: false, months: [] };
}

/** One page of the Risks behind a past point: High at the end of March 2026, one now closed and one now Moderate. */
type TrendPointRatingFixture = 'Critical' | 'High' | 'Moderate' | 'Low' | 'not-rated';

export function trendPointRecordsFixture({ division, period = 12 }: { division?: string; period?: 6 | 12 } = {}) {
  const row = (number: string, ratingNow: TrendPointRatingFixture, ratingNowState: 'open' | 'closed' | 'withdrawn') => ({
    riskDocumentId: `risk-${number}`,
    riskNumber: `RSK-2026-${number}`,
    riskStatement: `Risk statement ${number}`,
    assessmentDocumentId: 'assessment-0007',
    assessmentNumber: 'ASM-2026-0007',
    ratingThen: 'High' as TrendPointRatingFixture,
    ratingNow,
    ratingNowState,
    released: '2026-02-10T09:00:00.000Z',
  });
  return {
    data: {
      kind: 'trend-point' as const,
      figure: { monthStart: '2026-03-01', rating: 'High' as const, available: true, count: 3 },
      rows: [row('0011', 'High', 'open'), row('0012', 'Moderate', 'open'), row('0013', 'High', 'closed')],
    },
    meta: {
      pagination: { page: 1, pageSize: 25 as const, pageCount: 1, total: 3 },
      scope: { asAt: '2026-12-04', period, scope: { assessmentType: null, division: division ?? null, businessUnit: null } },
    },
  };
}

/*
 * Phase 21 (21-14): one served AI assistance report, as GET /api/v1/reports/ai-assistance returns it, shared by the report
 * service's, the AI assistance view's and the runs list's tests, and one page of the runs behind a figure. Every figure is
 * invented; the shape is the contract's, and no row carries run content (G-3). Today is 4 December 2026.
 */
type AiRunRowFixture = {
  runDocumentId: string;
  operation: 'questionnaire-generation' | 'assessment-draft' | 'questionnaire-proposals' | 'question-rewrite' | 'risk-suggestions' | 'risk-rewrite' | 'residual-reassessment';
  providerName: string;
  startedAt: string | null;
  completedAt: string | null;
  attempt: number | null;
  status: 'running' | 'completed' | 'failed' | 'interrupted';
  recovery: 'completed-on-retry' | null;
  failureCode: string | null;
  failureMessage: string | null;
  target: { kind: 'request' | 'questionnaire' | 'assessment' | 'risk'; documentId: string; number: string; title: string };
  startedBy: { documentId: string; displayName: string } | null;
};

/** A failed attempt later completed on retry, a failed run with no job, and an interrupted run. */
export function aiRunRowsFixture(): AiRunRowFixture[] {
  return [
    {
      runDocumentId: 'run-0003', operation: 'questionnaire-generation', providerName: 'openai', startedAt: '2026-12-03T09:00:00.000Z', completedAt: null, attempt: 1,
      status: 'failed', recovery: null, failureCode: 'AI_PROVIDER_FAILED', failureMessage: 'The provider did not answer.',
      target: { kind: 'request', documentId: 'request-0042', number: 'REQ-2026-0042', title: 'Payroll platform renewal' },
      startedBy: { documentId: 'user-bob', displayName: 'Bob Doe' },
    },
    {
      runDocumentId: 'run-0002', operation: 'assessment-draft', providerName: 'openai', startedAt: '2026-12-02T09:00:00.000Z', completedAt: null, attempt: 1,
      status: 'failed', recovery: 'completed-on-retry', failureCode: 'AI_PROVIDER_FAILED', failureMessage: 'The provider did not answer.',
      target: { kind: 'assessment', documentId: 'assessment-0007', number: 'ASM-2026-0007', title: 'Payroll platform renewal' },
      startedBy: { documentId: 'user-bob', displayName: 'Bob Doe' },
    },
    {
      runDocumentId: 'run-0001', operation: 'risk-rewrite', providerName: 'openai', startedAt: '2026-12-01T09:00:00.000Z', completedAt: null, attempt: 2,
      status: 'interrupted', recovery: null, failureCode: null, failureMessage: null,
      target: { kind: 'risk', documentId: 'risk-0011', number: 'RSK-2026-0011', title: 'Payroll data exposed through a shared account' },
      startedBy: null,
    },
  ];
}

/** A populated AI assistance report for `period`; with `failed: false`, no run failed or was interrupted in the last 7 days. */
export function aiAssistanceReportFixture(period: 6 | 12 = 6, { failed = true }: { failed?: boolean } = {}) {
  const runs = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26];
  const failures = [0, 1, 0, 1, 1, 0, 2, 1, 0, 1, 1, 2];
  const months = runs.slice(12 - period).map((count, index) => {
    const failedOrInterrupted = failures[12 - period + index] ?? 0;
    return {
      monthStart: `2026-${String(13 - period + index).padStart(2, '0')}-01`,
      partial: index === period - 1,
      runs: count,
      failedOrInterrupted,
      failureRate: Math.round((failedOrInterrupted / count) * 1_000) / 10,
    };
  });
  const runsInPeriod = months.reduce((sum, month) => sum + month.runs, 0);
  const failedOrInterruptedInPeriod = months.reduce((sum, month) => sum + month.failedOrInterrupted, 0);
  const newest = failed ? aiRunRowsFixture() : [];
  return {
    key: 'ai-assistance' as const,
    today: '2026-12-04',
    period,
    failedLastSevenDays: { count: newest.length, windowStart: '2026-11-28T00:00:00.000Z', newest },
    runsInPeriod,
    failedOrInterruptedInPeriod,
    failureRate: Math.round((failedOrInterruptedInPeriod / runsInPeriod) * 1_000) / 10,
    truncated: false,
    months,
    byOperationAndProvider: [
      { operation: 'assessment-draft' as const, providerName: 'openai', runs: 40, completed: 36, failed: 3, interrupted: 1, failureRate: 10 },
      { operation: 'questionnaire-generation' as const, providerName: 'openai', runs: 30, completed: 29, failed: 1, interrupted: 0, failureRate: 3.3 },
    ],
    outcomes: { confirmed: 18, edited: 9, dismissedOrRejected: 4, lapsed: 3, stillProposed: 2 },
    editShare: { share: 42.5, sampleSize: 40, truncated: false },
  };
}

/** One page of the runs behind a figure: the failed or interrupted runs of the last 7 days by default. */
export function aiRunRecordsFixture({ outcome = 'failed-or-interrupted', window = '7d', period = 6 }: { outcome?: AiRunRecordOutcome; window?: string; period?: 6 | 12 } = {}) {
  const rows = aiRunRowsFixture();
  return {
    data: {
      kind: 'ai-runs' as const,
      figure: { outcome, window, count: rows.length, truncated: false },
      rows,
    },
    meta: {
      pagination: { page: 1, pageSize: 25 as const, pageCount: 1, total: rows.length },
      scope: { asAt: '2026-12-04', period, scope: { assessmentType: null, division: null, businessUnit: null } },
    },
  };
}

/*
 * Phase 21 (21-16; D-15; X-69): one served heat map, as the risk-exposure report's heatMap carries it (21-12's
 * RiskHeatMap), on the served five-by-five scale. Counts are keyed `{likelihood}|{consequence}`; every other cell is zero.
 */
const heatMapLikelihoods = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const;
const heatMapConsequences = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'] as const;
const scaleDescription = 'Described on the served scale.';
const heatMapBand = (score: number) => (score >= 17 ? 'Critical' : score >= 10 ? 'High' : score >= 5 ? 'Moderate' : 'Low') as 'Critical' | 'High' | 'Moderate' | 'Low';

export function heatMapScaleFixture() {
  return {
    schemaVersion: 1 as const,
    likelihoods: heatMapLikelihoods.map((label, index) => ({ label, score: index + 1, description: scaleDescription })),
    consequences: heatMapConsequences.map((label, index) => ({
      label,
      score: index + 1,
      descriptions: {
        financial: scaleDescription, operational: scaleDescription, regulatoryLegal: scaleDescription,
        reputational: scaleDescription, privacy: scaleDescription, safety: scaleDescription,
      },
    })),
    bands: [
      { rating: 'Low' as const, minScore: 1, maxScore: 4 },
      { rating: 'Moderate' as const, minScore: 5, maxScore: 9 },
      { rating: 'High' as const, minScore: 10, maxScore: 16 },
      { rating: 'Critical' as const, minScore: 17, maxScore: 25 },
    ],
  };
}

function heatMapSide(counts: Readonly<Record<string, number>>, offScale: { likelihood: number; consequence: number; total: number }) {
  return {
    cells: heatMapLikelihoods.flatMap((likelihood, l) => heatMapConsequences.map((consequence, c) => ({
      likelihood,
      consequence,
      band: heatMapBand((l + 1) * (c + 1)),
      count: counts[`${likelihood}|${consequence}`] ?? 0,
    }))),
    offScale,
  };
}

/** A heat map of `total` released open Risks; zero counts everywhere unless given. */
export function riskHeatMapFixture({
  inherent = {},
  residual = {},
  inherentOffScale = { likelihood: 0, consequence: 0, total: 0 },
  residualOffScale = { likelihood: 0, consequence: 0, total: 0 },
}: {
  inherent?: Readonly<Record<string, number>>;
  residual?: Readonly<Record<string, number>>;
  inherentOffScale?: { likelihood: number; consequence: number; total: number };
  residualOffScale?: { likelihood: number; consequence: number; total: number };
} = {}) {
  const sum = (counts: Readonly<Record<string, number>>) => Object.values(counts).reduce((total, count) => total + count, 0);
  return {
    available: true,
    total: sum(residual) + residualOffScale.total,
    scale: heatMapScaleFixture(),
    inherent: heatMapSide(inherent, inherentOffScale),
    residual: heatMapSide(residual, residualOffScale),
  };
}

/** Above the cap: the total and the scale, and no counts (21-12's Not available). */
export function unavailableRiskHeatMapFixture(total = 25_001) {
  return { available: false, total, scale: heatMapScaleFixture() };
}

/*
 * Phase 21 (21-16 Task 2): the exposure report's Information Assets, Risk Types and accepted risks and exceptions by review
 * state, each empty, for the tests whose report is not about them.
 */
export function riskExposureAdditionsFixture() {
  const noReviews = { overdue: 0, dueSoon: 0, notConfirmed: 0, reviewerMissing: 0 };
  return {
    exposedInformationAssets: { rows: [] as { documentId: string; name: string; critical: number; high: number; total: number }[], total: 0, truncated: false },
    riskTypes: { rows: [] as { riskTypeDocumentId: string; name: string; critical: number; high: number; all: number }[], total: 0 },
    acceptedReviews: { accepted: { ...noReviews }, exceptions: { ...noReviews } },
  };
}
