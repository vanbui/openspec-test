import assert from "node:assert/strict";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { JOB, gate, writingFeedbackFixtures, type Row } from "./helpers/lms-writing-feedback-runtime";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";

const PAUSE_MS = 400;
const REVIEWED = ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt"];

bothEngines("writing feedback completion races with reset, publish, supersession and lease reclaim", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("lms_feedback_race", {}, { dialect });
  try {
    const host = runtime.strapi;
    const f = await writingFeedbackFixtures(host);
    const token = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"));
    const send = (row: Row, action: "marking" | "publish" | "reset", data: Record<string, unknown>) => runtime.request(
      `/api/v1/lms/writing_submissions/${row.documentId}/${action}`, {
        method: action === "marking" ? "PUT" : "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ data: { expectedUpdatedAt: new Date(String(row.updatedAt)).toISOString(), ...data } }),
      });
    const markAndPublish = async (documentId: string, s: Awaited<ReturnType<typeof f.scenario>>) => {
      let row = await f.load(documentId);
      const marked = await send(row, "marking", { tutorFeedback: "Reviewed.", finalScore: 7,
        tutorRubric: [{ criterionId: s.criteria[0]!.documentId, points: 4 }, { criterionId: s.criteria[1]!.documentId, points: 3 }] });
      assert.equal(marked.status, 200, await marked.text());
      row = await f.load(documentId);
      const published = await send(row, "publish", {});
      assert.equal(published.status, 200, await published.text());
    };
    const drafts = (row: Row) => [row.aiDraftFeedback, row.aiDraftCorrection, row.aiDraftRubric];

    await t.test("reset first: the link is cleared and the completion is refused", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const reset = await send(await f.load(s.submission.documentId), "reset", {});
      assert.equal(reset.status, 200, await reset.text());
      assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "refused", reason: "superseded" });
      assert.deepEqual(drafts(await f.load(s.submission.documentId)), [null, null, null]);
      assert.equal(await f.jobStatus(request.job.id), "cancelled", "reset fenced the outstanding job");
    });

    await t.test("completion first: a reset waiting on it then clears the drafts", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      // Read before pausing: on SQLite the paused completion holds the only connection.
      const before = await f.load(s.submission.documentId);
      const decided = gate(), release = gate();
      const order: string[] = [];
      const completion = f.complete(request, f.bundle(s), { beforeWrite: async () => { decided.open(); await release.opened; } })
        .then(result => { order.push("completion"); return result; });
      await decided.opened;
      const reset = send(before, "reset", {}).then(response => { order.push("reset"); return response; });
      await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
      release.open();
      assert.deepEqual(await completion, { status: "completed" });
      const response = await reset;
      // The reset read the pre-completion revision, so it conflicts; a fresh reset then clears everything.
      assert.ok([200, 409].includes(response.status), await response.text());
      assert.deepEqual(order, ["completion", "reset"]);
      if (response.status === 409) assert.equal((await send(await f.load(s.submission.documentId), "reset", {})).status, 200);
      const after = await f.load(s.submission.documentId);
      assert.deepEqual(drafts(after), [null, null, null]);
      assert.equal(after.aiDraftJob, null);
      assert.equal(await f.jobStatus(request.job.id), "completed");
    });

    await t.test("publish first: the completion is refused and the release keeps no draft", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      await markAndPublish(s.submission.documentId, s);
      assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "refused", reason: "not-eligible" });
      const after = await f.load(s.submission.documentId);
      assert.equal(after.published, true);
      assert.deepEqual(drafts(after), [null, null, null]);
    });

    await t.test("completion first: a publish waiting on it proceeds without adopting the drafts", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      let row = await f.load(s.submission.documentId);
      assert.equal((await send(row, "marking", { tutorFeedback: "Reviewed.", finalScore: 7,
        tutorRubric: [{ criterionId: s.criteria[0]!.documentId, points: 4 }, { criterionId: s.criteria[1]!.documentId, points: 3 }] })).status, 200);
      row = await f.load(s.submission.documentId);
      const decided = gate(), release = gate();
      const order: string[] = [];
      const completion = f.complete(request, f.bundle(s), { beforeWrite: async () => { decided.open(); await release.opened; } })
        .then(result => { order.push("completion"); return result; });
      await decided.opened;
      const publish = send(row, "publish", {}).then(response => { order.push("publish"); return response; });
      await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
      release.open();
      assert.deepEqual(await completion, { status: "completed" });
      const response = await publish;
      assert.deepEqual(order, ["completion", "publish"]);
      // The completion advanced the revision, so the publish needs the fresh one; it never adopts suggestions.
      if (response.status === 409) assert.equal((await send(await f.load(s.submission.documentId), "publish", {})).status, 200);
      const after = await f.load(s.submission.documentId);
      assert.equal(after.published, true);
      assert.equal(after.tutorFeedback, "Reviewed.");
      assert.equal(after.aiDraftFeedback, "A clear opening with a real problem.");
    });

    await t.test("supersession: only the newest linked intent completes, and the older one never resurrects", async () => {
      const s = await f.scenario();
      const first = await f.requested(s.submission.documentId);
      const second = await f.requested(s.submission.documentId);
      assert.deepEqual(await f.complete(first, f.bundle(s)), { status: "refused", reason: "superseded" });
      assert.deepEqual(await f.complete(second, f.bundle(s)), { status: "completed" });
      const after = await f.load(s.submission.documentId);
      assert.equal((after.aiDraftJob as Row).id, second.job.id);
      assert.deepEqual(await f.complete(first, { ...f.bundle(s), feedback: { feedback: "Older feedback." } }), { status: "refused", reason: "superseded" });
      assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, "A clear opening with a real problem.");
    });

    await t.test("lease expiry and reclaim: the old generation is fenced, the new one completes", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const { table, columns } = jobDatabaseLayout(host);
      const past = dialect === "postgres" ? new Date(Date.now() - 3_600_000) : Date.now() - 3_600_000;
      await host.db.connection(table).where(columns.id, request.job.id).update({ [columns.leaseExpiresAt]: past });
      assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "refused", reason: "lost-authority" });
      const reclaim = await f.store.claim();
      assert.equal(reclaim?.status, "claimed");
      const job = (reclaim as unknown as { job: Row & { generation: number; leaseOwner: string } }).job;
      assert.equal(job.id, request.job.id);
      assert.ok(job.generation > request.authority.generation);
      assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "refused", reason: "lost-authority" });
      assert.deepEqual(await f.complete({ ...request, authority: { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner } }, f.bundle(s)), { status: "completed" });
      const row = await host.db.query(JOB).findOne({ where: { id: job.id } }) as Row;
      assert.equal(row.status, "completed");
    });

    await t.test("no completion touches reviewed or release fields", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      let row = await f.load(s.submission.documentId);
      assert.equal((await send(row, "marking", { tutorFeedback: "Kept.", finalScore: 0,
        tutorRubric: [{ criterionId: s.criteria[0]!.documentId, points: 0 }, { criterionId: s.criteria[1]!.documentId, points: 0 }] })).status, 200);
      row = await f.load(s.submission.documentId);
      assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "completed" });
      const after = await f.load(s.submission.documentId);
      for (const field of [...REVIEWED, "published", "releasedAt", "publishedBy"]) assert.deepEqual(after[field], row[field], field);
      assert.equal(after.finalScore, 0, "a valid zero survives");
    });
  } finally {
    await runtime.close();
  }
});
