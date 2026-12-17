import type { AiJobFailureRecord } from "../../src/csrm/ai/ai-jobs";
import { scopedJobDedupeKey } from "../../src/platform/jobs/contracts";

/*
 * Stored AI job rows for a workflow test with no database: what `strapi.db.query` answers for the one collection the
 * job module reads. Starting, retrying and running a job are proven on a real database by ai-jobs.integration.
 */
export type SeededAiJob = {
  jobId: string; key: string; by: string; status: "pending" | "processing" | "completed" | "cancelled" | "dead-letter";
  data: Record<string, unknown>; attempt?: number; queuedAt?: string; resultId?: string; failure?: AiJobFailureRecord;
};

export function aiJobQuery(type: string, jobs: readonly SeededAiJob[]) {
  const rows = jobs.map((job, index) => {
    const now = new Date().toISOString();
    const ended = job.status !== "pending" && job.status !== "processing";
    return {
      id: index + 1, type, status: job.status, attempts: job.status === "pending" ? 0 : 1, completedAt: ended ? now : null, jobId: job.jobId,
      payload: {
        jobId: job.jobId, key: job.key, initiatingAnalystDocumentId: job.by, attempt: job.attempt ?? 1, queuedAt: job.queuedAt ?? now, data: job.data,
        ...(job.resultId ? { resultId: job.resultId } : {}), ...(job.failure ? { failure: job.failure } : {}),
      },
    };
  });
  return {
    findMany: async ({ where }: { where: { type: string; status?: { $in: string[] } } }) =>
      rows.filter((row) => row.type === where.type && (!where.status || where.status.$in.includes(row.status))),
    // A row is found by the digest of its tuple, which names one job.
    findOne: async ({ where }: { where: { scopedDedupeKey: string } }) => rows.find((row) => scoped(type, row.jobId) === where.scopedDedupeKey) ?? null,
  };
}

const scoped = (type: string, jobId: string) => scopedJobDedupeKey("csrm", type, jobId);
