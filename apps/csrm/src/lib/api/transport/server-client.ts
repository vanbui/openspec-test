import 'server-only';
import { createStrapiClient as createSharedStrapiClient, parseStrapiRestBase as parseSharedStrapiRestBase } from '@idambox/strapi-client';
import type { Client } from 'openapi-fetch';
import { resolveSessionRuntimeMode } from '@/lib/auth/development-runtime';
import {
  developmentFixtureIdentityForRole,
  getSessionAdapter,
} from '@/lib/auth/development-session-adapter';
import { ATTACHMENT_DETECTION_PATTERN, isConflictReason, type ConflictReason } from '../conflict-reasons';
import type { paths } from '../generated/schema';

export type StrapiClient = Client<paths>;

/**
 * What a refused import file was found to hold (Phase 19 D-26, D-27): the file's own headers and the display labels the
 * refusal concerns (at most 20 strings of at most 200 characters), the separator it used in place of a comma, and the
 * rows or bytes it held, and for a CSV the parser cannot read, the line it failed on. Closed and bounded as the contract
 * publishes it; never a cell value.
 */
export type ImportRefusalFound = {
  readonly headers?: readonly string[];
  readonly labels?: readonly string[];
  readonly delimiter?: 'semicolon' | 'tab';
  readonly rows?: number;
  readonly bytes?: number;
  /** The 1-based source line a CSV failed to parse on; kept beside IMPORT_CSV_MALFORMED only (the import record's 2026-10-17 amendment). */
  readonly line?: number;
};

export type TransportError = {
  message: string;
  status?: number;
  /** The closed-list rule a refusal named (see normalizeTransportError); absent for any other failure or an unknown value. */
  reason?: ConflictReason;
  /** The scanner's name for the malware a 422 ATTACHMENT_MALWARE_FOUND found, only when it matches the contract's pattern. */
  detection?: string;
  /** The rows a refused export would hold, beside a 422 EXPORT_ROW_LIMIT only, as a non-negative safe integer. */
  rowCount?: number;
  /** The most rows one export may hold, beside a 422 EXPORT_ROW_LIMIT only, as a non-negative safe integer. */
  rowCap?: number;
  /** The export vocabulary key of the first column with a cell too long for Excel, beside a 422 EXPORT_CELL_TOO_LONG only. */
  column?: string;
  /** The most characters one xlsx text cell may hold, beside a 422 EXPORT_CELL_TOO_LONG only, as a non-negative safe integer. */
  cellLimit?: number;
  /** What a refused import file held, beside an IMPORT_ reason only, closed and bounded, its strings cleaned of controls. */
  found?: ImportRefusalFound;
  /**
   * Phase 17.1 (17.1-14; 17.1-UI-SPEC §12 V5): the active risks a 409 RELEASE_NOT_READY names (details.risks), each with
   * its number and who its decision waits on, by display name, only when the list is the contract's closed and bounded one.
   */
  waitingRisks?: readonly ReleaseWaitingRisk[];
  /**
   * Phase 17.2 (17.2-UI-SPEC §12 W4): the open contest points a 409 RELEASE_NOT_READY names (details.contestPoints), by
   * number as served, only when the list is the contract's closed and bounded one.
   */
  contestPoints?: readonly number[];
  /**
   * Phase 17.1 (17.1-14; 17.1-UI-SPEC §12 V2): beside a 409 EXECUTIVE_APPROVER_NOT_ELIGIBLE only, the Risk it names
   * (details.riskId, a bounded id) and why the person can't approve it (details.eligibility, from the contract's closed list).
   */
  refusedRiskId?: string;
  eligibility?: ExecutiveApproverEligibility;
  /**
   * Phase 17.1 (17.1-15; 17.1-UI-SPEC §12 V4; new decision 23): beside a decision batch's per-item 409, the Risk it names
   * is `refusedRiskId` (details.riskId, a bounded id), and beside DECISION_NOT_AVAILABLE only, why (details.because, from
   * the contract's closed list).
   */
  decisionBecause?: DecisionBecause;
  /**
   * Phase 17.2 (17.2-UI-SPEC pilot amendment 5; 17.2-PLAN-CHECK ruling 24): beside a 409 CONTEST_POINT_LIMIT only, which
   * bound refused the act (details.limit), from the contract's closed list.
   */
  contestLimit?: ContestPointLimit;
  /**
   * Phase 18 (18-11; RiskChangesConflictErrorResponse): beside a 409 RISK_CHANGES_CONFLICT only, every stale cell of the
   * refused save (details.conflicts), only when the list is the contract's closed and bounded one.
   */
  conflicts?: readonly ServedCellConflict[];
  /**
   * Phase 18 (18-11; RiskChangesInvalidErrorResponse): beside a 400 RISK_CHANGES_INVALID only, every invalid cell of the
   * refused save (details.cells) with its closed reason, only when the list is the contract's closed and bounded one.
   */
  cells?: readonly ServedCellError[];
  /**
   * Phase 18 (18-19; RiskImportDriftedErrorResponse): beside a 409 RISK_IMPORT_DRIFTED only, the drifted risks' numbers
   * (details.driftedRiskNumbers), only when the list is the contract's closed and bounded one; X3 counts them.
   */
  driftedRiskNumbers?: readonly string[];
  /**
   * Phase 22 (22-20; D-10; 22-UI-SPEC §12 AA1): beside a 400 CONFIGURATION_INVALID only, each problem of the refused
   * change (details.problems), only as closed ConfigurationProblem objects (a bounded path, a code from the closed list).
   */
  problems?: readonly ServedConfigurationProblem[];
  /**
   * Phase 22 (22-20; D-10): beside a 409 CONFIGURATION_CHANGED only, the setting as it now stands (details.current), as a
   * plain object; the configuration action parses it with the setting's own closed parser before anything shows it.
   */
  current?: Readonly<Record<string, unknown>>;
  /**
   * Phase 22 (22-21; 22-UI-SPEC §12 AA2): beside a 409 LIST_LABEL_IN_USE only, how many requests hold the entry
   * (details.usedOn), as a non-negative safe integer.
   */
  usedOn?: number;
  /**
   * Phase 22 (22-24; 22-UI-SPEC §12 AA4): beside a 409 MANUAL_START_NOT_AVAILABLE only, why the start without AI isn't
   * available (details.because), from the contract's closed list.
   */
  manualStartBecause?: ManualStartBecause;
  kind?: 'response-contract-mismatch';
  operation?: string;
};
/** A base or a stored value as the contract compares it: a string, a number, a boolean or null. */
export type ServedCellValue = string | number | boolean | null;
/** RiskCellConflict: one stale cell, its base and the value stored now, with who last changed it and when. */
export type ServedCellConflict = {
  readonly riskId: string;
  readonly field: string;
  readonly base: ServedCellValue;
  readonly current: ServedCellValue;
  readonly changedBy: { readonly documentId: string; readonly displayName: string } | null;
  readonly changedAt: string | null;
};
/** RiskCellReason: why one cell of a change set is invalid (closed list). */
export type ServedCellReason =
  | 'SCALE_VALUE_INVALID' | 'RATING_SCALE_VALUES_REQUIRED' | 'RATING_OVERRIDE_REASON_REQUIRED' | 'DATE_INVALID' | 'VALUE_REQUIRED'
  | 'VALUE_TOO_LONG' | 'VALUE_NOT_ALLOWED' | 'RECORD_NOT_FOUND' | 'OWNER_NOT_ELIGIBLE' | 'OWNER_IS_ASSIGNED_ANALYST'
  | 'EXECUTIVE_APPROVER_NOT_ELIGIBLE' | 'EXECUTIVE_APPROVER_NOT_NEEDED' | 'DECISION_FIELD_NOT_WRITABLE' | 'CONTROL_ALREADY_ON_RISK';
const CELL_REASONS: ReadonlySet<string> = new Set<ServedCellReason>([
  'SCALE_VALUE_INVALID', 'RATING_SCALE_VALUES_REQUIRED', 'RATING_OVERRIDE_REASON_REQUIRED', 'DATE_INVALID', 'VALUE_REQUIRED',
  'VALUE_TOO_LONG', 'VALUE_NOT_ALLOWED', 'RECORD_NOT_FOUND', 'OWNER_NOT_ELIGIBLE', 'OWNER_IS_ASSIGNED_ANALYST',
  'EXECUTIVE_APPROVER_NOT_ELIGIBLE', 'EXECUTIVE_APPROVER_NOT_NEEDED', 'DECISION_FIELD_NOT_WRITABLE', 'CONTROL_ALREADY_ON_RISK',
]);
/** One invalid cell: its existing risk or its new row (a create's key), its field and its closed reason. */
export type ServedCellError = { readonly riskId?: string; readonly newRowKey?: string; readonly field: string; readonly reason: ServedCellReason };

/** ConfigurationProblem: where a refused configuration change breaks a rule, and which rule (closed list). */
export type ServedConfigurationProblem = { readonly path: string; readonly code: ServedConfigurationProblemCode };
export type ServedConfigurationProblemCode =
  | 'required' | 'too-long' | 'not-allowed' | 'not-increasing' | 'band-empty' | 'authority-weakens'
  | 'treatment-dropped' | 'interval-lengthens' | 'out-of-range' | 'not-integer';
const CONFIGURATION_PROBLEM_CODES: ReadonlySet<string> = new Set<ServedConfigurationProblemCode>([
  'required', 'too-long', 'not-allowed', 'not-increasing', 'band-empty', 'authority-weakens',
  'treatment-dropped', 'interval-lengthens', 'out-of-range', 'not-integer',
]);

/** ContestPointLimitErrorResponse's limit: which contest point bound refused the act. */
export type ContestPointLimit = 'per-person' | 'per-round' | 'replies';
const CONTEST_POINT_LIMITS: ReadonlySet<string> = new Set(['per-person', 'per-round', 'replies']);
/** ExecutiveApproverRefusalErrorResponse's eligibility: why a person can't be a risk's executive approver. */
export type ExecutiveApproverEligibility = 'is-risk-owner' | 'is-assigned-analyst' | 'is-reviewer' | 'is-peer-approver' | 'inactive' | 'service-identity' | 'not-found';
const ELIGIBILITY: ReadonlySet<string> = new Set(['is-risk-owner', 'is-assigned-analyst', 'is-reviewer', 'is-peer-approver', 'inactive', 'service-identity', 'not-found']);

/** MANUAL_START_NOT_AVAILABLE's because (22-14): the record exists, a job is running, or generation is allowed. */
export type ManualStartBecause = 'record-exists' | 'job-running' | 'generation-allowed';
const MANUAL_START_BECAUSE: ReadonlySet<string> = new Set(['record-exists', 'job-running', 'generation-allowed']);
/** RiskDecisionRefusalErrorResponse's because: why a decision can't be taken now. */
export type DecisionBecause = 'owner-has-not-decided' | 'executive-has-decided' | 'owner-proposal-missing' | 'not-this-rating' | 'revision-limit';
const DECISION_BECAUSE: ReadonlySet<string> = new Set(['owner-has-not-decided', 'executive-has-decided', 'owner-proposal-missing', 'not-this-rating', 'revision-limit']);
/** RiskDecisionRefusalErrorResponse's reasons: each per-item refusal of a decision batch names its Risk. */
const DECISION_ITEM_REASONS: ReadonlySet<string> = new Set([
  'ACCEPTANCE_ROUND_NOT_OPEN', 'ACCEPTANCE_ROUND_CHANGED', 'RISK_WITHDRAWN', 'DECISION_NOT_AVAILABLE', 'DECISION_CHANGED', 'ACCEPT_NOT_AVAILABLE', 'OWNER_NOT_ELIGIBLE',
]);

/** One risk a RELEASE_NOT_READY refusal names (ReleaseNotReadyErrorResponse details.risks). */
export type ReleaseWaitingRisk = { readonly riskId: string; readonly riskNumber: string; readonly waitingOn: readonly string[] };
export type TransportResult<T> = { data: T; error: null } | { data: null; error: TransportError };

const configurationErrorMessage = 'CSRM API configuration is invalid.';

/**
 * The shared package validates the REST base; CSRM keeps its own message. Client
 * construction uses the shared package.
 */
function parseStrapiRestBase(value: string | undefined): string {
  try {
    return parseSharedStrapiRestBase(value);
  } catch {
    throw new Error(configurationErrorMessage);
  }
}

async function developmentIdentityHeader(): Promise<Record<string, string> | undefined> {
  if (!developmentIdentityBridgeEnabled()) {
    return undefined;
  }

  const session = await getSessionAdapter().current();
  const identity = session?.developmentRole
    ? developmentFixtureIdentityForRole(session.developmentRole)
    : null;

  return identity ? { 'x-csrm-dev-identity': identity } : undefined;
}

/**
 * The identity bridge exists only where the development session does (next dev,
 * or a production build inside the attested E2E runtime) and only when the
 * operator switched it on. The resolver already demands the flag under a
 * production build; the explicit conjunct keeps next dev silent without it.
 */
function developmentIdentityBridgeEnabled(): boolean {
  return resolveSessionRuntimeMode(process.env) === 'development' && process.env.CSRM_DEV_IDENTITY === 'true';
}

/** Resolve only the current request's human credential or guarded development identity. */
async function identityHeaders(): Promise<Record<string, string> | undefined> {
  if (resolveSessionRuntimeMode(process.env) === 'oidc') {
    const token = await getSessionAdapter().identityToken();
    return token ? { authorization: `Bearer ${token}` } : undefined;
  }
  return developmentIdentityHeader();
}

export async function createStrapiClient(): Promise<StrapiClient> {
  return createSharedStrapiClient<paths>({
    baseUrl: parseStrapiRestBase(process.env.CSRM_API_BASE_URL),
    getHeaders: identityHeaders,
  });
}

/**
 * The statuses a closed-list reason crosses on. Phase 10 kept the reason on a 409 and Phase 13 on a 403 (an
 * identity-relative refusal such as OWN_REQUEST, 2026-10-01 confirmation); Phase 14's refusals use 400, 413, 415 and
 * 422 as well (D-11; 14-RESEARCH Settled 8). A 404 is not here: it is the refusal a missing record gets, so it never
 * names a rule (D-18, IN-601), and a reason a 404 carried would turn "no longer available" into a sentence that
 * confirms the record.
 */
const reasonStatuses: ReadonlySet<number> = new Set([400, 403, 409, 413, 415, 422]);

/** The one reason a 5xx carries (the stage B amendment, WR-204): a full queue, refused at once and retryable. */
const retryableReason: ConflictReason = 'ATTACHMENT_BUSY';

/**
 * The error body is untrusted: only a refusal's reason crosses, and only when it is in the closed
 * list (D-22, T-10-14). The served message, name and every other detail stay behind, so the
 * application shows its own copy. The reason is kept on the refusal statuses above, and on a 503
 * only when it is ATTACHMENT_BUSY, so that sentence is shown; a 404, any other 5xx, a missing
 * status and a thrown error carry none, and a 503 without that reason stays the generic retryable 5xx.
 *
 * Beside ATTACHMENT_MALWARE_FOUND alone, the scanner's detection name crosses too, and only when it
 * matches the contract's pattern, so it is safe to show as data (Orchestrator Confirmations, T-14-17).
 *
 * Beside EXPORT_ROW_LIMIT alone, the rows the export would hold and the cap cross too, each only as a non-negative
 * safe integer, so the dialog can say the count (Phase 19 D-16, D-17; T-19-03). Beside an IMPORT_ reason alone, what
 * the file was found to hold crosses, only when it passes isImportRefusalFound, with its strings cleaned of C0 and C1
 * controls and bidirectional overrides, so the fix-it copy can name it as text (D-26, D-27; T-19-03, T-19-04). Its
 * `line`, a positive integer, crosses beside IMPORT_CSV_MALFORMED alone (the import record's 2026-10-17 amendment).
 *
 * Beside EXPORT_CELL_TOO_LONG alone, the column's export vocabulary key crosses, only when it matches the contract's
 * pattern, so it is a closed key and never a value, and the cell limit as a non-negative safe integer (the exports
 * record's code review amendment, 2026-10-17).
 */
export function normalizeTransportError(error: unknown, status?: number): TransportResult<never> {
  const details = status !== undefined && (reasonStatuses.has(status) || status === 503) ? servedDetails(error) : undefined;
  const servedReason = details?.reason;
  const listed = isConflictReason(servedReason) ? servedReason : undefined;
  const reason = status === 503 ? (listed === retryableReason ? listed : undefined) : listed;
  const detection = reason === 'ATTACHMENT_MALWARE_FOUND' ? servedDetection(details?.detection) : undefined;
  const rowCount = reason === 'EXPORT_ROW_LIMIT' ? servedCount(details?.rowCount) : undefined;
  const rowCap = reason === 'EXPORT_ROW_LIMIT' ? servedCount(details?.rowCap) : undefined;
  const column = reason === 'EXPORT_CELL_TOO_LONG' ? servedColumnKey(details?.column) : undefined;
  const cellLimit = reason === 'EXPORT_CELL_TOO_LONG' ? servedCount(details?.cellLimit) : undefined;
  const found = reason?.startsWith('IMPORT_') ? servedFound(details?.found, reason === 'IMPORT_CSV_MALFORMED') : undefined;
  const waitingRisks = reason === 'RELEASE_NOT_READY' ? servedWaitingRisks(details?.risks) : undefined;
  const contestPoints = reason === 'RELEASE_NOT_READY' ? servedContestPoints(details?.contestPoints) : undefined;
  const approverRefusal = reason === 'EXECUTIVE_APPROVER_NOT_ELIGIBLE';
  const namesRisk = approverRefusal || (reason !== undefined && DECISION_ITEM_REASONS.has(reason));
  const refusedRiskId = namesRisk && isBoundedText(details?.riskId) ? details.riskId : undefined;
  const decisionBecause = reason === 'DECISION_NOT_AVAILABLE' && typeof details?.because === 'string' && DECISION_BECAUSE.has(details.because) ? details.because as DecisionBecause : undefined;
  const eligibility = approverRefusal && typeof details?.eligibility === 'string' && ELIGIBILITY.has(details.eligibility) ? details.eligibility as ExecutiveApproverEligibility : undefined;
  const conflicts = reason === 'RISK_CHANGES_CONFLICT' && status === 409 ? servedCellConflicts(details?.conflicts) : undefined;
  const cells = reason === 'RISK_CHANGES_INVALID' && status === 400 ? servedCellErrors(details?.cells) : undefined;
  const driftedRiskNumbers = reason === 'RISK_IMPORT_DRIFTED' && status === 409 ? servedDriftedRiskNumbers(details?.driftedRiskNumbers) : undefined;
  const problems = reason === 'CONFIGURATION_INVALID' && status === 400 ? servedConfigurationProblems(details?.problems) : undefined;
  const current = reason === 'CONFIGURATION_CHANGED' && status === 409 ? servedPlainObject(details?.current) : undefined;
  const usedOn = reason === 'LIST_LABEL_IN_USE' && status === 409 ? servedCount(details?.usedOn) : undefined;
  const manualStartBecause = reason === 'MANUAL_START_NOT_AVAILABLE' && status === 409 && typeof details?.because === 'string' && MANUAL_START_BECAUSE.has(details.because) ? details.because as ManualStartBecause : undefined;
  const contestLimit = reason === 'CONTEST_POINT_LIMIT' && typeof details?.limit === 'string' && CONTEST_POINT_LIMITS.has(details.limit) ? details.limit as ContestPointLimit : undefined;
  return {
    data: null,
    error: {
      message: 'The CSRM service is unavailable. Please try again later.',
      ...(status ? { status } : {}),
      ...(reason ? { reason } : {}),
      ...(detection ? { detection } : {}),
      ...(rowCount !== undefined ? { rowCount } : {}),
      ...(rowCap !== undefined ? { rowCap } : {}),
      ...(column !== undefined ? { column } : {}),
      ...(cellLimit !== undefined ? { cellLimit } : {}),
      ...(found ? { found } : {}),
      ...(waitingRisks ? { waitingRisks } : {}),
      ...(contestPoints ? { contestPoints } : {}),
      ...(refusedRiskId ? { refusedRiskId } : {}),
      ...(eligibility ? { eligibility } : {}),
      ...(decisionBecause ? { decisionBecause } : {}),
      ...(contestLimit ? { contestLimit } : {}),
      ...(conflicts ? { conflicts } : {}),
      ...(cells ? { cells } : {}),
      ...(driftedRiskNumbers ? { driftedRiskNumbers } : {}),
      ...(problems ? { problems } : {}),
      ...(current ? { current } : {}),
      ...(usedOn !== undefined ? { usedOn } : {}),
      ...(manualStartBecause ? { manualStartBecause } : {}),
    },
  };
}

/** ConfigurationProblem list: 1 to 200 closed objects (a path of at most 200 characters, a listed code), else nothing. */
function servedConfigurationProblems(value: unknown): ServedConfigurationProblem[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > 200) return undefined;
  const problems: ServedConfigurationProblem[] = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return undefined;
    const keys = Object.keys(entry);
    if (keys.length !== 2 || !keys.includes('path') || !keys.includes('code')) return undefined;
    const { path, code } = entry as { path: unknown; code: unknown };
    if (typeof path !== 'string' || path.length > 200 || typeof code !== 'string' || !CONFIGURATION_PROBLEM_CODES.has(code)) return undefined;
    problems.push({ path, code: code as ServedConfigurationProblemCode });
  }
  return problems;
}

/** A plain JSON object, else nothing: its caller parses it with a closed schema before anything reads it. */
function servedPlainObject(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

/** RiskImportDriftedErrorResponse's list: 1 to 1,000 risk numbers of at most 255 characters each, else nothing. */
function servedDriftedRiskNumbers(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > 1_000) return undefined;
  return value.every((entry) => typeof entry === 'string' && entry.length <= 255) ? [...value] as string[] : undefined;
}

/** The contract's pattern for an export column key: a closed vocabulary key, never a value. */
const COLUMN_KEY = /^[a-zA-Z][a-zA-Z0-9]{0,63}$/;

/** A column key a refusal serves, only when it is one, or nothing. */
function servedColumnKey(value: unknown): string | undefined {
  return typeof value === 'string' && COLUMN_KEY.test(value) ? value : undefined;
}

/** A count a refusal serves: a non-negative safe integer, or nothing. */
function servedCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

const FOUND_KEYS: ReadonlySet<string> = new Set(['headers', 'labels', 'delimiter', 'rows', 'bytes', 'line']);
const FOUND_MAX_STRINGS = 20;
const FOUND_MAX_LENGTH = 200;

const isCount = (value: unknown): boolean => servedCount(value) !== undefined;

/** At most 20 strings of at most 200 characters each, counted as the contract counts them (code points). */
function isBoundedStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value)
    && value.length <= FOUND_MAX_STRINGS
    && value.every((item) => typeof item === 'string' && [...item].length <= FOUND_MAX_LENGTH);
}

/**
 * True only for the closed `found` object the contract publishes beside an IMPORT_ reason: no key outside headers,
 * labels, delimiter, rows, bytes and line, each within its published bounds (a line is a positive safe integer).
 */
export function isImportRefusalFound(value: unknown): value is ImportRefusalFound {
  if (!isPlainObject(value)) return false;
  return Object.keys(value).every((key) => FOUND_KEYS.has(key))
    && (value.headers === undefined || isBoundedStringList(value.headers))
    && (value.labels === undefined || isBoundedStringList(value.labels))
    && (value.delimiter === undefined || value.delimiter === 'semicolon' || value.delimiter === 'tab')
    && (value.rows === undefined || isCount(value.rows))
    && (value.bytes === undefined || isCount(value.bytes))
    && (value.line === undefined || (isCount(value.line) && (value.line as number) > 0));
}

/*
 * FE4-10: what the attachment name rule removes (file-response.ts IN-403), so a header or label is safe to show as text:
 * a control (\p{Cc}: C0, DEL and C1), a format character (\p{Cf}: the bidirectional marks, embeddings, overrides and
 * isolates, the zero-width and joining characters, the soft hyphen, the byte order mark and the tags), or a line or
 * paragraph separator (\p{Zl}, \p{Zp}). Written with escapes only, so no invisible character in this source can be lost.
 */
const unsafeCharacters = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

const cleaned = (list: readonly string[]): readonly string[] => list.map((item) => item.replace(unsafeCharacters, ''));

function servedFound(value: unknown, keepsLine: boolean): ImportRefusalFound | undefined {
  if (!isImportRefusalFound(value)) return undefined;
  const found: ImportRefusalFound = {
    ...(value.headers ? { headers: cleaned(value.headers) } : {}),
    ...(value.labels ? { labels: cleaned(value.labels) } : {}),
    ...(value.delimiter ? { delimiter: value.delimiter } : {}),
    ...(value.rows !== undefined ? { rows: value.rows } : {}),
    ...(value.bytes !== undefined ? { bytes: value.bytes } : {}),
    ...(keepsLine && value.line !== undefined ? { line: value.line } : {}),
  };
  return Object.keys(found).length > 0 ? found : undefined;
}

const WAITING_RISKS_MAX = 1_000;
const WAITING_TEXT_MAX = 255;

const isBoundedText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= WAITING_TEXT_MAX;

/*
 * The risks a RELEASE_NOT_READY refusal names, only as the contract publishes them (at most 1,000, each a risk id, a risk
 * number and up to two display names), with their strings cleaned of controls, so the round panel can name them as text.
 */
function servedWaitingRisks(value: unknown): readonly ReleaseWaitingRisk[] | undefined {
  if (!Array.isArray(value) || value.length > WAITING_RISKS_MAX) return undefined;
  const risks: ReleaseWaitingRisk[] = [];
  for (const item of value) {
    if (!isPlainObject(item) || Object.keys(item).some((key) => key !== 'riskId' && key !== 'riskNumber' && key !== 'waitingOn')) return undefined;
    const { riskId, riskNumber, waitingOn } = item;
    if (!isBoundedText(riskId) || !isBoundedText(riskNumber) || !Array.isArray(waitingOn) || waitingOn.length > 2 || !waitingOn.every(isBoundedText)) return undefined;
    risks.push({ riskId, riskNumber: riskNumber.replace(unsafeCharacters, ''), waitingOn: cleaned(waitingOn) });
  }
  return risks;
}

const CONTEST_POINTS_MAX = 2_000;

/*
 * The open contest points a RELEASE_NOT_READY refusal names, only as the contract publishes them (at most 2,000 objects
 * whose only key is `number`, a positive safe integer, each once), by number in the served order; anything else drops
 * the whole list, as servedWaitingRisks does.
 */
function servedContestPoints(value: unknown): readonly number[] | undefined {
  if (!Array.isArray(value) || value.length > CONTEST_POINTS_MAX) return undefined;
  const numbers: number[] = [];
  const seen = new Set<number>();
  for (const item of value) {
    if (!isPlainObject(item) || Object.keys(item).some((key) => key !== 'number')) return undefined;
    const { number } = item;
    if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1 || seen.has(number)) return undefined;
    seen.add(number);
    numbers.push(number);
  }
  return numbers;
}

const CELL_LIST_MAX = 5_000;
const CELL_ID_MAX = 64;
const isCellId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= CELL_ID_MAX;
const isCellValue = (value: unknown): value is ServedCellValue => value === null || ['string', 'number', 'boolean'].includes(typeof value);
const hasOnlyKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(value).every((key) => keys.includes(key));

/*
 * The stale cells a RISK_CHANGES_CONFLICT refusal names, only as the contract publishes them (1 to 5,000 closed objects:
 * a risk id and a field of 1 to 64 characters, two primitive values, and an author and instant both present, each a
 * bounded person or null); anything else drops the whole list. The author's name is cleaned of controls, as text.
 */
function servedCellConflicts(value: unknown): readonly ServedCellConflict[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > CELL_LIST_MAX) return undefined;
  const conflicts: ServedCellConflict[] = [];
  for (const item of value) {
    if (!isPlainObject(item)) return undefined;
    const keys = ['riskId', 'field', 'base', 'current', 'changedBy', 'changedAt'];
    if (!hasOnlyKeys(item, keys) || !keys.every((key) => key in item)) return undefined;
    const { riskId, field, base, current, changedBy, changedAt } = item;
    if (!isCellId(riskId) || !isCellId(field) || !isCellValue(base) || !isCellValue(current)) return undefined;
    if (changedAt !== null && (typeof changedAt !== 'string' || Number.isNaN(Date.parse(changedAt)))) return undefined;
    let author: ServedCellConflict['changedBy'] = null;
    if (changedBy !== null) {
      if (!isPlainObject(changedBy) || !hasOnlyKeys(changedBy, ['documentId', 'displayName'])) return undefined;
      const { documentId, displayName } = changedBy;
      if (!isCellId(documentId) || typeof displayName !== 'string' || displayName.length > WAITING_TEXT_MAX) return undefined;
      author = { documentId, displayName: displayName.replace(unsafeCharacters, '') };
    }
    conflicts.push({ riskId, field, base, current, changedBy: author, changedAt });
  }
  return conflicts;
}

/*
 * The invalid cells a RISK_CHANGES_INVALID refusal names, only as the contract publishes them (1 to 5,000 closed objects,
 * each naming exactly one of a risk id and a new row's key, a field, and a reason from the closed RiskCellReason list);
 * anything else drops the whole list.
 */
function servedCellErrors(value: unknown): readonly ServedCellError[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > CELL_LIST_MAX) return undefined;
  const cells: ServedCellError[] = [];
  for (const item of value) {
    if (!isPlainObject(item) || !hasOnlyKeys(item, ['riskId', 'newRowKey', 'field', 'reason'])) return undefined;
    const { riskId, newRowKey, field, reason } = item;
    if ((riskId === undefined) === (newRowKey === undefined)) return undefined;
    if ((riskId !== undefined && !isCellId(riskId)) || (newRowKey !== undefined && !isCellId(newRowKey))) return undefined;
    if (!isCellId(field) || typeof reason !== 'string' || !CELL_REASONS.has(reason)) return undefined;
    cells.push({ ...(riskId !== undefined ? { riskId: riskId as string } : { newRowKey: newRowKey as string }), field, reason: reason as ServedCellReason });
  }
  return cells;
}

function servedDetails(body: unknown): Record<string, unknown> | undefined {
  const error = isPlainObject(body) ? body.error : undefined;
  const details = isPlainObject(error) ? error.details : undefined;
  return isPlainObject(details) ? details : undefined;
}

function servedDetection(value: unknown): string | undefined {
  return typeof value === 'string' && ATTACHMENT_DETECTION_PATTERN.test(value) ? value : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deliberately exposes only a stable local diagnostic identifier, never parser input or internals. */
export function normalizeResponseParserError(operation: string): TransportResult<never> {
  return {
    data: null,
    error: process.env.NODE_ENV === 'development'
      ? { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation }
      : { message: 'The CSRM service is unavailable. Please try again later.' },
  };
}
