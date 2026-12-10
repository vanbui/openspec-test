import { describe, expect, it } from 'vitest';

import {
  recordsPageHref,
  recordsPresentation,
  recordsRequestInput,
  recordsRowViews,
  recordsTotal,
} from './report-records-presentation';
import { aiRunRecordsFixture, roundMeasureRecordsFixture, stageEpisodeRecordsFixture, trendPointRecordsFixture } from './test-fixtures';

/*
 * Phase 21 (21-10; D-10, D-12, D-26; X-72; 21-UI-SPEC §2.4, §5.2): every word, column and link of a figure's drill-down,
 * from the request alone for the header and from the served rows for the table.
 */
describe('the drill-down presentation', () => {
  it('names a stage’s episodes, their window and the way back with the report’s period and scope', () => {
    const presentation = recordsPresentation('cycle-times', { stage: 'intake', period: 12, division: 'Retail Banking' });

    expect(presentation).toMatchObject({
      reportTitle: 'Cycle times',
      breadcrumbTitle: 'Intake: time in stage',
      title: 'Intake: time in stage',
      description: 'Times in intake that ended in the last 12 months, slowest first.',
      recordNoun: { one: 'episode', other: 'episodes' },
      backHref: '/app/reports/cycle-times?period=12&division=Retail+Banking',
      backLabel: 'Back to Cycle times',
      metadataTitle: 'Intake: time in stage | IdamBox CSRM',
      sortedColumn: 'value',
    });
    expect(presentation.columns.map((column) => column.header)).toEqual(['Request', 'Title', 'Entered', 'Left', 'Days']);
    // Without a period the report reads six months, and the way back carries nothing the link did not.
    expect(recordsPresentation('cycle-times', { stage: 'drafting' })).toMatchObject({
      description: 'Times in drafting that ended in the last 6 months, slowest first.',
      backHref: '/app/reports/cycle-times',
    });
  });

  it('opens a round stage’s assessment and shows its round', () => {
    const presentation = recordsPresentation('cycle-times', { stage: 'rework', period: 6 });
    expect(presentation.title).toBe('Rework: time in stage');
    expect(presentation.columns.map((column) => column.header)).toEqual(['Risk assessment', 'Title', 'Round', 'Entered', 'Left', 'Days']);
    const [first] = recordsRowViews(stageEpisodeRecordsFixture({ stage: 'rework', total: 3 }), presentation);
    expect(first).toMatchObject({
      number: 'ASM-2026-0001',
      href: '/app/review/assessments/assessment-0001',
      cells: { record: 'ASM-2026-0001', title: 'Request 0001', round: 'Response round 1', entered: '1 Oct 2026', left: '2 Nov 2026', value: '30.5' },
      card: { figure: '30.5 days', title: 'Request 0001', caption: 'Response round 1 · Left 2 Nov 2026' },
    });
    expect(recordsPresentation('cycle-times', { stage: 'response' }).title).toBe('Response round: time in stage');
  });

  it('lists a stage’s episodes in the served order, each opening its request', () => {
    const presentation = recordsPresentation('cycle-times', { stage: 'intake' });
    const rows = recordsRowViews(stageEpisodeRecordsFixture({ total: 12 }), presentation);
    expect(rows.map((row) => row.number)).toEqual(Array.from({ length: 12 }, (_, index) => `REQ-2026-${String(index + 1).padStart(4, '0')}`));
    expect(rows[0]).toMatchObject({
      href: '/app/review/requests/request-0001',
      card: { figure: '30.5 days', title: 'Request 0001', caption: 'Intake · Left 2 Nov 2026' },
    });
    expect(rows[0]?.cells.round).toBeUndefined();
  });

  it('names a round measure by its report label, with its counted value and the instant it closed', () => {
    const contest = recordsPresentation('cycle-times', { measure: 'contest-points', period: 12 });
    expect(contest).toMatchObject({ title: 'Contest points per acceptance round', description: 'Response and acceptance rounds in the last 12 months.', recordNoun: { one: 'round', other: 'rounds' } });
    expect(contest.columns.map((column) => column.header)).toEqual(['Risk assessment', 'Title', 'Round', 'Closed', 'Count']);
    expect(recordsRowViews(roundMeasureRecordsFixture({ measure: 'contest-points' }), contest)[0]).toMatchObject({
      href: '/app/review/assessments/assessment-0301',
      cells: { record: 'ASM-2026-0301', round: 'Acceptance round 1', at: '3 Nov 2026', value: '3' },
      card: { figure: '3', caption: 'Acceptance round 1 · Closed 3 Nov 2026' },
    });

    const days = recordsPresentation('cycle-times', { measure: 'days-to-response' });
    expect(days.columns.map((column) => column.header)).toEqual(['Risk assessment', 'Title', 'Round', 'Closed', 'Days']);
    expect(recordsRowViews(roundMeasureRecordsFixture({ measure: 'days-to-response' }), days)[0]?.card.figure).toBe('3.5 days');

    // A per-assessment count serves no instant for response rounds, and the release date for acceptance rounds.
    expect(recordsPresentation('cycle-times', { measure: 'response-rounds' }).columns.map((column) => column.header)).toEqual(['Risk assessment', 'Title', 'Count']);
    expect(recordsPresentation('cycle-times', { measure: 'acceptance-rounds' })).toMatchObject({ title: 'Acceptance rounds per release', recordNoun: { one: 'assessment', other: 'assessments' } });
  });

  it('lists an acceptance outcome’s rounds with the instant each opened and no value', () => {
    const recalled = recordsPresentation('cycle-times', { measure: 'acceptance-rounds', roundOutcome: 'recalled' });
    expect(recalled).toMatchObject({ title: 'Acceptance rounds recalled', recordNoun: { one: 'round', other: 'rounds' }, sortedColumn: null });
    expect(recalled.columns.map((column) => column.header)).toEqual(['Risk assessment', 'Title', 'Round', 'Opened']);
    expect(recordsRowViews(roundMeasureRecordsFixture({ measure: 'acceptance-rounds', roundOutcome: 'recalled' }), recalled)[0]?.card).toEqual({
      figure: null, title: 'Request 0301', caption: 'Acceptance round 1 · Opened 3 Nov 2026',
    });
  });

  it('states the total as the figure’s records', () => {
    expect(recordsTotal(12, { one: 'episode', other: 'episodes' })).toBe('12 episodes');
    expect(recordsTotal(1, { one: 'episode', other: 'episodes' })).toBe('1 episode');
    expect(recordsTotal(5000, { one: 'round', other: 'rounds' })).toBe('5,000 rounds');
  });

  it('keeps the figure, the period and the scope in every page link', () => {
    const request = { stage: 'intake' as const, period: 12 as const, division: 'Retail Banking' };
    expect(recordsPageHref('cycle-times', request, 2, 5)).toBe('/app/reports/cycle-times/records?stage=intake&period=12&division=Retail+Banking&page=2&pageSize=5');
    expect(recordsPageHref('cycle-times', request, 1, 25)).toBe('/app/reports/cycle-times/records?stage=intake&period=12&division=Retail+Banking');
    expect(recordsPageHref('cycle-times', { measure: 'acceptance-rounds', roundOutcome: 'returned' }, 1, 10)).toBe('/app/reports/cycle-times/records?measure=acceptance-rounds&roundOutcome=returned&pageSize=10');
  });

  it('reads the address’s numbers as numbers and leaves every other value for the shared schema to refuse', () => {
    expect(recordsRequestInput('cycle-times', { stage: 'intake', period: '12', page: '2', pageSize: '5' })).toEqual({ key: 'cycle-times', stage: 'intake', period: 12, page: 2, pageSize: 5 });
    expect(recordsRequestInput('cycle-times', { stage: ['intake', 'drafting'], period: '012', page: 'x' })).toEqual({ key: 'cycle-times', stage: ['intake', 'drafting'], period: '012', page: 'x' });
  });

  /* U-2 (21-SECURITY): the route's key always stands; an address `key` is kept apart, as a parameter the schema refuses. */
  it('never lets a key in the address override the route’s key', () => {
    const input = recordsRequestInput('cycle-times', { key: 'risk-trend', point: '2026-03', rating: 'High' });
    expect(input.key).toBe('cycle-times');
    expect(input).toEqual({ key: 'cycle-times', addressKey: 'risk-trend', point: '2026-03', rating: 'High' });
  });
});

/* Phase 21 (21-11; D-14, D-26; X-72; 21-UI-SPEC §5.1): a past trend point's Risks, with their rating then and now. */
describe('the trend point drill-down presentation', () => {
  it('names the point by its rating and month, its population, and the way back with the period and the scope', () => {
    const presentation = recordsPresentation('risk-trend', { point: '2026-03', rating: 'High', period: 12, division: 'Retail Banking' });

    expect(presentation).toMatchObject({
      reportTitle: 'Risk trend',
      breadcrumbTitle: 'High at the end of March 2026',
      title: 'High at the end of March 2026',
      description: 'Released Risks that were open and rated High at the end of March 2026, with their rating now.',
      recordNoun: { one: 'Risk', other: 'Risks' },
      backHref: '/app/reports/risk-trend?period=12&division=Retail+Banking',
      backLabel: 'Back to Risk trend',
      metadataTitle: 'High at the end of March 2026 | IdamBox CSRM',
      // Sorted by Risk number, ascending (§5.1).
      sortedColumn: 'record',
      sortDirection: 'ascending',
    });
    expect(presentation.columns.map((column) => column.header)).toEqual(['Risk', 'Risk statement', 'Risk assessment', 'Rating then', 'Rating now', 'Released']);
    // Not rated reads in words; without a period the way back reads the trend's own default.
    expect(recordsPresentation('risk-trend', { point: '2025-12', rating: 'not-rated' })).toMatchObject({
      title: 'Not rated at the end of December 2025',
      description: 'Released Risks that were open and rated Not rated at the end of December 2025, with their rating now.',
      backHref: '/app/reports/risk-trend',
    });
    // A cycle-times figure keeps its descending cue.
    expect(recordsPresentation('cycle-times', { stage: 'intake' })).toMatchObject({ sortedColumn: 'value', sortDirection: 'descending' });
  });

  it('lists the point’s Risks by number, each opening its Risk, with its assessment, rating then and now and its release', () => {
    const presentation = recordsPresentation('risk-trend', { point: '2026-03', rating: 'High' });
    const rows = recordsRowViews(trendPointRecordsFixture(), presentation);

    expect(rows.map((row) => row.number)).toEqual(['RSK-2026-0011', 'RSK-2026-0012', 'RSK-2026-0013']);
    expect(rows[0]).toMatchObject({
      href: '/app/risks/risk-0011',
      cells: { record: 'RSK-2026-0011', title: 'Risk statement 0011', assessment: 'ASM-2026-0007', ratingThen: 'High', ratingNow: 'High', released: '10 Feb 2026' },
      links: { assessment: '/app/review/assessments/assessment-0007' },
      ratings: { ratingThen: 'High', ratingNow: 'High' },
      card: { figure: 'High', rating: 'High', title: 'Risk statement 0011', caption: 'Then High · Released 10 Feb 2026', clampTitle: true },
    });
    expect(rows[1]).toMatchObject({ cells: { ratingThen: 'High', ratingNow: 'Moderate' }, ratings: { ratingThen: 'High', ratingNow: 'Moderate' } });
    // A Risk closed since reads Closed now (X-63), with no rating badge.
    expect(rows[2]).toMatchObject({ cells: { ratingNow: 'Closed' }, card: { figure: 'Closed', caption: 'Then High · Released 10 Feb 2026' } });
    expect(rows[2]?.ratings).toEqual({ ratingThen: 'High' });
    expect(rows[2]?.card.rating).toBeUndefined();
  });

  it('reads a withdrawn Risk in X-27’s form and a Risk with no rating in words', () => {
    const presentation = recordsPresentation('risk-trend', { point: '2026-03', rating: 'not-rated' });
    const records = trendPointRecordsFixture();
    const row = records.data.rows[0]!;
    const rows = recordsRowViews({ ...records, data: { ...records.data, rows: [
      { ...row, ratingThen: 'not-rated', ratingNow: 'not-rated' },
      { ...row, riskDocumentId: 'risk-0014', riskNumber: 'RSK-2026-0014', ratingNow: 'Low', ratingNowState: 'withdrawn' },
    ] } }, presentation);

    expect(rows[0]).toMatchObject({ cells: { ratingThen: 'Not rated', ratingNow: 'Not rated' }, card: { figure: 'Not rated', caption: 'Then Not rated · Released 10 Feb 2026' } });
    expect(rows[0]?.ratings).toEqual({});
    expect(rows[1]).toMatchObject({ cells: { ratingNow: 'Withdrawn' }, card: { figure: 'Withdrawn' } });
  });

  it('keeps the point, the rating, the period and the scope in every page link', () => {
    expect(recordsPageHref('risk-trend', { point: '2026-03', rating: 'High', period: 12, assessmentType: 'BAU' }, 2, 5))
      .toBe('/app/reports/risk-trend/records?point=2026-03&rating=High&period=12&assessmentType=BAU&page=2&pageSize=5');
    expect(recordsPageHref('risk-trend', { point: '2026-03', rating: 'not-rated' }, 1, 25)).toBe('/app/reports/risk-trend/records?point=2026-03&rating=not-rated');
    expect(recordsRequestInput('risk-trend', { point: '2026-03', rating: 'High', period: '6' })).toEqual({ key: 'risk-trend', point: '2026-03', rating: 'High', period: 6 });
  });
});

/* Phase 21 (21-14; D-21, D-22, D-26; 21-UI-SPEC §1, §5.3; G-3): the AI runs behind an AI assistance figure. */
describe('the AI runs drill-down presentation', () => {
  it('names the runs, their scope and the way back with the period, with the Outcome and Window chips at their defaults', () => {
    const presentation = recordsPresentation('ai-assistance', {});

    expect(presentation).toMatchObject({
      reportTitle: 'AI assistance',
      breadcrumbTitle: 'AI runs',
      title: 'AI runs',
      description: 'AI runs in your scope, newest first. Retry from the record while CSRM still holds the job.',
      recordNoun: { one: 'run', other: 'runs' },
      backHref: '/app/reports/ai-assistance',
      backLabel: 'Back to AI assistance',
      metadataTitle: 'AI runs | IdamBox CSRM',
      sortedColumn: 'started',
      sortDirection: 'descending',
      clearFiltersHref: null,
    });
    expect(presentation.columns.map((column) => column.header)).toEqual(['Started', 'Operation', 'Record', 'Started by', 'Attempt', 'Outcome', 'Failure']);
    expect(presentation.chips.map((chip) => `${chip.label}: ${chip.value}`)).toEqual(['Outcome: Failed or interrupted', 'Window: Last 7 days']);
  });

  it('shows each filter the link names as a chip, a month as `Month: Sept 2026`, and clears back to the defaults with the period kept', () => {
    const month = recordsPresentation('ai-assistance', { window: '2026-09', period: 12 });
    expect(month.chips.map((chip) => `${chip.label}: ${chip.value}`)).toEqual(['Outcome: Failed or interrupted', 'Month: Sept 2026']);
    expect(month.clearFiltersHref).toBe('/app/reports/ai-assistance/records?period=12');
    expect(month.backHref).toBe('/app/reports/ai-assistance?period=12');

    const narrowed = recordsPresentation('ai-assistance', { outcome: 'failed', operation: 'assessment-draft', provider: 'openai', window: 'period', period: 6 });
    expect(narrowed.chips.map((chip) => `${chip.label}: ${chip.value}`)).toEqual(['Outcome: Failed', 'Operation: Assessment draft', 'Provider: openai', 'Window: Last 6 months']);
    expect(narrowed.clearFiltersHref).toBe('/app/reports/ai-assistance/records?period=6');
    expect(recordsPresentation('ai-assistance', { outcome: 'still-proposed', window: 'period' }).chips[0]).toMatchObject({ label: 'Outcome', value: 'Still proposed' });
    expect(recordsPresentation('ai-assistance', { outcome: 'any', window: 'period' }).chips[0]).toMatchObject({ label: 'Outcome', value: 'All' });
    // No other drill-down declares filters.
    expect(recordsPresentation('cycle-times', { stage: 'intake' })).toMatchObject({ chips: [], clearFiltersHref: null });
  });

  it('lists each run newest first, opening the record it ran on, with its outcome badges and failure text, and no run content', () => {
    const presentation = recordsPresentation('ai-assistance', {});
    const rows = recordsRowViews(aiRunRecordsFixture(), presentation);

    expect(rows.map((row) => row.href)).toEqual(['/app/review/requests/request-0042', '/app/review/assessments/assessment-0007', '/app/risks/risk-0011']);
    expect(rows[0]).toMatchObject({
      number: 'REQ-2026-0042 · Payroll platform renewal',
      cells: { started: '3 Dec 2026, 9:00 am UTC', operation: 'Questionnaire generation', record: 'REQ-2026-0042 · Payroll platform renewal', startedBy: 'Bob Doe', attempt: '1', outcome: 'Failed', failure: 'Failed: The provider did not answer.' },
      outcomes: ['failed'],
      card: { operation: 'Questionnaire generation', title: 'Failed: The provider did not answer.', caption: 'Bob Doe · Attempt 1 · 3 Dec 2026, 9:00 am UTC' },
    });
    // A failed attempt whose job later completed shows Completed on retry beside Failed (F-W19); a run with no job never does.
    expect(rows[1]).toMatchObject({ outcomes: ['failed', 'completed-on-retry'], cells: { outcome: 'Failed · Completed on retry' } });
    expect(rows[2]).toMatchObject({ outcomes: ['interrupted'], cells: { startedBy: 'Not recorded', attempt: '2', failure: 'Interrupted by a restart' } });
    // G-3: nothing but the allow-listed facts reaches a cell or a card.
    expect(JSON.stringify(rows)).not.toMatch(/instruction|contextSummary|proposal|decisions/);
  });

  it('keeps the outcome, operation, provider, window and period in every page link, and reads them from the address', () => {
    expect(recordsPageHref('ai-assistance', { outcome: 'failed', operation: 'assessment-draft', provider: 'openai', window: '2026-09', period: 12 }, 2, 5))
      .toBe('/app/reports/ai-assistance/records?outcome=failed&operation=assessment-draft&provider=openai&window=2026-09&period=12&page=2&pageSize=5');
    expect(recordsPageHref('ai-assistance', {}, 1, 25)).toBe('/app/reports/ai-assistance/records');
    expect(recordsRequestInput('ai-assistance', { outcome: 'any', window: 'period', period: '12' })).toEqual({ key: 'ai-assistance', outcome: 'any', window: 'period', period: 12 });
  });
});
