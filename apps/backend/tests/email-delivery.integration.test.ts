import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { readCsrmEmailConfig } from "../src/csrm/email/email-config";
import { createEmailSender, detachEmailSender, emailSender } from "../src/csrm/email/email-sender";
import { claimReminderDelivery } from "../src/csrm/reminders/reminder-delivery";
import { runReminders } from "../src/csrm/reminders/reminder-run";
import { grantCacheFor } from "../src/platform/grant-cache";
import type { EmailContext, EmailResult, EmailTransport, ResolvedEmailMessage } from "../src/platform/mailer/contracts";
import { createMailer } from "../src/platform/mailer/service";
import { seedAwaitingExecutiveAssessment, seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 (20-15; D-27, D-28 as amended 2026-11-23; ruling 4 (A); NOTIFY-02 criterion 2): reminder email through the
 * shared mailer. A claimed reminder is sent after its transaction commits, as one plain-text message in the development
 * capture mailbox, worded with the record number, the date and one link; a rolled-back claim sends nothing. A send is
 * claimed by compare-and-set, so two senders send once; a failure records the mailer's closed error name and retries
 * within the bound; at send time a reminder that no longer applies, a recipient who can no longer read it or has no
 * address, and a deployment with no mail configured each record skipped, with the in-app reminder unaffected.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
const DELIVERY = "api::csrm-reminder-delivery.csrm-reminder-delivery";
let counter = 0;

function utcDate(offsetDays: number, from = Date.now()): string {
  return new Date(from + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

function recording(result: (message: ResolvedEmailMessage) => Promise<EmailResult> | EmailResult = () => ({ ok: true, provider: "stub" })) {
  const sent: Array<{ message: ResolvedEmailMessage; context: EmailContext | undefined }> = [];
  const transport: EmailTransport = Object.freeze({
    name: "stub",
    async send(message: ResolvedEmailMessage, context?: EmailContext) {
      sent.push({ message, context });
      return result(message);
    },
  });
  return { sent, mailer: createMailer({ environment: { NODE_ENV: "development" }, transport }) };
}

async function fixture(h: AuthorizationHttpHarness, offsetDays: number) {
  counter += 1;
  return seedReleasedTrackedAssessment(h, { label: `email ${counter}`, treatmentResolveDate: utcDate(offsetDays) });
}

async function deliveriesOn(h: AuthorizationHttpHarness, riskId: string, kind: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend: Core.Strapi) => backend.documents(DELIVERY as never).findMany({
    filters: { kind: { $eq: kind }, risk: { documentId: { $eq: riskId } } } as never,
    populate: { notification: { fields: ["documentId"] }, recipient: { fields: ["documentId", "email"] } } as never,
  } as never) as unknown as Json[]);
}

async function emailOf(h: AuthorizationHttpHarness, userId: string): Promise<string> {
  return h.withBackendFixture(async (backend: Core.Strapi) => {
    const user = await backend.documents("api::idambox-user.idambox-user" as never).findOne({ documentId: userId, fields: ["email"] } as never) as unknown as Json;
    return String(user.email);
  });
}

async function capturedSince(h: AuthorizationHttpHarness, since: number): Promise<Json[]> {
  const dir = h.captureDirectory();
  assert.ok(dir, "NO_CAPTURE_DIRECTORY");
  let names: string[] = [];
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith(".json"));
  } catch {
    return [];
  }
  const files = await Promise.all(names.map(async (name) => JSON.parse(await readFile(path.join(dir, name), "utf8")) as Json));
  return files.filter((file) => file.schemaVersion === 1 && Date.parse(String(file.capturedAt)) >= since);
}

/** Runs `work` with this Strapi's sender detached, so claims stay pending, then puts the capture sender back. */
async function withSenderDetached<T>(h: AuthorizationHttpHarness, work: (backend: Core.Strapi) => Promise<T>): Promise<T> {
  return h.withBackendFixture(async (backend: Core.Strapi) => {
    const capture = detachEmailSender(backend);
    assert.ok(capture, "NO_SENDER_TO_DETACH");
    try {
      return await work(backend);
    } finally {
      createEmailSender(backend, { config: capture.config });
    }
  });
}

test("the harness's sender captures in its own process's mailbox, never the backend's shared .tmp/mail (D-28; ruling 7; BX-14)", async () => {
  const h = await harnessPromise;
  const mode = await h.withBackendFixture(async (backend: Core.Strapi) => emailSender(backend)?.config.mode);
  assert.equal(mode, "capture");
  const dir = h.captureDirectory();
  assert.ok(dir?.endsWith(path.join(".tmp", "mail")), "THE_CAPTURE_DIRECTORY_IS_NOT_THE_DERIVED_ONE");
  const backendRoot = await h.withBackendFixture(async (backend: Core.Strapi) => (backend as unknown as { dirs: { app: { root: string } } }).dirs.app.root);
  assert.notEqual(dir, path.join(backendRoot, ".tmp", "mail"), "THE_HARNESS_SHARES_THE_BACKEND_MAILBOX");
  assert.ok(dir?.includes(`mail-${process.pid}`), "THE_MAILBOX_IS_NOT_THIS_PROCESS'S_OWN");
});

test("a treatment due in five days is one plain-text email in the capture mailbox, after commit, with the number, the date and one link, and nothing else of the risk (D-27, D-28)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 5);
  const since = Date.now();
  await h.withBackendFixture((backend: Core.Strapi) => runReminders(backend, { now: new Date(), trigger: "test" }));
  await h.emailSenderDrain();
  const to = await emailOf(h, f.treatmentOwner);
  const mine = (await capturedSince(h, since)).filter((file) => file.to === to && String(file.text).includes("my-risks"));
  const forRisk = mine.filter((file) => String(file.text).includes(`/app/my-risks/${f.treatRiskId}#treatment`));
  assert.equal(forRisk.length, 1, "NOT_EXACTLY_ONE_EMAIL");
  const [email] = forRisk;
  const risk = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-risk.csrm-risk" as never).findOne({ documentId: f.treatRiskId } as never) as unknown as Json);
  const shown = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${utcDate(5)}T00:00:00Z`));
  assert.equal(email.subject, `CSRM: treatment due ${shown} - ${String(risk.riskNumber)}`);
  assert.equal(email.application, "csrm");
  assert.equal(email.html, "");
  assert.ok(String(email.text).includes(`Risk: ${String(risk.riskNumber)}`), "NO_RECORD_LINE");
  assert.ok(String(email.text).includes(`http://127.0.0.1:3000/app/my-risks/${f.treatRiskId}#treatment`), "NO_LINK");
  // 20-review BX-16 (D-28): nothing of the risk, its request or its assessment, and no person's name, in the subject or the text.
  const request = await h.getRequest(f.requestId) as Json;
  const assessment = await h.getAssessment(f.assessmentId) as Json;
  const recordFacts = [risk.riskStatement, risk.treatmentPlan, risk.residualRating, request.title, assessment.summary, assessment.overallRiskRationale];
  assert.ok([request.title, assessment.summary].every((value) => typeof value === "string" && value.length > 3), "THE_REQUEST_AND_ASSESSMENT_FACTS_WERE_NOT_READ");
  for (const forbidden of recordFacts.filter((value): value is string => typeof value === "string" && value.length > 3)) {
    assert.ok(!String(email.text).includes(forbidden) && !String(email.subject).includes(forbidden), `A_FORBIDDEN_VALUE_IN_THE_EMAIL:${forbidden.slice(0, 20)}`);
  }
  const names = await h.withBackendFixture(async (backend: Core.Strapi) => Promise.all(Object.values(h.users).map(async (userId) => {
    const user = await backend.documents("api::idambox-user.idambox-user" as never).findOne({ documentId: userId, fields: ["displayName"] } as never) as unknown as Json | null;
    return typeof user?.displayName === "string" ? user.displayName : null;
  })));
  const people = names.filter((name): name is string => name !== null && name.length > 2);
  assert.ok(people.includes("Risk Owner") && people.includes("Executive Approver"), `THE_HARNESS_NAMES_WERE_NOT_READ:${people.join(",")}`);
  for (const name of [...people, "Jane", "Bob", "Doe"]) {
    assert.ok(!String(email.text).includes(name) && !String(email.subject).includes(name), `A_NAME_IN_THE_EMAIL:${name}`);
  }
  const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
  assert.equal(delivery.emailStatus, "sent");
  assert.ok(delivery.emailSentAt, "NO_SENT_TIME");
});

/*
 * 20-review BX-08 (D-27): email goes out after the commit, never inside the transaction. Inside a transaction that then
 * commits, the claimed reminder has no send in flight (the sender is idle); after the commit it is sent, once.
 */
test("BX-08: a claimed reminder is not sent while its transaction is open, and is sent once after it commits (D-27)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 4);
  const mailer = recording();
  await withSenderDetached(h, async (backend) => {
    const config = readCsrmEmailConfig({ NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://127.0.0.1:3000" }, { developmentIdentity: true, appRoot: "/unused" });
    const sender = createEmailSender(backend, { config, mailer: mailer.mailer });
    const { evaluateRiskReminders } = await import("../src/csrm/reminders/reminder-run");
    let idleInside: boolean | null = null;
    await backend.db.transaction(async () => {
      assert.ok(await evaluateRiskReminders(backend, { riskDocumentId: f.treatRiskId, now: new Date() }) >= 1, "NOTHING_CLAIMED");
      // A send started inside the transaction would still be in flight here (on SQLite it waits for the one connection).
      idleInside = await Promise.race([sender.drain().then(() => true), new Promise<boolean>((resolve) => { setTimeout(() => resolve(false), 200); })]);
    });
    await sender.drain();
    detachEmailSender(backend);
    assert.equal(idleInside, true, "A_SEND_WAS_STARTED_INSIDE_THE_TRANSACTION");
  });
  const to = await emailOf(h, f.treatmentOwner);
  assert.equal(mailer.sent.filter((sent) => sent.message.to === to && sent.message.text.includes(f.treatRiskId)).length, 1, "NOT_SENT_ONCE_AFTER_COMMIT");
  const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
  assert.equal(delivery.emailStatus, "sent", "NOT_RECORDED_SENT");
});

/*
 * 20-review BT-12: the send-time readability check reads the one notification by the list's own rule, never every
 * notification the recipient can read: it answers as the list does, for a reader and for anyone else.
 */
test("BT-12: the send-time readability check reads one notification, by the notification list's own rule", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 5);
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    detachEmailSender(backend);
  });
  const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
  const notificationId = String((delivery.notification as Json).documentId);
  const repository = await import("../src/api/csrm-notification/services/notification-repository") as unknown as {
    readableNotifications: (db: unknown, scope: Json) => Promise<string[]>;
    isNotificationReadable?: (db: unknown, scope: Json, notificationDocumentId: string) => Promise<boolean>;
  };
  assert.equal(typeof repository.isNotificationReadable, "function", "NO_ONE_NOTIFICATION_READ");
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    const db = (backend.db as unknown as { connection: unknown }).connection;
    const asOf = new Date();
    for (const [label, recipientDocumentId] of [["OWNER", f.treatmentOwner], ["MAYA", h.users.otherRequestor]] as const) {
      const scope = { recipientDocumentId, analystKinds: [], asOf };
      const listed = (await repository.readableNotifications(db, scope)).includes(notificationId);
      assert.equal(await repository.isNotificationReadable!(db, scope, notificationId), listed, `NOT_THE_LIST_RULE_${label}`);
      assert.equal(listed, label === "OWNER", `FIXTURE_${label}`);
    }
    assert.equal(await repository.isNotificationReadable!(db, { recipientDocumentId: f.treatmentOwner, analystKinds: [], asOf }, "no-such-notification"), false, "A_MISSING_NOTIFICATION_READS");
  });
  const source = await readFile(path.resolve(__dirname, "../../..", "src/csrm/email/email-sender.ts"), "utf8");
  assert.ok(!/readableNotifications\(/.test(source), "THE_SENDER_READS_EVERY_READABLE_NOTIFICATION");
});

test("a transaction that fails after its claim sends nothing (D-27: no send before commit)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 4);
  const since = Date.now();
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    const { evaluateRiskReminders } = await import("../src/csrm/reminders/reminder-run");
    await assert.rejects(backend.db.transaction(async () => {
      assert.ok(await evaluateRiskReminders(backend, { riskDocumentId: f.treatRiskId, now: new Date() }) >= 1, "NOTHING_CLAIMED");
      throw new Error("ROLLED_BACK");
    }), /ROLLED_BACK/);
  });
  await h.emailSenderDrain();
  const to = await emailOf(h, f.treatmentOwner);
  assert.deepEqual((await capturedSince(h, since)).filter((file) => file.to === to && String(file.text).includes(f.treatRiskId)), [], "A_ROLLED_BACK_CLAIM_WAS_SENT");
  assert.deepEqual(await deliveriesOn(h, f.treatRiskId, "treatment-due-soon"), [], "A_ROLLED_BACK_CLAIM_STAYED");
});

test("a failed send records the mailer's closed error, keeps the in-app reminder, logs no address, retries within three attempts and the lease, then stops (D-27)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 3);
  const to = await emailOf(h, f.treatmentOwner);
  const failing = recording(() => ({ ok: false, provider: "stub", errorName: "MAIL_PROVIDER_FAILED" }));
  const logged: string[] = [];
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const log = backend.log as unknown as Record<string, (...args: unknown[]) => unknown>;
    const originals = Object.fromEntries(["info", "warn", "error"].map((level) => [level, log[level]]));
    for (const level of Object.keys(originals)) log[level] = (...args: unknown[]) => { logged.push(args.map(String).join(" ")); };
    try {
      const sender = createEmailSender(backend, { config: readCsrmEmailConfig({ NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://127.0.0.1:3000" }, { developmentIdentity: true, appRoot: "/unused" }), mailer: failing.mailer });
      const base = Date.now();
      const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
      await sender.flush([String(delivery.documentId)], new Date(base));
      let [after1] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
      // 20-review BT-14 (record 2, "Delivery and Idempotency"): a failure leaves the row pending until the third attempt.
      assert.equal(after1.emailStatus, "pending", "A_FIRST_FAILURE_IS_NOT_PENDING");
      assert.equal(after1.emailErrorCode, "MAIL_PROVIDER_FAILED");
      assert.equal(after1.emailAttempts, 1);
      await sender.flushPending(new Date(base + 60_000));
      [after1] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
      assert.equal(after1.emailAttempts, 1, "RETRIED_INSIDE_THE_LEASE");
      await sender.flushPending(new Date(base + 16 * 60_000));
      [after1] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
      assert.deepEqual([after1.emailStatus, after1.emailAttempts], ["pending", 2], "A_SECOND_FAILURE_IS_NOT_PENDING");
      await sender.flushPending(new Date(base + 32 * 60_000));
      await sender.flushPending(new Date(base + 48 * 60_000));
      [after1] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
      assert.equal(after1.emailAttempts, 3, "NOT_BOUNDED_AT_THREE");
      assert.equal(after1.emailStatus, "failed");
      assert.equal(failing.sent.filter((sent) => sent.message.to === to && sent.message.text.includes(f.treatRiskId)).length, 3, "NOT_THREE_TRIES");
    } finally {
      for (const [level, original] of Object.entries(originals)) log[level] = original;
      detachEmailSender(backend);
    }
  });
  assert.ok(logged.every((line) => !line.includes(to)), "AN_ADDRESS_WAS_LOGGED");
  const told = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-notification.csrm-notification" as never).findMany({
    filters: { kind: { $eq: "treatment-due-soon" }, risk: { documentId: { $eq: f.treatRiskId } } } as never,
  } as never) as unknown as Json[]);
  assert.equal(told.length, 1, "THE_IN_APP_REMINDER_WENT_WITH_THE_EMAIL");
});

test("a throwing transport is MAIL_PROVIDER_FAILED with no address logged, and a failure with no error name is SEND_FAILED (D-27)", async () => {
  const h = await harnessPromise;
  const a = await fixture(h, 2);
  const b = await fixture(h, 2);
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const config = readCsrmEmailConfig({ NODE_ENV: "development" }, { developmentIdentity: true, appRoot: "/unused" });
    const throwing = recording((message) => { throw new Error(`refused ${message.to} user@example.test`); });
    const [da] = await deliveriesOn(h, a.treatRiskId, "treatment-due-soon");
    await createEmailSender(backend, { config, mailer: throwing.mailer }).flush([String(da.documentId)]);
    const [ra] = await deliveriesOn(h, a.treatRiskId, "treatment-due-soon");
    assert.equal(ra.emailStatus, "pending", "A_FIRST_THROW_IS_NOT_PENDING");
    assert.equal(ra.emailErrorCode, "MAIL_PROVIDER_FAILED");
    const nameless = { send: async () => ({ ok: false, provider: "stub" as const }) };
    const [db] = await deliveriesOn(h, b.treatRiskId, "treatment-due-soon");
    await createEmailSender(backend, { config, mailer: nameless as never }).flush([String(db.documentId)]);
    const [rb] = await deliveriesOn(h, b.treatRiskId, "treatment-due-soon");
    assert.equal(rb.emailStatus, "pending", "A_FIRST_NAMELESS_FAILURE_IS_NOT_PENDING");
    assert.equal(rb.emailErrorCode, "SEND_FAILED");
    detachEmailSender(backend);
  });
});

test("two senders flushing the same delivery at once send it once (D-27: the compare-and-set claim)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 6);
  const one = recording();
  const two = recording();
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const config = readCsrmEmailConfig({ NODE_ENV: "development" }, { developmentIdentity: true, appRoot: "/unused" });
    const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
    const first = createEmailSender(backend, { config, mailer: one.mailer });
    const second = createEmailSender(backend, { config, mailer: two.mailer });
    await Promise.all([first.flush([String(delivery.documentId)]), second.flush([String(delivery.documentId)])]);
    detachEmailSender(backend);
  });
  const to = await emailOf(h, f.treatmentOwner);
  assert.equal([...one.sent, ...two.sent].filter((sent) => sent.message.to === to && sent.message.text.includes(f.treatRiskId)).length, 1, "SENT_TWICE");
  const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
  assert.equal(delivery.emailStatus, "sent");
  assert.equal(delivery.emailAttempts, 1);
});

test("at send time: a completed treatment is superseded, an owner who lost the part is not-readable, a recipient with no address is no-address (D-25, D-27)", async () => {
  const h = await harnessPromise;
  const done = await fixture(h, 3);
  const moved = await fixture(h, 3);
  const bare = await fixture(h, 3);
  const mailer = recording();
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const risks = backend.documents("api::csrm-risk.csrm-risk" as never) as unknown as { update: (q: Json) => Promise<unknown> };
    await risks.update({ documentId: done.treatRiskId, data: { treatmentProgress: "Complete", treatmentStatus: "Complete" } });
    await risks.update({ documentId: moved.treatRiskId, data: { treatmentOwner: moved.executiveApprover } });
    const address = await emailOf(h, bare.treatmentOwner);
    const users = () => (backend.db as unknown as { connection: (table: string) => { where: (c: string, v: unknown) => { update: (row: Json) => Promise<unknown> } } }).connection("idambox_users");
    const config = readCsrmEmailConfig({ NODE_ENV: "development" }, { developmentIdentity: true, appRoot: "/unused" });
    const sender = createEmailSender(backend, { config, mailer: mailer.mailer });
    const id = async (riskId: string) => String((await deliveriesOn(h, riskId, "treatment-due-soon"))[0].documentId);
    await sender.flush([await id(done.treatRiskId), await id(moved.treatRiskId)]);
    await users().where("document_id", bare.treatmentOwner).update({ email: "" });
    try {
      await sender.flush([await id(bare.treatRiskId)]);
    } finally {
      await users().where("document_id", bare.treatmentOwner).update({ email: address });
    }
    detachEmailSender(backend);
  });
  const reason = async (riskId: string) => (await deliveriesOn(h, riskId, "treatment-due-soon"))[0];
  assert.deepEqual([(await reason(done.treatRiskId)).emailStatus, (await reason(done.treatRiskId)).emailSkipReason], ["skipped", "superseded"]);
  assert.deepEqual([(await reason(moved.treatRiskId)).emailStatus, (await reason(moved.treatRiskId)).emailSkipReason], ["skipped", "not-readable"]);
  assert.deepEqual([(await reason(bare.treatRiskId)).emailStatus, (await reason(bare.treatRiskId)).emailSkipReason], ["skipped", "no-address"]);
  assert.equal(mailer.sent.length, 0, "A_SKIPPED_DELIVERY_WAS_SENT");
});

test("fails closed: mode none builds no mailer and records not-configured, with the in-app reminder kept, in production and for a stub inside the double key without the development identity (D-28; RC2-B1)", async () => {
  const h = await harnessPromise;
  const production = await fixture(h, 3);
  const doubleKey = await fixture(h, 3);
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const cases: Array<[string, Json]> = [
      [production.treatRiskId, { NODE_ENV: "production" }],
      [doubleKey.treatRiskId, { NODE_ENV: "development", CSRM_ENVIRONMENT: "development", IDAMBOX_MAIL_PROVIDER: "stub" }],
    ];
    for (const [riskId, env] of cases) {
      const config = readCsrmEmailConfig(env as never, { developmentIdentity: false, appRoot: "/unused" });
      assert.equal(config.mode, "none");
      const [delivery] = await deliveriesOn(h, riskId, "treatment-due-soon");
      await createEmailSender(backend, { config }).flush([String(delivery.documentId)]);
    }
    detachEmailSender(backend);
  });
  for (const riskId of [production.treatRiskId, doubleKey.treatRiskId]) {
    const [delivery] = await deliveriesOn(h, riskId, "treatment-due-soon");
    assert.deepEqual([delivery.emailStatus, delivery.emailSkipReason], ["skipped", "not-configured"], riskId);
    assert.ok(delivery.notification, "THE_IN_APP_REMINDER_IS_GONE");
  }
});

/*
 * 20-review (the Phase 20 gate's lms-grant-revocation failure): a send is background work, so its send-time readability
 * check admits the recipient fresh, through a reader with its own grant cache. It never fills, and so never evicts
 * from, this instance's request-path cache (ADR 0007), whose entries the start-up run's sends had been leaving behind.
 */
test("20-review: a send's readability check admits the recipient fresh and leaves this instance's request grant cache untouched", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 5);
  const mailer = recording();
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
    const config = readCsrmEmailConfig({ NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://127.0.0.1:3000" }, { developmentIdentity: true, appRoot: "/unused" });
    const cache = grantCacheFor(backend);
    cache.clear();
    const sender = createEmailSender(backend, { config, mailer: mailer.mailer });
    await sender.flush([String(delivery.documentId)]);
    await sender.drain();
    detachEmailSender(backend);
    assert.equal(cache.size, 0, "A_SEND_FILLED_THE_REQUEST_GRANT_CACHE");
  });
  const to = await emailOf(h, f.treatmentOwner);
  assert.equal(mailer.sent.filter((sent) => sent.message.to === to && sent.message.text.includes(f.treatRiskId)).length, 1, "THE_READABLE_REMINDER_WAS_NOT_SENT");
  const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
  assert.deepEqual([delivery.emailStatus, delivery.emailAttempts], ["sent", 1]);
  assert.ok(delivery.emailSentAt, "NO_SENT_TIME");
});

type QueryEmitter = {
  on: (event: "query", listener: (query: { sql?: unknown }) => void) => unknown;
  removeListener: (event: "query", listener: (query: { sql?: unknown }) => void) => unknown;
  client: { pool: { numUsed: () => number; numPendingAcquires: () => number } };
};

/*
 * 20-review (the same failure's teardown): destroy() waits on drain(), and Strapi destroys the database straight after,
 * so nothing a send started may still be querying when drain() resolves. A settlement written through the Document
 * Service left Strapi's post-commit entry event behind it (a deep-populate read of the delivery that Strapi never
 * awaits); the destroy aborted that read, and its unhandled `aborted` ended the test process.
 */
test("20-review: once drain() resolves nothing a send started still queries the database, because destroy() follows it at once", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 5);
  const mailer = recording();
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
    const config = readCsrmEmailConfig({ NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://127.0.0.1:3000" }, { developmentIdentity: true, appRoot: "/unused" });
    const knex = (backend.db as unknown as { connection: QueryEmitter }).connection;
    let drained = false;
    const late: string[] = [];
    const onQuery = (query: { sql?: unknown }) => {
      if (drained && String(query.sql).includes("csrm_reminder_deliveries")) late.push(String(query.sql));
    };
    knex.on("query", onQuery);
    try {
      const sender = createEmailSender(backend, { config, mailer: mailer.mailer });
      const sent = sender.flush([String(delivery.documentId)]);
      await sender.drain().then(() => { drained = true; });
      const busy = { used: knex.client.pool.numUsed(), pendingAcquires: knex.client.pool.numPendingAcquires() };
      await sent;
      await new Promise((resolve) => { setTimeout(resolve, 200); });
      assert.deepEqual(late, [], "A_SEND_LEFT_A_QUERY_RUNNING_AFTER_DRAIN");
      assert.deepEqual(busy, { used: 0, pendingAcquires: 0 }, "THE_DATABASE_WAS_STILL_IN_USE_WHEN_DRAIN_RESOLVED");
    } finally {
      knex.removeListener("query", onQuery);
      detachEmailSender(backend);
    }
  });
  const [delivery] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
  assert.deepEqual([delivery.emailStatus, delivery.emailAttempts], ["sent", 1], "THE_SETTLEMENT_WAS_NOT_RECORDED");
  assert.ok(delivery.emailSentAt, "NO_SENT_TIME");
});

const RAW_DELIVERY_COLUMNS = ["id", "document_id", "reminder_key", "kind", "period_key", "published_at", "locale", "created_at", "updated_at", "email_status", "email_attempts"];

type DeliveryRowQuery = PromiseLike<Json[]> & {
  select: (...columns: string[]) => DeliveryRowQuery;
  where: (column: string, value: unknown) => DeliveryRowQuery;
  whereNull: (column: string) => DeliveryRowQuery;
  groupBy: (column: string) => DeliveryRowQuery;
  havingRaw: (sql: string) => DeliveryRowQuery;
};

type DeliveryDocuments = {
  findOne: (query: Json) => Promise<Json | null>;
  findMany: (query: Json) => Promise<Json[]>;
  count: (query: Json) => Promise<number>;
};

function deliveryRows(backend: Core.Strapi): DeliveryRowQuery {
  return (backend.db as unknown as { connection: (table: string) => DeliveryRowQuery }).connection("csrm_reminder_deliveries");
}

function instant(value: unknown): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  return /^\d+$/.test(String(value)) ? Number(value) : Date.parse(String(value));
}

/*
 * 20-review (the settlement through the Query Engine, baae9dd5): record() settles a delivery with
 * strapi.db.query(...).update rather than the Document Service. The row it leaves is the row the claim and the Document
 * Service's link wrote: the same documentId, unique and never null, the same publishedAt and locale (the type is not
 * draft-and-publish and not localized), with updatedAt moved on. Every reader still finds it: the pending-retry flush,
 * the Document Service by documentId and by its filters with populate, a count, and the claim's ON CONFLICT
 * (reminder_key), which refuses a second claim.
 */
test("20-review: a delivery the Query Engine settles keeps the documentId, publishedAt and locale the Document Service wrote, and every reader still finds it", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, 5);
  const failing = recording(() => ({ ok: false, provider: "stub", errorName: "MAIL_PROVIDER_FAILED" }));
  const succeeding = recording();
  const pause = () => new Promise((resolve) => { setTimeout(resolve, 5); });
  await withSenderDetached(h, async (backend) => {
    await runReminders(backend, { now: new Date(), trigger: "test" });
    const [claimed] = await deliveriesOn(h, f.treatRiskId, "treatment-due-soon");
    const documentId = String(claimed.documentId);
    const notificationId = String((claimed.notification as Json | null)?.documentId);
    const recipientId = String((claimed.recipient as Json | null)?.documentId);
    assert.ok(claimed.notification && claimed.recipient, "THE_CLAIM_WAS_NOT_LINKED");
    const raw = async (label: string) => {
      const rows = await deliveryRows(backend).select(...RAW_DELIVERY_COLUMNS).where("document_id", documentId);
      assert.equal(rows.length, 1, `${label}_NOT_ONE_ROW_FOR_THE_DOCUMENT_ID`);
      return rows[0];
    };
    const before = await raw("CLAIMED");
    assert.deepEqual([before.email_status, before.email_attempts], ["pending", 0], "THE_FIXTURE_IS_NOT_AN_UNSENT_CLAIM");
    assert.ok(before.published_at !== null && before.published_at !== undefined, "THE_CLAIM_HAS_NO_PUBLISHED_AT");

    // A failed send settles pending (through record()); the pending-retry flush then finds it and settles it sent.
    const config = readCsrmEmailConfig({ NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://127.0.0.1:3000" }, { developmentIdentity: true, appRoot: "/unused" });
    const base = Date.now();
    await pause();
    const first = createEmailSender(backend, { config, mailer: failing.mailer });
    await first.flush([documentId], new Date(base));
    await first.drain();
    const pending = await raw("PENDING");
    await pause();
    const retry = createEmailSender(backend, { config, mailer: succeeding.mailer });
    await retry.flushPending(new Date(base + 16 * 60_000));
    await retry.drain();
    const sent = await raw("SENT");
    detachEmailSender(backend);

    assert.deepEqual([pending.email_status, pending.email_attempts], ["pending", 1], "THE_FAILURE_DID_NOT_SETTLE_PENDING");
    assert.deepEqual([sent.email_status, sent.email_attempts], ["sent", 2], "THE_PENDING_RETRY_FLUSH_DID_NOT_FIND_THE_SETTLED_ROW");
    for (const [label, after] of [["PENDING", pending], ["SENT", sent]] as const) {
      for (const column of ["id", "document_id", "reminder_key", "kind", "period_key", "published_at", "locale", "created_at"]) {
        assert.equal(after[column], before[column], `${label}_${column.toUpperCase()}_CHANGED`);
      }
      assert.equal(typeof after.updated_at, typeof before.updated_at, `${label}_UPDATED_AT_CHANGED_FORM`);
    }
    assert.ok(instant(pending.updated_at) > instant(before.updated_at), "THE_FIRST_SETTLEMENT_DID_NOT_MOVE_UPDATED_AT");
    assert.ok(instant(sent.updated_at) > instant(pending.updated_at), "THE_SECOND_SETTLEMENT_DID_NOT_MOVE_UPDATED_AT");

    // documentId: never null and never shared, across the whole table.
    assert.deepEqual(await deliveryRows(backend).select("id").whereNull("document_id"), [], "A_DELIVERY_WITHOUT_A_DOCUMENT_ID");
    assert.deepEqual(await deliveryRows(backend).select("document_id").groupBy("document_id").havingRaw("count(*) > 1"), [], "A_DOCUMENT_ID_ON_TWO_DELIVERIES");

    // The Document Service: by documentId, by its filters with populate, and in a count.
    const documents = backend.documents(DELIVERY as never) as unknown as DeliveryDocuments;
    const one = await documents.findOne({ documentId, populate: { notification: { fields: ["documentId"] }, recipient: { fields: ["documentId"] } } });
    assert.deepEqual([one?.id, one?.documentId, one?.emailStatus], [before.id, documentId, "sent"], "THE_DOCUMENT_SERVICE_DOES_NOT_FIND_IT_BY_DOCUMENT_ID");
    assert.equal(instant(one?.publishedAt), instant(before.published_at), "THE_DOCUMENT_SERVICE_READS_ANOTHER_PUBLISHED_AT");
    assert.deepEqual([(one?.notification as Json | null)?.documentId, (one?.recipient as Json | null)?.documentId], [notificationId, recipientId], "THE_RELATIONS_ARE_LOST");
    const found = await documents.findMany({
      filters: { kind: { $eq: "treatment-due-soon" }, emailStatus: { $eq: "sent" }, risk: { documentId: { $eq: f.treatRiskId } } },
      populate: { notification: { fields: ["documentId"] }, recipient: { fields: ["documentId"] } },
    });
    assert.deepEqual(found.map((delivery) => [delivery.documentId, (delivery.notification as Json | null)?.documentId, (delivery.recipient as Json | null)?.documentId]), [[documentId, notificationId, recipientId]], "THE_DOCUMENT_SERVICE_DOES_NOT_FIND_IT_BY_ITS_FILTERS");
    assert.equal(await documents.count({ filters: { documentId: { $eq: documentId }, emailStatus: { $eq: "sent" } } }), 1, "THE_COUNT_DOES_NOT_FIND_IT");

    // The claim's dedupe: ON CONFLICT (reminder_key) still refuses a second claim of the settled reminder.
    const again = await backend.db.transaction(async ({ trx }) => claimReminderDelivery(backend, trx, {
      reminderKey: String(before.reminder_key), kind: String(before.kind), periodKey: String(before.period_key), email: true,
    }));
    assert.equal(again, null, "A_SETTLED_REMINDER_WAS_CLAIMED_AGAIN");
    assert.equal((await deliveryRows(backend).select("id").where("reminder_key", before.reminder_key)).length, 1, "A_SECOND_ROW_FOR_THE_REMINDER_KEY");
  });
  const to = await emailOf(h, f.treatmentOwner);
  const mine = (sent: typeof failing.sent) => sent.filter((entry) => entry.message.to === to && entry.message.text.includes(f.treatRiskId)).length;
  assert.deepEqual([mine(failing.sent), mine(succeeding.sent)], [1, 1], "NOT_ONE_FAILED_SEND_AND_ONE_RETRY");
});

/*
 * The v2.0 milestone audit (W5; D-08 and D-17's analyst-participant exception): a decision waits before release, when the
 * participant page reads as missing to a human Security Analyst, so their email opens the analyst page, as the in-app
 * reminder does. Anyone else's still opens the participant page. Last in the file: it runs the reminders nine days ahead.
 */
test("W5: a decision-waiting email opens the analyst page for a human Security Analyst, and the participant page for anyone else", async () => {
  const h = await harnessPromise;
  const plain = await seedAwaitingExecutiveAssessment(h, { label: "email plain" });
  const asAnalyst = await seedAwaitingExecutiveAssessment(h, { label: "email sam" });
  await h.updateFixtureDocument("api::csrm-risk.csrm-risk", asAnalyst.riskId, { executiveApprover: h.users.secondAnalyst });
  const since = Date.now();
  await h.withBackendFixture((backend: Core.Strapi) => runReminders(backend, { now: new Date(Date.now() + 9 * 86_400_000), trigger: "test" }));
  await h.emailSenderDrain();
  const emails = await capturedSince(h, since);
  const linkTo = async (userId: string, assessmentId: string) => {
    const to = await emailOf(h, userId);
    const mine = emails.filter((file) => file.to === to && String(file.text).includes(assessmentId));
    assert.equal(mine.length, 1, `NOT_EXACTLY_ONE_DECISION_EMAIL_${userId}`);
    return /http:\/\/127\.0\.0\.1:3000(\/\S+)/u.exec(String(mine[0].text))?.[1];
  };
  assert.equal(await linkTo(h.users.executiveApprover, plain.assessmentId), `/app/assessments/${plain.assessmentId}#your-decisions`, "PARTICIPANT_LINK");
  assert.equal(await linkTo(h.users.secondAnalyst, asAnalyst.assessmentId), `/app/review/assessments/${asAnalyst.assessmentId}#your-decisions`, "ANALYST_LINK");
});
