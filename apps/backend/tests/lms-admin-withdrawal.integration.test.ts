import assert from "node:assert/strict";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { placementFixture } from "./helpers/lms-placement-fixture";

bothEngines("withdrawal preserves history and serializes row-bound cleanup", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_withdrawal", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  try {
    const actor = await f.actor("withdraw"), place = await f.actor("place");
    const member = (learnerId: string) => host.db.query(f.CLASS).count({ where: { documentId: f.cls.documentId, students: { documentId: learnerId } } });
    await t.test("WAITLIST/TRIAL withdrawal retains contact and booking evidence; replay is one event", async () => {
      for (const trial of [false, true]) {
        const row = await f.waitlist(), session = trial ? await f.session() : null;
        if (session) await f.trials.bookAdminTrial(host, await f.actor("trial"), row.documentId, { ...f.input(row), sessionId: session.documentId });
        const current = await f.read(row.documentId), input = f.input(current), before = await f.events(row.documentId);
        const results = await Promise.all([f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, input), f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, input)]);
        assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
        const stored = await f.read(row.documentId);
        assert.equal(stored.lifecycleStatus, "WITHDRAWN"); assert.ok(stored.closedAt); assert.equal(stored.pendingContacts.length, current.pendingContacts.length + 1);
        if (session) { assert.equal(stored.trialSession.documentId, session.documentId); assert.equal(stored.trialOutcome, "CANCELLED"); }
        assert.equal((await f.events(row.documentId)).length, before.length + 1);
        await assert.rejects(f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, { ...input, reason: "Changed digest" }), { code: "REQUEST_REPLAY_CONFLICT" });
      }
    });
    await t.test("ENROLLED access is removed only when another ENROLLED row does not need it", async () => {
      const row = await f.waitlist();
      await f.lifecycle.placeAdminEnrolment(host, place, row.documentId, { ...f.input(row), classId: f.cls.documentId });
      const other = await f.waitlist();
      await f.link(other, "provisionedUser", row.provisionedUser); await f.link(other, "lmsClass", f.cls); await f.inject(f.LEAD, other, { lifecycleStatus: "ENROLLED" });
      const user = await host.db.query(f.USER).findOne({ where: { documentId: row.provisionedUser.documentId }, populate: ["roles"] });
      const module = await f.create("api::lms-module.lms-module", { title: "Retained history", moduleType: "LESSON", orderIndex: 1, lmsClass: f.cls.documentId });
      const homework = await f.create("api::lms-writing-homework.lms-writing-homework", { title: "Historical work", promptText: "Retained prompt.", module: module.documentId });
      const submission = await f.create("api::lms-writing-submission.lms-writing-submission", { writingHomework: homework.documentId, student: row.provisionedUser.documentId, submissionText: "Historical answer" });
      const session = await f.session();
      await f.inject(f.SESSION, session, { startsAt: new Date(Date.now() - 3600_000).toISOString(), endsAt: new Date(Date.now() - 1800_000).toISOString() });
      // Attendance writes need a recorder scope; the seed seam stands in for a historical roll.
      const recorder = f.load("lms/model/attendance-recorder") as typeof import("../src/lms/model/attendance-recorder");
      const attendance = await recorder.withSeedAttendance(host, () => f.create("api::lms-attendance.lms-attendance", { session: session.documentId, student: row.provisionedUser.documentId, status: "PRESENT", recordedAt: new Date().toISOString() }));
      const history = await host.db.query("api::lms-writing-submission.lms-writing-submission").findOne({ where: { id: submission.id } });
      const record = await host.db.query("api::lms-attendance.lms-attendance").findOne({ where: { id: attendance.id } });
      await f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, f.input(await f.read(row.documentId)));
      assert.equal(await member(row.provisionedUser.documentId), 1);
      await f.lifecycle.withdrawAdminEnrolment(host, actor, other.documentId, f.input(await f.read(other.documentId)));
      assert.equal(await member(row.provisionedUser.documentId), 0);
      assert.equal((await f.read(row.documentId)).lmsClass.documentId, f.cls.documentId);
      assert.deepEqual(await host.db.query(f.USER).findOne({ where: { id: user.id }, populate: ["roles"] }), user);
      assert.deepEqual(await host.db.query("api::lms-writing-submission.lms-writing-submission").findOne({ where: { id: submission.id } }), history);
      assert.deepEqual(await host.db.query("api::lms-attendance.lms-attendance").findOne({ where: { id: attendance.id } }), record);
    });
    await t.test("only linked unfinished ENTRANCE placement capability is revoked; submitted and unrelated work survive", async () => {
      for (const submitted of [false, true]) {
        const row = await f.waitlist(), linked = await placementFixture(host, f, row, { submitted, inProgress: !submitted });
        const unrelated = await placementFixture(host, f, row, { linked: false }), module = await placementFixture(host, f, row, { linked: false, type: "MODULE" });
        const before = [await unrelated.token(), await unrelated.storedAssignment(), await module.token(), await module.storedAssignment()];
        const attemptBefore = await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: { id: linked.attempt!.id } });
        await f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, f.input(await f.read(row.documentId)));
        assert.equal(!!(await linked.storedAssignment()).revokedAt, !submitted);
        if (!submitted) {
          assert.ok(Date.parse((await linked.token()).expiresAt) <= Date.now());
          await assert.rejects(linked.service.resolveExamToken(host, linked.clear), { status: 404 });
        }
        assert.deepEqual([await unrelated.token(), await unrelated.storedAssignment(), await module.token(), await module.storedAssignment()], before);
        assert.deepEqual(await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: { id: linked.attempt!.id } }), attemptBefore);
      }
    });
    await t.test("append failure rolls back revocation, expiry, membership and lifecycle together", async () => {
      const row = await f.waitlist();
      const linked = await placementFixture(host, f, row);
      // Synthetic enrolled history retains an unfinished linked assignment to exercise all cleanup in one rollback.
      await f.inject(f.LEAD, row, { lifecycleStatus: "WAITLIST" });
      await f.link(row, "lmsClass", f.cls); await f.inject(f.LEAD, row, { lifecycleStatus: "ENROLLED" });
      const { seedMemberships } = await import("./helpers/lms-membership-fixture");
      await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId, data: { students: { connect: [row.provisionedUser.documentId] } } } as never));
      const saved = await f.read(row.documentId), token = await linked.token(), assignment = await linked.storedAssignment(), events = await f.events(row.documentId), original = f.writer.appendAdminEvent;
      f.writer.appendAdminEvent = async () => { throw new Error("withdraw append refused"); };
      try { await assert.rejects(f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, f.input(saved)), /withdraw append refused/); }
      finally { f.writer.appendAdminEvent = original; }
      assert.deepEqual(await f.read(row.documentId), saved); assert.deepEqual(await linked.token(), token); assert.deepEqual(await linked.storedAssignment(), assignment);
      assert.deepEqual(await f.events(row.documentId), events); assert.equal(await member(row.provisionedUser.documentId), 1);
    });
    for (const persona of ["Administrator One", "Administrator Two"]) for (const equality of ["person", "email"]) await t.test(`${persona} ${equality}: withdrawal self guard has no effects`, async () => {
      const email = `withdraw-${persona.replace(/ /g, "-")}-${equality}@example.test`;
      const self = await f.serviceAdministrator(persona, email);
      const own = await f.actor("withdraw", self), row = await f.waitlist(), linked = await placementFixture(host, f, row);
      if (equality === "person") await f.link(row, "provisionedUser", self); else await f.inject(f.LEAD, row, { contactEmail: email.toUpperCase() });
      const before = await f.read(row.documentId), token = await linked.token(), assignment = await linked.storedAssignment(), events = await f.events(row.documentId);
      await assert.rejects(f.lifecycle.withdrawAdminEnrolment(host, own, row.documentId, f.input(before)), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.deepEqual(await f.read(row.documentId), before); assert.deepEqual(await linked.token(), token); assert.deepEqual(await linked.storedAssignment(), assignment); assert.deepEqual(await f.events(row.documentId), events);
      const other = await f.waitlist();
      await f.lifecycle.withdrawAdminEnrolment(host, own, other.documentId, f.input(other));
      assert.equal((await f.read(other.documentId)).lifecycleStatus, "WITHDRAWN");
    });
    await t.test("withdraw/place and token-redemption races serialize; stale and backlog refuse", async () => {
      const row = await f.waitlist();
      const peer = await f.create(f.USER, { username: "withdraw-race-peer", email: "withdraw-race-peer@example.test", displayName: "Other administrator", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const peerPlace = await f.actor("place", peer);
      const race = await Promise.allSettled([f.lifecycle.withdrawAdminEnrolment(host, actor, row.documentId, f.input(row)), f.lifecycle.placeAdminEnrolment(host, peerPlace, row.documentId, { ...f.input(row), classId: f.cls.documentId })]);
      assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
      const after = await f.read(row.documentId);
      assert.equal(await member(row.provisionedUser.documentId), after.lifecycleStatus === "ENROLLED" ? 1 : 0);
      const learner = await f.waitlist(), linked = await placementFixture(host, f, learner), current = await f.read(learner.documentId);
      const admission = { ...await linked.service.resolveExamToken(host, linked.clear), operation: "start-exam-attempt" as const };
      const redemption = f.load("lms/exam/admission") as typeof import("../src/lms/exam/admission");
      const outcomes = await Promise.allSettled([f.lifecycle.withdrawAdminEnrolment(host, actor, learner.documentId, f.input(current)), host.db.transaction(({ trx }) => redemption.redeemExamAdmission(host, trx, admission, new Date()))]);
      assert.equal(outcomes[0].status, "fulfilled");
      await assert.rejects(linked.service.resolveExamToken(host, linked.clear), { status: 404 });
      await assert.rejects(f.lifecycle.withdrawAdminEnrolment(host, actor, learner.documentId, f.input(current)), { code: "STALE_WRITE" });
      const full = await f.waitlist();
      await f.inject(f.LEAD, full, { pendingContacts: JSON.stringify(Array(50).fill(full.pendingContacts[0])) });
      await assert.rejects(f.lifecycle.withdrawAdminEnrolment(host, actor, full.documentId, f.input(full)), { code: "CONTACT_BACKLOG_FULL" });
    });
  } finally { f.restore(); await runtime.close(); }
});

bothEngines("concrete placement cleanup isolates another enrolment's issued capability", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  let fixture: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  try {
    runtime = await bootLmsDomainRuntime("placement_cleanup_issued", { dialect });
    fixture = await (await import("./helpers/lms-admin-exam-fixture")).adminExamFixture(runtime.strapi);
    const f = fixture, host = runtime.strapi;
    for (const transfer of [false, true]) for (const submitted of [false, true]) await t.test(`${transfer ? "transfer" : "withdraw"}, submitted=${submitted}: row-bound cleanup and redeemable other-row token`, async () => {
      const source = await f.make(), clear = await f.issue(source.assignment);
      await f.examAction(clear, "start-exam-attempt");
      if (submitted) await f.examAction(clear, "submit-exam-attempt");
      const other = await f.make(source.lead.provisionedUser), otherClear = await f.issue(other.assignment);
      const otherBefore = await f.snapshot(other.lead.documentId, other.assignment.documentId);
      if (transfer) {
        // Historical enrolled row with associated unfinished placement exercises concrete transfer cleanup.
        await f.link(source.lead, "lmsClass", f.cls); await f.inject(f.LEAD, source.lead, { lifecycleStatus: "ENROLLED" });
        const { seedMemberships } = await import("./helpers/lms-membership-fixture");
        await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId,
          data: { students: { connect: [source.lead.provisionedUser.documentId] } } } as never));
      }
      const before = await f.snapshot(source.lead.documentId, source.assignment.documentId);
      const successor = f.load("lms/enrolment/successors") as typeof import("../src/lms/enrolment/successors");
      const target = transfer ? await f.create(f.CLASS, { className: "Cleanup transfer target", campus: f.campus.documentId,
        academicPeriod: f.period.documentId, subjectLevel: f.subjectLevel.documentId }) : null;
      const actor = await f.lifecycleActor(transfer ? "transfer" : "withdraw");
      const action = () => transfer ? successor.transferAdminEnrolment(host, actor, source.lead.documentId,
        { ...f.lifecycleInput(before.lead), targetClassId: target!.documentId })
        : f.lifecycle.withdrawAdminEnrolment(host, actor, source.lead.documentId, f.lifecycleInput(before.lead));
      const append = f.writer.appendAdminEvent;
      f.writer.appendAdminEvent = async () => { throw new Error("cleanup append refused"); };
      try { await assert.rejects(action(), /cleanup append refused/); } finally { f.writer.appendAdminEvent = append; }
      assert.deepEqual(await f.snapshot(source.lead.documentId, source.assignment.documentId), before);
      assert.deepEqual(await f.snapshot(other.lead.documentId, other.assignment.documentId), otherBefore);
      await action();
      const after = await f.snapshot(source.lead.documentId, source.assignment.documentId);
      assert.equal(after.lead.lifecycleStatus, transfer ? "TRANSFERRED" : "WITHDRAWN");
      assert.deepEqual(after.attempts, before.attempts);
      if (submitted) { assert.deepEqual(after.tokens, before.tokens); assert.deepEqual(after.assignment, before.assignment); }
      else { assert.ok(after.assignment.revokedAt); await assert.rejects(f.tokens.resolveExamToken(host, clear), { status: 404 }); }
      assert.deepEqual(await f.snapshot(other.lead.documentId, other.assignment.documentId), otherBefore);
      // Resolve and redeem through the actual exam start, rather than asserting only unchanged token storage.
      const redeemed = await f.examAction(otherClear, "start-exam-attempt") as { data: { documentId: string } };
      assert.ok(redeemed.data.documentId);
      assert.equal((await f.tokens.resolveExamToken(host, otherClear)).assignmentDocumentId, other.assignment.documentId);
    });
  } finally { fixture?.restore(); await runtime?.close(); }
});
