import assert from "node:assert/strict";
import test from "node:test";

import * as reminderRun from "../src/csrm/reminders/reminder-run";

/*
 * 20-review BT-15 (D-26; record 2, "The Run"): a step whose subject query fails is counted and the later steps still run,
 * so the run always writes its one structured line; and the daily trigger, like the start-up one, never rejects to the
 * scheduler: a failed daily run is one error line with its trigger.
 */

type Logged = { info: string[]; error: string[] };

function failingStrapi(logged: Logged) {
  const connection = Object.assign(() => { throw new Error("CSRM_TEST_DATABASE_DOWN"); }, { client: { config: { client: "better-sqlite3" } } });
  return {
    db: { connection, transaction: async () => { throw new Error("CSRM_TEST_DATABASE_DOWN"); } },
    documents: () => { throw new Error("CSRM_TEST_DATABASE_DOWN"); },
    log: { info: (message: string) => { logged.info.push(message); }, error: (message: string) => { logged.error.push(message); } },
  };
}

test("BT-15: each step whose subject query fails is one failure, the later steps still run, and the run logs its one line (D-26)", async () => {
  const logged: Logged = { info: [], error: [] };
  const result = await reminderRun.runReminders(failingStrapi(logged), { now: new Date("2026-12-02T09:00:00.000Z"), trigger: "test" });
  // The status drift, the risk reminders, the decisions waiting and the assessment reviews: four steps, each counted once.
  assert.deepEqual(result, { statusesWritten: 0, remindersWritten: 0, failures: 4 });
  assert.equal(logged.info.length, 1, "NOT_ONE_RUN_LINE");
  assert.deepEqual(JSON.parse(logged.info[0]), { event: "csrm.reminders.run", trigger: "test", today: "2026-12-02", statusesWritten: 0, remindersWritten: 0, failures: 4 });
});

test("BT-15: the daily trigger never rejects: a failed daily run is one error line naming its trigger, and nothing else (D-26)", async () => {
  const daily = (reminderRun as unknown as { runDailyReminders?: (strapi: unknown, now: Date) => Promise<unknown> }).runDailyReminders;
  assert.equal(typeof daily, "function", "NO_DAILY_WRAPPER");
  const logged: Logged = { info: [], error: [] };
  // An invalid clock fails the run before any step: the wrapper must still settle, with its one line.
  assert.equal(await daily!(failingStrapi(logged), new Date(Number.NaN)), null);
  assert.deepEqual(logged.error.map((line) => JSON.parse(line)), [{ event: "csrm.reminders.run.failed", trigger: "daily", error: "RangeError" }]);
  assert.ok(logged.error.every((line) => !line.includes("now must be")), "THE_MESSAGE_WAS_LOGGED");
});
