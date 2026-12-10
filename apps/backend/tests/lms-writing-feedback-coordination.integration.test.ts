import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import type { UID } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { CLASS, CRITERION, HOMEWORK, SETTINGS, USER, gate, writingFeedbackFixtures, type Row } from "./helpers/lms-writing-feedback-runtime";

/*
 * Option B coordination: a relevant LMS mutation started after the worker's deciding reads waits for the completion
 * to commit (completion-first); one committed before them makes the completion refuse. Commit order is recorded, not
 * inferred from timing; the short pause only gives a non-serialized mutation the chance to commit first.
 */
const PAUSE_MS = 400;

bothEngines("writing feedback completion serializes with relevant LMS mutations", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("lms_feedback_coord", {}, { dialect });
  try {
    const host = runtime.strapi;
    const f = await writingFeedbackFixtures(host);
    const level = (f.classA.subjectLevel as Row).level as Row;
    const settings = await f.query(SETTINGS).findOne({}) as Row;
    type Mutation = { name: string; reason: string; run: (s: Awaited<ReturnType<typeof f.scenario>>) => Promise<unknown>; undo?: () => Promise<unknown> };
    const mutations: Mutation[] = [
      { name: "Tutor removed from the class", reason: "not-tutor",
        run: () => seedMemberships(host, () => f.docs(CLASS).update({ documentId: f.classA.documentId, data: { tutors: { disconnect: [f.tutor.documentId] } } })),
        undo: () => seedMemberships(host, () => f.docs(CLASS).update({ documentId: f.classA.documentId, data: { tutors: { connect: [f.tutor.documentId] } } })) },
      { name: "Student removed from the class", reason: "student-not-member",
        run: () => seedMemberships(host, () => f.docs(CLASS).update({ documentId: f.classA.documentId, data: { students: { disconnect: [f.student.documentId] } } })),
        undo: () => seedMemberships(host, () => f.docs(CLASS).update({ documentId: f.classA.documentId, data: { students: { connect: [f.student.documentId] } } })) },
      { name: "task text edited", reason: "input-changed", run: s => f.docs(HOMEWORK).update({ documentId: s.homework.documentId, data: { promptText: "A different task." } }) },
      { name: "tier descriptor edited", reason: "input-changed",
        run: s => f.docs(CRITERION).update({ documentId: s.criteria[1]!.documentId, data: { tiers: [{ points: 0, description: "None" }, { points: 3, description: "Clear and varied" }] } }) },
      { name: "template replaced", reason: "input-changed",
        run: () => f.query(SETTINGS).update({ where: { id: settings.id }, data: { rubricPrompt: `Score against {rubricCriteria}. ${Date.now()}` } }) },
      // Level values are unique and every school year exists, so the change uses an unused value outside 1..12.
      { name: "year level value changed", reason: "invalid-level",
        run: () => f.query("api::lms-level.lms-level").update({ where: { id: level.id }, data: { value: 99 } }),
        undo: () => f.query("api::lms-level.lms-level").update({ where: { id: level.id }, data: { value: level.value } }) },
      { name: "Tutor account deactivated", reason: "actor-inactive",
        run: () => f.query(USER).update({ where: { id: f.tutor.id }, data: { accountStatus: "inactive" } }),
        undo: () => f.query(USER).update({ where: { id: f.tutor.id }, data: { accountStatus: "active" } }) },
    ];

    for (const mutation of mutations) {
      await t.test(`${mutation.name}: started after the deciding reads, it waits for the completion`, async () => {
        const s = await f.scenario();
        const request = await f.requested(s.submission.documentId);
        const decided = gate(), release = gate();
        const order: string[] = [];
        const completion = f.complete(request, f.bundle(s), { beforeWrite: async () => { decided.open(); await release.opened; } })
          .then(result => { order.push("completion"); return result; });
        await decided.opened;
        const pending = mutation.run(s).then(() => { order.push("mutation"); });
        await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
        release.open();
        assert.deepEqual(await completion, { status: "completed" });
        await pending;
        assert.deepEqual(order, ["completion", "mutation"], "the mutation committed only after the completion");
        assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, "A clear opening with a real problem.");
        await mutation.undo?.();
      });

      await t.test(`${mutation.name}: committed before, it makes the completion refuse`, async () => {
        const s = await f.scenario();
        const request = await f.requested(s.submission.documentId);
        await mutation.run(s);
        try {
          assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "refused", reason: mutation.reason });
          assert.equal((await f.load(s.submission.documentId)).aiDraftFeedback, null);
          assert.equal(await f.jobStatus(request.job.id), "processing");
        } finally { await mutation.undo?.(); }
      });
    }

    // The explicit Tutor grant path is read uncached inside the transaction, but its Role/user links are not locked
    // under Option B. Remove and restore the user-role link directly to exercise both sides of that boundary.
    const roleLink = async () => {
      const meta = host.db.metadata.get(USER as UID.ContentType) as unknown as { attributes: { roles: { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } } } };
      const join = meta.attributes.roles.joinTable;
      const tutorRole = await f.query("api::role.role").findOne({ where: { name: "Tutor", application: { slug: "lms" } } }) as Row;
      const where = { [join.joinColumn.name]: f.tutor.id, [join.inverseJoinColumn.name]: tutorRole.id };
      const saved = await host.db.connection(join.name).where(where).select("*");
      assert.equal(saved.length, 1, "the Tutor holds the explicit LMS Tutor role");
      return { revoke: () => host.db.connection(join.name).where(where).delete(), restore: () => host.db.connection(join.name).insert(saved) };
    };

    await t.test("a Tutor role revoked before the deciding read refuses (uncached re-read)", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const link = await roleLink();
      await link.revoke();
      try {
        assert.deepEqual(await f.complete(request, f.bundle(s)), { status: "refused", reason: "grant-revoked" });
      } finally { await link.restore(); }
    });

    await t.test("accepted residual: a role revocation committing after the uncached re-read does not stop that one private draft", async () => {
      const s = await f.scenario();
      const request = await f.requested(s.submission.documentId);
      const link = await roleLink();
      const decided = gate(), release = gate();
      const completion = f.complete(request, f.bundle(s), { beforeWrite: async () => { decided.open(); await release.opened; } });
      await decided.opened;
      // On SQLite the reserved writer serializes even this raw write; on PostgreSQL it is not locked (Option B).
      const revoke = link.revoke();
      await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
      release.open();
      assert.deepEqual(await completion, { status: "completed" });
      await revoke;
      await link.restore();
    });
  } finally {
    await runtime.close();
  }
});
