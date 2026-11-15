import assert from "node:assert/strict";
import type { Knex } from "knex";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { SUBMISSION, writingConfig, writingFeedbackFixtures, type Row } from "./helpers/lms-writing-feedback-runtime";
import { createJobTransitions } from "../src/platform/jobs/transitions";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";

const REVIEWED = ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt", "published", "releasedAt", "submissionText", "submissionStatus"];
const refusedWrite = async (promise: Promise<unknown>) => assert.rejects(promise, (error: unknown) => /LMS_ADVISORY_WRITE_FORBIDDEN|LMS_ADVISORY/.test(String((error as Error).message)) || (error as { details?: { code?: string } }).details?.code === "LMS_ADVISORY_WRITE_FORBIDDEN");

bothEngines("writing feedback completion is atomic, fenced and the only advisory writer", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("lms_feedback_done", {}, { dialect });
  try {
    const host = runtime.strapi;
    const f = await writingFeedbackFixtures(host);
    const { runAdvisoryWrite } = f;

    await t.test("a valid completion stores all three drafts and settles the job together, touching nothing else", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const before = await f.load(s.submission.documentId);
      assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "completed" });
      const after = await f.load(s.submission.documentId);
      assert.equal(after.aiDraftFeedback, "A clear opening with a real problem.");
      assert.equal(after.aiDraftCorrection, s.submission.submissionText);
      assert.deepEqual(JSON.parse(String(after.aiDraftRubric)), [{ criterionId: s.criteria[0]!.documentId, points: 2 }, { criterionId: s.criteria[1]!.documentId, points: 0 }]);
      for (const field of REVIEWED) assert.deepEqual(after[field], before[field], field);
      assert.equal((after.aiDraftJob as Row).id, request.job.id);
      assert.equal(String(after.aiRequestedAt), String(before.aiRequestedAt));
      assert.ok(Date.parse(String(after.updatedAt)) > Date.parse(String(before.updatedAt)), "monotonic revision");
      assert.equal(await f.jobStatus(request.job.id), "completed");
      // The runner's later redundant settlement reports lost authority without any new mutation.
      assert.deepEqual(await createJobTransitions(host).complete(request.authority), { status: "lost-authority" });
    });

    await t.test("an invalid or partial bundle changes nothing", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      for (const value of [{ ...f.bundle(s), rubric: { rubric: [{ criterionId: s.criteria[0]!.documentId, points: 1 }, { criterionId: s.criteria[1]!.documentId, points: 0 }] } },
        { feedback: f.bundle(s).feedback, correction: f.bundle(s).correction }, { ...f.bundle(s), finalScore: 9 }, { ...f.bundle(s), feedback: { feedback: "  " } }]) {
        assert.deepEqual(await f.complete(request, value), { status: "refused", reason: "output-invalid" });
      }
      const after = await f.load(s.submission.documentId);
      assert.equal(after.aiDraftFeedback, null);
      assert.equal(await f.jobStatus(request.job.id), "processing");
    });

    await t.test("lost settlement after the advisory update rolls every draft back", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      // A clock far in the future makes the settlement fence see an expired lease after the advisory write.
      const late = (trx: Knex.Transaction) => dialect === "postgres" ? trx.raw("timestamp '2999-01-01 00:00:00'") : trx.raw("?", [Date.parse("2999-01-01T00:00:00Z")]);
      assert.deepEqual(await f.complete(request, f.bundle(s), { transitions: { now: late } }), { status: "refused", reason: "lost-authority" });
      const after = await f.load(s.submission.documentId);
      for (const field of ["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric"]) assert.equal(after[field], null, field);
      assert.equal(await f.jobStatus(request.job.id), "processing");
    });

    await t.test("cancellation, an expired lease, another lease owner or a changed configuration refuse with no write", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const aborted = new AbortController(); aborted.abort();
      assert.deepEqual(await f.complete(request, f.bundle(s), { signal: aborted.signal }), { status: "refused", reason: "cancelled" });
      assert.deepEqual(await f.complete(request, f.bundle(s), { deadline: Date.now() - 1 }), { status: "refused", reason: "cancelled" });
      assert.deepEqual(await f.complete({ ...request, authority: { ...request.authority, leaseOwner: "00000000-0000-4000-8000-000000000000" } }, f.bundle(s)),
        { status: "refused", reason: "lost-authority" });
      assert.deepEqual(await f.complete({ ...request, authority: { ...request.authority, generation: request.authority.generation + 1 } }, f.bundle(s)),
        { status: "refused", reason: "lost-authority" });
      assert.deepEqual(await f.complete(request, f.bundle(s), { config: writingConfig({ maxFeedbackChars: "500" }) }), { status: "refused", reason: "config-changed" });
      // A forged payload (other intent) does not match the stored job.
      assert.deepEqual(await f.complete({ ...request, payload: { ...request.payload, intent: "f".repeat(64) } }, f.bundle(s)), { status: "refused", reason: "lost-authority" });
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
      assert.equal(await f.jobStatus(request.job.id), "processing");
    });

    await t.test("ordinary Document Service and database writes cannot set, change or link advisory fields", async () => {
      const s = await f.scenario();
      const id = s.submission.documentId;
      const row = await f.load(id);
      await refusedWrite(f.docs(SUBMISSION).update({ documentId: id, data: { aiDraftFeedback: "Forged" } }));
      await refusedWrite(f.query(SUBMISSION).update({ where: { id: row.id }, data: { aiDraftRubric: "[]" } }));
      await refusedWrite(f.query(SUBMISSION).updateMany({ where: { id: row.id }, data: { aiDraftCorrection: "Forged" } }));
      await refusedWrite(f.docs(SUBMISSION).create({ data: { student: f.student.documentId, writingHomework: s.homework.documentId, submissionText: "x",
        submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString(), aiDraftFeedback: "Forged" } }));
      const job = await f.store.enqueue({ application: "lms", type: "writing-feedback-forged", dedupeKey: id, payload: {}, payloadVersion: 1 }) as unknown as Row;
      await refusedWrite(f.query(SUBMISSION).update({ where: { id: row.id }, data: { aiDraftJob: job.id } }));
      await refusedWrite(host.db.entityManager.attachRelations(SUBMISSION, row.id, { aiDraftJob: job.id }) as Promise<unknown>);
      await refusedWrite(host.db.entityManager.updateRelations(SUBMISSION, row.id, { aiDraftJob: job.id }) as Promise<unknown>);
      // Settle the forged job so later scenarios claim only their own work.
      const layout = jobDatabaseLayout(host);
      await host.db.connection(layout.table).where(layout.columns.id, job.id).update({ [layout.columns.status]: "cancelled", [layout.columns.completedAt]: new Date() });
      // Restating the current (empty) values and ordinary edits stay allowed.
      await f.docs(SUBMISSION).update({ documentId: id, data: { aiDraftFeedback: null, submissionText: "Edited before review." } });
      const after = await f.load(id);
      assert.equal(after.aiDraftFeedback, null);
      assert.equal(after.aiDraftJob, null);
    });

    await t.test("the capability is single-use, exact and transaction-bound", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const row = await f.load(s.submission.documentId);
      const target = { id: row.id, documentId: row.documentId, updatedAt: row.updatedAt };
      const fields = { aiDraftFeedback: "x", aiDraftCorrection: "y", aiDraftRubric: "[]" };
      const binding = (trx: Knex.Transaction) => ({ purpose: "advisory-complete" as const, host, trx, target, jobId: request.job.id, intent: request.payload.intent });
      // Outside a transaction, with reviewed or extra fields, or nested: refused before any write.
      await assert.rejects(runAdvisoryWrite(binding(undefined as never), fields, async () => undefined), /TRANSACTION_REQUIRED/);
      for (const bad of [{ ...fields, tutorFeedback: "x" }, { ...fields, aiDraftJob: request.job.id }, { aiDraftFeedback: "x" }, { ...fields, aiDraftCorrection: " " }]) {
        await assert.rejects(host.db.transaction(({ trx }: { trx: Knex.Transaction }) => runAdvisoryWrite(binding(trx), bad, async () => undefined)), /CAPABILITY_INVALID/);
      }
      // A changed data object or a second update is not authorized.
      await assert.rejects(host.db.transaction(({ trx }: { trx: Knex.Transaction }) => runAdvisoryWrite(binding(trx), fields,
        data => f.query(SUBMISSION).update({ where: { id: row.id }, data: { ...data } }))));
      await assert.rejects(host.db.transaction(({ trx }: { trx: Knex.Transaction }) => runAdvisoryWrite(binding(trx), fields, async data => {
        await f.query(SUBMISSION).update({ where: { id: row.id }, data });
        await f.query(SUBMISSION).update({ where: { id: row.id }, data: { aiDraftFeedback: "second" } });
      })));
      // A stale revision is refused.
      await assert.rejects(host.db.transaction(({ trx }: { trx: Knex.Transaction }) => runAdvisoryWrite({ ...binding(trx), target: { ...target, updatedAt: "2000-01-01T00:00:00.000Z" } },
        fields, data => f.query(SUBMISSION).update({ where: { id: row.id }, data }))));
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
    });
  } finally {
    await runtime.close();
  }
});
