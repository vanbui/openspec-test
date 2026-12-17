import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import * as navigationLifecycle from "../src/bootstrap/seed-assessment-navigation-lifecycle";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { DEVELOPMENT_FIXTURE_SUBJECTS } from "../src/keycloak/development-fixture-subjects";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Phase 17.1 (D-61): the High and Critical paths need an executive approver to sign in as. Morgan Lee is seeded for
 * development and E2E only, beside Riley Chen behind IDAMBOX_SEED_CSRM and the development identity, with Riley's
 * (and Jane's) claimed-fixture logic, never a plain reconcile: one $or lookup on email, username and the fixed
 * Keycloak subject, a conflict on two matches, created with protected false and grantsGeneration 0 and no explicit
 * role (the Requestor birthright only), an unclaimed match brought back to the persona's values, and never updated
 * while an identity source claims the user, so a reseed keeps the HR-owned values. The fixed subject lives in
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

const APPROVER_EMAIL = "morgan.lee@idambox.com";
const APPROVER_USERNAME = "morgan.lee";
const APPROVER_SUBJECT = "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e04";
const USER_UID = "api::idambox-user.idambox-user";
const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "executive-approver-persona-seed-tests");
const databaseFilename = path.join(databaseDir, `executive-approver-persona-seed-${process.pid}.sqlite`);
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

describe("the executive approver persona seed (D-61)", () => {
  let strapi: RunningStrapi;
  let compiledDir: string;

  const seed = () => withSeedEnvironment(enabled, () => navigationLifecycle.seedAssessmentNavigationLifecycle(strapi as never));

  function approvers(): Promise<Document[]> {
    return strapi.documents(USER_UID).findMany({
      filters: { $or: [{ email: { $eq: APPROVER_EMAIL } }, { username: { $eq: APPROVER_USERNAME } }, { externalSubject: { $eq: APPROVER_SUBJECT } }] },
      populate: { roles: true, identitySource: true },
      limit: 10,
    });
  }

  before(async () => {
    await mkdir(databaseDir, { recursive: true });
    await rm(databaseFilename, { force: true });
    process.env.APP_KEYS = "executive-approver-seed-test-1,executive-approver-seed-test-2";
    process.env.ADMIN_JWT_SECRET = "executive-approver-seed-admin";
    process.env.API_TOKEN_SALT = "executive-approver-seed-api";
    process.env.TRANSFER_TOKEN_SALT = "executive-approver-seed-transfer";
    process.env.ENCRYPTION_KEY = "executive-approver-seed-encryption";
    process.env.JWT_SECRET = "executive-approver-seed-jwt";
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
      (navigationLifecycle as Record<string, unknown>).EXECUTIVE_APPROVER_PERSONA_EMAIL,
      APPROVER_EMAIL,
      "EXECUTIVE_APPROVER_PERSONA_EMAIL_NOT_EXPORTED",
    );
    assert.equal(
      (DEVELOPMENT_FIXTURE_SUBJECTS as Readonly<Record<string, string>>)[APPROVER_EMAIL],
      APPROVER_SUBJECT,
      "EXECUTIVE_APPROVER_FIXTURE_SUBJECT",
    );
    // Phase 22's Admin persona takes …5e05 after this one; no other fixture person may hold Morgan's id.
    const holders = Object.entries(DEVELOPMENT_FIXTURE_SUBJECTS as Readonly<Record<string, string>>).filter(([, id]) => id === APPROVER_SUBJECT).map(([email]) => email);
    assert.deepEqual(holders, [APPROVER_EMAIL], "EXECUTIVE_APPROVER_SUBJECT_SHARED");
  });

  test("the executive approver persona is not seeded without IDAMBOX_SEED_CSRM or without the development identity (T-17.1-60)", async () => {
    for (const values of [
      { ...enabled, seed: undefined },
      { ...enabled, seed: "false" },
      { ...enabled, identity: "false" },
      { ...enabled, identity: undefined },
      { ...enabled, nodeEnv: "production" },
      { ...enabled, environment: "production" },
    ]) await withSeedEnvironment(values, () => navigationLifecycle.seedAssessmentNavigationLifecycle(strapi as never));

    assert.deepEqual(await approvers(), [], "EXECUTIVE_APPROVER_SEEDED_OUTSIDE_DEVELOPMENT");
  });

  test("an unclaimed person holding Morgan's fixed subject is brought back to the persona's values, never duplicated", async () => {
    // A stale local row: the fixed subject survives while its email, username and names drifted, with no identity
    // source. The seed updates that one row; it never creates a second Morgan beside it.
    const stale = await strapi.documents(USER_UID).create({ data: {
      username: "old-morgan", email: "old-morgan@example.test", displayName: "Old Morgan", firstName: "Old", lastName: "Morgan",
      accountStatus: "inactive", externalSubject: APPROVER_SUBJECT, protected: false, grantsGeneration: 0,
    } });

    await seed();

    const users = await approvers();
    assert.equal(users.length, 1, "EXECUTIVE_APPROVER_NOT_EXACTLY_ONE");
    assert.equal(users[0].documentId, stale.documentId, "UNCLAIMED_MATCH_NOT_UPDATED_IN_PLACE");
    assert.equal(users[0].email, APPROVER_EMAIL);
    assert.equal(users[0].username, APPROVER_USERNAME);
    assert.equal(users[0].displayName, "Morgan Lee");
    assert.equal(users[0].accountStatus, "active");
  });

  test("seeding twice leaves one active Morgan Lee with the Requestor birthright only and the fixed Keycloak subject", async () => {
    await seed();
    const [first] = await approvers();
    await seed();

    const users = await approvers();
    assert.equal(users.length, 1, "EXECUTIVE_APPROVER_NOT_EXACTLY_ONE");
    const [morgan] = users;
    assert.equal(morgan.email, APPROVER_EMAIL);
    assert.equal(morgan.username, APPROVER_USERNAME);
    assert.equal(morgan.displayName, "Morgan Lee");
    assert.equal(morgan.firstName, "Morgan");
    assert.equal(morgan.lastName, "Lee");
    assert.equal(morgan.accountStatus, "active");
    assert.equal(morgan.protected, false, "EXECUTIVE_APPROVER_PROTECTED");
    assert.equal(morgan.grantsGeneration, 0, "EXECUTIVE_APPROVER_GRANTS_GENERATION");
    // Provisioning is off and the development identity is on, so the fixed realm id is written (ADR 0004).
    assert.equal(morgan.externalSubject, APPROVER_SUBJECT, "EXECUTIVE_APPROVER_SUBJECT");
    assert.deepEqual((morgan.roles as Document[] | undefined) ?? [], [], "EXECUTIVE_APPROVER_EXPLICIT_ROLES");
    assert.equal(morgan.identitySource ?? null, null);
    assert.deepEqual(stable(morgan), stable(first), "EXECUTIVE_APPROVER_RESEED_CHANGED_VALUES");
  });

  test("a reseed keeps the values of an identity source that claims Morgan (iam's reseed rule)", async () => {
    const [morgan] = await approvers();
    assert.ok(morgan, "EXECUTIVE_APPROVER_NOT_SEEDED");
    const { registerIdentitySource } = require(path.join(compiledDir, "src/iam/identity/source-registration")) as typeof import("../src/iam/identity/source-registration");
    const { resolveSourcePrincipal } = require(path.join(compiledDir, "src/iam/identity/source-principal")) as typeof import("../src/iam/identity/source-principal");
    const { runSourceMutation } = require(path.join(compiledDir, "src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
    const source = await registerIdentitySource(strapi as never, {
      name: "executive-approver-hr", username: "executive-approver-hr-service", email: "executive-approver-hr-service@identity.test", displayName: "Executive approver HR",
    });
    const principal = await resolveSourcePrincipal(strapi as never, source.documentId);
    assert.ok(principal, "EXECUTIVE_APPROVER_SOURCE_PRINCIPAL");
    // The source moves both email and username; the fixed subject still names the same person.
    await runSourceMutation(strapi as never, principal, "replace", morgan.documentId, () => strapi.documents(USER_UID).update({
      documentId: morgan.documentId,
      data: {
        username: "morgan-hr", email: "morgan-hr@identity.test", displayName: "HR Morgan", accountStatus: "active",
        sourceExternalId: "morgan-hr", department: "Operations", identitySource: principal.sourceDocumentId, lastSyncedAt: "2026-11-15T00:00:00.000Z",
      },
    }));
    const read = () => strapi.documents(USER_UID).findOne({ documentId: morgan.documentId, populate: { roles: true, identitySource: true } });
    const claimed = await read();
    assert.equal(claimed?.displayName, "HR Morgan");

    await seed();
    await seed();

    assert.deepEqual(await read(), claimed, "CLAIMED_EXECUTIVE_APPROVER_CHANGED_BY_RESEED");
    assert.equal((await approvers()).length, 1, "CLAIMED_EXECUTIVE_APPROVER_DUPLICATED");
  });

  test("two users matching Morgan's email, username or subject stop the seed with CSRM_FIXTURE_IDENTITY_CONFLICT", async () => {
    const [claimed] = await approvers();
    assert.ok(claimed, "EXECUTIVE_APPROVER_NOT_SEEDED");
    const before = await strapi.documents(USER_UID).findOne({ documentId: claimed.documentId, populate: { roles: true, identitySource: true } });
    // Another person reuses the fixture's old email; the seed must never pick one of the two.
    await strapi.documents(USER_UID).create({ data: {
      username: "new-morgan", email: APPROVER_EMAIL, displayName: "New person", accountStatus: "active", protected: false,
    } });

    await assert.rejects(seed(), /CSRM_FIXTURE_IDENTITY_CONFLICT/);
    assert.deepEqual(
      await strapi.documents(USER_UID).findOne({ documentId: claimed.documentId, populate: { roles: true, identitySource: true } }),
      before,
      "CONFLICTING_SEED_CHANGED_THE_CLAIMED_USER",
    );
  });
});
