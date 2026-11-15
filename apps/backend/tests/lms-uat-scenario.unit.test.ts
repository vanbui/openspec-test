import assert from "node:assert/strict";
import test from "node:test";
import { lmsUatScenarioEnabled, seedLmsUatScenario } from "../src/bootstrap/seed-lms-uat-writing";

test("the UAT scenario needs both exact seed flags and never runs in production outside the showcase and Demo stacks", () => {
  assert.equal(lmsUatScenarioEnabled({ IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "development" }), true);
  for (const stack of ["local", "demo"]) {
    assert.equal(lmsUatScenarioEnabled({ IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "production", IDAMBOX_STACK: stack }), true, stack);
  }
  for (const env of [{}, { IDAMBOX_SEED_LMS: "true" }, { IDAMBOX_SEED_LMS_UAT: "true" }, { IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "1" },
    { IDAMBOX_SEED_LMS: "TRUE", IDAMBOX_SEED_LMS_UAT: "true" }, { IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "production" },
    { IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "production", IDAMBOX_STACK: "production" }]) {
    assert.equal(lmsUatScenarioEnabled(env), false, JSON.stringify(env));
  }
});

test("a disabled scenario touches nothing", async () => {
  const host = new Proxy({}, { get: () => { throw new Error("no database work"); } }) as never;
  assert.equal(await seedLmsUatScenario(host, { IDAMBOX_SEED_LMS: "true" }), false);
});
