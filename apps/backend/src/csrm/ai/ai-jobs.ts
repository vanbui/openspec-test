import { randomBytes } from "node:crypto";

import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

import type { ConflictReason } from "../conflict-reasons";
import { isApplicationEnabled } from "../../platform/application-config";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { JOB_UID, scopedJobDedupeKey } from "../../platform/jobs/contracts";
import { wakeJobLane } from "../../platform/jobs/lifecycle";
import { JOB_PAYLOAD_VERSION } from "../../platform/jobs/payload";
import { defineJobHandler, type JobHandlerContext, type RegisteredJobHandler } from "../../platform/jobs/registry";
import { createJobStore } from "../../platform/jobs/store";
import { createJobTransitions } from "../../platform/jobs/transitions";

/*
 * CSRM's AI jobs on the platform job runner (docs/adr/0014-csrm-ai-jobs-on-the-platform-runner.md). Each job is one
 * `idambox-job` row: the platform fields say whether it waits, runs or has ended, and the private payload holds what
 * the analyst's reads show. The rules an analyst meets:
 *
 * - One job per key at a time. A start or a retry decides this inside a transaction that holds the row lock of the
 *   record the job works on, so the caller passes through that lock first.
 * - A job that fails on its own stays failed until an analyst retries it, as a new attempt that names them.
 * - A job cut off by a restart runs once more, as a new attempt. When the cut-off attempt had already saved its
 *   result, that result ends the job and the AI is not asked again.
 * - An ended job is readable for an hour. Its row stays; the platform deletes no job.
 *
 * This module authorises nothing: who may start, read or retry a job is each workflow's rule.
 */

export const CSRM_AI_JOB_LANE = "csrm-ai";
export const AI_JOB_RETENTION_MS = 3_600_000;
/** One over the review queues' bound (MAX_ACTIVE_GENERATION_REQUEST_IDS), so a read beyond it is seen and refused. */
const ACTIVE_JOBS_READ_MAX = 1_001;
/** The most jobs of one type a read of the current ones considers, newest first. */
const CURRENT_JOBS_READ_MAX = 1_500;
/** The first run, and the one after a restart. */
const MAX_RUNS = 2;

export type AiJobStatus = "queued" | "running" | "completed" | "failed";
/** Phase 14 D-33: a CONTEXT_TOO_LARGE failure keeps the files included when the context was refused, by documentId. */
export type AiJobFailureRecord = { code: string; message: string; attachmentDocumentIds?: string[] };
export type AiJobBase = {
  jobId: string;
  key: string;
  initiatingAnalystDocumentId: string;
  status: AiJobStatus;
  attempt: number;
  queuedAt: string;
  startedAt?: string;
  completedAt?: string;
  /** The current attempt's AI run, once it exists. */
  runId?: string;
  /** The record a completed job made, for the types that make one. */
  resultId?: string;
  failure?: AiJobFailureRecord;
};
/** A job as its workflow reads it: the common fields beside the type's own. */
export type AiJob<TData extends object> = AiJobBase & TData;
/** What an execution may report while it runs: the run it created, so a failed attempt still names it. */
export type AiJobReport = { recordRun: (runId: string) => Promise<void> };
export type AiJobResult = { runId?: string; resultId?: string };
/** What a saved run says about its job's result. */
export type CompletedAiRun = { runId: string; questionnaireId: string | null; assessmentId: string | null };

/**
 * A failure the job keeps: a closed code, a safe one-line message, and for a too-large context the files it counted
 * (Phase 14 D-33 and D-34). Anything else fails as the type's generic failure.
 */
export class AiJobFailure extends Error {
  constructor(public readonly code: string, public readonly safeMessage: string, public readonly attachmentDocumentIds: readonly string[] = []) {
    super(safeMessage);
    this.name = "AiJobFailure";
  }
}

/** A job operation refused with the status the route answers. */
export class AiJobError extends Error {
  constructor(public readonly status: 400 | 403 | 404 | 409, message: string, public readonly reason?: ConflictReason) {
    super(message);
    this.name = "AiJobError";
  }
}

/** What a proposal job of either kind records for a failure with no safe code of its own. */
export const AI_PROPOSAL_GENERIC_FAILURE = Object.freeze({ code: "AI_PROPOSAL_FAILED", message: "The AI proposal failed safely." });
const SAFE_CODE = /^[A-Z][A-Z0-9_]{0,63}$/;
/* At most the files a request can hold (ATTACHMENT_LIMITS.maxActivePerRequest). */
const MAX_FAILURE_ATTACHMENTS = 20;
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const nonBlank = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= 255;
const instant = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const relationId = (value: unknown): string | null => record(value) && typeof value.documentId === "string" ? value.documentId : null;

/** The one safe code and message an error is recorded with, on the job and on its run alike (IN-102). */
export function safeAiJobFailure(error: unknown, generic: Readonly<AiJobFailureRecord>): AiJobFailureRecord {
  if (!(error instanceof AiJobFailure) || !SAFE_CODE.test(error.code) || !nonBlank(error.safeMessage) || /[\r\n<>]/.test(error.safeMessage)) return { ...generic };
  const ids = error.attachmentDocumentIds;
  const kept = Array.isArray(ids) && ids.length <= MAX_FAILURE_ATTACHMENTS && ids.every(nonBlank) ? [...ids] : [];
  return { code: error.code, message: error.safeMessage, ...(kept.length ? { attachmentDocumentIds: kept } : {}) };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The stored payload
 * ------------------------------------------------------------------------------------------------------------------- */

type AiJobPayload<TData> = Omit<AiJobBase, "status"> & { data: TData };
/** The row fields a read uses, from the runner or from Strapi. */
export type AiJobRow = { id: number; status: string; attempts: number; payload: unknown; completedAt?: unknown };

function parsePayload<TData extends object>(value: unknown): AiJobPayload<TData> {
  if (!record(value) || !nonBlank(value.jobId) || !nonBlank(value.key) || !nonBlank(value.initiatingAnalystDocumentId)
    || !Number.isSafeInteger(value.attempt) || Number(value.attempt) < 1 || !instant(value.queuedAt) || !record(value.data)) {
    throw new Error("CSRM AI job payload is invalid.");
  }
  return value as AiJobPayload<TData>;
}

const ROW_STATUS: Readonly<Record<string, AiJobStatus>> = Object.freeze({ pending: "queued", processing: "running", completed: "completed", cancelled: "failed", "dead-letter": "failed" });

/** A stored row as its workflow reads it. A run after a restart is the attempt after the one that was cut off. */
export function readAiJob<TData extends object>(row: AiJobRow, generic: Readonly<AiJobFailureRecord>): AiJob<TData> {
  const payload = parsePayload<TData>(row.payload);
  const status = ROW_STATUS[row.status];
  if (!status) throw new Error("CSRM AI job payload is invalid.");
  const ended = status === "completed" || status === "failed";
  const columnEnd = row.completedAt instanceof Date ? row.completedAt.toISOString() : typeof row.completedAt === "number" ? new Date(row.completedAt).toISOString() : row.completedAt;
  const completedAt = payload.completedAt ?? (instant(columnEnd) ? new Date(columnEnd).toISOString() : undefined);
  return {
    ...payload.data,
    jobId: payload.jobId, key: payload.key, initiatingAnalystDocumentId: payload.initiatingAnalystDocumentId,
    status, attempt: payload.attempt + Math.max(0, row.attempts - 1), queuedAt: payload.queuedAt,
    ...(payload.startedAt ? { startedAt: payload.startedAt } : {}),
    ...(ended && completedAt ? { completedAt } : {}),
    ...(payload.runId ? { runId: payload.runId } : {}),
    ...(status === "completed" && payload.resultId ? { resultId: payload.resultId } : {}),
    // A job whose second run was cut off too has no failure of its own to show.
    ...(status === "failed" ? { failure: payload.failure ?? { ...generic } } : {}),
  };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Questions about a set of jobs read together
 * ------------------------------------------------------------------------------------------------------------------- */

type Listed = Pick<AiJobBase, "jobId" | "key" | "status" | "queuedAt" | "completedAt">;
export const isActiveAiJob = (job: Pick<AiJobBase, "status">): boolean => job.status === "queued" || job.status === "running";

/** The queued or running job on a key, or null. */
export function activeOnKey<T extends Listed>(jobs: readonly T[], key: string): T | null {
  return jobs.find((job) => job.key === key && isActiveAiJob(job)) ?? null;
}

/** The job started or retried last on a key, or null. `queuedAt` always moves forward on a key (`nextQueuedAt`). */
export function newestOnKey<T extends Listed>(jobs: readonly T[], key: string): T | null {
  return jobs.filter((job) => job.key === key).reduce<T | null>((newest, job) => !newest || job.queuedAt > newest.queuedAt ? job : newest, null);
}

/** The key's current job: the active one, else the one started last. */
export const currentOnKey = <T extends Listed>(jobs: readonly T[], key: string): T | null => activeOnKey(jobs, key) ?? newestOnKey(jobs, key);

/** Whether a job may be retried now: it failed, and nothing else waits or runs on its key. Who may retry is the caller's rule. */
export const mayRetryAiJob = (jobs: readonly Listed[], job: Pick<Listed, "status" | "key">): boolean => job.status === "failed" && activeOnKey(jobs, job.key) === null;

/** The failed job of each key that no later job on its key has replaced, newest first (Phase 16 D-41). */
export function standingFailures<T extends Listed>(jobs: readonly T[]): T[] {
  return jobs.filter((job) => job.status === "failed" && newestOnKey(jobs, job.key)?.jobId === job.jobId)
    .sort((left, right) => (right.completedAt ?? "").localeCompare(left.completedAt ?? "") || left.jobId.localeCompare(right.jobId));
}

/** The queued and running jobs, oldest first. */
export function activeAiJobs<T extends Listed>(jobs: readonly T[]): T[] {
  return jobs.filter(isActiveAiJob).sort((left, right) => left.queuedAt.localeCompare(right.queuedAt) || left.jobId.localeCompare(right.jobId));
}

function nextQueuedAt(jobs: readonly Listed[], key: string): string {
  const newest = newestOnKey(jobs, key);
  return new Date(Math.max(Date.now(), newest ? Date.parse(newest.queuedAt) + 1 : 0)).toISOString();
}

/* ---------------------------------------------------------------------------------------------------------------------
 * One type of job
 * ------------------------------------------------------------------------------------------------------------------- */

export type AiJobDefinition<TData extends object> = {
  /** The stored job type. It names existing rows, so it never changes. */
  type: string;
  genericFailure: Readonly<AiJobFailureRecord>;
  execute: (strapi: Core.Strapi, job: AiJob<TData>, report: AiJobReport) => Promise<AiJobResult>;
  /** The result of a run an earlier attempt of this job saved before it was cut off. */
  savedResult: (run: CompletedAiRun) => AiJobResult | null;
};

export type AiJobStart<TData extends object> = { key: string; initiatingAnalystDocumentId: string; data: TData };

type JobQuery = { findMany: (query: Record<string, unknown>) => Promise<AiJobRow[]>; findOne: (query: Record<string, unknown>) => Promise<AiJobRow | null> };

async function completedRunOf(strapi: Core.Strapi, jobId: string): Promise<CompletedAiRun | null> {
  const run = await strapi.documents("api::csrm-ai-run.csrm-ai-run").findFirst({
    filters: { jobId: { $eq: jobId }, status: { $eq: "completed" } }, fields: ["documentId"],
    populate: { questionnaire: { fields: ["documentId"] }, assessment: { fields: ["documentId"] } },
  });
  return run ? { runId: run.documentId, questionnaireId: relationId(run.questionnaire), assessmentId: relationId(run.assessment) } : null;
}

export function defineAiJobs<TData extends object>(definition: AiJobDefinition<TData>) {
  const { type, genericFailure } = definition;

  function on(host: unknown) {
    const strapi = host as Core.Strapi;
    // Strapi's own query, so a read inside a caller's transaction sees that transaction's rows.
    const rows = () => strapi.db.query(JOB_UID) as unknown as JobQuery;
    const own = { application: "csrm", type };
    const read = (row: AiJobRow) => readAiJob<TData>(row, genericFailure);
    const expired = (job: AiJob<TData>) => !isActiveAiJob(job) && Date.now() - Date.parse(job.completedAt ?? job.queuedAt) > AI_JOB_RETENTION_MS;

    /** Every queued and running job of this type. */
    async function active(): Promise<AiJob<TData>[]> {
      return (await rows().findMany({ where: { ...own, status: { $in: ["pending", "processing"] } }, orderBy: { id: "asc" }, limit: ACTIVE_JOBS_READ_MAX })).map(read);
    }

    /** Every queued and running job, and those that ended within the hour, in one read so no job is missed or listed twice. */
    async function current(): Promise<AiJob<TData>[]> {
      const since = new Date(Date.now() - AI_JOB_RETENTION_MS).toISOString();
      return (await rows().findMany({
        where: { ...own, $or: [{ status: { $in: ["pending", "processing"] } }, { completedAt: { $gte: since } }] }, orderBy: { id: "desc" }, limit: CURRENT_JOBS_READ_MAX,
      })).map(read).filter((job) => !expired(job));
    }

    async function get(jobId: unknown): Promise<AiJob<TData> | null> {
      if (!nonBlank(jobId)) return null;
      const row = await rows().findOne({ where: { scopedDedupeKey: scopedJobDedupeKey("csrm", type, jobId) } });
      const job = row ? read(row) : null;
      return job && !expired(job) ? job : null;
    }

    const inTransaction = <T>(work: (trx: Knex.Transaction) => Promise<T>): Promise<T> =>
      strapi.db.transaction(({ trx }) => work(trx as Knex.Transaction)) as Promise<T>;

    /**
     * Queues a job. The caller holds the row lock that orders starts on this key and has found no active job on it;
     * `wake` follows once that transaction has committed.
     */
    async function enqueue(start: AiJobStart<TData>, known: readonly AiJob<TData>[]): Promise<AiJob<TData>> {
      if (!nonBlank(start?.key) || !nonBlank(start.initiatingAnalystDocumentId) || !record(start.data)) throw new AiJobError(400, "AI job request is invalid.");
      const jobId = randomBytes(18).toString("base64url");
      const payload: AiJobPayload<TData> = { jobId, key: start.key, initiatingAnalystDocumentId: start.initiatingAnalystDocumentId, attempt: 1, queuedAt: nextQueuedAt(known, start.key), data: start.data };
      return read(await inTransaction((trx) => createJobStore(strapi).enqueue({ ...own, application: "csrm", dedupeKey: jobId, payload: plain(payload), payloadVersion: JOB_PAYLOAD_VERSION, maxAttempts: MAX_RUNS }, trx)));
    }

    /** Queues a failed job's new attempt, the retrying analyst's (Phase 13 D-18), under the same lock as a start. */
    async function retry(job: AiJob<TData>, analystDocumentId: string, known: readonly AiJob<TData>[]): Promise<AiJob<TData>> {
      if (!nonBlank(analystDocumentId)) throw new AiJobError(400, "AI job retry is invalid.");
      const { jobId, key, initiatingAnalystDocumentId: _initiator, status: _status, attempt, queuedAt: _queued, startedAt: _started, completedAt: _completed, runId: _run, resultId: _result, failure: _failure, ...data } = job;
      const payload: AiJobPayload<TData> = { jobId, key, initiatingAnalystDocumentId: analystDocumentId, attempt: attempt + 1, queuedAt: nextQueuedAt(known, key), data: data as unknown as TData };
      const restarted = mayRetryAiJob(known, job)
        ? await inTransaction((trx) => createJobStore(strapi).restart({ application: "csrm", type, dedupeKey: jobId, payload: plain(payload), payloadVersion: JOB_PAYLOAD_VERSION }, trx))
        : null;
      if (!restarted) throw new AiJobError(409, "Only failed jobs can be retried.");
      return read(restarted);
    }

    /** Starts committed work now rather than at the next poll. */
    const wake = (): void => wakeJobLane(strapi, CSRM_AI_JOB_LANE);

    /**
     * The job once its current attempt has ended, or null when there is none. For tests and in-process callers that
     * must wait for a job; it authorises nothing, so no route may serve it.
     */
    async function settled(jobId: string): Promise<AiJob<TData> | null> {
      for (;;) {
        const job = await get(jobId);
        if (!job || !isActiveAiJob(job)) return job;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
    return { active, current, get, enqueue, retry, wake, settled };
  }

  /*
   * Runs one claimed attempt and records how it ended, so the runner's own retry never applies. The attempt is bounded
   * by its provider's request timeout, not by the runner's deadline: the lease is renewed while it runs. When this
   * process stops, the attempt is left with its lease, and the next process runs the job again after the lease ends.
   */
  async function run(strapi: Core.Strapi, stored: AiJobPayload<TData>, context: JobHandlerContext): Promise<void> {
    const transitions = createJobTransitions(strapi);
    const { id, generation, leaseOwner } = context.job;
    const authority = { id, generation, leaseOwner: leaseOwner as string };
    const leaseMs = readJobRunnerConfig().leaseMs;
    let payload: AiJobPayload<TData> = { ...stored, startedAt: new Date().toISOString(), runId: undefined };
    const save = () => transitions.renew(authority, leaseMs, undefined, plain(payload));
    if ((await save()).status !== "renewed") return;
    const heartbeat = setInterval(() => { void transitions.renew(authority, leaseMs).catch(() => undefined); }, Math.ceil(leaseMs / 3));
    heartbeat.unref();
    const attempt = async (): Promise<void> => {
      let ended: { result: AiJobResult } | { failure: AiJobFailureRecord };
      try {
        const saved = context.job.attempts > 1 ? await completedRunOf(strapi, payload.jobId) : null;
        const known = saved ? definition.savedResult(saved) : null;
        ended = { result: known ?? await definition.execute(strapi, readAiJob<TData>({ ...context.job, payload }, genericFailure), {
          recordRun: async (runId) => { if (nonBlank(runId)) { payload = { ...payload, runId }; await save(); } },
        }) };
        if (!nonBlank(ended.result.runId) && !nonBlank(ended.result.resultId)) ended = { failure: { ...genericFailure } };
      } catch (error) {
        ended = { failure: safeAiJobFailure(error, genericFailure) };
      }
      clearInterval(heartbeat);
      const completedAt = new Date().toISOString();
      if ("result" in ended) await transitions.complete(authority, undefined, plain({ ...payload, ...ended.result, completedAt }));
      else await transitions.cancel(authority, undefined, { errorCode: ended.failure.code, payload: plain({ ...payload, failure: ended.failure, completedAt }) });
    };
    const stopping = context.shutdown;
    if (!stopping) return attempt();
    let leave: () => void = () => undefined;
    const left = new Promise<void>((resolve) => { leave = resolve; });
    stopping.addEventListener("abort", leave, { once: true });
    if (stopping.aborted) leave();
    try { await Promise.race([attempt(), left]); }
    finally { clearInterval(heartbeat); stopping.removeEventListener("abort", leave); }
  }

  /** The runner's handler for this type. */
  function handler(strapi: Core.Strapi): RegisteredJobHandler {
    return defineJobHandler<AiJobPayload<TData>>({
      application: "csrm", type, payloadVersion: JOB_PAYLOAD_VERSION, schema: { parse: parsePayload<TData> }, lane: CSRM_AI_JOB_LANE,
      attemptMs: 300_000, eligible: () => isApplicationEnabled("csrm"),
      handle: (payload, context) => run(strapi, payload, context),
    });
  }
  return { on, handler };
}

/* The stored form: a key with no value is absent, as the payload's JSON check requires. */
function plain(value: object): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}
