import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import * as navigationLifecycle from "../src/bootstrap/seed-assessment-navigation-lifecycle";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { DEVELOPMENT_FIXTURE_SUBJECTS } from "../src/keycloak/development-fixture-subjects";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Phase 17 (D-67): the journey needs a first-line risk owner who is not the Requestor. Riley Chen is seeded for
 * development and E2E only, beside Maya and Sam behind IDAMBOX_SEED_CSRM and the development identity, with Jane's
 * claimed-fixture logic: one $or lookup on email, username and the fixed Keycloak subject, a conflict on two matches,
 * created with protected false and grantsGeneration 0 and no explicit role (the Requestor birthright only), and never
 * updated while an identity source claims the user, so a reseed keeps the HR-owned values. The fixed subject lives in
 * development-fixture-subjects.ts with the matching realm user (ADR 0004).
 */

type Document = { documentId: string; [key: string]: unknown };
type DocumentService = {
  findMany: (input: Record<string, unknown>) => Promise<Document[]>;
  findOne: (input: Record<string, unknown>) => Promise<Document | null>;
  create: (input: { data: Record<string, unknown> }) => Promise<Document>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Document>;
};
type RunningStrapi = {
  documents: (uid: string) => DocumentService;
  destroy: () => Promise<void>;
};

const RISK_OWNER_EMAIL = "riley.chen@idambox.com";
const RISK_OWNER_SUBJECT = "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03";
const USER_UID = "api::idambox-user.idambox-user";
const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "risk-owner-persona-seed-tests");
const databaseFilename = path.join(databaseDir, `risk-owner-persona-seed-${process.pid}.sqlite`);
const enabled = { nodeEnv: "development", environment: "development", identity: "true", seed: "true" };
const originalEnvironment = new Map(
  ["NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CORE", "IDAMBOX_SEED_IAM", "DATABASE_CLIENT", "DATABASE_FILENAME", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION"]
    .map((name) => [name, process.env[name]] as const),
);

async function withSeedEnvironment(
  values: { nodeEnv?: string; environment?: string; identity?: string; seed?: string },
  action: () => Promise<void>,
) {
  const entries = [
    ["NODE_ENV", values.nodeEnv],
    ["CSRM_ENVIRONMENT", values.environment],
    ["CSRM_DEV_IDENTITY", values.identity],
    ["IDAMBOX_SEED_CSRM", values.seed],
  ] as const;
  const previous = new Map(entries.map(([name]) => [name, process.env[name]]));
  for (const [name, value] of entries) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    await action();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

/** The stored values a reseed may not change; the update and publish timestamps move on every unclaimed reseed. */
function stable(document: Document | null | undefined): Record<string, unknown> | null {
  if (!document) return null;
  const { updatedAt: _updatedAt, publishedAt: _publishedAt, ...rest } = document;
  return rest;
}

describe("the risk owner persona seed (D-67)", () => {
  let strapi: RunningStrapi;
  let compiledDir: string;

  const seed = () => withSeedEnvironment(enabled, () => navigationLifecycle.seedAssessmentNavigationLifecycle(strapi as never));

  function riskOwners(): Promise<Document[]> {
    return strapi.documents(USER_UID).findMany({
      filters: { $or: [{ email: { $eq: RISK_OWNER_EMAIL } }, { username: { $eq: "riley.chen" } }, { externalSubject: { $eq: RISK_OWNER_SUBJECT } }] },
      populate: { roles: true, identitySource: true },
      limit: 10,
    });
  }

  before(async () => {
    await mkdir(databaseDir, { recursive: true });
    await rm(databaseFilename, { force: true });
    process.env.APP_KEYS = "risk-owner-seed-test-1,risk-owner-seed-test-2";
    process.env.ADMIN_JWT_SECRET = "risk-owner-seed-admin";
    process.env.API_TOKEN_SALT = "risk-owner-seed-api";
    process.env.TRANSFER_TOKEN_SALT = "risk-owner-seed-transfer";
    process.env.ENCRYPTION_KEY = "risk-owner-seed-encryption";
    process.env.JWT_SECRET = "risk-owner-seed-jwt";
    process.env.DATABASE_CLIENT = "sqlite";
    process.env.DATABASE_FILENAME = path.relative(appDir, databaseFilename);
    process.env.IDAMBOX_SEED_CSRM = "false";
    process.env.IDAMBOX_SEED_CORE = "false";
    process.env.IDAMBOX_SEED_IAM = "false";
    process.env.STRAPI_DISABLE_UPDATE_NOTIFICATION = "true";
    // Tests never reach Keycloak, whatever the developer .env enables.
    process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "false";
    process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "false";
    process.env.STRAPI_ADMIN_AUTO_OPEN = "false";

    const strapiPackage = require("@strapi/strapi") as {
      compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
      createStrapi: (options: { appDir: string; distDir: string }) => RunningStrapi & { load: () => Promise<RunningStrapi> };
    };
    const compiled = await compileBackendOnce(appDir, strapiPackage.compileStrapi);
    compiledDir = compiled.distDir;
    strapi = await strapiPackage.createStrapi(compiled).load();
    (strapi as unknown as { cron?: { destroy?: () => void } }).cron?.destroy?.();

    process.env.IDAMBOX_SEED_CSRM = "true";
    await seedCsrmData(strapi as never);
    process.env.IDAMBOX_SEED_CSRM = "false";
  });

  after(async () => {
    if (strapi) await strapi.destroy();
    await rm(databaseFilename, { force: true });
    for (const [name, value] of originalEnvironment) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  test("the persona's email and fixed Keycloak subject are named once, for the seed and the realm import", () => {
    assert.equal(
      (navigationLifecycle as Record<string, unknown>).RISK_OWNER_PERSONA_EMAIL,
      RISK_OWNER_EMAIL,
      "RISK_OWNER_PERSONA_EMAIL_NOT_EXPORTED",
    );
    assert.equal(
      (DEVELOPMENT_FIXTURE_SUBJECTS as Readonly<Record<string, string>>)[RISK_OWNER_EMAIL],
      RISK_OWNER_SUBJECT,
      "RISK_OWNER_FIXTURE_SUBJECT",
    );
  });

  test("the risk owner persona is not seeded without IDAMBOX_SEED_CSRM or without the development identity (T-17-03)", async () => {
    for (const values of [
      { ...enabled, seed: undefined },
      { ...enabled, seed: "false" },
      { ...enabled, identity: "false" },
      { ...enabled, identity: undefined },
      { ...enabled, nodeEnv: "production" },
      { ...enabled, environment: "production" },
    ]) await withSeedEnvironment(values, () => navigationLifecycle.seedAssessmentNavigationLifecycle(strapi as never));

    assert.deepEqual(await riskOwners(), [], "RISK_OWNER_SEEDED_OUTSIDE_DEVELOPMENT");
  });

  test("seeding twice leaves one active Riley Chen with the Requestor birthright only and the fixed Keycloak subject", async () => {
    await seed();
    const [first] = await riskOwners();
    await seed();

    const users = await riskOwners();
    assert.equal(users.length, 1, "RISK_OWNER_NOT_EXACTLY_ONE");
    const [riley] = users;
    assert.equal(riley.email, RISK_OWNER_EMAIL);
    assert.equal(riley.username, "riley.chen");
    assert.equal(riley.displayName, "Riley Chen");
    assert.equal(riley.firstName, "Riley");
    assert.equal(riley.lastName, "Chen");
    assert.equal(riley.accountStatus, "active");
    assert.equal(riley.protected, false, "RISK_OWNER_PROTECTED");
    assert.equal(riley.grantsGeneration, 0, "RISK_OWNER_GRANTS_GENERATION");
    // Provisioning is off and the development identity is on, so the fixed realm id is written (ADR 0004).
    assert.equal(riley.externalSubject, RISK_OWNER_SUBJECT, "RISK_OWNER_SUBJECT");
    assert.deepEqual((riley.roles as Document[] | undefined) ?? [], [], "RISK_OWNER_EXPLICIT_ROLES");
    assert.equal(riley.identitySource ?? null, null);
    assert.deepEqual(stable(riley), stable(first), "RISK_OWNER_RESEED_CHANGED_VALUES");
  });

  test("a reseed keeps the values of an identity source that claims Riley (iam's reseed rule)", async () => {
    const [riley] = await riskOwners();
    assert.ok(riley, "RISK_OWNER_NOT_SEEDED");
    const { registerIdentitySource } = require(path.join(compiledDir, "src/iam/identity/source-registration")) as typeof import("../src/iam/identity/source-registration");
    const { resolveSourcePrincipal } = require(path.join(compiledDir, "src/iam/identity/source-principal")) as typeof import("../src/iam/identity/source-principal");
    const { runSourceMutation } = require(path.join(compiledDir, "src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
    const source = await registerIdentitySource(strapi as never, {
      name: "risk-owner-hr", username: "risk-owner-hr-service", email: "risk-owner-hr-service@identity.test", displayName: "Risk owner HR",
    });
    const principal = await resolveSourcePrincipal(strapi as never, source.documentId);
    assert.ok(principal, "RISK_OWNER_SOURCE_PRINCIPAL");
    // The source moves both email and username; the fixed subject still names the same person.
    await runSourceMutation(strapi as never, principal, "replace", riley.documentId, () => strapi.documents(USER_UID).update({
      documentId: riley.documentId,
      data: {
        username: "riley-hr", email: "riley-hr@identity.test", displayName: "HR Riley", accountStatus: "active",
        sourceExternalId: "riley-hr", department: "Payroll", identitySource: principal.sourceDocumentId, lastSyncedAt: "2026-11-06T00:00:00.000Z",
      },
    }));
    const read = () => strapi.documents(USER_UID).findOne({ documentId: riley.documentId, populate: { roles: true, identitySource: true } });
    const claimed = await read();
    assert.equal(claimed?.displayName, "HR Riley");

    await seed();
    await seed();

    assert.deepEqual(await read(), claimed, "CLAIMED_RISK_OWNER_CHANGED_BY_RESEED");
    assert.equal((await riskOwners()).length, 1, "CLAIMED_RISK_OWNER_DUPLICATED");
  });

  test("two users matching Riley's email, username or subject stop the seed with CSRM_FIXTURE_IDENTITY_CONFLICT", async () => {
    const [claimed] = await riskOwners();
    assert.ok(claimed, "RISK_OWNER_NOT_SEEDED");
    const before = await strapi.documents(USER_UID).findOne({ documentId: claimed.documentId, populate: { roles: true, identitySource: true } });
    // Another person reuses the fixture's old email; the seed must never pick one of the two.
    await strapi.documents(USER_UID).create({ data: {
      username: "new-riley", email: RISK_OWNER_EMAIL, displayName: "New person", accountStatus: "active", protected: false,
    } });

    await assert.rejects(seed(), /CSRM_FIXTURE_IDENTITY_CONFLICT/);
    assert.deepEqual(
      await strapi.documents(USER_UID).findOne({ documentId: claimed.documentId, populate: { roles: true, identitySource: true } }),
      before,
      "CONFLICTING_SEED_CHANGED_THE_CLAIMED_USER",
    );
  });
});

/*
 * D-68 and D-75: every later Phase 17 integration test, and the matrix's seventh caller, calls as a first-line risk
 * owner who is not the Requestor. The harness identity holds the Requestor role only, so it reads exactly what any
 * Requestor reads.
 */
describe("the harness risk-owner identity (D-68, D-75)", () => {
  let harness: AuthorizationHttpHarness;
  const ACCESS = "/api/v1/me/access?application=csrm";

  before(async () => {
    harness = await startAuthorizationHttpHarness();
  });

  after(async () => {
    if (harness) await harness.close();
  });

  async function readAccess(response: Response): Promise<{ displayName: string; operations: string[] }> {
    assert.equal(response.status, 200, "RISK_OWNER_ACCESS_STATUS");
    return ((await response.json()) as { data: { displayName: string; operations: string[] } }).data;
  }

  test("identities.riskOwner is an active Requestor-only user who reads /me/access with the Requestor's operations only", async () => {
    const identities = harness.identities as Readonly<Record<string, string | undefined>>;
    const users = harness.users as Readonly<Record<string, string | undefined>>;
    assert.equal(identities.riskOwner, "risk-owner", "RISK_OWNER_IDENTITY_LABEL");
    const riskOwnerId = users.riskOwner;
    assert.ok(riskOwnerId, "RISK_OWNER_USER_MISSING");

    const stored = await harness.withBackendFixture((backend) => backend.documents(USER_UID as never).findOne({
      documentId: riskOwnerId, populate: { roles: true },
    } as never)) as unknown as Document | null;
    assert.equal(stored?.email, "risk.owner@example.test");
    assert.equal(stored?.username, "risk-owner");
    assert.equal(stored?.displayName, "Risk Owner");
    assert.equal(stored?.accountStatus, "active");
    assert.deepEqual(((stored?.roles as Document[] | undefined) ?? []).map((role) => role.name), ["Requestor"], "RISK_OWNER_ROLES");

    const requestor = await readAccess(await harness.request({ path: ACCESS, identity: harness.identities.otherRequestor }));
    const viaBearer = await readAccess(await harness.request({ path: ACCESS, identity: identities.riskOwner }));
    assert.equal(viaBearer.displayName, "Risk Owner");
    assert.deepEqual([...viaBearer.operations].sort(), [...requestor.operations].sort(), "RISK_OWNER_OPERATIONS_NOT_THE_REQUESTORS");
    assert.equal(viaBearer.operations.includes("GET:/api/v1/risks"), false, "RISK_OWNER_HOLDS_AN_ANALYST_OPERATION");

    // The development identity header names the same person by email, as the web's development session does.
    const viaHeader = await readAccess(await harness.request({
      path: ACCESS, init: { headers: { "x-csrm-dev-identity": "risk.owner@example.test" } },
    }));
    assert.equal(viaHeader.displayName, "Risk Owner");
    assert.deepEqual([...viaHeader.operations].sort(), [...requestor.operations].sort(), "RISK_OWNER_HEADER_OPERATIONS");
  });
});
