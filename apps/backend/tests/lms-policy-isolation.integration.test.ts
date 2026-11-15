import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import myRequestsRoutes from "../src/api/csrm-assessment-request/routes/my-requests";
import { ApplicationConfigError, assertApplicationRoutePolicies } from "../src/platform/application-config";
import { bootDisposableStrapi } from "./helpers/lms-disposable-database";

/*
 * Plan 01-08 (record 10, option A, P1-21/P1-22): the generic grant gate `global::idambox-function-api` and the CSRM
 * composite. A test-only LMS operation is admitted only for the right application, bound client, enabled application
 * and held grant. The traced CSRM read `GET /api/v1/my_requests` runs csrm-app-enabled, then the composite (generic
 * gate for csrm, then CSRM record scope), with the CSRM route files unchanged.
 */

type Doc = { id: number; documentId: string; [key: string]: unknown };
type Policy = (context: Record<string, unknown>, config: Record<string, unknown>, host: { strapi: unknown }) => Promise<unknown> | unknown;
type RunningStrapi = {
  documents: (uid: string) => { findMany: (input?: Record<string, unknown>) => Promise<Doc[]>; create: (input: { data: Record<string, unknown> }) => Promise<Doc>; update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Doc> };
  db: { query: (uid: string) => { findMany: (input?: Record<string, unknown>) => Promise<Doc[]> } };
  get: (name: string) => { get: (uid: string) => Policy | undefined };
  destroy: () => Promise<void>;
};

const backendDir = path.resolve(__dirname, "..", "..", "..");
const LMS_PROBE = "GET:/api/v1/lms/policy-probe";

test("the generic gate admits a test-only LMS operation only for the right application, client, enablement and grant", async () => {
  const booted = await bootDisposableStrapi<RunningStrapi>(backendDir, "policy_isolation", {
    IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true", IDAMBOX_APP_CSRM_ENABLED: "true", IDAMBOX_APP_LMS_ENABLED: "true",
  });
  const savedLms = process.env.IDAMBOX_APP_LMS_ENABLED;
  try {
    const strapi = booted.strapi;
    const policies = strapi.get("policies");
    const gate = policies.get("global::idambox-function-api")!;
    const composite = policies.get("global::csrm-authorization")!;
    const enabled = policies.get("global::csrm-app-enabled")!;
    assert.equal(typeof policies.get("global::csrm-record-scope"), "function", "RECORD_SCOPE_NOT_REGISTERED");

    const applications = Object.fromEntries((await strapi.db.query("api::application.application").findMany()).map((row) => [row.slug as string, row.documentId]));
    const users = strapi.documents("api::idambox-user.idambox-user");
    const [bob] = await users.findMany({ filters: { email: { $eq: "bob.doe@idambox.com" } }, populate: { roles: true } });
    const [jane] = await users.findMany({ filters: { email: { $eq: "jane.doe@idambox.com" } } });
    const api = await strapi.documents("api::function-api.function-api").create({ data: { name: LMS_PROBE, url: LMS_PROBE } });
    const fn = await strapi.documents("api::function.function").create({ data: { name: "LMS policy probe", application: applications.lms, functionApis: [api.documentId] } });
    const role = await strapi.documents("api::role.role").create({ data: { name: "LMS policy probe", application: applications.lms, birthright: false, functions: [fn.documentId] } });
    await users.update({ documentId: bob.documentId, data: { roles: [...(bob.roles as Doc[]).map((held) => held.documentId), role.documentId] } });

    const call = async (policy: Policy, person: Doc, config: Record<string, unknown>, client?: string | null) => {
      const messages: string[] = [];
      const state: Record<string, unknown> = { idamboxUser: { documentId: person.documentId } };
      if (client !== undefined) state.idamboxClient = { clientId: null, application: client };
      const context = { state, params: {}, query: {}, forbidden: (message: string) => { messages.push(message); } };
      const allowed = await policy(context, config, { strapi });
      return { allowed: allowed === true, messages, state };
    };
    const lmsProbe = { application: "lms", operation: LMS_PROBE };

    assert.equal((await call(gate, bob, lmsProbe, "lms")).allowed, true, "BOUND_GRANTED_CALL_REFUSED");
    const mismatch = await call(gate, bob, lmsProbe, "csrm");
    assert.deepEqual([mismatch.allowed, mismatch.messages], [false, ["LMS FunctionAPI access is denied."]], "CLIENT_MISMATCH_ADMITTED");
    assert.equal((await call(gate, bob, lmsProbe)).allowed, false, "UNBOUND_LMS_CALL_ADMITTED");
    assert.equal((await call(gate, jane, lmsProbe, "lms")).allowed, false, "UNGRANTED_CALL_ADMITTED");
    assert.equal((await call(gate, bob, { application: "lms", operation: "GET:/api/v1/my_requests" }, "lms")).allowed, false, "OTHER_APPLICATION_GRANT_USED");
    assert.equal((await call(gate, bob, { application: "nonexistent", operation: LMS_PROBE }, "lms")).allowed, false);
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    assert.equal((await call(gate, bob, lmsProbe, "lms")).allowed, false, "DISABLED_APPLICATION_ADMITTED");
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";

    // An LMS-bound client is refused on a CSRM route, in CSRM's own sentence.
    const bound = await call(composite, bob, { operation: "GET:/api/v1/my_requests" }, "lms");
    assert.deepEqual([bound.allowed, bound.messages], [false, ["CSRM FunctionAPI access is denied."]], "LMS_CLIENT_ON_CSRM_ROUTE");

    // Tracer: the unchanged route runs csrm-app-enabled, then the composite, which sets CSRM's record-scope facts.
    const [route] = (myRequestsRoutes as { routes: Array<{ method: string; path: string; config: { policies: Array<string | { name: string; config: Record<string, unknown> }> } }> }).routes
      .filter((entry) => entry.method === "GET" && entry.path === "/v1/my_requests");
    assert.deepEqual(route.config.policies.map((policy) => (typeof policy === "string" ? policy : policy.name)), ["global::csrm-app-enabled", "global::csrm-authorization"]);
    assert.equal(enabled({ forbidden: () => undefined }, {}, { strapi }), true);
    const traced = await call(composite, jane, (route.config.policies[1] as { config: Record<string, unknown> }).config, "csrm");
    assert.equal(traced.allowed, true, "TRACED_READ_REFUSED");
    assert.ok(traced.state.csrmAuthorization, "RECORD_SCOPE_DID_NOT_RUN");
    const unbound = await call(composite, jane, (route.config.policies[1] as { config: Record<string, unknown> }).config);
    assert.equal(unbound.allowed, true, "EXISTING_UNBOUND_CSRM_CALLER_REFUSED");
  } finally {
    if (savedLms === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED;
    else process.env.IDAMBOX_APP_LMS_ENABLED = savedLms;
    await booted.close();
  }
});

test("an idambox-function-api route without a known application and an operation stops the boot", () => {
  const route = (config: unknown) => ({ method: "GET", path: "/v1/lms/probe", config: { policies: [{ name: "global::idambox-function-api", config }] } });
  assertApplicationRoutePolicies([route({ application: "lms", operation: LMS_PROBE }) as never]);
  for (const bad of [{ application: "unknown", operation: LMS_PROBE }, { application: "lms" }, { operation: LMS_PROBE }, undefined]) {
    assert.throws(() => assertApplicationRoutePolicies([route(bad) as never]), ApplicationConfigError, JSON.stringify(bad));
  }
  assert.throws(() => assertApplicationRoutePolicies([{ method: "GET", path: "/x", config: { policies: ["global::idambox-function-api"] } }]), ApplicationConfigError);
});
