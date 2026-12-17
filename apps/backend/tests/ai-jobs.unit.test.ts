import assert from "node:assert/strict";
import test from "node:test";

import { activeAiJobs, activeOnKey, AiJobFailure, currentOnKey, mayRetryAiJob, newestOnKey, readAiJob, safeAiJobFailure, standingFailures, type AiJobBase, type AiJobStatus } from "../src/csrm/ai/ai-jobs";

/*
 * The rules every CSRM AI job follows, as questions about a set of stored jobs (docs/adr/0014). The stored side, a
 * restart included, is proven on a real database by ai-jobs.integration.
 */

const GENERIC = { code: "AI_PROPOSAL_FAILED", message: "The AI proposal failed safely." };
const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 9, minute)).toISOString();
const job = (jobId: string, key: string, status: AiJobStatus, minute: number): AiJobBase => ({
  jobId, key, status, attempt: 1, initiatingAnalystDocumentId: "bob", queuedAt: at(minute), ...(status === "completed" || status === "failed" ? { completedAt: at(minute + 1) } : {}),
});

test("a failure keeps only a safe code and a one-line message; a too-large context keeps its files' ids", () => {
  assert.deepEqual(safeAiJobFailure(new AiJobFailure("PROVIDER_TIMEOUT", "The provider timed out."), GENERIC), { code: "PROVIDER_TIMEOUT", message: "The provider timed out." });
  assert.deepEqual(safeAiJobFailure(new AiJobFailure("CONTEXT_TOO_LARGE", "The context is too large.", ["file-1", "file-2"]), GENERIC),
    { code: "CONTEXT_TOO_LARGE", message: "The context is too large.", attachmentDocumentIds: ["file-1", "file-2"] });
  assert.deepEqual(safeAiJobFailure(new AiJobFailure("CONTEXT_TOO_LARGE", "The context is too large.", Array.from({ length: 21 }, (_, index) => `file-${index}`)), GENERIC),
    { code: "CONTEXT_TOO_LARGE", message: "The context is too large." }, "MORE_FILES_THAN_A_REQUEST_HOLDS_KEPT");
  for (const error of [new Error("answer secret"), new AiJobFailure("lower_case", "Message."), new AiJobFailure("CODE", " "), new AiJobFailure("CODE", "Two\nlines."), new AiJobFailure("CODE", "<b>markup</b>"), new AiJobFailure("CODE", "x".repeat(256))]) {
    assert.deepEqual(safeAiJobFailure(error, GENERIC), GENERIC, error.message.slice(0, 20));
  }
});

test("a stored row reads as queued, running, completed or failed, with its type's own fields", () => {
  const payload = { jobId: "job-1", key: "request-1", initiatingAnalystDocumentId: "bob", attempt: 2, queuedAt: at(0), startedAt: at(1), completedAt: at(2), resultId: "record-1", failure: GENERIC, data: { requestId: "request-1" } };
  const read = (status: string, attempts = 1, overrides: Record<string, unknown> = {}) => readAiJob<{ requestId: string }>({ id: 1, status, attempts, payload: { ...payload, ...overrides } }, GENERIC);
  assert.equal(read("pending", 0).status, "queued");
  assert.equal(read("processing").status, "running");
  assert.equal(read("processing").completedAt, undefined, "A_RUNNING_JOB_HAS_ENDED");
  assert.deepEqual([read("completed").status, read("completed").resultId, read("completed").failure], ["completed", "record-1", undefined]);
  assert.deepEqual([read("cancelled").status, read("cancelled").resultId, read("cancelled").failure], ["failed", undefined, GENERIC]);
  assert.equal(read("pending", 0).requestId, "request-1");
  assert.equal(read("processing", 1).attempt, 2);
  assert.equal(read("processing", 2).attempt, 3, "THE_RUN_AFTER_A_RESTART_IS_NOT_A_NEW_ATTEMPT");
  const lost = readAiJob({ id: 1, status: "dead-letter", attempts: 2, completedAt: new Date(at(9)), payload: { ...payload, failure: undefined, completedAt: undefined } }, GENERIC);
  assert.deepEqual([lost.status, lost.failure, lost.completedAt], ["failed", GENERIC, at(9)]);
  assert.throws(() => read("pending", 0, { key: " " }), /payload is invalid/);
  assert.throws(() => read("unknown"), /payload is invalid/);
});

test("a key's current job is its active one, else the one started last", () => {
  const jobs = [job("old", "k", "failed", 0), job("new", "k", "completed", 5), job("other", "j", "running", 1)];
  assert.equal(activeOnKey(jobs, "k"), null);
  assert.equal(newestOnKey(jobs, "k")?.jobId, "new");
  assert.equal(currentOnKey(jobs, "k")?.jobId, "new");
  assert.equal(currentOnKey([...jobs, job("active", "k", "queued", 3)], "k")?.jobId, "active", "ACTIVE_JOB_NOT_PREFERRED");
  assert.equal(currentOnKey(jobs, "missing"), null);
});

test("only a failed job whose key is free may be retried", () => {
  const failed = job("failed", "k", "failed", 0);
  assert.equal(mayRetryAiJob([failed], failed), true);
  for (const status of ["queued", "running"] as const) assert.equal(mayRetryAiJob([failed, job("next", "k", status, 1)], failed), false, status);
  assert.equal(mayRetryAiJob([failed, job("next", "j", "running", 1)], failed), true, "ANOTHER_KEY_BLOCKS_A_RETRY");
  for (const status of ["queued", "running", "completed"] as const) assert.equal(mayRetryAiJob([], job("own", "k", status, 0)), false, status);
});

test("a failure stands until a later job on its key replaces it (Phase 16 D-41)", () => {
  const jobs = [job("a-old", "a", "failed", 0), job("a-new", "a", "completed", 1), job("b", "b", "failed", 2), job("c-old", "c", "failed", 3), job("c-new", "c", "failed", 4)];
  assert.deepEqual(standingFailures(jobs).map(({ jobId }) => jobId), ["c-new", "b"]);
  assert.deepEqual(activeAiJobs([job("late", "a", "queued", 9), job("early", "b", "running", 1), job("done", "c", "failed", 0)]).map(({ jobId }) => jobId), ["early", "late"]);
});
