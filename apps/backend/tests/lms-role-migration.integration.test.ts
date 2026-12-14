import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { planRoleOwnershipMigration, type RoleOwnershipPlan } from "../src/bootstrap/migrate-application-roles";
import { ROLE_REFUSALS, roleOwnershipSchema } from "../src/platform/register-role-invariants";
import { bootDisposableStrapi, createDisposableDatabase } from "./helpers/lms-disposable-database";
import {
  APPROVED_ROLE_ATTRIBUTES,
  APPROVED_USER_ATTRIBUTES,
  createOwnershipRuntime,
  createReleaseRuntime,
  productionOwnershipAttributes,
} from "./helpers/lms-platform-migration-runtime";

/*
 * Records 1-5 (plans 01-05g and 01-05h): Role ownership invariants, the ownership migration and the grantsGeneration
 * backfill. Before activation the overlay runtime carries the approved schema; production stays on the legacy schema
 * and must behave exactly as before.
 */

type Doc = { id?: number; documentId: string; [key: string]: unknown };
type DocumentService = {
  findMany: (input?: Record<string, unknown>) => Promise<Doc[]>;
  findOne: (input: Record<string, unknown>) => Promise<Doc | null>;
  create: (input: { data: Record<string, unknown> }) => Promise<Doc>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Doc>;
  delete: (input: { documentId: string }) => Promise<unknown>;
};
type QueryApi = {
  findMany: (input?: Record<string, unknown>) => Promise<Doc[]>;
  findOne: (input: Record<string, unknown>) => Promise<Doc | null>;
  count: (input?: Record<string, unknown>) => Promise<number>;
  update: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
};
type RunningStrapi = {
  documents: (uid: string) => DocumentService;
  db: { query: (uid: string) => QueryApi; getConnection: (table: string) => any; metadata: { get: (uid: string) => any }; dialect: { client: string } };
  contentTypes: Record<string, { attributes: Record<string, unknown> }>;
  destroy: () => Promise<void>;
};

const ROLE = "api::role.role";
const FUNCTION = "api::function.function";
const APPLICATION = "api::application.application";
const USER = "api::idambox-user.idambox-user";
const JOB = "api::idambox-job.idambox-job";
// Only the previous release still has the outbox. Its work is not transferred: the approved replacement deletes it outright.
const LEGACY_OUTBOX = "api::keycloak-sync-outbox.keycloak-sync-outbox";
const jobRows = async (strapi: RunningStrapi) => (await strapi.db.query(JOB).findMany({ orderBy: { id: "asc" } })).map((row) => JSON.stringify(row));
const backendDir = path.resolve(__dirname, "..", "..", "..");

async function roleSnapshot(strapi: RunningStrapi) {
  const roles = await strapi.db.query(ROLE).findMany({
    orderBy: { id: "asc" },
    populate: { functions: { select: ["documentId"] }, idamboxUsers: { select: ["documentId"] } },
  });
  return roles.map((role) => ({
    id: role.id, documentId: role.documentId, name: role.name,
    functions: ((role.functions as Doc[]) ?? []).map((fn) => fn.documentId).sort(),
    members: ((role.idamboxUsers as Doc[]) ?? []).map((user) => user.documentId).sort(),
  }));
}

/** A Role snapshot without the Functions created after `previousFunctions` was read. */
function withoutNewFunctions(snapshot: Awaited<ReturnType<typeof roleSnapshot>>, previousFunctions: Set<string>) {
  return snapshot.map((role) => ({ ...role, functions: role.functions.filter((documentId) => previousFunctions.has(documentId)) }));
}

async function owners(strapi: RunningStrapi) {
  const roles = await strapi.db.query(ROLE).findMany({ orderBy: { id: "asc" }, populate: { application: { select: ["documentId", "slug"] } } });
  return Object.fromEntries(roles.map((role) => [role.name as string, {
    slug: (role.application as Doc | null)?.slug ?? null, birthright: role.birthright, key: role.birthrightApplicationKey ?? null,
    owner: (role.application as Doc | null)?.documentId ?? null,
  }]));
}

const refused = (code: string) => (error: unknown) => error instanceof Error && error.message.includes(code);

/** The release before LMS Phase 1 (legacy slugs, no Role ownership): the revision this phase started from. */
const PREVIOUS_RELEASE = "0cf27f95";

type Database = Awaited<ReturnType<typeof createDisposableDatabase>>;

/** The same database as seen from another runtime directory (SQLite paths resolve from the app root). */
function databaseFor(database: Database, appDir: string): Database {
  if (database.dialect !== "sqlite") return database;
  const file = path.relative(appDir, path.join(backendDir, database.environment.DATABASE_FILENAME));
  return { ...database, environment: { ...database.environment, DATABASE_FILENAME: file } };
}

/** The previous release, seeded, with a registered source service and pending deactivation work. */
async function seedPreviousRelease(database: Database) {
  const release = await createReleaseRuntime(backendDir, PREVIOUS_RELEASE, "previous-release");
  const target = databaseFor(database, release.appDir);
  const legacy = await bootDisposableStrapi<RunningStrapi>(release.appDir, "role_migration",
    { IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true", DATABASE_FILENAME: target.environment.DATABASE_FILENAME ?? "" }, { database: target });
  try {
    const strapi = legacy.strapi;
    assert.ok(!("application" in strapi.contentTypes[ROLE].attributes), "PREVIOUS_RELEASE_HAS_OWNERSHIP");
    const { registerIdentitySource } = require(release.dist("iam/identity/source-registration"));
    const sourceDocumentId = (await registerIdentitySource(strapi, { name: "Role source", username: "role-source", email: "role-source@roles.test", displayName: "Role source" })).documentId as string;
    const person = await strapi.documents(USER).create({ data: { username: "role-person", email: "role-person@roles.test", displayName: "Role person", accountStatus: "active", protected: false } });
    await strapi.documents(USER).update({ documentId: person.documentId, data: { accountStatus: "inactive" } });
    const pending = await strapi.db.query(LEGACY_OUTBOX).findMany({ orderBy: { id: "asc" } });
    assert.ok(pending.length > 0, "PREVIOUS_RELEASE_HAS_NO_PENDING_WORK");
    const before = await roleSnapshot(strapi);
    assert.deepEqual(before.map((role) => role.name).sort(), ["Identity Provisioning", "Requestor", "Security Analyst", "Security Analyst Agent"]);
    assert.ok((await strapi.db.query(APPLICATION).findMany()).some((row) => row.slug === "idambox-csrm"), "PREVIOUS_RELEASE_SLUGS");
    const previousFunctions = new Set(((await strapi.db.query(FUNCTION).findMany({ select: ["documentId"] })) as Doc[]).map((fn) => fn.documentId));
    return { sourceDocumentId, before, previousFunctions };
  } finally {
    await legacy.close();
    await release.cleanup();
  }
}

test("production carries exactly the approved Role and IdamBox User attributes", async () => {
  const production = await productionOwnershipAttributes(backendDir);
  assert.deepEqual(production.role, APPROVED_ROLE_ATTRIBUTES);
  assert.deepEqual(production.user, APPROVED_USER_ATTRIBUTES);
});

test("a previous-release database migrates to owned Roles, preserving every link, and the invariants hold", async () => {
  const database = await createDisposableDatabase(backendDir, "role_migration");
  // The approved schema with the boot's ownership steps removed, so this test runs them itself.
  const runtime = await createOwnershipRuntime(backendDir, "role-migration", { bootMigration: false });
  try {
    const { sourceDocumentId, before } = await seedPreviousRelease(database);

    // The approved schema boots on the same database (slugs migrate at boot); this test then runs invariants,
    // migration and backfill in the release order.
    const target = databaseFor(database, runtime.appDir);
    const booted = await bootDisposableStrapi<RunningStrapi>(runtime.appDir, "role_migration",
      { DATABASE_FILENAME: target.environment.DATABASE_FILENAME ?? "" }, { database: target });
    try {
      const strapi = booted.strapi;
      const invariants = require(runtime.dist("platform/register-role-invariants"));
      const migration = require(runtime.dist("bootstrap/migrate-application-roles"));
      const { resolveSourcePrincipal } = require(runtime.dist("iam/identity/source-principal"));
      assert.equal(invariants.roleOwnershipSchema(strapi), "complete");
      assert.deepEqual(await jobRows(strapi), [], "LEGACY_WORK_TRANSFERRED");
      // Durable work queued before the migration must come through it untouched.
      const { createJobStore } = require(runtime.dist("platform/jobs/store"));
      await createJobStore(strapi).enqueue({ application: "iam", type: "role-migration-probe", dedupeKey: "probe", payload: { probe: true }, payloadVersion: 1 });
      const jobs = await jobRows(strapi);
      assert.equal(jobs.length, 1);

      // Record 2 and 5: what schema sync leaves on existing rows (recorded in the summary).
      const nullBirthright = await strapi.db.query(ROLE).count({ where: { birthright: { $null: true } } });
      const nullGeneration = await strapi.db.query(USER).count({ where: { grantsGeneration: { $null: true } } });
      console.log(`SCHEMA_SYNC_OBSERVATION ${database.dialect} birthrightNull=${nullBirthright} grantsGenerationNull=${nullGeneration}`);

      await invariants.ensureRoleDatabaseInvariants(strapi);
      // A failing step rolls the whole migration back.
      const unchanged = await owners(strapi);
      let steps = 0;
      await assert.rejects(migration.migrateApplicationRoles(strapi, { afterStep: () => { if (++steps === 2) throw new Error("INJECTED_FAILURE"); } }), /INJECTED_FAILURE/);
      assert.deepEqual(await owners(strapi), unchanged, "PARTIAL_OWNERSHIP_COMMITTED");

      const plan = await migration.migrateApplicationRoles(strapi) as RoleOwnershipPlan;
      assert.deepEqual(plan.blocks, []);
      assert.equal(plan.steps[0].applicationSlug, "iam", "IAM_ROLE_NOT_FIRST");
      assert.equal(plan.steps.at(-1)?.birthright, true, "BIRTHRIGHT_NOT_LAST");
      await migration.backfillGrantsGeneration(strapi);
      assert.equal(await strapi.db.query(USER).count({ where: { grantsGeneration: { $null: true } } }), 0);
      await invariants.assertRoleDatabaseInvariants(strapi);

      const applications = Object.fromEntries((await strapi.db.query(APPLICATION).findMany()).map((row) => [row.slug as string, row.documentId]));
      assert.deepEqual(await owners(strapi), {
        "Security Analyst": { slug: "csrm", birthright: false, key: null, owner: applications.csrm },
        "Security Analyst Agent": { slug: "csrm", birthright: false, key: null, owner: applications.csrm },
        Requestor: { slug: "csrm", birthright: true, key: applications.csrm, owner: applications.csrm },
        "Identity Provisioning": { slug: "iam", birthright: false, key: null, owner: applications.iam },
      });
      assert.deepEqual(await roleSnapshot(strapi), before, "IDS_MEMBERS_OR_FUNCTIONS_CHANGED");
      assert.deepEqual(await jobRows(strapi), jobs, "JOBS_CHANGED");
      assert.ok(await resolveSourcePrincipal(strapi, sourceDocumentId), "SOURCE_PRINCIPAL_INVALID");
      assert.deepEqual((await migration.migrateApplicationRoles(strapi)).steps, [], "SECOND_RUN_NOT_NOOP");

      // Records 1-3: the write invariants, through the Document Service.
      const roles = strapi.documents(ROLE);
      const functions = strapi.documents(FUNCTION);
      const analyst = (await roles.findMany({ filters: { name: "Security Analyst" }, populate: { functions: true } }))[0];
      const csrmFunction = (analyst.functions as Doc[])[0];
      const iamFunction = (await functions.findMany({ filters: { application: { slug: "iam" } } }))[0];
      await assert.rejects(roles.create({ data: { name: "Unowned" } }), refused(ROLE_REFUSALS.required));
      await assert.rejects(roles.create({ data: { name: "Mixed", application: applications.csrm, functions: [iamFunction.documentId] } }), refused(ROLE_REFUSALS.mismatch));
      await assert.rejects(functions.update({ documentId: csrmFunction.documentId, data: { application: applications.iam } }), refused(ROLE_REFUSALS.mismatch));
      await assert.rejects(roles.create({ data: { name: "Second csrm birthright", application: applications.csrm, birthright: true } }), refused(ROLE_REFUSALS.conflict));
      await assert.rejects(roles.create({ data: { name: "IAM birthright", application: applications.iam, birthright: true } }), refused(ROLE_REFUSALS.forbiddenApplication));
      await assert.rejects(roles.create({ data: { name: "Forged key", application: applications.lms, birthrightApplicationKey: applications.lms } }), refused(ROLE_REFUSALS.keyMismatch));
      await assert.rejects(strapi.documents(APPLICATION).delete({ documentId: applications.csrm }), refused(ROLE_REFUSALS.inUse));

      // Create, toggle and reassign with Content Manager-shaped relation payloads.
      const lmsRow = await strapi.db.query(APPLICATION).findOne({ where: { slug: "lms" } });
      const lmsRole = await roles.create({ data: { name: "LMS probe", application: { connect: [{ id: lmsRow!.id, documentId: lmsRow!.documentId }], disconnect: [] }, birthright: true } });
      assert.equal((await owners(strapi))["LMS probe"].key, applications.lms);
      await roles.update({ documentId: lmsRole.documentId, data: { birthright: false } });
      assert.equal((await owners(strapi))["LMS probe"].key, null);
      await roles.update({ documentId: lmsRole.documentId, data: { birthright: true } });
      await assert.rejects(roles.update({ documentId: lmsRole.documentId, data: { application: { set: [{ documentId: applications.csrm }] } } }), refused(ROLE_REFUSALS.conflict));
      const compliance = applications["idambox-compliance"];
      await roles.update({ documentId: lmsRole.documentId, data: { application: { disconnect: [{ documentId: applications.lms }], connect: [{ documentId: compliance }] } } });
      assert.deepEqual((await owners(strapi))["LMS probe"], { slug: "idambox-compliance", birthright: true, key: compliance, owner: compliance });
      await assert.rejects(roles.update({ documentId: lmsRole.documentId, data: { application: { disconnect: [{ documentId: compliance }] } } }), refused(ROLE_REFUSALS.required));
      await invariants.assertRoleDatabaseInvariants(strapi);

      // Record 5: grantsGeneration is server-owned.
      const users = strapi.documents(USER);
      await assert.rejects(users.create({ data: { username: "gen-forged", email: "gen-forged@roles.test", displayName: "Forged", accountStatus: "active", protected: false, grantsGeneration: 5 } }), /IAM_IDENTITY_FORBIDDEN/);
      const fresh = await users.create({ data: { username: "gen-fresh", email: "gen-fresh@roles.test", displayName: "Fresh", accountStatus: "active", protected: false } });
      assert.equal((await strapi.db.query(USER).findOne({ where: { documentId: fresh.documentId } }))!.grantsGeneration, 0);
      await assert.rejects(users.update({ documentId: fresh.documentId, data: { grantsGeneration: 1 } }), /IAM_IDENTITY_FORBIDDEN/);
      await users.update({ documentId: fresh.documentId, data: { grantsGeneration: 0, displayName: "Fresh again" } });

      // Key drift and duplicate keys stop the boot-time check.
      const layout = invariants.roleDatabaseLayout(strapi);
      const probe = await strapi.db.query(ROLE).findOne({ where: { name: "LMS probe" } });
      await strapi.db.getConnection(layout.roleTable).where(layout.roleId, probe!.id).update({ [layout.roleKey]: null });
      await assert.rejects(invariants.assertRoleDatabaseInvariants(strapi), refused(ROLE_REFUSALS.keyMismatch));
      await strapi.db.getConnection(layout.roleTable).where(layout.roleId, probe!.id).update({ [layout.roleKey]: compliance });
      await assert.rejects(strapi.db.getConnection(layout.roleTable).where(layout.roleId, analyst.id).update({ [layout.roleKey]: compliance }), /unique|UNIQUE|duplicate/);
      await invariants.assertRoleDatabaseInvariants(strapi);
    } finally {
      await booted.close();
    }
  } finally {
    await database.cleanup();
    await runtime.cleanup();
  }
});

test("a normal boot of this release upgrades a previous-release database in the release order, and a restart changes nothing", async () => {
  const database = await createDisposableDatabase(backendDir, "role_boot");
  try {
    const { sourceDocumentId, before, previousFunctions } = await seedPreviousRelease(database);
    const booted = await bootDisposableStrapi<RunningStrapi>(backendDir, "role_boot",
      { IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true", DATABASE_FILENAME: database.environment.DATABASE_FILENAME ?? "" }, { database });
    try {
      let strapi = booted.strapi;
      const { resolveSourcePrincipal } = require(path.join(backendDir, "dist", "src", "iam", "identity", "source-principal"));
      const applications = Object.fromEntries((await strapi.db.query(APPLICATION).findMany()).map((row) => [row.slug as string, row.documentId]));
      assert.ok(applications.csrm && applications.iam && applications.lms, "SLUGS_NOT_CANONICAL");
      // CSRM Phase 22 (22-04; D-02): this release's catalogue seed adds csrm's Admin Role, owned by csrm, beside the
      // Roles the previous release held.
      const expected = {
        "Security Analyst": { slug: "csrm", birthright: false, key: null, owner: applications.csrm },
        "Security Analyst Agent": { slug: "csrm", birthright: false, key: null, owner: applications.csrm },
        Requestor: { slug: "csrm", birthright: true, key: applications.csrm, owner: applications.csrm },
        "Identity Provisioning": { slug: "iam", birthright: false, key: null, owner: applications.iam },
        Admin: { slug: "csrm", birthright: false, key: null, owner: applications.csrm },
      };
      assert.deepEqual(await owners(strapi), expected);
      // A normal boot also runs this release's catalogue seed, which may grant Functions the previous release did not
      // have. The migration itself keeps every id, member and previous grant, and grants no previous Function anew.
      // Roles this release's seed adds (csrm's Admin, CSRM Phase 22) are not the previous release's to compare.
      const previousRoles = (await roleSnapshot(strapi)).filter((role) => before.some((kept) => kept.documentId === role.documentId));
      const previousGrants = withoutNewFunctions(previousRoles, previousFunctions);
      // CSRM Phase 22 (22-16; D-03): this release's catalogue seed withdraws every explicit grant from the Security Analyst
      // Agent, a role no workflow uses, so it keeps its id and members and holds no Function.
      const expectedPrevious = before.map((role) => (role.name === "Security Analyst Agent" ? { ...role, functions: [] } : role));
      assert.ok(before.some((role) => role.name === "Security Analyst Agent" && role.functions.length > 0), "THE_PREVIOUS_AGENT_HELD_NO_GRANT");
      assert.deepEqual(previousGrants, expectedPrevious, "IDS_MEMBERS_OR_FUNCTIONS_CHANGED");
      const seeded = await roleSnapshot(strapi);
      assert.deepEqual(await jobRows(strapi), [], "LEGACY_WORK_TRANSFERRED");
      assert.equal(await strapi.db.query(USER).count({ where: { grantsGeneration: { $null: true } } }), 0, "GENERATION_NULL_REMAINS");
      assert.ok(await resolveSourcePrincipal(strapi, sourceDocumentId), "SOURCE_PRINCIPAL_INVALID");

      strapi = await booted.restart();
      assert.deepEqual(await owners(strapi), expected, "RESTART_CHANGED_OWNERSHIP");
      assert.deepEqual(await roleSnapshot(strapi), seeded);
      assert.deepEqual((await planRoleOwnershipMigration(strapi as never)).steps, [], "RESTART_NOT_NOOP");
    } finally {
      await booted.close();
    }
  } finally {
    await database.cleanup();
  }
});

/** A read-only planner over a fixed database picture, for every record 4 block. */
function plannerHost(roles: Array<Record<string, unknown>>, applications = [{ documentId: "app-csrm", slug: "csrm" }, { documentId: "app-iam", slug: "iam" }]) {
  return { db: { query: (uid: string) => ({
    findMany: async () => (uid === ROLE ? roles : uid === APPLICATION ? applications : []),
  }) } } as never;
}
const csrm = { documentId: "app-csrm", slug: "csrm" };
const iam = { documentId: "app-iam", slug: "iam" };
const fn = (application: unknown) => ({ documentId: `fn-${Math.random()}`, application });
const source = { roles: [
  { name: "Security Analyst", application: "csrm", birthright: false },
  { name: "Requestor", application: "csrm", birthright: true },
  { name: "Identity Provisioning", application: "iam", birthright: false },
] };

test("every record 4 block is reported with documentIds and nothing is planned to write", async () => {
  const cases: Array<[string, Array<Record<string, unknown>>, { roles: Array<Record<string, unknown>> }?, Array<{ documentId: string; slug: string }>?]> = [
    ["MIXED_APPLICATION", [{ documentId: "r1", name: "Security Analyst", functions: [fn(csrm), fn(iam)] }]],
    ["LMS_ROLE_BEFORE_SEED", [{ documentId: "r1", name: "Student", functions: [] }]],
    ["NO_OWNERSHIP_EVIDENCE", [{ documentId: "r1", name: "Custom", functions: [] }]],
    ["MIXED_APPLICATION", [{ documentId: "r1", name: "Custom", functions: [fn(csrm), fn(iam)] }]],
    ["CONFLICTING_STORED_OWNER", [{ documentId: "r1", name: "Security Analyst", application: iam, functions: [fn(csrm)] }]],
    ["BIRTHRIGHT_CONFLICT", [{ documentId: "r1", name: "Requestor", functions: [fn(csrm)] }, { documentId: "r2", name: "Other", application: csrm, birthright: true, functions: [fn(csrm)] }]],
    ["MISSING_APPLICATION", [{ documentId: "r1", name: "Identity Provisioning", functions: [] }], undefined, [csrm]],
    ["CATALOGUE_OWNER_MISSING", [{ documentId: "r1", name: "Security Analyst", functions: [fn(csrm)] }], { roles: [{ name: "Security Analyst" }] }],
  ];
  for (const [code, roles, catalogue, applications] of cases) {
    const plan = await planRoleOwnershipMigration(plannerHost(roles, applications), (catalogue ?? source) as never);
    assert.ok(plan.blocks.some((block) => block.code === code && block.documentIds.includes("r1")), `${code}_NOT_REPORTED ${JSON.stringify(plan.blocks)}`);
  }
  // Already owned outside the catalogue, with or without Functions (an LMS Role once Phase 3 seeds it): a no-op.
  const settled = await planRoleOwnershipMigration(plannerHost([
    { documentId: "r1", name: "Custom", application: csrm, birthright: false, functions: [] },
    { documentId: "r2", name: "Student", application: { documentId: "app-lms", slug: "lms" }, birthright: true, functions: [] },
  ]), source as never);
  assert.deepEqual([settled.blocks, settled.steps, settled.unchanged], [[], [], 2]);
  const mixedOwned = await planRoleOwnershipMigration(plannerHost([{ documentId: "r1", name: "Custom", application: csrm, birthright: false, functions: [fn(iam)] }]), source as never);
  assert.ok(mixedOwned.blocks.some((block) => block.code === "MIXED_APPLICATION"), "OWNED_MIXED_ADMITTED");
  // A Role that matches no catalogue entry and whose Functions all belong to one Application takes that owner.
  const derived = await planRoleOwnershipMigration(plannerHost([{ documentId: "r1", name: "Custom", functions: [fn(csrm)] }]), source as never);
  assert.deepEqual(derived.blocks, []);
  assert.deepEqual(derived.steps.map((step) => [step.documentId, step.application, step.birthright, step.source]), [["r1", "app-csrm", false, "functions"]]);
});

test("the boot-only before-ownership scope admits only an unowned, non-birthright service Role", async () => {
  const { runBeforeRoleOwnership, serviceRoleOwnedByIam } = await import("../src/platform/register-role-invariants");
  const complete = { db: { metadata: { get: (uid: string) => ({ attributes: uid === ROLE
    ? { application: {}, birthright: {}, birthrightApplicationKey: {} } : { grantsGeneration: {} } }) } } };
  const unowned = { application: null, birthright: null };
  assert.equal(serviceRoleOwnedByIam(complete, unowned), false, "UNOWNED_ADMITTED_OUTSIDE_SCOPE");
  assert.equal(serviceRoleOwnedByIam(complete, { application: { slug: "iam" }, birthright: false }), true);
  await runBeforeRoleOwnership(async () => {
    assert.equal(serviceRoleOwnedByIam(complete, unowned), true);
    assert.equal(serviceRoleOwnedByIam(complete, { application: null, birthright: true }), false);
    assert.equal(serviceRoleOwnedByIam(complete, { application: { slug: "csrm" }, birthright: false }), false);
    assert.equal(serviceRoleOwnedByIam(complete, { application: { slug: "iam" }, birthright: true }), false);
  });
  assert.equal(serviceRoleOwnedByIam({}, unowned), true, "A runtime without metadata reads as legacy");
});
