import { daysBetween, isUtcDate } from "../insights/utc-date";
import type { RiskPart } from "../treatment/risk-people";
import { reminderPolicy, type ReminderPolicy } from "./reminder-policy";

/*
 * The reminder rules (Phase 20 D-25, D-27; research §R12; record 2, "Kinds, Recipients and Periods").
 *
 * Each builder turns one subject's current facts into the reminders due on `today` (or `now`, for the instants a
 * decision has waited since): who, in which part, under which unique key and period. The run (20-14) claims each
 * key once, so a repeated or concurrent run writes nothing twice. Every number comes from the reminder policy.
 *
 * Keys (ids are documentIds, dates `YYYY-MM-DD`):
 * - treatment-due-soon           tds:{risk}:{recipient}:{governingDate}            once per resolve date
 * - treatment-overdue            tod:{risk}:{recipient}:{governingDate}:{n}        n = floor((daysOverdue - 1) / repeat)
 * - treatment-overdue-escalated  toe:{risk}:{recipient}:{governingDate}            once per overdue episode
 * - decision-waiting             dw:{round}:{recipient}:{n}                        n = floor((days - (threshold + 1)) / repeat)
 * - decision-review-due          drd:{risk}:{recipient}:{reviewDate}:{stage}      lead, due, then o{n}, n = floor(days / repeat)
 * - assessment-review-due        ard:{assessment}:{recipient}:{nextReviewDate}:{lead|due}
 *
 * Pure: no Strapi import, no write and no clock.
 */

export const PERIODIC_REMINDER_KINDS = Object.freeze([
  "treatment-due-soon",
  "treatment-overdue",
  "treatment-overdue-escalated",
  "decision-waiting",
  "decision-review-due",
  "assessment-review-due",
] as const);
export type PeriodicReminderKind = typeof PERIODIC_REMINDER_KINDS[number];

/** Person kinds: in the app only, with no delivery row; the act that writes them is their idempotency. */
export const EVENT_NOTIFICATION_KINDS = Object.freeze(["treatment-assigned", "decision-review-not-confirmed"] as const);
export type EventNotificationKind = typeof EVENT_NOTIFICATION_KINDS[number];

export type ReminderPart = RiskPart | "security-analyst";

export type ReminderSubject = Readonly<{
  riskDocumentId?: string;
  assessmentDocumentId?: string;
  roundDocumentId?: string;
}>;

export type ReminderCandidate = Readonly<{
  kind: PeriodicReminderKind;
  recipientDocumentId: string;
  part: ReminderPart;
  /** The delivery's unique key, at most 255 characters. */
  reminderKey: string;
  /** The period part of the key, at most 64 characters. */
  periodKey: string;
  subject: ReminderSubject;
  /** What the notification and the email say: dates, day counts, the stage and the relation. */
  facts: Readonly<Record<string, string | number>>;
}>;

export type ReminderRulePolicy = Pick<ReminderPolicy, "leadDays" | "repeatDays" | "decisionWaitingDays">;

const DAY_MS = 86_400_000;
const KEY_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_KEY_LENGTH = 255;
const MAX_PERIOD_LENGTH = 64;

/** The event a reminder belongs to, for one-per-person; lower ranks give the person more to do. */
const EVENT_OF: Readonly<Record<PeriodicReminderKind, string>> = Object.freeze({
  "treatment-due-soon": "treatment",
  "treatment-overdue": "treatment",
  "treatment-overdue-escalated": "treatment",
  "decision-waiting": "decision-waiting",
  "decision-review-due": "decision-review",
  "assessment-review-due": "assessment-review",
});
const RANK_OF: Readonly<Record<PeriodicReminderKind, number>> = Object.freeze({
  "treatment-overdue": 0,
  "treatment-due-soon": 1,
  "treatment-overdue-escalated": 2,
  "decision-waiting": 0,
  "decision-review-due": 0,
  "assessment-review-due": 0,
});

function keyId(value: string, name: string): string {
  if (typeof value !== "string" || !KEY_ID.test(value)) throw new RangeError(`${name} must be a documentId of 1 to 64 letters, digits, '-' or '_'.`);
  return value;
}

function present(value: string | null | undefined): value is string {
  return typeof value === "string" && value !== "";
}

function assertToday(today: string): void {
  if (!isUtcDate(today)) throw new RangeError("today must be a YYYY-MM-DD UTC calendar date.");
}

function assertDate(value: string, name: string): void {
  if (!isUtcDate(value)) throw new RangeError(`${name} must be a YYYY-MM-DD UTC calendar date.`);
}

function assertInstant(value: Date, name: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new RangeError(`${name} must be a valid Date.`);
}

function candidate(input: Omit<ReminderCandidate, "reminderKey"> & { prefix: string; scope: string }): ReminderCandidate {
  const { prefix, scope, ...rest } = input;
  const reminderKey = `${prefix}:${scope}:${keyId(rest.recipientDocumentId, "recipientDocumentId")}:${rest.periodKey}`;
  if (reminderKey.length > MAX_KEY_LENGTH || rest.periodKey.length > MAX_PERIOD_LENGTH) throw new RangeError("A reminder key exceeds its bound.");
  return Object.freeze({ ...rest, reminderKey });
}

/**
 * A tracked, incomplete treatment's reminders on `today`: treatment-due-soon to the treatment owner while the
 * governing date is 0 to `leadDays` days away; once it is overdue by d days, treatment-overdue to the treatment
 * owner every `repeatDays` from day 1, and one treatment-overdue-escalated per episode to the assigned analyst and
 * the risk owner. Absent people get nothing.
 */
export function treatmentCandidates(
  input: Readonly<{
    riskDocumentId: string;
    governingDate: string | null;
    tracked: boolean;
    complete: boolean;
    treatmentOwner: string | null;
    riskOwner: string | null;
    assignedAnalyst: string | null;
  }>,
  today: string,
  policy: ReminderRulePolicy = reminderPolicy(),
): ReminderCandidate[] {
  assertToday(today);
  const risk = keyId(input.riskDocumentId, "riskDocumentId");
  if (!input.tracked || input.complete || input.governingDate === null) return [];
  const date = input.governingDate;
  assertDate(date, "governingDate");
  const subject = Object.freeze({ riskDocumentId: risk });
  const daysUntil = daysBetween(today, date);
  const out: ReminderCandidate[] = [];
  if (daysUntil >= 0 && daysUntil <= policy.leadDays) {
    if (present(input.treatmentOwner)) {
      out.push(candidate({ prefix: "tds", scope: risk, kind: "treatment-due-soon", recipientDocumentId: input.treatmentOwner, part: "treatment-owner", periodKey: date, subject, facts: Object.freeze({ dueDate: date }) }));
    }
    return out;
  }
  if (daysUntil >= 0) return out;
  const daysOverdue = -daysUntil;
  const n = Math.floor((daysOverdue - 1) / policy.repeatDays);
  if (present(input.treatmentOwner)) {
    out.push(candidate({ prefix: "tod", scope: risk, kind: "treatment-overdue", recipientDocumentId: input.treatmentOwner, part: "treatment-owner", periodKey: `${date}:${n}`, subject, facts: Object.freeze({ dueDate: date, daysOverdue }) }));
  }
  const escalations: Array<[string | null, "security-analyst" | "risk-owner"]> = [[input.assignedAnalyst, "security-analyst"], [input.riskOwner, "risk-owner"]];
  for (const [recipient, part] of escalations) {
    if (!present(recipient)) continue;
    const facts: Record<string, string | number> = { dueDate: date, daysOverdue, relation: part };
    if (present(input.treatmentOwner)) facts.treatmentOwnerDocumentId = input.treatmentOwner;
    out.push(candidate({ prefix: "toe", scope: risk, kind: "treatment-overdue-escalated", recipientDocumentId: recipient, part, periodKey: date, subject, facts: Object.freeze(facts) }));
  }
  return out;
}

/**
 * An open acceptance round's waiting decisions at `now`: per recipient, from the earliest act pending for them,
 * whole days d; once d is more than the waiting threshold, one decision-waiting every `repeatDays`, in the part of
 * that earliest act.
 */
export function decisionWaitingCandidates(
  input: Readonly<{
    roundDocumentId: string;
    assessmentDocumentId: string;
    pending: ReadonlyArray<Readonly<{ riskDocumentId: string; recipientDocumentId: string | null; part: "risk-owner" | "executive-approver"; pendingSince: Date }>>;
  }>,
  now: Date,
  policy: ReminderRulePolicy = reminderPolicy(),
): ReminderCandidate[] {
  assertInstant(now, "now");
  const round = keyId(input.roundDocumentId, "roundDocumentId");
  const assessment = keyId(input.assessmentDocumentId, "assessmentDocumentId");
  const earliest = new Map<string, { part: "risk-owner" | "executive-approver"; since: Date }>();
  for (const entry of input.pending) {
    assertInstant(entry.pendingSince, "pendingSince");
    keyId(entry.riskDocumentId, "riskDocumentId");
    if (!present(entry.recipientDocumentId)) continue;
    const seen = earliest.get(entry.recipientDocumentId);
    if (!seen || entry.pendingSince.getTime() < seen.since.getTime()) earliest.set(entry.recipientDocumentId, { part: entry.part, since: entry.pendingSince });
  }
  const first = policy.decisionWaitingDays + 1;
  const out: ReminderCandidate[] = [];
  for (const [recipient, { part, since }] of earliest) {
    const daysWaiting = Math.floor((now.getTime() - since.getTime()) / DAY_MS);
    if (daysWaiting < first) continue;
    const n = Math.floor((daysWaiting - first) / policy.repeatDays);
    out.push(candidate({
      prefix: "dw", scope: round, kind: "decision-waiting", recipientDocumentId: recipient, part, periodKey: String(n),
      subject: Object.freeze({ assessmentDocumentId: assessment, roundDocumentId: round }), facts: Object.freeze({ daysWaiting }),
    }));
  }
  return out;
}

/**
 * A decision review's reminder to its reviewer on `today`: `lead` while due-soon, `due` on the date, then `o{n}`
 * every `repeatDays` after it. None while not confirmed (reminders to the reviewer stop), with the reviewer missing,
 * or when the review does not apply.
 */
export function decisionReviewCandidates(
  input: Readonly<{
    riskDocumentId: string;
    reviewDate: string | null;
    state: string;
    reviewer: Readonly<{ documentId: string; part: "risk-owner" | "executive-approver" }> | null;
    subjectKind: "acceptance" | "exception";
  }>,
  today: string,
  policy: ReminderRulePolicy = reminderPolicy(),
): ReminderCandidate[] {
  assertToday(today);
  const risk = keyId(input.riskDocumentId, "riskDocumentId");
  if (input.reviewer === null || input.reviewDate === null) return [];
  if (input.state !== "due-soon" && input.state !== "due" && input.state !== "overdue") return [];
  const date = input.reviewDate;
  assertDate(date, "reviewDate");
  const daysAfter = daysBetween(date, today);
  let stage: string;
  let factStage: "lead" | "due" | "overdue";
  if (daysAfter < 0) {
    if (-daysAfter > policy.leadDays) return [];
    stage = "lead"; factStage = "lead";
  } else if (daysAfter === 0) {
    stage = "due"; factStage = "due";
  } else {
    if (daysAfter < policy.repeatDays) return [];
    stage = `o${Math.floor(daysAfter / policy.repeatDays)}`; factStage = "overdue";
  }
  return [candidate({
    prefix: "drd", scope: risk, kind: "decision-review-due", recipientDocumentId: input.reviewer.documentId, part: input.reviewer.part,
    periodKey: `${date}:${stage}`, subject: Object.freeze({ riskDocumentId: risk }),
    facts: Object.freeze({ reviewDate: date, stage: factStage, subjectKind: input.subjectKind }),
  })];
}

/**
 * A released assessment's re-review reminder to its assigned analyst on `today`: `lead` within the lead before
 * `nextReviewDate`, `due` from the date. Only those two, because nothing records an assessment re-review (deferred).
 */
export function assessmentReviewCandidates(
  input: Readonly<{ assessmentDocumentId: string; nextReviewDate: string | null; assignedAnalyst: string | null }>,
  today: string,
  policy: ReminderRulePolicy = reminderPolicy(),
): ReminderCandidate[] {
  assertToday(today);
  const assessment = keyId(input.assessmentDocumentId, "assessmentDocumentId");
  if (!present(input.assignedAnalyst) || input.nextReviewDate === null) return [];
  const date = input.nextReviewDate;
  assertDate(date, "nextReviewDate");
  const daysUntil = daysBetween(today, date);
  if (daysUntil > policy.leadDays) return [];
  const stage = daysUntil > 0 ? "lead" : "due";
  return [candidate({
    prefix: "ard", scope: assessment, kind: "assessment-review-due", recipientDocumentId: input.assignedAnalyst, part: "security-analyst",
    periodKey: `${date}:${stage}`, subject: Object.freeze({ assessmentDocumentId: assessment }), facts: Object.freeze({ reviewDate: date, stage }),
  })];
}

function subjectId(subject: ReminderSubject): string {
  return subject.riskDocumentId ?? subject.roundDocumentId ?? subject.assessmentDocumentId ?? "";
}

/**
 * One reminder per person per event in a run, in the part that gives them the most to do: a risk owner who owns
 * the treatment gets the treatment reminder, not the escalation too. Duplicate keys and empty recipients drop. The
 * first candidate's order is kept.
 */
export function collapseOnePerPerson(candidates: readonly ReminderCandidate[]): ReminderCandidate[] {
  const chosen = new Map<string, { index: number; candidate: ReminderCandidate }>();
  candidates.forEach((item, index) => {
    if (!present(item.recipientDocumentId)) return;
    const group = `${item.recipientDocumentId}|${EVENT_OF[item.kind]}|${subjectId(item.subject)}`;
    const seen = chosen.get(group);
    if (!seen || RANK_OF[item.kind] < RANK_OF[seen.candidate.kind]) chosen.set(group, { index: seen ? Math.min(seen.index, index) : index, candidate: item });
  });
  return [...chosen.values()].sort((a, b) => a.index - b.index).map((entry) => entry.candidate);
}

