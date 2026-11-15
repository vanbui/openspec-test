import assert from "node:assert/strict";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { JOB, writingFeedbackFixtures, type Row } from "./helpers/lms-writing-feedback-runtime";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";

/** The booted instance's own compiled handler and runner (the capability lives in its module context). */
function dist(strapi: Core.Strapi) {
  const load = <T>(relative: string) => require(path.join(strapi.dirs.dist.root, relative)) as T;
  return {
    handler: load<typeof import("../src/lms/writing/feedback-handler")>("src/lms/writing/feedback-handler.js"),
    runner: load<typeof import("../src/platform/jobs/runner")>("src/platform/jobs/runner.js"),
    registry: load<typeof import("../src/platform/jobs/registry")>("src/platform/jobs/registry.js"),
  };
}
const ENABLED = { IDAMBOX_APP_LMS_ENABLED: "true" };
const RUNNER = { pollMs: 100, leaseMs: 60_000, attemptMs: 30_000, maxAttempts: 2 };

bothEngines("the writing feedback handler runs one deterministic attempt through the platform runner", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("lms_feedback_handler", {}, { dialect });
  try {
    const host = runtime.strapi;
    const f = await writingFeedbackFixtures(host);
    const d = dist(host);
    const runnerFor = (dependencies: Record<string, unknown> = {}, environment: Record<string, string> = ENABLED) => d.runner.createJobRunner(host, RUNNER,
      d.registry.createJobRegistry([d.handler.createWritingFeedbackHandler(host, environment, { config: f.config, ...dependencies })]),
      { enabled: application => application === "lms" });
    const job = async (id: number) => await f.query(JOB).findOne({ where: { id } }) as Row;
    const { table, columns } = jobDatabaseLayout(host);
    const due = (id: number) => host.db.connection(table).where(columns.id, id).update({ [columns.nextAttemptAt]: dialect === "postgres" ? new Date(Date.now() - 60_000) : Date.now() - 60_000 });

    await t.test("dispatch generates deterministically and settles drafts and job together; a duplicate run finds nothing", async () => {
      const s = await f.scenario("My dog ran fast and I chased him.");
      const request = await f.requested(s.submission.documentId, { claim: false });
      const runner = runnerFor();
      // The handler already settled atomically, so the runner's own completion is a harmless lost authority.
      assert.deepEqual(await runner.runOne(), { status: "lost-authority" });
      const row = await f.load(s.submission.documentId);
      assert.match(String(row.aiDraftFeedback), /Year 3 narrative/);
      assert.equal(row.aiDraftCorrection, "My dog ran fast and I chased him.");
      // The deterministic provider scores criteria in the context's canonical order (by document ID, not fixture order).
      const canonical = s.criteria.map(c => String(c.documentId)).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
      assert.deepEqual(JSON.parse(String(row.aiDraftRubric)), canonical.map(criterionId => ({ criterionId, points: 0 })));
      assert.equal(row.tutorFeedback, null);
      assert.equal((await job(request.job.id)).status, "completed");
      assert.deepEqual(await runner.runOne(), { status: "idle" });
    });

    await t.test("a superseded intent is discarded and cancelled; the newest completes", async () => {
      const s = await f.scenario();
      const first = await f.requested(s.submission.documentId, { claim: false });
      const second = await f.requested(s.submission.documentId, { claim: false });
      const runner = runnerFor();
      await runner.runOne();
      assert.equal((await job(first.job.id)).status, "cancelled");
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
      await runner.runOne();
      assert.equal((await job(second.job.id)).status, "completed");
      assert.equal(((await f.load(s.submission.documentId)).aiDraftJob as Row).id, second.job.id);
    });

    await t.test("a transport failure leaves no draft, retries with backoff, then dead-letters at the attempt limit", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId, { claim: false });
      // The fixture enqueues through the store (default limit); this job's limit is the runner's.
      await host.db.connection(table).where(columns.id, request.job.id).update({ [columns.maxAttempts]: RUNNER.maxAttempts });
      const runner = runnerFor({ transport: async () => { throw new Error("upstream failure with private text"); } });
      assert.deepEqual(await runner.runOne(), { status: "pending" });
      let row = await job(request.job.id);
      assert.equal(row.status, "pending");
      assert.equal(row.attempts, 1);
      assert.equal(row.lastErrorCode, "JOB_HANDLER_FAILED");
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
      await due(request.job.id);
      assert.deepEqual(await runner.runOne(), { status: "dead-letter" });
      row = await job(request.job.id);
      assert.equal(row.status, "dead-letter");
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
    });

    await t.test("an ineligible handler returns the claim without charging an attempt", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId, { claim: false });
      const runner = runnerFor({}, { IDAMBOX_APP_LMS_ENABLED: "false" });
      await runner.runOne();
      const row = await job(request.job.id);
      assert.equal(row.status, "pending");
      assert.equal(row.attempts, 0);
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
      // Leave the queue clean for later scenarios.
      await due(request.job.id);
      await runnerFor().runOne();
      assert.equal((await job(request.job.id)).status, "completed");
    });

    await t.test("an attempt cancelled by shutdown keeps its lease recoverable and writes nothing", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId, { claim: false });
      const controller = new AbortController();
      const runner = runnerFor({ transport: async (call: { signal: AbortSignal }) => {
        controller.abort();
        return await new Promise((_resolve, reject) => call.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true }));
      } });
      assert.deepEqual(await runner.runOne(controller.signal), { status: "lost-authority" });
      const row = await job(request.job.id);
      assert.equal(row.status, "processing", "the recoverable lease is retained for reclaim");
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
      await host.db.connection(table).where(columns.id, request.job.id).update({ [columns.leaseExpiresAt]: dialect === "postgres" ? new Date(Date.now() - 60_000) : Date.now() - 60_000 });
      await runnerFor().runOne();
      assert.equal((await job(request.job.id)).status, "completed");
    });
  } finally {
    await runtime.close();
  }
});
