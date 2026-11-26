import assert from "node:assert/strict";
import test from "node:test";

import {
  REMINDER_JOB_NAME,
  REMINDER_SCHEDULE_DEFAULT,
  REMINDER_TIME_ZONE,
  ReminderScheduleError,
  readReminderSchedule,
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
