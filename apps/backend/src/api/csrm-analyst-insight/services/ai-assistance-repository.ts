import type { Database } from "@strapi/database";

import { RELEASED_REQUEST_STATUSES, REVIEWABLE_REQUEST_STATUSES } from "../../csrm-assessment-request/services/collection-scope";
import { parseAssessmentAiProvenance, parseRiskAiProvenance } from "../../csrm-assessment/services/ai-provenance";
import { parseRunDecisionsFor, parseRunProposalFor } from "../../csrm-ai-run/services/ai-run-record";
import { applyActiveRisk } from "../../csrm-risk/services/risk-register";
import { ACTIVE_RISK_FILTER } from "../../../csrm/active-risk";
import {
  AI_FAILED_STATUSES,
  aiHealthFromCounts,
  editShareOf,
  failedWindowStart,
  foldAiHealth,
  laterCompletedIndex,
  recoveryOf,
  runOutcomeOf,
  RUN_PROPOSAL_OUTCOMES,
  type AiHealthGroup,
  type AiHealthGroupCount,
  type AiHealthMonth,
  type AiHealthMonthCount,
  type AiProposalOutcomeCounts,
  type AiRunFacts,
  type EditShare,
  type RunDecisionSignal,
  type RunProposalOutcome,
  type RunRecovery,
} from "../../../csrm/insights/ai-run-groups";
import {
  AI_FIELD_SAMPLE_CAP,
  AI_HEALTH_RUN_CAP,
  REPORT_RECORDS_PAGE_SIZES,
  THROUGHPUT_PERIODS,
  TREND_ID_CHUNK,
} from "../../../csrm/insights/insight-constants";
import { throughputMonths } from "../../../csrm/insights/report-math";
import { addUtcDays, isUtcDate, normalizeDateTime, utcDateToInstant } from "../../../csrm/insights/utc-date";
import { releasedAssessments } from "./report-repository";

/*
 * Failed AI runs, their recovery, AI assistance health and the runs records (Phase 21 D-21 to D-23, D-25, D-26; G-3;
 * 21-RESEARCH R9; docs/contract-gaps/phase-21-ai-job-history.md).
 *
 * The run record is the job history. A failed AI job is a `failed` or `interrupted` run started in today and the six
 * days before (`failedWindowStart`), on a request in the analyst's review scope (a run on a request returned to draft
 * is in no count and no list, D-25). Status lists are knex over typed columns, paginated in SQL (`started_at DESC,
 * id DESC`), and a second query reads recovery (`Completed on retry`) for the page's jobs. AI health counts the period's
 * runs by month and by operation and provider in SQL, exactly as the runs list counts them (MD-05), and folds the runs,
 * read newest first under AI_HEALTH_RUN_CAP, by proposal outcome; the
 * outcome needs each completed run's decisions and its proposal's item keys, read through the Query Engine (JSON parsed
 * in code, never in SQL) and never served. The edit share reads the newest AI-written fields' facts the same way.
 *
 * A run row is an explicit allow-list (`AI_RUN_ROW_COLUMNS`): the operation, the target record's number and title,
 * the starting analyst's display name, the attempt, the times, the status and the failure code with its safe message.
 * It never selects the instruction, the context summary, the proposal or the decisions (T-21-13; G-3). A run on a
 * withdrawn Risk names its assessment as the target: the Risk is read through `applyActiveRisk` (Phase 16 D-13).
 *
 * Portability (R-08-37, D-24): `started_at` compared only with bound `Date`s, the status enumeration with bound
 * strings, counts through `Number()`, an `id` tie-breaker on every order. The clock is the caller's `today`.
 */

type Knex = Database["connection"];
type QueryBuilder = ReturnType<Knex["queryBuilder"]>;
type RecordValue = Record<string, unknown>;

const RUN_UID = "api::csrm-ai-run.csrm-ai-run";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";

/** The review scope's statuses: a run counts only when its request is in it (D-25). */
const IN_SCOPE_REQUEST_STATUSES = Object.freeze([...REVIEWABLE_REQUEST_STATUSES, ...RELEASED_REQUEST_STATUSES]);

/**
 * The run row's columns, and only these (T-21-13; G-3): never `instruction`, `context_summary`, `proposal` or
 * `decisions`. The target's and the starting analyst's facts come from their own tables.
 */
export const AI_RUN_ROW_COLUMNS = Object.freeze([
  "run.id as run_id",
  "run.document_id as run_document_id",
  "run.operation as operation",
  "run.provider_name as provider_name",
  "run.started_at as started_at",
  "run.completed_at as completed_at",
  "run.attempt as attempt",
  "run.status as status",
  "run.job_id as job_id",
  "run.failure_code as failure_code",
  "run.failure_message as failure_message",
  "run_request.id as request_id",
  "run_request.document_id as request_document_id",
  "run_request.request_number as request_number",
  "run_request.title as request_title",
  "run_questionnaire.document_id as questionnaire_document_id",
  "run_questionnaire.questionnaire_number as questionnaire_number",
  "run_questionnaire.title as questionnaire_title",
  "run_assessment.document_id as assessment_document_id",
  "run_assessment.assessment_number as assessment_number",
  "run_risk_link.csrm_risk_id as linked_risk_id",
  "active_risk.document_id as risk_document_id",
  "active_risk.risk_number as risk_number",
  "active_risk.risk_statement as risk_statement",
  "run_user.document_id as started_by_document_id",
  "run_user.display_name as started_by_display_name",
] as const);

/** The status outcomes a runs list filters by in SQL, and the statuses each reads. */
const STATUS_OUTCOMES = Object.freeze({
  "failed-or-interrupted": AI_FAILED_STATUSES,
  failed: ["failed"],
  interrupted: ["interrupted"],
  completed: ["completed"],
  // Phase 21 (21-14; D-26): every run started in the window, whatever its status, so a runs count opens an equal list.
  any: ["running", "completed", "failed", "interrupted"],
} as const);
export type AiRunStatusOutcome = keyof typeof STATUS_OUTCOMES;
/** The runs list's closed `outcome` values: the four status outcomes, then the proposal outcomes (record 2). */
export const AI_RUN_RECORD_OUTCOMES = Object.freeze([...Object.keys(STATUS_OUTCOMES), ...RUN_PROPOSAL_OUTCOMES] as (AiRunStatusOutcome | RunProposalOutcome)[]);
export type AiRunRecordOutcome = AiRunStatusOutcome | RunProposalOutcome;

/** The runs list's window: the failed-jobs window, the whole period, or one `YYYY-MM` month in it. */
export type AiRunWindow = "7d" | "period" | `${number}-${number}`;
export type AiPeriod = (typeof THROUGHPUT_PERIODS)[number];

export type AiRunTarget = { kind: "request" | "questionnaire" | "assessment" | "risk"; documentId: string; number: string; title: string };
export type AiRunRow = {
  runDocumentId: string;
  operation: string;
  providerName: string;
  startedAt: string | null;
  completedAt: string | null;
  attempt: number | null;
  status: string;
  recovery: RunRecovery | null;
  failureCode: string | null;
  failureMessage: string | null;
  target: AiRunTarget;
  startedBy: { documentId: string; displayName: string } | null;
};

export type AiRunRecordsFigure = { outcome: AiRunRecordOutcome; window: AiRunWindow; count: number; truncated: boolean };
export type AiRunRecordsInput = {
  today: string;
  period: AiPeriod;
  outcome?: AiRunRecordOutcome;
  operation?: string;
  provider?: string;
  window?: AiRunWindow;
  page?: number;
  pageSize?: number;
};

export type AiAssistanceFigures = {
  failedLastSevenDays: { count: number; windowStart: string; newest: AiRunRow[] };
  months: AiHealthMonth[];
  byOperationAndProvider: AiHealthGroup[];
  outcomes: AiProposalOutcomeCounts;
  editShare: EditShare;
  /**
   * Whether the period's runs were more than AI_HEALTH_RUN_CAP, so the proposal outcomes fold the newest only (their lists
   * read the same runs); the month and group figures are exact counts (MD-05).
   */
  truncated: boolean;
};

/*
 * Phase 21 (21-14; D-03, D-21 to D-23): the AI assistance report as GET /api/v1/reports/ai-assistance serves it (spec
 * AiAssistanceReport), after its key and today: the period, the failed runs of the last seven days, the runs in the period
 * with the failed or interrupted ones and their failure rate (a percentage to one decimal, null with no run), whether the
 * health read was capped, and the health folds. Every count is one the repository read; nothing is recomputed from rows.
 */
export type AiAssistanceReportFigures = {
  period: AiPeriod;
  failedLastSevenDays: { count: number; windowStart: string; newest: AiRunRow[] };
  runsInPeriod: number;
  failedOrInterruptedInPeriod: number;
  failureRate: number | null;
  truncated: boolean;
  months: AiHealthMonth[];
  byOperationAndProvider: AiHealthGroup[];
  outcomes: AiProposalOutcomeCounts;
  editShare: EditShare;
};

export function aiAssistanceReportFigures(figures: AiAssistanceFigures, period: AiPeriod): AiAssistanceReportFigures {
  const runsInPeriod = figures.months.reduce((sum, month) => sum + month.runs, 0);
  const failedOrInterruptedInPeriod = figures.months.reduce((sum, month) => sum + month.failedOrInterrupted, 0);
  return {
    period,
    failedLastSevenDays: figures.failedLastSevenDays,
    runsInPeriod,
    failedOrInterruptedInPeriod,
    failureRate: runsInPeriod === 0 ? null : Math.round((failedOrInterruptedInPeriod / runsInPeriod) * 1_000) / 10,
    truncated: figures.truncated,
    months: figures.months,
    byOperationAndProvider: figures.byOperationAndProvider,
    outcomes: figures.outcomes,
    editShare: figures.editShare,
  };
}

export type AiAssistanceRepository = {
  aiAssistance: (input: { today: string; period: AiPeriod }) => Promise<AiAssistanceFigures>;
  aiRunRecords: (input: AiRunRecordsInput) => Promise<{ figure: AiRunRecordsFigure; rows: AiRunRow[] }>;
  /** D-21: the failed AI jobs of today and the six days before, in scope: the dashboard's figure. */
  failedRunCount: (input: { today: string }) => Promise<number>;
};

export class AiAssistanceRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiAssistanceRepositoryError";
  }
}

/** The newest failed runs the report lists inline. */
const FAILED_NEWEST_LIMIT = 5;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function wholeCount(value: unknown): number {
  const count = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value) ? Number(value)
    : Number.NaN;
  if (!Number.isSafeInteger(count) || count < 0) throw new AiAssistanceRepositoryError("CSRM AI assistance data is invalid.");
  return count;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function attemptOf(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const attempt = Number(value);
  return Number.isSafeInteger(attempt) ? attempt : null;
}

function isStatusOutcome(outcome: AiRunRecordOutcome): outcome is AiRunStatusOutcome {
  return Object.prototype.hasOwnProperty.call(STATUS_OUTCOMES, outcome);
}

/** The run's target (D-22): its active Risk, else its assessment, else its questionnaire, else its request. */
function targetOf(row: RecordValue): AiRunTarget {
  const risk = textOrNull(row.risk_document_id);
  if (risk) return { kind: "risk", documentId: risk, number: text(row.risk_number), title: text(row.risk_statement) };
  const assessment = textOrNull(row.assessment_document_id);
  if (assessment) return { kind: "assessment", documentId: assessment, number: text(row.assessment_number), title: text(row.request_title) };
  const questionnaire = textOrNull(row.questionnaire_document_id);
  if (questionnaire) return { kind: "questionnaire", documentId: questionnaire, number: text(row.questionnaire_number), title: text(row.questionnaire_title) };
  return { kind: "request", documentId: text(row.request_document_id), number: text(row.request_number), title: text(row.request_title) };
}

/** The record the later-run rule compares: the linked Risk (withdrawn or not), else the assessment, questionnaire or request. */
function targetKeyOf(row: RecordValue): string {
  if (row.linked_risk_id !== null && row.linked_risk_id !== undefined) return `risk:${String(row.linked_risk_id)}`;
  const assessment = textOrNull(row.assessment_document_id);
  if (assessment) return `assessment:${assessment}`;
  const questionnaire = textOrNull(row.questionnaire_document_id);
  if (questionnaire) return `questionnaire:${questionnaire}`;
  return `request:${text(row.request_document_id)}`;
}

function factsOf(row: RecordValue): AiRunFacts {
  return {
    documentId: text(row.run_document_id),
    operation: text(row.operation),
    status: text(row.status),
    jobId: textOrNull(row.job_id),
    attempt: attemptOf(row.attempt),
    startedAt: normalizeDateTime(row.started_at) ?? new Date(Number.NaN),
  };
}

function projectRun(row: RecordValue, recovery: RunRecovery | null): AiRunRow {
  const startedBy = textOrNull(row.started_by_document_id);
  return {
    runDocumentId: text(row.run_document_id),
    operation: text(row.operation),
    providerName: text(row.provider_name),
    startedAt: normalizeDateTime(row.started_at)?.toISOString() ?? null,
    completedAt: normalizeDateTime(row.completed_at)?.toISOString() ?? null,
    attempt: attemptOf(row.attempt),
    status: text(row.status),
    recovery,
    failureCode: textOrNull(row.failure_code),
    failureMessage: textOrNull(row.failure_message),
    target: targetOf(row),
    startedBy: startedBy === null ? null : { documentId: startedBy, displayName: text(row.started_by_display_name) },
  };
}

function chunked<T>(values: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) chunks.push(values.slice(index, index + size));
  return chunks;
}

/**
 * `healthRunCap` bounds the health read whose runs the proposal outcomes fold (AI_HEALTH_RUN_CAP unless a test injects a
 * smaller one); the month and group figures are exact SQL counts whatever it is (MD-05).
 */
export function createAiAssistanceRepository(strapi: unknown, options: { healthRunCap?: number } = {}): AiAssistanceRepository {
  const healthRunCap = options.healthRunCap ?? AI_HEALTH_RUN_CAP;
  if (!Number.isSafeInteger(healthRunCap) || healthRunCap < 1) throw new AiAssistanceRepositoryError("CSRM AI assistance cap is invalid.");
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function" || typeof strapi.db.query !== "function") {
    throw new AiAssistanceRepositoryError("CSRM AI assistance repository is unavailable.");
  }
  const connection = strapi.db.connection as Knex;
  const database = strapi.db as unknown as { query: (uid: string) => { findMany: (input: RecordValue) => Promise<RecordValue[]> } };
  // Called on the database, so the query engine keeps its `this`.
  const query = (uid: string) => database.query(uid);

  /** The runs whose request is in the analyst's review scope (D-25), aliased `run`, with the request as `run_request`. */
  function runsInScope(): QueryBuilder {
    return connection.queryBuilder().from("csrm_ai_runs as run")
      .join("csrm_ai_runs_assessment_request_lnk as run_request_link", "run_request_link.csrm_ai_run_id", "run.id")
      .join("csrm_assessment_requests as run_request", "run_request.id", "run_request_link.csrm_assessment_request_id")
      .whereIn("run_request.request_status", [...IN_SCOPE_REQUEST_STATUSES]);
  }

  /**
   * The run row's projection: the allow-list and the joins its columns need. It is applied last, after the order and
   * the page, so the starting analyst's join (a read of their display name) is never followed by another call.
   */
  function projected(runs: QueryBuilder): QueryBuilder {
    return runs
      .leftJoin("csrm_ai_runs_questionnaire_lnk as run_questionnaire_link", "run_questionnaire_link.csrm_ai_run_id", "run.id")
      .leftJoin("csrm_questionnaires as run_questionnaire", "run_questionnaire.id", "run_questionnaire_link.csrm_questionnaire_id")
      .leftJoin("csrm_ai_runs_assessment_lnk as run_assessment_link", "run_assessment_link.csrm_ai_run_id", "run.id")
      .leftJoin("csrm_assessments as run_assessment", "run_assessment.id", "run_assessment_link.csrm_assessment_id")
      .leftJoin("csrm_ai_runs_risk_lnk as run_risk_link", "run_risk_link.csrm_ai_run_id", "run.id")
      // Phase 16 D-13: only an active Risk is a run's target; a run on a withdrawn Risk names its assessment.
      .leftJoin(applyActiveRisk(connection.queryBuilder().from("csrm_risks as r"))
        .select("r.id as id", "r.document_id as document_id", "r.risk_number as risk_number", "r.risk_statement as risk_statement")
        .as("active_risk"), "active_risk.id", "run_risk_link.csrm_risk_id")
      .leftJoin("csrm_ai_runs_initiated_by_lnk as run_user_link", "run_user_link.csrm_ai_run_id", "run.id")
      .leftJoin("idambox_users as run_user", "run_user.id", "run_user_link.idambox_user_id")
      .select(...AI_RUN_ROW_COLUMNS);
  }

  function inWindow(runs: QueryBuilder, start: Date, end: Date): QueryBuilder {
    return runs.where("run.started_at", ">=", start).where("run.started_at", "<", end);
  }

  function filtered(runs: QueryBuilder, input: { operation?: string; provider?: string }): QueryBuilder {
    if (input.operation !== undefined) runs.where("run.operation", input.operation);
    if (input.provider !== undefined) runs.where("run.provider_name", input.provider);
    return runs;
  }

  function windowOf(today: string, period: AiPeriod, window: AiRunWindow): { start: Date; end: Date } {
    if (!isUtcDate(today)) throw new AiAssistanceRepositoryError("CSRM report date is invalid.");
    if (!(THROUGHPUT_PERIODS as readonly number[]).includes(period)) throw new AiAssistanceRepositoryError("CSRM report period is invalid.");
    const asOf = utcDateToInstant(addUtcDays(today, 1));
    const months = throughputMonths(today, period);
    if (window === "7d") return { start: failedWindowStart(today), end: asOf };
    if (window === "period") return { start: months[0].start, end: asOf };
    const month = typeof window === "string" ? months.find((candidate) => candidate.monthStart === `${window}-01`) : undefined;
    if (!month) throw new AiAssistanceRepositoryError("CSRM AI assistance window is invalid.");
    return { start: month.start, end: month.partial ? asOf : month.end };
  }

  /** Recovery for a page's failed runs: the completed runs of the same `(operation, jobId)` groups, whatever the window. */
  async function recoveries(rows: readonly RecordValue[]): Promise<Map<string, RunRecovery | null>> {
    const facts = rows.map(factsOf);
    const groups = new Map<string, { operation: string; jobId: string }>();
    for (const run of facts) if (run.status === "failed" && run.jobId !== null) groups.set(`${run.operation}\u0000${run.jobId}`, { operation: run.operation, jobId: run.jobId });
    const completed: AiRunFacts[] = [];
    for (const chunk of chunked([...groups.values()], TREND_ID_CHUNK)) {
      const found = await connection.queryBuilder().from("csrm_ai_runs as run")
        .where("run.status", "completed")
        .where((any) => {
          for (const group of chunk) any.orWhere((pair) => { pair.where("run.operation", group.operation).where("run.job_id", group.jobId); });
        })
        .select("run.document_id as run_document_id", "run.operation as operation", "run.status as status", "run.job_id as job_id", "run.attempt as attempt", "run.started_at as started_at")
        .orderBy("run.id", "asc") as RecordValue[];
      completed.push(...found.map(factsOf));
    }
    return new Map(facts.map((run) => [run.documentId, recoveryOf(run, completed)]));
  }

  async function statusRecords(input: Required<Pick<AiRunRecordsInput, "today" | "period" | "page" | "pageSize">> & { outcome: AiRunStatusOutcome; window: AiRunWindow; operation?: string; provider?: string }) {
    const { start, end } = windowOf(input.today, input.period, input.window);
    const base = () => filtered(inWindow(runsInScope(), start, end), input).whereIn("run.status", [...STATUS_OUTCOMES[input.outcome]]);
    const [countRow, rows] = await Promise.all([
      base().countDistinct({ total: "run.id" }).first() as Promise<RecordValue | undefined>,
      // The order and the page are set before the projection's joins, so no call follows the people join.
      projected(base()
        .orderBy([{ column: "run.started_at", order: "desc" }, { column: "run.id", order: "desc" }])
        .offset((input.page - 1) * input.pageSize)
        .limit(input.pageSize)) as Promise<RecordValue[]>,
    ]);
    const recovered = await recoveries(rows);
    return {
      figure: { outcome: input.outcome, window: input.window, count: wholeCount(countRow?.total ?? 0), truncated: false },
      rows: rows.map((row) => projectRun(row, recovered.get(text(row.run_document_id)) ?? null)),
    };
  }

  /** The period's runs in scope, newest first under the cap, each with its proposal outcome (completed runs only). */
  async function healthRuns(today: string, period: AiPeriod): Promise<{ rows: Array<{ row: RecordValue; outcome: RunProposalOutcome | null }>; truncated: boolean }> {
    const { start, end } = windowOf(today, period, "period");
    const read = await projected(inWindow(runsInScope(), start, end)
      .orderBy([{ column: "run.started_at", order: "desc" }, { column: "run.id", order: "desc" }])
      .limit(healthRunCap + 1)) as RecordValue[];
    const truncated = read.length > healthRunCap;
    const rows = read.slice(0, healthRunCap);
    // The completed runs' decisions and proposal item keys, through the Query Engine (JSON parsed in code; R-08-37).
    const completedIds = rows.filter((row) => row.status === "completed").map((row) => wholeCount(row.run_id));
    const logs = new Map<number, { decisions: RunDecisionSignal[]; proposedItems: string[] }>();
    for (const ids of chunked(completedIds, TREND_ID_CHUNK)) {
      const found = await query(RUN_UID).findMany({ where: { id: { $in: ids } }, select: ["id", "operation", "decisions", "proposal"] });
      for (const run of found) {
        const decisions = parseRunDecisionsFor(run.operation, run.decisions) ?? [];
        const proposal = parseRunProposalFor(run.operation, run.proposal) as unknown;
        const items = isRecord(proposal) && Array.isArray(proposal.items) ? proposal.items : [];
        logs.set(Number(run.id), {
          decisions: decisions.map((event) => {
            const signal = event as RecordValue;
            return { kind: signal.kind, action: signal.action, item: signal.item, edits: signal.edits };
          }),
          proposedItems: items.flatMap((item: unknown) => (isRecord(item) && typeof item.key === "string" ? [item.key] : [])),
        });
      }
    }
    // The target's release: the run's request's assessment carries the complete release triple.
    const requestIds = [...new Set(rows.map((row) => wholeCount(row.request_id)))];
    const releasedRequests = new Set<number>();
    for (const ids of chunked(requestIds, TREND_ID_CHUNK)) {
      const found = await releasedAssessments(connection)
        .join("csrm_assessments_assessment_request_lnk as released_request_link", "released_request_link.csrm_assessment_id", "a.id")
        .whereIn("released_request_link.csrm_assessment_request_id", ids)
        .select("released_request_link.csrm_assessment_request_id as request_id") as RecordValue[];
      for (const row of found) releasedRequests.add(wholeCount(row.request_id));
    }
    const targets = rows.map((row) => ({ ...factsOf(row), targetDocumentId: targetKeyOf(row) }));
    // MD-04: one pass over the read, so the later-completed rule is linear in the runs.
    const laterCompleted = laterCompletedIndex(targets);
    return {
      truncated,
      rows: rows.map((row, index) => {
        const log = logs.get(wholeCount(row.run_id)) ?? { decisions: [], proposedItems: [] };
        // P21-E1 (record 2 as amended at G-6): the proposal's item keys reach the outcome, so a completed run whose
        // every proposed item the system closed reads `lapsed`, never `still-proposed`.
        const outcome = runOutcomeOf(
          { status: text(row.status), decisions: log.decisions, proposedItems: log.proposedItems },
          { laterCompletedForTarget: laterCompleted(targets[index]), targetReleased: releasedRequests.has(wholeCount(row.request_id)) },
        );
        return { row, outcome };
      }),
    };
  }

  /*
   * Phase 21 code review MD-05 (D-26): the period's runs per month (all and failed or interrupted) and per operation and
   * provider (all, completed, failed, interrupted), counted in SQL over the same scope, window and statuses as the runs
   * list each figure opens (`statusRecords`), so the figure equals the list's total whatever the health read's cap. Each
   * month is bounded as windowOf bounds a month window, with bound `Date`s; each count is distinct by run id.
   */
  async function healthCounts(today: string, period: AiPeriod): Promise<{ months: AiHealthMonthCount[]; groups: AiHealthGroupCount[] }> {
    const months = throughputMonths(today, period);
    const { start, end } = windowOf(today, period, "period");
    const counted = () => inWindow(runsInScope(), start, end).whereIn("run.status", [...STATUS_OUTCOMES.any]);
    const failed = [...AI_FAILED_STATUSES];
    const countWhen = (condition: string, bindings: (string | Date)[], alias: string) => connection.raw(
      `COUNT(DISTINCT CASE WHEN ${condition} THEN ?? END) AS ??`, [...bindings, "run.id", alias],
    );
    const [monthRow, groupRows] = await Promise.all([
      counted().select(...months.flatMap((month, index) => {
        const monthEnd = month.partial ? end : month.end;
        return [
          countWhen("?? >= ? AND ?? < ?", ["run.started_at", month.start, "run.started_at", monthEnd], `runs_${index}`),
          countWhen("?? >= ? AND ?? < ? AND ?? IN (?, ?)", ["run.started_at", month.start, "run.started_at", monthEnd, "run.status", ...failed], `failed_${index}`),
        ];
      })).first() as Promise<RecordValue | undefined>,
      counted()
        .groupBy("run.operation", "run.provider_name")
        .select(
          "run.operation as operation",
          "run.provider_name as provider_name",
          connection.raw("COUNT(DISTINCT ??) AS ??", ["run.id", "runs"]),
          countWhen("?? = ?", ["run.status", "completed"], "completed"),
          countWhen("?? = ?", ["run.status", "failed"], "failed"),
          countWhen("?? = ?", ["run.status", "interrupted"], "interrupted"),
        )
        .orderBy([{ column: "run.operation", order: "asc" }, { column: "run.provider_name", order: "asc" }]) as Promise<RecordValue[]>,
    ]);
    return {
      months: months.map((month, index) => ({
        monthStart: month.monthStart,
        partial: month.partial,
        runs: wholeCount(monthRow?.[`runs_${index}`] ?? 0),
        failedOrInterrupted: wholeCount(monthRow?.[`failed_${index}`] ?? 0),
      })),
      groups: groupRows.map((row) => ({
        operation: text(row.operation),
        providerName: text(row.provider_name),
        runs: wholeCount(row.runs),
        completed: wholeCount(row.completed),
        failed: wholeCount(row.failed),
        interrupted: wholeCount(row.interrupted),
      })),
    };
  }

  /** The newest AI-written fields' facts on assessments and active Risks in scope, for the edit share (D-23). */
  async function editShare(): Promise<EditShare> {
    const scope = { requestStatus: { $in: [...IN_SCOPE_REQUEST_STATUSES] } };
    const [assessments, risks] = await Promise.all([
      // 22-14 (C-W5): only an AI-drafted assessment has a generation date, so a draft started without AI takes no slot.
      query(ASSESSMENT_UID).findMany({
        where: { aiProvenance: { $notNull: true }, generatedDate: { $notNull: true }, assessmentRequest: scope },
        select: ["id", "aiProvenance"],
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        limit: AI_FIELD_SAMPLE_CAP,
      }),
      // Phase 16 D-13: a withdrawn Risk's fields are in no figure.
      query(RISK_UID).findMany({
        where: { ...ACTIVE_RISK_FILTER, aiProvenance: { $notNull: true }, assessment: { assessmentRequest: scope } },
        select: ["id", "aiProvenance"],
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        limit: AI_FIELD_SAMPLE_CAP,
      }),
    ]);
    const fields: { state: unknown; at: unknown }[] = [];
    for (const row of assessments) {
      const provenance = parseAssessmentAiProvenance(row.aiProvenance);
      if (provenance) for (const fact of Object.values(provenance.fields)) if (fact) fields.push({ state: fact.state, at: fact.at });
    }
    for (const row of risks) {
      const provenance = parseRiskAiProvenance(row.aiProvenance);
      if (provenance) for (const fact of Object.values(provenance.fields)) if (fact) fields.push({ state: fact.state, at: fact.at });
    }
    const share = editShareOf(fields, AI_FIELD_SAMPLE_CAP);
    return { ...share, truncated: share.truncated || assessments.length >= AI_FIELD_SAMPLE_CAP || risks.length >= AI_FIELD_SAMPLE_CAP };
  }

  function pageOf(input: AiRunRecordsInput): { page: number; pageSize: number } {
    const page = input.page ?? 1;
    const pageSize = input.pageSize ?? 25;
    if (!Number.isSafeInteger(page) || page < 1 || !(REPORT_RECORDS_PAGE_SIZES as readonly number[]).includes(pageSize)) {
      throw new AiAssistanceRepositoryError("CSRM AI assistance page is invalid.");
    }
    return { page, pageSize };
  }

  async function aiRunRecords(input: AiRunRecordsInput) {
    const outcome = input.outcome ?? "failed-or-interrupted";
    const window = input.window ?? "7d";
    if (!(AI_RUN_RECORD_OUTCOMES as readonly string[]).includes(outcome)) throw new AiAssistanceRepositoryError("CSRM AI assistance outcome is invalid.");
    const { page, pageSize } = pageOf(input);
    if (isStatusOutcome(outcome)) {
      return statusRecords({ today: input.today, period: input.period, outcome, window, page, pageSize, operation: input.operation, provider: input.provider });
    }
    // A proposal outcome: the health read's rows of that outcome, paginated in code, so the list equals its count.
    const { start, end } = windowOf(input.today, input.period, window);
    const health = await healthRuns(input.today, input.period);
    const matching = health.rows.filter(({ row, outcome: runOutcome }) => {
      const started = normalizeDateTime(row.started_at);
      return runOutcome === outcome
        && started !== null && started.getTime() >= start.getTime() && started.getTime() < end.getTime()
        && (input.operation === undefined || row.operation === input.operation)
        && (input.provider === undefined || row.provider_name === input.provider);
    });
    const pageRows = matching.slice((page - 1) * pageSize, page * pageSize).map(({ row }) => projectRun(row, null));
    return { figure: { outcome, window, count: matching.length, truncated: health.truncated }, rows: pageRows };
  }

  return {
    aiRunRecords,
    async failedRunCount({ today }) {
      const { start, end } = windowOf(today, THROUGHPUT_PERIODS[0], "7d");
      const row = await inWindow(runsInScope(), start, end)
        .whereIn("run.status", [...AI_FAILED_STATUSES])
        .countDistinct({ total: "run.id" })
        .first() as RecordValue | undefined;
      return wholeCount(row?.total ?? 0);
    },
    async aiAssistance({ today, period }) {
      const months = throughputMonths(today, period);
      const [failed, health, counts, share] = await Promise.all([
        statusRecords({ today, period, outcome: "failed-or-interrupted", window: "7d", page: 1, pageSize: FAILED_NEWEST_LIMIT }),
        healthRuns(today, period),
        healthCounts(today, period),
        editShare(),
      ]);
      // MD-05: the proposal outcomes fold the capped health read (their lists read the same runs); the month and group
      // figures are the exact counts, so each equals the list it opens.
      const exact = aiHealthFromCounts(counts.months, counts.groups);
      const fold = foldAiHealth(health.rows.map(({ row, outcome }) => ({
        operation: text(row.operation),
        providerName: text(row.provider_name),
        status: text(row.status),
        startedAt: normalizeDateTime(row.started_at) ?? new Date(Number.NaN),
        outcome,
      })), months);
      return {
        failedLastSevenDays: { count: failed.figure.count, windowStart: failedWindowStart(today).toISOString(), newest: failed.rows },
        months: exact.months,
        byOperationAndProvider: exact.byOperationProvider,
        outcomes: fold.outcomes,
        editShare: share,
        truncated: health.truncated,
      };
    },
  };
}
