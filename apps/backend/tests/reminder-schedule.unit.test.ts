import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";

import { CsrmEmailConfigError, readCsrmEmailConfig } from "../src/csrm/email/email-config";
import { emailSender } from "../src/csrm/email/email-sender";

import {
  REMINDER_JOB_NAME,
  REMINDER_SCHEDULE_DEFAULT,
  REMINDER_TIME_ZONE,
  ReminderScheduleError,
  readCsrmReminderSettings,
  readReminderSchedule,
  registerReminderJob,
  startCsrmReminders,
} from "../src/csrm/reminders/reminder-schedule";

/*
 * 20-02 Task 2 (D-26; ruling 7; research Pitfall 1): the reminder run's configured time. A five-field cron rule of
 * digits, `*`, `,`, `-` and `/`, or `off`; off by default under the development identity, `5 0 * * *` elsewhere;
 * anything else fails boot naming CSRM_REMINDER_SCHEDULE and never its value.
 */

const DEV = { developmentIdentity: true };
const PROD = { developmentIdentity: false };

test("the constants are fixed in code: the default rule, the UTC zone and the job's name", () => {
  assert.equal(REMINDER_SCHEDULE_DEFAULT, "5 0 * * *");
  assert.equal(REMINDER_TIME_ZONE, "Etc/UTC");
  assert.equal(REMINDER_JOB_NAME, "csrmReminderRun");
});

test("unset is off under the development identity (ruling 7) and the default rule elsewhere", () => {
  assert.deepEqual(readReminderSchedule({}, DEV), { enabled: false });
  assert.deepEqual(readReminderSchedule({}, PROD), { enabled: true, rule: "5 0 * * *" });
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "" }, PROD), { enabled: true, rule: "5 0 * * *" });
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "  " }, DEV), { enabled: false });
});

test("off disables the run in both", () => {
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "off" }, DEV), { enabled: false });
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "off" }, PROD), { enabled: false });
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: " off " }, PROD), { enabled: false });
});

test("a valid five-field rule is enabled in both", () => {
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "0 6 * * 1-5" }, DEV), { enabled: true, rule: "0 6 * * 1-5" });
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "0 6 * * 1-5" }, PROD), { enabled: true, rule: "0 6 * * 1-5" });
  for (const rule of ["*/15 * * * *", "0,30 8-17 * * 1-5", "5 0 1 1,4,7,10 *", "59 23 31 12 0", "0 0 * * 7", "0-30/10 * * * *"]) {
    assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: rule }, PROD), { enabled: true, rule }, rule);
  }
  assert.deepEqual(readReminderSchedule({ CSRM_REMINDER_SCHEDULE: "  5   0 * *  * " }, PROD), { enabled: true, rule: "5 0 * * *" });
});

test("anything else throws ReminderScheduleError naming CSRM_REMINDER_SCHEDULE without its value", () => {
  const invalid = [
    "5 0 * *", "@daily", "5 0 * * * *", "2026-10-01", "OFF", "on", "5 0 * * MON", "60 0 * * *", "0 24 * * *",
    "0 0 0 * *", "0 0 32 * *", "0 0 * 13 *", "0 0 * * 8", "5-1 0 * * *", "*/0 * * * *", "1,,2 * * * *", "- * * * *", "5\t0 * * *x",
  ];
  for (const value of invalid) {
    for (const options of [DEV, PROD]) {
      assert.throws(
        () => readReminderSchedule({ CSRM_REMINDER_SCHEDULE: value }, options),
        (error: unknown) => error instanceof ReminderScheduleError
          && error.name === "ReminderScheduleError"
          && error.message.includes("CSRM_REMINDER_SCHEDULE")
          && (value.length < 6 || !error.message.includes(value)),
        value,
      );
    }
  }
});

/* ---- 20-14 Task 3 (D-26; ruling 7; F-B13; F-W12): the daily job and the CSRM gate ---- */

const APP_ROOT = join("/srv", "csrm-backend");
const NO_EMAIL = readCsrmEmailConfig({ NODE_ENV: "production" }, { developmentIdentity: false, appRoot: APP_ROOT });

type AddedJobs = Record<string, { task: unknown; options: { rule: string; tz: string } }>;

function fakeStrapi() {
  const added: AddedJobs[] = [];
  return { added, strapi: { cron: { add: (jobs: Record<string, unknown>) => { added.push(jobs as AddedJobs); } } } };
}

test("registerReminderJob adds csrmReminderRun with the rule in Etc/UTC when enabled, and nothing when off", () => {
  const { added, strapi } = fakeStrapi();
  const task = async () => undefined;
  assert.equal(registerReminderJob(strapi, { enabled: true, rule: "5 0 * * *" }, task), true);
  assert.equal(added.length, 1);
  assert.deepEqual(Object.keys(added[0]), [REMINDER_JOB_NAME]);
  assert.equal(REMINDER_JOB_NAME, "csrmReminderRun");
  assert.deepEqual(added[0][REMINDER_JOB_NAME].options, { rule: "5 0 * * *", tz: "Etc/UTC" });
  assert.equal(added[0][REMINDER_JOB_NAME].task, task);
  assert.equal(registerReminderJob(strapi, { enabled: false }, task), false);
  assert.equal(added.length, 1, "OFF_ADDED_A_JOB");
});

test("registerReminderJob refuses an enabled schedule on a Strapi with no cron, so boot fails", () => {
  assert.throws(() => registerReminderJob({}, { enabled: true, rule: "5 0 * * *" }, async () => undefined), ReminderScheduleError);
});

test("readCsrmReminderSettings with CSRM off reads no CSRM setting, so a malformed one cannot stop an lms or iam boot (F-B13)", () => {
  const malformed = { CSRM_REMINDER_SCHEDULE: "@daily" };
  assert.equal(readCsrmReminderSettings(malformed, { developmentIdentity: false, csrmEnabled: false, appRoot: APP_ROOT }), null);
  assert.equal(readCsrmReminderSettings(malformed, { developmentIdentity: true, csrmEnabled: false, appRoot: APP_ROOT }), null);
  assert.throws(() => readCsrmReminderSettings(malformed, { developmentIdentity: false, csrmEnabled: true, appRoot: APP_ROOT }), ReminderScheduleError);
  assert.deepEqual(readCsrmReminderSettings({}, { developmentIdentity: true, csrmEnabled: true, appRoot: APP_ROOT })?.schedule, { enabled: false });
  assert.deepEqual(readCsrmReminderSettings({}, { developmentIdentity: false, csrmEnabled: true, appRoot: APP_ROOT })?.schedule, { enabled: true, rule: REMINDER_SCHEDULE_DEFAULT });
});

test("startCsrmReminders with no settings runs nothing and adds no job; with settings it awaits the start-up run once, then adds the job (F-B13)", async () => {
  const now = new Date("2026-11-30T00:00:00.000Z");
  const calls: string[] = [];
  const run = {
    startup: async (_strapi: unknown, at: Date) => { calls.push(`startup:${at.toISOString()}`); },
    daily: async () => { calls.push("daily"); },
  };
  const off = fakeStrapi();
  await startCsrmReminders(off.strapi, null, now, run);
  assert.deepEqual(calls, [], "CSRM_OFF_RAN");
  assert.equal(off.added.length, 0, "CSRM_OFF_ADDED_A_JOB");

  const on = fakeStrapi();
  let addedBeforeStartupFinished = false;
  const ordered = {
    startup: async (strapi: unknown, at: Date) => { await Promise.resolve(); addedBeforeStartupFinished = on.added.length > 0; await run.startup(strapi, at); },
    daily: run.daily,
  };
  await startCsrmReminders(on.strapi, { schedule: { enabled: true, rule: "5 0 * * *" }, email: NO_EMAIL }, now, ordered);
  assert.deepEqual(calls, [`startup:${now.toISOString()}`]);
  assert.equal(addedBeforeStartupFinished, false, "JOB_ADDED_BEFORE_THE_STARTUP_RUN");
  assert.equal(on.added.length, 1);
  const job = on.added[0][REMINDER_JOB_NAME];
  await (job.task as (context: { strapi: unknown }) => Promise<unknown>)({ strapi: on.strapi });
  assert.deepEqual(calls, [`startup:${now.toISOString()}`, "daily"], "THE_JOB_DOES_NOT_RUN_THE_DAILY_TRIGGER");

  const disabled = fakeStrapi();
  await startCsrmReminders(disabled.strapi, { schedule: { enabled: false }, email: NO_EMAIL }, now, run);
  assert.equal(disabled.added.length, 0, "A_DISABLED_SCHEDULE_ADDED_A_JOB");
  assert.equal((calls as string[]).filter((call) => call.startsWith("startup")).length, 2, "THE_STARTUP_RUN_DEPENDS_ON_THE_SCHEDULE");
});

/* ---- 20-15 Task 1 (D-28; F-B13): the email settings and the sender exist only where CSRM is enabled ---- */

test("readCsrmReminderSettings reads the email settings only when CSRM is enabled: off, an invalid origin is not read; on, it fails boot naming CSRM_WEB_PUBLIC_ORIGIN (F-B13)", () => {
  const invalid = { CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test/app" };
  assert.equal(readCsrmReminderSettings(invalid, { developmentIdentity: false, csrmEnabled: false, appRoot: APP_ROOT }), null);
  assert.throws(
    () => readCsrmReminderSettings(invalid, { developmentIdentity: false, csrmEnabled: true, appRoot: APP_ROOT }),
    (error: unknown) => error instanceof CsrmEmailConfigError && error.setting === "CSRM_WEB_PUBLIC_ORIGIN" && !error.message.includes("csrm.example.test"),
  );
  const capture = readCsrmReminderSettings({ NODE_ENV: "development" }, { developmentIdentity: true, csrmEnabled: true, appRoot: APP_ROOT });
  assert.equal(capture?.email.mode, "capture");
  assert.equal(capture?.email.captureDir, join(APP_ROOT, ".tmp", "mail"));
});

test("startCsrmReminders with no settings creates no sender, so nothing flushes; with settings it creates the one sender before the start-up run (F-B13)", async () => {
  const now = new Date("2026-11-30T00:00:00.000Z");
  const off = fakeStrapi();
  await startCsrmReminders(off.strapi, null, now, { startup: async () => undefined, daily: async () => undefined });
  assert.equal(emailSender(off.strapi), undefined, "CSRM_OFF_HAS_A_SENDER");
  const on = fakeStrapi();
  let senderAtStartup: unknown = "unset";
  await startCsrmReminders(on.strapi, { schedule: { enabled: false }, email: NO_EMAIL }, now, {
    startup: async (strapi: unknown) => { senderAtStartup = emailSender(strapi); },
    daily: async () => undefined,
  });
  const sender = emailSender(on.strapi);
  assert.ok(sender, "CSRM_ON_HAS_NO_SENDER");
  assert.equal(senderAtStartup, sender, "THE_SENDER_WAS_NOT_CREATED_BEFORE_THE_STARTUP_RUN");
  assert.equal(sender?.config.mode, "none");
});

/*
 * 20-review BT-18 (pilot ruling C, 2026-12-03): boot checks the rule's shape, not that it ever fires (record 2's
 * amendment), so the shipped default is checked here with the library Strapi's cron schedules it with. @strapi/core's
 * cron service hands `{ rule, tz }` to node-schedule's Job.schedule, which parses the rule with cron-parser's
 * parseExpression(rule, { currentDate, tz }). Both are resolved through @strapi/core, so they are the instances boot uses.
 */
type CronInterval = { next: () => { toDate: () => Date } };
type CronParser = { parseExpression: (rule: string, options: { currentDate: Date; tz: string }) => CronInterval };
type ScheduledJob = { schedule: (spec: { rule: string; tz: string }) => boolean; nextInvocation: () => { toDate: () => Date } | null; cancel: () => boolean };
type NodeSchedule = { Job: new (task: () => void) => ScheduledJob };

// @strapi/core is @strapi/strapi's dependency, not the backend's own: pnpm links it beside @strapi/strapi only, so it is
// resolved from there (a bare require.resolve("@strapi/core") from this package is MODULE_NOT_FOUND, 2026-12-04).
const strapiRequire = createRequire(createRequire(require.resolve("@strapi/strapi")).resolve("@strapi/core"));
const nodeSchedulePath = strapiRequire.resolve("node-schedule");
const nodeSchedule = strapiRequire(nodeSchedulePath) as NodeSchedule;
const cronParser = createRequire(nodeSchedulePath)("cron-parser") as CronParser;
const HOUR_MS = 60 * 60 * 1000;

test("BT-18: the shipped default rule parses with Strapi's cron parser in Etc/UTC and fires within 25 hours of any instant", () => {
  const schedule = readReminderSchedule({}, PROD);
  assert.equal(schedule.enabled, true, "THE_DEFAULT_IS_OFF_OUTSIDE_THE_DEVELOPMENT_IDENTITY");
  const rule = (schedule as { rule: string }).rule;
  assert.equal(rule, REMINDER_SCHEDULE_DEFAULT);
  for (const at of ["2026-12-03T00:04:59.000Z", "2026-12-03T00:05:00.000Z", "2026-12-03T12:00:00.000Z", "2027-02-28T23:59:00.000Z", "2028-02-29T00:05:30.000Z"]) {
    const instant = new Date(at);
    const next = cronParser.parseExpression(rule, { currentDate: instant, tz: REMINDER_TIME_ZONE }).next().toDate();
    const gap = next.getTime() - instant.getTime();
    assert.ok(gap > 0 && gap <= 25 * HOUR_MS, `THE_DEFAULT_RULE_DOES_NOT_FIRE_WITHIN_25_HOURS_OF ${at}: ${next.toISOString()}`);
  }
});

test("BT-18: the job registerReminderJob adds for the default rule schedules on node-schedule, as Strapi's cron.start does, with a next invocation", () => {
  const { added, strapi } = fakeStrapi();
  assert.equal(registerReminderJob(strapi, readReminderSchedule({}, PROD), async () => undefined), true);
  const options = added[0][REMINDER_JOB_NAME].options;
  const job = new nodeSchedule.Job(() => undefined);
  try {
    const before = Date.now();
    assert.equal(job.schedule(options), true, "NODE_SCHEDULE_DID_NOT_SCHEDULE_THE_DEFAULT_RULE");
    const next = job.nextInvocation();
    assert.ok(next, "THE_DEFAULT_RULE_HAS_NO_NEXT_INVOCATION");
    const gap = next.toDate().getTime() - before;
    assert.ok(gap > 0 && gap <= 25 * HOUR_MS, `THE_DEFAULT_RULE_DOES_NOT_FIRE_WITHIN_25_HOURS: ${next.toDate().toISOString()}`);
  } finally {
    job.cancel();
  }
});
