import { zeroResidualRatingByAssessmentType, zeroReleasedByAssessmentType } from '@/features/reports/report-presentation';
import { aiAssistanceReportFixture, aiRunRecordsFixture, cycleTimesReportFixture, riskTrendReportFixture, trendPointRecordsFixture, unavailableRiskTrendReportFixture, riskHeatMapFixture, riskExposureAdditionsFixture } from '@/features/reports/test-fixtures';
import createClient from 'openapi-fetch';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { paths } from '../../lib/api/generated/schema';

const get = vi.hoisted(() => vi.fn());
const createStrapiClient = vi.hoisted(() => vi.fn());
const unavailable = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } };

vi.mock('server-only', () => ({}));
vi.mock('../../lib/api/transport/server-client', () => ({
  createStrapiClient,
  normalizeTransportError: (_error: unknown, status?: number) => ({
    data: null,
    error: { message: 'The CSRM service is unavailable. Please try again later.', ...(status ? { status } : {}) },
  }),
  normalizeResponseParserError: (operation: string) => ({
    data: null,
    error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation },
  }),
}));

import * as service from './report-service';

afterEach(() => {
  get.mockReset();
  createStrapiClient.mockReset();
});

function useMockClient(): void {
  createStrapiClient.mockResolvedValue({ GET: get });
}

const response = (data: unknown, status = 200) => ({ data, response: { status } });

const definitions = [
  { key: 'risk-exposure', title: 'Risk exposure', description: 'Released Risks by rating and treatment status, the most exposed Information Systems, and the Risks still under assessment.' },
  { key: 'treatment-performance', title: 'Treatment performance', description: 'Risk treatments by due state and treatment status, and the most overdue treatments. Includes Risks under assessment.' },
  { key: 'assessment-throughput', title: 'Assessment throughput', description: 'Assessment Requests by lifecycle state, Risk Assessments released each month, and time from submission to release.' },
  { key: 'control-effectiveness', title: 'Control effectiveness', description: 'Mitigation controls on open Risks by implementation status and effectiveness rating. Released Risks only.' },
  { key: 'risk-trend', title: 'Risk trend', description: 'Released open Risks by residual rating at the end of each month, with the Risks behind each point.' },
  { key: 'cycle-times', title: 'Cycle times', description: 'How long requests spend in each stage, the slowest items, rounds and queue ageing.' },
  { key: 'ai-assistance', title: 'AI assistance', description: 'AI runs by outcome, failed runs, and how analysts used what the AI proposed.' },
];
const controlEffectiveness = {
  key: 'control-effectiveness',
  today: '2026-09-24',
  implementationStatus: { existing: 1, planned: 1, implemented: 2, retired: 0, notProvided: 1, total: 5 },
  effectivenessRating: { effective: 1, partiallyEffective: 1, ineffective: 1, notAssessed: 1, notProvided: 1, total: 5 },
  // Phase 21 (21-16; F-W22): the mitigation controls on open Risks under assessment, apart.
  underAssessment: { implementationStatus: { existing: 0, planned: 1, implemented: 0, retired: 0, notProvided: 0, total: 1 } },
};
const riskExposure = {
  key: 'risk-exposure',
  today: '2026-09-24',
  byResidualRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 },
  byInherentRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 },
  acceptedByResidualRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 },
  residualByTreatmentStatus: Object.fromEntries(['Critical', 'High', 'Moderate', 'Low', 'notRated'].map((rating) => [
    rating,
    { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
  ])),
  exposedSystems: { rows: [], total: 0, truncated: false, risksWithoutSystem: 0 },
  underAssessment: { byResidualRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 } },
  residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
  heatMap: riskHeatMapFixture(),
  ...riskExposureAdditionsFixture(),
};
const assessmentThroughput = (period: 6 | 12) => ({
  key: 'assessment-throughput',
  today: '2026-09-24',
  period,
  periodStart: period === 6 ? '2026-04-01' : '2025-10-01',
  released: { months: [{ monthStart: '2026-09-01', count: 0, partial: true }], total: 0 },
  p90DaysToRelease: { value: null, submissionFallbackCount: 0 },
  medianDaysToRelease: { value: null, sampleSize: 0, truncated: false },
  requestsByStatus: { submitted: 0, questionnaireInProgress: 0, riskAssessmentDrafted: 0, underReview: 0, approved: 0, closed: 0, total: 0 },
  releasedByAssessmentType: zeroReleasedByAssessmentType(),
});

describe('report service', () => {
  it('lists the report definitions through the generated path with no parameters', async () => {
    useMockClient();
    get.mockResolvedValueOnce(response({ data: definitions }));
    await expect(service.listReportDefinitions()).resolves.toEqual({ data: definitions, error: null });
    expect(get).toHaveBeenCalledWith('/v1/reports');
  });

  it('reads the throughput report with its period, and every other report with no query', async () => {
    useMockClient();
    get.mockResolvedValueOnce(response({ data: assessmentThroughput(12) }));
    await expect(service.getReport('assessment-throughput', { period: 12 })).resolves.toEqual({ data: assessmentThroughput(12), error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', {
      params: { path: { reportKey: 'assessment-throughput' }, query: { period: 12 } },
    });

    get.mockResolvedValueOnce(response({ data: riskExposure }));
    await expect(service.getReport('risk-exposure')).resolves.toEqual({ data: riskExposure, error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', { params: { path: { reportKey: 'risk-exposure' } } });

    // Without a period the server's default of six months applies.
    get.mockResolvedValueOnce(response({ data: assessmentThroughput(6) }));
    await service.getReport('assessment-throughput');
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', { params: { path: { reportKey: 'assessment-throughput' } } });
  });

  it('serialises the period only for the throughput report', async () => {
    const urls: string[] = [];
    createStrapiClient.mockResolvedValue(createClient<paths>({
      baseUrl: 'http://127.0.0.1:43111/api',
      fetch: async (request) => {
        urls.push(request.url);
        const key = new URL(request.url).pathname.split('/').at(-1);
        return Response.json({ data: key === 'assessment-throughput' ? assessmentThroughput(12) : controlEffectiveness });
      },
    }));
    await expect(service.getReport('assessment-throughput', { period: 12 })).resolves.toEqual({ data: assessmentThroughput(12), error: null });
    await expect(service.getReport('control-effectiveness')).resolves.toEqual({ data: controlEffectiveness, error: null });

    const throughput = new URL(urls[0] ?? '');
    expect(throughput.pathname).toBe('/api/v1/reports/assessment-throughput');
    expect([...throughput.searchParams.entries()]).toEqual([['period', '12']]);
    const control = new URL(urls[1] ?? '');
    expect(control.pathname).toBe('/api/v1/reports/control-effectiveness');
    expect(control.search).toBe('');
  });

  /* Phase 21 (21-08; D-03; ruling 15): cycle-times takes the period and the scope, from the one parameter table. */
  it('reads the cycle-times report with its period and scope, and parses it closed', async () => {
    useMockClient();
    get.mockResolvedValueOnce(response({ data: cycleTimesReportFixture(12) }));
    await expect(service.getReport('cycle-times', { period: 12 })).resolves.toEqual({ data: cycleTimesReportFixture(12), error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', { params: { path: { reportKey: 'cycle-times' }, query: { period: 12 } } });

    get.mockResolvedValueOnce(response({ data: cycleTimesReportFixture(6) }));
    await service.getReport('cycle-times', { period: 6, assessmentType: 'Project', division: 'Retail Banking' });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', {
      params: { path: { reportKey: 'cycle-times' }, query: { period: 6, assessmentType: 'Project', division: 'Retail Banking' } },
    });

    // A stage the contract does not name is a contract mismatch, never a row.
    const unknownStage = cycleTimesReportFixture(6);
    get.mockResolvedValueOnce(response({ data: { ...unknownStage, stages: [{ ...unknownStage.stages[0], stage: 'triage' }] } }));
    await expect(service.getReport('cycle-times')).resolves.toEqual({
      data: null,
      error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation: 'reports.getReport.cycleTimes' },
    });
    // An unknown key at any level is refused.
    get.mockResolvedValueOnce(response({ data: { ...unknownStage, viewer: 7 } }));
    await expect(service.getReport('cycle-times')).resolves.toMatchObject({ data: null, error: { operation: 'reports.getReport.cycleTimes' } });
  });

  it('refuses a key or a period the contract does not accept before any read', async () => {
    useMockClient();
    const refused: Array<[unknown, unknown]> = [
      ['risk-exposure', { period: 6 }],
      ['control-effectiveness', { period: 12 }],
      ['assessment-throughput', { period: 3 }],
      ['assessment-throughput', { period: '12' }],
      ['assessment-throughput', { months: 6 }],
      ['cycle-times', { period: 3 }],
      ['cycle-times', { stage: 'intake' }],
      ['risk-trend', { period: 9 }],
      ['risk-trend', { point: '2026-03' }],
      ['risk-trend', { rating: 'High' }],
      // Phase 21 (21-14; F-B16): ai-assistance takes the period alone, never a scope.
      ['ai-assistance', { period: 9 }],
      ['ai-assistance', { assessmentType: 'Project' }],
      ['ai-assistance', { division: 'Retail Banking' }],
      ['ai-assistance', { businessUnit: 'Payments' }],
      ['ai-assistance', { outcome: 'failed' }],
      ['control-effectiveness', { division: 'Retail Banking' }],
      ['unknown', {}],
    ];
    for (const [key, options] of refused) {
      await expect(service.getReport(key as never, options as never), JSON.stringify([key, options])).rejects.toThrow();
    }
    expect(get).not.toHaveBeenCalled();
  });

  it('keeps a 404 and a 403 as their statuses, and turns a malformed body into an error result', async () => {
    useMockClient();
    get.mockResolvedValueOnce({ error: { message: 'must not leak' }, response: { status: 404 } });
    await expect(service.getReport('risk-exposure')).resolves.toEqual({
      data: null,
      error: { message: 'The CSRM service is unavailable. Please try again later.', status: 404 },
    });

    get.mockResolvedValueOnce({ error: { message: 'must not leak' }, response: { status: 403 } });
    await expect(service.listReportDefinitions()).resolves.toEqual({
      data: null,
      error: { message: 'The CSRM service is unavailable. Please try again later.', status: 403 },
    });

    // A report served for another key is a contract mismatch, never another report.
    get.mockResolvedValueOnce(response({ data: controlEffectiveness }));
    await expect(service.getReport('risk-exposure')).resolves.toEqual({
      data: null,
      error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation: 'reports.getReport.riskExposure' },
    });

    get.mockResolvedValueOnce(response({ data: [...definitions, { key: 'forged', title: 'Forged', description: 'Forged.' }] }));
    await expect(service.listReportDefinitions()).resolves.toEqual({
      data: null,
      error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation: 'reports.listReportDefinitions' },
    });

    get.mockRejectedValueOnce(new Error('socket hang up'));
    await expect(service.getReport('control-effectiveness')).resolves.toEqual(unavailable);
  });

  it('registers one closed parser per report branch with the contract parity guard, narrowing only the alert rows\' source title', () => {
    expect(service.responseParserModule.modulePath).toBe('features/reports/report-service.ts');
    expect(service.responseParserModule.mode).toBe('parsers');
    expect(service.responseParserModule.parsers.map((parser) => [
      parser.label,
      'component' in parser ? parser.component : null,
      'path' in parser ? parser.path : null,
      'branch' in parser ? parser.branch : null,
    ])).toEqual([
      ['reports.listReportDefinitions', 'ReportDefinitionListResponse', null, null],
      ['reports.getReport.riskExposure', null, '/v1/reports/{reportKey}', 'RiskExposureReport'],
      ['reports.getReport.treatmentPerformance', null, '/v1/reports/{reportKey}', 'TreatmentPerformanceReport'],
      ['reports.getReport.assessmentThroughput', null, '/v1/reports/{reportKey}', 'AssessmentThroughputReport'],
      ['reports.getReport.controlEffectiveness', null, '/v1/reports/{reportKey}', 'ControlEffectivenessReport'],
      ['reports.getReport.cycleTimes', null, '/v1/reports/{reportKey}', 'CycleTimesReport'],
      ['reports.getReport.riskTrend', null, '/v1/reports/{reportKey}', 'RiskTrendReport'],
      ['reports.getReport.aiAssistance', null, '/v1/reports/{reportKey}', 'AiAssistanceReport'],
      ['reports.getReportRecords', 'ReportRecordsResponse', null, null],
    ]);
    // The exposed-system bounds are the contract's own (minLength/maxLength on
    // ExposedSystem); the treatment report reuses the alert rows, whose
    // free-text source title carries the client's 65,535-character cap (D-05).
    expect(service.responseParserModule.parsers.map((parser) => [
      parser.label,
      'narrowedPaths' in parser ? [...parser.narrowedPaths] : null,
    ])).toEqual([
      ['reports.listReportDefinitions', null],
      ['reports.getReport.riskExposure', null],
      ['reports.getReport.treatmentPerformance', ['data.mostOverdue.rows.0.source.title']],
      ['reports.getReport.assessmentThroughput', null],
      ['reports.getReport.controlEffectiveness', null],
      ['reports.getReport.cycleTimes', null],
      ['reports.getReport.riskTrend', null],
      ['reports.getReport.aiAssistance', null],
      ['reports.getReportRecords', null],
    ]);
    for (const parser of service.responseParserModule.parsers) {
      expect(parser.label.startsWith('reports.'), parser.label).toBe(true);
      if ('path' in parser) expect(parser.method, parser.label).toBe('get');
    }
  });

  /* Phase 21 (21-09; D-02, D-03 items 2 and 7, D-26; F-I7): the records behind a figure, closed per kind. */
  const episodes = {
    data: {
      kind: 'stage-episodes',
      figure: { stage: 'intake', medianDays: 6.5, p90Days: 11, sampleSize: 12, truncated: false },
      rows: [{
        requestDocumentId: 'req-1',
        requestNumber: 'REQ-2026-0001',
        title: 'Payroll platform',
        assessmentDocumentId: null,
        assessmentNumber: null,
        round: null,
        enteredAt: '2026-11-01T09:00:00.000Z',
        leftAt: '2026-11-21T09:00:00.000Z',
        durationDays: 20,
      }],
    },
    meta: {
      pagination: { page: 1, pageSize: 25, pageCount: 1, total: 12 },
      scope: { asAt: '2026-12-04', period: 6, scope: { assessmentType: null, division: null, businessUnit: null } },
    },
  };
  const rounds = {
    data: {
      kind: 'round-measure',
      figure: { measure: 'acceptance-rounds', roundOutcome: 'returned', unit: 'count', median: null, p90: null, sampleSize: 1, truncated: false },
      rows: [{
        assessmentDocumentId: 'asm-1',
        assessmentNumber: 'ASM-2026-0001',
        requestDocumentId: 'req-1',
        requestNumber: 'REQ-2026-0001',
        title: 'Payroll platform',
        round: { kind: 'acceptance', number: 2 },
        value: null,
        unit: 'count',
        at: '2026-11-20T09:00:00.000Z',
      }],
    },
    meta: {
      pagination: { page: 1, pageSize: 5, pageCount: 1, total: 1 },
      scope: { asAt: '2026-12-04', period: 12, scope: { assessmentType: 'Project', division: 'Retail Banking', businessUnit: null } },
    },
  };

  it('reads the records behind a cycle-times figure through the generated path, parsed closed per kind', async () => {
    useMockClient();
    get.mockResolvedValueOnce(response(episodes));
    await expect(service.getReportRecords('cycle-times', { stage: 'intake' })).resolves.toEqual({ data: episodes, error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', { params: { path: { reportKey: 'cycle-times' }, query: { stage: 'intake' } } });

    get.mockResolvedValueOnce(response(rounds));
    await expect(service.getReportRecords('cycle-times', {
      measure: 'acceptance-rounds', roundOutcome: 'returned', period: 12, assessmentType: 'Project', division: 'Retail Banking', page: 1, pageSize: 5,
    })).resolves.toEqual({ data: rounds, error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', {
      params: { path: { reportKey: 'cycle-times' }, query: { measure: 'acceptance-rounds', roundOutcome: 'returned', period: 12, assessmentType: 'Project', division: 'Retail Banking', page: 1, pageSize: 5 } },
    });

    // A kind the contract does not name, or a row of the other kind, is a contract mismatch, never a list.
    const mismatch = { data: null, error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation: 'reports.getReportRecords' } };
    get.mockResolvedValueOnce(response({ ...episodes, data: { ...episodes.data, kind: 'trend-point' } }));
    await expect(service.getReportRecords('cycle-times', { stage: 'intake' })).resolves.toEqual(mismatch);
    get.mockResolvedValueOnce(response({ ...episodes, data: { ...episodes.data, rows: rounds.data.rows } }));
    await expect(service.getReportRecords('cycle-times', { stage: 'intake' })).resolves.toEqual(mismatch);
    get.mockResolvedValueOnce(response({ ...episodes, meta: { ...episodes.meta, viewer: 7 } }));
    await expect(service.getReportRecords('cycle-times', { stage: 'intake' })).resolves.toEqual(mismatch);

    // A refusal keeps its status.
    get.mockResolvedValueOnce({ error: { message: 'must not leak' }, response: { status: 403 } });
    await expect(service.getReportRecords('cycle-times', { stage: 'intake' })).resolves.toEqual({
      data: null,
      error: { message: 'The CSRM service is unavailable. Please try again later.', status: 403 },
    });
  });

  it('refuses a drill-down query outside the closed set before any read', async () => {
    useMockClient();
    const refused: Array<[unknown, unknown]> = [
      ['cycle-times', {}],
      ['cycle-times', { stage: 'released' }],
      ['cycle-times', { stage: 'intake', measure: 'response-rounds' }],
      ['cycle-times', { stage: 'intake', roundOutcome: 'any' }],
      ['cycle-times', { measure: 'response-rounds', roundOutcome: 'returned' }],
      ['cycle-times', { measure: 'contest-points', pageSize: 20 }],
      ['cycle-times', { stage: 'intake', page: 0 }],
      ['cycle-times', { stage: 'intake', period: 3 }],
      ['cycle-times', { stage: 'intake', viewer: 1 }],
      // Phase 21 (21-11; D-14): risk-trend takes a point and a rating together, closed; cycle-times takes neither.
      ['risk-trend', {}],
      ['risk-trend', { point: '2026-03' }],
      ['risk-trend', { rating: 'High' }],
      ['risk-trend', { point: '2026-3', rating: 'High' }],
      ['risk-trend', { point: '2026-13', rating: 'High' }],
      ['risk-trend', { point: '2026-03', rating: 'notRated' }],
      ['risk-trend', { point: '2026-03', rating: 'none' }],
      ['risk-trend', { point: '2026-03', rating: 'High', stage: 'intake' }],
      ['risk-trend', { point: '2026-03', rating: 'High', period: 9 }],
      ['cycle-times', { point: '2026-03', rating: 'High' }],
      ['cycle-times', { stage: 'intake', point: '2026-03' }],
      // Phase 21 (21-14; D-22): the AI runs take outcome, operation, provider and window, each closed; no other report takes them.
      ['ai-assistance', { outcome: 'Failed' }],
      ['ai-assistance', { outcome: 'running' }],
      ['ai-assistance', { operation: 'unknown' }],
      ['ai-assistance', { provider: '' }],
      ['ai-assistance', { provider: 'a'.repeat(201) }],
      ['ai-assistance', { window: '7days' }],
      ['ai-assistance', { window: '2026-13' }],
      ['ai-assistance', { stage: 'intake' }],
      ['ai-assistance', { point: '2026-03', rating: 'High' }],
      ['ai-assistance', { division: 'Retail Banking' }],
      ['ai-assistance', { period: 9 }],
      ['cycle-times', { stage: 'intake', outcome: 'failed' }],
      ['risk-trend', { point: '2026-03', rating: 'High', window: '7d' }],
      ['risk-exposure', { stage: 'intake' }],
      ['unknown', { stage: 'intake' }],
    ];
    for (const [key, query] of refused) {
      await expect(service.getReportRecords(key as never, query as never), JSON.stringify([key, query])).rejects.toThrow();
    }
    expect(get).not.toHaveBeenCalled();
  });
});

/* Phase 21 (21-11; D-03, D-13, D-14; ruling 15; F-B16): the risk trend, its period 12 by default, and a past point's Risks. */
describe('the risk trend through the typed layer', () => {
  it('reads the risk-trend report with its period and scope, and parses it closed, Not available included', async () => {
    useMockClient();
    get.mockResolvedValueOnce(response({ data: riskTrendReportFixture(12) }));
    await expect(service.getReport('risk-trend')).resolves.toEqual({ data: riskTrendReportFixture(12), error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', { params: { path: { reportKey: 'risk-trend' } } });

    get.mockResolvedValueOnce(response({ data: riskTrendReportFixture(6) }));
    await service.getReport('risk-trend', { period: 6, assessmentType: 'BAU', division: 'Retail Banking' });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', {
      params: { path: { reportKey: 'risk-trend' }, query: { period: 6, assessmentType: 'BAU', division: 'Retail Banking' } },
    });

    get.mockResolvedValueOnce(response({ data: unavailableRiskTrendReportFixture() }));
    await expect(service.getReport('risk-trend')).resolves.toEqual({ data: unavailableRiskTrendReportFixture(), error: null });

    // A count key the contract does not name, or a scope echo it does not publish, is a contract mismatch.
    const served = riskTrendReportFixture(12);
    const mismatch = { data: null, error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation: 'reports.getReport.riskTrend' } };
    get.mockResolvedValueOnce(response({ data: { ...served, months: [{ ...served.months[0], counts: { ...served.months[0]?.counts, none: 1 } }] } }));
    await expect(service.getReport('risk-trend')).resolves.toEqual(mismatch);
    get.mockResolvedValueOnce(response({ data: { ...served, scope: { division: null } } }));
    await expect(service.getReport('risk-trend')).resolves.toEqual(mismatch);
    get.mockResolvedValueOnce(response({ data: { ...served, months: [...served.months, ...served.months] } }));
    await expect(service.getReport('risk-trend')).resolves.toEqual(mismatch);
  });

  it('reads the Risks behind a past trend point through the generated path, with the period and the scope', async () => {
    useMockClient();
    const records = trendPointRecordsFixture({ division: 'Retail Banking' });
    get.mockResolvedValueOnce(response(records));
    await expect(service.getReportRecords('risk-trend', { point: '2026-03', rating: 'High', period: 12, division: 'Retail Banking' })).resolves.toEqual({ data: records, error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', {
      params: { path: { reportKey: 'risk-trend' }, query: { point: '2026-03', rating: 'High', period: 12, division: 'Retail Banking' } },
    });

    get.mockResolvedValueOnce(response(trendPointRecordsFixture()));
    await service.getReportRecords('risk-trend', { point: '2026-03', rating: 'not-rated' });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', { params: { path: { reportKey: 'risk-trend' }, query: { point: '2026-03', rating: 'not-rated' } } });

    // A rating outside the drill-down's vocabulary is a contract mismatch.
    const forged = trendPointRecordsFixture();
    get.mockResolvedValueOnce(response({ ...forged, data: { ...forged.data, rows: [{ ...forged.data.rows[0], ratingNow: 'none' }] } }));
    await expect(service.getReportRecords('risk-trend', { point: '2026-03', rating: 'High' })).resolves.toMatchObject({ data: null, error: { operation: 'reports.getReportRecords' } });
  });
});

/* Phase 21 (21-14; D-03, D-21 to D-23; ruling 15; F-B16; G-3): the AI assistance report and the runs behind its figures. */
describe('AI assistance through the typed layer', () => {
  it('reads the ai-assistance report with its period alone, and parses it closed', async () => {
    useMockClient();
    get.mockResolvedValueOnce(response({ data: aiAssistanceReportFixture(6) }));
    await expect(service.getReport('ai-assistance')).resolves.toEqual({ data: aiAssistanceReportFixture(6), error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', { params: { path: { reportKey: 'ai-assistance' } } });

    get.mockResolvedValueOnce(response({ data: aiAssistanceReportFixture(12) }));
    await service.getReport('ai-assistance', { period: 12 });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}', { params: { path: { reportKey: 'ai-assistance' }, query: { period: 12 } } });

    // A row carrying run content, or a figure the contract does not name, is a contract mismatch (G-3).
    const served = aiAssistanceReportFixture(6);
    const mismatch = { data: null, error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation: 'reports.getReport.aiAssistance' } };
    get.mockResolvedValueOnce(response({ data: { ...served, failedLastSevenDays: { ...served.failedLastSevenDays, newest: [{ ...served.failedLastSevenDays.newest[0], contextSummary: {} }] } } }));
    await expect(service.getReport('ai-assistance')).resolves.toEqual(mismatch);
    get.mockResolvedValueOnce(response({ data: { ...served, decisions: [] } }));
    await expect(service.getReport('ai-assistance')).resolves.toEqual(mismatch);
  });

  it('reads the runs behind a figure through the generated path, with its outcome, operation, provider, window and period', async () => {
    useMockClient();
    const records = aiRunRecordsFixture();
    get.mockResolvedValueOnce(response(records));
    await expect(service.getReportRecords('ai-assistance', {})).resolves.toEqual({ data: records, error: null });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', { params: { path: { reportKey: 'ai-assistance' }, query: {} } });

    get.mockResolvedValueOnce(response(aiRunRecordsFixture({ outcome: 'failed', window: '2026-09', period: 12 })));
    await service.getReportRecords('ai-assistance', { outcome: 'failed', operation: 'assessment-draft', provider: 'openai', window: '2026-09', period: 12 });
    expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', {
      params: { path: { reportKey: 'ai-assistance' }, query: { outcome: 'failed', operation: 'assessment-draft', provider: 'openai', window: '2026-09', period: 12 } },
    });

    // Phase 21 code review MD-03: any stored provider name up to 200 characters is sent exactly, so its figure opens its list.
    for (const provider of ['Azure OpenAI', 'ollama:llama3', 'a'.repeat(200)]) {
      get.mockResolvedValueOnce(response(aiRunRecordsFixture({ outcome: 'any', window: 'period', period: 6 })));
      await service.getReportRecords('ai-assistance', { outcome: 'any', provider, window: 'period' });
      expect(get).toHaveBeenLastCalledWith('/v1/reports/{reportKey}/records', {
        params: { path: { reportKey: 'ai-assistance' }, query: { outcome: 'any', provider, window: 'period' } },
      });
    }

    // A row carrying run content is a contract mismatch (G-3).
    const forged = aiRunRecordsFixture();
    get.mockResolvedValueOnce(response({ ...forged, data: { ...forged.data, rows: [{ ...forged.data.rows[0], instruction: 'Rewrite it.' }] } }));
    await expect(service.getReportRecords('ai-assistance', {})).resolves.toMatchObject({ data: null, error: { operation: 'reports.getReportRecords' } });
  });
});
