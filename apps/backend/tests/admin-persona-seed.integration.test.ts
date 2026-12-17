import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import * as navigationLifecycle from "../src/bootstrap/seed-assessment-navigation-lifecycle";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { readEffectiveAccess } from "../src/api/csrm-current-user/services/effective-access";
import { DEVELOPMENT_FIXTURE_SUBJECTS } from "../src/keycloak/development-fixture-subjects";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Phase 22 (22-04; D-26; ruling 22): the Admin to sign in as. Avery Quinn is seeded for development and E2E only,
 * beside Riley Chen and Morgan Lee behind IDAMBOX_SEED_CSRM and the development identity, with their claimed-fixture
 * logic: one $or lookup on email, username and the fixed Keycloak subject, a conflict on two matches, created with
 * protected false and grantsGeneration 0 and exactly the Admin role (with the Requestor birthright, and no Security
 * Analyst grant), an unclaimed match brought back to the persona's values, and never updated while an identity source
 * claims the user, so a reseed keeps the HR-owned values. The fixed subject lives in development-fixture-subjects.ts
 * with the matching realm user (ADR 0004). No change-log recorder exists yet: 22-11 replaces this file's no-row
 * assertion with the seed's role-change assertion.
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

const APPROVER_EMAIL = "avery.quinn@idambox.com";
const APPROVER_USERNAME = "avery.quinn";
const APPROVER_SUBJECT = "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e05";
const ADMIN_ROLE_NAME = "Admin";
const USER_UID = "api::idambox-user.idambox-user";
const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "admin-persona-seed-tests");
const databaseFilename = path.join(databaseDir, `admin-persona-seed-${process.pid}.sqlite`);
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

describe("the Admin persona seed (D-26)", () => {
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
    process.env.APP_KEYS = "admin-persona-seed-test-1,admin-persona-seed-test-2";
    process.env.ADMIN_JWT_SECRET = "admin-persona-seed-admin";
    process.env.API_TOKEN_SALT = "admin-persona-seed-api";
    process.env.TRANSFER_TOKEN_SALT = "admin-persona-seed-transfer";
    process.env.ENCRYPTION_KEY = "admin-persona-seed-encryption";
    process.env.JWT_SECRET = "admin-persona-seed-jwt";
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
      (navigationLifecycle as Record<string, unknown>).ADMIN_PERSONA_EMAIL,
      APPROVER_EMAIL,
      "ADMIN_PERSONA_EMAIL_NOT_EXPORTED",
    );
    assert.equal(
      (DEVELOPMENT_FIXTURE_SUBJECTS as Readonly<Record<string, string>>)[APPROVER_EMAIL],
      APPROVER_SUBJECT,
      "ADMIN_FIXTURE_SUBJECT",
    );
    // No other fixture person may hold Avery's id.
    const holders = Object.entries(DEVELOPMENT_FIXTURE_SUBJECTS as Readonly<Record<string, string>>).filter(([, id]) => id === APPROVER_SUBJECT).map(([email]) => email);
    assert.deepEqual(holders, [APPROVER_EMAIL], "ADMIN_SUBJECT_SHARED");
  });

  test("the Admin persona is not seeded without IDAMBOX_SEED_CSRM or without the development identity", async () => {
    for (const values of [
      { ...enabled, seed: undefined },
      { ...enabled, seed: "false" },
      { ...enabled, identity: "false" },
      { ...enabled, identity: undefined },
      { ...enabled, nodeEnv: "production" },
      { ...enabled, environment: "production" },
    ]) await withSeedEnvironment(values, () => navigationLifecycle.seedAssessmentNavigationLifecycle(strapi as never));

    assert.deepEqual(await approvers(), [], "ADMIN_SEEDED_OUTSIDE_DEVELOPMENT");
  });

  test("an unclaimed person holding Avery's fixed subject is brought back to the persona's values, never duplicated", async () => {
    // A stale local row: the fixed subject survives while its email, username and names drifted, with no identity
    // source. The seed updates that one row; it never creates a second Avery beside it.
    const stale = await strapi.documents(USER_UID).create({ data: {
      username: "old-avery", email: "old-avery@example.test", displayName: "Old Avery", firstName: "Old", lastName: "Avery",
      accountStatus: "inactive", externalSubject: APPROVER_SUBJECT, protected: false, grantsGeneration: 0,
    } });

    await seed();

    const users = await approvers();
    assert.equal(users.length, 1, "ADMIN_NOT_EXACTLY_ONE");
    assert.equal(users[0].documentId, stale.documentId, "UNCLAIMED_MATCH_NOT_UPDATED_IN_PLACE");
    assert.equal(users[0].email, APPROVER_EMAIL);
    assert.equal(users[0].username, APPROVER_USERNAME);
    assert.equal(users[0].displayName, "Avery Quinn");
    assert.equal(users[0].accountStatus, "active");
    assert.deepEqual(((users[0].roles as Document[] | undefined) ?? []).map((role) => role.name), [ADMIN_ROLE_NAME], "UNCLAIMED_ADMIN_ROLES");
  });

  test("seeding twice leaves one active Avery Quinn holding exactly the Admin role and the fixed Keycloak subject", async () => {
    await seed();
    const [first] = await approvers();
    await seed();

    const users = await approvers();
    assert.equal(users.length, 1, "ADMIN_NOT_EXACTLY_ONE");
    const [avery] = users;
    assert.equal(avery.email, APPROVER_EMAIL);
    assert.equal(avery.username, APPROVER_USERNAME);
    assert.equal(avery.displayName, "Avery Quinn");
    assert.equal(avery.firstName, "Avery");
    assert.equal(avery.lastName, "Quinn");
    assert.equal(avery.accountStatus, "active");
    assert.equal(avery.protected, false, "ADMIN_PROTECTED");
    assert.equal(avery.grantsGeneration, 0, "ADMIN_GRANTS_GENERATION");
    // Provisioning is off and the development identity is on, so the fixed realm id is written (ADR 0004).
    assert.equal(avery.externalSubject, APPROVER_SUBJECT, "ADMIN_SUBJECT");
    assert.deepEqual(((avery.roles as Document[] | undefined) ?? []).map((role) => role.name), [ADMIN_ROLE_NAME], "ADMIN_EXPLICIT_ROLES");
    assert.equal(avery.identitySource ?? null, null);
    assert.deepEqual(stable(avery), stable(first), "ADMIN_RESEED_CHANGED_VALUES");
    // Riley and Morgan keep the Requestor birthright only: the roles parameter defaults to none.
    for (const email of ["riley.chen@idambox.com", "morgan.lee@idambox.com"]) {
      const [person] = await strapi.documents(USER_UID).findMany({ filters: { email: { $eq: email } }, populate: { roles: true }, limit: 2 });
      assert.ok(person, `PERSONA_NOT_SEEDED_${email}`);
      assert.deepEqual((person.roles as Document[] | undefined) ?? [], [], `PERSONA_GAINED_A_ROLE_${email}`);
    }
    // 22-11 (D-08, D-26): with no Avery Quinn stored, the persona seed run inside the bootstrap's seed scope, exactly as
    // index.ts runs it, records her Admin assignment once, as the seed's; a reseed records nothing, and Riley's and
    // Morgan's seeds, which grant no explicit role, record nothing.
    const { runWithChangeSource } = require(path.join(compiledDir, "src/csrm/configuration/change-source")) as typeof import("../src/csrm/configuration/change-source");
    const roleChangeRows = (documentId: string) => strapi.documents("api::csrm-configuration-change.csrm-configuration-change").findMany({
      filters: { area: { $eq: "role-assignment" }, subjectRef: { $eq: documentId } }, sort: ["id:asc"], limit: 10,
    });
    const others = await strapi.documents(USER_UID).findMany({ filters: { email: { $in: ["riley.chen@idambox.com", "morgan.lee@idambox.com"] } }, limit: 2 });
    const otherRows = async () => (await Promise.all(others.map((person) => roleChangeRows(person.documentId)))).flat().length;
    const otherRowsBefore = await otherRows();
    await (strapi.documents(USER_UID) as unknown as { delete: (input: { documentId: string }) => Promise<unknown> }).delete({ documentId: avery.documentId });
    assert.deepEqual(await approvers(), [], "ADMIN_STILL_STORED");
    await runWithChangeSource("seed", () => seed());
    const [recorded] = await approvers();
    assert.ok(recorded, "ADMIN_NOT_SEEDED_IN_SCOPE");
    const rows = await roleChangeRows(recorded.documentId);
    assert.equal(rows.length, 1, "ADMIN_SEED_ROLE_CHANGE_NOT_EXACTLY_ONE");
    assert.equal(rows[0].area, "role-assignment");
    assert.equal(rows[0].action, "roles-changed");
    assert.equal(rows[0].origin, "system");
    assert.deepEqual(rows[0].originDetail, { source: "seed" });
    assert.deepEqual((rows[0].changes as { fields?: unknown } | null)?.fields, [{ field: "roles", before: [], after: [ADMIN_ROLE_NAME] }], "ADMIN_SEED_ROLE_CHANGE_FIELDS");
    await runWithChangeSource("seed", () => seed());
    assert.equal((await roleChangeRows(recorded.documentId)).length, 1, "ADMIN_RESEED_WROTE_A_ROLE_CHANGE");
    assert.equal(await otherRows(), otherRowsBefore, "PERSONA_SEED_WROTE_A_ROLE_CHANGE");
  });

  test("the seeded Admin's effective access lists the reference reads and writes and no analyst read (D-02, D-05)", async () => {
    const [avery] = await approvers();
    assert.ok(avery, "ADMIN_NOT_SEEDED");
    const saved = process.env.IDAMBOX_APP_CSRM_ENABLED;
    process.env.IDAMBOX_APP_CSRM_ENABLED = "true";
    try {
      const access = await readEffectiveAccess(strapi as never, { documentId: avery.documentId } as never);
      assert.ok(access.operations.includes("GET:/api/v1/risk_types"), "ADMIN_LACKS_THE_RISK_TYPE_LIST");
      assert.ok(access.operations.includes("POST:/api/v1/risk_types"), "ADMIN_LACKS_THE_RISK_TYPE_CREATE");
      assert.equal(access.operations.includes("GET:/api/v1/assessment_requests"), false, "ADMIN_HOLDS_THE_ANALYST_QUEUE");
    } finally {
      if (saved === undefined) delete process.env.IDAMBOX_APP_CSRM_ENABLED;
      else process.env.IDAMBOX_APP_CSRM_ENABLED = saved;
    }
  });

  test("a reseed keeps the values of an identity source that claims Avery (iam's reseed rule)", async () => {
    const [avery] = await approvers();
    assert.ok(avery, "ADMIN_NOT_SEEDED");
    const { registerIdentitySource } = require(path.join(compiledDir, "src/iam/identity/source-registration")) as typeof import("../src/iam/identity/source-registration");
    const { resolveSourcePrincipal } = require(path.join(compiledDir, "src/iam/identity/source-principal")) as typeof import("../src/iam/identity/source-principal");
    const { runSourceMutation } = require(path.join(compiledDir, "src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
    const source = await registerIdentitySource(strapi as never, {
      name: "admin-persona-hr", username: "admin-persona-hr-service", email: "admin-persona-hr-service@identity.test", displayName: "Admin persona HR",
    });
    const principal = await resolveSourcePrincipal(strapi as never, source.documentId);
    assert.ok(principal, "ADMIN_SOURCE_PRINCIPAL");
    // The source moves both email and username; the fixed subject still names the same person.
    await runSourceMutation(strapi as never, principal, "replace", avery.documentId, () => strapi.documents(USER_UID).update({
      documentId: avery.documentId,
      data: {
        username: "avery-hr", email: "avery-hr@identity.test", displayName: "HR Avery", accountStatus: "active",
        sourceExternalId: "avery-hr", department: "Operations", identitySource: principal.sourceDocumentId, lastSyncedAt: "2026-11-15T00:00:00.000Z",
      },
    }));
    const read = () => strapi.documents(USER_UID).findOne({ documentId: avery.documentId, populate: { roles: true, identitySource: true } });
    const claimed = await read();
    assert.equal(claimed?.displayName, "HR Avery");

    await seed();
    await seed();

    assert.deepEqual(await read(), claimed, "CLAIMED_ADMIN_CHANGED_BY_RESEED");
    assert.equal((await approvers()).length, 1, "CLAIMED_ADMIN_DUPLICATED");
  });

  test("two users matching Avery's email, username or subject stop the seed with CSRM_FIXTURE_IDENTITY_CONFLICT", async () => {
    const [claimed] = await approvers();
    assert.ok(claimed, "ADMIN_NOT_SEEDED");
    const before = await strapi.documents(USER_UID).findOne({ documentId: claimed.documentId, populate: { roles: true, identitySource: true } });
    // Another person reuses the fixture's old email; the seed must never pick one of the two.
    await strapi.documents(USER_UID).create({ data: {
      username: "new-avery", email: APPROVER_EMAIL, displayName: "New person", accountStatus: "active", protected: false,
    } });

    await assert.rejects(seed(), /CSRM_FIXTURE_IDENTITY_CONFLICT/);
    assert.deepEqual(
      await strapi.documents(USER_UID).findOne({ documentId: claimed.documentId, populate: { roles: true, identitySource: true } }),
      before,
      "CONFLICTING_SEED_CHANGED_THE_CLAIMED_USER",
    );
  });
});
