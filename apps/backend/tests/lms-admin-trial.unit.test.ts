import assert from "node:assert/strict";
import test from "node:test";
import { assertTrialBooking, assertTrialOutcome, type TrialOutcome } from "../src/lms/enrolment/trials";
import type { LmsRow } from "../src/lms/model/rules";
const now = Date.parse("2026-12-07T00:00:00Z");
const ref = (documentId: string) => ({ id: 1, documentId });
const lead: LmsRow = { ...ref("lead"), enrolmentStatus: "APPROVED", lifecycleStatus: "WAITLIST", provisionedUser: ref("learner"), campus: ref("campus"), academicPeriod: ref("period"), subjectLevel: ref("subject") };
const session: LmsRow = { ...ref("session"), status: "SCHEDULED", startsAt: new Date(now + 1000).toISOString(), endsAt: new Date(now + 2000).toISOString(), campus: ref("campus"), lmsClass: { ...ref("class"), campus: ref("campus"), academicPeriod: ref("period"), subjectLevel: ref("subject") } };

test("trial booking permits only a future matching scheduled session for an approved waitlist", () => {
  assert.doesNotThrow(() => assertTrialBooking(lead, session, now));
  for (const lifecycleStatus of ["APPLICANT", "TRIAL", "PLACEMENT", "ENROLLED", "WITHDRAWN", null]) assert.throws(() => assertTrialBooking({ ...lead, lifecycleStatus }, session, now), { code: "INVALID_TRANSITION" });
  for (const change of [{ status: "CANCELLED" }, { startsAt: new Date(now).toISOString() }, { endsAt: "bad" }, { campus: ref("other") }, { lmsClass: { ...(session.lmsClass as LmsRow), subjectLevel: ref("other") } }, { lmsClass: { ...(session.lmsClass as LmsRow), academicPeriod: ref("other") } }, { lmsClass: { ...(session.lmsClass as LmsRow), endDate: new Date(now - 1).toISOString() } }]) {
    assert.throws(() => assertTrialBooking(lead, { ...session, ...change }, now), { code: "INVALID_TRIAL_SESSION" });
  }
});

test("ATTENDED/NO_SHOW require session end; CANCELLED survives cancellation/move and preserves booking evidence", () => {
  const booking = { ...lead, lifecycleStatus: "TRIAL", trialSession: ref("session") };
  for (const outcome of ["ATTENDED", "NO_SHOW"] as TrialOutcome[]) {
    assert.throws(() => assertTrialOutcome(booking, session, outcome, now), { code: "TRIAL_NOT_FINISHED" });
    assert.doesNotThrow(() => assertTrialOutcome(booking, session, outcome, now + 2000));
    assert.throws(() => assertTrialOutcome(booking, { ...session, status: "CANCELLED" }, outcome, now + 2000), { code: "TRIAL_NOT_FINISHED" });
  }
  assert.doesNotThrow(() => assertTrialOutcome(booking, { ...session, status: "CANCELLED", startsAt: new Date(now + 9000).toISOString() }, "CANCELLED", now));
  assert.throws(() => assertTrialOutcome({ ...booking, trialOutcome: "CANCELLED" }, session, "CANCELLED", now), { code: "INVALID_TRANSITION" });
  assert.deepEqual(booking.trialSession, ref("session"));
});

test("historical trial evidence survives a later session move while active bookings still require matching references", async () => {
  const { assertEnrolmentAssociations } = await import("../src/lms/model/enrolment-lifecycle");
  const moved = { ...session, campus: ref("other"), lmsClass: { ...(session.lmsClass as LmsRow), campus: ref("other") } };
  let present = true;
  const host = { db: { query: () => ({ findOne: async () => present ? moved : null }) } } as unknown as import("@strapi/strapi").Core.Strapi;
  const historical = { ...lead, trialSession: ref("session"), trialOutcome: "CANCELLED" };
  await assert.doesNotReject(assertEnrolmentAssociations(host, historical, null));
  await assert.rejects(assertEnrolmentAssociations(host, { ...historical, lifecycleStatus: "TRIAL", trialOutcome: null }, null), { code: "LMS_ENROLMENT_TRANSITION_FORBIDDEN" });
  present = false;
  await assert.rejects(assertEnrolmentAssociations(host, historical, null), { code: "LMS_ENROLMENT_TRANSITION_FORBIDDEN" });
});
