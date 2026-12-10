import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { seedRequestLists } from "../src/bootstrap/seed-request-lists";
import { runWithChangeSource } from "../src/csrm/configuration/change-source";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-11; D-08; ADMIN-08; ruling 19; 22-RESEARCH §1): every change to who holds a CSRM role is recorded where
 * the identity records are written, whichever side of the user-role relation the write names, with its operator. The
 * proof needs no panel login: a Strapi admin session is the request context the admin strategies set
 * (`state.auth.strategy.name` `admin` with `state.user`), run around a Document Service write exactly as the Content
 * Manager makes it. Rows are found by their subject (Pitfall 7), because the harness's own identities write rows too.
 * lms's and iam's roles never enter CSRM's change log (ruling 19; P22-E1 item 3). A write with no admin session reads
 * as the system's, with the seed scope's source or `unattributed`, and a rolled-back write leaves no row.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Rows = {
  findOne: (query: Json) => Promise<Json | null>;
  findMany: (query: Json) => Promise<Json[]>;
  count: (query?: Json) => Promise<number>;
};
type Documents = {
  create: (input: Json) => Promise<Json>;
  update: (input: Json) => Promise<Json>;
  delete: (input: Json) => Promise<Json>;
  findOne: (input: Json) => Promise<Json | null>;
};
type Backend = {
  db: { query: (uid: string) => Rows; transaction: <T>(work: () => Promise<T>) => Promise<T> };
  documents: (uid: string) => Documents;
  requestContext: { run: <T>(context: unknown, work: () => T) => T };
};

const USER_UID = "api::idambox-user.idambox-user";
const ROLE_UID = "api::role.role";
const APPLICATION_UID = "api::application.application";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

const OPERATOR = Object.freeze({ id: 1, firstname: "Ida", lastname: "Ops", email: "ida@example.test" });
const ADMIN_SESSION = Object.freeze({ state: { auth: { strategy: { name: "admin" } }, user: OPERATOR } });

let sequence = 0;
function tag(): string {
  sequence += 1;
  return `${process.pid}-${sequence}`;
}

function backendOf(h: Harness): Promise<Backend> {
  return h.withBackendFixture(async (backend) => backend as unknown as Backend);
}

/** As the Content Manager writes it: inside the admin strategy's request context. */
function inAdminPanel<T>(backend: Backend, work: () => Promise<T>): Promise<T> {
  return backend.requestContext.run(ADMIN_SESSION, work);
}

async function roleNamed(backend: Backend, name: string, slug: string): Promise<string> {
  const role = await backend.db.query(ROLE_UID).findOne({ where: { name, application: { slug } }, select: ["documentId"] });
  assert.ok(role, `ROLE_MISSING_${name}`);
  return String(role.documentId);
}

/** lms's Parent role, made here when the harness's catalogue has none (the harness seeds CSRM only). */
async function lmsParentRole(backend: Backend): Promise<string> {
  const existing = await backend.db.query(ROLE_UID).findOne({ where: { name: "Parent", application: { slug: "lms" } }, select: ["documentId"] });
  if (existing) return String(existing.documentId);
  let application = await backend.db.query(APPLICATION_UID).findOne({ where: { slug: "lms" }, select: ["documentId"] });
  if (!application) {
    application = await backend.documents(APPLICATION_UID).create({ data: { name: "IdamBox LMS", slug: "lms", applicationStatus: "active" } });
  }
  const role = await backend.documents(ROLE_UID).create({ data: { name: "Parent", application: application.documentId, birthright: false } });
  return String(role.documentId);
}

/** A person of this test's own, holding the given roles, written with no request context. */
async function person(backend: Backend, label: string, roles: string[] = []): Promise<Json> {
  const suffix = tag();
  return backend.documents(USER_UID).create({ data: {
    username: `role-change-${label}-${suffix}`, email: `role-change-${label}-${suffix}@example.test`,
    firstName: "Rory", lastName: `Change ${suffix}`, displayName: `Rory Change ${suffix}`,
    accountStatus: "active", protected: false, grantsGeneration: 0, roles,
  } });
}

/** The role-assignment rows of one subject, oldest first. */
async function rowsFor(backend: Backend, documentId: unknown): Promise<Json[]> {
  return backend.db.query(CHANGE_UID).findMany({
    where: { area: "role-assignment", subjectRef: String(documentId) },
    orderBy: [{ id: "asc" }],
  });
}

function fieldsOf(row: Json): Json[] {
  return ((row.changes as Json | null)?.fields as Json[] | undefined) ?? [];
}

function assertPanelRow(row: Json, subject: Json, fields: Json[]): void {
  assert.equal(row.area, "role-assignment");
  assert.equal(row.subjectType, "user");
  assert.equal(row.subjectRef, subject.documentId);
  assert.equal(row.subjectLabel, `${subject.firstName} ${subject.lastName}`);
  assert.equal(row.action, "roles-changed");
  assert.deepEqual(fieldsOf(row), fields);
  assert.equal(row.origin, "identity-platform");
  assert.deepEqual(row.originDetail, { operator: { id: 1, name: "Ida Ops", email: "ida@example.test" } });
  assert.equal(row.actorLabel, "Ida Ops");
}

test("a CSRM role granted from the role's side in the admin panel writes one row with its operator", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const user = await person(backend, "grant");
  assert.deepEqual(await rowsFor(backend, user.documentId), [], "a new person with no CSRM role is not recorded");

  await inAdminPanel(backend, () => backend.documents(ROLE_UID).update({ documentId: analystRole, data: { idamboxUsers: { connect: [user.documentId] } } }));

  const rows = await rowsFor(backend, user.documentId);
  assert.equal(rows.length, 1, "ONE_ROW_FOR_THE_GRANT");
  assertPanelRow(rows[0], user, [{ field: "roles", before: [], after: ["Security Analyst"] }]);
});

test("a user-side roles write and a role-side disconnect each write one row", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const user = await person(backend, "user-side");

  await inAdminPanel(backend, () => backend.documents(USER_UID).update({ documentId: user.documentId, data: { roles: [analystRole] } }));
  let rows = await rowsFor(backend, user.documentId);
  assert.equal(rows.length, 1, "ONE_ROW_FOR_THE_USER_SIDE_SET");
  assertPanelRow(rows[0], user, [{ field: "roles", before: [], after: ["Security Analyst"] }]);

  await inAdminPanel(backend, () => backend.documents(ROLE_UID).update({ documentId: analystRole, data: { idamboxUsers: { disconnect: [user.documentId] } } }));
  rows = await rowsFor(backend, user.documentId);
  assert.equal(rows.length, 2, "ONE_ROW_FOR_THE_DISCONNECT");
  assertPanelRow(rows[1], user, [{ field: "roles", before: ["Security Analyst"], after: [] }]);
});

test("a status change of a CSRM role holder writes one row with only the account status", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const user = await person(backend, "status", [analystRole]);
  const before = (await rowsFor(backend, user.documentId)).length;

  await inAdminPanel(backend, () => backend.documents(USER_UID).update({ documentId: user.documentId, data: { accountStatus: "inactive" } }));

  const rows = await rowsFor(backend, user.documentId);
  assert.equal(rows.length, before + 1, "ONE_ROW_FOR_THE_STATUS_CHANGE");
  assertPanelRow(rows[rows.length - 1], user, [{ field: "accountStatus", before: "active", after: "inactive" }]);
});

test("ruling 19: connecting lms's Parent role writes no CSRM row, for a CSRM role holder or anyone else", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  await lmsParentRole(backend); // the catalogue must hold the LMS Parent Role
  const holder = await person(backend, "lms-holder", [analystRole]);
  const guardian = await person(backend, "lms-guardian");
  const holderRows = (await rowsFor(backend, holder.documentId)).length;

  for (const user of [holder, guardian]) {
    // lms's own trusted family workflow (Content Manager may not grant LMS Roles other than Administrator).
    const links = require(path.join((backend as unknown as { dirs: { dist: { root: string } } }).dirs.dist.root, "src/lms/family/links.js")) as typeof import("../src/lms/family/links");
    await links.assignParentRole(backend as never, String(user.documentId));
  }

  assert.equal((await rowsFor(backend, holder.documentId)).length, holderRows, "LMS_ROLE_RECORDED_FOR_A_CSRM_HOLDER");
  assert.deepEqual(await rowsFor(backend, guardian.documentId), [], "LMS_ROLE_RECORDED");
});

test("a full-form admin-panel update of a user that changes nothing writes no row", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const user = await person(backend, "no-op", [analystRole]);
  const before = (await rowsFor(backend, user.documentId)).length;

  // The Content Manager sends the whole form, relations as a set, whatever the operator touched.
  await inAdminPanel(backend, () => backend.documents(USER_UID).update({ documentId: user.documentId, data: {
    username: user.username, email: user.email, firstName: user.firstName, lastName: user.lastName, displayName: user.displayName,
    accountStatus: "active", roles: { set: [analystRole] },
  } }));
  await inAdminPanel(backend, () => backend.documents(ROLE_UID).update({ documentId: analystRole, data: { idamboxUsers: { connect: [user.documentId] } } }));

  assert.equal((await rowsFor(backend, user.documentId)).length, before, "NO_OP_RECORDED");
});

test("deleting a CSRM role writes one row per former holder", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const csrm = await backend.db.query(APPLICATION_UID).findOne({ where: { slug: "csrm" }, select: ["documentId"] });
  assert.ok(csrm, "CSRM_APPLICATION_MISSING");
  const name = `Fixture Review Role ${tag()}`;
  const role = await backend.documents(ROLE_UID).create({ data: { name, application: csrm.documentId, birthright: false } });
  const holders = [await person(backend, "role-delete-a", [String(role.documentId)]), await person(backend, "role-delete-b", [String(role.documentId)])];
  const before = await Promise.all(holders.map(async (holder) => (await rowsFor(backend, holder.documentId)).length));

  await inAdminPanel(backend, () => backend.documents(ROLE_UID).delete({ documentId: role.documentId }));

  for (const [index, holder] of holders.entries()) {
    const rows = await rowsFor(backend, holder.documentId);
    assert.equal(rows.length, before[index] + 1, "ONE_ROW_PER_FORMER_HOLDER");
    assertPanelRow(rows[rows.length - 1], holder, [{ field: "roles", before: [name], after: [] }]);
  }
});

test("deleting a CSRM role holder writes one deleted row that outlives the user; an lms-only user writes none", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const parentRole = await lmsParentRole(backend);
  const holder = await person(backend, "user-delete", [analystRole]);
  const guardian = await person(backend, "lms-delete", [parentRole]);
  const before = (await rowsFor(backend, holder.documentId)).length;

  await inAdminPanel(backend, () => backend.documents(USER_UID).delete({ documentId: holder.documentId }));
  await inAdminPanel(backend, () => backend.documents(USER_UID).delete({ documentId: guardian.documentId }));

  assert.equal(await backend.db.query(USER_UID).findOne({ where: { documentId: holder.documentId } }), null, "USER_NOT_DELETED");
  const rows = await rowsFor(backend, holder.documentId);
  assert.equal(rows.length, before + 1, "ONE_DELETED_ROW");
  const row = rows[rows.length - 1];
  assert.equal(row.action, "deleted");
  assert.equal(row.subjectLabel, `${holder.firstName} ${holder.lastName}`, "the subject is kept as reference and label");
  assert.deepEqual(fieldsOf(row), [
    { field: "roles", before: ["Security Analyst"], after: [] },
    { field: "accountStatus", before: "active", after: "deleted" },
  ]);
  assert.equal(row.origin, "identity-platform");
  assert.deepEqual(await rowsFor(backend, guardian.documentId), [], "LMS_ONLY_DELETE_RECORDED");
});

test("a write inside a transaction that then throws leaves no row and no role change", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const user = await person(backend, "rollback");
  const roles = async () => ((await backend.db.query(USER_UID).findOne({ where: { documentId: user.documentId }, populate: { roles: { select: ["documentId"] } } }))?.roles as Json[] | undefined ?? [])
    .map((role) => role.documentId);
  const changeRows = await backend.db.query(CHANGE_UID).count();
  const rolesBefore = await roles();

  await assert.rejects(inAdminPanel(backend, () => backend.db.transaction(async () => {
    await backend.documents(USER_UID).update({ documentId: user.documentId, data: { roles: [analystRole] } });
    assert.equal((await rowsFor(backend, user.documentId)).length, 1, "the row is written inside the write's transaction");
    throw new Error("ROLLED_BACK_ON_PURPOSE");
  })), /ROLLED_BACK_ON_PURPOSE/);

  assert.equal(await backend.db.query(CHANGE_UID).count(), changeRows, "ROLLED_BACK_ROW_KEPT");
  assert.deepEqual(await roles(), rolesBefore, "ROLLED_BACK_ROLE_KEPT");
});

test("with no admin session a write reads as the system's: unattributed, or the seed inside the seed scope", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleNamed(backend, "Security Analyst", "csrm");
  const scripted = await person(backend, "unattributed");
  const seeded = await person(backend, "seeded");

  await backend.documents(USER_UID).update({ documentId: scripted.documentId, data: { roles: [analystRole] } });
  await runWithChangeSource("seed", () => backend.documents(USER_UID).update({ documentId: seeded.documentId, data: { roles: [analystRole] } }));

  for (const [subject, source] of [[scripted, "unattributed"], [seeded, "seed"]] as const) {
    const rows = await rowsFor(backend, subject.documentId);
    assert.equal(rows.length, 1, `ONE_ROW_${source}`);
    assert.equal(rows[0].origin, "system");
    assert.deepEqual(rows[0].originDetail, { source });
    assert.equal(rows[0].actorLabel, source === "seed" ? "Seed data" : "Unattributed");
    assert.deepEqual(fieldsOf(rows[0]), [{ field: "roles", before: [], after: ["Security Analyst"] }], "a new holder's status is no change");
  }
});

test("a reseed that changes nothing writes no row, and 22-10's list seed writes none in the seed scope", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const saved = process.env.IDAMBOX_SEED_CSRM;
  process.env.IDAMBOX_SEED_CSRM = "true";
  try {
    // The first run brings the harness's identities back to the seed's; the second has nothing to change.
    await runWithChangeSource("seed", () => seedCsrmData(backend as never));
    const changeRows = await backend.db.query(CHANGE_UID).count();
    await runWithChangeSource("seed", async () => {
      await seedCsrmData(backend as never);
      await seedRequestLists(backend as never);
    });
    assert.equal(await backend.db.query(CHANGE_UID).count(), changeRows, "RESEED_WROTE_A_CHANGE_ROW");
  } finally {
    if (saved === undefined) delete process.env.IDAMBOX_SEED_CSRM;
    else process.env.IDAMBOX_SEED_CSRM = saved;
  }
});
