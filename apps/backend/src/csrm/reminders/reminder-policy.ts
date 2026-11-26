/*
 * The reminder policy (Phase 20 D-26, D-27; record 2, "The Run" and "Delivery and Idempotency"; decision 1).
 *
 * One configuration point, read through functions, with code defaults and no environment variable: the seven-day
 * lead before a date, the seven-day repeat interval while something stays overdue or waiting, the seven-day waiting
 * threshold for a decision in an open acceptance round, three email attempts and the send claim's 15-minute lease.
 * Phase 22 takes this point over (the Admin-maintained policy), replacing these bodies and nothing else, the same way
 * it takes over riskAppetite() in risk-scale.ts.
 */

export type ReminderPolicy = Readonly<{
  /** Days before a date that its reminder and the decision review open. */
  leadDays: number;
  /** Days between repeats while a treatment stays overdue, a decision waits or a review stays overdue. */
  repeatDays: number;
  /** A decision reminds once it has waited more than this many whole days. */
  decisionWaitingDays: number;
  /** Email sends attempted before a delivery is failed. */
  emailMaxAttempts: number;
  /** Minutes a send claim holds a pending delivery. */
  emailLeaseMinutes: number;
}>;

export const REMINDER_POLICY: ReminderPolicy = Object.freeze({
  leadDays: 7,
  repeatDays: 7,
  decisionWaitingDays: 7,
  emailMaxAttempts: 3,
  emailLeaseMinutes: 15,
});

/** The policy in force. Phase 22 replaces this body with the Admin-maintained value. */
export function reminderPolicy(): ReminderPolicy {
  return REMINDER_POLICY;
}

export function reminderLeadDays(): number {
  return reminderPolicy().leadDays;
}

export function reminderRepeatDays(): number {
  return reminderPolicy().repeatDays;
}

export function decisionWaitingThresholdDays(): number {
  return reminderPolicy().decisionWaitingDays;
}

export function reminderEmailMaxAttempts(): number {
  return reminderPolicy().emailMaxAttempts;
}

export function reminderEmailLeaseMinutes(): number {
  return reminderPolicy().emailLeaseMinutes;
}
