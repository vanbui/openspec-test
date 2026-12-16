/*
 * The reminder run's configured time (Phase 20 D-26; ruling 7; research §R1 and Pitfall 1; record 2, "The Run" and
 * "Settings").
 *
 * `CSRM_REMINDER_SCHEDULE` is a five-field cron rule (minute, hour, day of month, month, day of week) over digits,
 * `*`, `,`, `-` and `/`, or `off`. The time zone is fixed to Etc/UTC in code, because the rules' today is the UTC
 * calendar date. Unset, the run is off under the development identity (every browser suite runs under it, so a run
 * spanning 00:05 UTC never re-evaluates mid-suite, and apps/csrm/playwright.config.ts stays unchanged) and runs at
 * `5 0 * * *` elsewhere. Anything else fails boot with ReminderScheduleError, naming the setting and never its value,
 * because Strapi only logs a rule it cannot parse and starts without the job. The start-up and per-act runs do not depend on it.
 *
 * Pure: the caller passes the environment and the development identity.
 */

import { readCsrmEmailConfig, type CsrmEmailConfig } from "../email/email-config";
import { createEmailSender } from "../email/email-sender";

export const REMINDER_SCHEDULE_SETTING = "CSRM_REMINDER_SCHEDULE";
export const REMINDER_SCHEDULE_DEFAULT = "5 0 * * *";
export const REMINDER_TIME_ZONE = "Etc/UTC";
export const REMINDER_JOB_NAME = "csrmReminderRun";

export type ReminderSchedule = Readonly<{ enabled: false }> | Readonly<{ enabled: true; rule: string }>;

export type ReminderScheduleEnvironment = Readonly<Record<string, string | undefined>>;

export class ReminderScheduleError extends Error {
  constructor() {
    super(`${REMINDER_SCHEDULE_SETTING} must be off or a five-field cron rule of digits, '*', ',', '-' and '/' in range.`);
    this.name = "ReminderScheduleError";
  }
}

/** Each field's inclusive bounds: minute, hour, day of month, month, day of week (0 and 7 are Sunday). */
const FIELD_BOUNDS: ReadonlyArray<readonly [number, number]> = Object.freeze([[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]] as const);
const NUMBER = /^[0-9]{1,2}$/;

function inRange(text: string, [min, max]: readonly [number, number]): number | null {
  if (!NUMBER.test(text)) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

/** One list item: `*`, `n` or `a-b`, optionally followed by `/step`. */
function isValidItem(item: string, bounds: readonly [number, number]): boolean {
  const [base, step, ...rest] = item.split("/");
  if (rest.length > 0) return false;
  if (step !== undefined) {
    if (!NUMBER.test(step) || Number(step) < 1) return false;
  }
  if (base === "*") return true;
  const range = base.split("-");
  if (range.length === 1) return inRange(range[0], bounds) !== null;
  if (range.length !== 2) return false;
  const from = inRange(range[0], bounds);
  const to = inRange(range[1], bounds);
  return from !== null && to !== null && from <= to;
}

function isValidField(field: string, bounds: readonly [number, number]): boolean {
  if (!/^[0-9*,\-/]+$/.test(field)) return false;
  return field.split(",").every((item) => item !== "" && isValidItem(item, bounds));
}

/**
 * The schedule from the environment: an explicit `off` or valid rule wins; unset (or blank) is off under the
 * development identity and the default rule elsewhere; anything else throws.
 */
export function readReminderSchedule(
  env: ReminderScheduleEnvironment,
  options: Readonly<{ developmentIdentity: boolean }>,
): ReminderSchedule {
  const raw = env[REMINDER_SCHEDULE_SETTING];
  const value = raw === undefined ? "" : raw.trim();
  if (value === "") {
    return options.developmentIdentity ? Object.freeze({ enabled: false }) : Object.freeze({ enabled: true, rule: REMINDER_SCHEDULE_DEFAULT });
  }
  if (value === "off") return Object.freeze({ enabled: false });
  const fields = value.split(/ +/);
  if (fields.length !== FIELD_BOUNDS.length || !fields.every((field, index) => isValidField(field, FIELD_BOUNDS[index]))) {
    throw new ReminderScheduleError();
  }
  return Object.freeze({ enabled: true, rule: fields.join(" ") });
}

/* ---- Phase 20 (20-14, 20-15; D-26, D-28; ruling 7; F-B13): starting the run and the email, only where CSRM is enabled ---- */

/** What register() keeps for bootstrap(): the schedule and the email mode, or null when CSRM is not enabled. */
export type CsrmReminderSettings = Readonly<{ schedule: ReminderSchedule; email: CsrmEmailConfig }> | null;

/**
 * The CSRM gate first: a backend serving only lms or iam reads no CSRM reminder or email setting, so a malformed one
 * cannot stop it. On a CSRM boot an invalid schedule, web origin or mail setting fails boot here (20-15; RC2-B1).
 */
export function readCsrmReminderSettings(
  env: ReminderScheduleEnvironment,
  options: Readonly<{ developmentIdentity: boolean; csrmEnabled: boolean; appRoot: string }>,
): CsrmReminderSettings {
  if (!options.csrmEnabled) return null;
  return Object.freeze({
    schedule: readReminderSchedule(env, { developmentIdentity: options.developmentIdentity }),
    email: readCsrmEmailConfig(env, { developmentIdentity: options.developmentIdentity, appRoot: options.appRoot }),
  });
}

type CronStrapi = { cron?: { add: (jobs: Record<string, unknown>) => void } };

/**
 * The daily job on Strapi's cron in Etc/UTC (F-W12: beside the leased job runner, not through it; every write is
 * idempotent through the reminder key and the row locks, so two processes running it write nothing twice). The rule was
 * validated when it was read (readReminderSchedule), which fails boot; Strapi schedules its jobs only when cron starts,
 * after bootstrap, so no next invocation can be read here.
 */
export function registerReminderJob(strapi: unknown, schedule: ReminderSchedule, task: (context: { strapi: unknown }) => Promise<unknown>): boolean {
  if (!schedule.enabled) return false;
  const cron = (strapi as CronStrapi).cron;
  if (!cron) throw new ReminderScheduleError();
  cron.add({ [REMINDER_JOB_NAME]: { task, options: { rule: schedule.rule, tz: REMINDER_TIME_ZONE } } });
  return true;
}

/** Bootstrap's one call: nothing when CSRM is off; otherwise the email sender, the start-up run, then the daily job. */
export async function startCsrmReminders(
  strapi: unknown,
  settings: CsrmReminderSettings,
  now: Date,
  run: Readonly<{ startup: (strapi: unknown, now: Date) => Promise<unknown>; daily: (strapi: unknown) => Promise<unknown> }>,
): Promise<void> {
  if (settings === null) return;
  // 20-15 (D-28): the one sender, before the start-up run, so the run's first claims are sent after they commit.
  createEmailSender(strapi, { config: settings.email });
  await run.startup(strapi, now);
  registerReminderJob(strapi, settings.schedule, ({ strapi: current }) => run.daily(current));
}
