/*
 * Failed AI jobs, their recovery, run outcomes and AI assistance health (Phase 21 D-21 to D-23; 21-RESEARCH R9;
 * docs/contract-gaps/phase-21-ai-job-history.md; 21-UI-SPEC orchestrator amendment 1).
 *
 * - A failed AI job is a run whose status is `failed` or `interrupted`, started in the current UTC day or the six
 *   before it (07 D-02's explicit today).
 * - Runs group by `(operation, jobId)`: job ids are unique per registry, not across them. A run with a null `jobId` is
 *   its own group and is never recovered (F-W19).
 * - "Completed on retry": a `failed` run whose group holds a `completed` run with a higher `attempt`, read whatever
 *   the window, because the retry may fall just after it. An `interrupted` run's job died with the process (the
 *   registries are in memory), so it is never recovered.
 * - A completed run's proposal outcome, first match wins: `edited` when any decision edited a value; `confirmed` when
 *   any accepted one; `dismissed-or-rejected` when any dismissed or rejected one; `lapsed` when a later completed run
 *   of the same operation and target exists, or the target assessment is released, or the run proposed at least one
 *   item and every proposed item's latest event is a system closure (a v2 `superseded`, or `lapsed` because its target
 *   stopped being editable); otherwise `still-proposed`. Only completed runs have an outcome, and the figures count
 *   runs by their outcome (amendment 1). A closure is not a decision, but a proposal the system has closed is not open
 *   either, so it never reads `still-proposed` (record 2 as amended by the pilot at G-6, 2026-12-03); a run with any
 *   item still open and no decision stays `still-proposed`.
 *
 * The folds take operation, status, times, attempt, provider name, decision kinds and the proposal's item keys only:
 * no instruction, context summary or proposal content is an input (T-21-04; G-3). JSON is parsed by the caller's readers, never in SQL (R-08-37). The
 * module is pure: it imports no zod, no Strapi and no database client.
 */
import type { AI_RUN_STATUSES } from "../../api/csrm-ai-run/services/ai-run-record";
import { AI_FAILED_WINDOW_DAYS } from "./insight-constants";
import type { ThroughputMonth } from "./report-math";
import { addUtcDays, isUtcDate, normalizeDateTime, utcDateToInstant } from "./utc-date";

export type AiRunStatus = (typeof AI_RUN_STATUSES)[number];

/** D-21: the statuses of a failed AI job. */
export const AI_FAILED_STATUSES = Object.freeze(["failed", "interrupted"] as const satisfies readonly AiRunStatus[]);

/** D-23: a completed run's proposal outcome, in the order the report shows them. */
export const RUN_PROPOSAL_OUTCOMES = Object.freeze(["confirmed", "edited", "dismissed-or-rejected", "lapsed", "still-proposed"] as const);
export type RunProposalOutcome = (typeof RUN_PROPOSAL_OUTCOMES)[number];

export const RUN_RECOVERY = "completed-on-retry" as const;
export type RunRecovery = typeof RUN_RECOVERY;

/** The facts of one run the grouping reads. */
export type AiRunFacts = {
  documentId: string;
  operation: string;
  status: string;
  jobId: string | null;
  attempt: number | null;
  startedAt: Date;
};
/** A run with the record it worked on, for the later-run rule. */
export type AiRunTargetFacts = AiRunFacts & { targetDocumentId: string | null };

/**
 * One decision event as a run's log stores it, of which only the kind is read: Phase 12's v1 events carry `kind`
 * (`accepted`, `dismissed`, `restored`, `edited`), the v2 item events `action` (`accepted`, `rejected`, `restored`,
 * `superseded`, `lapsed`) with the `item` they name and, on an accepted item, the `edits` made before accepting.
 */
export type RunDecisionSignal = { kind?: unknown; action?: unknown; item?: unknown; edits?: unknown };
export type RunOutcomeContext = { laterCompletedForTarget: boolean; targetReleased: boolean };

/** One run as the health folds read it, its outcome already taken with `runOutcomeOf`. */
export type AiHealthRun = { operation: string; providerName: string; status: string; startedAt: Date; outcome: RunProposalOutcome | null };
export type AiHealthMonth = { monthStart: string; partial: boolean; runs: number; failedOrInterrupted: number; failureRate: number | null };
export type AiHealthGroup = {
  operation: string;
  providerName: string;
  runs: number;
  completed: number;
  failed: number;
  interrupted: number;
  failureRate: number | null;
};
export type AiProposalOutcomeCounts = { confirmed: number; edited: number; dismissedOrRejected: number; lapsed: number; stillProposed: number };
export type AiHealth = { months: AiHealthMonth[]; byOperationProvider: AiHealthGroup[]; outcomes: AiProposalOutcomeCounts };
export type EditShare = { share: number | null; sampleSize: number; truncated: boolean };

const FAILED_SET: ReadonlySet<string> = new Set(AI_FAILED_STATUSES);
const oneDecimalPercent = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 1_000) / 10);

function validTime(value: unknown): number | null {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.getTime() : null;
}

export function isFailedRunStatus(status: unknown): boolean {
  return typeof status === "string" && FAILED_SET.has(status);
}

/** D-21: the window's first instant, 00:00 UTC on the sixth day before today. */
export function failedWindowStart(today: string): Date {
  if (!isUtcDate(today)) throw new RangeError("today must be a YYYY-MM-DD UTC calendar date.");
  return utcDateToInstant(addUtcDays(today, -(AI_FAILED_WINDOW_DAYS - 1)));
}

/** Whether a run started inside the failed-jobs window. */
export function inFailedWindow(startedAt: Date, today: string): boolean {
  const time = validTime(startedAt);
  return time !== null && time >= failedWindowStart(today).getTime();
}

/** The group a run belongs to: `(operation, jobId)`, or the run alone when it has no `jobId`. */
export function groupKeyOf(run: Pick<AiRunFacts, "documentId" | "operation" | "jobId">): string {
  return run.jobId === null ? `\u0001${run.documentId}` : `${run.operation}\u0000${run.jobId}`;
}

/** The runs grouped by job, each group in the order the runs arrived. */
export function groupRunsByJob<R extends AiRunFacts>(runs: readonly R[]): Map<string, R[]> {
  const groups = new Map<string, R[]>();
  for (const run of runs) {
    const key = groupKeyOf(run);
    const group = groups.get(key);
    if (group) group.push(run);
    else groups.set(key, [run]);
  }
  return groups;
}

/** "Completed on retry" for a failed run whose job later completed with a higher attempt; otherwise null. */
export function recoveryOf(run: AiRunFacts, groupRuns: readonly AiRunFacts[]): RunRecovery | null {
  if (run.status !== "failed" || run.jobId === null || run.attempt === null || !Number.isSafeInteger(run.attempt)) return null;
  const attempt = run.attempt;
  const recovered = groupRuns.some((other) => other.operation === run.operation
    && other.jobId === run.jobId
    && other.status === "completed"
    && other.attempt !== null
    && Number.isSafeInteger(other.attempt)
    && other.attempt > attempt);
  return recovered ? RUN_RECOVERY : null;
}

/** Whether a completed run of the same operation and target started after this one (the proposal lapsed). */
export function laterCompletedForTarget(run: AiRunTargetFacts, runs: readonly AiRunTargetFacts[]): boolean {
  const started = validTime(run.startedAt);
  if (run.targetDocumentId === null || started === null) return false;
  return runs.some((other) => {
    const otherStarted = validTime(other.startedAt);
    return other.documentId !== run.documentId
      && other.operation === run.operation
      && other.targetDocumentId === run.targetDocumentId
      && other.status === "completed"
      && otherStarted !== null
      && otherStarted > started;
  });
}

/**
 * Phase 21 code review MD-04 (part): laterCompletedForTarget for every run of `runs`, from one pass that keeps the latest
 * completed start per `(operation, target)`, so classifying n runs is linear rather than n squared. A run answers true
 * exactly when a completed run of its operation and target started after it.
 */
export function laterCompletedIndex(runs: readonly AiRunTargetFacts[]): (run: AiRunTargetFacts) => boolean {
  const latest = new Map<string, number>();
  for (const other of runs) {
    const started = validTime(other.startedAt);
    if (other.status !== "completed" || other.targetDocumentId === null || started === null) continue;
    const key = `${other.operation}\u0000${other.targetDocumentId}`;
    const kept = latest.get(key);
    if (kept === undefined || started > kept) latest.set(key, started);
  }
  return (run) => {
    const started = validTime(run.startedAt);
    if (run.targetDocumentId === null || started === null) return false;
    const kept = latest.get(`${run.operation}\u0000${run.targetDocumentId}`);
    return kept !== undefined && kept > started;
  };
}

type DecisionSignal = "edited" | "accepted" | "dismissed-or-rejected";

function decisionSignal(event: RunDecisionSignal): DecisionSignal | null {
  if (event.kind === "edited") return "edited";
  if (event.kind === "accepted") return "accepted";
  if (event.kind === "dismissed") return "dismissed-or-rejected";
  if (event.action === "accepted") return Array.isArray(event.edits) && event.edits.length > 0 ? "edited" : "accepted";
  if (event.action === "rejected") return "dismissed-or-rejected";
  return null;
}

/** Whether the run proposed at least one item and every proposed item's latest v2 event is a system closure. */
function allProposedItemsClosed(proposedItems: readonly string[], decisions: readonly RunDecisionSignal[]): boolean {
  const keys = new Set(proposedItems);
  if (keys.size === 0) return false;
  const latest = new Map<string, unknown>();
  for (const event of decisions) {
    if (typeof event.item === "string" && keys.has(event.item)) latest.set(event.item, event.action);
  }
  return [...keys].every((key) => latest.get(key) === "superseded" || latest.get(key) === "lapsed");
}

/**
 * A completed run's proposal outcome from its decisions (21-01 record 2's order, as amended at G-6); null for any
 * other run. `proposedItems` are the proposal's item keys (`i-1` and so on), never its content; a run without them
 * (a v1 log) has no item the system could close.
 */
export function runOutcomeOf(
  run: { status: string; decisions: readonly RunDecisionSignal[]; proposedItems?: readonly string[] },
  context: RunOutcomeContext,
): RunProposalOutcome | null {
  if (run.status !== "completed") return null;
  const signals = new Set<DecisionSignal>();
  for (const event of run.decisions) {
    const signal = decisionSignal(event);
    if (signal !== null) signals.add(signal);
  }
  if (signals.has("edited")) return "edited";
  if (signals.has("accepted")) return "confirmed";
  if (signals.has("dismissed-or-rejected")) return "dismissed-or-rejected";
  if (context.laterCompletedForTarget || context.targetReleased) return "lapsed";
  if (allProposedItemsClosed(run.proposedItems ?? [], run.decisions)) return "lapsed";
  return "still-proposed";
}

const OUTCOME_KEYS: Readonly<Record<RunProposalOutcome, keyof AiProposalOutcomeCounts>> = Object.freeze({
  "confirmed": "confirmed",
  "edited": "edited",
  "dismissed-or-rejected": "dismissedOrRejected",
  "lapsed": "lapsed",
  "still-proposed": "stillProposed",
});

/**
 * D-23 over the period's months: per month the runs started, the failed or interrupted ones and the failure rate (a
 * percentage to one decimal, null with no runs); per `(operation, providerName)` the same by status; and the runs by
 * proposal outcome. A run started outside the months is not counted.
 */
export function foldAiHealth(runs: readonly AiHealthRun[], months: readonly ThroughputMonth[]): AiHealth {
  const served = months.map(({ monthStart, partial }) => ({ monthStart, partial, runs: 0, failedOrInterrupted: 0, failureRate: null as number | null }));
  const groups = new Map<string, AiHealthGroup>();
  const outcomes: AiProposalOutcomeCounts = { confirmed: 0, edited: 0, dismissedOrRejected: 0, lapsed: 0, stillProposed: 0 };
  for (const run of runs) {
    const time = validTime(run.startedAt);
    if (time === null) continue;
    const index = months.findIndex((month) => time >= month.start.getTime() && time < month.end.getTime());
    if (index < 0) continue;
    const failed = isFailedRunStatus(run.status);
    served[index].runs += 1;
    if (failed) served[index].failedOrInterrupted += 1;
    const key = `${run.operation}\u0000${run.providerName}`;
    const group = groups.get(key) ?? { operation: run.operation, providerName: run.providerName, runs: 0, completed: 0, failed: 0, interrupted: 0, failureRate: null };
    group.runs += 1;
    if (run.status === "completed") group.completed += 1;
    if (run.status === "failed") group.failed += 1;
    if (run.status === "interrupted") group.interrupted += 1;
    groups.set(key, group);
    if (run.outcome !== null) outcomes[OUTCOME_KEYS[run.outcome]] += 1;
  }
  for (const month of served) month.failureRate = oneDecimalPercent(month.failedOrInterrupted, month.runs);
  const byOperationProvider = [...groups.values()]
    .map((group) => ({ ...group, failureRate: oneDecimalPercent(group.failed + group.interrupted, group.runs) }))
    .sort((left, right) => (left.operation < right.operation ? -1 : left.operation > right.operation ? 1
      : left.providerName < right.providerName ? -1 : left.providerName > right.providerName ? 1 : 0));
  return { months: served, byOperationProvider, outcomes };
}

/** One month's exact counts, or one `(operation, providerName)` group's, as SQL counts them (MD-05). */
export type AiHealthMonthCount = { monthStart: string; partial: boolean; runs: number; failedOrInterrupted: number };
export type AiHealthGroupCount = { operation: string; providerName: string; runs: number; completed: number; failed: number; interrupted: number };

/**
 * Phase 21 code review MD-05 (D-26): the month and group figures from exact counts, with their failure rates and the
 * fold's order, so each equals the runs list it opens whatever the health read's cap.
 */
export function aiHealthFromCounts(months: readonly AiHealthMonthCount[], groups: readonly AiHealthGroupCount[]): Pick<AiHealth, "months" | "byOperationProvider"> {
  return {
    months: months.map((month) => ({ ...month, failureRate: oneDecimalPercent(month.failedOrInterrupted, month.runs) })),
    byOperationProvider: groups
      .map((group) => ({ ...group, failureRate: oneDecimalPercent(group.failed + group.interrupted, group.runs) }))
      .sort((left, right) => (left.operation < right.operation ? -1 : left.operation > right.operation ? 1
        : left.providerName < right.providerName ? -1 : left.providerName > right.providerName ? 1 : 0)),
  };
}

/**
 * D-23: the share of AI-written fields an analyst edited before confirming, as a percentage to one decimal, over the
 * newest `cap` fields in state `accepted` or `edited` by `at`; null with none. Fields still proposed, or with no
 * readable `at`, are not in the sample.
 */
export function editShareOf(fields: readonly { state: unknown; at: unknown }[], cap: number): EditShare {
  if (!Number.isSafeInteger(cap) || cap < 1) throw new RangeError("cap must be a whole number, one or more.");
  const decided = fields.flatMap(({ state, at }) => {
    if (state !== "accepted" && state !== "edited") return [];
    const time = normalizeDateTime(at);
    return time === null ? [] : [{ edited: state === "edited", time: time.getTime() }];
  });
  decided.sort((left, right) => right.time - left.time);
  const sample = decided.slice(0, cap);
  const edited = sample.filter((field) => field.edited).length;
  return { share: oneDecimalPercent(edited, sample.length), sampleSize: sample.length, truncated: decided.length > cap };
}
