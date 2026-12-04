/*
 * Phase 21 (21-04; X-70, X-71; D-06, D-08, D-09, D-11, D-12, D-26; 21-UI-SPEC "Voice, formats and shared copy rules",
 * §1, §2.3, orchestrator amendment 3 and pilot amendment 10): the one formatter for every Phase 21 duration, rate,
 * month, sample, ageing band and history line, so no figure is worded in JSX. Zod-free and without `server-only`, so a
 * client island can import it (R-08-34). The vocabularies mirror the server's closed lists (REQUEST_STAGES,
 * OPEN_REQUEST_STAGES, AGEING_BANDS and the run outcomes), whose parsers validate the values these words describe.
 */

/** Every process stage a request can be in, in the order a request moves through them (§1). */
export const requestStages = Object.freeze([
  'intake',
  'questionnaire',
  'drafting',
  'response',
  'rework',
  'acceptance',
  'returned-to-draft',
  'released',
] as const);
export type RequestStage = (typeof requestStages)[number];

/** The stages a request waits in: the queue's stage filter and ageing read these only. */
export const openRequestStages = Object.freeze(['intake', 'questionnaire', 'drafting', 'response', 'rework', 'acceptance'] as const satisfies readonly RequestStage[]);
export type OpenRequestStage = (typeof openRequestStages)[number];

/** Working days in the current stage, by band; `not-recorded` when the stage began before its history (D-08, D-12). */
export const ageBands = Object.freeze(['0-2', '3-5', '6-10', 'over-10', 'not-recorded'] as const);
export type AgeBand = (typeof ageBands)[number];

/** An AI run's outcome where it needs the Security Analyst, or a failed attempt whose job later completed (D-21). */
export const aiRunOutcomes = Object.freeze(['failed', 'interrupted', 'completed-on-retry'] as const);
export type AiRunOutcome = (typeof aiRunOutcomes)[number];

/** The fewest values a 90th percentile is shown from (D-09; the server's STAGE_PERCENTILE_MIN_SAMPLE). */
const percentileMinSample = 10;

const countFormat = new Intl.NumberFormat('en-AU');
const oneDecimalFormat = new Intl.NumberFormat('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const monthFormats = {
  cell: new Intl.DateTimeFormat('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
  description: new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
} as const;
const calendarDateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' });

const notAvailable = 'Not available';

/** A calendar date the server sent (`YYYY-MM-DD`), read at UTC midnight so it never slips a day in any zone. */
function utcCalendarDate(isoDate: string): Date {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);
}

function plural(count: number, one: string, other: string): string {
  return count === 1 ? one : other;
}

function hasValue(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** A median or 90th percentile in days to one decimal (`24.0 days`), or `Not available` when there is none. */
export function formatStatisticDays(value: number | null): string {
  return hasValue(value) ? `${oneDecimalFormat.format(value)} days` : notAvailable;
}

/** Time in a stage in queues and ageing: `{n} working day|days`. */
export function formatWorkingDays(count: number): string {
  return `${countFormat.format(count)} ${plural(count, 'working day', 'working days')}`;
}

/** The Requestor's time with the Security Analyst, in whole days: `{n} day|days`. */
export function formatCalendarDays(count: number): string {
  return `${countFormat.format(count)} ${plural(count, 'day', 'days')}`;
}

/** A rate to one decimal with a percent sign (`4.2%`), or `Not available` when there is none. */
export function formatRate(value: number | null): string {
  return hasValue(value) ? `${oneDecimalFormat.format(value)}%` : notAvailable;
}

/** A month the server sent, X-3's calendar forms: `Sept 2026` in a table cell, `September 2026` in a description. */
export function formatMonth(monthStart: string, form: 'cell' | 'description'): string {
  return monthFormats[form].format(utcCalendarDate(monthStart));
}

/** The current month, which is still running: `October 2026 (to date)` (07 §4.4). */
export function formatPartialMonth(monthStart: string): string {
  return `${formatMonth(monthStart, 'description')} (to date)`;
}

export type SampleUnit = 'episode' | 'release' | 'run';

const sampleUnits = {
  episode: ['episode', 'episodes'],
  release: ['release', 'releases'],
  run: ['run', 'runs'],
} as const satisfies Record<SampleUnit, readonly [string, string]>;

export type SampleLineInput =
  | { sampleSize: number; unit: SampleUnit; truncated: false; cap?: number }
  | { sampleSize: number; unit: SampleUnit; truncated: true; cap: number };

/** The sample a median, percentile or rate reads: `Across {k} {unit}`, then `Newest {cap} only.` when it is capped. */
export function formatSampleLine(input: SampleLineInput): string {
  const [one, other] = sampleUnits[input.unit];
  const across = `Across ${countFormat.format(input.sampleSize)} ${plural(input.sampleSize, one, other)}`;
  return input.truncated ? `${across}. Newest ${countFormat.format(input.cap)} only.` : across;
}

/** A 90th percentile under ten values shows `Not available`, supported by how many values it has: `{k} of 10 needed`. */
export function formatPercentileShortfall(sampleSize: number): string {
  return `${countFormat.format(sampleSize)} of ${percentileMinSample} needed`;
}

/** Time to release when some releases fall back to their submission date (D-11). */
export function formatFallbackLine(count: number): string {
  return `${countFormat.format(count)} of these use the submission date, because their stage history starts later.`;
}

export type HistoryLineInput = {
  /** The calendar date the stage history starts (`YYYY-MM-DD`). */
  recordedFrom: string;
  /** Open requests whose current stage began before that date, so are not timed. */
  predatingOpen: number;
};

/** The history line under a description (§2.3); the count clause only above zero. */
export function formatHistoryLine({ predatingOpen, recordedFrom }: HistoryLineInput): string {
  const recorded = `Stage history recorded from ${calendarDateFormat.format(utcCalendarDate(recordedFrom))}.`;
  if (!(predatingOpen > 0)) return recorded;
  const count = countFormat.format(predatingOpen);
  return predatingOpen === 1
    ? `${recorded} ${count} open request began its stage earlier and isn’t timed.`
    : `${recorded} ${count} open requests began their stage earlier and aren’t timed.`;
}

const ageBandLabels = Object.freeze({
  '0-2': '0 to 2 days',
  '3-5': '3 to 5 days',
  '6-10': '6 to 10 days',
  'over-10': 'Over 10 working days',
  'not-recorded': 'Not recorded',
} satisfies Record<AgeBand, string>);

/** An ageing band's words, in the band and its chip alike (orchestrator amendment 3; pilot amendment 10). */
export function ageBandLabel(band: AgeBand): string {
  return ageBandLabels[band];
}
