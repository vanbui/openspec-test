import assert from "node:assert/strict";
import test from "node:test";

import {
  EVENT_NOTIFICATION_KINDS,
  PERIODIC_REMINDER_KINDS,
  assessmentReviewCandidates,
  collapseOnePerPerson,
  decisionReviewCandidates,
  decisionWaitingCandidates,
  treatmentCandidates,
  type ReminderCandidate,
} from "../src/csrm/reminders/reminder-rules";
import {
  REMINDER_POLICY,
  decisionWaitingThresholdDays,
  reminderEmailLeaseMinutes,
  reminderEmailMaxAttempts,
  reminderLeadDays,
  reminderRepeatDays,
} from "../src/csrm/reminders/reminder-policy";
import { addUtcDays } from "../src/csrm/insights/utc-date";

/*
 * 20-02 Task 2 (D-25, D-26, D-27; research §R12; record 2, "Kinds, Recipients and Periods"): each periodic kind's
 * candidates, keys and periods, and one reminder per person per event in the part that gives them the most to do.
 */

const TODAY = "2026-10-01";
const DAY_MS = 86_400_000;
const RISK = "risk-001";
const OWNER = "user-tom";
const RISK_OWNER = "user-rita";
const ANALYST = "user-sam";

function treatment(governingDate: string | null, overrides: Partial<Parameters<typeof treatmentCandidates>[0]> = {}) {
  return treatmentCandidates({
    riskDocumentId: RISK, governingDate, tracked: true, complete: false,
    treatmentOwner: OWNER, riskOwner: RISK_OWNER, assignedAnalyst: ANALYST, ...overrides,
  }, TODAY);
}

function keys(candidates: readonly ReminderCandidate[]): string[] {
  return candidates.map((c) => c.reminderKey);
}

test("the policy is one configuration point read through functions (D-26)", () => {
  assert.deepEqual({ ...REMINDER_POLICY }, { leadDays: 7, repeatDays: 7, decisionWaitingDays: 7, emailMaxAttempts: 3, emailLeaseMinutes: 15 });
  assert.ok(Object.isFrozen(REMINDER_POLICY));
  assert.equal(reminderLeadDays(), REMINDER_POLICY.leadDays);
  assert.equal(reminderRepeatDays(), REMINDER_POLICY.repeatDays);
  assert.equal(decisionWaitingThresholdDays(), REMINDER_POLICY.decisionWaitingDays);
  assert.equal(reminderEmailMaxAttempts(), REMINDER_POLICY.emailMaxAttempts);
  assert.equal(reminderEmailLeaseMinutes(), REMINDER_POLICY.emailLeaseMinutes);
});

test("the kind vocabularies are record 2's", () => {
  assert.deepEqual([...PERIODIC_REMINDER_KINDS], [
    "treatment-due-soon", "treatment-overdue", "treatment-overdue-escalated",
    "decision-waiting", "decision-review-due", "assessment-review-due",
  ]);
  assert.deepEqual([...EVENT_NOTIFICATION_KINDS], ["treatment-assigned", "decision-review-not-confirmed"]);
});

test("treatment: a date in 7 days gives one treatment-due-soon to the owner, keyed by the date", () => {
  const date = addUtcDays(TODAY, 7);
  const candidates = treatment(date);
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0], {
    kind: "treatment-due-soon",
    recipientDocumentId: OWNER,
    part: "treatment-owner",
    reminderKey: `tds:${RISK}:${OWNER}:${date}`,
    periodKey: date,
    subject: { riskDocumentId: RISK },
    facts: { dueDate: date },
  });
  assert.deepEqual(keys(treatment(TODAY)), [`tds:${RISK}:${OWNER}:${TODAY}`]);
});

test("treatment: a date in 8 days gives none", () => {
  assert.deepEqual(treatment(addUtcDays(TODAY, 8)), []);
});

test("treatment: overdue by 1 day gives treatment-overdue n 0 and two escalations", () => {
  const date = addUtcDays(TODAY, -1);
  const candidates = treatment(date);
  assert.deepEqual(keys(candidates), [
    `tod:${RISK}:${OWNER}:${date}:0`,
    `toe:${RISK}:${ANALYST}:${date}`,
    `toe:${RISK}:${RISK_OWNER}:${date}`,
  ]);
  assert.deepEqual(candidates.map((c) => [c.kind, c.part]), [
    ["treatment-overdue", "treatment-owner"],
    ["treatment-overdue-escalated", "security-analyst"],
    ["treatment-overdue-escalated", "risk-owner"],
  ]);
  assert.deepEqual(candidates[0].facts, { dueDate: date, daysOverdue: 1 });
  assert.deepEqual(candidates[1].facts, { dueDate: date, daysOverdue: 1, relation: "security-analyst", treatmentOwnerDocumentId: OWNER });
  assert.deepEqual(candidates[2].facts, { dueDate: date, daysOverdue: 1, relation: "risk-owner", treatmentOwnerDocumentId: OWNER });
});

test("treatment: overdue by 7 days is still n 0; by 8 days n 1 with the same escalation keys", () => {
  const date7 = addUtcDays(TODAY, -7);
  assert.equal(keys(treatment(date7))[0], `tod:${RISK}:${OWNER}:${date7}:0`);
  const date = addUtcDays(TODAY, -8);
  assert.deepEqual(keys(treatment(date)), [
    `tod:${RISK}:${OWNER}:${date}:1`,
    `toe:${RISK}:${ANALYST}:${date}`,
    `toe:${RISK}:${RISK_OWNER}:${date}`,
  ]);
  assert.equal(keys(treatment(addUtcDays(TODAY, -15)))[0], `tod:${RISK}:${OWNER}:${addUtcDays(TODAY, -15)}:2`);
});

test("treatment: none when not tracked, complete or without a date; absent people are skipped", () => {
  const date = addUtcDays(TODAY, -3);
  assert.deepEqual(treatment(date, { tracked: false }), []);
  assert.deepEqual(treatment(date, { complete: true }), []);
  assert.deepEqual(treatment(null), []);
  assert.deepEqual(keys(treatment(date, { assignedAnalyst: null, treatmentOwner: null })), [`toe:${RISK}:${RISK_OWNER}:${date}`]);
});

test("treatment: a risk owner who also owns the treatment gets only treatment-overdue", () => {
  const date = addUtcDays(TODAY, -2);
  const collapsed = collapseOnePerPerson(treatment(date, { treatmentOwner: RISK_OWNER }));
  assert.deepEqual(keys(collapsed), [`tod:${RISK}:${RISK_OWNER}:${date}:0`, `toe:${RISK}:${ANALYST}:${date}`]);
});

test("collapse: one per recipient, subject and event; duplicates and empty recipients drop", () => {
  const date = addUtcDays(TODAY, -2);
  const raw = treatment(date, { assignedAnalyst: RISK_OWNER });
  const collapsed = collapseOnePerPerson([...raw, ...raw, { ...raw[0], recipientDocumentId: "" }]);
  assert.deepEqual(keys(collapsed), [`tod:${RISK}:${OWNER}:${date}:0`, `toe:${RISK}:${RISK_OWNER}:${date}`]);
  const review = decisionReviewCandidates({ riskDocumentId: RISK, reviewDate: TODAY, state: "due", reviewer: { documentId: OWNER, part: "risk-owner" }, subjectKind: "exception" }, TODAY);
  assert.equal(collapseOnePerPerson([...raw, ...review]).length, 3, "a decision review is another event on the same risk");
});

test("decision waiting: 7 days gives none, 8 days n 0, 15 days n 1", () => {
  const now = new Date("2026-10-01T09:00:00.000Z");
  const wait = (days: number) => decisionWaitingCandidates({
    roundDocumentId: "round-1", assessmentDocumentId: "assessment-1",
    pending: [{ riskDocumentId: RISK, recipientDocumentId: RISK_OWNER, part: "risk-owner", pendingSince: new Date(now.getTime() - days * DAY_MS) }],
  }, now);
  assert.deepEqual(wait(7), []);
  assert.deepEqual(keys(wait(8)), [`dw:round-1:${RISK_OWNER}:0`]);
  assert.deepEqual(keys(wait(14)), [`dw:round-1:${RISK_OWNER}:0`]);
  assert.deepEqual(keys(wait(15)), [`dw:round-1:${RISK_OWNER}:1`]);
  const [candidate] = wait(8);
  assert.equal(candidate.kind, "decision-waiting");
  assert.equal(candidate.part, "risk-owner");
  assert.equal(candidate.periodKey, "0");
  assert.deepEqual(candidate.subject, { assessmentDocumentId: "assessment-1", roundDocumentId: "round-1" });
  assert.deepEqual(candidate.facts, { daysWaiting: 8 });
  const almost = new Date(now.getTime() - 8 * DAY_MS + 1);
  assert.deepEqual(decisionWaitingCandidates({ roundDocumentId: "round-1", assessmentDocumentId: "assessment-1", pending: [{ riskDocumentId: RISK, recipientDocumentId: RISK_OWNER, part: "risk-owner", pendingSince: almost }] }, now), [], "whole days only");
});

test("decision waiting: two risks for one recipient in one round give one candidate from the earliest", () => {
  const now = new Date("2026-10-01T09:00:00.000Z");
  const candidates = decisionWaitingCandidates({
    roundDocumentId: "round-1", assessmentDocumentId: "assessment-1",
    pending: [
      { riskDocumentId: "risk-002", recipientDocumentId: RISK_OWNER, part: "risk-owner", pendingSince: new Date(now.getTime() - 9 * DAY_MS) },
      { riskDocumentId: "risk-003", recipientDocumentId: RISK_OWNER, part: "executive-approver", pendingSince: new Date(now.getTime() - 16 * DAY_MS) },
      { riskDocumentId: "risk-004", recipientDocumentId: "user-bob", part: "executive-approver", pendingSince: new Date(now.getTime() - 3 * DAY_MS) },
    ],
  }, now);
  assert.deepEqual(keys(candidates), [`dw:round-1:${RISK_OWNER}:1`]);
  assert.equal(candidates[0].part, "executive-approver");
  assert.deepEqual(candidates[0].facts, { daysWaiting: 16 });
});

test("decision review: lead while due-soon, due on the date, nothing on days 1 to 6 after, o1 on day 7, o2 on day 14", () => {
  const date = "2026-10-08";
  const at = (today: string, state: "due-soon" | "due" | "overdue" | "later") =>
    decisionReviewCandidates({ riskDocumentId: RISK, reviewDate: date, state, reviewer: { documentId: RISK_OWNER, part: "risk-owner" }, subjectKind: "acceptance" }, today);
  const lead = at("2026-10-01", "due-soon");
  assert.deepEqual(keys(lead), [`drd:${RISK}:${RISK_OWNER}:${date}:lead`]);
  assert.deepEqual(lead[0].facts, { reviewDate: date, stage: "lead", subjectKind: "acceptance" });
  assert.equal(lead[0].part, "risk-owner");
  assert.deepEqual(keys(at("2026-10-07", "due-soon")), [`drd:${RISK}:${RISK_OWNER}:${date}:lead`]);
  assert.deepEqual(keys(at(date, "due")), [`drd:${RISK}:${RISK_OWNER}:${date}:due`]);
  for (let day = 1; day <= 6; day++) assert.deepEqual(at(addUtcDays(date, day), "overdue"), [], `day ${day}`);
  const o1 = at(addUtcDays(date, 7), "overdue");
  assert.deepEqual(keys(o1), [`drd:${RISK}:${RISK_OWNER}:${date}:o1`]);
  assert.equal(o1[0].facts.stage, "overdue");
  assert.equal(o1[0].periodKey, `${date}:o1`);
  assert.deepEqual(keys(at(addUtcDays(date, 13), "overdue")), [`drd:${RISK}:${RISK_OWNER}:${date}:o1`]);
  assert.deepEqual(keys(at(addUtcDays(date, 14), "overdue")), [`drd:${RISK}:${RISK_OWNER}:${date}:o2`]);
  assert.deepEqual(at("2026-09-01", "later"), []);
});

test("decision review: none for not-confirmed, reviewer-missing, not-applicable or no reviewer", () => {
  for (const state of ["not-confirmed", "reviewer-missing", "not-applicable"] as const) {
    assert.deepEqual(decisionReviewCandidates({ riskDocumentId: RISK, reviewDate: TODAY, state, reviewer: { documentId: RISK_OWNER, part: "risk-owner" }, subjectKind: "acceptance" }, TODAY), [], state);
  }
  assert.deepEqual(decisionReviewCandidates({ riskDocumentId: RISK, reviewDate: TODAY, state: "due", reviewer: null, subjectKind: "acceptance" }, TODAY), []);
});

test("decision review: the reviewer's part is the authority the rating needs", () => {
  const [candidate] = decisionReviewCandidates({ riskDocumentId: RISK, reviewDate: TODAY, state: "due", reviewer: { documentId: "user-bob", part: "executive-approver" }, subjectKind: "exception" }, TODAY);
  assert.equal(candidate.part, "executive-approver");
  assert.deepEqual(candidate.subject, { riskDocumentId: RISK });
});

test("assessment review: lead within the lead before the date, then due from the date, only", () => {
  const date = "2026-10-08";
  const at = (today: string) => assessmentReviewCandidates({ assessmentDocumentId: "assessment-1", nextReviewDate: date, assignedAnalyst: ANALYST }, today);
  assert.deepEqual(at("2026-09-30"), []);
  assert.deepEqual(keys(at("2026-10-01")), [`ard:assessment-1:${ANALYST}:${date}:lead`]);
  assert.deepEqual(keys(at("2026-10-07")), [`ard:assessment-1:${ANALYST}:${date}:lead`]);
  assert.deepEqual(keys(at(date)), [`ard:assessment-1:${ANALYST}:${date}:due`]);
  assert.deepEqual(keys(at("2027-01-01")), [`ard:assessment-1:${ANALYST}:${date}:due`]);
  const [due] = at(date);
  assert.equal(due.part, "security-analyst");
  assert.deepEqual(due.subject, { assessmentDocumentId: "assessment-1" });
  assert.deepEqual(due.facts, { reviewDate: date, stage: "due" });
  assert.deepEqual(assessmentReviewCandidates({ assessmentDocumentId: "assessment-1", nextReviewDate: date, assignedAnalyst: null }, date), []);
  assert.deepEqual(assessmentReviewCandidates({ assessmentDocumentId: "assessment-1", nextReviewDate: null, assignedAnalyst: ANALYST }, date), []);
});

test("keys never exceed 255 characters, and an id that could break a key is refused", () => {
  const long = "a".repeat(64);
  const date = addUtcDays(TODAY, -30);
  const candidates = treatmentCandidates({ riskDocumentId: long, governingDate: date, tracked: true, complete: false, treatmentOwner: long, riskOwner: long, assignedAnalyst: long }, TODAY);
  for (const c of candidates) {
    assert.ok(c.reminderKey.length <= 255, c.reminderKey);
    assert.ok(c.periodKey.length <= 64, c.periodKey);
  }
  assert.throws(() => treatment(date, { treatmentOwner: "user:tom" }), RangeError);
  assert.throws(() => treatment(date, { riskDocumentId: "a".repeat(65) }), RangeError);
  assert.throws(() => treatment(date, { governingDate: "2026-9-1" }), RangeError);
  assert.throws(() => treatmentCandidates({ riskDocumentId: RISK, governingDate: date, tracked: true, complete: false, treatmentOwner: OWNER, riskOwner: null, assignedAnalyst: null }, "2026-10-1"), RangeError);
});

test("a policy passed in replaces the defaults, so Phase 22 can take the point over", () => {
  const policy = { ...REMINDER_POLICY, leadDays: 14 };
  const date = addUtcDays(TODAY, 10);
  assert.deepEqual(treatment(date), []);
  assert.equal(treatmentCandidates({ riskDocumentId: RISK, governingDate: date, tracked: true, complete: false, treatmentOwner: OWNER, riskOwner: null, assignedAnalyst: null }, TODAY, policy).length, 1);
});
