import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { promises as fs } from "node:fs";
import { assertFixtureGate, assertLocalConfiguration } from "../scripts/lms-uat-fixtures/gates";
import { parseFixtureArguments, runFixtureCli } from "../scripts/lms-uat-fixtures/cli";
import { runFixtures } from "../scripts/lms-uat-fixtures/runner";
import { preflightScenario, executeScenario } from "../scripts/lms-uat-fixtures/scenarios";
import { fixtureReport, scenarioNames } from "../scripts/lms-uat-fixtures/report";
import { containedPath, localExamMailer, privateLinkOutput, quietFixtureOperation } from "../scripts/lms-uat-fixtures/local-transports";

const admitted = { NODE_ENV: "development", IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true",
  DATABASE_CLIENT: "sqlite", IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false",
  STRAPI_TELEMETRY_DISABLED: "true", IDAMBOX_MAIL_PROVIDER: "stub" };

test("fixture gates refuse entry and every helper before runtime load or mutable reads", async () => {
  const saved = { ...process.env };
  let reads = 0, loads = 0;
  const host = new Proxy({}, { get() { reads++; throw new Error("unexpected mutable access"); } }) as never;
  try {
    for (const [key, values] of Object.entries({ NODE_ENV: [undefined, "test", "production", "staging", "Development"],
      IDAMBOX_SEED_LMS: [undefined, "false", "TRUE", "yes", "true "], IDAMBOX_APP_LMS_ENABLED: [undefined, "false", "TRUE", "yes", "true "] })) {
      for (const value of values) {
        Object.assign(process.env, admitted);
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
        assert.throws(() => assertFixtureGate(), /FIXTURE_GATE_REQUIRED/);
        assert.throws(() => assertLocalConfiguration(), /FIXTURE_GATE_REQUIRED/);
        assert.throws(() => parseFixtureArguments([]), /FIXTURE_GATE_REQUIRED/);
        assert.throws(() => fixtureReport([]), /FIXTURE_GATE_REQUIRED/);
        assert.throws(() => localExamMailer(async () => { reads++; }), /FIXTURE_GATE_REQUIRED/);
        await assert.rejects(quietFixtureOperation(async () => { reads++; }), /FIXTURE_GATE_REQUIRED/);
        await assert.rejects(containedPath(process.cwd(), ".tmp/out"), /FIXTURE_GATE_REQUIRED/);
        await assert.rejects(privateLinkOutput(process.cwd(), ".tmp/out"), /FIXTURE_GATE_REQUIRED/);
        for (const scenario of ["published-writing", "rejected-enrolment"] as const) {
          await assert.rejects(preflightScenario(host, scenario, 1), /FIXTURE_GATE_REQUIRED/);
          await assert.rejects(executeScenario(host, scenario, {} as never), /FIXTURE_GATE_REQUIRED/);
        }
        await assert.rejects(executeScenario(host, "published-writing", {} as never), /FIXTURE_GATE_REQUIRED/);
        await assert.rejects(runFixtures(host, { adminId: 1, scenarios: ["published-writing"] }), /FIXTURE_GATE_REQUIRED/);
        await assert.rejects(runFixtureCli([], async () => { loads++; return host; }), /FIXTURE_GATE_REQUIRED/);
      }
    }
    assert.equal(loads, 0); assert.equal(reads, 0);
    Object.assign(process.env, admitted);
    assert.doesNotThrow(() => assertFixtureGate());
    for (const key of ["DATABASE_CLIENT", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION", "STRAPI_TELEMETRY_DISABLED", "IDAMBOX_MAIL_PROVIDER"]) {
      const value = process.env[key]; process.env[key] = "unsafe";
      await assert.rejects(runFixtureCli([], async () => { loads++; return host; }), /FIXTURE_LOCAL_CONFIGURATION_REQUIRED/);
      process.env[key] = value;
    }
    assert.equal(loads, 0);
  } finally { for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved); }
});

test("strict selection, secret-free reports, local delivery and output protection", async () => {
  const saved = { ...process.env }; Object.assign(process.env, admitted);
  const directory = path.join(process.cwd(), ".tmp", `fixture-unit-${process.pid}`);
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    assert.deepEqual(parseFixtureArguments(["--database", ".tmp/lms-uat/example.sqlite", "--admin-id", "3"]).scenarios, [...scenarioNames]);
    for (const args of [[], ["--admin-id", "1"], ["--database", "a", "--admin-id", "0"], ["--database", "a", "--admin-id", "1", "--scenarios", "unknown"],
      ["--database", "a", "--admin-id", "1", "--scenarios", "exam-link,exam-link"], ["--database", "a", "--admin-id", "1", "--reset", "true"],
      ["--database", "a", "--admin-id", "1", "--admin-id", "2"]]) assert.throws(() => parseFixtureArguments(args), /FIXTURE_USAGE/);
    const report = fixtureReport([{ scenario: "published-writing", status: "verified", code: "FIXTURE_STATE_VERIFIED", ids: ["secret sentinel", "a".repeat(24)] }]);
    assert.equal(JSON.stringify(report).includes("secret sentinel"), false);
    assert.equal(report.exitCode, 0);
    assert.equal(fixtureReport([{ scenario: "rejected-enrolment", status: "blocked", code: "FIXTURE_ACTOR_ADMISSION_REFUSED" }]).exitCode, 1);
    await assert.rejects(containedPath(directory, "../escape"), /FIXTURE_PATH_REFUSED/);
    const outside = path.join(directory, "link");
    await fs.symlink(directory, outside, process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(containedPath(directory, "link/secret"), /FIXTURE_PATH_REFUSED/);
    await fs.unlink(outside);
    await assert.rejects(privateLinkOutput(process.cwd(), "package.json"), /FIXTURE_PRIVATE_OUTPUT_UNSUPPORTED|FIXTURE_OUTPUT_NOT_IGNORED/);
    let received = "";
    const link = `http://localhost/exam/${"a".repeat(43)}`;
    await localExamMailer(async value => { received = value; }).send({ to: "person@example.invalid", subject: "Test", html: "<p>Test</p>", text: `Your test link: ${link}\nExpires later` });
    assert.equal(received, link);
    const stdout = process.stdout.write, stderr = process.stderr.write;
    await assert.rejects(quietFixtureOperation(async () => { console.log("private writing sentinel"); console.error("private credential sentinel"); throw new Error("failure"); }), /failure/);
    assert.equal(process.stdout.write, stdout); assert.equal(process.stderr.write, stderr);
    if (process.platform !== "win32") {
      await fs.chmod(directory, 0o700);
      const output = await privateLinkOutput(process.cwd(), path.relative(process.cwd(), path.join(directory, "exam-link")));
      assert.equal(await output.read(), null); await output.write(link);
      assert.equal((await fs.stat(path.join(directory, "exam-link"))).mode & 0o777, 0o600);
      assert.equal(await output.read(), link); await assert.rejects(output.write(link));
    }
  } finally {
    // Exact test-owned directory only.
    await fs.rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved);
  }
});
