import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { placementFixture } from "./helpers/lms-placement-fixture";
import { seedMemberships } from "./helpers/lms-membership-fixture";

const EVENT = "api::lms-event-log.lms-event-log";
const PERIOD = "api::lms-academic-period.lms-academic-period";
type Row = { id: number; documentId: string; updatedAt: string; [field: string]: any };

bothEngines("successors: later-term re-enrolment and atomic same-term transfer", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_successors", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  try {
    const successors = f.load("lms/enrolment/successors") as typeof import("../src/lms/enrolment/successors");
    const reads = f.load("lms/admin/enrolments/reads") as typeof import("../src/lms/admin/enrolments/reads");
    const reenrolActor = await f.actor("reenrol"), transferActor = await f.actor("transfer"), place = await f.actor("place");
    const approve = await f.actor("approve"), reject = await f.actor("reject"), withdraw = await f.actor("withdraw");
    const later = await f.create(PERIOD, { year: 2100, periodType: "TERM", sequence: 1 });
    const earlier = await f.create(PERIOD, { year: 2098, periodType: "TERM", sequence: 1 });
    let n = 0;
    const klass = (period: { documentId: string } = f.period, campus: { documentId: string } = f.campus, subjectLevel: { documentId: string } = f.subjectLevel) =>
      f.create(f.CLASS, { className: `Successor class ${++n}`, campus: campus.documentId, subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId });
    const full = (id: string) => host.db.query(f.LEAD).findOne({ where: { documentId: id }, populate: ["provisionedUser", "lmsClass", "predecessor", "academicPeriod", "subjectLevel", "campus", "placementAssignment"] }) as Promise<Row>;
    const enrolled = async (): Promise<Row> => {
      const row = await f.waitlist();
      await f.lifecycle.placeAdminEnrolment(host, place, row.documentId, { ...f.input(row), classId: f.cls.documentId });
      return f.read(row.documentId);
    };
    const member = (cls: string, learner: string) => host.db.query(f.CLASS).count({ where: { documentId: cls, students: { documentId: learner } } });
    const users = () => host.db.query(f.USER).count();
    const body = (row: { updatedAt: string }, targetClassId: string) => ({ ...f.input(row), targetClassId });
    const reenrol = (row: Row, target: string, actor = reenrolActor) => successors.reenrolAdminEnrolment(host, actor, row.documentId, body(row, target));
    const transfer = (row: Row, target: string, actor = transferActor) => successors.transferAdminEnrolment(host, actor, row.documentId, body(row, target));
    const correlated = async (id: string, requestId: string) => (await f.events(id)).filter((event: Row) => event.correlationId === requestId);

    await t.test("re-enrolment creates one pending successor bound to the verified learner; the source is unchanged", async () => {
      const target = await klass(later);
      for (const close of ["ENROLLED", "WITHDRAWN"]) {
        let source = await enrolled();
        if (close === "WITHDRAWN") {
          await f.lifecycle.withdrawAdminEnrolment(host, withdraw, source.documentId, f.input(source));
          source = await f.read(source.documentId);
        }
        const learner = source.provisionedUser.documentId, before = await full(source.documentId), userCount = await users(), input = body(source, target.documentId);
        const results = await Promise.all([successors.reenrolAdminEnrolment(host, reenrolActor, source.documentId, input), successors.reenrolAdminEnrolment(host, reenrolActor, source.documentId, input)]);
        assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
        assert.equal(results[0].successorId, results[1].successorId);
        const successor = await full(results[0].successorId);
        assert.equal(successor.enrolmentStatus, "PENDING"); assert.equal(successor.lifecycleStatus, "APPLICANT");
        assert.equal(successor.predecessor.documentId, source.documentId); assert.equal(successor.provisionedUser.documentId, learner);
        assert.equal(successor.academicPeriod.documentId, later.documentId); assert.equal(successor.lmsClass, null);
        assert.equal((successor.pendingContacts ?? []).length, 0);
        assert.deepEqual(await full(source.documentId), before);
        assert.equal(await users(), userCount);
        assert.equal(await member(target.documentId, learner), 0);
        assert.deepEqual((await correlated(source.documentId, input.requestId)).map((event: Row) => event.eventType), ["ENROLMENT_REENROLMENT_CREATED"]);
        const response = await reads.enrolmentAction(host, source.documentId, input.requestId, undefined, reenrolActor, results[0].successorId);
        assert.equal(response.data.successor?.predecessorId, source.documentId); assert.equal(response.data.eventIds.length, 1);
        await assert.rejects(reenrol(await f.read(source.documentId), target.documentId), { code: "DUPLICATE_ENROLMENT" });
        await assert.rejects(successors.reenrolAdminEnrolment(host, reenrolActor, source.documentId, { ...input, reason: "Changed digest" }), { code: "REQUEST_REPLAY_CONFLICT" });
      }
    });

    await t.test("racing re-enrolments for one learner and term create one successor", async () => {
      const source = await enrolled(), first = await klass(later), second = await klass(later);
      const outcomes = await Promise.allSettled([reenrol(source, first.documentId), reenrol(source, second.documentId)]);
      assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
      assert.equal(((outcomes.find(result => result.status === "rejected") as PromiseRejectedResult).reason as { code: string }).code, "DUPLICATE_ENROLMENT");
      assert.equal(await host.db.query(f.LEAD).count({ where: { predecessor: { documentId: source.documentId } } }), 1);
    });

    await t.test("same or earlier terms, open sources, legacy rows and unordered terms are refused without guessing", async () => {
      const source = await enrolled();
      for (const period of [f.period, earlier]) await assert.rejects(reenrol(source, (await klass(period)).documentId), { code: "INVALID_DESTINATION" });
      await assert.rejects(reenrol(await f.waitlist(), (await klass(later)).documentId), { code: "INVALID_TRANSITION" });
      const legacy = await enrolled();
      await f.inject(f.LEAD, legacy, { lifecycleStatus: null });
      await assert.rejects(reenrol(legacy, (await klass(later)).documentId), { code: "LIFECYCLE_REVIEW_REQUIRED" });
      const dated = await f.create(PERIOD, { year: 2101, periodType: "TERM", sequence: 1, startDate: "2101-01-20", endDate: "2101-04-01" });
      await assert.rejects(reenrol(source, (await klass(dated)).documentId), { code: "LIFECYCLE_REVIEW_REQUIRED" });
      assert.equal(await host.db.query(f.LEAD).count({ where: { predecessor: { documentId: { $in: [source.documentId, legacy.documentId] } } } }), 0);
      // History is one-way: the predecessor cannot be rewritten or detached.
      const { successorId } = await reenrol(source, (await klass(later)).documentId);
      const stored = await full(successorId);
      await assert.rejects(host.documents(f.LEAD as never).update({ documentId: successorId, data: { predecessor: legacy.documentId } } as never));
      await assert.rejects(host.documents(f.LEAD as never).update({ documentId: successorId, data: { predecessor: null } } as never));
      assert.deepEqual(await full(successorId), stored);
    });

    await t.test("successor approval reuses the verified learner; rejection keeps it closed", async () => {
      const source = await enrolled(), target = await klass(later), learner = source.provisionedUser.documentId;
      const { successorId } = await reenrol(source, target.documentId);
      const pending = await f.read(successorId), userCount = await users();
      const profiles = () => host.db.query("api::lms-learner-profile.lms-learner-profile").count({ where: { idamboxUser: { documentId: learner } } });
      const profileCount = await profiles();
      await assert.rejects(f.lifecycle.approveAdminEnrolment(host, approve, successorId, { ...f.input(pending), destination: "CLASS", classId: f.cls.documentId }), { code: "INVALID_DESTINATION" });
      const result = await f.lifecycle.approveAdminEnrolment(host, approve, successorId, { ...f.input(pending), destination: "CLASS", classId: target.documentId });
      assert.equal(result.passwordSetup, undefined);
      const approved = await full(successorId);
      assert.equal(approved.enrolmentStatus, "APPROVED"); assert.equal(approved.lifecycleStatus, "ENROLLED");
      assert.equal(approved.provisionedUser.documentId, learner); assert.equal(approved.lmsClass.documentId, target.documentId);
      assert.equal(approved.pendingContacts.length, 1); assert.equal(approved.pendingContacts[0].action, "APPROVED");
      assert.equal(await users(), userCount); assert.equal(await profiles(), profileCount);
      assert.equal(await member(target.documentId, learner), 1); assert.equal(await member(f.cls.documentId, learner), 1);
      const second = await enrolled(), next = await reenrol(second, target.documentId);
      await f.lifecycle.rejectAdminEnrolment(host, reject, next.successorId, f.input(await f.read(next.successorId)));
      const rejected = await full(next.successorId);
      assert.equal(rejected.lifecycleStatus, "REJECTED"); assert.equal(rejected.provisionedUser.documentId, second.provisionedUser.documentId);
      assert.equal(rejected.pendingContacts.length, 1); assert.equal(await member(target.documentId, second.provisionedUser.documentId), 0);
      // A pending row bound to a user without a verified predecessor is never trusted.
      const stray = await f.create(f.LEAD, { firstName: "Stray", lastName: "Lead", contactEmail: `stray-${randomUUID()}@example.test`, campus: f.campus.documentId });
      await f.link(stray, "provisionedUser", source.provisionedUser);
      await assert.rejects(f.lifecycle.approveAdminEnrolment(host, approve, stray.documentId, { ...f.input(await f.read(stray.documentId)), destination: "CLASS", classId: target.documentId }), { code: "INVALID_TRANSITION" });
    });

    await t.test("transfer closes the source, opens one enrolled successor and moves access atomically", async () => {
      const second = await f.create("api::lms-campus.lms-campus", { name: "Second campus", code: "SECOND" });
      const target = await klass(f.period, second), source = await enrolled(), learner = source.provisionedUser.documentId;
      const input = body(source, target.documentId), userCount = await users(), contacts = source.pendingContacts.length;
      const results = await Promise.all([successors.transferAdminEnrolment(host, transferActor, source.documentId, input), successors.transferAdminEnrolment(host, transferActor, source.documentId, input)]);
      assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
      const closed = await full(source.documentId), opened = await full(results[0].successorId);
      assert.equal(closed.lifecycleStatus, "TRANSFERRED"); assert.ok(closed.closedAt); assert.equal(closed.lmsClass.documentId, f.cls.documentId); assert.equal(closed.pendingContacts.length, contacts);
      assert.equal(opened.enrolmentStatus, "APPROVED"); assert.equal(opened.lifecycleStatus, "ENROLLED"); assert.equal(opened.lmsClass.documentId, target.documentId);
      assert.equal(opened.campus.documentId, second.documentId); assert.equal(opened.predecessor.documentId, source.documentId); assert.equal(opened.provisionedUser.documentId, learner);
      assert.equal(await member(f.cls.documentId, learner), 0); assert.equal(await member(target.documentId, learner), 1); assert.equal(await users(), userCount);
      const sent = await correlated(source.documentId, input.requestId), received = await correlated(opened.documentId, input.requestId);
      assert.deepEqual(sent.map((event: Row) => event.eventType), ["ENROLMENT_TRANSFERRED"]); assert.deepEqual(received.map((event: Row) => event.eventType), ["ENROLMENT_TRANSFER_RECEIVED"]);
      assert.equal(opened.pendingContacts.length, 1); assert.equal(opened.pendingContacts[0].decisionEventId, received[0].documentId);
      const response = await reads.enrolmentAction(host, source.documentId, input.requestId, undefined, transferActor, opened.documentId);
      assert.deepEqual(response.data.eventIds.sort(), [sent[0].documentId, received[0].documentId].sort());
      assert.equal(response.data.successor?.lifecycleStatus, "ENROLLED"); assert.equal(response.data.enrolment.lifecycleStatus, "TRANSFERRED");
      await assert.rejects(transfer(await f.read(source.documentId), (await klass()).documentId), { code: "INVALID_TRANSITION" });
    });

    await t.test("transfer refuses the same class, another term or subject-level, open sources and duplicate destinations", async () => {
      const source = await enrolled();
      const subject = await f.create("api::lms-subject.lms-subject", { name: "Other subject" });
      const level = await f.create("api::lms-level.lms-level", { name: "Other level", value: 98 });
      const otherLevel = await f.create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
      await assert.rejects(transfer(source, f.cls.documentId), { code: "INVALID_DESTINATION" });
      await assert.rejects(transfer(source, (await klass(later)).documentId), { code: "INVALID_DESTINATION" });
      await assert.rejects(transfer(source, (await klass(f.period, f.campus, otherLevel)).documentId), { code: "INVALID_DESTINATION" });
      await assert.rejects(transfer(await f.waitlist(), (await klass()).documentId), { code: "INVALID_TRANSITION" });
      const target = await klass(), open = await f.waitlist();
      await f.link(open, "provisionedUser", source.provisionedUser); await f.link(open, "lmsClass", target); await f.inject(f.LEAD, open, { lifecycleStatus: "ENROLLED" });
      await assert.rejects(transfer(source, target.documentId), { code: "DUPLICATE_ENROLMENT" });
      assert.equal((await full(source.documentId)).lifecycleStatus, "ENROLLED");
    });

    const withAssignment = async () => {
      const row = await f.waitlist(), linked = await placementFixture(host, f, row);
      await f.inject(f.LEAD, row, { lifecycleStatus: "WAITLIST" }); await f.link(row, "lmsClass", f.cls); await f.inject(f.LEAD, row, { lifecycleStatus: "ENROLLED" });
      await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId, data: { students: { connect: [row.provisionedUser.documentId] } } } as never));
      return { row: await f.read(row.documentId) as Row, linked };
    };

    await t.test("either append failing rolls back the close, the successor, membership and placement cleanup", async () => {
      for (const failing of ["ENROLMENT_TRANSFERRED", "ENROLMENT_TRANSFER_RECEIVED"]) {
        const { row, linked } = await withAssignment(), target = await klass(), learner = row.provisionedUser.documentId;
        const saved = await full(row.documentId), token = await linked.token(), assignment = await linked.storedAssignment();
        const leads = await host.db.query(f.LEAD).count(), events = await host.db.query(EVENT).count(), original = f.writer.appendAdminEvent;
        f.writer.appendAdminEvent = async (...args: Parameters<typeof original>) => {
          if (args[2].eventType === failing) throw new Error("transfer append refused");
          return original.apply(f.writer, args);
        };
        try { await assert.rejects(transfer(row, target.documentId), /transfer append refused/); }
        finally { f.writer.appendAdminEvent = original; }
        assert.deepEqual(await full(row.documentId), saved); assert.deepEqual(await linked.token(), token); assert.deepEqual(await linked.storedAssignment(), assignment);
        assert.equal(await host.db.query(f.LEAD).count(), leads); assert.equal(await host.db.query(EVENT).count(), events);
        assert.equal(await member(f.cls.documentId, learner), 1); assert.equal(await member(target.documentId, learner), 0);
      }
      const { row, linked } = await withAssignment();
      await transfer(row, (await klass()).documentId);
      assert.ok((await linked.storedAssignment()).revokedAt);
      await assert.rejects(linked.service.resolveExamToken(host, linked.clear), { status: 404 });
    });

    await t.test("transfer and withdrawal of one enrolment serialize; exactly one wins", async () => {
      const peer = await f.create(f.USER, { username: "successor-race-peer", email: "successor-race-peer@example.test", displayName: "Other administrator", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const peerWithdraw = await f.actor("withdraw", peer);
      const source = await enrolled(), target = await klass(), learner = source.provisionedUser.documentId;
      const race = await Promise.allSettled([transfer(source, target.documentId), f.lifecycle.withdrawAdminEnrolment(host, peerWithdraw, source.documentId, f.input(source))]);
      assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
      const after = await full(source.documentId), successorsCount = await host.db.query(f.LEAD).count({ where: { predecessor: { documentId: source.documentId } } });
      assert.equal(successorsCount, after.lifecycleStatus === "TRANSFERRED" ? 1 : 0);
      assert.equal(await member(target.documentId, learner), after.lifecycleStatus === "TRANSFERRED" ? 1 : 0);
      assert.equal(await member(f.cls.documentId, learner), 0);
    });

    for (const persona of ["Administrator One", "Administrator Two"]) for (const equality of ["person", "email"]) await t.test(`${persona} ${equality}: successor self guards have no effects`, async () => {
      const email = `successor-${persona.replace(/ /g, "-")}-${equality}@example.test`;
      const self = await f.serviceAdministrator(persona, email);
      const own = { reenrol: await f.actor("reenrol", self), transfer: await f.actor("transfer", self), approve: await f.actor("approve", self) };
      const target = await klass(later), sameTerm = await klass();
      const source = await enrolled();
      if (equality === "person") await f.link(source, "provisionedUser", self); else await f.inject(f.LEAD, source, { contactEmail: email.toUpperCase() });
      const before = await full(source.documentId), events = await host.db.query(EVENT).count(), leads = await host.db.query(f.LEAD).count();
      await assert.rejects(reenrol(source, target.documentId, own.reenrol), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      await assert.rejects(transfer(source, sameTerm.documentId, own.transfer), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.deepEqual(await full(source.documentId), before); assert.equal(await host.db.query(EVENT).count(), events); assert.equal(await host.db.query(f.LEAD).count(), leads);
      // A successor naming the administrator cannot be approved by them either.
      const other = await enrolled(), { successorId } = await reenrol(other, target.documentId);
      const pending = await full(successorId);
      if (equality === "person") await f.link(pending, "provisionedUser", self); else await f.inject(f.LEAD, pending, { contactEmail: email });
      await assert.rejects(f.lifecycle.approveAdminEnrolment(host, own.approve, successorId, { ...f.input(pending), destination: "CLASS", classId: target.documentId }), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.equal((await full(successorId)).enrolmentStatus, "PENDING");
      const peer = await enrolled(), moved = await enrolled();
      assert.equal((await full((await reenrol(peer, target.documentId, own.reenrol)).successorId)).lifecycleStatus, "APPLICANT");
      assert.equal((await full((await transfer(moved, sameTerm.documentId, own.transfer)).successorId)).lifecycleStatus, "ENROLLED");
    });
  } finally { f.restore(); await runtime.close(); }
});
