import assert from "node:assert/strict";
import test, { after } from "node:test";

import csrmAuthorization from "../src/policies/csrm-authorization";
import { buildCsvBytes } from "./helpers/spreadsheet-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-09; D-18, D-03 group 3, D-12; ruling 12; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md,
 * "Risk Types"): the Admin decides which Risk Types are active. Retiring and reinstating a type are the Admin's own acts,
 * each one change row; nothing is ever deleted. A retired type is no longer a new choice on any risk write path, and a
 * risk that already holds it keeps it and saves unchanged.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json; text: string };

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_TYPE_UID = "api::csrm-risk-type.csrm-risk-type";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

/*
 * Nobody but the Admin holds Risk Type management, so the FunctionAPI gate refuses every other caller before any scope is
 * read (22-04); the policy unit test proves the reference data and automation sentences for a mis-granted holder.
 */
const FUNCTION_API_DENIED = "CSRM FunctionAPI access is denied.";

let sequence = 0;
const unique = (prefix: string) => `${prefix} ${process.pid}-${++sequence}`;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function send(h: Harness, identity: string, requestPath: string, init?: RequestInit): Promise<Reply> {
  const response = await h.request({ path: requestPath, identity, ...(init === undefined ? {} : { init }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text };
}

const detailsOf = (reply: Reply) => ((reply.body.error as { details?: Json } | undefined)?.details) ?? null;

/*
 * The sentence the policy refuses a person in (over HTTP Strapi answers its generic 403 body), read by calling the
 * mounted policy as the resolved IdamBox User, as administration-admin-role.integration.test.ts does.
 */
async function policyRefusal(h: Harness, operation: string, userDocumentId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    let refusal: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (message: string) => { refusal = message; } },
      { operation, requireAdminScope: true },
      { strapi: backend },
    );
    return allowed ? null : refusal ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

const retire = (h: Harness, identity: string, riskTypeId: string, body: unknown = {}) =>
  send(h, identity, `/api/v1/risk_types/${encodeURIComponent(riskTypeId)}/retire`, json("POST", body));
const reinstate = (h: Harness, identity: string, riskTypeId: string, body: unknown = {}) =>
  send(h, identity, `/api/v1/risk_types/${encodeURIComponent(riskTypeId)}/reinstate`, json("POST", body));

type ChangeRow = { action: unknown; subjectRef: unknown; subjectLabel: unknown; area: unknown; subjectType: unknown; fields: unknown; actor: unknown; origin: unknown; batchId: unknown };

/** The change log's rows about one subject, read straight from its table, oldest first. */
async function changeRowsOf(h: Harness, subjectRef: string): Promise<ChangeRow[]> {
  return h.withBackendFixture(async (backend) => {
    const rows = await (backend.db.query(CHANGE_UID) as unknown as { findMany: (query: Json) => Promise<Json[]> }).findMany({
      where: { subjectRef }, populate: { actor: { select: ["documentId"] } }, orderBy: [{ id: "asc" }],
    });
    return rows.map((row) => ({
      action: row.action, subjectRef: row.subjectRef, subjectLabel: row.subjectLabel, area: row.area, subjectType: row.subjectType,
      fields: (row.changes as { fields?: unknown } | null)?.fields ?? null, actor: (row.actor as Json | null)?.documentId ?? null,
      origin: row.origin, batchId: row.batchId ?? null,
    }));
  });
}

/** The stored Risk Type as the database holds it (its active flag, its name and its last change). */
async function storedRiskType(h: Harness, riskTypeId: string): Promise<Json | null> {
  return h.withBackendFixture(async (backend) => {
    const row = await (backend.db.query(RISK_TYPE_UID) as unknown as { findOne: (query: Json) => Promise<Json | null> }).findOne({ where: { documentId: riskTypeId } });
    return row ? { name: row.name, description: row.description ?? null, isActive: row.isActive, updatedAt: String(row.updatedAt) } : null;
  });
}

/** A Risk Type of the test's own, created straight in the database: active, with no change row. */
async function riskTypeFixture(h: Harness, label: string): Promise<{ id: string; name: string }> {
  const name = unique(label);
  const id = await h.createFixtureDocument(RISK_TYPE_UID, { name, description: `${label} for retirement` });
  return { id, name };
}

/* The risk's Risk Type, as its documentId. */
async function riskTypeOf(h: Harness, riskId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    const risk = await (backend.documents as unknown as (uid: string) => { findOne: (input: Json) => Promise<Json | null> })("api::csrm-risk.csrm-risk")
      .findOne({ documentId: riskId, populate: { riskType: { fields: ["documentId"] } } });
    const type = risk?.riskType as Json | null | undefined;
    return type && typeof type.documentId === "string" ? type.documentId : null;
  });
}

/* An assessment in review on Jane's request, assigned to Bob, with two risks: A holds `heldType`, B holds `otherType`. */
async function assessmentFixture(h: Harness, heldType: string, otherType: string): Promise<{ assessmentId: string; riskA: string; riskB: string }> {
  sequence += 1;
  const number = `${process.pid}-${sequence}`;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-RTR-${number}`, title: `Risk Type retirement request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-RTR-${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
  });
  const riskA = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-RTR-${number}-A`, riskStatement: `Retirement risk ${number} A`, riskType: heldType });
  const riskB = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-RTR-${number}-B`, riskStatement: `Retirement risk ${number} B`, riskType: otherType });
  return { assessmentId, riskA, riskB };
}

test("the Admin retires a Risk Type: one retired row, a repeat writes none, and Bob, Jane and the service identity are refused with nothing changed (22-09; D-18, D-12)", async () => {
  const h = await harnessPromise;
  const type = await riskTypeFixture(h, "Retired supplier risk");

  for (const [who, identity, user, message] of [
    ["BOB", h.identities.analyst, h.users.analyst, FUNCTION_API_DENIED],
    ["JANE", h.identities.owner, h.users.owner, FUNCTION_API_DENIED],
    ["THE_RISK_OWNER", h.identities.riskOwner, h.users.riskOwner, FUNCTION_API_DENIED],
    ["THE_SERVICE_IDENTITY", h.identities.serviceAnalystAgent, h.users.serviceAnalystAgent, FUNCTION_API_DENIED],
  ] as const) {
    const before = await storedRiskType(h, type.id);
    const refused = await retire(h, identity, type.id);
    assert.equal(refused.status, 403, `${who}_RETIRE: ${refused.text.slice(0, 300)}`);
    for (const operation of ["POST:/api/v1/risk_types/{riskTypeId}/retire", "POST:/api/v1/risk_types/{riskTypeId}/reinstate"]) {
      assert.equal(await policyRefusal(h, operation, user), message, `${who}_REFUSAL_SENTENCE_${operation}`);
    }
    assert.deepEqual(await storedRiskType(h, type.id), before, `${who}_RETIRE_CHANGED_THE_TYPE`);
    assert.deepEqual(await changeRowsOf(h, type.id), [], `${who}_RETIRE_WROTE_A_ROW`);
    const refusedReinstate = await reinstate(h, identity, type.id);
    assert.equal(refusedReinstate.status, 403, `${who}_REINSTATE: ${refusedReinstate.text.slice(0, 300)}`);
    assert.deepEqual(await storedRiskType(h, type.id), before, `${who}_REINSTATE_CHANGED_THE_TYPE`);
  }

  for (const operation of ["POST:/api/v1/risk_types/{riskTypeId}/retire", "POST:/api/v1/risk_types/{riskTypeId}/reinstate"]) {
    assert.equal(await policyRefusal(h, operation, h.users.admin), null, `THE_ADMIN_REFUSED_BY_THE_POLICY_${operation}`);
  }
  const retired = await retire(h, h.identities.admin, type.id);
  assert.equal(retired.status, 200, `ADMIN_RETIRE: ${retired.text.slice(0, 300)}`);
  const data = retired.body.data as Json;
  assert.equal(data.documentId, type.id, "THE_RETIRED_TYPE");
  assert.equal(data.name, type.name, "THE_RETIRED_TYPE_KEEPS_ITS_NAME");
  assert.equal(data.isActive, false, "THE_RETIRED_TYPE_READS_RETIRED");
  assert.equal((await storedRiskType(h, type.id))?.isActive, false, "THE_STORED_TYPE_IS_RETIRED");
  assert.deepEqual(await changeRowsOf(h, type.id), [{
    action: "retired", subjectRef: type.id, subjectLabel: type.name, area: "risk-types", subjectType: "risk-type",
    fields: [{ field: "isActive", before: true, after: false }], actor: h.users.admin, origin: "csrm", batchId: null,
  }], "ONE_RETIRED_ROW");

  const repeat = await retire(h, h.identities.admin, type.id);
  assert.equal(repeat.status, 200, `ADMIN_RETIRE_REPEAT: ${repeat.text.slice(0, 300)}`);
  assert.equal((repeat.body.data as Json).isActive, false, "THE_REPEAT_READS_RETIRED");
  assert.equal((await changeRowsOf(h, type.id)).length, 1, "A_REPEAT_WROTE_A_ROW");

  // Bob still reads the retired type in Administration: nothing is ever deleted.
  const read = await send(h, h.identities.analyst, `/api/v1/risk_types/${encodeURIComponent(type.id)}`);
  assert.equal(read.status, 200, read.text.slice(0, 300));
  assert.equal((read.body.data as Json).isActive, false, "BOB_READS_IT_RETIRED");
});

test("retire and reinstate take an empty body and name an existing Risk Type (22-09; D-18)", async () => {
  const h = await harnessPromise;
  const type = await riskTypeFixture(h, "Body checked risk");
  for (const [label, body] of [["A_FIELD", { isActive: false }], ["A_REASON", { reason: "Not used" }], ["AN_ARRAY", []]] as const) {
    const before = await storedRiskType(h, type.id);
    const refused = await retire(h, h.identities.admin, type.id, body);
    assert.equal(refused.status, 400, `RETIRE_WITH_${label}: ${refused.text.slice(0, 300)}`);
    const refusedReinstate = await reinstate(h, h.identities.admin, type.id, body);
    assert.equal(refusedReinstate.status, 400, `REINSTATE_WITH_${label}: ${refusedReinstate.text.slice(0, 300)}`);
    assert.deepEqual(await storedRiskType(h, type.id), before, `${label}_CHANGED_THE_TYPE`);
  }
  assert.deepEqual(await changeRowsOf(h, type.id), [], "A_REFUSED_BODY_WROTE_A_ROW");
  const missing = await retire(h, h.identities.admin, "no-such-risk-type");
  assert.equal(missing.status, 404, `RETIRE_MISSING: ${missing.text.slice(0, 300)}`);
  const missingReinstate = await reinstate(h, h.identities.admin, "no-such-risk-type");
  assert.equal(missingReinstate.status, 404, `REINSTATE_MISSING: ${missingReinstate.text.slice(0, 300)}`);
  // Reinstating an active type changes nothing and writes no row.
  const active = await reinstate(h, h.identities.admin, type.id);
  assert.equal(active.status, 200, active.text.slice(0, 300));
  assert.equal((active.body.data as Json).isActive, true, "AN_ACTIVE_TYPE_STAYS_ACTIVE");
  assert.deepEqual(await changeRowsOf(h, type.id), [], "REINSTATING_AN_ACTIVE_TYPE_WROTE_A_ROW");
});

test("Bob cannot newly choose a retired Risk Type, a risk that holds it saves unchanged, and after reinstatement Bob may choose it (22-09; D-18; ruling 12)", async () => {
  const h = await harnessPromise;
  const retiredType = await riskTypeFixture(h, "Retiring vendor risk");
  const otherType = await riskTypeFixture(h, "Active vendor risk");
  const { assessmentId, riskA, riskB } = await assessmentFixture(h, retiredType.id, otherType.id);
  assert.equal((await retire(h, h.identities.admin, retiredType.id)).status, 200, "THE_ADMIN_RETIRES_IT");

  // A new risk naming the retired type is refused, and nothing is created.
  const before = await h.countRisksForAssessment(assessmentId);
  const created = await send(h, h.identities.analyst, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks`,
    json("POST", { riskStatement: "A new risk of a retired type", riskType: retiredType.id }));
  assert.equal(created.status, 409, `CREATE_WITH_A_RETIRED_TYPE: ${created.text.slice(0, 300)}`);
  assert.deepEqual(detailsOf(created), { reason: "RISK_TYPE_RETIRED", riskTypeId: retiredType.id }, "THE_CREATE_REFUSAL");
  assert.equal(await h.countRisksForAssessment(assessmentId), before, "A_REFUSED_CREATE_WROTE_A_RISK");

  // Risk A holds the retired type: another field saves, and naming the held type again is no new choice.
  const edited = await send(h, h.identities.analyst, `/api/v1/risks/${encodeURIComponent(riskA)}`,
    json("PATCH", { riskStatement: "A risk that keeps its retired type" }));
  assert.equal(edited.status, 200, `EDIT_A_RISK_HOLDING_IT: ${edited.text.slice(0, 300)}`);
  assert.equal(await riskTypeOf(h, riskA), retiredType.id, "RISK_A_KEEPS_ITS_RETIRED_TYPE");
  const restated = await send(h, h.identities.analyst, `/api/v1/risks/${encodeURIComponent(riskA)}`,
    json("PATCH", { riskStatement: "A risk that names its retired type again", riskType: retiredType.id }));
  assert.equal(restated.status, 200, `RESTATE_THE_HELD_TYPE: ${restated.text.slice(0, 300)}`);

  // Risk B holds another type: moving it to the retired type is refused and B is unchanged.
  const riskBBefore = await h.getRisk(riskB);
  const moved = await send(h, h.identities.analyst, `/api/v1/risks/${encodeURIComponent(riskB)}`,
    json("PATCH", { riskType: retiredType.id }));
  assert.equal(moved.status, 409, `MOVE_TO_A_RETIRED_TYPE: ${moved.text.slice(0, 300)}`);
  assert.deepEqual(detailsOf(moved), { reason: "RISK_TYPE_RETIRED", riskTypeId: retiredType.id }, "THE_UPDATE_REFUSAL");
  assert.equal(await riskTypeOf(h, riskB), otherType.id, "RISK_B_KEEPS_ITS_TYPE");
  assert.deepEqual(await h.getRisk(riskB), riskBBefore, "A_REFUSED_UPDATE_CHANGED_RISK_B");

  // The Admin reinstates it: one reinstated row, and Bob's change is then accepted.
  const reinstated = await reinstate(h, h.identities.admin, retiredType.id);
  assert.equal(reinstated.status, 200, `ADMIN_REINSTATE: ${reinstated.text.slice(0, 300)}`);
  assert.equal((reinstated.body.data as Json).isActive, true, "THE_REINSTATED_TYPE_READS_ACTIVE");
  const rows = await changeRowsOf(h, retiredType.id);
  assert.deepEqual(rows.map((row) => row.action), ["retired", "reinstated"], "ONE_ROW_PER_ACT");
  assert.deepEqual(rows[1]?.fields, [{ field: "isActive", before: false, after: true }], "THE_REINSTATED_ROW");
  assert.equal(rows[1]?.actor, h.users.admin, "THE_REINSTATED_ROW_IS_THE_ADMINS");
  const repeat = await reinstate(h, h.identities.admin, retiredType.id);
  assert.equal(repeat.status, 200, repeat.text.slice(0, 300));
  assert.equal((await changeRowsOf(h, retiredType.id)).length, 2, "A_REPEATED_REINSTATE_WROTE_A_ROW");
  const accepted = await send(h, h.identities.analyst, `/api/v1/risks/${encodeURIComponent(riskB)}`,
    json("PATCH", { riskType: retiredType.id }));
  assert.equal(accepted.status, 200, `MOVE_TO_THE_REINSTATED_TYPE: ${accepted.text.slice(0, 300)}`);
  assert.equal(await riskTypeOf(h, riskB), retiredType.id, "RISK_B_TAKES_THE_REINSTATED_TYPE");
});

/** The Administration list of Risk Types, read in the canonical query the web sends, with an optional status. */
async function administrationList(h: Harness, identity: string, q: string, status?: string): Promise<Reply> {
  const query = new URLSearchParams({ q, sort: "name:asc", page: "1", pageSize: "25", ...(status === undefined ? {} : { status }) });
  return send(h, identity, `/api/v1/risk_types?${query.toString()}`);
}

const listedIds = (reply: Reply) => ((reply.body.data as Json[] | undefined) ?? []).map((row) => row.documentId);

test("the Administration list filters Risk Types by status with its counts for the Admin and Bob, and the picker offers active types only (22-09; D-18)", async () => {
  const h = await harnessPromise;
  const token = unique("Statusfilter");
  const activeType = await riskTypeFixture(h, `${token} active`);
  const retiredType = await riskTypeFixture(h, `${token} retired`);
  assert.equal((await retire(h, h.identities.admin, retiredType.id)).status, 200, "THE_ADMIN_RETIRES_IT");

  for (const [who, identity] of [["THE_ADMIN", h.identities.admin], ["BOB", h.identities.analyst]] as const) {
    for (const [status, expected] of [
      [undefined, [activeType.id, retiredType.id]],
      ["all", [activeType.id, retiredType.id]],
      ["active", [activeType.id]],
      ["retired", [retiredType.id]],
    ] as const) {
      const listed = await administrationList(h, identity, token, status);
      assert.equal(listed.status, 200, `${who}_LIST_${status ?? "DEFAULT"}: ${listed.text.slice(0, 300)}`);
      assert.deepEqual(listedIds(listed), expected, `${who}_LIST_${status ?? "DEFAULT"}_ROWS`);
      const meta = listed.body.meta as { pagination: { total: number }; statusCounts?: unknown };
      assert.equal(meta.pagination.total, expected.length, `${who}_LIST_${status ?? "DEFAULT"}_TOTAL`);
      assert.deepEqual(meta.statusCounts, { active: 1, retired: 1 }, `${who}_LIST_${status ?? "DEFAULT"}_COUNTS`);
    }
    for (const status of ["inactive", "Retired", ""]) {
      const refused = await administrationList(h, identity, token, status);
      assert.equal(refused.status, 400, `${who}_UNKNOWN_STATUS_${status || "EMPTY"}: ${refused.text.slice(0, 300)}`);
    }
  }

  // The picker Bob chooses a new risk's type from offers the active type and never the retired one.
  const picker = await send(h, h.identities.analyst, "/api/v1/risk_types");
  assert.equal(picker.status, 200, `THE_PICKER: ${picker.text.slice(0, 300)}`);
  assert.ok(listedIds(picker).includes(activeType.id), "THE_PICKER_OFFERS_THE_ACTIVE_TYPE");
  assert.equal(listedIds(picker).includes(retiredType.id), false, "THE_PICKER_OFFERS_THE_RETIRED_TYPE");

  // Reinstated, it is offered again and counted active.
  assert.equal((await reinstate(h, h.identities.admin, retiredType.id)).status, 200, "THE_ADMIN_REINSTATES_IT");
  assert.ok(listedIds(await send(h, h.identities.analyst, "/api/v1/risk_types")).includes(retiredType.id), "THE_PICKER_OFFERS_THE_REINSTATED_TYPE");
  const reinstatedList = await administrationList(h, h.identities.admin, token, "retired");
  assert.deepEqual(listedIds(reinstatedList), [], "NOTHING_RETIRED_AFTER_REINSTATEMENT");
  assert.deepEqual((reinstatedList.body.meta as { statusCounts?: unknown }).statusCounts, { active: 2, retired: 0 }, "THE_COUNTS_AFTER_REINSTATEMENT");
});

/* The risk table's one bulk act (18-07). */
const saveChanges = (h: Harness, assessmentId: string, body: unknown) =>
  send(h, h.identities.analyst, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_changes`, json("POST", body));

test("a bulk change giving two risks a retired Risk Type is refused whole, while a bulk change of another field on risks that hold it saves (22-09; D-18; ruling 12)", async () => {
  const h = await harnessPromise;
  const retiredType = await riskTypeFixture(h, "Bulk retired risk");
  const otherType = await riskTypeFixture(h, "Bulk active risk");
  const { assessmentId, riskA, riskB } = await assessmentFixture(h, otherType.id, otherType.id);
  const held = await assessmentFixture(h, retiredType.id, retiredType.id);
  assert.equal((await retire(h, h.identities.admin, retiredType.id)).status, 200, "THE_ADMIN_RETIRES_IT");

  const before = [await h.getRisk(riskA), await h.getRisk(riskB), await h.countRisksForAssessment(assessmentId)];
  const refused = await saveChanges(h, assessmentId, {
    updates: [{ riskId: riskA, fields: { riskType: retiredType.id } }, { riskId: riskB, fields: { riskType: retiredType.id } }],
  });
  assert.equal(refused.status, 409, `BULK_MOVE_TO_A_RETIRED_TYPE: ${refused.text.slice(0, 300)}`);
  assert.deepEqual(detailsOf(refused), { reason: "RISK_TYPE_RETIRED", riskTypeId: retiredType.id }, "THE_BULK_REFUSAL");
  assert.deepEqual([await h.getRisk(riskA), await h.getRisk(riskB), await h.countRisksForAssessment(assessmentId)], before, "A_REFUSED_BULK_CHANGE_WROTE");

  // A new row naming it is refused too, with the valid edit beside it, and nothing is written.
  const refusedCreate = await saveChanges(h, assessmentId, {
    updates: [{ riskId: riskA, fields: { comments: "Would be saved with the new row" } }],
    creates: [{ key: "new-1", fields: { riskStatement: "A new row of a retired type", riskType: retiredType.id } }],
  });
  assert.equal(refusedCreate.status, 409, `BULK_CREATE_WITH_A_RETIRED_TYPE: ${refusedCreate.text.slice(0, 300)}`);
  assert.deepEqual(detailsOf(refusedCreate), { reason: "RISK_TYPE_RETIRED", riskTypeId: retiredType.id }, "THE_BULK_CREATE_REFUSAL");
  assert.deepEqual([await h.getRisk(riskA), await h.getRisk(riskB), await h.countRisksForAssessment(assessmentId)], before, "A_REFUSED_BULK_CREATE_WROTE");

  // Risks that hold it save another field, and naming the held type again is no new choice.
  const saved = await saveChanges(h, held.assessmentId, {
    updates: [
      { riskId: held.riskA, fields: { comments: "Reviewed; the retired type stays" } },
      { riskId: held.riskB, fields: { riskType: retiredType.id, comments: "Restated" } },
    ],
  });
  assert.equal(saved.status, 200, `BULK_EDIT_OF_RISKS_HOLDING_IT: ${saved.text.slice(0, 300)}`);
  assert.equal(await riskTypeOf(h, held.riskA), retiredType.id, "HELD_RISK_A_KEEPS_IT");
  assert.equal(await riskTypeOf(h, held.riskB), retiredType.id, "HELD_RISK_B_KEEPS_IT");
  assert.equal((await h.getRisk(held.riskA))?.comments, "Reviewed; the retired type stays", "HELD_RISK_A_SAVED");
});

/* The risk import's preview and commit of the risks table (18-09), as a CSV. */
const importPath = (assessmentId: string, step: "preview" | "commit") => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_imports/risks/${step}`;
async function importPreview(h: Harness, assessmentId: string, bytes: Buffer): Promise<Reply> {
  return send(h, h.identities.analyst, importPath(assessmentId, "preview"), { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes }) });
}
async function importCommit(h: Harness, assessmentId: string, bytes: Buffer, digest: string): Promise<Reply> {
  return send(h, h.identities.analyst, importPath(assessmentId, "commit"), { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes, digest, confirmed: true }) });
}

test("a risk import row naming a retired Risk Type is rejected with RISK_TYPE_RETIRED and not applied, while a row of a risk that holds it applies (22-09; D-18; ruling 12)", async () => {
  const h = await harnessPromise;
  const retiredType = await riskTypeFixture(h, "Imported retired risk");
  const otherType = await riskTypeFixture(h, "Imported active risk");
  const { assessmentId, riskA, riskB } = await assessmentFixture(h, retiredType.id, otherType.id);
  assert.equal((await retire(h, h.identities.admin, retiredType.id)).status, 200, "THE_ADMIN_RETIRES_IT");
  const numberA = String((await h.getRisk(riskA))?.riskNumber);
  const numberB = String((await h.getRisk(riskB))?.riskNumber);
  const bytes = buildCsvBytes([
    "Risk number,Risk statement,Risk type,Comments",
    `${numberA},,${retiredType.name},Keeps its retired type`,
    `${numberB},,${retiredType.name},Would move to the retired type`,
    `,A new risk of a retired type,${retiredType.name},`,
  ]);
  const previewed = await importPreview(h, assessmentId, bytes);
  assert.equal(previewed.status, 200, `PREVIEW: ${previewed.text.slice(0, 300)}`);
  const data = previewed.body.data as Json;
  const rows = data.rows as Json[];
  assert.deepEqual(rows.map((row) => [row.rowNumber, row.state]), [[2, "update"], [3, "rejected"], [4, "rejected"]], "ROW_STATES");
  assert.deepEqual((rows[0].changes as Json[]).map((change) => change.field), ["comments"], "THE_HELD_TYPE_IS_NO_CHANGE");
  for (const row of rows.slice(1)) {
    assert.deepEqual((row.issues as Json[]).map((issue) => [issue.column, issue.code]), [["Risk type", "RISK_TYPE_RETIRED"]], `ROW_${String(row.rowNumber)}_ISSUE`);
  }
  const count = await h.countRisksForAssessment(assessmentId);
  const committed = await importCommit(h, assessmentId, bytes, String(data.previewDigest));
  assert.equal(committed.status, 200, `COMMIT: ${committed.text.slice(0, 300)}`);
  assert.deepEqual((committed.body.data as Json).counts, { created: 0, updated: 1, unchanged: 0, rejected: 2 }, "COMMIT_COUNTS");
  assert.equal((await h.getRisk(riskA))?.comments, "Keeps its retired type", "THE_HELD_ROW_APPLIED");
  assert.equal(await riskTypeOf(h, riskA), retiredType.id, "RISK_A_KEEPS_ITS_RETIRED_TYPE");
  assert.equal(await riskTypeOf(h, riskB), otherType.id, "RISK_B_NOT_MOVED");
  assert.notEqual((await h.getRisk(riskB))?.comments, "Would move to the retired type", "THE_REJECTED_ROW_APPLIED");
  assert.equal(await h.countRisksForAssessment(assessmentId), count, "THE_REJECTED_CREATE_APPLIED");
});
