import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-10; D-19, D-12, D-04, D-02; 22-UI-SPEC §7 and orchestrator amendment 1; ADMIN-07): the division and
 * business unit lists the Admin keeps, the form metadata every active user reads them through, and the request field
 * rule that holds a new division or business unit to them. Only the Admin reaches the list operations; every other
 * caller is refused before a body is read, with the lists and the change log unchanged. Every label here starts with
 * `Fixture `, and each test names its own entries, so no test depends on another's or on the lists being empty.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json; text: string };

const DIVISION_UID = "api::csrm-division.csrm-division";
const BUSINESS_UNIT_UID = "api::csrm-business-unit.csrm-business-unit";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const DIVISIONS = "/api/v1/divisions";
const FORM_METADATA = "/api/v1/assessment_requests/form_metadata";
const REQUESTS = "/api/csrm-assessment-requests";

let sequence = 0;
/** A run-unique suffix, so each test's labels and request numbers are its own. */
function tag(): string {
  sequence += 1;
  return `${process.pid}-${sequence}`;
}

async function send(h: Harness, identity: string | undefined, requestPath: string, init?: RequestInit): Promise<Reply> {
  const response = await h.request({ path: requestPath, ...(identity === undefined ? {} : { identity }), ...(init === undefined ? {} : { init }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text };
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

const dataOf = (reply: Reply) => reply.body.data as Json;
const errorOf = (reply: Reply) => (reply.body.error ?? {}) as Json;
const detailsOf = (reply: Reply) => (errorOf(reply).details ?? {}) as Json;

type Rows = { findMany: (query: Json) => Promise<Json[]>; count: (query: Json) => Promise<number> };
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

/** Every division, unit and request list change row as stored, in id order. */
async function listState(h: Harness): Promise<unknown> {
  return h.withBackendFixture(async (backend) => ({
    divisions: (await rowsOf(backend, DIVISION_UID).findMany({ orderBy: { id: "asc" } }))
      .map((row) => [row.documentId, row.label, row.position, row.isActive]),
    units: (await rowsOf(backend, BUSINESS_UNIT_UID).findMany({ populate: { division: { select: ["documentId"] } }, orderBy: { id: "asc" } }))
      .map((row) => [row.documentId, row.label, row.position, row.isActive, row.retiredWithDivision, (row.division as Json | null)?.documentId ?? null]),
    changes: await requestListChanges(h),
  }));
}

/** The request list change rows, in id order, each as its subject, action, fields, origin and actor. */
async function requestListChanges(h: Harness): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => (await rowsOf(backend, CHANGE_UID).findMany({
    where: { area: "request-lists" },
    populate: { actor: { select: ["documentId"] } },
    orderBy: { id: "asc" },
  })).map((row) => ({
    documentId: row.documentId,
    subjectType: row.subjectType,
    subjectRef: row.subjectRef,
    subjectLabel: row.subjectLabel,
    action: row.action,
    fields: (row.changes as Json).fields,
    origin: row.origin,
    actor: (row.actor as Json | null)?.documentId ?? null,
    batchId: row.batchId ?? null,
  })));
}

/** The change rows written since `before` (a list of change rows), in id order. */
async function changesSince(h: Harness, before: readonly Json[]): Promise<Json[]> {
  const seen = new Set(before.map((row) => row.documentId));
  return (await requestListChanges(h)).filter((row) => !seen.has(row.documentId));
}

/** The requests a person raised, with their division and business unit, in id order. */
async function requestsOf(h: Harness, userDocumentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => rowsOf(backend, REQUEST_UID).findMany({
    where: { requestor: { documentId: userDocumentId } },
    select: ["documentId", "title", "division", "businessUnit", "requestStatus"],
    orderBy: { id: "asc" },
  }));
}

/** The Admin adds a division, then a unit under it; returns both ids. */
async function addDivisionWithUnit(h: Harness, division: string, unit: string): Promise<{ division: string; unit: string; reply: Reply }> {
  const created = await send(h, h.identities.admin, DIVISIONS, json("POST", { label: division }));
  assert.equal(created.status, 201, created.text.slice(0, 300));
  const divisionId = String(dataOf(created).id);
  const withUnit = await send(h, h.identities.admin, `${DIVISIONS}/${encodeURIComponent(divisionId)}/business_units`, json("POST", { label: unit }));
  assert.equal(withUnit.status, 201, withUnit.text.slice(0, 300));
  const units = dataOf(withUnit).businessUnits as Json[];
  const added = units.find((entry) => entry.label === unit);
  assert.ok(added, `UNIT_NOT_SERVED_${unit}`);
  return { division: divisionId, unit: String(added.id), reply: withUnit };
}

test("the Admin adds a division with a unit, each with a created change row, and Jane's request form reads them (D-19, D-12)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const divisionLabel = `Fixture Technology ${suffix}`;
  const unitLabel = `Fixture Security Operations ${suffix}`;
  const before = await requestListChanges(h);

  const created = await send(h, h.identities.admin, DIVISIONS, json("POST", { label: `  Fixture   Technology ${suffix} ` }));
  assert.equal(created.status, 201, created.text.slice(0, 300));
  const division = dataOf(created);
  assert.equal(division.label, divisionLabel, "LABEL_NOT_NORMALISED");
  assert.equal(division.isActive, true);
  assert.equal(division.usedOn, 0);
  assert.deepEqual(division.businessUnits, []);
  assert.ok(typeof division.id === "string" && division.id.length > 0, "DIVISION_ID");
  assert.ok(Number.isInteger(division.position) && (division.position as number) >= 0, "DIVISION_POSITION");

  const withUnit = await send(h, h.identities.admin, `${DIVISIONS}/${encodeURIComponent(String(division.id))}/business_units`, json("POST", { label: unitLabel }));
  assert.equal(withUnit.status, 201, withUnit.text.slice(0, 300));
  assert.equal(dataOf(withUnit).id, division.id, "A_UNIT_ACT_ANSWERS_ITS_DIVISION");
  const units = dataOf(withUnit).businessUnits as Json[];
  assert.equal(units.length, 1);
  const unit = units[0]!;
  assert.deepEqual({ ...unit, id: null }, { id: null, label: unitLabel, position: 0, isActive: true, retiredWithDivision: false, usedOn: 0 }, "UNIT_SHAPE");

  // One created row per act, the Admin's, naming its subject.
  const rows = await changesSince(h, before);
  assert.deepEqual(rows.map((row) => [row.subjectType, row.subjectRef, row.subjectLabel, row.action, row.origin, row.actor]), [
    ["division", division.id, divisionLabel, "created", "csrm", h.users.admin],
    ["business-unit", unit.id, unitLabel, "created", "csrm", h.users.admin],
  ], "CREATED_ROWS");
  assert.deepEqual(rows[0]!.fields, [{ field: "label", before: null, after: divisionLabel }, { field: "position", before: null, after: division.position }], "DIVISION_CREATED_FIELDS");
  assert.deepEqual(rows[1]!.fields, [
    { field: "label", before: null, after: unitLabel }, { field: "position", before: null, after: 0 }, { field: "division", before: null, after: divisionLabel },
  ], "UNIT_CREATED_FIELDS");

  // The Admin's read lists both, unused.
  const listed = await send(h, h.identities.admin, DIVISIONS);
  assert.equal(listed.status, 200, listed.text.slice(0, 300));
  const entry = (listed.body.data as Json[]).find((candidate) => candidate.id === division.id);
  assert.ok(entry, "ADMIN_READ_LACKS_THE_DIVISION");
  assert.equal(entry.usedOn, 0);
  assert.equal(entry.label, divisionLabel);
  assert.deepEqual((entry.businessUnits as Json[]).map((candidate) => [candidate.id, candidate.label, candidate.usedOn, candidate.isActive]), [[unit.id, unitLabel, 0, true]], "ADMIN_READ_UNITS");

  // Jane's form metadata lists them, whatever else the lists hold.
  const form = await send(h, h.identities.owner, FORM_METADATA);
  assert.equal(form.status, 200, form.text.slice(0, 300));
  const offered = (dataOf(form).divisions as Json[]).find((candidate) => candidate.id === division.id);
  assert.deepEqual(offered, { id: division.id, label: divisionLabel, isActive: true, businessUnits: [{ id: unit.id, label: unitLabel, isActive: true }] }, "FORM_METADATA_ENTRY");
});

test("every active identity reads the form metadata: active divisions in list order, each with its units, and nothing else (D-19)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const first = await addDivisionWithUnit(h, `Fixture Ordered A ${suffix}`, `Fixture Ordered Unit ${suffix}`);
  for (const identity of [h.identities.owner, h.identities.otherRequestor, h.identities.analyst, h.identities.riskOwner, h.identities.serviceAnalystAgent, h.identities.admin]) {
    const form = await send(h, identity, FORM_METADATA);
    assert.equal(form.status, 200, `${identity}: ${form.text.slice(0, 300)}`);
    assert.deepEqual(Object.keys(form.body), ["data"], `FORM_METADATA_ENVELOPE_${identity}`);
    assert.deepEqual(Object.keys(dataOf(form)), ["divisions"], `FORM_METADATA_KEYS_${identity}`);
    const divisions = dataOf(form).divisions as Json[];
    for (const division of divisions) {
      assert.deepEqual(Object.keys(division).sort(), ["businessUnits", "id", "isActive", "label"], `FORM_METADATA_DIVISION_KEYS_${identity}`);
      for (const unit of division.businessUnits as Json[]) assert.deepEqual(Object.keys(unit).sort(), ["id", "isActive", "label"], `FORM_METADATA_UNIT_KEYS_${identity}`);
    }
    assert.ok(divisions.some((division) => division.id === first.division), `FORM_METADATA_LACKS_THE_DIVISION_${identity}`);
  }
  const missing = await send(h, undefined, FORM_METADATA);
  assert.equal(missing.status, 403, "NO_IDAMBOX_USER_READ_THE_FORM_METADATA");
});

test("Jane's request takes a listed division and unit as the list's labels, and an off-list division is refused 400 DIVISION_NOT_ON_LIST with nothing stored (D-19, D-04)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  await addDivisionWithUnit(h, `Fixture Technology ${suffix}`, `Fixture Security Operations ${suffix}`);
  const before = await requestsOf(h, h.users.owner);

  const created = await send(h, h.identities.owner, REQUESTS, json("POST", { data: {
    title: `Listed request ${suffix}`, requestStatus: "draft",
    division: `fixture technology ${suffix}`, businessUnit: `  fixture security   operations ${suffix}`,
  } }));
  assert.equal(created.status, 200, created.text.slice(0, 300));
  const stored = (await requestsOf(h, h.users.owner)).find((row) => row.title === `Listed request ${suffix}`);
  assert.ok(stored, "THE_LISTED_REQUEST_WAS_NOT_STORED");
  assert.equal(stored.division, `Fixture Technology ${suffix}`, "DIVISION_NOT_STORED_AS_THE_LIST_LABEL");
  assert.equal(stored.businessUnit, `Fixture Security Operations ${suffix}`, "UNIT_NOT_STORED_AS_THE_LIST_LABEL");

  const listsBefore = await listState(h);
  const refused = await send(h, h.identities.owner, REQUESTS, json("POST", { data: {
    title: `Off-list request ${suffix}`, requestStatus: "draft", division: `Finance Fixture Off List ${suffix}`,
  } }));
  assert.equal(refused.status, 400, refused.text.slice(0, 300));
  assert.deepEqual(detailsOf(refused), { reason: "DIVISION_NOT_ON_LIST", field: "division" }, "OFF_LIST_DIVISION_DETAILS");
  const unit = await send(h, h.identities.owner, REQUESTS, json("POST", { data: {
    title: `Off-list unit ${suffix}`, requestStatus: "draft", division: `Fixture Technology ${suffix}`, businessUnit: `Fixture Not A Unit ${suffix}`,
  } }));
  assert.equal(unit.status, 400, unit.text.slice(0, 300));
  assert.deepEqual(detailsOf(unit), { reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" }, "OFF_LIST_UNIT_DETAILS");
  const after = await requestsOf(h, h.users.owner);
  assert.equal(after.length, before.length + 1, "A_REFUSED_REQUEST_WAS_STORED");
  assert.deepEqual(await listState(h), listsBefore, "A_REFUSED_REQUEST_CHANGED_THE_LISTS");
});

test("only the Admin reaches Task 1's list operations: every other caller is refused 403 with the lists and the change log unchanged (D-02, SC4)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const lists = await addDivisionWithUnit(h, `Fixture Refusal Division ${suffix}`, `Fixture Refusal Unit ${suffix}`);
  const before = await listState(h);
  const callers: Array<[string, string | undefined]> = [
    ["BOB", h.identities.analyst], ["JANE", h.identities.owner], ["MAYA", h.identities.otherRequestor], ["RISK_OWNER", h.identities.riskOwner],
    ["SERVICE_AGENT", h.identities.serviceAnalystAgent], ["NO_IDAMBOX_USER", undefined],
  ];
  for (const [who, identity] of callers) {
    for (const [label, requestPath, init] of [
      ["LIST", DIVISIONS, undefined],
      ["CREATE_DIVISION", DIVISIONS, json("POST", { label: `Fixture Refused ${suffix}` })],
      ["CREATE_UNIT", `${DIVISIONS}/${encodeURIComponent(lists.division)}/business_units`, json("POST", { label: `Fixture Refused Unit ${suffix}` })],
    ] as const) {
      const reply = await send(h, identity, requestPath, init);
      assert.equal(reply.status, 403, `${who}_${label}_NOT_REFUSED: ${reply.text.slice(0, 300)}`);
      assert.equal(reply.text.includes(`Fixture Refusal Division ${suffix}`), false, `${who}_${label}_DISCLOSED_THE_LIST`);
    }
  }
  assert.deepEqual(await listState(h), before, "A_REFUSAL_CHANGED_THE_LISTS");
});

/* ---------------------------------------------------------------- Task 2: rename, move, retire, reinstate */

const BUSINESS_UNITS = "/api/v1/business_units";
const divisionPath = (id: string, act = "") => `${DIVISIONS}/${encodeURIComponent(id)}${act ? `/${act}` : ""}`;
const unitPath = (id: string, act = "") => `${BUSINESS_UNITS}/${encodeURIComponent(id)}${act ? `/${act}` : ""}`;

async function adminDivision(h: Harness, divisionId: string): Promise<Json> {
  const listed = await send(h, h.identities.admin, DIVISIONS);
  assert.equal(listed.status, 200, listed.text.slice(0, 300));
  const entry = (listed.body.data as Json[]).find((candidate) => candidate.id === divisionId);
  assert.ok(entry, `ADMIN_READ_LACKS_${divisionId}`);
  return entry;
}

async function addUnit(h: Harness, divisionId: string, label: string): Promise<string> {
  const reply = await send(h, h.identities.admin, divisionPath(divisionId, "business_units"), json("POST", { label }));
  assert.equal(reply.status, 201, reply.text.slice(0, 300));
  const unit = (dataOf(reply).businessUnits as Json[]).find((entry) => entry.label === label);
  assert.ok(unit, `UNIT_NOT_SERVED_${label}`);
  return String(unit.id);
}

/** A request stored directly, as an earlier release could have stored it (its division need not be on any list). */
async function storedRequest(h: Harness, data: Json): Promise<string> {
  return h.withBackendFixture(async (backend) => {
    const created = await (backend as unknown as { documents: (uid: string) => { create: (query: { data: Json }) => Promise<Json> } })
      .documents(REQUEST_UID).create({ data });
    return String(created.documentId);
  });
}

async function storedRequestFields(h: Harness, documentId: string): Promise<Json> {
  return h.withBackendFixture(async (backend) => {
    const [row] = await rowsOf(backend, REQUEST_UID).findMany({ where: { documentId }, select: ["title", "division", "businessUnit", "requestStatus", "updatedAt"] });
    assert.ok(row, `REQUEST_NOT_STORED_${documentId}`);
    return row;
  });
}

test("the Admin renames an unused division with a renamed row; a used label is 409 LIST_LABEL_IN_USE with usedOn, a clash 409 LIST_LABEL_TAKEN; a unit label repeats across divisions but not within one (D-19, D-12, D-04)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const first = await addDivisionWithUnit(h, `Fixture Rename ${suffix}`, `Fixture Shared Unit ${suffix}`);
  const before = await requestListChanges(h);

  const renamed = await send(h, h.identities.admin, divisionPath(first.division), json("PATCH", { label: `Fixture Renamed ${suffix}` }));
  assert.equal(renamed.status, 200, renamed.text.slice(0, 300));
  assert.equal(dataOf(renamed).label, `Fixture Renamed ${suffix}`);
  const rows = await changesSince(h, before);
  assert.deepEqual(rows.map((row) => [row.subjectType, row.subjectRef, row.subjectLabel, row.action, row.origin, row.actor]), [
    ["division", first.division, `Fixture Renamed ${suffix}`, "renamed", "csrm", h.users.admin],
  ], "RENAMED_ROW");
  assert.deepEqual(rows[0]!.fields, [{ field: "label", before: `Fixture Rename ${suffix}`, after: `Fixture Renamed ${suffix}` }], "RENAMED_FIELDS");

  // A clash, by label key, is refused; so is a second division of the same name.
  const second = await addDivisionWithUnit(h, `Fixture Other ${suffix}`, `Fixture Shared Unit ${suffix}`);
  let state = await listState(h);
  const clash = await send(h, h.identities.admin, divisionPath(second.division), json("PATCH", { label: `  fixture RENAMED ${suffix}` }));
  assert.equal(clash.status, 409, clash.text.slice(0, 300));
  assert.equal(detailsOf(clash).reason, "LIST_LABEL_TAKEN");
  const again = await send(h, h.identities.admin, DIVISIONS, json("POST", { label: `fixture renamed ${suffix}` }));
  assert.equal(again.status, 409, again.text.slice(0, 300));
  assert.equal(detailsOf(again).reason, "LIST_LABEL_TAKEN");
  // The unit name repeated in a second division was added above; within one division it is refused, by add and by rename.
  const sameUnit = await send(h, h.identities.admin, divisionPath(second.division, "business_units"), json("POST", { label: `FIXTURE shared unit ${suffix}` }));
  assert.equal(sameUnit.status, 409, sameUnit.text.slice(0, 300));
  assert.equal(detailsOf(sameUnit).reason, "LIST_LABEL_TAKEN");
  const sibling = await addUnit(h, second.division, `Fixture Sibling ${suffix}`);
  state = await listState(h);
  const unitClash = await send(h, h.identities.admin, unitPath(sibling), json("PATCH", { label: `Fixture Shared Unit ${suffix}` }));
  assert.equal(unitClash.status, 409, unitClash.text.slice(0, 300));
  assert.equal(detailsOf(unitClash).reason, "LIST_LABEL_TAKEN");
  assert.deepEqual(await listState(h), state, "A_CLASH_CHANGED_THE_LISTS");

  // Once a request holds the division, its label cannot change: the request is never rewritten.
  const held = await send(h, h.identities.owner, REQUESTS, json("POST", { data: {
    title: `Held division ${suffix}`, requestStatus: "draft", division: `Fixture Renamed ${suffix}`, businessUnit: `Fixture Shared Unit ${suffix}`,
  } }));
  assert.equal(held.status, 200, held.text.slice(0, 300));
  assert.equal((await adminDivision(h, first.division)).usedOn, 1, "USED_ON_COUNTS_THE_REQUEST");
  state = await listState(h);
  const inUse = await send(h, h.identities.admin, divisionPath(first.division), json("PATCH", { label: `Fixture Renamed Again ${suffix}` }));
  assert.equal(inUse.status, 409, inUse.text.slice(0, 300));
  assert.deepEqual(detailsOf(inUse), { reason: "LIST_LABEL_IN_USE", usedOn: 1 }, "IN_USE_DETAILS");
  const unitInUse = await send(h, h.identities.admin, unitPath(first.unit), json("PATCH", { label: `Fixture Renamed Unit ${suffix}` }));
  assert.equal(unitInUse.status, 409, unitInUse.text.slice(0, 300));
  assert.deepEqual(detailsOf(unitInUse), { reason: "LIST_LABEL_IN_USE", usedOn: 1 }, "UNIT_IN_USE_DETAILS");
  assert.deepEqual(await listState(h), state, "AN_IN_USE_REFUSAL_CHANGED_THE_LISTS");
  // The second division's unit of the same name is not the one in use.
  assert.equal(((await adminDivision(h, second.division)).businessUnits as Json[]).find((unit) => unit.id === second.unit)?.usedOn, 0, "USED_ON_IS_PER_DIVISION");
});

test("moving a division renumbers its active siblings with moved rows and the form metadata follows; a position on a retired entry, or both or neither of label and position, is 400 CONFIGURATION_INVALID (D-19, D-12)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const first = await addDivisionWithUnit(h, `Fixture Move A ${suffix}`, `Fixture Move Unit ${suffix}`);
  const second = await addDivisionWithUnit(h, `Fixture Move B ${suffix}`, `Fixture Move Unit ${suffix}`);
  const a = await adminDivision(h, first.division);
  const b = await adminDivision(h, second.division);
  assert.equal(b.position, (a.position as number) + 1, "NEW_DIVISIONS_JOIN_THE_END");
  const before = await requestListChanges(h);

  const moved = await send(h, h.identities.admin, divisionPath(second.division), json("PATCH", { position: a.position }));
  assert.equal(moved.status, 200, moved.text.slice(0, 300));
  assert.equal(dataOf(moved).position, a.position);
  assert.equal((await adminDivision(h, first.division)).position, b.position, "THE_SIBLING_WAS_NOT_RENUMBERED");
  const rows = await changesSince(h, before);
  assert.deepEqual(rows.map((row) => [row.subjectType, row.subjectRef, row.action, row.fields]), [
    ["division", second.division, "moved", [{ field: "position", before: b.position, after: a.position }]],
    ["division", first.division, "moved", [{ field: "position", before: a.position, after: b.position }]],
  ], "MOVED_ROWS");
  assert.ok(typeof rows[0]!.batchId === "string" && rows[0]!.batchId === rows[1]!.batchId, "ONE_MOVE_IS_ONE_BATCH");
  const form = await send(h, h.identities.owner, FORM_METADATA);
  const order = (dataOf(form).divisions as Json[]).map((division) => division.id).filter((id) => id === first.division || id === second.division);
  assert.deepEqual(order, [second.division, first.division], "FORM_METADATA_ORDER");

  const state = await listState(h);
  for (const [label, body] of [
    ["BOTH", { label: `Fixture Move C ${suffix}`, position: 0 }],
    ["NEITHER", {}],
    ["NOT_AN_INTEGER", { position: 1.5 }],
    ["NEGATIVE", { position: -1 }],
    ["UNKNOWN_KEY", { isActive: false }],
  ] as const) {
    const refused = await send(h, h.identities.admin, divisionPath(first.division), json("PATCH", body));
    assert.equal(refused.status, 400, `${label}: ${refused.text.slice(0, 300)}`);
    assert.equal(detailsOf(refused).reason, "CONFIGURATION_INVALID", `${label}_REASON`);
    assert.ok(Array.isArray(detailsOf(refused).problems) && (detailsOf(refused).problems as Json[]).length > 0, `${label}_PROBLEMS`);
  }
  const retired = await send(h, h.identities.admin, divisionPath(first.division, "retire"), json("POST", {}));
  assert.equal(retired.status, 200, retired.text.slice(0, 300));
  const afterRetire = await listState(h);
  const retiredMove = await send(h, h.identities.admin, divisionPath(first.division), json("PATCH", { position: 0 }));
  assert.equal(retiredMove.status, 400, retiredMove.text.slice(0, 300));
  assert.deepEqual(detailsOf(retiredMove), { reason: "CONFIGURATION_INVALID", problems: [{ path: "position", code: "not-allowed" }] }, "RETIRED_MOVE_DETAILS");
  assert.deepEqual(await listState(h), afterRetire, "A_REFUSED_MOVE_CHANGED_THE_LISTS");
  assert.notDeepEqual(state, afterRetire);
  const missing = await send(h, h.identities.admin, divisionPath("no-such-division"), json("PATCH", { label: `Fixture Missing ${suffix}` }));
  assert.equal(missing.status, 404, missing.text.slice(0, 300));
});

test("retiring a division retires its active units with it, and reinstating it reinstates only those; a repeat act is 200 with no row (D-19, D-12; orchestrator amendment 1)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const division = `Fixture Cascade ${suffix}`;
  const lists = await addDivisionWithUnit(h, division, `Fixture Unit A ${suffix}`);
  const unitA = lists.unit;
  const unitB = await addUnit(h, lists.division, `Fixture Unit B ${suffix}`);

  const retiredB = await send(h, h.identities.admin, unitPath(unitB, "retire"), json("POST", {}));
  assert.equal(retiredB.status, 200, retiredB.text.slice(0, 300));
  assert.equal(dataOf(retiredB).id, lists.division, "A_UNIT_ACT_ANSWERS_ITS_DIVISION");
  const beforeRetire = await requestListChanges(h);

  const retired = await send(h, h.identities.admin, divisionPath(lists.division, "retire"), json("POST", {}));
  assert.equal(retired.status, 200, retired.text.slice(0, 300));
  assert.equal(dataOf(retired).isActive, false);
  const units = new Map((dataOf(retired).businessUnits as Json[]).map((unit) => [unit.id, unit]));
  assert.deepEqual([units.get(unitA)?.isActive, units.get(unitA)?.retiredWithDivision], [false, true], "UNIT_A_RETIRED_WITH_THE_DIVISION");
  assert.deepEqual([units.get(unitB)?.isActive, units.get(unitB)?.retiredWithDivision], [false, false], "UNIT_B_RETIRED_BEFORE");
  const retireRows = await changesSince(h, beforeRetire);
  assert.deepEqual(retireRows.map((row) => [row.subjectType, row.subjectRef, row.subjectLabel, row.action, row.fields]), [
    ["division", lists.division, division, "retired", [{ field: "isActive", before: true, after: false }]],
    ["business-unit", unitA, `Fixture Unit A ${suffix}`, "retired", [{ field: "isActive", before: true, after: false }, { field: "retiredWithDivision", before: false, after: true }]],
  ], "RETIRE_ROWS");
  assert.ok(typeof retireRows[0]!.batchId === "string" && retireRows[0]!.batchId === retireRows[1]!.batchId, "THE_CASCADE_IS_ONE_BATCH");

  // The form metadata serves the retired division after every active one, retired.
  const form = await send(h, h.identities.owner, FORM_METADATA);
  const divisions = dataOf(form).divisions as Json[];
  const index = divisions.findIndex((entry) => entry.id === lists.division);
  assert.ok(index >= 0, "FORM_METADATA_LACKS_THE_RETIRED_DIVISION");
  assert.equal(divisions[index]!.isActive, false);
  assert.ok(divisions.slice(index).every((entry) => entry.isActive === false), "RETIRED_DIVISIONS_FOLLOW_THE_ACTIVE_ONES");

  // A repeat retire writes nothing.
  const repeatState = await listState(h);
  const repeat = await send(h, h.identities.admin, divisionPath(lists.division, "retire"), json("POST", {}));
  assert.equal(repeat.status, 200, repeat.text.slice(0, 300));
  assert.deepEqual(await listState(h), repeatState, "A_REPEAT_RETIRE_WROTE");

  const beforeReinstate = await requestListChanges(h);
  const reinstated = await send(h, h.identities.admin, divisionPath(lists.division, "reinstate"), json("POST", {}));
  assert.equal(reinstated.status, 200, reinstated.text.slice(0, 300));
  assert.equal(dataOf(reinstated).isActive, true);
  const after = new Map((dataOf(reinstated).businessUnits as Json[]).map((unit) => [unit.id, unit]));
  assert.deepEqual([after.get(unitA)?.isActive, after.get(unitA)?.retiredWithDivision], [true, false], "UNIT_A_REINSTATED_AND_UNMARKED");
  assert.deepEqual([after.get(unitB)?.isActive, after.get(unitB)?.retiredWithDivision], [false, false], "UNIT_B_STAYS_RETIRED");
  const reinstateRows = await changesSince(h, beforeReinstate);
  assert.deepEqual(reinstateRows.map((row) => [row.subjectType, row.subjectRef, row.action]), [
    ["division", lists.division, "reinstated"],
    ["business-unit", unitA, "reinstated"],
  ], "REINSTATE_ROWS");
  assert.deepEqual((reinstateRows[1]!.fields as Json[]).map((entry) => entry.field), ["isActive", "retiredWithDivision", "position"], "UNIT_REINSTATED_FIELDS");
  assert.equal(reinstateRows[0]!.batchId, reinstateRows[1]!.batchId, "THE_REINSTATE_CASCADE_IS_ONE_BATCH");
  const reinstatedDivision = await adminDivision(h, lists.division);
  const active = (await send(h, h.identities.admin, DIVISIONS)).body.data as Json[];
  assert.equal(reinstatedDivision.position, active.filter((entry) => entry.isActive === true).length - 1, "A_REINSTATED_DIVISION_JOINS_THE_END");

  const repeatReinstateState = await listState(h);
  const repeatReinstate = await send(h, h.identities.admin, divisionPath(lists.division, "reinstate"), json("POST", {}));
  assert.equal(repeatReinstate.status, 200, repeatReinstate.text.slice(0, 300));
  const unitRepeat = await send(h, h.identities.admin, unitPath(unitB, "retire"), json("POST", {}));
  assert.equal(unitRepeat.status, 200, unitRepeat.text.slice(0, 300));
  assert.deepEqual(await listState(h), repeatReinstateState, "A_REPEAT_ACT_WROTE");

  const withBody = await send(h, h.identities.admin, divisionPath(lists.division, "retire"), json("POST", { isActive: false }));
  assert.equal(withBody.status, 400, withBody.text.slice(0, 300));
  assert.equal(detailsOf(withBody).reason, "CONFIGURATION_INVALID");
  const missing = await send(h, h.identities.admin, unitPath("no-such-unit", "reinstate"), json("POST", {}));
  assert.equal(missing.status, 404, missing.text.slice(0, 300));
  assert.deepEqual(await listState(h), repeatReinstateState, "A_REFUSED_ACT_WROTE");

  // Reinstating B on its own brings it back at the end of its division's active units.
  const reinstatedB = await send(h, h.identities.admin, unitPath(unitB, "reinstate"), json("POST", {}));
  assert.equal(reinstatedB.status, 200, reinstatedB.text.slice(0, 300));
  assert.deepEqual((dataOf(reinstatedB).businessUnits as Json[]).map((unit) => [unit.id, unit.position, unit.isActive]), [[unitA, 0, true], [unitB, 1, true]], "UNIT_B_JOINS_THE_END");
});

test("Jane's draft that holds an off-list division saves and submits with it unchanged; a new off-list unit or a retired division is refused; clearing is allowed (D-04, D-19)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  await addDivisionWithUnit(h, `Fixture Current ${suffix}`, `Fixture Current Unit ${suffix}`);
  await addDivisionWithUnit(h, `Fixture Elsewhere ${suffix}`, `Fixture Elsewhere Unit ${suffix}`);
  const gone = await addDivisionWithUnit(h, `Fixture Gone ${suffix}`, `Fixture Gone Unit ${suffix}`);
  assert.equal((await send(h, h.identities.admin, divisionPath(gone.division, "retire"), json("POST", {}))).status, 200);
  const draft = await storedRequest(h, {
    requestNumber: `LIST-LEGACY-${suffix}`, title: `Legacy draft ${suffix}`, requestStatus: "draft",
    division: "Fixture Legacy Ops", businessUnit: "Fixture Legacy Desk", requestor: h.users.owner,
  });
  const path = `${REQUESTS}/${encodeURIComponent(draft)}`;

  const titled = await send(h, h.identities.owner, path, json("PUT", { data: { title: `Legacy draft retitled ${suffix}`, division: "Fixture Legacy Ops", businessUnit: "Fixture Legacy Desk" } }));
  assert.equal(titled.status, 200, titled.text.slice(0, 300));
  let stored = await storedRequestFields(h, draft);
  assert.deepEqual([stored.title, stored.division, stored.businessUnit], [`Legacy draft retitled ${suffix}`, "Fixture Legacy Ops", "Fixture Legacy Desk"], "THE_UNCHANGED_VALUES_WERE_REWRITTEN");

  const lists = await listState(h);
  for (const [label, data, reason, field] of [
    ["ANOTHER_DIVISIONS_UNIT", { division: `Fixture Current ${suffix}`, businessUnit: `Fixture Elsewhere Unit ${suffix}` }, "BUSINESS_UNIT_NOT_ON_LIST", "businessUnit"],
    ["A_RETIRED_DIVISION", { division: `Fixture Gone ${suffix}`, businessUnit: null }, "DIVISION_NOT_ON_LIST", "division"],
    ["A_NEW_UNIT_UNDER_THE_LEGACY_DIVISION", { businessUnit: `Fixture Current Unit ${suffix}` }, "BUSINESS_UNIT_NOT_ON_LIST", "businessUnit"],
  ] as const) {
    const refused = await send(h, h.identities.owner, path, json("PUT", { data }));
    assert.equal(refused.status, 400, `${label}: ${refused.text.slice(0, 300)}`);
    assert.deepEqual(detailsOf(refused), { reason, field }, `${label}_DETAILS`);
    assert.deepEqual(await storedRequestFields(h, draft), stored, `${label}_CHANGED_THE_REQUEST`);
  }
  assert.deepEqual(await listState(h), lists, "A_REFUSED_REQUEST_CHANGED_THE_LISTS");

  const submitted = await send(h, h.identities.owner, path, json("PUT", { data: { requestStatus: "submitted", division: "Fixture Legacy Ops", businessUnit: "Fixture Legacy Desk" } }));
  assert.equal(submitted.status, 200, submitted.text.slice(0, 300));
  stored = await storedRequestFields(h, draft);
  assert.deepEqual([stored.requestStatus, stored.division, stored.businessUnit], ["submitted", "Fixture Legacy Ops", "Fixture Legacy Desk"], "SUBMIT_REWROTE_THE_VALUES");

  const second = await storedRequest(h, {
    requestNumber: `LIST-CLEAR-${suffix}`, title: `Clearing draft ${suffix}`, requestStatus: "draft",
    division: "Fixture Legacy Ops", businessUnit: "Fixture Legacy Desk", requestor: h.users.owner,
  });
  const cleared = await send(h, h.identities.owner, `${REQUESTS}/${encodeURIComponent(second)}`, json("PUT", { data: { division: null, businessUnit: null } }));
  assert.equal(cleared.status, 200, cleared.text.slice(0, 300));
  const clearedRow = await storedRequestFields(h, second);
  assert.deepEqual([clearedRow.division, clearedRow.businessUnit], [null, null], "CLEARING_WAS_REFUSED");
});

test("only the Admin reaches Task 2's list acts: every other caller is refused 403 with the lists and the change log unchanged (D-02, SC4)", async () => {
  const h = await harnessPromise;
  const suffix = tag();
  const lists = await addDivisionWithUnit(h, `Fixture Act Refusal ${suffix}`, `Fixture Act Refusal Unit ${suffix}`);
  const before = await listState(h);
  const callers: Array<[string, string | undefined]> = [
    ["BOB", h.identities.analyst], ["JANE", h.identities.owner], ["MAYA", h.identities.otherRequestor], ["RISK_OWNER", h.identities.riskOwner],
    ["SERVICE_AGENT", h.identities.serviceAnalystAgent], ["NO_IDAMBOX_USER", undefined],
  ];
  for (const [who, identity] of callers) {
    for (const [label, requestPath, init] of [
      ["UPDATE_DIVISION", divisionPath(lists.division), json("PATCH", { label: `Fixture Refused ${suffix}` })],
      ["RETIRE_DIVISION", divisionPath(lists.division, "retire"), json("POST", {})],
      ["REINSTATE_DIVISION", divisionPath(lists.division, "reinstate"), json("POST", {})],
      ["UPDATE_UNIT", unitPath(lists.unit), json("PATCH", { position: 0 })],
      ["RETIRE_UNIT", unitPath(lists.unit, "retire"), json("POST", {})],
      ["REINSTATE_UNIT", unitPath(lists.unit, "reinstate"), json("POST", {})],
    ] as const) {
      const reply = await send(h, identity, requestPath, init);
      assert.equal(reply.status, 403, `${who}_${label}_NOT_REFUSED: ${reply.text.slice(0, 300)}`);
      assert.equal(reply.text.includes(`Fixture Act Refusal ${suffix}`), false, `${who}_${label}_DISCLOSED_THE_LIST`);
    }
  }
  assert.deepEqual(await listState(h), before, "A_REFUSAL_CHANGED_THE_LISTS");
});
