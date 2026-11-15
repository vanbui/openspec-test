import assert from "node:assert/strict";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { assertLmsWireSchema, bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { HOMEWORK, JOB, SUBMISSION, writingFeedbackFixtures, type Row } from "./helpers/lms-writing-feedback-runtime";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";

const SUMMARY = { $ref: "#/components/schemas/LmsRequestWritingFeedbackResponse" };
const LATEST = { $ref: "#/components/schemas/LmsGetLatestWritingFeedbackResponse" };
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
type Summary = { documentId: string; status: string; createdAt: string; completedAt: string | null };

function dist(strapi: Core.Strapi) {
  const load = <T>(relative: string) => require(path.join(strapi.dirs.dist.root, relative)) as T;
  return {
    production: load<typeof import("../src/platform/jobs/production-registry")>("src/platform/jobs/production-registry.js"),
    runner: load<typeof import("../src/platform/jobs/runner")>("src/platform/jobs/runner.js"),
  };
}

bothEngines("the explicit Tutor request enqueues, links and reconciles one intent through the real route", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("lms_feedback_request", {}, { dialect });
  try {
    const host = runtime.strapi;
    const f = await writingFeedbackFixtures(host);
    const d = dist(host);
    const tutorToken = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const studentToken = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const foreignTutor = await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "csrm");
    const post = (row: Row, data: unknown = {}, bearer: string | null = tutorToken, raw?: string) => runtime.request(
      `/api/v1/lms/writing_submissions/${row.documentId}/ai_feedback_jobs`, { method: "POST",
        headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
        body: raw ?? JSON.stringify({ data }) });
    const latest = (row: Row) => runtime.request(`/api/v1/lms/writing_submissions/${row.documentId}/ai_feedback_jobs/latest`,
      { headers: { authorization: `Bearer ${tutorToken}` } });
    const accepted = async (response: Response, status: 200 | 202): Promise<Summary> => {
      assert.equal(response.status, status, await response.clone().text());
      const body = await response.json() as { data: Summary };
      assertLmsWireSchema(SUMMARY, body);
      assert.deepEqual(Object.keys(body.data).sort(), ["completedAt", "createdAt", "documentId", "status"]);
      assert.match(body.data.createdAt, ISO);
      assert.ok(Math.abs(Date.parse(body.data.createdAt) - Date.now()) < 5 * 60_000, "server creation time");
      return body.data;
    };
    const refused = async (response: Response, status: number) => {
      assert.equal(response.status, status, await response.clone().text());
      const text = await response.text();
      for (const secret of ["intent", "generation", "leaseOwner", "payload", "inputDigest", "attempts"]) assert.equal(text.includes(secret), false, secret);
    };
    const jobs = () => f.query(JOB).count({ where: { application: "lms", type: "writing-feedback" } });
    const runner = () => d.runner.createJobRunner(host, { pollMs: 100, leaseMs: 60_000, attemptMs: 30_000, maxAttempts: 10 },
      d.production.productionJobsFor(host)!.registry, { enabled: application => application === "lms" });
    const { table, columns } = jobDatabaseLayout(host);
    const terminal = (id: number, status: "cancelled" | "dead-letter") => host.db.connection(table).where(columns.id, id)
      .update({ [columns.status]: status, [columns.leaseOwner]: null, [columns.leaseExpiresAt]: null,
        [columns.completedAt]: dialect === "postgres" ? new Date() : Date.now() });

    await t.test("readiness comes from the boot's registered eligible writing handler", () => {
      assert.equal(d.production.productionJobsFor(host)?.registry.resolve("lms", "writing-feedback")?.eligible(), true);
    });

    await t.test("202 commits one linked pending intent; a repeat reconciles it with 200 and no new work", async () => {
      const s = await f.scenario("My dog ran fast and I chased him.");
      const before = await jobs();
      const created = await accepted(await post(s.submission), 202);
      assert.deepEqual([created.status, created.completedAt], ["pending", null]);
      assert.equal(await jobs(), before + 1);
      const row = await f.load(s.submission.documentId);
      assert.equal((row.aiDraftJob as Row).documentId, created.documentId);
      assert.ok(row.aiRequestedAt);
      assert.deepEqual([row.aiDraftFeedback, row.aiDraftCorrection, row.aiDraftRubric, row.tutorFeedback], [null, null, null, null]);
      const stored = await f.query(JOB).findOne({ where: { documentId: created.documentId } }) as Row;
      assert.ok(stored.createdAt && stored.updatedAt, "framework timestamps initialized");
      const again = await accepted(await post(s.submission), 200);
      assert.deepEqual(again, created);
      assert.equal(await jobs(), before + 1);
      const status = await latest(s.submission);
      assert.equal(status.status, 200);
      const latestBody = await status.json() as { data: Summary };
      assertLmsWireSchema(LATEST, latestBody);
      assert.deepEqual(latestBody.data, created);
    });

    await t.test("the worker completes the request into private drafts; completed work reconciles and the Student sees none", async () => {
      const s = await f.scenario("My dog ran fast and I chased him.");
      const created = await accepted(await post(s.submission), 202);
      // Earlier cases leave pending work, and the runner claims oldest first: drain until idle.
      const run = runner();
      for (let i = 0; i < 20 && (await run.runOne()).status !== "idle"; i++);
      assert.equal((await f.query(JOB).findOne({ where: { documentId: created.documentId } }) as Row).status, "completed");
      const row = await f.load(s.submission.documentId);
      assert.match(String(row.aiDraftFeedback), /Year 3 narrative/);
      assert.equal(row.tutorFeedback, null);
      const done = await accepted(await post(s.submission), 200);
      assert.equal(done.documentId, created.documentId);
      assert.equal(done.status, "completed");
      assert.match(String(done.completedAt), ISO);
      const latestBody = await (await latest(s.submission)).json() as { data: Summary };
      assertLmsWireSchema(LATEST, latestBody);
      assert.deepEqual(latestBody.data, done);
      const own = await runtime.request(`/api/v1/lms/writing_submissions/${s.submission.documentId}`,
        { headers: { authorization: `Bearer ${studentToken}` } });
      assert.equal(own.status, 200, await own.clone().text());
      const text = await own.text();
      assert.equal(/aiDraft|Year 3 narrative|tutorFeedback/.test(text), false, "no draft before release");
    });

    await t.test("terminal work needs an explicit retry of its own job; a replayed retry reconciles its successor", async () => {
      const s = await f.scenario();
      const first = await accepted(await post(s.submission), 202);
      const firstRow = await f.query(JOB).findOne({ where: { documentId: first.documentId } }) as Row;
      await terminal(firstRow.id, "dead-letter");
      const before = await jobs();
      await refused(await post(s.submission), 409);
      await refused(await post(s.submission, { retryOfJobId: "a".repeat(24) }), 409);
      assert.equal(await jobs(), before);
      const successor = await accepted(await post(s.submission, { retryOfJobId: first.documentId }), 202);
      assert.notEqual(successor.documentId, first.documentId);
      assert.equal(await jobs(), before + 1);
      const stored = await f.query(JOB).findOne({ where: { documentId: successor.documentId } }) as Row;
      const payload = typeof stored.payload === "string" ? JSON.parse(stored.payload) : stored.payload as Record<string, unknown>;
      assert.equal(payload.retriedFromJobId, first.documentId);
      assert.deepEqual(await accepted(await post(s.submission, { retryOfJobId: first.documentId }), 200), successor);
      // Even after the successor becomes terminal, its own discriminator reconciles and creates nothing.
      await terminal(stored.id, "cancelled");
      const replay = await accepted(await post(s.submission, { retryOfJobId: first.documentId }), 200);
      assert.deepEqual([replay.documentId, replay.status], [successor.documentId, "cancelled"]);
      assert.match(String(replay.completedAt), ISO);
      assert.equal(await jobs(), before + 1);
      // Retrying the successor needs its own id.
      await accepted(await post(s.submission, { retryOfJobId: successor.documentId }), 202);
      assert.equal(await jobs(), before + 2);
    });

    await t.test("changed input refuses reconciliation with 409 and never refreshes the existing job", async () => {
      const s = await f.scenario();
      const created = await accepted(await post(s.submission), 202);
      await f.docs(HOMEWORK).update({ documentId: s.homework.documentId, data: { promptText: "A different task." } });
      const before = await jobs();
      await refused(await post(s.submission), 409);
      assert.equal(await jobs(), before);
      assert.equal(((await f.load(s.submission.documentId)).aiDraftJob as Row).documentId, created.documentId);
    });

    await t.test("concurrent empty requests serialize to exactly one intent", async () => {
      const s = await f.scenario();
      const before = await jobs();
      const responses = await Promise.all([post(s.submission), post(s.submission), post(s.submission)]);
      const statuses = responses.map(response => response.status).sort();
      assert.deepEqual(statuses, [200, 200, 202]);
      const bodies = await Promise.all(responses.map(response => response.json() as Promise<{ data: Summary }>));
      assert.equal(new Set(bodies.map(body => body.data.documentId)).size, 1);
      assert.equal(await jobs(), before + 1);
    });

    await t.test("a failure after enqueue, before or after the link, rolls back to zero orphan state", async () => {
      const authority = require(path.join(host.dirs.dist.root, "src/lms/writing/feedback-authority.js")) as typeof import("../src/lms/writing/feedback-authority");
      const original = authority.runAdvisoryWrite;
      for (const after of [false, true]) {
        const s = await f.scenario();
        const before = await jobs();
        const mock = t.mock.method(authority, "runAdvisoryWrite", async (...args: Parameters<typeof original>) => {
          if (after) await original(...args);
          throw new Error("injected link failure");
        });
        try { await refused(await post(s.submission), 503); } finally { mock.mock.restore(); }
        assert.equal(await jobs(), before, `no orphan job (${after ? "after" : "before"} link)`);
        const row = await f.load(s.submission.documentId);
        assert.deepEqual([row.aiDraftJob, row.aiRequestedAt], [null, null]);
        // The same submission still accepts a clean request afterwards.
        await accepted(await post(s.submission), 202);
      }
    });

    await t.test("owner-first: a Tutor's own submission in a tutored class is refused for request, marking, publish and reset", async () => {
      const s = await f.scenario();
      // A Tutor whose own essay sits in a class they now tutor (moved from students to tutors).
      const own = await f.docs(SUBMISSION).create({ data: { student: f.tutor.documentId, writingHomework: s.homework.documentId, submissionText: "My own essay.",
        published: false, submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
      const before = await jobs();
      await refused(await post(own), 403);
      const current = await f.load(own.documentId);
      const revision = new Date(String(current.updatedAt)).toISOString();
      for (const [action, method, data] of [["marking", "PUT", { expectedUpdatedAt: revision, tutorFeedback: "Self", tutorCorrection: "", tutorRubric: [] }],
        ["publish", "POST", { expectedUpdatedAt: revision }], ["reset", "POST", { expectedUpdatedAt: revision }]] as const) {
        const response = await runtime.request(`/api/v1/lms/writing_submissions/${own.documentId}/${action}`, { method,
          headers: { "content-type": "application/json", authorization: `Bearer ${tutorToken}` }, body: JSON.stringify({ data }) });
        assert.equal(response.status, 403, `${action}: ${await response.clone().text()}`);
      }
      assert.equal(await jobs(), before);
      const after = await f.load(own.documentId);
      assert.deepEqual([after.tutorFeedback, after.markedAt, after.published, after.aiDraftJob], [null, null, false, null]);
      assert.equal(String(after.updatedAt), String(current.updatedAt));
    });

    await t.test("every denial and malformed request has zero job, link or draft effects", async () => {
      const s = await f.scenario();
      const before = await jobs();
      for (const [bearer, status] of [[null, 401], ["invalid", 403], [wrongApp, 403], [studentToken, 403], [foreignTutor, 403]] as const) {
        await refused(await post(s.submission, {}, bearer), status);
      }
      for (const raw of [JSON.stringify({ data: { retryOfJobId: "short" } }), JSON.stringify({ data: { retryOfJobId: "a".repeat(24), force: true } }),
        JSON.stringify({ data: { retryOfJobId: 1 } }), JSON.stringify({ data: {}, extra: 1 }), JSON.stringify({})]) {
        await refused(await post(s.submission, undefined, tutorToken, raw), 400);
      }
      assert.equal(await jobs(), before);
      const row = await f.load(s.submission.documentId);
      assert.deepEqual([row.aiDraftJob, row.aiRequestedAt], [null, null]);
    });
  } finally { await runtime.close(); }
});

bothEngines("an unusable writing configuration keeps the request unavailable without any job", async (dialect) => {
  const runtime = await bootLmsEndpointRuntime("lms_feedback_request_off", { LMS_AI_WRITING_PROVIDER: "not-a-provider" }, { dialect });
  try {
    const f = await writingFeedbackFixtures(runtime.strapi);
    const s = await f.scenario();
    const token = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const response = await runtime.request(`/api/v1/lms/writing_submissions/${s.submission.documentId}/ai_feedback_jobs`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ data: {} }) });
    assert.equal(response.status, 503, await response.clone().text());
    assert.equal(await f.query(JOB).count({ where: { application: "lms", type: "writing-feedback" } }), 0);
    assert.equal((await f.load(s.submission.documentId)).aiDraftJob, null);
  } finally { await runtime.close(); }
});
