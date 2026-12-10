import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 18 (18-10; D-09, D-25, D-29; docs/contract-gaps/phase-18-saved-views.md) on a mounted Strapi: a human Security
 * Analyst saves the risk table's columns, sort and filters as a named view, personal by default, and finds it again.
 * Ownership is enforced in Strapi against the resolved IdamBox User: another analyst's personal view is never listed and
 * reads 404 at every operation, a shared view is changed or deleted only by its owner, and a view grants no data.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const SAVED_VIEW_UID = "api::csrm-saved-view.csrm-saved-view" as const;
const USER_UID = "api::idambox-user.idambox-user";
const VIEWS_PATH = "/api/v1/saved_views";
const VIEW_KEY = "assessment-risks";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

/** A view definition in its canonical form: the closed envelope's keys in the serialiser's order. */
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

function viewPath(id: string): string {
  return `${VIEWS_PATH}/${encodeURIComponent(id)}`;
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function read(response: Response): Promise<{ status: number; body: Json }> {
  const text = await response.text();
  return { status: response.status, body: text.length === 0 ? {} : JSON.parse(text) as Json };
}

async function listViews(h: Harness, identity: string, viewKey: string = VIEW_KEY): Promise<{ status: number; body: Json }> {
  return read(await h.request({ path: `${VIEWS_PATH}?viewKey=${encodeURIComponent(viewKey)}`, identity }));
}

async function createView(h: Harness, identity: string, body: unknown): Promise<{ status: number; body: Json }> {
  return read(await h.request({ path: VIEWS_PATH, identity, init: json("POST", body) }));
}

async function updateView(h: Harness, identity: string, id: string, body: unknown): Promise<{ status: number; body: Json }> {
  return read(await h.request({ path: viewPath(id), identity, init: json("PATCH", body) }));
}

async function deleteView(h: Harness, identity: string, id: string): Promise<{ status: number; body: Json }> {
  return read(await h.request({ path: viewPath(id), identity, init: { method: "DELETE" } }));
}

function dataOf(result: { status: number; body: Json }, label: string): Json {
  assert.ok(typeof result.body.data === "object" && result.body.data !== null && !Array.isArray(result.body.data), `${label}_NO_DATA ${JSON.stringify(result.body).slice(0, 400)}`);
  return result.body.data as Json;
}

function listOf(result: { status: number; body: Json }, label: string): Json[] {
  assert.equal(result.status, 200, `${label}_STATUS ${JSON.stringify(result.body).slice(0, 400)}`);
  assert.ok(Array.isArray(result.body.data), `${label}_NOT_A_LIST`);
  return result.body.data as Json[];
}

async function displayNameOf(h: Harness, documentId: string): Promise<string> {
  return h.withBackendFixture(async (backend: Core.Strapi) => {
    const user = await backend.documents(USER_UID as never).findOne({ documentId, fields: ["displayName"] } as never) as Json | null;
    assert.ok(user && typeof user.displayName === "string" && user.displayName.length > 0, `DISPLAY_NAME_${documentId}`);
    return user.displayName as string;
  });
}

/** Every stored view, in id order, as the database holds it: what a refused call must leave deep-equal. */
async function storedViews(h: Harness): Promise<Json[]> {
  return h.withBackendFixture(async (backend: Core.Strapi) => (
    await backend.documents(SAVED_VIEW_UID as never).findMany({ sort: ["id:asc"], populate: { owner: { fields: ["documentId"] } }, limit: 10_000 } as never) as Json[]
  ).map((row) => ({ documentId: row.documentId, viewKey: row.viewKey, name: row.name, visibility: row.visibility, definition: row.definition, owner: (row.owner as Json | null)?.documentId ?? null, updatedAt: String(row.updatedAt) })));
}

let sequence = 0;
function uniqueName(label: string): string {
  sequence += 1;
  return `${label} ${String(sequence).padStart(3, "0")}`;
}

test("a human Security Analyst saves a personal view and lists it, and so does a second human Security Analyst, who never sees the first one's personal view (D-09, D-25; F-W7)", async () => {
  const h = await harnessPromise;
  const bobName = await displayNameOf(h, h.users.analyst);
  const secondName = await displayNameOf(h, h.users.secondAnalyst);

  const created = await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: "  Treatment focus  ", visibility: "personal", definition: TREATMENT_FOCUS });
  assert.equal(created.status, 201, `CREATE_STATUS ${JSON.stringify(created.body).slice(0, 400)}`);
  const view = dataOf(created, "CREATE");
  assert.equal(typeof view.id, "string", "CREATED_ID");
  assert.deepEqual(
    { viewKey: view.viewKey, name: view.name, visibility: view.visibility, owner: view.owner, mine: view.mine, definition: view.definition },
    { viewKey: VIEW_KEY, name: "Treatment focus", visibility: "personal", owner: { documentId: h.users.analyst, displayName: bobName }, mine: true, definition: TREATMENT_FOCUS },
    "CREATED_VIEW",
  );
  assert.ok(!Number.isNaN(Date.parse(String(view.updatedAt))), "CREATED_UPDATED_AT");
  assert.deepEqual(Object.keys(view).sort(), ["definition", "id", "mine", "name", "owner", "updatedAt", "viewKey", "visibility"], "CREATED_VIEW_KEYS");

  const stored = (await storedViews(h)).find((row) => row.documentId === view.id);
  assert.deepEqual(stored?.definition, TREATMENT_FOCUS, "STORED_CANONICAL_DEFINITION");
  assert.equal(stored?.owner, h.users.analyst, "STORED_OWNER_IS_THE_RESOLVED_USER");

  const bobs = listOf(await listViews(h, h.identities.analyst), "BOB_LIST");
  const listed = bobs.find((entry) => entry.id === view.id);
  assert.ok(listed, "BOB_LIST_MISSING_HIS_VIEW");
  assert.deepEqual(listed, view, "BOB_LIST_ENTRY");

  const seconds = listOf(await listViews(h, h.identities.secondAnalyst), "SECOND_LIST");
  assert.equal(seconds.some((entry) => entry.id === view.id), false, "SECOND_ANALYST_SEES_A_PERSONAL_VIEW");
  assert.equal(JSON.stringify(seconds).includes("Treatment focus"), false, "SECOND_ANALYST_LIST_LEAKS_THE_NAME");

  const own = await createView(h, h.identities.secondAnalyst, { viewKey: VIEW_KEY, name: "Owners and their dates", visibility: "personal", definition: OWNERS_ONLY });
  assert.equal(own.status, 201, `SECOND_CREATE_STATUS ${JSON.stringify(own.body).slice(0, 400)}`);
  const secondView = dataOf(own, "SECOND_CREATE");
  const secondsAfter = listOf(await listViews(h, h.identities.secondAnalyst), "SECOND_LIST_AFTER");
  const secondListed = secondsAfter.find((entry) => entry.id === secondView.id);
  assert.deepEqual(secondListed?.owner, { documentId: h.users.secondAnalyst, displayName: secondName }, "SECOND_OWNER");
  assert.equal(secondListed?.mine, true, "SECOND_MINE");
  assert.equal(listOf(await listViews(h, h.identities.analyst), "BOB_LIST_AFTER").some((entry) => entry.id === secondView.id), false, "BOB_SEES_THE_SECOND_ANALYSTS_PERSONAL_VIEW");
});

test("the owner renames, changes and deletes their own view: 200 with the view, then 204, and it is gone from their list (D-09)", async () => {
  const h = await harnessPromise;
  const created = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Owner edits"), visibility: "personal", definition: OWNERS_ONLY }), "OWNER_CREATE");
  const id = String(created.id);

  const renamed = await updateView(h, h.identities.analyst, id, { name: "Owner edits renamed", definition: TREATMENT_FOCUS });
  assert.equal(renamed.status, 200, `RENAME_STATUS ${JSON.stringify(renamed.body).slice(0, 400)}`);
  const after = dataOf(renamed, "RENAME");
  assert.equal(after.id, id, "RENAME_KEEPS_THE_ID");
  assert.equal(after.name, "Owner edits renamed", "RENAMED");
  assert.deepEqual(after.definition, TREATMENT_FOCUS, "DEFINITION_CHANGED");
  assert.equal(after.mine, true, "RENAMED_MINE");

  const removed = await deleteView(h, h.identities.analyst, id);
  assert.equal(removed.status, 204, `DELETE_STATUS ${JSON.stringify(removed.body).slice(0, 400)}`);
  assert.equal(listOf(await listViews(h, h.identities.analyst), "LIST_AFTER_DELETE").some((entry) => entry.id === id), false, "DELETED_VIEW_STILL_LISTED");
  assert.equal((await storedViews(h)).some((row) => row.documentId === id), false, "DELETED_VIEW_STILL_STORED");
});

let analystSequence = 0;
/* A human Security Analyst of their own, callable through their own harness identity, so a bound test owns its views. */
async function freshAnalyst(h: Harness, label: string): Promise<{ id: string; identity: string }> {
  analystSequence += 1;
  const number = String(analystSequence).padStart(3, "0");
  const id = await h.createUserFixture({ email: `views.${label}.${number}@views.test`, username: `views-${label}-${number}`, displayName: `Views ${label} ${number}`, accountStatus: "active", roles: ["Security Analyst"] });
  const identity = `views-${label}-${number}`;
  h.registerTestIdentity(identity, id);
  return { id, identity };
}

/** A refused call: its status and reason, and every stored view deep-equal before and after. */
async function refused(h: Harness, label: string, call: () => Promise<{ status: number; body: Json }>, status: number, reason: string | null): Promise<void> {
  const before = await storedViews(h);
  const result = await call();
  assert.equal(result.status, status, `${label}_STATUS ${JSON.stringify(result.body).slice(0, 400)}`);
  const error = (result.body.error ?? {}) as Json;
  const details = (error.details ?? {}) as Json;
  assert.equal(details.reason ?? null, reason, `${label}_REASON ${JSON.stringify(error)}`);
  assert.equal(result.body.data ?? null, null, `${label}_DATA`);
  assert.deepEqual(await storedViews(h), before, `${label}_PERSISTENCE`);
}

test("another analyst's personal view is not found at every operation, a shared view is read by every analyst and changed only by its owner (403 NOT_VIEW_OWNER), and a non-owner saves their own copy (D-09; T-18-29, T-18-30)", async () => {
  const h = await harnessPromise;
  const bobName = await displayNameOf(h, h.users.analyst);
  const created = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: "Shared focus", definition: TREATMENT_FOCUS }), "BOB_CREATE");
  const id = String(created.id);
  assert.equal(created.visibility, "personal", "PERSONAL_BY_DEFAULT");

  // Personal: the second analyst cannot tell it exists.
  await refused(h, "PERSONAL_PATCH_BY_OTHER", () => updateView(h, h.identities.secondAnalyst, id, { name: "Taken over" }), 404, null);
  await refused(h, "PERSONAL_DELETE_BY_OTHER", () => deleteView(h, h.identities.secondAnalyst, id), 404, null);
  await refused(h, "UNKNOWN_ID_PATCH", () => updateView(h, h.identities.analyst, "no-such-view", { name: "Nothing" }), 404, null);
  await refused(h, "UNKNOWN_ID_DELETE", () => deleteView(h, h.identities.analyst, "no-such-view"), 404, null);
  const unknown = await deleteView(h, h.identities.analyst, "no-such-view");
  const personalByOther = await deleteView(h, h.identities.secondAnalyst, id);
  assert.deepEqual(personalByOther.body, unknown.body, "PERSONAL_404_DIFFERS_FROM_UNKNOWN_404");

  // Shared: every analyst reads it; only Bob changes it.
  const shared = await updateView(h, h.identities.analyst, id, { visibility: "analysts" });
  assert.equal(shared.status, 200, `SHARE_STATUS ${JSON.stringify(shared.body).slice(0, 400)}`);
  assert.equal(dataOf(shared, "SHARE").visibility, "analysts", "SHARED");
  const seconds = listOf(await listViews(h, h.identities.secondAnalyst), "SECOND_LIST_SHARED");
  const seen = seconds.find((entry) => entry.id === id);
  assert.ok(seen, "SHARED_VIEW_NOT_LISTED_FOR_THE_SECOND_ANALYST");
  assert.equal(seen.mine, false, "SHARED_VIEW_MINE_FOR_A_NON_OWNER");
  assert.deepEqual(seen.owner, { documentId: h.users.analyst, displayName: bobName }, "SHARED_VIEW_OWNER");
  assert.deepEqual(seen.definition, TREATMENT_FOCUS, "SHARED_VIEW_DEFINITION");
  const firstShared = seconds.findIndex((entry) => entry.mine === false);
  assert.ok(seconds.slice(0, firstShared < 0 ? seconds.length : firstShared).every((entry) => entry.mine === true), "OWN_VIEWS_FIRST");
  assert.ok(seconds.slice(firstShared).every((entry) => entry.mine === false), "SHARED_VIEWS_AFTER_OWN");
  await refused(h, "SHARED_PATCH_BY_OTHER", () => updateView(h, h.identities.secondAnalyst, id, { name: "Taken over" }), 403, "NOT_VIEW_OWNER");
  await refused(h, "SHARED_UNSHARE_BY_OTHER", () => updateView(h, h.identities.secondAnalyst, id, { visibility: "personal" }), 403, "NOT_VIEW_OWNER");
  await refused(h, "SHARED_DELETE_BY_OTHER", () => deleteView(h, h.identities.secondAnalyst, id), 403, "NOT_VIEW_OWNER");

  // Save as: the second analyst's own copy, under the same name, which is unique per owner, not across the team.
  const copy = await createView(h, h.identities.secondAnalyst, { viewKey: VIEW_KEY, name: "Shared focus", visibility: "personal", definition: seen.definition });
  assert.equal(copy.status, 201, `SAVE_AS_STATUS ${JSON.stringify(copy.body).slice(0, 400)}`);
  const copied = dataOf(copy, "SAVE_AS");
  assert.notEqual(copied.id, id, "SAVE_AS_IS_A_NEW_VIEW");
  assert.deepEqual(copied.owner, { documentId: h.users.secondAnalyst, displayName: await displayNameOf(h, h.users.secondAnalyst) }, "SAVE_AS_OWNER");
  assert.equal(copied.mine, true, "SAVE_AS_MINE");

  // Unshared: gone from the second analyst's list; Bob renames and deletes it.
  assert.equal((await updateView(h, h.identities.analyst, id, { visibility: "personal" })).status, 200, "UNSHARE_STATUS");
  assert.equal(listOf(await listViews(h, h.identities.secondAnalyst), "SECOND_LIST_UNSHARED").some((entry) => entry.id === id), false, "UNSHARED_VIEW_STILL_LISTED");
  assert.equal((await updateView(h, h.identities.analyst, id, { name: "Shared focus, kept" })).status, 200, "OWNER_RENAME_STATUS");
  assert.equal((await deleteView(h, h.identities.analyst, id)).status, 204, "OWNER_DELETE_STATUS");
  assert.equal(listOf(await listViews(h, h.identities.secondAnalyst), "SECOND_LIST_KEEPS_THE_COPY").some((entry) => entry.id === copied.id), true, "COPY_LOST_WITH_THE_ORIGINAL");
});

test("names are unique per owner and table ignoring case (409 SAVED_VIEW_NAME_TAKEN), on save and on rename, and a person keeps at most 50 views of a table (409 SAVED_VIEW_LIMIT) (D-09; T-18-31)", async () => {
  const h = await harnessPromise;
  const analyst = await freshAnalyst(h, "bounds");
  const first = dataOf(await createView(h, analyst.identity, { viewKey: VIEW_KEY, name: "Treatment focus", definition: TREATMENT_FOCUS }), "FIRST");
  await refused(h, "DUPLICATE_NAME_CASE", () => createView(h, analyst.identity, { viewKey: VIEW_KEY, name: "  treatment FOCUS ", definition: OWNERS_ONLY }), 409, "SAVED_VIEW_NAME_TAKEN");
  const second = dataOf(await createView(h, analyst.identity, { viewKey: VIEW_KEY, name: "Owners", definition: OWNERS_ONLY }), "SECOND");
  await refused(h, "RENAME_TO_A_TAKEN_NAME", () => updateView(h, analyst.identity, String(second.id), { name: "TREATMENT focus" }), 409, "SAVED_VIEW_NAME_TAKEN");
  const recased = await updateView(h, analyst.identity, String(first.id), { name: "Treatment Focus" });
  assert.equal(recased.status, 200, `RENAME_OWN_CASE_STATUS ${JSON.stringify(recased.body).slice(0, 300)}`);
  // Another analyst's names do not count: Bob may hold "Treatment focus" too.
  const bobs = listOf(await listViews(h, h.identities.analyst), "BOB_LIST").map((entry) => entry.name);
  assert.ok(bobs.includes("Treatment focus"), "BOB_HOLDS_THE_SAME_NAME");

  for (let n = 3; n <= 50; n += 1) {
    const result = await createView(h, analyst.identity, { viewKey: VIEW_KEY, name: `Bound view ${n}`, definition: OWNERS_ONLY });
    assert.equal(result.status, 201, `VIEW_${n}_STATUS ${JSON.stringify(result.body).slice(0, 300)}`);
  }
  assert.equal(listOf(await listViews(h, analyst.identity), "FIFTY").filter((entry) => entry.mine === true).length, 50, "FIFTY_VIEWS");
  await refused(h, "FIFTY_FIRST_VIEW", () => createView(h, analyst.identity, { viewKey: VIEW_KEY, name: "One too many", definition: OWNERS_ONLY }), 409, "SAVED_VIEW_LIMIT");
  assert.equal((await deleteView(h, analyst.identity, String(second.id))).status, 204, "DELETE_TO_MAKE_ROOM");
  assert.equal((await createView(h, analyst.identity, { viewKey: VIEW_KEY, name: "One too many", definition: OWNERS_ONLY })).status, 201, "ROOM_AFTER_DELETE");
});

test("a definition is parsed strictly on write: an unknown column, sort key, filter kind or field, a bound exceeded, an unknown body key or table is 400 SAVED_VIEW_INVALID and nothing is stored; an unknown viewKey on list is 400 (D-09; T-18-31)", async () => {
  const h = await harnessPromise;
  const base = { viewKey: VIEW_KEY, name: uniqueName("Strict"), visibility: "personal", definition: TREATMENT_FOCUS };
  const withDefinition = (patch: Json): Json => ({ ...base, definition: { ...TREATMENT_FOCUS, ...patch } });
  const cases: Array<[string, unknown]> = [
    ["UNKNOWN_COLUMN", withDefinition({ columns: [{ key: "riskNumber" }, { key: "noSuchColumn" }] })],
    ["DUPLICATE_COLUMN", withDefinition({ columns: [{ key: "riskNumber" }, { key: "riskNumber" }] })],
    ["COLUMN_WIDTH_OUT_OF_BOUNDS", withDefinition({ columns: [{ key: "riskNumber", width: 40 }] })],
    ["COLUMN_EXTRA_FIELD", withDefinition({ columns: [{ key: "riskNumber", pinned: true }] })],
    ["UNKNOWN_SORT_KEY", withDefinition({ sort: [{ key: "noSuchColumn", direction: "asc" }] })],
    ["UNKNOWN_SORT_DIRECTION", withDefinition({ sort: [{ key: "riskNumber", direction: "up" }] })],
    ["UNKNOWN_FILTER_KIND", withDefinition({ filters: [{ key: "residualRating", kind: "startsWith", value: "H" }] })],
    ["FILTER_VALUE_ON_PRESENT", withDefinition({ filters: [{ key: "residualRating", kind: "present", value: "x" }] })],
    ["FILTER_UNKNOWN_KEY", withDefinition({ filters: [{ key: "noSuchColumn", kind: "isEmpty" }] })],
    ["DEFINITION_EXTRA_FIELD", withDefinition({ viewKey: VIEW_KEY })],
    ["SCHEMA_VERSION_2", withDefinition({ schemaVersion: 2 })],
    ["NO_COLUMN", withDefinition({ columns: [] })],
    ["ONE_OF_VALUE_OVER_200", withDefinition({ filters: [{ key: "residualRating", kind: "oneOf", value: ["x".repeat(201)] }] })],
    ["CONTAINS_OVER_200", withDefinition({ filters: [{ key: "riskStatement", kind: "contains", value: "x".repeat(201) }] })],
    ["OVER_16384_BYTES", withDefinition({ filters: ["riskStatement", "riskCause"].map((key) => ({ key, kind: "oneOf", value: Array.from({ length: 50 }, (_, n) => `${n}-${"x".repeat(190)}`) })) })],
    ["NO_DEFINITION", { ...base, definition: undefined }],
    ["UNKNOWN_BODY_KEY", { ...base, owner: h.users.secondAnalyst }],
    // Phase 20 (20-10) made risk-register a key, so an unknown table is one no phase serves.
    ["UNKNOWN_TABLE", { ...base, viewKey: "my-risks" }],
    ["NAME_EMPTY", { ...base, name: "   " }],
    ["NAME_TOO_LONG", { ...base, name: "n".repeat(81) }],
    ["UNKNOWN_VISIBILITY", { ...base, visibility: "everyone" }],
    ["NOT_AN_OBJECT", [base]],
  ];
  for (const [label, body] of cases) {
    await refused(h, `CREATE_${label}`, () => createView(h, h.identities.analyst, body), 400, "SAVED_VIEW_INVALID");
  }
  const own = dataOf(await createView(h, h.identities.analyst, base), "STRICT_CREATE");
  for (const [label, body] of [
    ["NO_FIELD", {}],
    ["UNKNOWN_KEY", { name: "Renamed", columns: [] }],
    ["TABLE_CHANGE", { viewKey: VIEW_KEY }],
    ["OWNER_CHANGE", { owner: h.users.secondAnalyst }],
    ["UNKNOWN_COLUMN", { definition: { ...TREATMENT_FOCUS, columns: [{ key: "noSuchColumn" }] } }],
    ["NULL_NAME", { name: null }],
  ] as Array<[string, unknown]>) {
    await refused(h, `UPDATE_${label}`, () => updateView(h, h.identities.analyst, String(own.id), body), 400, "SAVED_VIEW_INVALID");
  }
  for (const query of ["", "?viewKey=my-risks", "?viewKey=assessment-risks&owner=x", "?viewKey=assessment-risks&viewKey=assessment-risks"]) {
    const result = await read(await h.request({ path: `${VIEWS_PATH}${query}`, identity: h.identities.analyst }));
    assert.equal(result.status, 400, `LIST_QUERY_${query}_STATUS ${JSON.stringify(result.body).slice(0, 300)}`);
    assert.equal(JSON.stringify(result.body).includes(String(own.id)), false, `LIST_QUERY_${query}_LISTED`);
  }
});

test("a stored definition reads fail safe: keys the table does not offer and unknown fields drop and the rest stands; an unknown schema version or an unreadable definition reads as no definition (D-09; T-18-03)", async () => {
  const h = await harnessPromise;
  const stale = await h.createFixtureDocument(SAVED_VIEW_UID, {
    owner: h.users.analyst, viewKey: VIEW_KEY, name: uniqueName("Stale keys"), visibility: "personal",
    definition: {
      schemaVersion: 1, retired: true,
      columns: [{ key: "riskNumber" }, { key: "retiredColumn", width: 200 }, { key: "residualRating", width: 9999 }],
      sort: [{ key: "retiredColumn", direction: "asc" }, { key: "riskNumber", direction: "desc" }],
      filters: [{ key: "retiredColumn", kind: "present" }, { key: "riskStatement", kind: "contains", value: "payroll" }, { key: "riskNumber", kind: "fuzzy" }],
    },
  });
  const later = await h.createFixtureDocument(SAVED_VIEW_UID, {
    owner: h.users.analyst, viewKey: VIEW_KEY, name: uniqueName("Later version"), visibility: "personal",
    definition: { schemaVersion: 2, columns: [{ key: "riskNumber" }], sort: [], filters: [] },
  });
  const unreadable = await h.createFixtureDocument(SAVED_VIEW_UID, {
    owner: h.users.analyst, viewKey: VIEW_KEY, name: uniqueName("Unreadable"), visibility: "personal",
    definition: { schemaVersion: 1, columns: [{ key: "retiredColumn" }], sort: [], filters: [] },
  });
  const listed = listOf(await listViews(h, h.identities.analyst), "FAIL_SAFE_LIST");
  const byId = new Map(listed.map((entry) => [entry.id, entry]));
  assert.deepEqual(byId.get(stale)?.definition, {
    schemaVersion: 1,
    columns: [{ key: "riskNumber" }, { key: "residualRating" }],
    sort: [{ key: "riskNumber", direction: "desc" }],
    filters: [{ key: "riskStatement", kind: "contains", value: "payroll" }],
  }, "STALE_KEYS_DROPPED_THE_REST_KEPT");
  assert.equal(byId.get(later)?.definition, null, "LATER_VERSION_READS_AS_NONE");
  assert.equal(byId.has(later), true, "LATER_VERSION_STILL_LISTED");
  assert.equal(byId.get(unreadable)?.definition, null, "UNREADABLE_READS_AS_NONE");
  // Its owner may replace a definition that reads as none with one that reads.
  const repaired = await updateView(h, h.identities.analyst, later, { definition: OWNERS_ONLY });
  assert.equal(repaired.status, 200, `REPAIR_STATUS ${JSON.stringify(repaired.body).slice(0, 300)}`);
  assert.deepEqual(dataOf(repaired, "REPAIR").definition, OWNERS_ONLY, "REPAIRED");
});

test("only a human Security Analyst may use saved views: at every operation the Requestor, an unrelated Requestor, a risk owner, the service identity, the role-less agent identity and an unresolved identity are 403, no token is 401, and nothing is stored or disclosed (D-25; T-18-69)", async () => {
  const h = await harnessPromise;
  const view = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Closed to others"), visibility: "analysts", definition: TREATMENT_FOCUS }), "CLOSED_CREATE");
  const id = String(view.id);
  const operations: Array<[string, (identity: string | undefined, omitApiToken?: boolean) => Promise<{ status: number; body: Json }>]> = [
    ["LIST", async (identity, omitApiToken) => read(await h.request({ path: `${VIEWS_PATH}?viewKey=${VIEW_KEY}`, identity, omitApiToken }))],
    ["CREATE", async (identity, omitApiToken) => read(await h.request({ path: VIEWS_PATH, identity, omitApiToken, init: json("POST", { viewKey: VIEW_KEY, name: "Not theirs", definition: TREATMENT_FOCUS }) }))],
    ["UPDATE", async (identity, omitApiToken) => read(await h.request({ path: viewPath(id), identity, omitApiToken, init: json("PATCH", { name: "Not theirs" }) }))],
    ["DELETE", async (identity, omitApiToken) => read(await h.request({ path: viewPath(id), identity, omitApiToken, init: { method: "DELETE" } }))],
  ];
  for (const [operation, call] of operations) {
    for (const [label, identity] of [
      ["OWNER", h.identities.owner],
      ["OTHER_REQUESTOR", h.identities.otherRequestor],
      ["RISK_OWNER", h.identities.riskOwner],
      ["SERVICE_AGENT", h.identities.serviceAnalystAgent],
      ["ANALYST_AGENT", h.identities.analystAgent],
      ["NO_IDENTITY", undefined],
    ] as const) {
      const before = await storedViews(h);
      const result = await call(identity);
      assert.equal(result.status, 403, `${operation}_${label}_STATUS ${JSON.stringify(result.body).slice(0, 300)}`);
      const text = JSON.stringify(result.body);
      assert.equal(text.includes(id) || text.includes("Closed to others"), false, `${operation}_${label}_DISCLOSED`);
      assert.deepEqual(await storedViews(h), before, `${operation}_${label}_PERSISTENCE`);
    }
    const before = await storedViews(h);
    const tokenless = await call(h.identities.analyst, true);
    assert.equal(tokenless.status, 401, `${operation}_NO_TOKEN_STATUS`);
    assert.deepEqual(await storedViews(h), before, `${operation}_NO_TOKEN_PERSISTENCE`);
  }
});

test("a view grants no data: saving, sharing and deleting views leaves the analyst's assessment read exactly as it was (D-09)", async () => {
  const h = await harnessPromise;
  sequence += 1;
  const request = await h.createAssessmentRequestFixture({ requestNumber: `VIEWS-NO-DATA-${sequence}`, title: "Saved views grant no data", requestStatus: "risk-assessment-drafted", requestor: "owner" });
  const assessment = await h.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: `ASM-2026-VIEW${String(sequence).padStart(3, "0")}`, assessmentStatus: "draft", assessmentRequest: request });
  await h.createRiskRegisterFixture(assessment, { riskNumber: `RSK-2026-VIEW${String(sequence).padStart(3, "0")}`, riskStatement: "A view never widens a read" });
  const detail = async (identity: string) => read(await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessment)}`, identity }));
  const before = await detail(h.identities.analyst);
  assert.equal(before.status, 200, `DETAIL_BEFORE ${JSON.stringify(before.body).slice(0, 300)}`);
  const ownerBefore = await detail(h.identities.otherRequestor);
  const created = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Every column"), visibility: "analysts", definition: { schemaVersion: 1, columns: offeredColumns().map((key) => ({ key })), sort: [], filters: [] } }), "NO_DATA_CREATE");
  assert.deepEqual(await detail(h.identities.analyst), before, "VIEW_CHANGED_THE_ANALYST_READ");
  assert.deepEqual(await detail(h.identities.otherRequestor), ownerBefore, "VIEW_CHANGED_ANOTHERS_READ");
  assert.equal((await deleteView(h, h.identities.analyst, String(created.id))).status, 204, "NO_DATA_DELETE");
  assert.deepEqual(await detail(h.identities.analyst), before, "DELETE_CHANGED_THE_ANALYST_READ");
});

/** Columns the risk table offers (the export vocabulary's view, 18-08), the marker columns among them. */
function offeredColumns(): string[] {
  return ["riskNumber", "riskStatement", "residualRating", "riskOwner", "treatmentPlan", "targetDate", "contestPoints", "responsesAwaitingDecision", "aiValuesToConfirm", "notOnScale", "status"];
}

/*
 * Code review TS-05 (18-REVIEW.md; cross-cutting check 1, no existence oracle): another analyst's personal view reads
 * exactly as an unknown id, by body, on PATCH as on DELETE, for a well-formed fabricated id too; and a caller without the
 * grant reads the same 403 on a real view as on a fabricated one. Nothing is stored or changed.
 */
const FABRICATED_VIEW_ID = "e2emissingview0000000000";

test("18-REVIEW TS-05: a non-owner's PATCH of a personal view is the unknown id's 404 body, and a non-grant caller's 403 on a real view is the same as on a fabricated one, deep-equal", async () => {
  const h = await harnessPromise;
  const id = String(dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Parity"), visibility: "personal", definition: TREATMENT_FOCUS }), "PARITY_CREATE").id);
  const unchanged = async (call: () => Promise<{ status: number; body: Json }>, label: string): Promise<{ status: number; body: Json }> => {
    const before = await storedViews(h);
    const result = await call();
    assert.deepEqual(await storedViews(h), before, `${label}_PERSISTENCE`);
    return result;
  };
  const unknownPatch = await unchanged(() => updateView(h, h.identities.secondAnalyst, "no-such-view", { name: "Taken over" }), "UNKNOWN_PATCH");
  assert.equal(unknownPatch.status, 404, "UNKNOWN_PATCH_STATUS");
  assert.deepEqual(await unchanged(() => updateView(h, h.identities.secondAnalyst, id, { name: "Taken over" }), "PERSONAL_PATCH_BY_OTHER"), unknownPatch, "PERSONAL_PATCH_404_DIFFERS_FROM_UNKNOWN_404");
  assert.deepEqual(await unchanged(() => updateView(h, h.identities.secondAnalyst, FABRICATED_VIEW_ID, { name: "Taken over" }), "FABRICATED_PATCH"), unknownPatch, "FABRICATED_PATCH_404_DIFFERS_FROM_UNKNOWN_404");
  const unknownDelete = await unchanged(() => deleteView(h, h.identities.secondAnalyst, FABRICATED_VIEW_ID), "FABRICATED_DELETE");
  assert.deepEqual(await unchanged(() => deleteView(h, h.identities.secondAnalyst, id), "PERSONAL_DELETE_BY_OTHER"), unknownDelete, "PERSONAL_DELETE_404_DIFFERS_FROM_FABRICATED_404");

  for (const [label, identity] of [["OWNER", h.identities.owner], ["OTHER_REQUESTOR", h.identities.otherRequestor], ["SERVICE_AGENT", h.identities.serviceAnalystAgent]] as const) {
    for (const [operation, call] of [
      ["UPDATE", (viewId: string) => updateView(h, identity, viewId, { name: "Not theirs" })],
      ["DELETE", (viewId: string) => deleteView(h, identity, viewId)],
    ] as const) {
      const real = await unchanged(() => call(id), `${label}_${operation}_REAL`);
      assert.equal(real.status, 403, `${label}_${operation}_REAL_STATUS`);
      assert.deepEqual(await unchanged(() => call(FABRICATED_VIEW_ID), `${label}_${operation}_FABRICATED`), real, `${label}_${operation}_403_DIFFERS_ON_A_FABRICATED_VIEW`);
    }
  }
});

/*
 * Code review TS-03 (18-REVIEW.md; T-18-31, "the name and count checks and the write they guard are one step"): two
 * creates at once, on 17.2's withParkedRead pattern, in this file only. The first create is parked at the transaction
 * withOwnerLock opens (told apart by name on the stack: the document service opens one for every read), after it holds
 * the owner's queue and before it holds SQLite's one connection, so the second create's reads outside the lock run
 * against the state before the first create's write, and it must wait at the lock. Checks outside the lock would pass
 * in both, so both would land. (BB-01's saved-views-owner-lock.unit proves the PostgreSQL advisory lock's statement.)
 */
type ParkSeam = { reached: Promise<void>; release: () => void };

/* The first strapi.db.transaction that `lock` opens after this call waits for `release`; every other one runs at once. */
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

/* Whether `pending` is still unsettled after `ms`: the second act waits for the first act's lock. */
async function stillWaiting(pending: Promise<unknown>, ms = 1_500): Promise<boolean> {
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, ms));
  return !settled;
}

/* Parks `first` at the owner's lock, sends `second` while it waits, proves `second` waits, and returns both results. */
async function race(h: Harness, first: () => Promise<{ status: number; body: Json }>, second: () => Promise<{ status: number; body: Json }>, label: string): Promise<Array<{ status: number; body: Json }>> {
  return withParkedLock(h, "withOwnerLocks", async (seam) => {
    const one = first();
    const early = one.then((result) => { throw new Error(`${label}_FIRST_SETTLED_BEFORE_IT_WAS_PARKED: ${result.status}`); });
    early.catch(() => undefined);
    await Promise.race([seam.reached, early]);
    const two = second();
    assert.ok(await stillWaiting(two), `${label}_THE_SECOND_CREATE_DID_NOT_WAIT_FOR_THE_FIRST'S_LOCK`);
    seam.release();
    return Promise.all([one, two]);
  });
}

test("18-REVIEW TS-03: two creates at 49 views at once: the first is the 50th, the second waits at the owner's lock and is 409 SAVED_VIEW_LIMIT; two creates of one name: one lands, the other is 409 SAVED_VIEW_NAME_TAKEN (T-18-31)", async () => {
  const h = await harnessPromise;
  const analyst = await freshAnalyst(h, "race");
  for (let n = 1; n <= 49; n += 1) {
    const result = await createView(h, analyst.identity, { viewKey: VIEW_KEY, name: `Race view ${n}`, definition: OWNERS_ONLY });
    assert.equal(result.status, 201, `VIEW_${n}_STATUS ${JSON.stringify(result.body).slice(0, 300)}`);
  }
  const create = (name: string) => () => createView(h, analyst.identity, { viewKey: VIEW_KEY, name, definition: OWNERS_ONLY });
  const [fiftieth, fiftyFirst] = await race(h, create("The 50th view"), create("The 51st view"), "TWO_CREATES_AT_49");
  assert.equal(fiftieth.status, 201, `THE_50TH ${JSON.stringify(fiftieth.body).slice(0, 300)}`);
  assert.equal(fiftyFirst.status, 409, `THE_51ST ${JSON.stringify(fiftyFirst.body).slice(0, 300)}`);
  assert.equal(((fiftyFirst.body.error as Json).details as Json).reason, "SAVED_VIEW_LIMIT", "THE_51ST_REASON");
  const own = (await storedViews(h)).filter((row) => row.owner === analyst.id);
  assert.equal(own.length, 50, "THE_BOUND_WAS_PASSED");

  const other = await freshAnalyst(h, "race-name");
  const [named, taken] = await race(h, () => createView(h, other.identity, { viewKey: VIEW_KEY, name: "Treatment focus", definition: TREATMENT_FOCUS }),
    () => createView(h, other.identity, { viewKey: VIEW_KEY, name: "treatment FOCUS", definition: OWNERS_ONLY }), "TWO_CREATES_OF_ONE_NAME");
  assert.equal(named.status, 201, `THE_FIRST_NAME ${JSON.stringify(named.body).slice(0, 300)}`);
  assert.equal(taken.status, 409, `THE_SECOND_NAME ${JSON.stringify(taken.body).slice(0, 300)}`);
  assert.equal(((taken.body.error as Json).details as Json).reason, "SAVED_VIEW_NAME_TAKEN", "THE_SECOND_NAME_REASON");
  assert.deepEqual((await storedViews(h)).filter((row) => row.owner === other.id).map((row) => row.name), ["Treatment focus"], "ONE_NAME_TWICE");
});

/*
 * Phase 20 (20-10; D-23; F-W9): a risk-register view keeps Phase 18's envelope. Its columns are the register view's
 * vocabulary columns, its one sort key a register sort field, and each filter a register query parameter whose value
 * the register's own closed parser accepts. Strict on write, fail safe on read; a view never grants rows.
 */
test("a risk-register view saves the register's own filters and sort, refuses what the register's parser refuses, and reads fail safe (Phase 20 D-23)", async () => {
  const h = await harnessPromise;
  const definition: Json = {
    schemaVersion: 1,
    columns: [{ key: "riskNumber" }, { key: "assessmentType" }, { key: "division" }],
    sort: [{ key: "assessmentType", direction: "asc" }],
    filters: [{ key: "assessmentType", kind: "contains", value: "Project" }, { key: "stage", kind: "contains", value: "released" }],
  };
  const created = await createView(h, h.identities.analyst, { viewKey: "risk-register", name: uniqueName("Project risks"), visibility: "personal", definition });
  const view = dataOf(created, "REGISTER_VIEW_CREATE");
  assert.equal(view.viewKey, "risk-register", "REGISTER_VIEW_KEY");
  assert.deepEqual(view.definition, definition, "REGISTER_VIEW_DEFINITION");
  const listed = await listViews(h, h.identities.analyst, "risk-register");
  assert.equal(listed.status, 200, "REGISTER_VIEW_LIST");
  assert.ok((listed.body.data as Json[]).some((entry) => entry.id === view.id), "REGISTER_VIEW_NOT_LISTED");
  assert.ok(!(listed.body.data as Json[]).some((entry) => "data" in entry || "rows" in entry), "REGISTER_VIEW_GRANTS_ROWS");
  for (const [label, bad] of [
    ["VALUE", { ...definition, filters: [{ key: "assessmentType", kind: "contains", value: "project" }] }],
    ["KEY", { ...definition, filters: [{ key: "page", kind: "contains", value: "2" }] }],
    ["SORT", { ...definition, sort: [{ key: "riskType", direction: "asc" }] }],
    ["COLUMN", { ...definition, columns: [{ key: "notAColumn" }] }],
  ] as const) {
    const refusedView = await createView(h, h.identities.analyst, { viewKey: "risk-register", name: uniqueName(`Bad ${label}`), definition: bad });
    assert.equal(refusedView.status, 400, `REGISTER_VIEW_ACCEPTED_${label}`);
  }
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    await (backend.documents(SAVED_VIEW_UID as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({
      documentId: view.id,
      data: { definition: { ...definition, filters: [...(definition.filters as Json[]), { key: "division", kind: "contains", value: "" }, { key: "unknown", kind: "contains", value: "x" }] } },
    });
  });
  const reread = (await listViews(h, h.identities.analyst, "risk-register")).body.data as Json[];
  assert.deepEqual(reread.find((entry) => entry.id === view.id)?.definition, definition, "REGISTER_VIEW_READ_NOT_FAIL_SAFE");
});

test("a risk-register view holds the position and exception filters, refuses what the register refuses and drops a display entry on read (21-12; ruling 12)", async () => {
  const h = await harnessPromise;
  const definition: Json = {
    schemaVersion: 1,
    columns: [{ key: "riskNumber" }, { key: "residualRating" }],
    sort: [{ key: "residualRating", direction: "desc" }],
    filters: [
      { key: "residualLikelihood", kind: "contains", value: "not-on-scale" },
      { key: "inherentConsequence", kind: "contains", value: "Major" },
      { key: "exception", kind: "contains", value: "yes" },
      // 21-12 Task 3 (ruling 17): the confirmed acceptances, as the Accepted risks view holds them.
      { key: "decisionReview", kind: "contains", value: "confirmed" },
    ],
  };
  const created = await createView(h, h.identities.analyst, { viewKey: "risk-register", name: uniqueName("Off the scale"), visibility: "personal", definition });
  const view = dataOf(created, "REGISTER_POSITION_VIEW_CREATE");
  assert.deepEqual(view.definition, definition, "REGISTER_POSITION_VIEW_DEFINITION");
  for (const [label, filter] of [
    ["POSITION_VALUE", { key: "residualLikelihood", kind: "contains", value: "Somewhat" }],
    ["POSITION_AXIS", { key: "inherentConsequence", kind: "contains", value: "Likely" }],
    ["EXCEPTION_VALUE", { key: "exception", kind: "contains", value: "no" }],
    // D-08's deferral (UI-D17): the display is an address value, never a register filter, so a view never holds it.
    ["DISPLAY", { key: "display", kind: "contains", value: "heat-map" }],
  ] as const) {
    const refusedView = await createView(h, h.identities.analyst, { viewKey: "risk-register", name: uniqueName(`Bad ${label}`), definition: { ...definition, filters: [filter] } });
    assert.equal(refusedView.status, 400, `REGISTER_POSITION_VIEW_ACCEPTED_${label}`);
  }
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    await (backend.documents(SAVED_VIEW_UID as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({
      documentId: view.id,
      data: { definition: { ...definition, filters: [...(definition.filters as Json[]), { key: "display", kind: "contains", value: "heat-map" }] } },
    });
  });
  const reread = (await listViews(h, h.identities.analyst, "risk-register")).body.data as Json[];
  assert.deepEqual(reread.find((entry) => entry.id === view.id)?.definition, definition, "REGISTER_POSITION_VIEW_KEPT_DISPLAY");
});

/*
 * Phase 22 (22-13; D-12, D-20; 18 D-09): the owner's sharing of a view is recorded. Bob's share, unshare and delete of a
 * shared view each write one change row (area shared-views) with Bob as actor; a personal view's create, rename and
 * delete write nothing; a share whose row cannot be written leaves neither; and the Admin, who governs the shared set,
 * still cannot share, create or change a view through these operations.
 */
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

/** Every shared-view change row about `id`, in id order, as its action, fields, actor and origin. */
async function sharingRows(h: Harness, id: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend: Core.Strapi) => (await (backend.db as unknown as { query: (uid: string) => { findMany: (query: Json) => Promise<Json[]> } }).query(CHANGE_UID).findMany({
    where: { area: "shared-views", subjectRef: id },
    populate: { actor: { select: ["documentId"] } },
    orderBy: { id: "asc" },
  })).map((row) => ({ subjectType: row.subjectType, subjectLabel: row.subjectLabel, action: row.action, fields: ((row.changes as Json).fields as Json[]).map((field) => [field.field, field.before, field.after]), actor: (row.actor as Json | null)?.documentId ?? null, origin: row.origin })));
}

test("Bob's own share, unshare and delete of a shared view each write one change row with Bob as actor, and a personal view's create, rename and delete write none (22-13; D-12, D-20)", async () => {
  const h = await harnessPromise;
  const row = (action: string, label: string, before: string | null, after: string | null) => ({ subjectType: "shared-view", subjectLabel: label, action, fields: [["visibility", before, after]], actor: h.users.analyst, origin: "csrm" });

  const personal = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Recorded personal"), visibility: "personal", definition: OWNERS_ONLY }), "PERSONAL");
  const personalId = String(personal.id);
  assert.equal((await updateView(h, h.identities.analyst, personalId, { name: `${String(personal.name)} renamed` })).status, 200, "PERSONAL_RENAME");
  assert.deepEqual(await sharingRows(h, personalId), [], "A_PERSONAL_VIEW_WROTE_A_ROW");

  const shared = await updateView(h, h.identities.analyst, personalId, { visibility: "analysts", name: "Recorded shared" });
  assert.equal(shared.status, 200, "SHARE_STATUS");
  assert.deepEqual(await sharingRows(h, personalId), [row("shared", "Recorded shared", "personal", "analysts")], "SHARE_ROW");
  assert.equal((await updateView(h, h.identities.analyst, personalId, { name: "Recorded shared, renamed" })).status, 200, "SHARED_RENAME");
  assert.equal((await sharingRows(h, personalId)).length, 1, "A_RENAME_OF_A_SHARED_VIEW_WROTE_A_ROW");
  assert.equal((await updateView(h, h.identities.analyst, personalId, { visibility: "personal" })).status, 200, "UNSHARE_STATUS");
  assert.deepEqual((await sharingRows(h, personalId)).slice(1), [row("unshared", "Recorded shared, renamed", "analysts", "personal")], "UNSHARE_ROW");
  assert.equal((await updateView(h, h.identities.analyst, personalId, { visibility: "personal" })).status, 200, "UNSHARE_AGAIN_STATUS");
  assert.equal((await sharingRows(h, personalId)).length, 2, "AN_UNCHANGED_VISIBILITY_WROTE_A_ROW");
  assert.equal((await deleteView(h, h.identities.analyst, personalId)).status, 204, "PERSONAL_DELETE");
  assert.equal((await sharingRows(h, personalId)).length, 2, "A_PERSONAL_DELETE_WROTE_A_ROW");

  const createdShared = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Created shared"), visibility: "analysts", definition: OWNERS_ONLY }), "CREATED_SHARED");
  const sharedId = String(createdShared.id);
  assert.deepEqual(await sharingRows(h, sharedId), [row("shared", String(createdShared.name), null, "analysts")], "CREATED_SHARED_ROW");
  assert.equal((await deleteView(h, h.identities.analyst, sharedId)).status, 204, "SHARED_DELETE");
  assert.deepEqual((await sharingRows(h, sharedId)).slice(1), [row("deleted", String(createdShared.name), "analysts", null)], "DELETE_ROW");
});

test("a share whose change row cannot be written leaves neither the view's change nor a row (22-13; D-12)", async () => {
  const h = await harnessPromise;
  const view = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Rolled back"), visibility: "personal", definition: OWNERS_ONLY }), "ROLLBACK_CREATE");
  const id = String(view.id);
  const before = await storedViews(h);
  const result = await h.withBackendFixture(async (backend: Core.Strapi) => {
    const strapi = backend as unknown as { documents: (uid: string) => Record<string, unknown> };
    const original = strapi.documents;
    // The row is written, then the act throws: the transaction must take both back. `documents` is a getter on Strapi's
    // prototype, so the seam is an own property, deleted afterwards.
    Object.defineProperty(strapi, "documents", {
      configurable: true,
      writable: true,
      value: new Proxy(original, {
        apply(target, self, args: [string]) {
          const service = Reflect.apply(target, self, args) as Record<string, unknown>;
          if (args[0] !== CHANGE_UID) return service;
          return { ...service, create: async (query: unknown) => { await (service.create as (query: unknown) => Promise<unknown>)(query); throw new Error("Injected failure after the change row"); } };
        },
      }),
    });
    try {
      return await updateView(h, h.identities.analyst, id, { visibility: "analysts" });
    } finally {
      delete (strapi as { documents?: unknown }).documents;
    }
  });
  assert.equal(result.status, 500, `ROLLBACK_STATUS ${JSON.stringify(result.body).slice(0, 300)}`);
  assert.doesNotMatch(JSON.stringify(result.body), /Injected failure/, "ROLLBACK_LEAKED_THE_ERROR");
  assert.deepEqual(await storedViews(h), before, "THE_VIEW_CHANGE_STAYED");
  assert.deepEqual(await sharingRows(h, id), [], "THE_ROW_STAYED");
});

test("the Admin cannot create, share, change or delete a view through the saved-view operations: sharing stays the owner's act (22-13; 18 D-09; D-02)", async () => {
  const h = await harnessPromise;
  const view = dataOf(await createView(h, h.identities.analyst, { viewKey: VIEW_KEY, name: uniqueName("Owner only"), visibility: "personal", definition: OWNERS_ONLY }), "OWNER_ONLY");
  const id = String(view.id);
  await refused(h, "ADMIN_CREATE_SHARED", () => createView(h, h.identities.admin, { viewKey: VIEW_KEY, name: "Admin shared", visibility: "analysts", definition: OWNERS_ONLY }), 403, null);
  await refused(h, "ADMIN_SHARE", () => updateView(h, h.identities.admin, id, { visibility: "analysts" }), 403, null);
  await refused(h, "ADMIN_DELETE", () => deleteView(h, h.identities.admin, id), 403, null);
  assert.equal((await listViews(h, h.identities.admin)).status, 403, "ADMIN_LIST");
  assert.deepEqual(await sharingRows(h, id), [], "AN_ADMIN_REFUSAL_WROTE_A_ROW");
});
