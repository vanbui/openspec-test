import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";

import { createIamJobHandler, createIamJobRegistry } from "../src/iam/keycloak-sync/job-handler";
import { createWritingFeedbackHandler } from "../src/lms/writing/feedback-handler";
import { composeProductionJobs, productionJobsFor } from "../src/platform/jobs/production-registry";
import { defineJobHandler } from "../src/platform/jobs/registry";

const PROVISIONING = {
  IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "http://127.0.0.1:1", KEYCLOAK_REALM: "fixture",
  KEYCLOAK_ADMIN_CLIENT_ID: "fixture", KEYCLOAK_ADMIN_CLIENT_SECRET: "fixture-secret", KEYCLOAK_REQUEST_TIMEOUT_MS: "10",
  IDAMBOX_KEYCLOAK_SYNC_ATTEMPT_MS: "100", IDAMBOX_KEYCLOAK_SYNC_LEASE_MS: "1200",
};
const OFF = { IDAMBOX_KEYCLOAK_PROVISIONING: "false" };

/** A host with the LMS advisory guard marker (unless refused) and the given writing configuration. */
function host(options: { guard?: boolean; writing?: unknown } = {}): Core.Strapi {
  const entityManager: Record<string | symbol, unknown> = {};
  if (options.guard !== false) entityManager[Symbol.for("idambox.lms.advisory-relation-guard")] = true;
  return { db: { entityManager }, log: { info: () => undefined, warn: () => undefined },
    config: { get: (key: string) => key === "ai" ? { writingFeedback: options.writing ?? {} } : undefined } } as never;
}
/** Exactly what index.ts composes, for one environment. */
function compose(strapi: Core.Strapi, environment: Record<string, string>) {
  return composeProductionJobs(strapi, [createIamJobHandler(strapi, environment), createWritingFeedbackHandler(strapi, environment)], environment);
}

test("the IAM registry wrapper is unchanged and the extracted handler is the same frozen identity handler", () => {
  for (const environment of [PROVISIONING, OFF]) {
    const registry = createIamJobRegistry(host(), environment);
    assert.equal(registry.size, 1);
    const wrapped = registry.resolve("iam", "keycloak-sync")!;
    const handler = createIamJobHandler(host(), environment);
    assert.equal(Object.isFrozen(handler), true);
    assert.deepEqual([handler.application, handler.type, handler.payloadVersion, handler.attemptMs],
      [wrapped.application, wrapped.type, wrapped.payloadVersion, wrapped.attemptMs]);
    assert.equal(handler.eligible(), environment === PROVISIONING);
    assert.equal(wrapped.eligible(), environment === PROVISIONING);
    assert.equal(registry.resolve("lms", "writing-feedback"), undefined);
  }
});

test("both handlers stay registered in every mode; one worker is eligible when either application is", () => {
  const cases = [
    { name: "neither", environment: { ...OFF, IDAMBOX_APP_LMS_ENABLED: "false" }, iam: false, writing: false },
    { name: "IAM only", environment: { ...PROVISIONING, IDAMBOX_APP_LMS_ENABLED: "false" }, iam: true, writing: false },
    { name: "LMS only", environment: { ...OFF, IDAMBOX_APP_LMS_ENABLED: "true" }, iam: false, writing: true },
    { name: "both", environment: { ...PROVISIONING, IDAMBOX_APP_LMS_ENABLED: "true" }, iam: true, writing: true },
  ];
  for (const { name, environment, iam, writing } of cases) {
    const strapi = host();
    const jobs = compose(strapi, environment);
    assert.equal(jobs.registry.size, 2, name);
    assert.equal(jobs.registry.resolve("iam", "keycloak-sync")?.eligible(), iam, name);
    assert.equal(jobs.registry.resolve("lms", "writing-feedback")?.eligible(), writing, name);
    // Types never cross applications.
    assert.equal(jobs.registry.resolve("lms", "keycloak-sync"), undefined, name);
    assert.equal(jobs.registry.resolve("iam", "writing-feedback"), undefined, name);
    assert.equal(jobs.eligible, iam || writing, name);
    assert.equal(productionJobsFor(strapi), jobs, name);
  }
});

test("an unusable writing setup is ineligible without disabling identity work", () => {
  const broken = [
    { name: "invalid configuration", strapi: host({ writing: { provider: "unknown-provider" } }) },
    { name: "deadline does not fit", strapi: host({ writing: { requestTimeoutMs: "290000" } }) },
    { name: "advisory guard not installed", strapi: host({ guard: false }) },
    { name: "configuration unreadable", strapi: { ...host(), config: { get: () => { throw new Error("config"); } } } as never },
  ];
  for (const { name, strapi } of broken) {
    const both = compose(strapi, { ...PROVISIONING, IDAMBOX_APP_LMS_ENABLED: "true" });
    assert.equal(both.registry.resolve("lms", "writing-feedback")?.eligible(), false, name);
    assert.equal(both.registry.resolve("iam", "keycloak-sync")?.eligible(), true, name);
    assert.equal(both.eligible, true, name);
    assert.equal(compose(strapi, { ...OFF, IDAMBOX_APP_LMS_ENABLED: "true" }).eligible, false, name);
  }
});

test("a handler whose eligibility throws counts as ineligible and never hides another eligible handler", () => {
  const throwing = defineJobHandler({ application: "lms", type: "throws", payloadVersion: 1, attemptMs: 1000,
    schema: { parse: (value: unknown) => value }, eligible: () => { throw new Error("eligibility"); }, handle: async () => undefined });
  const strapi = host();
  assert.equal(composeProductionJobs(strapi, [throwing], { IDAMBOX_APP_LMS_ENABLED: "true" }).eligible, false);
  assert.equal(composeProductionJobs(strapi, [throwing, createIamJobHandler(strapi, PROVISIONING)],
    { ...PROVISIONING, IDAMBOX_APP_LMS_ENABLED: "true" }).eligible, true);
  // An eligible handler of a disabled application does not start a worker.
  const lmsOnly = defineJobHandler({ application: "lms", type: "always", payloadVersion: 1, attemptMs: 1000,
    schema: { parse: (value: unknown) => value }, eligible: () => true, handle: async () => undefined });
  assert.equal(composeProductionJobs(strapi, [lmsOnly], { IDAMBOX_APP_LMS_ENABLED: "false" }).eligible, false);
});

test("composition refuses duplicate types, as the registry always has", () => {
  const strapi = host();
  assert.throws(() => composeProductionJobs(strapi, [createIamJobHandler(strapi, OFF), createIamJobHandler(strapi, OFF)], OFF),
    /JOB_REGISTRY_INVALID/);
});
