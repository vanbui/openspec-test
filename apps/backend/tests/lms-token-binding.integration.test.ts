import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";

import { createApplicationAccessTokenVerifier } from "../src/keycloak/access-token-verifier";
import { readKeycloakTokenVerificationConfig } from "../src/keycloak/token-verification-config";
import csrmDevelopmentIdentity from "../src/middlewares/csrm-development-identity";
import { createKeycloakIdentityMiddleware } from "../src/middlewares/csrm-keycloak-identity";
import { bootDisposableStrapi } from "./helpers/lms-disposable-database";

type Doc = { documentId: string; [key: string]: unknown };
type Policy = (context: Record<string, unknown>, config: Record<string, unknown>, host: { strapi: unknown }) => Promise<unknown>;
type Runtime = {
  destroy: () => Promise<void>;
  documents: (uid: string) => {
    findMany: (input?: Record<string, unknown>) => Promise<Doc[]>;
    create: (input: { data: Record<string, unknown> }) => Promise<Doc>;
    update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Doc>;
  };
  db: { query: (uid: string) => { findMany: () => Promise<Doc[]> } };
  get: (name: string) => { get: (uid: string) => Policy };
};
const issuer = "https://identity.example.test/realms/idambox";
const operation = "GET:/api/v1/lms/token-binding-probe";

test("signed client bindings isolate both applications through registered gates and the development bridge", async () => {
  const saved = { ...process.env };
  const booted = await bootDisposableStrapi<Runtime>(path.resolve(__dirname, "..", "..", ".."), "token_binding", {
    IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true", IDAMBOX_APP_CSRM_ENABLED: "true", IDAMBOX_APP_LMS_ENABLED: "true",
  });
  try {
    const strapi = booted.strapi;
    const host = strapi as unknown as Core.Strapi;
    const users = strapi.documents("api::idambox-user.idambox-user");
    const [bob] = await users.findMany({ filters: { email: { $eq: "bob.doe@idambox.com" } }, populate: { roles: true } });
    const apps = Object.fromEntries((await strapi.db.query("api::application.application").findMany()).map((app) => [app.slug as string, app.documentId]));
    const api = await strapi.documents("api::function-api.function-api").create({ data: { name: operation, url: operation } });
    const fn = await strapi.documents("api::function.function").create({ data: { name: "Token binding probe", application: apps.lms, functionApis: [api.documentId] } });
    const role = await strapi.documents("api::role.role").create({ data: { name: "Token binding probe", application: apps.lms, birthright: false, functions: [fn.documentId] } });
    await users.update({ documentId: bob.documentId, data: { externalSubject: "binding-person", roles: [...(bob.roles as Doc[]).map((held) => held.documentId), role.documentId] } });

    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), alg: "RS256", kid: "test" }] });
    const config = readKeycloakTokenVerificationConfig({
      IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "true", KEYCLOAK_ISSUER: issuer,
      KEYCLOAK_TOKEN_CLIENT_IDS: "csrm-client,lms-client",
      KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: '{"csrm-client":"csrm","lms-client":"lms"}',
    })!;
    const identity = createKeycloakIdentityMiddleware(host, createApplicationAccessTokenVerifier(config, keys));
    const token = (clientId: string, overrides: Record<string, unknown> = {}) => new SignJWT({
      iss: issuer, aud: ["csrm-client", "lms-client"], azp: clientId, sub: "binding-person", typ: "Bearer",
      exp: Math.floor(Date.now() / 1000) + 300, ...overrides,
    }).setProtectedHeader({ alg: "RS256", kid: "test" }).sign(privateKey);
    const gate = strapi.get("policies").get("global::idambox-function-api");
    const composite = strapi.get("policies").get("global::csrm-authorization");
    const call = async (signed: string, application: string, extraHeaders: Record<string, string> = {}) => {
      const headers = { authorization: `Bearer ${signed}`, ...extraHeaders };
      const messages: string[] = [];
      const ctx = {
        get: (name: string) => headers[name.toLowerCase() as keyof typeof headers] ?? "",
        state: {} as Record<string, unknown>, params: {}, query: { application: "lms" },
        forbidden: (message: string) => { messages.push(message); return false; },
      };
      let allowed: unknown;
      await identity(ctx, async () => {
        allowed = await (application === "csrm" ? composite : gate)(ctx,
          application === "csrm" ? { operation: "GET:/api/v1/my_requests" } : { application, operation }, { strapi });
      });
      assert.equal(ctx.get("authorization"), `Bearer ${signed}`, "identity must preserve the transport headers");
      return { status: allowed === true ? 200 : 403, messages, state: ctx.state };
    };
    const csrm = await token("csrm-client");
    const lms = await token("lms-client");
    assert.equal((await call(csrm, "csrm")).status, 200);
    assert.equal((await call(lms, "lms")).status, 200, "the same person holds grants in both applications");
    const crossToLms = await call(csrm, "lms", { "x-idambox-application": "lms" });
    assert.deepEqual([crossToLms.status, crossToLms.messages], [403, ["LMS FunctionAPI access is denied."]]);
    const crossToCsrm = await call(lms, "csrm");
    assert.deepEqual([crossToCsrm.status, crossToCsrm.messages], [403, ["CSRM FunctionAPI access is denied."]]);
    assert.deepEqual(crossToCsrm.state.idamboxClient, { clientId: "lms-client", application: "lms" });
    for (const claims of [{ azp: undefined }, { azp: "unknown" }, { aud: "csrm-client" }, { typ: "ID" },
      { iss: issuer + "/wrong" }, { exp: 1 }, { sub: "unknown-person" }]) {
      const refused = await call(await token("lms-client", claims), "lms");
      assert.equal(refused.status, 403);
      assert.equal(refused.state.idamboxUser, undefined);
      assert.equal(refused.state.idamboxClient, undefined);
      assert.deepEqual(refused.messages, ["LMS FunctionAPI access is denied."]);
    }
    await users.update({ documentId: bob.documentId, data: { accountStatus: "inactive" } });
    assert.equal((await call(lms, "lms")).status, 403);
    await users.update({ documentId: bob.documentId, data: { accountStatus: "active" } });

    Object.assign(process.env, { NODE_ENV: "development", CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "true" });
    const bridge = csrmDevelopmentIdentity(undefined, { strapi: host });
    const context = (header = "x-csrm-dev-identity") => ({ get: (name: string) => name === header ? "bob.doe@idambox.com" : "",
      state: {} as Record<string, unknown>, params: {}, query: {} });
    process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "true";
    const ignored = context();
    await bridge(ignored, async () => undefined);
    assert.deepEqual(ignored.state, {});
    assert.equal((await call("invalid-token", "csrm", { "x-csrm-dev-identity": "bob.doe@idambox.com" })).status, 403);
    process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "false";
    const bridged = context();
    await bridge(bridged, async () => undefined);
    assert.deepEqual(bridged.state.idamboxClient, { clientId: null, application: "csrm" });
    assert.equal(await gate({ ...bridged, forbidden: () => false }, { application: "lms", operation }, { strapi }), false);
    // The LMS web's own header binds the same person to lms: admitted on LMS, refused on CSRM.
    const lmsBridged = context("x-lms-dev-identity");
    await bridge(lmsBridged, async () => undefined);
    assert.deepEqual(lmsBridged.state.idamboxClient, { clientId: null, application: "lms" });
    assert.equal(await gate({ ...lmsBridged, forbidden: () => false }, { application: "lms", operation }, { strapi }), true);
    assert.equal(await composite({ ...lmsBridged, forbidden: () => false }, { operation: "GET:/api/v1/my_requests" }, { strapi }), false);
  } finally {
    await booted.close();
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

test("identity lookup requires one active match and failures clear both identity fields without leaking token details", async () => {
  const binding = { subject: "subject", clientId: "lms-client", application: "lms" as const };
  for (const mode of ["duplicate", "inactive", "unknown", "lookup-error", "token-error"] as const) {
    const warnings: string[] = [];
    const host = {
      documents: () => ({ findMany: async (input: { limit: number }) => {
        assert.equal(input.limit, 2);
        if (mode === "lookup-error") throw new Error("private-token");
        const active = { documentId: "person", accountStatus: "active" };
        return mode === "duplicate" ? [active, active] : mode === "inactive" ? [{ ...active, accountStatus: "inactive" }] : [];
      } }),
      log: { warn: (msg: string) => warnings.push(msg) },
    } as unknown as Core.Strapi;
    const ctx = { get: () => "Bearer private-token", state: { idamboxUser: { documentId: "stale" }, idamboxClient: { clientId: "stale", application: "csrm" } } as Record<string, unknown> };
    await createKeycloakIdentityMiddleware(host, async () => {
      if (mode === "token-error") throw new Error("private-token");
      return binding;
    })(ctx, async () => undefined);
    assert.deepEqual(ctx.state, {});
    assert.equal(warnings.join().includes("private-token"), false);
  }
});

test("an inactive row sharing the subject does not stop the one active IdamBox User from binding (ADR 0004)", async () => {
  const rows = [
    { documentId: "retired", accountStatus: "inactive", externalSubject: "subject" },
    { documentId: "person", accountStatus: "active", externalSubject: "subject" },
  ];
  const host = {
    documents: () => ({ findMany: async ({ filters }: { filters: Record<string, { $eq: string }> }) =>
      rows.filter((row) => Object.entries(filters).every(([key, value]) => (row as Record<string, unknown>)[key] === value.$eq)) }),
    log: { warn: () => undefined },
  } as unknown as Core.Strapi;
  const ctx = { get: () => "Bearer token", state: {} as Record<string, unknown> };
  await createKeycloakIdentityMiddleware(host, async () => ({ subject: "subject", clientId: "lms-client", application: "lms" as const }))(ctx, async () => undefined);
  assert.deepEqual(ctx.state, { idamboxUser: { documentId: "person" }, idamboxClient: { clientId: "lms-client", application: "lms" } });
});
