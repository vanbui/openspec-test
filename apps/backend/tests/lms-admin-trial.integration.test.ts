import assert from "node:assert/strict";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";

bothEngines("supervised trial lifecycle, replay and access isolation", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_trial", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  try {
    const book = await f.actor("trial"), complete = await f.actor("trial_outcome");
    await t.test("parallel booking replays once; no membership, attendance or work grant", async () => {
      const row = await f.waitlist(), session = await f.session(), input = { ...f.input(row), sessionId: session.documentId };
      const results = await Promise.all([f.trials.bookAdminTrial(host, book, row.documentId, input), f.trials.bookAdminTrial(host, book, row.documentId, input)]);
      assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
      await assert.rejects(f.trials.bookAdminTrial(host, book, row.documentId, { ...input, reason: "Changed replay digest" }), { code: "REQUEST_REPLAY_CONFLICT" });
      const stored = await f.read(row.documentId);
      assert.equal(stored.lifecycleStatus, "TRIAL"); assert.equal(stored.lmsClass, null); assert.equal(stored.pendingContacts.length, 2);
      assert.equal(await host.db.query(f.CLASS).count({ where: { students: { documentId: row.provisionedUser.documentId } } }), 0);
      assert.equal(await host.db.query("api::lms-attendance.lms-attendance").count({ where: { student: { documentId: row.provisionedUser.documentId } } }), 0);
      const membership = await f.load("lms/scope/membership").resolveLmsMembership(host, { documentId: row.provisionedUser.documentId });
      assert.equal(membership.studentClassIds.size, 0);
      await assert.rejects(f.trials.completeAdminTrial(host, complete, row.documentId, { ...f.input(stored), outcome: "ATTENDED" }), { code: "TRIAL_NOT_FINISHED" });
      await f.trials.completeAdminTrial(host, complete, row.documentId, { ...f.input(stored), outcome: "CANCELLED" });
      const ended = await f.read(row.documentId);
      assert.equal(ended.lifecycleStatus, "WAITLIST"); assert.equal(ended.trialOutcome, "CANCELLED"); assert.equal(ended.trialSession.documentId, session.documentId);
    });
    for (const outcome of ["ATTENDED", "NO_SHOW"] as const) await t.test(`${outcome} after end retains evidence without attendance`, async () => {
      const row = await f.waitlist(), session = await f.session();
      await f.trials.bookAdminTrial(host, book, row.documentId, { ...f.input(row), sessionId: session.documentId });
      await f.inject(f.SESSION, session, { startsAt: new Date(Date.now() - 7200_000).toISOString(), endsAt: new Date(Date.now() - 3600_000).toISOString() });
      const current = await f.read(row.documentId), input = { ...f.input(current), outcome };
      await f.trials.completeAdminTrial(host, complete, row.documentId, input);
      assert.equal((await f.trials.completeAdminTrial(host, complete, row.documentId, input)).replayed, true);
      const stored = await f.read(row.documentId);
      assert.equal(stored.lifecycleStatus, "WAITLIST"); assert.equal(stored.trialOutcome, outcome);
      assert.equal(await host.db.query("api::lms-attendance.lms-attendance").count({ where: { student: { documentId: row.provisionedUser.documentId } } }), 0);
    });
    for (const persona of ["Administrator One", "Administrator Two"]) for (const equality of ["person", "email"]) await t.test(`${persona} ${equality}: both trial actions refuse self`, async () => {
      const self = await f.serviceAdministrator(persona, `trial-${persona.replace(/ /g, "-")}-${equality}@example.test`);
      const row = await f.waitlist(), session = await f.session();
      const ownBook = await f.actor("trial", self), ownComplete = await f.actor("trial_outcome", self);
      if (equality === "person") await f.link(row, "provisionedUser", self);
      else await f.inject(f.LEAD, row, { contactEmail: `TRIAL-${persona.replace(/ /g, "-")}-${equality}@EXAMPLE.TEST` });
      const before = await f.read(row.documentId), events = await f.events(row.documentId);
      await assert.rejects(f.trials.bookAdminTrial(host, ownBook, row.documentId, { ...f.input(before), sessionId: session.documentId }), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.deepEqual(await f.read(row.documentId), before); assert.deepEqual(await f.events(row.documentId), events);
      const other = await f.waitlist();
      await f.trials.bookAdminTrial(host, ownBook, other.documentId, { ...f.input(other), sessionId: session.documentId });
      const booked = await f.read(other.documentId);
      // Point the stored booking to the actor for the independent outcome self guard.
      if (equality === "person") await f.link(booked, "provisionedUser", self);
      else await f.inject(f.LEAD, booked, { contactEmail: `TRIAL-${persona.replace(/ /g, "-")}-${equality}@EXAMPLE.TEST` });
      const saved = await f.read(other.documentId), count = await f.events(other.documentId);
      await assert.rejects(f.trials.completeAdminTrial(host, ownComplete, other.documentId, { ...f.input(saved), outcome: "CANCELLED" }), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.deepEqual(await f.read(other.documentId), saved); assert.deepEqual(await f.events(other.documentId), count);
      const eligible = await f.waitlist();
      await f.trials.bookAdminTrial(host, ownBook, eligible.documentId, { ...f.input(eligible), sessionId: session.documentId });
      await f.trials.completeAdminTrial(host, ownComplete, eligible.documentId, { ...f.input(await f.read(eligible.documentId)), outcome: "CANCELLED" });
    });
    await t.test("competing bookings, session change races and outcome rollback", async () => {
      const row = await f.waitlist(), session = await f.session();
      const peer = await f.create(f.USER, { username: "trial-race-peer", email: "trial-race-peer@example.test", displayName: "Other administrator", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const peerBook = await f.actor("trial", peer);
      const raced = await Promise.allSettled([book, peerBook].map(who => f.trials.bookAdminTrial(host, who, row.documentId, { ...f.input(row), sessionId: session.documentId })));
      assert.equal(raced.filter(result => result.status === "fulfilled").length, 1);
      assert.equal((raced.find(result => result.status === "rejected") as PromiseRejectedResult).reason.code, "STALE_WRITE");
      const booked = await f.read(row.documentId), saved = await f.events(row.documentId), original = f.writer.appendAdminEvent;
      f.writer.appendAdminEvent = async () => { throw new Error("outcome append refused"); };
      try { await assert.rejects(f.trials.completeAdminTrial(host, complete, row.documentId, { ...f.input(booked), outcome: "CANCELLED" }), /outcome append refused/); }
      finally { f.writer.appendAdminEvent = original; }
      assert.deepEqual(await f.read(row.documentId), booked); assert.deepEqual(await f.events(row.documentId), saved);
      const overflow = await f.waitlist(), target = await f.session();
      await f.trials.bookAdminTrial(host, book, overflow.documentId, { ...f.input(overflow), sessionId: target.documentId });
      const current = await f.read(overflow.documentId);
      await f.inject(f.LEAD, current, { pendingContacts: JSON.stringify(Array(50).fill(current.pendingContacts[0])) });
      await assert.rejects(f.trials.completeAdminTrial(host, complete, overflow.documentId, { ...f.input(current), outcome: "CANCELLED" }), { code: "CONTACT_BACKLOG_FULL" });
      for (const change of [{ status: "CANCELLED" }, { startsAt: new Date(Date.now() - 7200_000).toISOString(), endsAt: new Date(Date.now() - 3600_000).toISOString() }]) {
        const candidate = await f.waitlist(), upcoming = await f.session();
        const results = await Promise.allSettled([f.trials.bookAdminTrial(host, book, candidate.documentId, { ...f.input(candidate), sessionId: upcoming.documentId }), f.inject(f.SESSION, upcoming, change)]);
        const stored = await f.read(candidate.documentId);
        assert.ok(results[0].status === "fulfilled" ? stored.lifecycleStatus === "TRIAL" : stored.lifecycleStatus === "WAITLIST");
        if (stored.lifecycleStatus === "TRIAL") await f.trials.completeAdminTrial(host, complete, candidate.documentId, { ...f.input(stored), outcome: "CANCELLED" });
        assert.equal(await host.db.query(f.CLASS).count({ where: { students: { documentId: candidate.provisionedUser.documentId } } }), 0);
      }
    });
    await t.test("stale, changed session, backlog and append failure preserve state", async () => {
      const row = await f.waitlist(), session = await f.session();
      const input = { ...f.input(row), sessionId: session.documentId };
      await f.inject(f.SESSION, session, { status: "CANCELLED" });
      await assert.rejects(f.trials.bookAdminTrial(host, book, row.documentId, input), { code: "INVALID_TRIAL_SESSION" });
      const next = await f.session(), original = f.writer.appendAdminEvent, saved = await f.read(row.documentId), events = await f.events(row.documentId);
      f.writer.appendAdminEvent = async () => { throw new Error("trial append refused"); };
      try { await assert.rejects(f.trials.bookAdminTrial(host, book, row.documentId, { ...input, sessionId: next.documentId }), /trial append refused/); }
      finally { f.writer.appendAdminEvent = original; }
      assert.deepEqual(await f.read(row.documentId), saved); assert.deepEqual(await f.events(row.documentId), events);
      await f.inject(f.LEAD, row, { pendingContacts: JSON.stringify(Array(50).fill(row.pendingContacts[0])) });
      await assert.rejects(f.trials.bookAdminTrial(host, book, row.documentId, { ...input, sessionId: next.documentId }), { code: "CONTACT_BACKLOG_FULL" });
    });
  } finally { f.restore(); await runtime.close(); }
});
