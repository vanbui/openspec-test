import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

import { activeOnKey, AiJobError, AiJobFailure, CSRM_AI_JOB_LANE, defineAiJobs, type AiJob } from "../src/csrm/ai/ai-jobs";
import { readJobRunnerConfig } from "../src/platform/jobs/config";
import { JOB_UID } from "../src/platform/jobs/contracts";
import { assertJobDatabaseInvariants, jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { startJobLane, startJobWorker, stopJobWorker } from "../src/platform/jobs/lifecycle";
import { createJobRegistry, defineJobHandler } from "../src/platform/jobs/registry";
import { createJobRunner } from "../src/platform/jobs/runner";
import { createJobStore } from "../src/platform/jobs/store";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime } from "./helpers/platform-job-runtime";

/*
 * CSRM's AI jobs on stored rows (docs/adr/0014): a job cut off by a restart runs once more, one that fails on its own
 * waits for an analyst, a start that rolls back leaves no job, and the jobs neither hold up nor wait for other work.
 */

type Data = { subject: string };
const GENERIC = { code: "TEST_FAILED", message: "The test job failed safely." };

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`CSRM AI jobs on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured" : false, timeout: 600_000,
  }, async (suite) => {
    const runtime = await bootPlatformJobRuntime(dialect);
    const host = runtime.strapi as unknown as Core.Strapi;
    const csrmEnabled = process.env.IDAMBOX_APP_CSRM_ENABLED;
    process.env.IDAMBOX_APP_CSRM_ENABLED = "true";
    const layout = jobDatabaseLayout(host);
    const c = layout.columns;
    const rows = () => host.db.getConnection(layout.table);
    let execute: (job: AiJob<Data>) => Promise<{ runId?: string; resultId?: string }> = async () => ({ resultId: "made" });
    const executed: Array<{ attempt: number; by: string }> = [];
    const kind = defineAiJobs<Data>({
      type: "csrm-test-job", genericFailure: GENERIC,
      execute: async (_strapi, job, report) => {
        executed.push({ attempt: job.attempt, by: job.initiatingAnalystDocumentId });
        await report.recordRun(`run-${job.attempt}`);
        return execute(job);
      },
      savedResult: ({ questionnaireId }) => questionnaireId ? { resultId: questionnaireId } : { resultId: "saved-by-the-cut-off-attempt" },
    });
    const jobs = kind.on(host);
    const shared: string[] = [];
    const registry = createJobRegistry([kind.handler(host), defineJobHandler({
      application: "csrm", type: "shared-fixture", payloadVersion: 1, schema: { parse: (value: unknown) => value }, attemptMs: 1_000, eligible: () => true,
      handle: async () => { shared.push("ran"); },
    })]);
    const runner = createJobRunner(host, readJobRunnerConfig({}), registry, { lane: CSRM_AI_JOB_LANE });
    const start = async (subject: string, by = "bob") => host.db.transaction(async () => {
      const known = await jobs.current();
      return activeOnKey(known, subject) ?? jobs.enqueue({ key: subject, initiatingAnalystDocumentId: by, data: { subject } }, known);
    });
    /** Ends the lease of the job in hand, as time does after the process that held it is gone. */
    const endLease = () => rows().where(c.status, "processing").update({ [c.leaseExpiresAt]: dialect === "sqlite" ? 1 : new Date(1) });
    const clear = async () => {
      await stopJobWorker(host);
      await rows().delete();
      executed.length = 0; shared.length = 0; execute = async () => ({ resultId: "made" });
    };
    /** A claimed attempt that never ends: its process stops and leaves it. */
    const cutOff = async () => {
      const stopping = new AbortController();
      const reached = new Promise<void>((resolve) => { execute = () => { resolve(); return new Promise(() => undefined); }; });
      const attempt = runner.runOne(stopping.signal);
      await reached;
      stopping.abort();
      assert.deepEqual(await attempt, { status: "lost-authority" });
      await endLease();
    };
    try {
      await suite.test("a start is one job per key, runs, and keeps its result for an hour", async () => {
        const first = await start("a");
        assert.deepEqual([first.status, first.attempt, first.subject], ["queued", 1, "a"]);
        assert.equal((await start("a", "sam")).jobId, first.jobId, "A_SECOND_START_MADE_A_SECOND_JOB");
        assert.notEqual((await start("b")).jobId, first.jobId);
        await runner.runOne();
        const done = await jobs.get(first.jobId);
        assert.deepEqual([done?.status, done?.resultId, done?.runId, typeof done?.startedAt, typeof done?.completedAt], ["completed", "made", "run-1", "string", "string"]);
        assert.notEqual((await start("a")).jobId, first.jobId, "A_FINISHED_JOB_BLOCKS_A_START");
        await rows().where(c.status, "completed").update({ [c.payload]: JSON.stringify({ ...(await stored(first.jobId)), completedAt: new Date(Date.now() - 3_600_001).toISOString() }) });
        assert.equal(await jobs.get(first.jobId), null, "A_JOB_READ_PAST_ITS_HOUR");
        assert.equal((await jobs.current()).some(({ jobId }) => jobId === first.jobId), false);
        await assertJobDatabaseInvariants(host); await clear();
      });

      // A workflow first locks the record the job works on, which orders two starts on PostgreSQL. A transaction lock
      // stands in for that row lock here; SQLite already runs one writing transaction at a time.
      await suite.test("two starts at once share one job", async () => {
        const locked = (subject: string, by: string) => host.db.transaction(async ({ trx }) => {
          if (dialect === "postgres") await (trx as unknown as Knex.Transaction).raw("select pg_advisory_xact_lock(4204)");
          const known = await jobs.current();
          return activeOnKey(known, subject) ?? jobs.enqueue({ key: subject, initiatingAnalystDocumentId: by, data: { subject } }, known);
        });
        const both = await Promise.all([locked("a", "bob"), locked("a", "sam")]);
        assert.equal(both[0].jobId, both[1].jobId);
        await clear();
      });

      await suite.test("a start whose transaction fails leaves no job", async () => {
        await assert.rejects(host.db.transaction(async () => {
          await jobs.enqueue({ key: "a", initiatingAnalystDocumentId: "bob", data: { subject: "a" } }, []);
          throw new Error("the commit failed");
        }));
        assert.deepEqual(await jobs.current(), []);
        assert.deepEqual(await runner.runOne(), { status: "idle" });
      });

      await suite.test("a job that fails on its own waits for an analyst, whose retry is a new attempt of theirs", async () => {
        execute = async () => { throw new AiJobFailure("PROVIDER_TIMEOUT", "The provider timed out."); };
        const { jobId } = await start("a");
        await runner.runOne();
        const failed = await jobs.get(jobId);
        assert.deepEqual([failed?.status, failed?.failure, failed?.runId], ["failed", { code: "PROVIDER_TIMEOUT", message: "The provider timed out." }, "run-1"]);
        assert.equal((await rows().select(c.lastErrorCode).first())[c.lastErrorCode], "PROVIDER_TIMEOUT");
        assert.deepEqual(await runner.runOne(), { status: "idle" }, "A_FAILED_JOB_RAN_AGAIN_BY_ITSELF");
        // A retry whose transaction fails leaves the failure as it was.
        await assert.rejects(host.db.transaction(async () => { await jobs.retry(failed!, "sam", await jobs.current()); throw new Error("the commit failed"); }));
        assert.deepEqual(await jobs.get(jobId), failed);
        execute = async () => ({ resultId: "made" });
        const retried = await jobs.retry(failed!, "sam", await jobs.current());
        assert.deepEqual([retried.status, retried.attempt, retried.failure, retried.runId, retried.subject], ["queued", 2, undefined, undefined, "a"]);
        await assert.rejects(jobs.retry(failed!, "sam", [failed!]), (error: unknown) => error instanceof AiJobError && error.status === 409, "A_STALE_RETRY_WAS_TAKEN");
        await runner.runOne();
        assert.deepEqual(executed, [{ attempt: 1, by: "bob" }, { attempt: 2, by: "sam" }]);
        assert.equal((await jobs.get(jobId))?.status, "completed");
        await clear();
      });

      await suite.test("an unexpected error keeps no detail", async () => {
        execute = async () => { throw new Error("private answer text"); };
        const { jobId } = await start("a");
        await runner.runOne();
        assert.deepEqual((await jobs.get(jobId))?.failure, GENERIC);
        assert.equal(JSON.stringify(await rows().select("*")).includes("private answer text"), false);
        await clear();
      });

      await suite.test("a job cut off by a restart runs once more, as a new attempt, and then fails", async () => {
        const { jobId } = await start("a");
        await cutOff();
        assert.equal((await jobs.get(jobId))?.status, "running");
        execute = async () => ({ resultId: "made" });
        await runner.runOne();
        const done = await jobs.get(jobId);
        assert.deepEqual([done?.status, done?.attempt, done?.runId], ["completed", 2, "run-2"]);
        await clear();

        const twice = await start("a");
        await cutOff(); await cutOff();
        assert.deepEqual(await runner.runOne(), { status: "exhausted" });
        const lost = await jobs.get(twice.jobId);
        assert.deepEqual([lost?.status, lost?.attempt, lost?.failure], ["failed", 2, GENERIC]);
        assert.equal(executed.length, 2, "A_JOB_CUT_OFF_TWICE_RAN_A_THIRD_TIME");
        assert.equal((await jobs.retry(lost!, "sam", await jobs.current())).attempt, 3);
        await clear();
      });

      await suite.test("a cut-off attempt that had saved its result ends the job without asking the AI again", async () => {
        const { jobId } = await start("a");
        await cutOff();
        const run = await host.documents("api::csrm-ai-run.csrm-ai-run").create({ data: {
          operation: "assessment-draft", status: "completed", startedAt: new Date().toISOString(), completedAt: new Date().toISOString(), providerName: "test", providerVersion: "1", jobId, attempt: 1,
        } as never });
        await runner.runOne();
        assert.equal((await jobs.get(jobId))?.resultId, "saved-by-the-cut-off-attempt");
        assert.equal(executed.length, 1, "THE_AI_WAS_ASKED_AGAIN");
        await host.documents("api::csrm-ai-run.csrm-ai-run").delete({ documentId: run.documentId });
        await clear();
      });

      await suite.test("an attempt longer than its lease keeps its job", async () => {
        const previous = { lease: process.env.IDAMBOX_JOB_LEASE_MS, attempt: process.env.IDAMBOX_JOB_ATTEMPT_MS };
        Object.assign(process.env, { IDAMBOX_JOB_LEASE_MS: "1200", IDAMBOX_JOB_ATTEMPT_MS: "100" });
        try {
          const short = createJobRunner(host, readJobRunnerConfig(), registry, { lane: CSRM_AI_JOB_LANE });
          execute = async () => { await delay(2_000); return { resultId: "made" }; };
          const { jobId } = await start("a");
          const attempt = short.runOne();
          await delay(1_600);
          assert.deepEqual(await short.runOne(), { status: "idle" }, "A_RUNNING_JOB_WAS_CLAIMED_TWICE");
          await attempt;
          assert.equal((await jobs.get(jobId))?.status, "completed");
        } finally {
          for (const [name, value] of [["IDAMBOX_JOB_LEASE_MS", previous.lease], ["IDAMBOX_JOB_ATTEMPT_MS", previous.attempt]] as const) {
            if (value === undefined) delete process.env[name]; else process.env[name] = value;
          }
        }
        await clear();
      });

      await suite.test("the lane starts committed work at once and never holds up the shared worker", async () => {
        const slow = { IDAMBOX_JOB_POLL_MS: "60000" };
        const release: Array<() => void> = [];
        execute = () => new Promise((resolve) => { release.push(() => resolve({ resultId: "made" })); });
        assert.equal(startJobLane(host, CSRM_AI_JOB_LANE, 2, slow, { registry }), true);
        assert.equal(startJobLane(host, CSRM_AI_JOB_LANE, 2, slow, { registry }), false);
        const [first, second, third] = [await start("a"), await start("b"), await start("c")];
        jobs.wake();
        for (let tries = 0; release.length < 2 && tries < 100; tries++) await delay(20);
        assert.equal(release.length, 2, "THE_LANE_DID_NOT_RUN_TWO_JOBS_AT_ONCE");
        await createJobStore(host).enqueue({ application: "csrm", type: "shared-fixture", dedupeKey: "s", payload: {}, payloadVersion: 1 });
        assert.equal(startJobWorker(host, { IDAMBOX_JOB_POLL_MS: "100" }, { registry }), true);
        for (let tries = 0; shared.length < 1 && tries < 100; tries++) await delay(20);
        assert.deepEqual(shared, ["ran"], "A_LONG_AI_JOB_HELD_UP_OTHER_WORK");
        release[0](); release[1]();
        for (let tries = 0; release.length < 3 && tries < 100; tries++) await delay(20);
        assert.equal(release.length, 3, "THE_LANE_WAITED_FOR_A_POLL_WITH_WORK_QUEUED");
        release[2]();
        for (const { jobId } of [first, second, third]) assert.equal((await jobs.settled(jobId))?.status, "completed");
        await clear();
      });
    } finally {
      await stopJobWorker(host);
      if (csrmEnabled === undefined) delete process.env.IDAMBOX_APP_CSRM_ENABLED; else process.env.IDAMBOX_APP_CSRM_ENABLED = csrmEnabled;
      await runtime.close();
    }

    async function stored(jobId: string): Promise<Record<string, unknown>> {
      const row = await host.db.query(JOB_UID).findOne({ where: { dedupeKey: jobId } });
      return (row as { payload: Record<string, unknown> }).payload;
    }
  });
}
