import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-11; the pilot's ruling P22-E1 item 7; D-12; SC3): a Risk Type, Control, Information System or Information
 * Asset changed in the Strapi admin panel is recorded like an Admin's change: one change row in the write's
 * transaction, with the operator, the instant and each field's old and new value, built by 22-08's one entry builder and
 * written by 22-05's one writer. The proof needs no panel login: the admin strategy's request context is run around a
 * Document Service write exactly as the Content Manager makes it (22-RESEARCH §1). A write through CSRM's operations is
 * recorded once, by the operation, and never again by the panel recorder; a write with no admin-panel session (a script,
 * a seed, a direct Document Service call) is not recorded (R-08-48's narrowed remainder). Rows are found by subject.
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
};
type Backend = {
  db: { query: (uid: string) => Rows; transaction: <T>(work: () => Promise<T>) => Promise<T> };
  documents: (uid: string) => Documents;
  requestContext: { run: <T>(context: unknown, work: () => T) => T };
};

const RISK_TYPE_UID = "api::csrm-risk-type.csrm-risk-type";
const CONTROL_UID = "api::csrm-control.csrm-control";
const SYSTEM_UID = "api::csrm-information-system.csrm-information-system";
const ASSET_UID = "api::csrm-information-asset.csrm-information-asset";
const USER_UID = "api::idambox-user.idambox-user";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

const OPERATOR = Object.freeze({ id: 1, firstname: "Ida", lastname: "Ops", email: "ida@example.test" });
const ADMIN_SESSION = Object.freeze({ state: { auth: { strategy: { name: "admin" } }, user: OPERATOR } });
const PANEL_ORIGIN = Object.freeze({ operator: { id: 1, name: "Ida Ops", email: "ida@example.test" } });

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

/** Every change row of one subject, oldest first. */
async function rowsFor(backend: Backend, documentId: unknown): Promise<Json[]> {
  return backend.db.query(CHANGE_UID).findMany({ where: { subjectRef: String(documentId) }, orderBy: [{ id: "asc" }] });
}

function fieldsOf(row: Json): Json[] {
  return ((row.changes as Json | null)?.fields as Json[] | undefined) ?? [];
}

function assertPanelRow(row: Json, expected: { area: string; subjectType: string; subjectRef: unknown; subjectLabel: string; action: string; fields: Json[] }): void {
  assert.equal(row.area, expected.area);
  assert.equal(row.subjectType, expected.subjectType);
  assert.equal(row.subjectRef, String(expected.subjectRef));
  assert.equal(row.subjectLabel, expected.subjectLabel);
  assert.equal(row.action, expected.action);
  assert.deepEqual(fieldsOf(row), expected.fields);
  assert.equal(row.origin, "identity-platform");
  assert.deepEqual(row.originDetail, PANEL_ORIGIN);
  assert.equal(row.actorLabel, "Ida Ops");
  assert.ok(row.createdAt, "the instant is recorded");
}

test("a control renamed in the admin panel writes one updated row with the operator and the old and new name", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const { controls } = await h.seedAdministrationFixtures();
  const stored = await backend.db.query(CONTROL_UID).findOne({ where: { documentId: controls.update } });
  assert.ok(stored, "CONTROL_FIXTURE_MISSING");
  const before = (await rowsFor(backend, controls.update)).length;
  const renamed = `Panel renamed control ${tag()}`;

  await inAdminPanel(backend, () => backend.documents(CONTROL_UID).update({ documentId: controls.update, data: { name: renamed } }));

  const rows = await rowsFor(backend, controls.update);
  assert.equal(rows.length, before + 1, "ONE_ROW_FOR_THE_PANEL_RENAME");
  assertPanelRow(rows[rows.length - 1], {
    area: "controls", subjectType: "control", subjectRef: controls.update, subjectLabel: `${stored.controlNumber} ${renamed}`,
    action: "updated", fields: [{ field: "name", before: stored.name, after: renamed }],
  });
});

test("a Risk Type created and then retired in the admin panel writes one created row and one retired row", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const name = `Panel Risk Type ${tag()}`;

  const created = await inAdminPanel(backend, () => backend.documents(RISK_TYPE_UID).create({ data: { name, description: "Made in the panel", isActive: true } }));
  let rows = await rowsFor(backend, created.documentId);
  assert.equal(rows.length, 1, "ONE_ROW_FOR_THE_PANEL_CREATE");
  assertPanelRow(rows[0], {
    area: "risk-types", subjectType: "risk-type", subjectRef: created.documentId, subjectLabel: name, action: "created",
    fields: [{ field: "name", before: null, after: name }, { field: "description", before: null, after: "Made in the panel" }, { field: "isActive", before: null, after: true }],
  });

  await inAdminPanel(backend, () => backend.documents(RISK_TYPE_UID).update({ documentId: created.documentId, data: { isActive: false } }));
  rows = await rowsFor(backend, created.documentId);
  assert.equal(rows.length, 2, "ONE_ROW_FOR_THE_PANEL_RETIREMENT");
  assertPanelRow(rows[1], {
    area: "risk-types", subjectType: "risk-type", subjectRef: created.documentId, subjectLabel: name, action: "retired",
    fields: [{ field: "isActive", before: true, after: false }],
  });
});

test("an Information System deleted in the admin panel writes one deleted row that outlives it", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const name = `Panel deleted system ${tag()}`;
  const system = await backend.documents(SYSTEM_UID).create({ data: { name, description: "To be deleted" } });
  assert.deepEqual(await rowsFor(backend, system.documentId), [], "a script create is not recorded");

  await inAdminPanel(backend, () => backend.documents(SYSTEM_UID).delete({ documentId: system.documentId }));

  assert.equal(await backend.db.query(SYSTEM_UID).findOne({ where: { documentId: system.documentId } }), null, "SYSTEM_NOT_DELETED");
  const rows = await rowsFor(backend, system.documentId);
  assert.equal(rows.length, 1, "ONE_ROW_FOR_THE_PANEL_DELETE");
  assertPanelRow(rows[0], {
    area: "information-systems", subjectType: "information-system", subjectRef: system.documentId, subjectLabel: name, action: "deleted",
    // Every field the record held goes to null, its boolean defaults included.
    fields: [
      { field: "name", before: name, after: null }, { field: "description", before: "To be deleted", after: null },
      { field: "internetFacing", before: false, after: null }, { field: "externalAccessRequired", before: false, after: null },
    ],
  });
});

test("an Information Asset's owner changed in the admin panel writes one updated row with the owners' display names", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const name = `Panel owned asset ${tag()}`;
  const asset = await backend.documents(ASSET_UID).create({ data: { name, description: "Owner change" } });
  const owner = await backend.db.query(USER_UID).findOne({ where: { documentId: h.users.riskOwner }, select: ["documentId", "displayName"] });
  assert.ok(owner, "OWNER_MISSING");

  await inAdminPanel(backend, () => backend.documents(ASSET_UID).update({ documentId: asset.documentId, data: { owner: h.users.riskOwner } }));

  const rows = await rowsFor(backend, asset.documentId);
  assert.equal(rows.length, 1, "ONE_ROW_FOR_THE_OWNER_CHANGE");
  assertPanelRow(rows[0], {
    area: "information-assets", subjectType: "information-asset", subjectRef: asset.documentId, subjectLabel: name, action: "updated",
    fields: [{ field: "owner", before: null, after: owner.displayName }],
  });
});

test("an admin-panel update that changes nothing writes no row, and a rolled-back panel write leaves no row and no change", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const { controls } = await h.seedAdministrationFixtures();
  const stored = await backend.db.query(CONTROL_UID).findOne({ where: { documentId: controls.unchanged } });
  assert.ok(stored, "CONTROL_FIXTURE_MISSING");
  const changeRows = await backend.db.query(CHANGE_UID).count();

  // The Content Manager sends the whole form, whatever the operator touched.
  await inAdminPanel(backend, () => backend.documents(CONTROL_UID).update({ documentId: controls.unchanged, data: {
    controlNumber: stored.controlNumber, name: stored.name, framework: stored.framework, description: stored.description ?? null,
  } }));
  assert.equal(await backend.db.query(CHANGE_UID).count(), changeRows, "NO_OP_RECORDED");

  await assert.rejects(inAdminPanel(backend, () => backend.db.transaction(async () => {
    await backend.documents(CONTROL_UID).update({ documentId: controls.unchanged, data: { name: `Rolled back ${tag()}` } });
    assert.equal(await backend.db.query(CHANGE_UID).count(), changeRows + 1, "the row is written inside the write's transaction");
    throw new Error("ROLLED_BACK_ON_PURPOSE");
  })), /ROLLED_BACK_ON_PURPOSE/);
  assert.equal(await backend.db.query(CHANGE_UID).count(), changeRows, "ROLLED_BACK_ROW_KEPT");
  assert.equal((await backend.db.query(CONTROL_UID).findOne({ where: { documentId: controls.unchanged } }))?.name, stored.name, "ROLLED_BACK_CHANGE_KEPT");
});

test("the Admin's API write is recorded once, by the operation; a script's write is not recorded (R-08-48's remainder)", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const { controls, riskTypes } = await h.seedAdministrationFixtures();

  for (const [segment, documentId] of [["controls", controls.update], ["risk_types", riskTypes.update]] as const) {
    const before = (await rowsFor(backend, documentId)).length;
    const response = await h.request({
      path: `/api/v1/${segment}/${encodeURIComponent(documentId)}`,
      identity: h.identities.admin,
      init: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ description: `Admin API edit ${tag()}` }) },
    });
    assert.equal(response.status, 200, `ADMIN_PATCH_${segment}`);
    const rows = await rowsFor(backend, documentId);
    assert.equal(rows.length, before + 1, `EXACTLY_ONE_ROW_FOR_THE_ADMIN_PATCH_${segment}`);
    assert.equal(rows[rows.length - 1].origin, "csrm", "the operation's own row");
    assert.equal(rows[rows.length - 1].action, "updated");
  }

  const scripted = (await rowsFor(backend, controls.update)).length;
  await backend.documents(CONTROL_UID).update({ documentId: controls.update, data: { description: `Script edit ${tag()}` } });
  assert.equal((await rowsFor(backend, controls.update)).length, scripted, "SCRIPT_WRITE_RECORDED");
});

/*
 * Phase 22 review (22-REVIEW-BACKEND MD-01): a Control's subject label joins its number and its name, each up to 255
 * characters, so it can reach 511 characters where the change row holds 255. The one writer bounds it as it bounds the
 * actor's label, so a long Control is created, changed in the panel and deleted, each with its row.
 */
test("a Control whose number and name make a 511-character label is created, changed and deleted, each row's label bounded to 255 (22 review MD-01)", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const controlNumber = `LONG-${tag()}-`.padEnd(255, "N");
  const name = "A control whose name runs to the longest the parser accepts ".padEnd(255, "x");
  const label = `${controlNumber} ${name}`;
  assert.equal(label.length, 511, "THE_LABEL_IS_511_CHARACTERS");

  const created = await h.request({
    path: "/api/v1/controls",
    identity: h.identities.admin,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ controlNumber, name, framework: "ISO/IEC 27001:2022" }) },
  });
  const body = await created.json() as { data?: Json };
  assert.equal(created.status, 201, `ADMIN_CREATE_${created.status}: ${JSON.stringify(body).slice(0, 300)}`);
  const documentId = String(body.data?.documentId ?? body.data?.id);
  let rows = await rowsFor(backend, documentId);
  assert.deepEqual(rows.map((row) => [row.action, row.subjectLabel]), [["created", label.slice(0, 255)]], "THE_CREATE_ROW");

  await inAdminPanel(backend, () => backend.documents(CONTROL_UID).update({ documentId, data: { description: `Panel edit ${tag()}` } }));
  rows = await rowsFor(backend, documentId);
  assert.deepEqual(rows.map((row) => [row.action, row.subjectLabel]), [["created", label.slice(0, 255)], ["updated", label.slice(0, 255)]], "THE_PANEL_ROW");

  // CSRM serves no Control delete (405), so the panel deletes it.
  await inAdminPanel(backend, () => backend.documents(CONTROL_UID).delete({ documentId }));
  rows = await rowsFor(backend, documentId);
  assert.deepEqual(rows.map((row) => row.action), ["created", "updated", "deleted"], "THE_DELETE_ROW");
  assert.ok(rows.every((row) => String(row.subjectLabel).length === 255), "EVERY_LABEL_BOUNDED");
});
