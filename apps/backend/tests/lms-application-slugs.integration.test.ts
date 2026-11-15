import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { markAdministrationBoot } from "../src/bootstrap/boot-mode";
import {
  ApplicationSlugMigrationError,
  migrateApplicationSlugs,
  planApplicationSlugMigration,
  reverseApplicationSlugs,
} from "../src/bootstrap/migrate-application-slugs";
import { APPLICATION_SLUGS, LEGACY_APPLICATION_SLUG_MAPPINGS } from "../src/platform/application-slugs";
import { bootDisposableStrapi } from "./helpers/lms-disposable-database";

/*
 * Record 8 (docs/contract-gaps/lms-application-slugs.md), plans 01-05 and 01-05e: the Application slug migration
 * renames in place, keeps documentIds and Function links, is a no-op the second time, refuses every blocked state
 * without writing, rolls back as a whole, and reverses only in an administration boot.
 */

type Row = { id: number; documentId: string; name: string; slug: string; applicationStatus: string; functions?: Array<{ id: number }> };
type QueryApi = {
  findMany: (input: Record<string, unknown>) => Promise<Row[]>;
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  delete: (input: { where: Record<string, unknown> }) => Promise<unknown>;
};
type RunningStrapi = {
  db: { query: (uid: string) => QueryApi };
  log: { info: (message: string) => void };
  destroy: () => Promise<void>;
};

const APPLICATION = "api::application.application";
const appDir = path.resolve(__dirname, "..", "..", "..");
const legacyOf = Object.fromEntries(LEGACY_APPLICATION_SLUG_MAPPINGS.map((mapping) => [mapping.canonical, mapping.legacy]));

async function snapshot(strapi: RunningStrapi) {
  const rows = await strapi.db.query(APPLICATION).findMany({ populate: { functions: { select: ["id"] } }, orderBy: { id: "asc" } });
  return rows.map((row) => ({ id: row.id, documentId: row.documentId, name: row.name, slug: row.slug, applicationStatus: row.applicationStatus,
    functions: (row.functions ?? []).map((fn) => fn.id).sort((a, b) => a - b) }));
}

function withSlugsMapped(rows: Awaited<ReturnType<typeof snapshot>>, map: (slug: string) => string) {
  return rows.map((row) => ({ ...row, slug: map(row.slug) }));
}

const toCanonical = (slug: string) => LEGACY_APPLICATION_SLUG_MAPPINGS.find((mapping) => mapping.legacy === slug)?.canonical ?? slug;

/** Bring a seeded database to the legacy slugs it had before record 8, whichever release seeded it. */
async function ensureLegacy(strapi: RunningStrapi) {
  const rows = await snapshot(strapi);
  if (rows.some((row) => row.slug in legacyOf)) {
    markAdministrationBoot();
    await reverseApplicationSlugs(strapi as never);
  }
}

// Runs first: markAdministrationBoot below lasts for the rest of this process.
test("the reverse mapping refuses outside an administration boot, before reading anything", async () => {
  const untouchable = new Proxy({}, { get: () => { throw new Error("REVERSE_TOUCHED_STRAPI"); } });
  await assert.rejects(reverseApplicationSlugs(untouchable as never),
    (error: unknown) => error instanceof ApplicationSlugMigrationError && error.message === "APPLICATION_SLUG_REVERSE_ADMINISTRATION_ONLY");
});

for (const core of [true, false]) {
  test(`seeded legacy slugs migrate in place, then no-op, then reverse (core seed ${core ? "on" : "off"})`, async () => {
    const booted = await bootDisposableStrapi<RunningStrapi>(appDir, `slugs_core_${core ? "on" : "off"}`, {
      IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: core ? "true" : "false",
    });
    const { strapi } = booted;
    try {
      await ensureLegacy(strapi);
      const before = await snapshot(strapi);
      const slugs = before.map((row) => row.slug);
      assert.ok(slugs.includes("idambox-csrm") && slugs.includes("idambox-iam"), `LEGACY_ROWS_MISSING_${booted.dialect}`);
      assert.equal(slugs.includes("idambox-lms"), core, "CORE_LMS_ROW");
      assert.ok(before.find((row) => row.slug === "idambox-csrm")!.functions.length > 0, "CSRM_FUNCTIONS_NOT_SEEDED");

      const plan = await migrateApplicationSlugs(strapi as never);
      assert.deepEqual(plan.blocks, []);
      assert.equal(plan.steps[0].from, "idambox-iam", "IAM_NOT_FIRST");
      const after = await snapshot(strapi);
      assert.deepEqual(after, withSlugsMapped(before, toCanonical), `MIGRATION_CHANGED_MORE_THAN_SLUGS_${booted.dialect}`);
      for (const slug of [APPLICATION_SLUGS.CSRM, APPLICATION_SLUGS.IAM]) assert.ok(after.some((row) => row.slug === slug));

      const again = await migrateApplicationSlugs(strapi as never);
      assert.deepEqual(again.steps, [], "SECOND_RUN_NOT_NOOP");
      assert.deepEqual(await snapshot(strapi), after);

      markAdministrationBoot();
      await reverseApplicationSlugs(strapi as never);
      assert.deepEqual(await snapshot(strapi), before, "REVERSE_DID_NOT_RESTORE");
    } finally {
      await booted.close();
    }
  });
}

test("every blocked state refuses without writing, and a failure rolls every rename back", async () => {
  const booted = await bootDisposableStrapi<RunningStrapi>(appDir, "slugs_blocks");
  const { strapi } = booted;
  const applications = strapi.db.query(APPLICATION);
  const created: number[] = [];
  const create = async (name: string, slug: string) => {
    const row = await applications.create({ data: { name, slug, applicationStatus: "active", documentId: `slug-test-${created.length}-${Date.now()}` } });
    created.push(row.id);
    return row;
  };
  const reset = async () => {
    for (const id of created.splice(0)) await applications.delete({ where: { id } });
  };
  const expectBlocked = async (code: string, documentIds: string[]) => {
    const before = await snapshot(strapi);
    const plan = await planApplicationSlugMigration(strapi as never, "forward");
    assert.ok(plan.blocks.some((block) => block.code === code && documentIds.every((id) => block.documentIds.includes(id))),
      `${code}_NOT_REPORTED ${JSON.stringify(plan.blocks)}`);
    await assert.rejects(migrateApplicationSlugs(strapi as never),
      (error: unknown) => error instanceof ApplicationSlugMigrationError && error.message.includes(code));
    assert.deepEqual(await snapshot(strapi), before, `${code}_WROTE`);
    await reset();
  };
  try {
    // The slug migration runs before the boot ensures the slug unique index, so it must handle a database without it:
    // drop that index here to reach the duplicate cases.
    const { roleDatabaseLayout } = await import("../src/platform/register-role-invariants");
    const slugIndex = roleDatabaseLayout(strapi as never).uniqueColumns[0];
    await (strapi as unknown as { db: { getSchemaConnection: () => { alterTable: (table: string, work: (table: { dropUnique: (columns: string[], name: string) => void }) => void) => Promise<void> } } })
      .db.getSchemaConnection().alterTable(slugIndex.table, (table) => table.dropUnique([slugIndex.column], slugIndex.index));
    // Seeds are off; the boot itself left no Application rows.
    assert.deepEqual(await snapshot(strapi), []);
    assert.deepEqual((await planApplicationSlugMigration(strapi as never, "forward")).steps, [], "EMPTY_NOT_NOOP");

    let a = await create("IdamBox IAM", "idambox-iam");
    let b = await create("IdamBox IAM Copy", "iam");
    await expectBlocked("COLLISION", [a.documentId, b.documentId]);

    a = await create("IdamBox CSRM", "idambox-csrm");
    b = await create("Another CSRM", "idambox-csrm");
    await expectBlocked("DUPLICATE_SLUG", [a.documentId, b.documentId]);

    a = await create("IdamBox CSRM", "csrm");
    b = await create("Second CSRM", "csrm");
    await expectBlocked("DUPLICATE_SLUG", [a.documentId, b.documentId]);

    a = await create("Gate IAM", "idambox-iam");
    await expectBlocked("MIXED_MAPPING", [a.documentId]);

    a = await create("IdamBox LMS", "learning");
    await expectBlocked("MIXED_MAPPING", [a.documentId]);

    // A block on one mapping stops the others too.
    await create("IdamBox CSRM", "idambox-csrm");
    a = await create("Gate IAM", "idambox-iam");
    await expectBlocked("MIXED_MAPPING", [a.documentId]);

    // Rollback: the second rename fails, so the first is undone.
    await create("IdamBox IAM", "idambox-iam");
    await create("IdamBox CSRM", "idambox-csrm");
    const before = await snapshot(strapi);
    let steps = 0;
    await assert.rejects(migrateApplicationSlugs(strapi as never, {
      afterStep: () => { if (++steps === 2) throw new Error("INJECTED_FAILURE"); },
    }), /INJECTED_FAILURE/);
    assert.equal(steps, 2);
    assert.deepEqual(await snapshot(strapi), before, "PARTIAL_MIGRATION_COMMITTED");
    await reset();

    // An already-migrated row is left alone, whatever its name.
    a = await create("IAM", "iam");
    assert.deepEqual((await planApplicationSlugMigration(strapi as never, "forward")), { direction: "forward", steps: [], blocks: [] });
    await reset();
  } finally {
    await reset().catch(() => undefined);
    await booted.close();
  }
});

test("the fixture helper follows the seed slugs and supplies Role ownership only on the approved schema", async () => {
  const { FIXTURE_APPLICATION_SLUGS, roleOwnership, roleOwnershipSupported, unitRoleOwnership } = await import("./helpers/lms-application-role-fixtures");
  const seed = await import("../src/bootstrap/seed-csrm-data");
  assert.deepEqual({ ...FIXTURE_APPLICATION_SLUGS }, { csrm: seed.CSRM_APPLICATION_SLUG, iam: seed.IAM_APPLICATION_SLUG });

  const legacy = { contentTypes: { "api::role.role": { attributes: { name: {}, functions: {} } } } } as never;
  assert.equal(roleOwnershipSupported(legacy), false);
  assert.deepEqual(roleOwnership(legacy, "app-doc"), {}, "LEGACY_PAYLOAD_CHANGED");

  const approved = { contentTypes: { "api::role.role": { attributes: { name: {}, application: {}, birthright: {} } } } } as never;
  assert.equal(roleOwnershipSupported(approved), true);
  assert.deepEqual(roleOwnership(approved, "app-doc"), { application: "app-doc", birthright: false });
  assert.deepEqual(roleOwnership(approved, "app-doc", { birthright: true }), { application: "app-doc", birthright: true });
  assert.throws(() => roleOwnership(approved, ""), /ROLE_FIXTURE_OWNER_REQUIRED/, "MISSING_OWNER_MASKED");
  assert.deepEqual(unitRoleOwnership("iam"), { application: { slug: "iam", applicationStatus: "active" }, birthright: false });
});

type UserDocuments = {
  create: (input: { data: Record<string, unknown> }) => Promise<{ documentId: string }>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<unknown>;
};

test("the boot migrates legacy slugs in place with a registered source service and pending outbox work, and refuses a blocked state", async () => {
  const booted = await bootDisposableStrapi<RunningStrapi & { documents: (uid: string) => UserDocuments }>(appDir, "slugs_boot", {
    IDAMBOX_SEED_CSRM: "true",
  });
  try {
    let strapi = booted.strapi;
    // The seed already writes canonical slugs; the boot ran the forward migration as a no-op.
    assert.ok((await snapshot(strapi)).every((row) => !(row.slug in Object.fromEntries(LEGACY_APPLICATION_SLUG_MAPPINGS.map((m) => [m.legacy, 1])))));

    // The production modules the running instance uses, so issued principals and write contexts match.
    const dist = (module: string) => require(path.join(appDir, "dist", "src", module));
    const { registerIdentitySource } = dist("iam/identity/source-registration");
    const source = await registerIdentitySource(strapi, { name: "Slug source", username: "slug-source", email: "slug-source@slugs.test", displayName: "Slug source" });
    const person = await strapi.documents("api::idambox-user.idambox-user").create({
      data: { username: "slug-person", email: "slug-person@slugs.test", displayName: "Slug person", accountStatus: "active", protected: false },
    });
    await strapi.documents("api::idambox-user.idambox-user").update({ documentId: person.documentId, data: { accountStatus: "inactive" } });
    const outbox = async () => (await strapi.db.query("api::idambox-job.idambox-job").findMany({ orderBy: { id: "asc" } }))
      .map((row) => JSON.stringify(row));
    const pending = await outbox();
    assert.ok(pending.length > 0, "NO_PENDING_JOB_FIXTURE");
    const canonical = await snapshot(strapi);

    // Back to the previous release's slugs, then a normal boot migrates them.
    markAdministrationBoot();
    await reverseApplicationSlugs(strapi as never);
    const legacy = await snapshot(strapi);
    assert.deepEqual(legacy, withSlugsMapped(canonical, (slug) => legacyOf[slug] ?? slug));
    strapi = await booted.restart();
    assert.deepEqual(await snapshot(strapi), canonical, "BOOT_DID_NOT_MIGRATE_IN_PLACE");
    assert.deepEqual(await outbox(), pending, "JOBS_CHANGED");
    const { resolveSourcePrincipal } = dist("iam/identity/source-principal");
    assert.ok(await resolveSourcePrincipal(strapi, source.documentId), "SOURCE_PRINCIPAL_INVALID_AFTER_MIGRATION");

    // A blocked state writes nothing and refuses the next boot.
    await reverseApplicationSlugs(strapi as never);
    await strapi.db.query(APPLICATION).create({ data: { name: "IdamBox CSRM Copy", slug: "csrm", applicationStatus: "active", documentId: "slug-test-stray" } });
    const blocked = await snapshot(strapi);
    await assert.rejects(migrateApplicationSlugs(strapi as never), /APPLICATION_SLUG_MIGRATION_BLOCKED: COLLISION idambox-csrm->csrm/);
    assert.deepEqual(await snapshot(strapi), blocked, "BLOCKED_MIGRATION_WROTE");
    await assert.rejects(booted.restart(), /APPLICATION_SLUG_MIGRATION_BLOCKED/, "BLOCKED_STATE_BOOTED");
  } finally {
    await booted.close().catch(() => undefined);
  }
});
