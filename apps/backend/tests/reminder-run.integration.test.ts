import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { runReminders } from "../src/csrm/reminders/reminder-run";
import { seedAwaitingExecutiveAssessment, seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 (20-14; D-08, D-25 to D-27; NOTIFY-02): the reminder run over a released, tracked risk. A treatment in its
 * lead tells its owner once per resolve date; an overdue one writes the server's Overdue status first (a scheduled-run
 * status-derived row with no actor), then tells its owner and escalates to the risk owner and the assigned analyst; a
 * second run writes nothing twice.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
let counter = 0;

function utcDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

async function run(h: AuthorizationHttpHarness) {
  return h.withBackendFixture((backend: Core.Strapi) => runReminders(backend, { now: new Date(), trigger: "test" }));
}

async function setRisk(h: AuthorizationHttpHarness, riskId: string, data: Json): Promise<void> {
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    await (backend.documents("api::csrm-risk.csrm-risk" as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({ documentId: riskId, data });
  });
}

async function remindersFor(h: AuthorizationHttpHarness, riskId: string, kind: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-notification.csrm-notification" as never).findMany({
    filters: { kind: { $eq: kind }, risk: { documentId: { $eq: riskId } } } as never,
    populate: { recipient: { fields: ["documentId"] } } as never,
  } as never) as unknown as Json[]);
}

test("a treatment in its lead tells its owner once, and a second run writes nothing twice (Phase 20 D-25 to D-27)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders lead ${counter}`, treatmentResolveDate: utcDate(3) });
  await run(h);
  const due = await remindersFor(h, f.treatRiskId, "treatment-due-soon");
  assert.equal(due.length, 1, "DUE_SOON_NOT_ONCE");
  assert.equal((due[0].recipient as Json).documentId, f.treatmentOwner, "DUE_SOON_NOT_THE_OWNER");
  const again = await run(h);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-due-soon")).length, 1, "DUE_SOON_WRITTEN_TWICE");
  assert.equal(again.failures, 0, "RUN_FAILED_A_SUBJECT");
  const deliveries = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-reminder-delivery.csrm-reminder-delivery" as never).findMany({
    filters: { kind: { $eq: "treatment-due-soon" }, risk: { documentId: { $eq: f.treatRiskId } } } as never,
  } as never) as unknown as Json[]);
  assert.equal(deliveries.length, 1, "DELIVERY_NOT_ONE_CLAIM");
});

test("an overdue treatment writes Overdue with a scheduled-run row first, then tells its owner and escalates (Phase 20 D-08, D-25)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders overdue ${counter}`, treatmentResolveDate: utcDate(10) });
  await setRisk(h, f.treatRiskId, { treatmentResolveDate: utcDate(-2), treatmentProgress: "In Progress", treatmentStatus: "In Progress" });
  const result = await run(h);
  assert.ok(result.statusesWritten >= 1, "STATUS_NOT_WRITTEN");
  const risk = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-risk.csrm-risk" as never).findOne({ documentId: f.treatRiskId } as never) as unknown as Json);
  assert.equal(risk.treatmentStatus, "Overdue", "STATUS_NOT_OVERDUE");
  const rows = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-risk-history-event.csrm-risk-history-event" as never).findMany({
    filters: { kind: { $eq: "status-derived" }, risk: { documentId: { $eq: f.treatRiskId } }, sourceKind: { $eq: "scheduled-run" } } as never,
    populate: { actor: { fields: ["documentId"] } } as never,
  } as never) as unknown as Json[]);
  assert.equal(rows.length, 1, "STATUS_ROW_NOT_ONE");
  assert.equal(rows[0].actor ?? null, null, "STATUS_ROW_HAS_AN_ACTOR");
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 1, "OVERDUE_NOT_TOLD");
  const escalated = (await remindersFor(h, f.treatRiskId, "treatment-overdue-escalated")).map((row) => (row.recipient as Json).documentId).sort();
  assert.ok(escalated.includes(f.riskOwner), "ESCALATION_NOT_TO_THE_RISK_OWNER");
  await run(h);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 1, "OVERDUE_WRITTEN_TWICE");
});

async function notificationsOn(h: AuthorizationHttpHarness, filters: Json): Promise<Json[]> {
  return h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-notification.csrm-notification" as never).findMany({
    filters: filters as never,
    populate: { recipient: { fields: ["documentId"] } } as never,
  } as never) as unknown as Json[]);
}

const recipientsOf = (rows: readonly Json[]) => rows.map((row) => (row.recipient as Json).documentId).sort();

/*
 * 20-review BT-07 (D-17, D-25): the run reminds the reviewer the act would admit. A Moderate acceptance whose risk owner is
 * inactive is reviewed by its eligible executive approver, so the approver is reminded and the inactive owner never is.
 */
test("BT-07: a Moderate acceptance whose risk owner is inactive reminds its eligible executive approver, never the inactive owner (D-17, D-25)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders reviewer ${counter}` });
  const inactive = await h.createUserFixture({
    email: `inactive.owner.${counter}@idambox.test`, username: `inactive-owner-${counter}`, displayName: `Inactive Owner ${counter}`, accountStatus: "inactive",
  });
  await setRisk(h, f.acceptRiskId, { treatmentAction: "Accept", riskOwner: inactive, executiveApprover: f.executiveApprover, decisionReviewDate: utcDate(3), decisionReviewOutcome: null });
  await run(h);
  const due = await remindersFor(h, f.acceptRiskId, "decision-review-due");
  assert.deepEqual(recipientsOf(due), [f.executiveApprover], "REVIEW_REMINDER_NOT_TO_THE_ELIGIBLE_APPROVER");
  assert.equal(due[0].recipientPart, "executive-approver", "REVIEW_REMINDER_PART");
  const claimed = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-reminder-delivery.csrm-reminder-delivery" as never).findMany({
    filters: { kind: { $eq: "decision-review-due" }, reminderKey: { $contains: inactive } } as never,
  } as never) as unknown as Json[]);
  assert.deepEqual(claimed, [], "A_REMINDER_WAS_CLAIMED_FOR_THE_INACTIVE_OWNER");
});

/*
 * 20-review BT-08 (D-25; record 2): the assigned analyst falls back to the releasing analyst (approvedBy) while they are an
 * eligible human Security Analyst, so a request with no assignee still gets its assessment review reminder.
 */
test("BT-08: an assessment whose request has no assignee reminds its releasing analyst of its review (D-25)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders fallback ${counter}` });
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", f.requestId, { assignedAnalyst: null });
  await h.updateFixtureDocument("api::csrm-assessment.csrm-assessment", f.assessmentId, { nextReviewDate: utcDate(3) });
  await run(h);
  const due = await notificationsOn(h, { kind: { $eq: "assessment-review-due" }, assessment: { documentId: { $eq: f.assessmentId } } });
  assert.deepEqual(recipientsOf(due), [h.users.analyst], "ASSESSMENT_REVIEW_NOT_TO_THE_RELEASING_ANALYST");
});

/*
 * 20-review BT-13 (record 2, "The Run"): each subject re-derives its reminders under the locks, the request's and then the
 * risk's, in one transaction, so an act that moves the date cannot commit between the run's read and its claim.
 */
test("BT-13: the run re-derives a risk's reminders under the request lock and then the risk's row lock (record 2)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders locks ${counter}`, treatmentResolveDate: utcDate(3) });
  await run(h);
  // The status is settled by the first run, so the second takes no status lock: any lock on the risk is the reminder step's.
  const { locks } = await h.recordRowLocks(() => run(h));
  const riskLock = locks.findIndex((lock) => lock.uid === "api::csrm-risk.csrm-risk" && lock.documentId === f.treatRiskId);
  assert.ok(riskLock >= 0, `NO_RISK_LOCK ${JSON.stringify(locks.slice(0, 10))}`);
  const requestLock = locks.findIndex((lock) => lock.uid === "api::csrm-assessment-request.csrm-assessment-request" && lock.documentId === f.requestId);
  assert.ok(requestLock >= 0 && requestLock < riskLock, "THE_REQUEST_IS_NOT_LOCKED_FIRST");
  assert.equal(locks[requestLock].transaction, locks[riskLock].transaction, "THE_LOCKS_ARE_NOT_ONE_TRANSACTION");
});

/*
 * 20-review BT-19: a risk the SQL takes as released (approved, dated, with an approver) but whose request is no longer in
 * a released status is not released for the run's acts either; the run passes it by and counts no failure.
 */
test("BT-19: a risk whose request has left a released status is passed by, never counted as a failure, run after run", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders unreleased ${counter}`, treatmentResolveDate: utcDate(90) });
  await setRisk(h, f.treatRiskId, { treatmentStatus: "Overdue" });
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", f.requestId, { requestStatus: "under-review" });
  for (let pass = 0; pass < 2; pass += 1) {
    const result = await run(h);
    assert.equal(result.failures, 0, `RUN_COUNTED_A_FAILURE_${pass}`);
  }
});

/*
 * 20-review BT-06 (D-25; record 2; research §R8): a decision waits from when it became pending, the later of the round's
 * opening and the risk's latest decision row in that round. The executive approver's act became pending when the risk
 * owner decided, today, though the round opened ten days ago; it reminds only once more than seven days have passed.
 * Last in the file: it runs the reminders nine days ahead.
 */
test("BT-06: a decision that became pending today waits from today, not from the round's opening ten days ago (D-25)", async () => {
  const h = await harnessPromise;
  const f = await seedAwaitingExecutiveAssessment(h, { label: "reminders waiting late" });
  await h.updateFixtureDocument("api::csrm-assessment-round.csrm-assessment-round", f.roundId, { openedAt: new Date(Date.now() - 10 * 86_400_000).toISOString() });
  const waiting = () => notificationsOn(h, { kind: { $eq: "decision-waiting" }, assessment: { documentId: { $eq: f.assessmentId } } });
  await run(h);
  assert.deepEqual(await waiting(), [], "WAITING_COUNTED_FROM_THE_ROUND_OPENING");
  await h.withBackendFixture((backend: Core.Strapi) => runReminders(backend, { now: new Date(Date.now() + 9 * 86_400_000), trigger: "test" }));
  const told = await waiting();
  assert.deepEqual(recipientsOf(told), [h.users.executiveApprover], "WAITING_NOT_TO_THE_APPROVER");
  assert.equal((told[0].facts as Json).daysWaiting, 9, "WAITING_DAYS_NOT_FROM_THE_DECISION");
});

/*
 * BX-07 (D-25 to D-27, D-30; record 2): what the run's own tests above leave unproven. Each test seeds its own risks, so
 * a run on a later clock (as BT-06's) only adds rows to records no assertion below reads.
 */
async function runAt(h: AuthorizationHttpHarness, offsetDays: number) {
  return h.withBackendFixture((backend: Core.Strapi) => runReminders(backend, { now: new Date(Date.now() + offsetDays * 86_400_000), trigger: "test" }));
}

async function deliveriesFor(h: AuthorizationHttpHarness, riskId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-reminder-delivery.csrm-reminder-delivery" as never).findMany({
    filters: { risk: { documentId: { $eq: riskId } } } as never,
  } as never) as unknown as Json[]);
}

async function send(h: AuthorizationHttpHarness, identity: string, method: string, pathname: string, body: unknown): Promise<{ status: number; text: string; body: Json }> {
  const response = await h.request({ path: pathname, identity, init: { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
  const text = await response.text();
  return { status: response.status, text, body: text ? JSON.parse(text) as Json : {} };
}

async function overdueRisk(h: AuthorizationHttpHarness, label: string) {
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `${label} ${counter}`, treatmentResolveDate: utcDate(10) });
  await setRisk(h, f.treatRiskId, { treatmentResolveDate: utcDate(-2), treatmentProgress: "In Progress", treatmentStatus: "In Progress" });
  return f;
}

test("BX-07: an overdue treatment reminds its owner again every seven days, and escalates once, to exactly the assigned analyst and the risk owner (D-25)", async () => {
  const h = await harnessPromise;
  const f = await overdueRisk(h, "reminders repeats");
  await run(h);
  assert.deepEqual(recipientsOf(await remindersFor(h, f.treatRiskId, "treatment-overdue")), [f.treatmentOwner], "OVERDUE_DAY_2");
  assert.deepEqual(recipientsOf(await remindersFor(h, f.treatRiskId, "treatment-overdue-escalated")), [h.users.analyst, f.riskOwner].sort(), "ESCALATION_NOT_THE_ANALYST_AND_THE_RISK_OWNER");
  // Overdue by 2 days now: the first reminder covers days 1 to 7, the repeats start on days 8 and 15 (n = floor((d - 1) / 7)).
  await runAt(h, 5);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 1, "REPEATED_BEFORE_SEVEN_DAYS");
  await runAt(h, 6);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 2, "NOT_REPEATED_ON_DAY_8");
  await runAt(h, 12);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 2, "REPEATED_TWICE_IN_A_WEEK");
  await runAt(h, 13);
  const overdue = await remindersFor(h, f.treatRiskId, "treatment-overdue");
  assert.equal(overdue.length, 3, "NOT_REPEATED_ON_DAY_15");
  assert.deepEqual([...new Set(recipientsOf(overdue))], [f.treatmentOwner], "A_REPEAT_TO_SOMEONE_ELSE");
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue-escalated")).length, 2, "ESCALATED_AGAIN_IN_ONE_EPISODE");
});

test("BX-07: two runs at once claim each reminder once (record 2: safe to run in two processes)", async () => {
  const h = await harnessPromise;
  const f = await overdueRisk(h, "reminders concurrent");
  const results = await Promise.all([run(h), run(h)]);
  assert.deepEqual(results.map((result) => result.failures), [0, 0], "A_CONCURRENT_RUN_FAILED");
  const keys = (await deliveriesFor(h, f.treatRiskId)).map((row) => String(row.reminderKey));
  assert.equal(keys.length, new Set(keys).size, `A_KEY_CLAIMED_TWICE ${keys.join(",")}`);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 1, "OVERDUE_WRITTEN_TWICE");
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue-escalated")).length, 2, "ESCALATION_WRITTEN_TWICE");
});

test("BX-07: closing an overdue risk stops its reminders (D-15, D-25)", async () => {
  const h = await harnessPromise;
  const f = await overdueRisk(h, "reminders closed");
  await run(h);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 1, "OVERDUE_NOT_TOLD");
  const closed = await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/close`, { reason: "The system is decommissioned.", base: { closureDate: null } });
  assert.equal(closed.status, 200, `CLOSE ${closed.text.slice(0, 300)}`);
  await runAt(h, 8);
  await runAt(h, 15);
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue")).length, 1, "A_CLOSED_RISK_REMINDED");
  assert.equal((await remindersFor(h, f.treatRiskId, "treatment-overdue-escalated")).length, 2, "A_CLOSED_RISK_ESCALATED");
});

test("BX-07: a resolve date moved into the lead by the act reminds at once, and one moved out of Overdue stops the repeats (D-26)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `act lead ${counter}` });
  const change = async (value: string, label: string) => {
    const current = await send(h, h.identities.riskOwner, "GET", `/api/v1/my_risks/${f.treatRiskId}`, undefined);
    const base = ((current.body.data as Json).tracking as Json).resolveDate ?? null;
    const changed = await send(h, h.identities.riskOwner, "PATCH", `/api/v1/risks/${f.treatRiskId}/treatment`, { field: "treatmentResolveDate", value, reason: `Moved for the test: ${label}.`, base: { value: base } });
    assert.equal(changed.status, 200, `${label}: ${changed.text.slice(0, 300)}`);
  };
  assert.deepEqual(await remindersFor(h, f.treatRiskId, "treatment-due-soon"), [], "DUE_SOON_BEFORE_THE_ACT");
  await change(utcDate(3), "INTO_THE_LEAD");
  assert.deepEqual(recipientsOf(await remindersFor(h, f.treatRiskId, "treatment-due-soon")), [f.treatmentOwner], "THE_ACT_DID_NOT_REMIND");

  const g = await overdueRisk(h, "act overdue");
  await run(h);
  assert.equal((await remindersFor(h, g.treatRiskId, "treatment-overdue")).length, 1, "OVERDUE_NOT_TOLD");
  const current = await send(h, h.identities.riskOwner, "GET", `/api/v1/my_risks/${g.treatRiskId}`, undefined);
  const moved = await send(h, h.identities.riskOwner, "PATCH", `/api/v1/risks/${g.treatRiskId}/treatment`, {
    field: "treatmentResolveDate", value: utcDate(60), reason: "The vendor's delivery moved.", base: { value: ((current.body.data as Json).tracking as Json).resolveDate ?? null },
  });
  assert.equal(moved.status, 200, `OUT_OF_OVERDUE: ${moved.text.slice(0, 300)}`);
  await runAt(h, 8);
  assert.equal((await remindersFor(h, g.treatRiskId, "treatment-overdue")).length, 1, "REMINDED_AFTER_LEAVING_OVERDUE");
});

test("BX-07: an assessment review in its lead reminds the request's assigned analyst, not the releasing analyst (D-25)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `reminders assessment ${counter}` });
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", f.requestId, { assignedAnalyst: h.users.secondAnalyst });
  await h.updateFixtureDocument("api::csrm-assessment.csrm-assessment", f.assessmentId, { nextReviewDate: utcDate(3) });
  await run(h);
  const due = await notificationsOn(h, { kind: { $eq: "assessment-review-due" }, assessment: { documentId: { $eq: f.assessmentId } } });
  assert.deepEqual(recipientsOf(due), [h.users.secondAnalyst], "ASSESSMENT_REVIEW_NOT_TO_THE_ASSIGNED_ANALYST");
  await run(h);
  assert.equal((await notificationsOn(h, { kind: { $eq: "assessment-review-due" }, assessment: { documentId: { $eq: f.assessmentId } } })).length, 1, "ASSESSMENT_REVIEW_TWICE");
});
