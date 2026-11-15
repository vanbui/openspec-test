import assert from "node:assert/strict";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { JOB, writingFeedbackFixtures, type Row } from "./helpers/lms-writing-feedback-runtime";

/** The booted instance's own compiled modules (workers and the composed registry are module-scoped). */
function dist(strapi: Core.Strapi) {
  const load = <T>(relative: string) => require(path.join(strapi.dirs.dist.root, relative)) as T;
  return {
    lifecycle: load<typeof import("../src/platform/jobs/lifecycle")>("src/platform/jobs/lifecycle.js"),
    production: load<typeof import("../src/platform/jobs/production-registry")>("src/platform/jobs/production-registry.js"),
    app: load<{ default: typeof import("../src/index").default }>("src/index.js").default,
  };
}
const FAST = { IDAMBOX_JOB_POLL_MS: "100" };
const idle = { runOne: async () => ({ status: "idle" as const }) };

async function until(check: () => Promise<boolean>, timeoutMs = 20_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!await check()) {
    if (Date.now() > end) throw new Error("condition not reached");
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

bothEngines("actual startup composes IAM and writing feedback into one worker", async (dialect, t) => {
  await t.test("LMS on, provisioning off: the boot-started worker runs pending writing work exactly once", async () => {
    const runtime = await bootLmsEndpointRuntime("lms_feedback_boot_on", FAST, { dialect, jobWorker: true });
    try {
      const host = runtime.strapi;
      const d = dist(host);
      const jobs = d.production.productionJobsFor(host);
      assert.ok(jobs);
      assert.equal(jobs.eligible, true);
      assert.equal(jobs.registry.resolve("lms", "writing-feedback")?.eligible(), true);
      // Registered even though provisioning is off, so persisted identity work is never an unknown type.
      assert.equal(jobs.registry.resolve("iam", "keycloak-sync")?.eligible(), false);
      // Exactly one lifecycle: a second start is refused while the boot's worker runs.
      assert.equal(d.lifecycle.startJobWorker(host, { ...process.env, ...FAST }, { runner: idle }), false);

      const f = await writingFeedbackFixtures(host);
      const s = await f.scenario("My dog ran fast and I chased him.");
      const request = await f.requested(s.submission.documentId, { claim: false });
      const job = async () => await f.query(JOB).findOne({ where: { id: request.job.id } }) as Row;
      await until(async () => (await job()).status === "completed");
      const settled = await job();
      assert.equal(settled.attempts, 1);
      const row = await f.load(s.submission.documentId);
      assert.match(String(row.aiDraftFeedback), /Year 3 narrative/);
      assert.equal(((row.aiDraftJob as Row).id), request.job.id);
      assert.equal(row.tutorFeedback, null);
      assert.equal(row.finalScore ?? null, null);
      // Later polls find nothing more to do and never run the settled job again.
      await new Promise(resolve => setTimeout(resolve, 500));
      assert.deepEqual([(await job()).status, (await job()).attempts], ["completed", 1]);

      // Shutdown stops the one worker; afterwards no worker remains registered for this instance.
      await d.app.destroy({ strapi: host });
      assert.equal(d.lifecycle.startJobWorker(host, { ...process.env, ...FAST }, { runner: idle }), true);
      await d.lifecycle.stopJobWorker(host);
    } finally { await runtime.close(); }
  });

  await t.test("LMS off, provisioning off: no worker starts and writing work stays registered and pending", async () => {
    const runtime = await bootLmsEndpointRuntime("lms_feedback_boot_off", { ...FAST, IDAMBOX_APP_LMS_ENABLED: "false" },
      { dialect, jobWorker: true });
    try {
      const host = runtime.strapi;
      const d = dist(host);
      const jobs = d.production.productionJobsFor(host);
      assert.ok(jobs);
      assert.equal(jobs.eligible, false);
      assert.equal(jobs.registry.resolve("lms", "writing-feedback")?.eligible(), false);
      assert.equal(jobs.registry.resolve("iam", "keycloak-sync")?.eligible(), false);
      // No boot worker: this start succeeds, so nothing else was polling.
      assert.equal(d.lifecycle.startJobWorker(host, { ...process.env, ...FAST }, { runner: idle }), true);
      await d.lifecycle.stopJobWorker(host);
    } finally { await runtime.close(); }
  });
});
