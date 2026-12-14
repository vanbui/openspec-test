import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-13; D-20, D-03 group 7, D-02, D-12; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md
 * "Shared View Governance") on a mounted Strapi: the Admin governs the analysts' shared register views through their
 * definitions only. The Admin lists every shared view with its owner's status, and hands a leaver's view to an active
 * human Security Analyst under both owners' locks (ruling 20). Every act is a change row with an exact Undo, and a view
 * changed since the page loaded is refused SHARED_VIEW_CHANGED. Only the Admin reaches the operations.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const SAVED_VIEW_UID = "api::csrm-saved-view.csrm-saved-view";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const USER_UID = "api::idambox-user.idambox-user";
const VIEWS = "/api/v1/saved_views";
const SHARED_VIEWS = "/api/v1/shared_views";
const VIEW_KEY = "assessment-risks";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json };

const TREATMENT_FOCUS: Json = {
  schemaVersion: 1,
  columns: [{ key: "riskNumber" }, { key: "riskStatement", width: 320 }, { key: "residualRating" }, { key: "treatmentPlan" }],
  sort: [{ key: "residualRating", direction: "desc" }],
  filters: [{ key: "residualRating", kind: "oneOf", value: ["High", "Critical"] }],
};

const OWNERS_ONLY: Json = {
  schemaVersion: 1,
  columns: [{ key: "riskNumber" }, { key: "riskOwner" }, { key: "targetDate" }],
  sort: [{ key: "targetDate", direction: "asc" }],
  filters: [],
};

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function read(response: Response): Promise<Reply> {
  const text = await response.text();
  return { status: response.status, body: text.length === 0 ? {} : JSON.parse(text) as Json };
}

const call = async (h: Harness, identity: string, path: string, init?: RequestInit): Promise<Reply> => read(await h.request({ path, identity, ...(init ? { init } : {}) }));
const viewPath = (id: string, act = "") => `${SHARED_VIEWS}/${encodeURIComponent(id)}${act}`;
const errorOf = (reply: Reply) => (reply.body.error ?? {}) as Json;
const reasonOf = (reply: Reply) => ((errorOf(reply).details ?? {}) as Json).reason ?? null;

function dataOf(reply: Reply, label: string): Json {
  assert.ok(typeof reply.body.data === "object" && reply.body.data !== null && !Array.isArray(reply.body.data), `${label}_NO_DATA ${JSON.stringify(reply.body).slice(0, 400)}`);
  return reply.body.data as Json;
}

function listOf(reply: Reply, label: string): Json[] {
  assert.equal(reply.status, 200, `${label}_STATUS ${JSON.stringify(reply.body).slice(0, 400)}`);
  assert.ok(Array.isArray(reply.body.data), `${label}_NOT_A_LIST`);
  return reply.body.data as Json[];
}

let sequence = 0;
/** A human Security Analyst of the test's own, callable through their own harness identity. */
async function freshAnalyst(h: Harness, label: string): Promise<{ id: string; identity: string; displayName: string }> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const displayName = `Governed ${label} ${number}`;
  const id = await h.createUserFixture({ email: `governed.${label}.${number}@views.test`, username: `governed-${label}-${number}`, displayName, accountStatus: "active", roles: ["Security Analyst"] });
  const identity = `governed-${label}-${number}`;
  h.registerTestIdentity(identity, id);
  return { id, identity, displayName };
}

async function displayNameOf(h: Harness, documentId: string): Promise<string> {
  return h.withBackendFixture(async (backend: Core.Strapi) => {
    const user = await backend.documents(USER_UID as never).findOne({ documentId, fields: ["displayName"] } as never) as Json | null;
    assert.ok(user && typeof user.displayName === "string", `DISPLAY_NAME_${documentId}`);
    return user.displayName as string;
  });
}

async function createView(h: Harness, identity: string, body: Json): Promise<Json> {
  const reply = await call(h, identity, VIEWS, json("POST", body));
  assert.equal(reply.status, 201, `CREATE_STATUS ${JSON.stringify(reply.body).slice(0, 400)}`);
  return dataOf(reply, "CREATE");
}

type Rows = { findMany: (query: Json) => Promise<Json[]> };
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

/** Every stored view as the database holds it, in id order: what a refused act must leave deep-equal. */
async function storedViews(h: Harness): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => (await rowsOf(backend, SAVED_VIEW_UID).findMany({ populate: { owner: { select: ["documentId"] } }, orderBy: { id: "asc" } }))
    .map((row) => ({ documentId: row.documentId, viewKey: row.viewKey, name: row.name, visibility: row.visibility, definition: row.definition, owner: (row.owner as Json | null)?.documentId ?? null, updatedAt: String(row.updatedAt) })));
}

async function storedView(h: Harness, id: string): Promise<Json | undefined> {
  return (await storedViews(h)).find((row) => row.documentId === id);
}

/** Every shared-view change row, in id order, as its subject, action, fields and actor. */
async function sharedViewChanges(h: Harness): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => (await rowsOf(backend, CHANGE_UID).findMany({
    where: { area: "shared-views" },
    populate: { actor: { select: ["documentId"] } },
    orderBy: { id: "asc" },
  })).map((row) => ({
    documentId: row.documentId,
    subjectType: row.subjectType,
    subjectRef: row.subjectRef,
    subjectLabel: row.subjectLabel,
    action: row.action,
    fields: ((row.changes as Json).fields as Json[]).map((field) => ({ field: field.field, before: field.before, after: field.after })),
    origin: row.origin,
    actor: (row.actor as Json | null)?.documentId ?? null,
    createdAt: new Date(String(row.createdAt)).toISOString(),
  })));
}

async function changesOfView(h: Harness, id: string): Promise<Json[]> {
  return (await sharedViewChanges(h)).filter((row) => row.subjectRef === id);
}

/** A refused act: its status and reason, and every stored view and shared-view change row deep-equal before and after. */
async function refused(h: Harness, label: string, act: () => Promise<Reply>, status: number, reason: string | null): Promise<Reply> {
  const views = await storedViews(h);
  const changes = await sharedViewChanges(h);
  const reply = await act();
  assert.equal(reply.status, status, `${label}_STATUS ${JSON.stringify(reply.body).slice(0, 400)}`);
  assert.equal(reasonOf(reply), reason, `${label}_REASON ${JSON.stringify(errorOf(reply))}`);
  assert.equal(reply.body.data ?? null, null, `${label}_DATA`);
  assert.deepEqual(await storedViews(h), views, `${label}_VIEWS_CHANGED`);
  assert.deepEqual(await sharedViewChanges(h), changes, `${label}_CHANGE_ROWS_WRITTEN`);
  return reply;
}

async function governedList(h: Harness, query = ""): Promise<Json[]> {
  return listOf(await call(h, h.identities.admin, `${SHARED_VIEWS}?pageSize=100${query}`), "GOVERNED_LIST");
}

async function governedItem(h: Harness, id: string): Promise<Json> {
  const item = (await governedList(h)).find((entry) => entry.id === id);
  assert.ok(item, `GOVERNED_ITEM_MISSING_${id}`);
  return item;
}

const transfer = (h: Harness, identity: string, id: string, body: Json) => call(h, identity, viewPath(id, "/transfer"), json("POST", body));

test("the Admin lists a leaver's shared view as needing a new owner while it keeps serving the team, and hands it to Bob under both owners' locks with one transferred row (D-20; ruling 20)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const leaver = await freshAnalyst(h, "leaver");
  const bobName = await displayNameOf(h, h.users.analyst);
  const view = await createView(h, leaver.identity, { viewKey: VIEW_KEY, name: "Treatment focus", visibility: "analysts", definition: TREATMENT_FOCUS });
  const id = String(view.id);
  await h.setUserAccountStatusFixture(leaver.id, "inactive");

  // The Admin's list: every shared view, and the leaver's flagged.
  const flagged = await governedList(h, "&ownerNeedsReplacing=true");
  const item = flagged.find((entry) => entry.id === id);
  assert.ok(item, "LEAVERS_VIEW_NOT_FLAGGED");
  assert.deepEqual(Object.keys(item).sort(), ["id", "name", "owner", "ownerNeedsReplacing", "sharedAt", "updatedAt", "viewKey"], "ITEM_KEYS");
  assert.deepEqual(
    { viewKey: item.viewKey, name: item.name, owner: item.owner, ownerNeedsReplacing: item.ownerNeedsReplacing },
    { viewKey: VIEW_KEY, name: "Treatment focus", owner: { documentId: leaver.id, displayName: leaver.displayName, accountStatus: "inactive", holdsSecurityAnalyst: true }, ownerNeedsReplacing: true },
    "LEAVERS_ITEM",
  );
  assert.ok(flagged.every((entry) => entry.ownerNeedsReplacing === true), "FILTER_LETS_A_SETTLED_OWNER_THROUGH");
  assert.equal(JSON.stringify(item).includes("riskStatement"), false, "THE_LIST_SERVES_A_DEFINITION");
  const all = await governedList(h);
  assert.ok(all.some((entry) => entry.id === id), "LEAVERS_VIEW_NOT_IN_THE_FULL_LIST");

  // An inactive owner's shared view keeps serving the team (18 D-09 executor decision 10).
  const bobs = listOf(await call(h, h.identities.analyst, `${VIEWS}?viewKey=${VIEW_KEY}`), "BOB_TEAM_LIST");
  assert.ok(bobs.some((entry) => entry.id === id && entry.mine === false), "LEAVERS_VIEW_STOPPED_SERVING");

  // Jane holds no Security Analyst role, and the inactive analyst is inactive: neither may own a shared view.
  await refused(h, "TO_JANE", () => transfer(h, admin, id, { ownerId: h.users.owner, expectedUpdatedAt: item.updatedAt }), 409, "VIEW_OWNER_NOT_ELIGIBLE");
  await refused(h, "TO_THE_INACTIVE_ANALYST", () => transfer(h, admin, id, { ownerId: h.users.inactiveAnalyst, expectedUpdatedAt: item.updatedAt }), 409, "VIEW_OWNER_NOT_ELIGIBLE");
  await refused(h, "TO_THE_ADMIN", () => transfer(h, admin, id, { ownerId: h.users.admin, expectedUpdatedAt: item.updatedAt }), 409, "VIEW_OWNER_NOT_ELIGIBLE");
  await refused(h, "TO_NOBODY", () => transfer(h, admin, id, { ownerId: "no-such-person", expectedUpdatedAt: item.updatedAt }), 409, "VIEW_OWNER_NOT_ELIGIBLE");

  // Bob already has a view of that table and name: the transfer would break his names' uniqueness.
  const bobsOwn = await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: "TREATMENT focus", visibility: "personal", definition: OWNERS_ONLY });
  await refused(h, "TO_BOB_NAME_TAKEN", () => transfer(h, admin, id, { ownerId: h.users.analyst, expectedUpdatedAt: item.updatedAt }), 409, "SAVED_VIEW_NAME_TAKEN");
  assert.equal((await call(h, h.identities.analyst, `${VIEWS}/${encodeURIComponent(String(bobsOwn.id))}`, { method: "DELETE" })).status, 204, "BOB_DELETES_HIS_OWN");

  // To Bob: the owner changes, the view stays shared and its definition is untouched, and one row records it.
  const before = await storedView(h, id);
  // Task 3: the leaver's own share wrote the view's first row; the transfer adds exactly one after it.
  const rowsBefore = await changesOfView(h, id);
  const moved = await transfer(h, admin, id, { ownerId: h.users.analyst, expectedUpdatedAt: item.updatedAt });
  assert.equal(moved.status, 200, `TRANSFER_STATUS ${JSON.stringify(moved.body).slice(0, 400)}`);
  const movedItem = dataOf(moved, "TRANSFER");
  assert.deepEqual(movedItem.owner, { documentId: h.users.analyst, displayName: bobName, accountStatus: "active", holdsSecurityAnalyst: true }, "TRANSFERRED_OWNER");
  assert.equal(movedItem.ownerNeedsReplacing, false, "TRANSFERRED_OWNER_NEEDS_REPLACING");
  const stored = await storedView(h, id);
  assert.equal(stored?.owner, h.users.analyst, "STORED_OWNER");
  assert.equal(stored?.visibility, "analysts", "TRANSFER_UNSHARED_THE_VIEW");
  assert.deepEqual(stored?.definition, before?.definition, "TRANSFER_CHANGED_THE_DEFINITION");
  assert.equal(stored?.name, before?.name, "TRANSFER_RENAMED_THE_VIEW");
  const rows = (await changesOfView(h, id)).slice(rowsBefore.length);
  assert.equal(rows.length, 1, `TRANSFER_ROWS ${JSON.stringify(rows)}`);
  assert.deepEqual(
    { ...rows[0], createdAt: undefined },
    {
      documentId: (moved.body.meta as Json).changeId,
      subjectType: "shared-view",
      subjectRef: id,
      subjectLabel: "Treatment focus",
      action: "transferred",
      fields: [{ field: "owner", before: leaver.displayName, after: bobName }, { field: "ownerId", before: leaver.id, after: h.users.analyst }],
      origin: "csrm",
      actor: h.users.admin,
      createdAt: undefined,
    },
    "TRANSFER_ROW",
  );
  const bobsAfter = listOf(await call(h, h.identities.analyst, `${VIEWS}?viewKey=${VIEW_KEY}`), "BOB_LIST_AFTER");
  assert.ok(bobsAfter.some((entry) => entry.id === id && entry.mine === true && entry.visibility === "analysts"), "BOB_DOES_NOT_OWN_THE_SHARED_VIEW");
  assert.equal((await governedList(h, "&ownerNeedsReplacing=true")).some((entry) => entry.id === id), false, "SETTLED_VIEW_STILL_FLAGGED");
  // A transfer of a view the Admin's page saw before the transfer is stale.
  await refused(h, "STALE_TRANSFER", () => transfer(h, admin, id, { ownerId: h.users.secondAnalyst, expectedUpdatedAt: item.updatedAt }), 409, "SHARED_VIEW_CHANGED");
});

test("the Admin's shared-view read: views with an owner who is no longer a Security Analyst are flagged, personal views are never listed, and a query the read does not take is 400 (D-20)", async () => {
  const h = await harnessPromise;
  const mover = await freshAnalyst(h, "mover");
  const shared = await createView(h, mover.identity, { viewKey: "risk-register", name: "Register focus", visibility: "analysts", definition: { schemaVersion: 1, columns: [{ key: "riskNumber" }], sort: [], filters: [] } });
  const personal = await createView(h, mover.identity, { viewKey: VIEW_KEY, name: "Mine alone", visibility: "personal", definition: OWNERS_ONLY });
  await h.removeRoleFromUser(mover.id, "Security Analyst");
  try {
    const item = await governedItem(h, String(shared.id));
    assert.deepEqual(item.owner, { documentId: mover.id, displayName: mover.displayName, accountStatus: "active", holdsSecurityAnalyst: false }, "MOVED_OWNER");
    assert.equal(item.ownerNeedsReplacing, true, "MOVED_OWNER_NOT_FLAGGED");
    assert.equal((await governedList(h)).some((entry) => entry.id === personal.id), false, "A_PERSONAL_VIEW_IS_LISTED");
    const settled = await governedList(h, "&ownerNeedsReplacing=false");
    assert.ok(settled.every((entry) => entry.ownerNeedsReplacing === false), "SETTLED_FILTER");
  } finally {
    await h.restoreRolesOfUser(mover.id);
  }
  const page = await call(h, h.identities.admin, `${SHARED_VIEWS}?page=1&pageSize=10`);
  assert.equal(page.status, 200, "PAGE_STATUS");
  assert.deepEqual(Object.keys((page.body.meta as Json).pagination as Json).sort(), ["page", "pageCount", "pageSize", "total"], "PAGINATION_KEYS");
  for (const query of ["?pageSize=7", "?page=0", "?ownerNeedsReplacing=maybe", "?viewKey=assessment-risks"]) {
    const reply = await call(h, h.identities.admin, `${SHARED_VIEWS}${query}`);
    assert.equal(reply.status, 400, `QUERY_${query}_STATUS ${JSON.stringify(reply.body).slice(0, 300)}`);
  }
});

test("only the Admin reaches the shared-view governance operations: Bob, Jane, the risk owner and the service identity are 403 at the list and the transfer, and nothing changes (D-02; SC4)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const owner = await freshAnalyst(h, "refusals");
  const view = await createView(h, owner.identity, { viewKey: VIEW_KEY, name: "Refusal focus", visibility: "analysts", definition: OWNERS_ONLY });
  for (const identity of [h.identities.analyst, h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent, h.identities.secondAnalyst]) {
    const list = await call(h, identity, SHARED_VIEWS);
    assert.equal(list.status, 403, `LIST_${identity}_STATUS`);
    assert.equal(JSON.stringify(list.body).includes("Refusal focus"), false, `LIST_${identity}_DISCLOSED`);
    await refused(h, `TRANSFER_${identity}`, () => call(h, identity, viewPath(String(view.id), "/transfer"), json("POST", { ownerId: h.users.analyst, expectedUpdatedAt: view.updatedAt })), 403, null);
  }
  await refused(h, "TRANSFER_A_MISSING_VIEW", () => transfer(h, admin, "no-such-view", { ownerId: h.users.analyst, expectedUpdatedAt: view.updatedAt }), 404, null);
  await refused(h, "TRANSFER_WITHOUT_A_VERSION", () => transfer(h, admin, String(view.id), { ownerId: h.users.analyst }), 400, "SAVED_VIEW_INVALID");
  await refused(h, "TRANSFER_WITH_AN_UNKNOWN_KEY", () => transfer(h, admin, String(view.id), { ownerId: h.users.analyst, expectedUpdatedAt: view.updatedAt, visibility: "personal" }), 400, "SAVED_VIEW_INVALID");
  await refused(h, "TRANSFER_TO_THE_CURRENT_OWNER", () => transfer(h, admin, String(view.id), { ownerId: owner.id, expectedUpdatedAt: view.updatedAt }), 400, "SAVED_VIEW_INVALID");
});

const rename = (h: Harness, identity: string, id: string, body: Json) => call(h, identity, viewPath(id), json("PATCH", body));
const unshare = (h: Harness, identity: string, id: string, body: Json) => call(h, identity, viewPath(id, "/unshare"), json("POST", body));
const restoreSharing = (h: Harness, identity: string, id: string, body: Json) => call(h, identity, viewPath(id, "/restore_sharing"), json("POST", body));

/** The stored definition as the column holds it, serialised: a governance act may never change a byte of it. */
async function definitionBytes(h: Harness, id: string): Promise<string> {
  return JSON.stringify((await storedView(h, id))?.definition ?? null);
}

async function teamList(h: Harness, identity: string): Promise<Json[]> {
  return listOf(await call(h, identity, `${VIEWS}?viewKey=${VIEW_KEY}`), "TEAM_LIST");
}

function changeIdOf(reply: Reply): unknown {
  return (reply.body.meta as Json | undefined)?.changeId;
}

test("the Admin renames a shared view with one renamed row; a stale rename is SHARED_VIEW_CHANGED, a name its owner already uses for the table is SAVED_VIEW_NAME_TAKEN, and the definition never changes (D-20; 22-UI-SPEC §8)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const owner = await freshAnalyst(h, "renamed");
  const view = await createView(h, owner.identity, { viewKey: VIEW_KEY, name: "Weekly focus", visibility: "analysts", definition: TREATMENT_FOCUS });
  const id = String(view.id);
  const personal = await createView(h, owner.identity, { viewKey: VIEW_KEY, name: "Owners", visibility: "personal", definition: OWNERS_ONLY });
  const definition = await definitionBytes(h, id);
  const item = await governedItem(h, id);
  const rowsBefore = await changesOfView(h, id);

  const renamed = await rename(h, admin, id, { name: "  Weekly review focus ", expectedUpdatedAt: item.updatedAt });
  assert.equal(renamed.status, 200, `RENAME_STATUS ${JSON.stringify(renamed.body).slice(0, 400)}`);
  const after = dataOf(renamed, "RENAME");
  assert.equal(after.name, "Weekly review focus", "RENAMED");
  assert.deepEqual(after.owner, item.owner, "RENAME_CHANGED_THE_OWNER");
  assert.equal((await storedView(h, id))?.visibility, "analysts", "RENAME_UNSHARED");
  assert.equal(await definitionBytes(h, id), definition, "RENAME_CHANGED_THE_DEFINITION");
  const rows = (await changesOfView(h, id)).slice(rowsBefore.length);
  assert.deepEqual(rows.map((row) => ({ ...row, createdAt: undefined })), [{
    documentId: changeIdOf(renamed), subjectType: "shared-view", subjectRef: id, subjectLabel: "Weekly review focus",
    action: "renamed", fields: [{ field: "name", before: "Weekly focus", after: "Weekly review focus" }], origin: "csrm", actor: h.users.admin, createdAt: undefined,
  }], "RENAME_ROW");
  assert.ok((await teamList(h, h.identities.analyst)).some((entry) => entry.id === id && entry.name === "Weekly review focus"), "BOB_DOES_NOT_SEE_THE_NEW_NAME");

  await refused(h, "STALE_RENAME", () => rename(h, admin, id, { name: "Another name", expectedUpdatedAt: item.updatedAt }), 409, "SHARED_VIEW_CHANGED");
  await refused(h, "RENAME_TO_THE_OWNERS_OTHER_NAME", () => rename(h, admin, id, { name: "OWNERS", expectedUpdatedAt: after.updatedAt }), 409, "SAVED_VIEW_NAME_TAKEN");
  await refused(h, "RENAME_TO_A_BLANK_NAME", () => rename(h, admin, id, { name: "   ", expectedUpdatedAt: after.updatedAt }), 400, "SAVED_VIEW_INVALID");
  await refused(h, "RENAME_TO_A_LONG_NAME", () => rename(h, admin, id, { name: "x".repeat(81), expectedUpdatedAt: after.updatedAt }), 400, "SAVED_VIEW_INVALID");
  await refused(h, "RENAME_WITH_A_DEFINITION", () => rename(h, admin, id, { name: "Changed", expectedUpdatedAt: after.updatedAt, definition: OWNERS_ONLY }), 400, "SAVED_VIEW_INVALID");
  await refused(h, "RENAME_A_PERSONAL_VIEW", () => rename(h, admin, String(personal.id), { name: "Taken over", expectedUpdatedAt: personal.updatedAt }), 404, null);

  // A rename to the name the view already has answers the view and records nothing.
  const changesBefore = await sharedViewChanges(h);
  const same = await rename(h, admin, id, { name: "Weekly review focus", expectedUpdatedAt: after.updatedAt });
  assert.equal(same.status, 200, "SAME_NAME_STATUS");
  assert.equal(changeIdOf(same), null, "SAME_NAME_CHANGE_ID");
  assert.deepEqual(await sharedViewChanges(h), changesBefore, "SAME_NAME_WROTE_A_ROW");
  assert.equal(await definitionBytes(h, id), definition, "REFUSALS_CHANGED_THE_DEFINITION");
});

test("the Admin stops sharing a view, which is its owner's personal view again and gone from Bob's list, and restores it exactly once with the unshared row's id (D-20; 22-UI-SPEC §8)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const owner = await freshAnalyst(h, "unshared");
  const view = await createView(h, owner.identity, { viewKey: VIEW_KEY, name: "Exposure focus", visibility: "analysts", definition: TREATMENT_FOCUS });
  const id = String(view.id);
  const definition = await definitionBytes(h, id);
  const item = await governedItem(h, id);
  assert.ok((await teamList(h, h.identities.analyst)).some((entry) => entry.id === id), "BOB_DOES_NOT_SEE_THE_SHARED_VIEW");
  await refused(h, "UNSHARE_WITHOUT_A_VERSION", () => unshare(h, admin, id, {}), 400, "SAVED_VIEW_INVALID");
  await refused(h, "UNSHARE_A_MISSING_VIEW", () => unshare(h, admin, "no-such-view", { expectedUpdatedAt: item.updatedAt }), 404, null);
  const rowsBefore = await changesOfView(h, id);

  const unshared = await unshare(h, admin, id, { expectedUpdatedAt: item.updatedAt });
  assert.equal(unshared.status, 200, `UNSHARE_STATUS ${JSON.stringify(unshared.body).slice(0, 400)}`);
  const unsharedId = changeIdOf(unshared);
  assert.equal((await storedView(h, id))?.visibility, "personal", "NOT_PERSONAL_AGAIN");
  assert.equal((await storedView(h, id))?.owner, owner.id, "UNSHARE_CHANGED_THE_OWNER");
  assert.equal(await definitionBytes(h, id), definition, "UNSHARE_CHANGED_THE_DEFINITION");
  assert.equal((await teamList(h, h.identities.analyst)).some((entry) => entry.id === id), false, "BOB_STILL_SEES_THE_UNSHARED_VIEW");
  assert.ok((await teamList(h, owner.identity)).some((entry) => entry.id === id && entry.mine === true && entry.visibility === "personal"), "THE_OWNER_LOST_THE_VIEW");
  assert.equal((await governedList(h)).some((entry) => entry.id === id), false, "THE_ADMIN_LISTS_A_PERSONAL_VIEW");
  await refused(h, "UNSHARE_TWICE", () => unshare(h, admin, id, { expectedUpdatedAt: item.updatedAt }), 404, null);
  await refused(h, "RESTORE_AN_UNKNOWN_ROW", () => restoreSharing(h, admin, id, { undoOf: "no-such-change" }), 409, "SHARED_VIEW_CHANGED");
  await refused(h, "RESTORE_WITHOUT_UNDO_OF", () => restoreSharing(h, admin, id, {}), 400, "SAVED_VIEW_INVALID");
  await refused(h, "RESTORE_A_MISSING_VIEW", () => restoreSharing(h, admin, "no-such-view", { undoOf: unsharedId }), 404, null);

  const restored = await restoreSharing(h, admin, id, { undoOf: unsharedId });
  assert.equal(restored.status, 200, `RESTORE_STATUS ${JSON.stringify(restored.body).slice(0, 400)}`);
  assert.equal((await storedView(h, id))?.visibility, "analysts", "NOT_SHARED_AGAIN");
  assert.equal(await definitionBytes(h, id), definition, "RESTORE_CHANGED_THE_DEFINITION");
  assert.ok((await teamList(h, h.identities.analyst)).some((entry) => entry.id === id), "BOB_DOES_NOT_SEE_THE_RESTORED_VIEW");
  const rows = (await changesOfView(h, id)).slice(rowsBefore.length);
  assert.deepEqual(rows.map((row) => ({ ...row, createdAt: undefined })), [
    { documentId: unsharedId, subjectType: "shared-view", subjectRef: id, subjectLabel: "Exposure focus", action: "unshared", fields: [{ field: "visibility", before: "analysts", after: "personal" }], origin: "csrm", actor: h.users.admin, createdAt: undefined },
    { documentId: changeIdOf(restored), subjectType: "shared-view", subjectRef: id, subjectLabel: "Exposure focus", action: "sharing-restored", fields: [{ field: "visibility", before: "personal", after: "analysts" }], origin: "csrm", actor: h.users.admin, createdAt: undefined },
  ], "UNSHARE_AND_RESTORE_ROWS");
  assert.equal(dataOf(restored, "RESTORE").sharedAt, rows[1].createdAt, "SHARED_AT_IS_THE_RESTORE");
  assert.equal((await governedItem(h, id)).sharedAt, rows[1].createdAt, "LISTED_SHARED_AT_IS_THE_RESTORE");
  await refused(h, "RESTORE_TWICE", () => restoreSharing(h, admin, id, { undoOf: unsharedId }), 409, "SHARED_VIEW_CHANGED");
});

/*
 * Phase 22 review (22-REVIEW-BACKEND LW-03): the Undo re-checks the former owner's eligibility, as the forward transfer
 * does, so it never hands a shared view back to someone who has since left or lost the Security Analyst Role.
 */
test("the Admin's transfer has an exact Undo back to the former owner while they may own the view; an Undo to an inactive former owner is VIEW_OWNER_NOT_ELIGIBLE, and one naming an older change row or another person is refused (D-20; T-22-33; 22 review LW-03)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const leaver = await freshAnalyst(h, "returned");
  const bobName = await displayNameOf(h, h.users.analyst);
  const view = await createView(h, leaver.identity, { viewKey: VIEW_KEY, name: "Leaver's undo focus", visibility: "analysts", definition: OWNERS_ONLY });
  const id = String(view.id);
  const definition = await definitionBytes(h, id);
  await h.setUserAccountStatusFixture(leaver.id, "inactive");
  const item = await governedItem(h, id);
  const moved = await transfer(h, admin, id, { ownerId: h.users.analyst, expectedUpdatedAt: item.updatedAt });
  assert.equal(moved.status, 200, `TRANSFER_STATUS ${JSON.stringify(moved.body).slice(0, 400)}`);
  const first = changeIdOf(moved);

  await refused(h, "UNDO_TO_ANOTHER_PERSON", () => transfer(h, admin, id, { ownerId: h.users.owner, undoOf: first }), 409, "SHARED_VIEW_CHANGED");
  await refused(h, "UNDO_WITH_BOTH", () => transfer(h, admin, id, { ownerId: leaver.id, undoOf: first, expectedUpdatedAt: dataOf(moved, "MOVED").updatedAt }), 400, "SAVED_VIEW_INVALID");
  // The former owner is inactive, so the forward transfer's own rule refuses handing the view back.
  await refused(h, "UNDO_TO_AN_INACTIVE_FORMER_OWNER", () => transfer(h, admin, id, { ownerId: leaver.id, undoOf: first }), 409, "VIEW_OWNER_NOT_ELIGIBLE");
  // Active again, the former owner may own it, and the Undo is exact.
  await h.setUserAccountStatusFixture(leaver.id, "active");
  const undone = await transfer(h, admin, id, { ownerId: leaver.id, undoOf: first });
  assert.equal(undone.status, 200, `UNDO_STATUS ${JSON.stringify(undone.body).slice(0, 400)}`);
  assert.deepEqual(dataOf(undone, "UNDO").owner, { documentId: leaver.id, displayName: leaver.displayName, accountStatus: "active", holdsSecurityAnalyst: true }, "UNDONE_OWNER");
  assert.equal(dataOf(undone, "UNDO").ownerNeedsReplacing, false, "UNDONE_OWNER_NEEDS_NO_REPLACING");
  const stored = await storedView(h, id);
  assert.equal(stored?.owner, leaver.id, "STORED_OWNER_AFTER_UNDO");
  assert.equal(stored?.visibility, "analysts", "UNDO_UNSHARED");
  assert.equal(await definitionBytes(h, id), definition, "UNDO_CHANGED_THE_DEFINITION");
  const rows = await changesOfView(h, id);
  assert.deepEqual(rows.slice(-2).map((row) => [row.documentId, row.action, row.fields, row.actor]), [
    [first, "transferred", [{ field: "owner", before: leaver.displayName, after: bobName }, { field: "ownerId", before: leaver.id, after: h.users.analyst }], h.users.admin],
    [changeIdOf(undone), "transferred", [{ field: "owner", before: bobName, after: leaver.displayName }, { field: "ownerId", before: h.users.analyst, after: leaver.id }], h.users.admin],
  ], "TRANSFER_AND_UNDO_ROWS");
  // The first transfer is no longer the view's newest row: undoing it again is refused.
  await refused(h, "UNDO_OF_AN_OLDER_ROW", () => transfer(h, admin, id, { ownerId: h.users.analyst, undoOf: first }), 409, "SHARED_VIEW_CHANGED");
});

/** The Phase 18 seam (saved-views.integration TS-03): the first transaction `lock` opens waits for `release`. */
type ParkSeam = { reached: Promise<void>; release: () => void };
async function withParkedLock<T>(h: Harness, lock: string, work: (seam: ParkSeam) => Promise<T>): Promise<T> {
  return h.withBackendFixture(async (backend) => {
    const db = (backend as unknown as { db: Record<string, unknown> }).db;
    const own = Object.prototype.hasOwnProperty.call(db, "transaction");
    const original = db.transaction as (...args: unknown[]) => Promise<unknown>;
    let arrive: () => void = () => undefined;
    let release: () => void = () => undefined;
    const reached = new Promise<void>((resolve) => { arrive = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let armed = true;
    db.transaction = function parkedTransaction(...args: unknown[]) {
      if (armed && (new Error().stack ?? "").includes(`at ${lock} (`)) {
        armed = false;
        arrive();
        return gate.then(() => original.apply(db, args));
      }
      return original.apply(db, args);
    };
    try {
      return await work({ reached, release });
    } finally {
      release();
      if (own) db.transaction = original;
      else delete db.transaction;
    }
  });
}

test("an owner's change landing between the Admin's read and act makes the act SHARED_VIEW_CHANGED: a stale version, and an owner changed while the act waited for its locks (D-20; ruling 20)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const owner = await freshAnalyst(h, "raced");
  const view = await createView(h, owner.identity, { viewKey: VIEW_KEY, name: "Raced focus", visibility: "analysts", definition: TREATMENT_FOCUS });
  const id = String(view.id);
  const loaded = await governedItem(h, id);

  // The version branch: the owner renames the view after the Admin's page loaded it.
  const ownRename = await call(h, owner.identity, `${VIEWS}/${encodeURIComponent(id)}`, json("PATCH", { name: "Raced focus, kept" }));
  assert.equal(ownRename.status, 200, `OWNER_RENAME_STATUS ${JSON.stringify(ownRename.body).slice(0, 300)}`);
  await refused(h, "STALE_UNSHARE", () => unshare(h, admin, id, { expectedUpdatedAt: loaded.updatedAt }), 409, "SHARED_VIEW_CHANGED");
  await refused(h, "STALE_RENAME", () => rename(h, admin, id, { name: "Admin's name", expectedUpdatedAt: loaded.updatedAt }), 409, "SHARED_VIEW_CHANGED");
  await refused(h, "STALE_TRANSFER", () => transfer(h, admin, id, { ownerId: h.users.analyst, expectedUpdatedAt: loaded.updatedAt }), 409, "SHARED_VIEW_CHANGED");

  // The owner branch: while the Admin's act waits at its locks, the view's owner changes and its version does not.
  const current = await governedItem(h, id);
  const outcome = await withParkedLock(h, "withOwnerLocks", async (seam) => {
    const act = unshare(h, admin, id, { expectedUpdatedAt: current.updatedAt });
    const early = act.then((reply) => { throw new Error(`OWNER_RACE_SETTLED_BEFORE_IT_WAS_PARKED: ${reply.status}`); });
    early.catch(() => undefined);
    await Promise.race([seam.reached, early]);
    await h.withBackendFixture(async (backend) => {
      const users = rowsOf(backend, USER_UID) as unknown as { findOne: (query: Json) => Promise<Json | null> };
      const bob = await users.findOne({ where: { documentId: h.users.analyst }, select: ["id"] });
      type Knex = (table: string) => { where: (where: Json) => { select: (column: string) => Promise<Json[]>; update: (data: Json) => Promise<unknown> } };
      const db = (backend as unknown as { db: { query: (uid: string) => { update: (query: Json) => Promise<unknown> }; connection: Knex; metadata: { get: (uid: string) => { tableName: string } } } }).db;
      // The query engine stamps updatedAt on every update: the stored column value is written back as it was, so only the
      // owner moves and the Admin's version stays current.
      const table = db.metadata.get(SAVED_VIEW_UID).tableName;
      const [version] = await db.connection(table).where({ document_id: id }).select("updated_at");
      await db.query(SAVED_VIEW_UID).update({ where: { documentId: id }, data: { owner: bob?.id } });
      await db.connection(table).where({ document_id: id }).update({ updated_at: version?.updated_at });
    });
    const views = await storedViews(h);
    const changes = await sharedViewChanges(h);
    assert.equal(views.find((row) => row.documentId === id)?.owner, h.users.analyst, "THE_OWNER_DID_NOT_CHANGE");
    seam.release();
    const reply = await act;
    return { reply, views, changes };
  });
  assert.equal(outcome.reply.status, 409, `OWNER_RACE_STATUS ${JSON.stringify(outcome.reply.body).slice(0, 300)}`);
  assert.equal(reasonOf(outcome.reply), "SHARED_VIEW_CHANGED", "OWNER_RACE_REASON");
  assert.equal(new Date(String(outcome.views.find((row) => row.documentId === id)?.updatedAt)).toISOString(), current.updatedAt, "THE_FIXTURE_MOVED_THE_VERSION");
  assert.deepEqual(await storedViews(h), outcome.views, "OWNER_RACE_WROTE_THE_VIEW");
  assert.deepEqual(await sharedViewChanges(h), outcome.changes, "OWNER_RACE_WROTE_A_ROW");
});

test("the owner's share through Phase 18's operations gives the Admin's list its sharedAt, and an unshare by the owner takes the view off the list (22-13; D-20)", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;
  const owner = await freshAnalyst(h, "sharer");
  const view = await createView(h, owner.identity, { viewKey: VIEW_KEY, name: "Shared later", visibility: "personal", definition: OWNERS_ONLY });
  const id = String(view.id);
  assert.equal((await governedList(h)).some((entry) => entry.id === id), false, "A_PERSONAL_VIEW_IS_LISTED");
  const shared = await call(h, owner.identity, `${VIEWS}/${encodeURIComponent(id)}`, json("PATCH", { visibility: "analysts" }));
  assert.equal(shared.status, 200, "OWNER_SHARE_STATUS");
  const rows = await changesOfView(h, id);
  assert.deepEqual(rows.map((row) => [row.action, row.actor, row.fields]), [["shared", owner.id, [{ field: "visibility", before: "personal", after: "analysts" }]]], "OWNER_SHARE_ROW");
  const listed = listOf(await call(h, admin, `${SHARED_VIEWS}?pageSize=100`), "ADMIN_LIST");
  const item = listed.find((entry) => entry.id === id);
  assert.equal(item?.sharedAt, rows[0].createdAt, "SHARED_AT_IS_THE_OWNERS_SHARE");
  assert.ok(Date.parse(String(item?.updatedAt)) >= Date.parse(String(item?.sharedAt)) - 1_000, "SHARED_AT_AFTER_THE_LAST_CHANGE");
  const unshared = await call(h, owner.identity, `${VIEWS}/${encodeURIComponent(id)}`, json("PATCH", { visibility: "personal" }));
  assert.equal(unshared.status, 200, "OWNER_UNSHARE_STATUS");
  assert.equal((await governedList(h)).some((entry) => entry.id === id), false, "AN_UNSHARED_VIEW_IS_LISTED");
  assert.deepEqual((await changesOfView(h, id)).map((row) => [row.action, row.actor]), [["shared", owner.id], ["unshared", owner.id]], "OWNER_ROWS");
  // A view shared before sharing was recorded has no row: written straight to the store, it reads sharedAt null.
  const legacy = await h.withBackendFixture(async (backend: Core.Strapi) => {
    const created = await backend.documents(SAVED_VIEW_UID as never).create({ data: { owner: owner.id, viewKey: VIEW_KEY, name: "Shared before recording", visibility: "analysts", definition: OWNERS_ONLY } } as never) as unknown as Json;
    return String(created.documentId);
  });
  assert.equal((await governedItem(h, legacy)).sharedAt, null, "A_VIEW_SHARED_BEFORE_RECORDING_HAS_A_SHARED_AT");
});
