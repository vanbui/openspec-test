import assert from "node:assert/strict";
import test from "node:test";
import { csrmUatFixturesEnabled, describeSeedPlan, uatSeedAllowed } from "../src/bootstrap/seed-plan";

const DEVELOPMENT_IDENTITY = { NODE_ENV: "development", CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "true" } as const;

/** developmentIdentityEnabled reads process.env, so each case sets exactly those three keys there. */
function withIdentity<T>(values: Partial<Record<keyof typeof DEVELOPMENT_IDENTITY, string>>, run: () => T): T {
  const saved = Object.fromEntries(Object.keys(DEVELOPMENT_IDENTITY).map((key) => [key, process.env[key]]));
  for (const key of Object.keys(DEVELOPMENT_IDENTITY) as (keyof typeof DEVELOPMENT_IDENTITY)[]) {
    if (values[key] === undefined) delete process.env[key]; else process.env[key] = values[key];
  }
  try { return run(); } finally {
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
}

test("UAT data is allowed outside production, and in production only on the showcase and Demo stacks", () => {
  assert.equal(uatSeedAllowed({ NODE_ENV: "development" }), true);
  assert.equal(uatSeedAllowed({ NODE_ENV: "test" }), true);
  assert.equal(uatSeedAllowed({ NODE_ENV: "production", IDAMBOX_STACK: "local" }), true);
  assert.equal(uatSeedAllowed({ NODE_ENV: "production", IDAMBOX_STACK: "demo" }), true);
  for (const stack of [undefined, "", "production", "DEMO"]) assert.equal(uatSeedAllowed({ NODE_ENV: "production", IDAMBOX_STACK: stack }), false, String(stack));
});

test("the CSRM UAT fixtures load with the development identity, or with the exact UAT flag where UAT data is allowed", () => {
  withIdentity(DEVELOPMENT_IDENTITY, () => {
    assert.equal(csrmUatFixturesEnabled({ IDAMBOX_SEED_CSRM: "true" }), true);
    assert.equal(csrmUatFixturesEnabled({ IDAMBOX_SEED_CSRM: "false", IDAMBOX_SEED_CSRM_UAT: "true" }), false);
  });
  withIdentity({ NODE_ENV: "production" }, () => {
    const showcase = { NODE_ENV: "production", IDAMBOX_STACK: "local", IDAMBOX_SEED_CSRM: "true" };
    assert.equal(csrmUatFixturesEnabled({ ...showcase, IDAMBOX_SEED_CSRM_UAT: "true" }), true);
    assert.equal(csrmUatFixturesEnabled(showcase), false);
    assert.equal(csrmUatFixturesEnabled({ ...showcase, IDAMBOX_SEED_CSRM_UAT: "TRUE" }), false);
    assert.equal(csrmUatFixturesEnabled({ ...showcase, IDAMBOX_SEED_CSRM: "false", IDAMBOX_SEED_CSRM_UAT: "true" }), false);
    assert.equal(csrmUatFixturesEnabled({ ...showcase, IDAMBOX_STACK: undefined, IDAMBOX_SEED_CSRM_UAT: "true" }), false);
  });
});

test("the seed plan names what each seed loads, and why one that is off is skipped", () => {
  withIdentity({ NODE_ENV: "production" }, () => {
    const lines = describeSeedPlan({ NODE_ENV: "production", IDAMBOX_STACK: "demo", IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true",
      IDAMBOX_SEED_CSRM_UAT: "true", IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true" });
    assert.equal(lines.length, 7);
    assert.ok(lines.every((line) => line.startsWith("idambox.seed: ")));
    assert.match(lines.find((line) => line.includes("CSRM UAT fixtures"))!, /loading Riley Chen.*\(IDAMBOX_SEED_CSRM_UAT=true\)/);
    // Phase 21 (21-18; D-28): the management metrics records load with the other CSRM UAT fixtures; Phase 22 (22-10;
    // D-19): so do the request lists every development and browser request names.
    assert.match(lines.find((line) => line.includes("CSRM UAT fixtures"))!, /analyst insights and risk register records, the management metrics records and the request lists \(IDAMBOX_SEED_CSRM_UAT=true\)/);
    assert.match(lines.find((line) => line.includes("LMS UAT scenario"))!, /loading a submitted Class A narrative/);
    assert.match(lines.find((line) => line.includes("IAM development"))!, /skipped \(IDAMBOX_SEED_IAM=\(unset\) with NODE_ENV=production\)/);

    const production = describeSeedPlan({ NODE_ENV: "production", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CSRM_UAT: "true",
      IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true" });
    assert.match(production.find((line) => line.includes("CSRM UAT fixtures"))!, /skipped \(NODE_ENV=production outside the showcase and Demo stacks/);
    assert.match(production.find((line) => line.includes("LMS UAT scenario"))!, /skipped \(NODE_ENV=production outside the showcase and Demo stacks/);
    assert.match(production.find((line) => line.includes("core"))!, /skipped \(IDAMBOX_SEED_CORE=\(unset\)\)/);
  });
});
