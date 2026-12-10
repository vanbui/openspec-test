import { formatInstant } from '@/lib/time/format-instant';

import type { AssessmentRating } from '../assessments/assessment-schema';
import { aiRunOperationLabel } from './ai-run-presentation';
import { formatMonth, type AiRunOutcome, type RequestStage } from './metrics-format';
import { aiRunOutcomeLabel, requestStageLabel } from './metrics-status-presentation';
import { reportCopy } from './report-copy';
import { formatReportCount, roundMeasureLabel, roundsDescription } from './report-presentation';
import { REPORT_DEFAULT_PERIODS } from './report-periods';
import type { AiRunRecordOutcome, AiRunRow, RecordsReportKey, ReportRecords, ReportRecordsQuery, RoundMeasureRecord, StageEpisodeRecord, TrendPointRating, TrendPointRecord } from './report-schema';

/*
 * Phase 21 (21-10; D-10, D-12, D-25 to D-27; X-72; 21-UI-SPEC §2.4, §5.2): every word, column, link and row a figure's
 * drill-down shows, worded here so the page and its view only place them. Plain and zod-free: the types come from
 * report-schema.ts, the stage words from metrics-status-presentation.ts and the measure labels from the Cycle times
 * page's own presentation, so the drill-down names a figure exactly as the report does.
 */

/** The page sizes the drill-down offers (Strapi's REPORT_RECORDS_PAGE_SIZES) and the size it reads by default. */
export const drillDownPageSizes = [5, 10, 25, 50] as const;
export const drillDownDefaultPageSize = 25;
/** The visually hidden name of the drill-down's loading skeleton (§12). */
export const drillDownLoadingLabel = 'Loading records';

/** The columns a drill-down may show, keyed so the table island renders each cell from a row view's text. */
export type RecordsColumnKey = 'record' | 'title' | 'round' | 'entered' | 'left' | 'at' | 'value' | 'assessment' | 'ratingThen' | 'ratingNow' | 'released'
  | 'started' | 'operation' | 'startedBy' | 'attempt' | 'outcome' | 'failure';
/** The rating columns a trend point's rows draw as badges (21-UI-SPEC §5.1). */
export type RecordsRatingColumnKey = 'ratingThen' | 'ratingNow';
export type RecordsColumn = { key: RecordsColumnKey; header: string; numeric?: 'magnitude' };

export type RecordsNoun = { one: string; other: string };

/** Phase 21 (21-14; 21-UI-SPEC §5.3): one active filter of a drill-down that declares filters, `{label}: {value}`. */
export type RecordsChip = { id: string; label: string; value: string };

/** The drill-down's header, columns and way back, from the request alone, so the header renders before the read. */
export type RecordsPresentation = {
  reportTitle: string;
  breadcrumbTitle: string;
  title: string;
  description: string;
  recordNoun: RecordsNoun;
  columns: readonly RecordsColumn[];
  /** The column the served order sorts by (§5.2: `Days` for a stage, the value for a measure; §5.1: `Risk` for a trend point). */
  sortedColumn: RecordsColumnKey | null;
  /** The served order's direction: descending, or ascending by Risk number for a trend point (§5.1). */
  sortDirection: 'ascending' | 'descending';
  backHref: string;
  backLabel: string;
  metadataTitle: string;
  /** The filters the list declares, as chips (§5.3; the AI runs only); empty for a drill-down with none. */
  chips: readonly RecordsChip[];
  /** `Clear filters`: the list with its default filters, the period kept; null when the defaults already apply. */
  clearFiltersHref: string | null;
};

/** One row as the table and the phone card draw it: every text, link and caption computed here. */
export type RecordsRowView = {
  id: string;
  number: string;
  href: string;
  cells: Readonly<Partial<Record<RecordsColumnKey, string>>>;
  /** A cell other than the identifier that opens a record (§5.1: the Risk assessment). */
  links?: Readonly<Partial<Record<RecordsColumnKey, string>>>;
  /** A rating cell drawn as its badge; a cell without one keeps its words (`Not rated`, `Closed`, `Withdrawn`). */
  ratings?: Readonly<Partial<Record<RecordsRatingColumnKey, AssessmentRating>>>;
  /** Phase 21 (21-14; §1, §5.3): an AI run's outcome cell drawn as its badges (`Failed`, then `Completed on retry`). */
  outcomes?: readonly AiRunOutcome[];
  /**
   * The phone card: `rating` draws the figure as its badge; `clampTitle` keeps a long statement to three lines. An AI run's
   * card (§5.3) leads with its `operation` and outcome badges, then the record link, `{started by} · Attempt {n} · {instant}`
   * as its caption and the failure text as its title.
   */
  card: { figure: string | null; rating?: AssessmentRating; title: string; caption: string; clampTitle?: boolean; operation?: string };
};

/** The stages whose episodes belong to a risk assessment's round: their rows open the assessment (§5.2). */
const roundStages: ReadonlySet<string> = new Set(['response', 'rework', 'acceptance']);
const dateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' });
const daysFormat = new Intl.NumberFormat('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const scopeKeys = ['assessmentType', 'division', 'businessUnit'] as const;

/** An instant the server sent, shown as its date (X-3; the Cycle times page's form). */
function formatInstantDate(instant: string): string {
  return dateFormat.format(new Date(instant));
}

function roundWords(round: StageEpisodeRecord['round']): string | null {
  return round === null ? null : `${round.kind === 'acceptance' ? 'Acceptance' : 'Response'} round ${round.number}`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The report's own query, the period and its scope, which `Back to {report}` and every page link keep. */
function reportQuery(request: ReportRecordsQuery): URLSearchParams {
  const search = new URLSearchParams();
  if (request.period !== undefined) search.set('period', String(request.period));
  for (const key of scopeKeys) {
    const value = request[key];
    if (value !== undefined) search.set(key, value);
  }
  return search;
}

function withQuery(path: string, search: URLSearchParams): string {
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

/** The figure the request names: a stage's episodes, a measure's rows, an acceptance outcome's rounds or a trend point's Risks. */
type FigureWords = { title: string; description: string; noun: RecordsNoun; columns: RecordsColumn[]; sortedColumn: RecordsColumnKey | null; sortDirection?: 'ascending' };

function stageWords(stage: RequestStage, period: number): FigureWords {
  const label = requestStageLabel(stage);
  const round = roundStages.has(stage);
  return {
    title: `${label}: time in stage`,
    description: `Times in ${lowerFirst(label)} that ended in the last ${period} months, slowest first.`,
    noun: { one: 'episode', other: 'episodes' },
    columns: [
      { key: 'record', header: round ? 'Risk assessment' : 'Request' },
      { key: 'title', header: 'Title' },
      ...(round ? [{ key: 'round', header: 'Round' } as const] : []),
      { key: 'entered', header: 'Entered' },
      { key: 'left', header: 'Left' },
      { key: 'value', header: 'Days', numeric: 'magnitude' },
    ],
    sortedColumn: 'value',
  };
}

/* What each measure's rows count (21-06's reads): a release or an assessment, or one round's response, point or decision. */
const assessmentMeasures: ReadonlySet<string> = new Set(['response-rounds', 'acceptance-rounds']);
const outcomeTitles = Object.freeze({
  any: 'Acceptance rounds in the period',
  recalled: 'Acceptance rounds recalled',
  returned: 'Acceptance rounds returned',
} as const);

function measureWords(request: ReportRecordsQuery, period: number): FigureWords {
  const measure = request.measure ?? 'response-rounds';
  const outcome = measure === 'acceptance-rounds' ? request.roundOutcome : undefined;
  const description = roundsDescription(period);
  if (outcome !== undefined) {
    // An outcome's list is its rounds, newest first: no value to sort by.
    return {
      title: outcomeTitles[outcome],
      description,
      noun: { one: 'round', other: 'rounds' },
      columns: [{ key: 'record', header: 'Risk assessment' }, { key: 'title', header: 'Title' }, { key: 'round', header: 'Round' }, { key: 'at', header: 'Opened' }],
      sortedColumn: null,
    };
  }
  const perAssessment = assessmentMeasures.has(measure);
  const counted = measure === 'response-rounds' || measure === 'acceptance-rounds' || measure === 'contest-points';
  const at: RecordsColumn[] = measure === 'response-rounds' ? [] : [{ key: 'at', header: measure === 'acceptance-rounds' ? 'Released' : 'Closed' }];
  return {
    title: roundMeasureLabel(measure),
    description,
    noun: perAssessment ? { one: 'assessment', other: 'assessments' } : { one: 'round', other: 'rounds' },
    columns: [
      { key: 'record', header: 'Risk assessment' },
      { key: 'title', header: 'Title' },
      ...(perAssessment ? [] : [{ key: 'round', header: 'Round' } as const]),
      ...at,
      { key: 'value', header: counted ? 'Count' : 'Days', numeric: 'magnitude' },
    ],
    sortedColumn: 'value',
  };
}

/*
 * Phase 21 (21-11; D-14; 21-UI-SPEC §5.1): a past trend point names its rating and month; its Risks, sorted by number,
 * show their rating then and now (`Closed` per X-63, `Withdrawn` per X-27) and their release. `not-rated` reads in words.
 */
function trendRatingWords(rating: TrendPointRating): string {
  return rating === 'not-rated' ? 'Not rated' : rating;
}

function trendPointWords(point: string, rating: TrendPointRating): FigureWords {
  const month = formatMonth(`${point}-01`, 'description');
  const words = trendRatingWords(rating);
  return {
    title: `${words} at the end of ${month}`,
    description: `Released Risks that were open and rated ${words} at the end of ${month}, with their rating now.`,
    noun: { one: 'Risk', other: 'Risks' },
    columns: [
      { key: 'record', header: 'Risk' },
      { key: 'title', header: 'Risk statement' },
      { key: 'assessment', header: 'Risk assessment' },
      { key: 'ratingThen', header: 'Rating then' },
      { key: 'ratingNow', header: 'Rating now' },
      { key: 'released', header: 'Released' },
    ],
    sortedColumn: 'record',
    sortDirection: 'ascending',
  };
}

/*
 * Phase 21 (21-14; D-21, D-22, D-26; 21-UI-SPEC §1, §5.3; G-3): the AI runs behind a figure, newest first, each opening
 * the record it ran on. A row shows the run's operation, record, who started it, its attempt, its outcome as §1's badges
 * and 12 §2.2's failure text; never what the AI was given or proposed (G-3), which the served row does not carry.
 */
const aiRunWords: FigureWords = {
  title: 'AI runs',
  description: 'AI runs in your scope, newest first. Retry from the record while CSRM still holds the job.',
  noun: { one: 'run', other: 'runs' },
  columns: [
    { key: 'started', header: 'Started' },
    { key: 'operation', header: 'Operation' },
    { key: 'record', header: 'Record' },
    { key: 'startedBy', header: 'Started by' },
    { key: 'attempt', header: 'Attempt', numeric: 'magnitude' },
    { key: 'outcome', header: 'Outcome' },
    { key: 'failure', header: 'Failure' },
  ],
  sortedColumn: 'started',
};

/** The Outcome filter's words (§5.3): the status outcomes, `All` for every run, then the proposal outcomes. */
const aiRunOutcomeFilterLabels = Object.freeze({
  'failed-or-interrupted': 'Failed or interrupted',
  failed: 'Failed',
  interrupted: 'Interrupted',
  completed: 'Completed',
  any: 'All',
  confirmed: 'Confirmed',
  edited: 'Edited',
  'dismissed-or-rejected': 'Dismissed or rejected',
  lapsed: 'Lapsed',
  'still-proposed': 'Still proposed',
} satisfies Record<AiRunRecordOutcome, string>);

/** §5.3's chips: Outcome and Window always (their defaults shown), Operation and Provider when the link names them. */
function aiRunChips(request: ReportRecordsQuery, period: number): RecordsChip[] {
  const window = request.window ?? '7d';
  const windowChip: RecordsChip = window === '7d' ? { id: 'window', label: 'Window', value: 'Last 7 days' }
    : window === 'period' ? { id: 'window', label: 'Window', value: `Last ${period} months` }
    : { id: 'window', label: 'Month', value: formatMonth(`${window}-01`, 'cell') };
  return [
    { id: 'outcome', label: 'Outcome', value: aiRunOutcomeFilterLabels[request.outcome ?? 'failed-or-interrupted'] },
    ...(request.operation === undefined ? [] : [{ id: 'operation', label: 'Operation', value: aiRunOperationLabel(request.operation) }]),
    ...(request.provider === undefined ? [] : [{ id: 'provider', label: 'Provider', value: request.provider }]),
    windowChip,
  ];
}

/** Whether the AI runs' link names any filter other than its defaults (failed or interrupted, the last 7 days). */
function aiRunFiltered(request: ReportRecordsQuery): boolean {
  return (request.outcome ?? 'failed-or-interrupted') !== 'failed-or-interrupted' || request.operation !== undefined || request.provider !== undefined || (request.window ?? '7d') !== '7d';
}

/**
 * The drill-down's header and columns (§2.4, §5.2): the breadcrumb and page title name the figure, the description its
 * population and window, and `Back to {report}` returns to the report with its period and scope.
 */
export function recordsPresentation(key: RecordsReportKey, request: ReportRecordsQuery): RecordsPresentation {
  const report = reportCopy(key);
  const period = request.period ?? REPORT_DEFAULT_PERIODS[key];
  const words = key === 'ai-assistance' ? aiRunWords
    : key === 'risk-trend' && request.point !== undefined && request.rating !== undefined
      ? trendPointWords(request.point, request.rating)
      : request.stage !== undefined ? stageWords(request.stage, period) : measureWords(request, period);
  const aiRuns = key === 'ai-assistance';
  return {
    reportTitle: report.title,
    breadcrumbTitle: words.title,
    title: words.title,
    description: words.description,
    recordNoun: words.noun,
    columns: words.columns,
    sortedColumn: words.sortedColumn,
    sortDirection: words.sortDirection ?? 'descending',
    backHref: withQuery(`/app/reports/${key}`, reportQuery(request)),
    backLabel: `Back to ${report.title}`,
    metadataTitle: `${words.title} | IdamBox CSRM`,
    chips: aiRuns ? aiRunChips(request, period) : [],
    clearFiltersHref: aiRuns && aiRunFiltered(request) ? withQuery(`/app/reports/${key}/records`, reportQuery(request)) : null,
  };
}

/** The way back from a refused link: the report itself, with nothing the link carried (Z1). */
export function reportHref(key: RecordsReportKey): string {
  return `/app/reports/${key}`;
}

/** The total line's `{n} {records}`, `{n}` the figure as read (§2.4; D-26); the view adds `make up this figure.`. */
export function recordsTotal(total: number, noun: RecordsNoun): string {
  return `${formatReportCount(total)} ${total === 1 ? noun.one : noun.other}`;
}

/** The cleared state (§2.4): the figure changed after the report was read. */
export function recordsCleared(noun: RecordsNoun): { noun: string; description: string } {
  return { noun: noun.other, description: 'The figure has changed since you opened it.' };
}

function stageRowView(stage: RequestStage, record: StageEpisodeRecord, index: number): RecordsRowView {
  const assessment = roundStages.has(stage) && record.assessmentDocumentId !== null && record.assessmentNumber !== null;
  const number = assessment ? record.assessmentNumber ?? record.requestNumber : record.requestNumber;
  const href = assessment
    ? `/app/review/assessments/${encodeURIComponent(record.assessmentDocumentId ?? '')}`
    : `/app/review/requests/${encodeURIComponent(record.requestDocumentId)}`;
  const round = roundWords(record.round);
  const left = formatInstantDate(record.leftAt);
  return {
    id: `${record.requestDocumentId}-${index}`,
    number,
    href,
    cells: {
      record: number,
      title: record.title,
      ...(round === null ? {} : { round }),
      entered: formatInstantDate(record.enteredAt),
      left,
      value: daysFormat.format(record.durationDays),
    },
    card: { figure: `${daysFormat.format(record.durationDays)} days`, title: record.title, caption: `${round ?? requestStageLabel(stage)} · Left ${left}` },
  };
}

function measureRowView(record: RoundMeasureRecord, index: number, period: { atHeader: string | null }): RecordsRowView {
  const round = roundWords(record.round);
  const at = record.at === null ? null : formatInstantDate(record.at);
  const value = record.value === null ? null : record.unit === 'days' ? daysFormat.format(record.value) : formatReportCount(record.value);
  const figure = value === null ? null : record.unit === 'days' ? `${value} days` : value;
  const caption = [round, at === null || period.atHeader === null ? null : `${period.atHeader} ${at}`].filter((part): part is string => part !== null).join(' · ');
  return {
    id: `${record.assessmentDocumentId}-${index}`,
    number: record.assessmentNumber,
    href: `/app/review/assessments/${encodeURIComponent(record.assessmentDocumentId)}`,
    cells: {
      record: record.assessmentNumber,
      title: record.title,
      ...(round === null ? {} : { round }),
      ...(at === null ? {} : { at }),
      ...(value === null ? {} : { value }),
    },
    card: { figure, title: record.title, caption },
  };
}

function trendPointRowView(record: TrendPointRecord): RecordsRowView {
  const released = formatInstantDate(record.released);
  const then = trendRatingWords(record.ratingThen);
  const now = record.ratingNowState === 'closed' ? 'Closed' : record.ratingNowState === 'withdrawn' ? 'Withdrawn' : trendRatingWords(record.ratingNow);
  const ratingThen = record.ratingThen === 'not-rated' ? null : record.ratingThen;
  const ratingNow = record.ratingNowState !== 'open' || record.ratingNow === 'not-rated' ? null : record.ratingNow;
  return {
    id: record.riskDocumentId,
    number: record.riskNumber,
    href: `/app/risks/${encodeURIComponent(record.riskDocumentId)}`,
    cells: { record: record.riskNumber, title: record.riskStatement, assessment: record.assessmentNumber, ratingThen: then, ratingNow: now, released },
    links: { assessment: `/app/review/assessments/${encodeURIComponent(record.assessmentDocumentId)}` },
    ratings: { ...(ratingThen === null ? {} : { ratingThen }), ...(ratingNow === null ? {} : { ratingNow }) },
    card: { figure: now, ...(ratingNow === null ? {} : { rating: ratingNow }), title: record.riskStatement, caption: `Then ${then} · Released ${released}`, clampTitle: true },
  };
}

/*
 * Phase 21 (21-14; D-21, D-22; 21-UI-SPEC §1, §5.3; G-3): one AI run as the runs list and the AI assistance page show it,
 * worded once for both: its operation, the record it ran on, who started it, its attempt, its outcome as §1's badges and
 * 12 §2.2's failure text.
 */
/** 12-10's record destinations: a run opens the record it ran on (its Risk, assessment, questionnaire review or request). */
function aiRunTargetHref(target: AiRunRow['target']): string {
  const id = encodeURIComponent(target.documentId);
  switch (target.kind) {
    case 'risk':
      return `/app/risks/${id}`;
    case 'assessment':
      return `/app/review/assessments/${id}`;
    case 'questionnaire':
      return `/app/review/questionnaires/${id}`;
    case 'request':
      return `/app/review/requests/${id}`;
  }
}

/** 12 §2.2's outcome text: `Failed: {safe message}`, or `Interrupted by a restart`; nothing for any other run. */
function aiRunFailureText(row: Pick<AiRunRow, 'status' | 'failureMessage'>): string {
  if (row.status === 'failed') return row.failureMessage ? `Failed: ${row.failureMessage}` : 'Failed';
  if (row.status === 'interrupted') return 'Interrupted by a restart';
  return '';
}

/** §1's badges for a failed or interrupted run, `Completed on retry` beside a failed attempt whose job later completed. */
function aiRunOutcomes(row: Pick<AiRunRow, 'status' | 'recovery'>): AiRunOutcome[] {
  if (row.status !== 'failed' && row.status !== 'interrupted') return [];
  return row.recovery === 'completed-on-retry' ? [row.status, 'completed-on-retry'] : [row.status];
}

/** One run's words: every text its row, its card and the report's failed-runs list show. */
export type AiRunView = {
  id: string;
  /** `{number} · {title}`: the record the run ran on, the run's link text. */
  record: string;
  href: string;
  started: string;
  operation: string;
  startedBy: string;
  attempt: string | null;
  outcomes: AiRunOutcome[];
  /** The outcome in words, the badges' labels joined, or `Completed` / `Running` for a run that needs no badge. */
  outcome: string;
  failure: string;
  /** §5.3's card line: `{started by} · Attempt {n} · {instant}`. */
  caption: string;
};

/** A run as §5.3 shows it; an instant reads in UTC with its zone named, as the pure module has no viewer zone (X-3). */
export function aiRunView(row: AiRunRow): AiRunView {
  const started = formatInstant(row.startedAt, { zone: null, style: 'date-time' }) ?? 'Not recorded';
  const startedBy = row.startedBy?.displayName ?? 'Not recorded';
  const attempt = row.attempt === null ? null : String(row.attempt);
  const outcomes = aiRunOutcomes(row);
  return {
    id: row.runDocumentId,
    record: `${row.target.number} · ${row.target.title}`,
    href: aiRunTargetHref(row.target),
    started,
    operation: aiRunOperationLabel(row.operation),
    startedBy,
    attempt,
    outcomes,
    outcome: outcomes.length > 0 ? outcomes.map(aiRunOutcomeLabel).join(' · ') : row.status === 'completed' ? 'Completed' : 'Running',
    failure: aiRunFailureText(row),
    caption: [startedBy, attempt === null ? null : `Attempt ${attempt}`, started].filter((part): part is string => part !== null).join(' · '),
  };
}

function aiRunRowView(row: AiRunRow): RecordsRowView {
  const view = aiRunView(row);
  return {
    id: view.id,
    number: view.record,
    href: view.href,
    cells: { started: view.started, operation: view.operation, record: view.record, startedBy: view.startedBy, ...(view.attempt === null ? {} : { attempt: view.attempt }), outcome: view.outcome, failure: view.failure },
    outcomes: view.outcomes,
    card: { figure: null, operation: view.operation, title: view.failure, caption: view.caption },
  };
}

/** The page's rows in the served order, slowest or largest first, each opening its request or assessment (D-26). */
export function recordsRowViews(records: ReportRecords, presentation: Pick<RecordsPresentation, 'columns'>): RecordsRowView[] {
  const { data } = records;
  if (data.kind === 'stage-episodes') return data.rows.map((row, index) => stageRowView(data.figure.stage, row, index));
  if (data.kind === 'trend-point') return data.rows.map(trendPointRowView);
  if (data.kind === 'ai-runs') return data.rows.map(aiRunRowView);
  const atHeader = presentation.columns.find((column) => column.key === 'at')?.header ?? null;
  return data.rows.map((row, index) => measureRowView(row, index, { atHeader }));
}

/** The drill-down's own query for another page or page size: the figure, the period and the scope (§2.4 pagination). */
export function recordsPageHref(key: RecordsReportKey, request: ReportRecordsQuery, page: number, pageSize: number): string {
  const search = new URLSearchParams();
  if (request.stage !== undefined) search.set('stage', request.stage);
  if (request.measure !== undefined) search.set('measure', request.measure);
  if (request.roundOutcome !== undefined) search.set('roundOutcome', request.roundOutcome);
  if (request.point !== undefined) search.set('point', request.point);
  if (request.rating !== undefined) search.set('rating', request.rating);
  // Phase 21 (21-14; D-22): the AI runs' filters.
  if (request.outcome !== undefined) search.set('outcome', request.outcome);
  if (request.operation !== undefined) search.set('operation', request.operation);
  if (request.provider !== undefined) search.set('provider', request.provider);
  if (request.window !== undefined) search.set('window', request.window);
  for (const [name, value] of reportQuery(request)) search.set(name, value);
  if (page > 1) search.set('page', String(page));
  if (pageSize !== drillDownDefaultPageSize) search.set('pageSize', String(pageSize));
  return withQuery(`/app/reports/${key}/records`, search);
}

/**
 * The address's values as the drill-down request reads them: the numbers as numbers, every other value as written, so
 * the shared schema refuses a repeated, unknown or malformed value before any read (Z1's 400). The key is the route's
 * and always stands (U-2): a `key` in the address is a parameter the drill-down does not take, so it is kept apart as
 * `addressKey`, which the closed schema refuses, and never validates the query against another key's rules.
 */
export function recordsRequestInput(key: string, query: Readonly<Record<string, string | string[] | undefined>>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined) continue;
    const numeric = name === 'period' || name === 'page' || name === 'pageSize';
    input[name === 'key' ? 'addressKey' : name] = numeric && typeof value === 'string' && /^[1-9][0-9]{0,6}$/.test(value) ? Number(value) : value;
  }
  input.key = key;
  return input;
}
