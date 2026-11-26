import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";

import { createAccessTokenVerifier, createApplicationAccessTokenVerifier } from "../src/keycloak/access-token-verifier";
import { readKeycloakTokenVerificationConfig } from "../src/keycloak/token-verification-config";

const issuer = "https://identity.example.test/realms/idambox";
const base = { IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "true", KEYCLOAK_ISSUER: issuer };
const configured = {
  ...base, KEYCLOAK_TOKEN_CLIENT_IDS: " idambox-csrm , idambox-lms ",
  KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: '{"idambox-csrm":"csrm","idambox-lms":"lms"}',
};

type RealmClient = {
  clientId: string;
  enabled: boolean;
  protocol: string;
  publicClient: boolean;
  clientAuthenticatorType: string;
  secret: string;
  standardFlowEnabled: boolean;
  implicitFlowEnabled: boolean;
  directAccessGrantsEnabled: boolean;
  serviceAccountsEnabled: boolean;
  authorizationServicesEnabled: boolean;
  defaultClientScopes: string[];
  redirectUris: string[];
  webOrigins: string[];
  attributes: Record<string, string>;
  protocolMappers: {
    name: string;
    protocol: string;
    protocolMapper: string;
    consentRequired: boolean;
    config: Record<string, string>;
  }[];
};

for (const [clientId, application, port] of [
  ["idambox-csrm", "csrm", 3000],
  ["idambox-lms", "lms", 3001],
] as const) {
  test(`local realm ${clientId} matches its human binding, confidential flow, scope, audience and redirects`, () => {
    // Tests compile to apps/backend/.tmp/tests-dist/tests; use the repository fixture
    // independently of whether node --test is invoked at the root or in the backend.
    const realm: { realm: string; clients: RealmClient[] } = JSON.parse(readFileSync(
      path.resolve(__dirname, "../../../../../docker/keycloak/import/idambox-realm.json"), "utf8",
    ));
    assert.equal(realm.realm, "idambox");
    const matches = realm.clients.filter((client) => client.clientId === clientId);
    assert.equal(matches.length, 1, "exactly one realm client per accepted id");
    const client = matches[0];
    const config = readKeycloakTokenVerificationConfig(configured)!;
    assert.ok(config.clientIds?.includes(client.clientId));
    assert.equal(config.clientApplications?.[client.clientId], application);
    assert.equal(client.enabled, true);
    assert.equal(client.protocol, "openid-connect");
    assert.equal(client.publicClient, false);
    assert.equal(client.clientAuthenticatorType, "client-secret");
    assert.equal(client.secret, `${clientId}-local-secret`, "existing local-only fixture convention");
    assert.equal(client.standardFlowEnabled, true);
    assert.equal(client.implicitFlowEnabled, false);
    assert.equal(client.directAccessGrantsEnabled, false);
    assert.equal(client.serviceAccountsEnabled, false);
    assert.equal(client.authorizationServicesEnabled, false);
    assert.ok(client.defaultClientScopes.includes("basic"), "access tokens need sub");
    const origin = `http://localhost:${port}`;
    // lms-enrolment-approval-amendment-2 (question 1, A): the LMS client also allows the password-setup return to /sign-in.
    assert.deepEqual(client.redirectUris, clientId === "idambox-lms"
      ? [`${origin}/api/auth/callback/keycloak`, `${origin}/sign-in`] : [`${origin}/api/auth/callback/keycloak`]);
    assert.deepEqual(client.webOrigins, [origin]);
    assert.equal(client.attributes["post.logout.redirect.uris"], origin);
    assert.equal(client.attributes["pkce.code.challenge.method"], "S256");
    assert.deepEqual(client.protocolMappers.filter((mapper) => mapper.protocolMapper === "oidc-audience-mapper"), [{
      name: `${clientId}-audience`,
      protocol: "openid-connect",
      protocolMapper: "oidc-audience-mapper",
      consentRequired: false,
      config: {
        "included.client.audience": clientId,
        "id.token.claim": "false",
        "access.token.claim": "true",
        "introspection.token.claim": "true",
      },
    }]);
  });
}

test("verification off reads only the flag, including with malformed client settings", () => {
  const env = new Proxy({ IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false" }, {
    get(target, key) {
      assert.equal(key, "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION");
      return target.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION;
    },
  });
  assert.equal(readKeycloakTokenVerificationConfig(env), null);
});

test("client lists trim entries, allow multiple clients per human application, and preserve the legacy fallback shape", () => {
  const config = readKeycloakTokenVerificationConfig(configured)!;
  assert.deepEqual(config.clientIds, ["idambox-csrm", "idambox-lms"]);
  assert.deepEqual(config.clientApplications, { "idambox-csrm": "csrm", "idambox-lms": "lms" });
  assert.deepEqual(readKeycloakTokenVerificationConfig({ ...base, KEYCLOAK_TOKEN_CLIENT_ID: "legacy" }), {
    issuer, clientId: "legacy", requestTimeoutMs: 5000,
  });
  const many = readKeycloakTokenVerificationConfig({ ...configured,
    KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: '{"idambox-csrm":"csrm","idambox-lms":"csrm"}',
  });
  assert.equal(many?.clientApplications?.["idambox-lms"], "csrm");
  const boundary = "a".repeat(255);
  assert.deepEqual(readKeycloakTokenVerificationConfig({ ...base, KEYCLOAK_TOKEN_CLIENT_IDS: boundary,
    KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: JSON.stringify({ [boundary]: "lms" }),
  })?.clientIds, [boundary]);
});

test("list precedence warns with variable names only and refuses a conflicting legacy id", () => {
  const warnings: string[] = [];
  const config = readKeycloakTokenVerificationConfig({ ...configured, KEYCLOAK_TOKEN_CLIENT_ID: "idambox-lms" }, (msg) => warnings.push(msg));
  assert.equal(config?.clientId, "idambox-csrm");
  assert.deepEqual(config?.clientIds, ["idambox-csrm", "idambox-lms"]);
  assert.deepEqual(warnings, ["KEYCLOAK_TOKEN_CLIENT_ID is deprecated when KEYCLOAK_TOKEN_CLIENT_IDS is configured."]);
  assert.throws(() => readKeycloakTokenVerificationConfig({ ...configured, KEYCLOAK_TOKEN_CLIENT_ID: "private-client" }),
    { message: "KEYCLOAK_TOKEN_CLIENT_ID is invalid." });
});

const invalidLists = ["", " ", ",", "a,", ",a", "a,,b", "a,a", "a, a", "a b", "a\tb", "a/b", "a@b", "a".repeat(256)];
for (const value of invalidLists) {
  test(`invalid client list form ${invalidLists.indexOf(value)} fails without echoing input`, () => {
    assert.throws(() => readKeycloakTokenVerificationConfig({ ...configured, KEYCLOAK_TOKEN_CLIENT_IDS: value }),
      { message: "KEYCLOAK_TOKEN_CLIENT_IDS is invalid." });
  });
}
const invalidMaps = [undefined, "", "{", "null", "[]", '"private-value"', "1",
  '{}', '{"idambox-csrm":"csrm"}', '{"idambox-csrm":"csrm","idambox-lms":"lms","extra":"csrm"}',
  '{"other":"csrm","idambox-lms":"lms"}', '{"idambox-csrm":1,"idambox-lms":"lms"}',
  '{"idambox-csrm":{},"idambox-lms":"lms"}', '{"idambox-csrm":"iam","idambox-lms":"lms"}',
  '{"idambox-csrm":"unknown","idambox-lms":"lms"}'];
for (const value of invalidMaps) {
  test(`invalid application mapping form ${invalidMaps.indexOf(value)} fails without echoing input`, () => {
    assert.throws(() => readKeycloakTokenVerificationConfig({ ...configured, KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: value }),
      { message: "KEYCLOAK_TOKEN_CLIENT_APPLICATIONS is invalid." });
  });
}
test("a mapping without a list is refused even with a legacy id", () => {
  assert.throws(() => readKeycloakTokenVerificationConfig({ ...base, KEYCLOAK_TOKEN_CLIENT_ID: "legacy",
    KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: '{}',
  }), { message: "KEYCLOAK_TOKEN_CLIENT_APPLICATIONS is invalid." });
});

test("locally signed tokens bind by verified azp and retain every token check and legacy string result", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "test", alg: "RS256" }] });
  const verify = createApplicationAccessTokenVerifier(readKeycloakTokenVerificationConfig(configured)!, keys);
  const now = Math.floor(Date.now() / 1000);
  const sign = (overrides: Record<string, unknown> = {}, alg = "RS256", key = privateKey) => new SignJWT({
    iss: issuer, aud: ["idambox-csrm", "idambox-lms"], azp: "idambox-lms", typ: "Bearer", sub: "person", exp: now + 300, ...overrides,
  }).setProtectedHeader({ alg, kid: "test" }).sign(key);
  assert.deepEqual(await verify(await sign()), { subject: "person", clientId: "idambox-lms", application: "lms" });
  assert.deepEqual(await verify(await sign({ azp: "idambox-csrm" })), { subject: "person", clientId: "idambox-csrm", application: "csrm" });
  const legacyConfig = readKeycloakTokenVerificationConfig({ ...base, KEYCLOAK_TOKEN_CLIENT_ID: "idambox-csrm" })!;
  const legacyToken = await sign({ aud: "idambox-csrm", azp: "idambox-csrm" });
  assert.equal(await createAccessTokenVerifier(legacyConfig, keys)(legacyToken), "person");
  assert.deepEqual(await createApplicationAccessTokenVerifier(legacyConfig, keys)(legacyToken),
    { subject: "person", clientId: "idambox-csrm", application: "csrm" });
  for (const overrides of [
    { azp: undefined }, { azp: 1 }, { azp: "unknown" }, { azp: "" }, { aud: "idambox-csrm" },
    { aud: "unknown" }, { typ: "ID" }, { iss: issuer + "/" }, { sub: "" }, { sub: undefined },
    { exp: now - 60 }, { exp: undefined }, { nbf: now + 60 },
  ]) await assert.rejects(verify(await sign(overrides)), JSON.stringify(overrides));
  assert.equal((await verify(await sign({ exp: now - 2, nbf: now + 2 }))).subject, "person", "five second tolerance");
  await assert.rejects(verify("not-a-token"));
  const other = await generateKeyPair("RS256");
  await assert.rejects(verify(await sign({}, "RS256", other.privateKey)));
  const wrongAlgorithm = await generateKeyPair("RS512");
  await assert.rejects(verify(await sign({}, "RS512", wrongAlgorithm.privateKey)));
});
