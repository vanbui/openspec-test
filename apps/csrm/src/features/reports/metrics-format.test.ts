import { describe, expect, it } from 'vitest';

import {
  ageBandLabel,
  ageBands,
  aiRunOutcomes,
  formatCalendarDays,
  formatFallbackLine,
  formatHistoryLine,
  formatMonth,
  formatPartialMonth,
  formatPercentileShortfall,
  formatRate,
  formatSampleLine,
  formatStatisticDays,
  formatWorkingDays,
  openRequestStages,
  requestStages,
} from './metrics-format';

/* Phase 21 (21-04; X-70, X-71; 21-UI-SPEC "Voice, formats and shared copy rules", §1, §2.3, orchestrator amendment 3, pilot amendment 10). */
describe('the Phase 21 vocabularies', () => {
  it('lists the eight stages, the six a request waits in, the five ageing bands and the three run outcomes, in order', () => {
    expect(requestStages).toEqual(['intake', 'questionnaire', 'drafting', 'response', 'rework', 'acceptance', 'returned-to-draft', 'released']);
    expect(openRequestStages).toEqual(['intake', 'questionnaire', 'drafting', 'response', 'rework', 'acceptance']);
    expect(ageBands).toEqual(['0-2', '3-5', '6-10', 'over-10', 'not-recorded']);
    expect(aiRunOutcomes).toEqual(['failed', 'interrupted', 'completed-on-retry']);
    expect(Object.isFrozen(requestStages) && Object.isFrozen(openRequestStages) && Object.isFrozen(ageBands) && Object.isFrozen(aiRunOutcomes)).toBe(true);
  });

  it('words each ageing band, Over 10 working days in the band and its chip alike', () => {
    expect(ageBands.map(ageBandLabel)).toEqual(['0 to 2 days', '3 to 5 days', '6 to 10 days', 'Over 10 working days', 'Not recorded']);
    expect(ageBandLabel('over-10')).toBe('Over 10 working days');
  });
});

describe('durations and rates', () => {
  it('shows a statistic in days to one decimal, and Not available when there is none', () => {
    expect(formatStatisticDays(24)).toBe('24.0 days');
    expect(formatStatisticDays(3.25)).toBe('3.3 days');
    expect(formatStatisticDays(0)).toBe('0.0 days');
    expect(formatStatisticDays(1204.5)).toBe('1,204.5 days');
    expect(formatStatisticDays(null)).toBe('Not available');
    expect(formatStatisticDays(Number.NaN)).toBe('Not available');
  });

  it('writes queue time in working days and the Requestor’s time in days, with written plurals', () => {
    expect(formatWorkingDays(1)).toBe('1 working day');
    expect(formatWorkingDays(0)).toBe('0 working days');
    expect(formatWorkingDays(12)).toBe('12 working days');
    expect(formatCalendarDays(1)).toBe('1 day');
    expect(formatCalendarDays(3)).toBe('3 days');
    expect(formatCalendarDays(1500)).toBe('1,500 days');
  });

  it('shows a rate to one decimal with a percent sign', () => {
    expect(formatRate(4.2)).toBe('4.2%');
    expect(formatRate(0)).toBe('0.0%');
    expect(formatRate(100)).toBe('100.0%');
    expect(formatRate(null)).toBe('Not available');
  });
});

describe('months', () => {
  it('reads a month as a table cell or in a description, at UTC', () => {
    expect(formatMonth('2026-09-01', 'cell')).toBe('Sept 2026');
    expect(formatMonth('2026-09-01', 'description')).toBe('September 2026');
    expect(formatMonth('2026-01-01', 'cell')).toBe('Jan 2026');
    expect(formatMonth('2026-12-01', 'description')).toBe('December 2026');
  });

  it('marks the current month as to date', () => {
    expect(formatPartialMonth('2026-10-01')).toBe('October 2026 (to date)');
  });
});

describe('samples, the percentile shortfall and the fallback', () => {
  it('names a sample by its size and unit, with written plurals', () => {
    expect(formatSampleLine({ sampleSize: 1, unit: 'episode', truncated: false })).toBe('Across 1 episode');
    expect(formatSampleLine({ sampleSize: 14, unit: 'episode', truncated: false })).toBe('Across 14 episodes');
    expect(formatSampleLine({ sampleSize: 1, unit: 'release', truncated: false })).toBe('Across 1 release');
    expect(formatSampleLine({ sampleSize: 2, unit: 'run', truncated: false })).toBe('Across 2 runs');
  });

  it('adds the cap to a truncated sample', () => {
    expect(formatSampleLine({ sampleSize: 5000, unit: 'run', truncated: true, cap: 5000 })).toBe('Across 5,000 runs. Newest 5,000 only.');
  });

  it('says how many values a 90th percentile still needs', () => {
    expect(formatPercentileShortfall(7)).toBe('7 of 10 needed');
    expect(formatPercentileShortfall(0)).toBe('0 of 10 needed');
  });

  it('says how many release times use the submission date', () => {
    expect(formatFallbackLine(3)).toBe('3 of these use the submission date, because their stage history starts later.');
  });
});

describe('the history line', () => {
  it('names the date history starts, with no count clause at zero', () => {
    expect(formatHistoryLine({ recordedFrom: '2026-10-01', predatingOpen: 0 })).toBe('Stage history recorded from 1 Oct 2026.');
  });

  it('counts the open requests whose stage began earlier, in the singular and the plural', () => {
    expect(formatHistoryLine({ recordedFrom: '2026-10-01', predatingOpen: 1 })).toBe(
      'Stage history recorded from 1 Oct 2026. 1 open request began its stage earlier and isn’t timed.',
    );
    expect(formatHistoryLine({ recordedFrom: '2026-10-01', predatingOpen: 3 })).toBe(
      'Stage history recorded from 1 Oct 2026. 3 open requests began their stage earlier and aren’t timed.',
    );
  });
});
