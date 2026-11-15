import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { keycloakSubjects, startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import csrmAuthorization from "../src/policies/csrm-authorization";
import type { Core } from "@strapi/strapi";
import { requestedAccessApplication } from "../src/api/csrm-current-user/routes/access";
import { assertApplicationRoutePolicies } from "../src/platform/application-config";

const access = "/api/v1/me/access";
const operation = "GET:/api/v1/me/access";
const denial = "CSRM FunctionAPI access is denied.";
type Doc = { documentId: string; roles?: Doc[] };
type Store = {
  findMany: (input?: unknown) => Promise<Doc[]>;
  create: (input: { data: Record<string, unknown> }) => Promise<Doc>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Doc>;
};

test("query validation rejects non-scalar forms and registration reserves requested for the access route", async () => {
  for (const query of [null, [], "lms", { application: undefined }, { application: ["lms"] }, { application: {} }, { application: 1 }]) {
    assert.throws(() => requestedAccessApplication({ query }), /CSRM access query is invalid/);
  }
  await assert.rejects(() => csrmAuthorization({ query: { application: ["lms"] }, params: {}, state: {} },
    { application: "requested", operation }, { strapi: { documents: () => { throw new Error("Grant loading ran before validation"); } } as unknown as Core.Strapi }), /CSRM access query is invalid/);
  assert.throws(() => assertApplicationRoutePolicies([{ method: "GET", path: "/v1/other", config: {
    policies: [{ name: "global::idambox-app-enabled", config: { application: "requested" } }],
  } }]), /reserved/);
});

test("mounted effective access validates, binds and projects the selected application only", async () => {
  const saved = { ...process.env };
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(publicKey), kid: "access-test", alg: "RS256", use: "sig" };
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}/realms/idambox`;
  Object.assign(process.env, { IDAMBOX_APP_LMS_ENABLED: "true", KEYCLOAK_TOKEN_CLIENT_IDS: "idambox-csrm,idambox-lms",
    KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: '{"idambox-csrm":"csrm","idambox-lms":"lms"}' });
  const harness = await startAuthorizationHttpHarness({ keycloakTokenVerification: { issuer, clientId: "idambox-csrm" } });
  try {
    const token = (application: string, sub: string = keycloakSubjects.analyst) => new SignJWT({
      iss: issuer, typ: "Bearer", azp: `idambox-${application}`, aud: ["idambox-csrm", "idambox-lms"], sub,
    }).setProtectedHeader({ alg: "RS256", kid: "access-test" }).setIssuedAt().setExpirationTime("5m").sign(privateKey);
    const csrm = await token("csrm"), lms = await token("lms");
    const call = (query: string, signed = csrm) => harness.request({ path: access + query,
      init: { headers: { Authorization: `Bearer ${signed}` } } });
    const body = async (query: string, signed = csrm) => {
      const response = await call(query, signed);
      assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
      return response.json();
    };
    const refused = async (query: string, signed = csrm) => {
      const response = await call(query, signed);
      assert.equal(response.status, 403, query);
      assert.equal((await response.json() as { error: { message: string } }).error.message, denial);
    };
    const store = (uid: string) => globalThis.strapi.documents(uid as never) as unknown as Store;
    const subjects: string[] = [...Object.values(keycloakSubjects)];
    for (const [name, documentId] of Object.entries(harness.users)) {
      if (name in keycloakSubjects) continue;
      const subject = `effective-access-${name}`;
      await store("api::idambox-user.idambox-user").update({ documentId, data: { externalSubject: subject } });
      subjects.push(subject);
    }
    const [agent] = await store("api::idambox-user.idambox-user").findMany({ filters: { email: "agent@example.test" } });
    await store("api::idambox-user.idambox-user").update({ documentId: agent.documentId, data: { externalSubject: "effective-access-agent" } });
    subjects.push("effective-access-agent");
    for (const subject of subjects) {
      const signed = await token("csrm", subject);
      const omitted = await call("", signed), explicit = await call("?application=csrm", signed);
      assert.equal(explicit.status, omitted.status, subject);
      assert.deepEqual(await explicit.json(), await omitted.json(), subject);
    }
    for (const query of ["?extra=x", "?application=", "?application=LMS", "?application=lms&application=csrm",
      "?application[]=lms", "?application[x]=lms", "?application=lms&extra=x", "?application=with_underscore",
      "?application=" + "a".repeat(33), "?application=1lms", "?application=%20lms"]) {
      const response = await call(query);
      assert.equal(response.status, 400, query);
      assert.equal((await response.json() as { error: { message: string } }).error.message, "CSRM access query is invalid.");
    }
    await refused("?application=unknown");
    await refused("?application=" + "a".repeat(32));
    await refused("?application=unknown-app");
    await refused("?application=iam");
    await refused("?application=lms");
    await refused("", lms);
    await refused("?application=lms", lms); // No LMS catalogue is seeded in production.
    const csrmBefore = await body("");
    const [existingApplication] = await store("api::application.application").findMany({ filters: { slug: "lms" } });
    const application = existingApplication ?? await store("api::application.application").create({ data: { name: "Test Learning", slug: "lms", applicationStatus: "active" } });
    const [person] = await store("api::idambox-user.idambox-user").findMany({ filters: { email: "bob.doe@idambox.com" }, populate: { roles: true } });
    const api = await store("api::function-api.function-api").create({ data: { name: "Test access", url: operation } });
    const extra = await store("api::function-api.function-api").create({ data: { name: "Test learning read", url: "GET:/api/v1/lms/test-learning" } });
    const fn = await store("api::function.function").create({ data: { name: "Test learning", menuPath: "Learning:Test", application: application.documentId, functionApis: [api.documentId, extra.documentId] } });
    const role = await store("api::role.role").create({ data: { name: "Test learner", application: application.documentId, birthright: false, functions: [fn.documentId] } });
    await store("api::idambox-user.idambox-user").update({ documentId: person.documentId, data: { roles: [...(person.roles ?? []).map(r => r.documentId), role.documentId] } });
    const expected = { data: { displayName: "Bob Doe", functions: [{ name: "Test learning", menuPath: "Learning:Test" }], operations: ["GET:/api/v1/lms/test-learning", operation] } };
    assert.deepEqual(await body("?application=lms", lms), expected);
    assert.deepEqual(await body(""), csrmBefore);
    await store("api::role.role").create({ data: { name: "Test learning birthright", application: application.documentId, birthright: true, functions: [fn.documentId] } });
    assert.deepEqual(await body("?application=lms", lms), expected, "birthright and explicit grants deduplicate");
    assert.deepEqual(await body("?application=lms", await token("lms", keycloakSubjects.owner)), {
      data: { ...expected.data, displayName: "Jane Doe" },
    }, "the selected application birthright is implicit");
    await harness.withBackendFixture(async strapi => {
      await assert.rejects(() => csrmAuthorization({ params: {}, query: { application: "lms" }, state: {
        idamboxUser: { documentId: person.documentId },
        ...{ idamboxClient: { clientId: null, application: "csrm" } },
      } }, { application: "requested", operation }, { strapi }), /CSRM FunctionAPI access is denied/);
    });
    await refused("?application=lms", csrm);
    process.env.IDAMBOX_APP_CSRM_ENABLED = "false";
    assert.deepEqual(await body("?application=lms", lms), expected);
    await refused("?application=csrm");
    process.env.IDAMBOX_APP_CSRM_ENABLED = "true";
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    await refused("?application=lms", lms);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    await store("api::application.application").update({ documentId: application.documentId, data: { applicationStatus: "inactive" } });
    await refused("?application=lms", lms);
    await store("api::application.application").update({ documentId: application.documentId, data: { applicationStatus: "active" } });
    await store("api::idambox-user.idambox-user").update({ documentId: person.documentId, data: { accountStatus: "inactive" } });
    await refused("?application=lms", lms);
  } finally {
    await harness.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});
