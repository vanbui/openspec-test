import { randomBytes } from "node:crypto";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { isApplicationEnabled } from "../../platform/application-config";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { JOB_UID } from "../../platform/jobs/contracts";
import { jobDatabaseLayout } from "../../platform/jobs/database-invariants";
import { productionJobsFor } from "../../platform/jobs/production-registry";
import { createJobRunner } from "../../platform/jobs/runner";
import { jobDatabaseNow } from "../../platform/jobs/store";
import { runAdvisoryWrite } from "./feedback-authority";
import type { WritingFeedbackConfig } from "./feedback-config";
import { FeedbackContextError, parseFeedbackContext } from "./feedback-context";
import { WritingCoordinationRefusal, lockWritingFeedbackContext, writingFeedbackInputDigest, type CoordinationRefusal } from "./feedback-coordination";
import { readWritingFeedbackConfig } from "./feedback-handler";
import { writingFeedbackFitsCapacity } from "./feedback-provider";
import { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, writingFeedbackPayloadParser, type WritingFeedbackPayload } from "./feedback-payload";

/**
 * The explicit Tutor feedback request (approved record lms-writing-feedback-request.md). Under one coordinated
 * transaction (submission before job) it either reconciles the current intent (200) or mints one new private intent,
 * enqueues it through the registered handler and links it with the single-use request-link capability (202). Nothing
 * is acknowledged before commit, and no payload, generation, lease, attempt, error or provider detail leaves here.
 */
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const STATUSES = ["pending", "processing", "completed", "cancelled", "dead-letter"] as const;
type JobStatus = typeof STATUSES[number];
const ACTIVE = new Set<string>(["pending", "processing", "completed"]);
const TERMINAL_RETRYABLE = new Set<string>(["cancelled", "dead-letter"]);
type Row = { id: number; documentId: string; [key: string]: unknown };

export type WritingFeedbackJobSummary = Readonly<{ documentId: string; status: JobStatus; createdAt: string; completedAt: string | null }>;
export type WritingFeedbackRequestResult = Readonly<{ status: 200 | 202; data: WritingFeedbackJobSummary }>;

const failure = (status: 403 | 409 | 503): never => {
  const [name, message] = status === 403 ? ["ForbiddenError", "LMS record access is denied."]
    : status === 409 ? ["ConflictError", "Writing feedback cannot be requested for this submission in its current state."]
      : ["ServiceUnavailableError", "Writing feedback is unavailable."];
  throw Object.assign(new Error(message), { status, name, expose: true });
};
const REFUSAL_STATUS: Readonly<Record<CoordinationRefusal, 403 | 409 | 503>> = Object.freeze({
  "actor-inactive": 403, "grant-revoked": 403, "not-tutor": 403, "student-not-member": 403, "consent-missing": 409,
  "context-changed": 409, "context-missing": 503, "settings-missing": 503,
});

/** Database datetime values as UTC strings: PostgreSQL returns Date, SQLite stores epoch milliseconds. */
export function utcInstant(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const time = value instanceof Date ? value.getTime()
    : typeof value === "number" ? value
      : typeof value === "string" ? (/^\d+$/.test(value) ? Number(value) : Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(" ", "T")}Z`))
        : Number.NaN;
  if (!Number.isFinite(time)) throw new Error("LMS_WRITING_JOB_TIME_INVALID");
  return new Date(time).toISOString();
}

/** The four safe fields, from a fresh read of the persisted job row; anything missing or unparseable refuses. */
async function readSummary(host: Core.Strapi, trx: Knex.Transaction, jobId: number): Promise<WritingFeedbackJobSummary & { payload: unknown; application: unknown }> {
  const { table, columns } = jobDatabaseLayout(host);
  const attributes = host.db.metadata.get(JOB_UID).attributes as Record<string, { columnName?: string } | undefined>;
  const documentIdColumn = attributes.documentId?.columnName;
  const createdAtColumn = attributes.createdAt?.columnName;
  if (!documentIdColumn || !createdAtColumn) throw new Error("LMS_WRITING_JOB_METADATA_MISSING");
  const row = await trx(table).where(columns.id, jobId).first({ documentId: documentIdColumn, createdAt: createdAtColumn,
    status: columns.status, completedAt: columns.completedAt, payload: columns.payload, application: columns.application }) as Record<string, unknown> | undefined;
  if (!row || typeof row.documentId !== "string" || !/^[a-z0-9]{24}$/.test(row.documentId)
    || !STATUSES.includes(row.status as JobStatus)) throw new Error("LMS_WRITING_JOB_SUMMARY_INVALID");
  const createdAt = utcInstant(row.createdAt);
  if (!createdAt) throw new Error("LMS_WRITING_JOB_SUMMARY_INVALID");
  return { documentId: row.documentId, status: row.status as JobStatus, createdAt, completedAt: utcInstant(row.completedAt),
    payload: typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload, application: row.application };
}

/** The raw store insert supplies no framework timestamps; a new intent's job gets database time in its transaction. */
async function initializeTimestamps(host: Core.Strapi, trx: Knex.Transaction, jobId: number): Promise<void> {
  const { table, columns } = jobDatabaseLayout(host);
  const attributes = host.db.metadata.get(JOB_UID).attributes as Record<string, { columnName?: string } | undefined>;
  for (const field of ["createdAt", "updatedAt"]) {
    const column = attributes[field]?.columnName;
    if (!column) throw new Error("LMS_WRITING_JOB_METADATA_MISSING");
    await trx(table).where(columns.id, jobId).whereNull(column).update({ [column]: jobDatabaseNow(host, trx) });
  }
}

const publicSummary = ({ documentId, status, createdAt, completedAt }: WritingFeedbackJobSummary): WritingFeedbackJobSummary =>
  Object.freeze({ documentId, status, createdAt, completedAt });

/** Readiness fails closed: the registered, eligible writing handler and a valid frozen configuration are all required. */
function readiness(host: Core.Strapi): { config: WritingFeedbackConfig; enqueue: ReturnType<typeof createJobRunner>["enqueue"] } {
  const jobs = productionJobsFor(host);
  const handler = jobs?.registry.resolve(WRITING_FEEDBACK_JOB.application, WRITING_FEEDBACK_JOB.type);
  let eligible = false;
  try { eligible = isApplicationEnabled("lms") && handler?.eligible() === true; } catch { eligible = false; }
  const config = eligible ? readWritingFeedbackConfig(host) : null;
  if (!jobs || !config) return failure(503);
  let runnerConfig: ReturnType<typeof readJobRunnerConfig>;
  try { runnerConfig = readJobRunnerConfig(); } catch { return failure(503); }
  return { config, enqueue: createJobRunner(host, runnerConfig, jobs.registry).enqueue };
}

export async function requestWritingFeedbackIntent(host: Core.Strapi, input: {
  submissionDocumentId: string; actorDocumentId: string; retryOfJobId?: string;
}): Promise<WritingFeedbackRequestResult> {
  const { config, enqueue } = readiness(host);
  try {
    return await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      const snapshot = await lockWritingFeedbackContext(host, trx, { submissionDocumentId: input.submissionDocumentId, actorDocumentId: input.actorDocumentId });
      const submission = snapshot.submission;
      // Owner-first: a Tutor never requests assistance on their own work.
      if ((submission.student as Row | null)?.documentId === input.actorDocumentId) return failure(403);
      // Any part of the release tuple refuses new assistance.
      if (submission.submissionStatus !== "SUBMITTED" || submission.published === true || submission.releasedAt != null
        || submission.publishedBy) return failure(409);
      // Complete prerequisites before any reconciliation or new work; never invent defaults or truncate.
      let prepared: ReturnType<typeof parseFeedbackContext>;
      try { prepared = parseFeedbackContext(snapshot.stored, { configDigest: config.digest, limits: config.limits }); }
      catch (error) { if (error instanceof FeedbackContextError) return failure(503); throw error; }
      // An input the provider could never accept is refused now, not after every automatic retry.
      if (!writingFeedbackFitsCapacity(prepared, config)) return failure(503);
      const inputDigest = writingFeedbackInputDigest(snapshot.stored, config.digest);

      const linked = submission.aiDraftJob as Row | null;
      let current: Awaited<ReturnType<typeof readSummary>> | null = null;
      let currentPayload: WritingFeedbackPayload | null = null;
      if (linked) {
        // Submission before job, as reset and completion lock them.
        const { table, columns } = jobDatabaseLayout(host);
        const lock = trx(table).where(columns.id, linked.id).first(columns.id);
        if (host.db.dialect.client === "postgres") lock.forUpdate();
        if (!await lock) return failure(409);
        current = await readSummary(host, trx, linked.id);
        if (current.application !== "lms") return failure(403);
        try { currentPayload = writingFeedbackPayloadParser.parse(current.payload); } catch { return failure(503); }
      }
      const sameIdentity = () => currentPayload !== null && currentPayload.submissionDocumentId === submission.documentId
        && currentPayload.inputDigest === inputDigest && currentPayload.configDigest === config.digest;
      const reconcile = (): WritingFeedbackRequestResult => {
        if (!current || !sameIdentity()) return failure(409);
        return Object.freeze({ status: 200, data: publicSummary(current) });
      };

      if (input.retryOfJobId === undefined) {
        if (!current) return create();
        if (ACTIVE.has(current.status)) return reconcile();
        return failure(409);
      }
      // A retry is classified only against this submission's own link, never by a global lookup of the supplied id.
      if (current && currentPayload?.retriedFromJobId === input.retryOfJobId) return reconcile();
      if (current && current.documentId === input.retryOfJobId && TERMINAL_RETRYABLE.has(current.status)) return create(input.retryOfJobId);
      return failure(409);

      async function create(retriedFromJobId?: string): Promise<WritingFeedbackRequestResult> {
        const payload: WritingFeedbackPayload = {
          submissionDocumentId: submission.documentId, actorDocumentId: input.actorDocumentId, intent: randomBytes(32).toString("hex"),
          inputDigest, configDigest: config.digest, adaptationVersion: 1, schemaVersion: 1,
          ...(retriedFromJobId ? { retriedFromJobId } : {}),
        };
        const job = await enqueue({ ...WRITING_FEEDBACK_JOB, dedupeKey: writingFeedbackDedupeKey(payload), payload,
          userDocumentId: input.actorDocumentId }, trx);
        await initializeTimestamps(host, trx, job.id);
        await runAdvisoryWrite({ purpose: "request-link", host, trx, jobId: job.id, intent: payload.intent,
          target: { id: submission.id, documentId: submission.documentId, updatedAt: submission.updatedAt } },
        { aiDraftJob: job.id, aiRequestedAt: new Date().toISOString(), aiDraftFeedback: null, aiDraftCorrection: null, aiDraftRubric: null },
        data => host.db.query(SUBMISSION as UID.ContentType).update({ where: { id: submission.id }, data }));
        const created = await readSummary(host, trx, job.id);
        if (created.status !== "pending" || created.completedAt !== null) throw new Error("LMS_WRITING_JOB_SUMMARY_INVALID");
        return Object.freeze({ status: 202, data: publicSummary(created) });
      }
    });
  } catch (error) {
    if (error instanceof WritingCoordinationRefusal && error.reason === "consent-missing") {
      // lms-phase-20-families-consent item 10: the admitted Tutor learns why, which leaks nothing they may not read.
      throw Object.assign(new Error("AI suggestions need the guardian's consent for this learner."), { status: 409, name: "ConflictError", expose: true, details: { code: "AI_CONSENT_REQUIRED" } });
    }
    if (error instanceof WritingCoordinationRefusal) return failure(REFUSAL_STATUS[error.reason]);
    if (error && typeof error === "object" && [403, 409, 503].includes((error as { status?: unknown }).status as number)
      && (error as { expose?: unknown }).expose === true) throw error;
    // Anything else (store, guard, metadata or summary fault) rolled back; log only a fixed code, report only unavailability.
    try { host.log.warn("lms.writing-feedback request failed: LMS_WRITING_FEEDBACK_REQUEST_FAULT"); } catch { /* logging never changes the answer */ }
    return failure(503);
  }
}
