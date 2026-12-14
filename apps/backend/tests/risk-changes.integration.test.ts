import assert from "node:assert/strict";
import test, { after } from "node:test";

import { DECISION_SCOPE_POPULATE } from "../src/api/csrm-assessment/services/acceptance-rounds";
import { decisionFingerprint, decisionSnapshot } from "../src/csrm/decision-fingerprint";
import { saveRiskChanges } from "../src/csrm/risk-table/risk-changes";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 18 (D-13, D-14, D-25, D-29; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The Bulk Change
 * Operation"; 18-PLAN-CHECK rulings 6, 8, 9 and 11) on a mounted Strapi: every unsaved change of the risk table reaches
 * Strapi in one call, `POST /api/v1/risk_assessments/{assessmentId}/risk_changes`, that applies all or nothing under the
 * assessment's lock and one guard, records the save as one act in the risk history (source `table`, one `batchId`) and
 * names it truthfully in the review log (`table-saved`, the first changed risk).
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REVIEWED_AT = "2026-11-07T09:00:00.000Z";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

let sequence = 0;

/*
 * An assessment of its own, in review on Jane's request and assigned to the harness analyst, with two risks of its own:
 * A and B. `request` and `assessment` add or override fields.
 */
async function tableFixture(h: Harness, options: { request?: Json; assessment?: Json } = {}): Promise<{ requestId: string; assessmentId: string; riskA: string; riskB: string }> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-TABLE-${number}`, title: `Risk table request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst, ...options.request,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-TBL${number}`, assessmentStatus: "in-review", assessmentRequest: requestId, ...options.assessment,
  });
  const riskA = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-TBL-${number}-A`, riskStatement: `Table risk ${number} A` });
  const riskB = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-TBL-${number}-B`, riskStatement: `Table risk ${number} B` });
  return { requestId, assessmentId, riskA, riskB };
}

function postJson(body: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function save(h: Harness, assessmentId: string, body: unknown, identity = h.identities.analyst): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_changes`, identity, init: postJson(body) });
}

async function ok(response: Response, label: string): Promise<Json> {
  const text = await response.text();
  assert.equal(response.status, 200, `${label}: ${text}`);
  return JSON.parse(text) as Json;
}

async function stored(h: Harness, riskId: string): Promise<Json> {
  const risk = await h.getRisk(riskId);
  assert.ok(risk, `RISK_MISSING_${riskId}`);
  return risk;
}

function relationId(value: unknown): string | null {
  if (typeof value === "string") return value;
  return value && typeof value === "object" && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

/* A relation of a stored risk, as its documentId. */
async function relationOf(h: Harness, riskId: string, field: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    const risk = await (backend.documents as unknown as (uid: string) => { findOne: (input: Json) => Promise<Json | null> })("api::csrm-risk.csrm-risk")
      .findOne({ documentId: riskId, populate: { [field]: { fields: ["documentId"] } } });
    return relationId(risk?.[field]);
  });
}

/* Every record a refused or failed save must leave as it was: the risks, their history, the risk count and the assessment. */
function persisted(h: Harness, assessmentId: string, riskIds: readonly string[]): Promise<unknown[]> {
  return h.snapshot([
    () => h.getAssessment(assessmentId),
    () => h.countRisksForAssessment(assessmentId),
    () => h.listRisksForAssessment(assessmentId),
    ...riskIds.map((riskId) => () => h.riskHistoryRowsFixture(riskId)),
  ]);
}

test("a Security Analyst's two edits and one new risk save in one call, as one act in the risk history (D-13, D-29; F-W4)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const body = await ok(await save(h, assessmentId, {
    updates: [
      { riskId: riskA, fields: { riskStatement: "Payroll exports leave the tenant unencrypted" }, bases: { riskStatement: (await stored(h, riskA)).riskStatement } },
      { riskId: riskB, fields: { treatmentOwner: h.users.owner } },
    ],
    creates: [{ key: "new-1", fields: { riskStatement: "Shared service accounts have no owner" } }],
  }), "BULK_SAVE");
  const data = body.data as Json;
  assert.equal(typeof data.batchId, "string", "NO_BATCH_ID");
  assert.match(String(data.batchId), UUID, "BATCH_ID_NOT_A_UUID");
  assert.equal(data.changed, true, "NOT_CHANGED");
  assert.equal(data.firstChangedRiskId, riskA, "FIRST_CHANGED_RISK");
  assert.deepEqual(data.updated, [{ riskId: riskA, fields: ["riskStatement"] }, { riskId: riskB, fields: ["treatmentOwner"] }], "UPDATED");
  const created = data.created as Json[];
  assert.equal(created.length, 1, "CREATED_COUNT");
  assert.equal(created[0].key, "new-1");
  assert.match(String(created[0].riskNumber), /^RSK-/, "NEW_RISK_NUMBER");
  const newRisk = String(created[0].riskId);

  assert.equal((await stored(h, riskA)).riskStatement, "Payroll exports leave the tenant unencrypted", "RISK_A_NOT_SAVED");
  assert.equal(await relationOf(h, riskB, "treatmentOwner"), h.users.owner, "RISK_B_NOT_SAVED");
  assert.equal((await stored(h, newRisk)).riskStatement, "Shared service accounts have no owner", "NEW_RISK_NOT_SAVED");
  assert.equal(await h.countRisksForAssessment(assessmentId), 3, "RISK_COUNT");

  // One act: three rows, updated, updated and created, each with source `table` and the one batch id, by the analyst.
  const rows = [...await h.riskHistoryRowsFixture(riskA), ...await h.riskHistoryRowsFixture(riskB), ...await h.riskHistoryRowsFixture(newRisk)];
  assert.deepEqual(rows.map((row) => [row.kind, row.sourceKind, row.batchId, row.actor]), [
    ["updated", "table", data.batchId, h.users.analyst],
    ["updated", "table", data.batchId, h.users.analyst],
    ["created", "table", data.batchId, h.users.analyst],
  ], "NOT_ONE_ACT");

  // The response's risks are the saved projections, in the order applied.
  const risks = data.risks as Json[];
  assert.deepEqual(risks.map((risk) => risk.documentId), [riskA, riskB, newRisk], "RESPONSE_RISKS");
  assert.equal(risks[0].riskStatement, "Payroll exports leave the tenant unencrypted", "RESPONSE_RISK_A");
  assert.equal(risks[1].treatmentOwner, h.users.owner, "RESPONSE_RISK_B");
  assert.deepEqual(data.overridesCleared, [], "OVERRIDES_CLEARED");
  assert.deepEqual(data.controls, [], "CONTROLS");
});

test("a failure after the save's writes leaves every risk, history row and the assessment as they were (D-13: one transaction)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const before = await persisted(h, assessmentId, [riskA, riskB]);
  // The updates apply first; the create's number generator then fails, inside the same transaction.
  await h.withBackendFixture((backend) => assert.rejects(saveRiskChanges(backend as never, {
    assessmentDocumentId: assessmentId,
    actor: h.users.analyst,
    humanAnalyst: true,
    body: {
      updates: [{ riskId: riskA, fields: { riskStatement: "Written, then rolled back" } }, { riskId: riskB, fields: { comments: "Also rolled back" } }],
      creates: [{ key: "new-1", fields: { riskStatement: "Never created" } }],
    },
    source: { kind: "table" },
    generateRiskNumber: () => { throw new Error("FORCED_FAILURE_AFTER_THE_WRITES"); },
  }), /FORCED_FAILURE_AFTER_THE_WRITES/));
  assert.deepEqual(await persisted(h, assessmentId, [riskA, riskB]), before, "PARTIAL_APPLY");
});

/*
 * Code review TS-09 (18-REVIEW.md): the test above does not prove the writes it rolls back happened. This backend fails
 * the first `create` on one UID, after `beforeFailing` has run inside the save's transaction: a read there sees the
 * batch's earlier writes, so the rollback is proved to undo real writes. Every other call reaches Strapi unchanged.
 */
function failingCreate(backend: unknown, uid: string, beforeFailing: () => Promise<void>): unknown {
  const bound = (target: object, key: string | symbol) => {
    const value = Reflect.get(target, key) as unknown;
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
  };
  const target = backend as { documents: (uid: string) => object };
  const documents = (requested: string) => {
    const service = target.documents(requested);
    if (requested !== uid) return service;
    return new Proxy(service, {
      get: (inner, key) => (key === "create" ? async () => {
        await beforeFailing();
        throw new Error(`FORCED_FAILURE_AT_THE_CREATE_OF_${uid}`);
      } : bound(inner, key)),
    });
  };
  return new Proxy(target, { get: (outer, key) => (key === "documents" ? documents : bound(outer, key)) });
}

test("18-REVIEW TS-09: a failure at the save's risk create, or at its last step, a control implementation's create, after the updates were written inside the transaction, leaves every risk, history row, implementation and the assessment as they were", async () => {
  const h = await harnessPromise;
  for (const [label, uid] of [["RISK_CREATE", RISK_UID], ["CONTROL_IMPLEMENTATION_CREATE", "api::csrm-control-implementation.csrm-control-implementation"]] as const) {
    const { assessmentId, riskA, riskB } = await tableFixture(h);
    const controlId = await controlFixture(h, `TS09-${label}`);
    const before = await refusedPersistence(h, assessmentId, [riskA, riskB]);
    const inside: unknown[] = [];
    await h.withBackendFixture((backend) => assert.rejects(saveRiskChanges(failingCreate(backend, uid, async () => {
      // Read through the real backend, inside the save's transaction, before the forced failure.
      const risk = (riskId: string) => documentsOf(backend, RISK_UID).findOne({ documentId: riskId });
      inside.push([(await risk(riskA))?.riskStatement, (await risk(riskB))?.comments, (await documentsOf(backend, RISK_UID).findMany({ filters: { assessment: { documentId: { $eq: assessmentId } } } })).length]);
    }) as never, {
      assessmentDocumentId: assessmentId,
      actor: h.users.analyst,
      humanAnalyst: true,
      body: {
        updates: [{ riskId: riskA, fields: { riskStatement: "Written, then rolled back" } }, { riskId: riskB, fields: { comments: "Also rolled back" } }],
        creates: [{ key: "new-1", fields: { riskStatement: "Created, then rolled back" } }],
        controls: [{ riskId: riskB, controlId }],
      },
      source: { kind: "table" },
    }), new RegExp(`FORCED_FAILURE_AT_THE_CREATE_OF_${uid}`)));
    // The risk create fails before it writes the new risk; the implementation create fails after it.
    assert.deepEqual(inside, [["Written, then rolled back", "Also rolled back", label === "RISK_CREATE" ? 2 : 3]], `${label}_THE_UPDATES_WERE_NOT_WRITTEN_BEFORE_THE_FAILURE`);
    assert.deepEqual(await refusedPersistence(h, assessmentId, [riskA, riskB]), before, `${label}_PARTIAL_APPLY`);
  }
});

test("a save after a standing review withdraws it once, naming the first changed risk as table-saved (ruling 11; F-B14)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const riskNumberA = String((await stored(h, riskA)).riskNumber);
  await ok(await save(h, assessmentId, {
    updates: [{ riskId: riskA, fields: { comments: "Reviewed again after the workshop" } }, { riskId: riskB, fields: { comments: "Also changed" } }],
  }), "SAVE_AFTER_REVIEW");
  const assessment = await h.getAssessment(assessmentId);
  assert.ok(assessment, "ASSESSMENT_MISSING");
  assert.equal(typeof assessment.reviewWithdrawnAt, "string", "REVIEW_NOT_WITHDRAWN");
  const entries = ((assessment.reviewLog as Json | null)?.entries ?? []) as Json[];
  assert.equal(entries.length, 1, "NOT_ONE_LOG_ENTRY");
  assert.deepEqual({ ...entries[0], at: undefined }, {
    action: "withdrawn", by: h.users.analyst, at: undefined,
    edit: { target: "risk", riskId: riskA, riskNumber: riskNumberA, kind: "table-saved" },
  }, "WITHDRAWN_ENTRY");
});

test("a human Security Analyst saves, and so does a second human Security Analyst on the same assessment (D-25; F-W7)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  await ok(await save(h, assessmentId, { updates: [{ riskId: riskA, fields: { comments: "Bob's note" } }] }, h.identities.analyst), "FIRST_ANALYST");
  const body = await ok(await save(h, assessmentId, { updates: [{ riskId: riskB, fields: { comments: "The second analyst's note" } }] }, h.identities.secondAnalyst), "SECOND_ANALYST");
  assert.equal((body.data as Json).changed, true, "SECOND_ANALYST_SAVED_NOTHING");
  assert.equal((await stored(h, riskB)).comments, "The second analyst's note", "SECOND_ANALYST_NOT_SAVED");
  const rows = await h.riskHistoryRowsFixture(riskB);
  assert.equal(rows[rows.length - 1].actor, h.users.secondAnalyst, "SECOND_ANALYST_NOT_THE_ACTOR");
  assert.equal(rows[rows.length - 1].sourceKind, "table", "SECOND_ANALYST_SOURCE");
});

/*
 * Task 2 (D-13, D-14, D-25; ruling 6): every refusal of a bulk save is decided before any write, so a refused save leaves
 * every risk, history row, control implementation and the assessment's review facts deep-equal.
 */
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RISK_UID = "api::csrm-risk.csrm-risk";

/* What a refused save must leave as it was, with each risk's control implementations. */
function refusedPersistence(h: Harness, assessmentId: string, riskIds: readonly string[]): Promise<unknown[]> {
  return h.snapshot([
    () => persisted(h, assessmentId, riskIds),
    ...riskIds.map((riskId) => () => h.countControlImplementationsForRisk(riskId)),
  ]);
}

async function refused(h: Harness, assessmentId: string, riskIds: readonly string[], body: unknown, status: number, reason: string | null, label: string, identity = h.identities.analyst): Promise<Json> {
  const before = await refusedPersistence(h, assessmentId, riskIds);
  const response = await save(h, assessmentId, body, identity);
  const text = await response.text();
  assert.equal(response.status, status, `${label}_STATUS ${text}`);
  const payload = text ? JSON.parse(text) as Json : {};
  const details = ((payload.error as Json | undefined)?.details ?? {}) as Json;
  if (reason !== null) assert.equal(details.reason, reason, `${label}_REASON ${text}`);
  assert.deepEqual(await refusedPersistence(h, assessmentId, riskIds), before, `${label}_CHANGED_PERSISTENCE`);
  return details;
}

const oneEdit = (riskId: string) => ({ updates: [{ riskId, fields: { comments: "A refused edit" } }] });

test("only a human Security Analyst may save: every other caller is refused before the body is read, deep-equal (D-25; T-18-17)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  for (const [label, identity] of [
    ["OWNER", h.identities.owner],
    ["OTHER_REQUESTOR", h.identities.otherRequestor],
    ["RISK_OWNER", h.identities.riskOwner],
    ["SERVICE_AGENT", h.identities.serviceAnalystAgent],
    ["ANALYST_AGENT", h.identities.analystAgent],
  ] as const) {
    await refused(h, assessmentId, [riskA, riskB], oneEdit(riskA), 403, null, label, identity);
  }
  // No IdamBox User resolves (no identity), and no bearer token at all: the family's 401.
  const before = await refusedPersistence(h, assessmentId, [riskA, riskB]);
  const anonymous = await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_changes`, init: postJson(oneEdit(riskA)) });
  assert.equal(anonymous.status, 403, "NO_IDENTITY_STATUS");
  const tokenless = await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_changes`, identity: h.identities.analyst, omitApiToken: true, init: postJson(oneEdit(riskA)) });
  assert.equal(tokenless.status, 401, "NO_TOKEN_STATUS");
  assert.deepEqual(await refusedPersistence(h, assessmentId, [riskA, riskB]), before, "UNAUTHENTICATED_CHANGED_PERSISTENCE");
});

test("the one guard refuses a released assessment, an open response or acceptance round and a named owner or approver, deep-equal (17.1 D-23)", async () => {
  const h = await harnessPromise;
  const released = await tableFixture(h, { assessment: { assessmentStatus: "approved", approvedBy: h.users.analyst, approvalDate: "2026-11-18T09:00:00.000Z" } });
  await refused(h, released.assessmentId, [released.riskA, released.riskB], oneEdit(released.riskA), 409, "ASSESSMENT_NOT_MUTABLE", "RELEASED");

  const responding = await tableFixture(h);
  await h.createFixtureDocument(ROUND_UID, { assessment: responding.assessmentId, kind: "response", number: 1, openedAt: "2026-11-19T01:00:00.000Z", openedBy: h.users.analyst });
  await refused(h, responding.assessmentId, [responding.riskA, responding.riskB], oneEdit(responding.riskA), 409, "RESPONSE_ROUND_OPEN", "RESPONSE_ROUND");

  // An acceptance round open, as "Submit final assessment" opens it.
  const accepting = await tableFixture(h);
  await h.createFixtureDocument(ROUND_UID, { assessment: accepting.assessmentId, kind: "acceptance", number: 1, openedAt: "2026-11-19T02:00:00.000Z", openedBy: h.users.analyst });
  await refused(h, accepting.assessmentId, [accepting.riskA, accepting.riskB], oneEdit(accepting.riskA), 409, "ACCEPTANCE_ROUND_OPEN", "ACCEPTANCE_ROUND");

  const owned = await tableFixture(h);
  await h.setRiskOwnerFixture(owned.riskB, h.users.analyst);
  await refused(h, owned.assessmentId, [owned.riskA, owned.riskB], oneEdit(owned.riskA), 409, "ACTOR_IS_RISK_OWNER", "RISK_OWNER");

  const approved = await tableFixture(h);
  await h.updateFixtureDocument(RISK_UID, approved.riskB, { executiveApprover: h.users.analyst });
  await refused(h, approved.assessmentId, [approved.riskA, approved.riskB], oneEdit(approved.riskA), 409, "ACTOR_IS_EXECUTIVE_APPROVER", "EXECUTIVE_APPROVER");
});

test("a risk of another assessment fails the whole save with 404, and a withdrawn risk with 409 RISK_WITHDRAWN, deep-equal (D-13; T-18-18)", async () => {
  const h = await harnessPromise;
  const mine = await tableFixture(h);
  const other = await tableFixture(h);
  const body = { updates: [{ riskId: mine.riskA, fields: { comments: "A valid edit" } }, { riskId: other.riskA, fields: { comments: "Another assessment's risk" } }] };
  await refused(h, mine.assessmentId, [mine.riskA, mine.riskB, other.riskA], body, 404, null, "FOREIGN_RISK");
  await refused(h, mine.assessmentId, [mine.riskA, mine.riskB], { updates: [{ riskId: "no-such-risk", fields: { comments: "Nobody" } }] }, 404, null, "ABSENT_RISK");
  await refused(h, mine.assessmentId, [mine.riskA, mine.riskB, other.riskA], { controls: [{ riskId: other.riskA, controlId: "no-such-control" }] }, 404, null, "FOREIGN_CONTROL_ROW");
  await h.setRiskWithdrawalFactsFixture(mine.riskB, { withdrawnAt: "2026-11-19T03:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Duplicate of A" });
  await refused(h, mine.assessmentId, [mine.riskA, mine.riskB], { updates: [{ riskId: mine.riskA, fields: { comments: "A valid edit" } }, { riskId: mine.riskB, fields: { comments: "Withdrawn" } }] }, 409, "RISK_WITHDRAWN", "WITHDRAWN_RISK");
});

test("the bounds refuse 1,001 entries, a duplicate risk and creates past 1,000 risks, deep-equal (D-13; T-18-20)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const creates = Array.from({ length: 1001 }, (_, index) => ({ key: `row-${index}`, fields: { riskStatement: `Row ${index}` } }));
  await refused(h, assessmentId, [riskA, riskB], { creates }, 400, "RISK_CHANGES_TOO_LARGE", "TOO_MANY_ENTRIES");
  // The approved record ("Bounds"): a duplicate riskId is RISK_CHANGES_INVALID, naming the cell.
  const duplicate = await refused(h, assessmentId, [riskA, riskB], { updates: [{ riskId: riskA, fields: { comments: "One" } }, { riskId: riskA, fields: { comments: "Two" } }] }, 400, "RISK_CHANGES_INVALID", "DUPLICATE_RISK");
  assert.deepEqual(duplicate.cells, [{ riskId: riskA, field: "riskId", reason: "VALUE_NOT_ALLOWED" }], "DUPLICATE_CELL");

  // 998 more risks make 1,000: one more create has no room.
  const full = await tableFixture(h);
  for (let index = 0; index < 998; index += 1) {
    await h.createRiskRegisterFixture(full.assessmentId, { riskNumber: `RSK-FULL-${String(sequence).padStart(3, "0")}-${String(index).padStart(4, "0")}`, riskStatement: `Filler ${index}` });
  }
  assert.equal(await h.countRisksForAssessment(full.assessmentId), 1000, "NOT_FULL");
  const oneMore = { creates: [{ key: "one", fields: { riskStatement: "One too many" } }] };
  await refused(h, full.assessmentId, [full.riskA, full.riskB], oneMore, 409, "ASSESSMENT_RISK_LIMIT", "RISK_LIMIT");
});

/* An assessment of exactly 1,000 risks: tableFixture's two and 998 fillers, in their creation order. */
async function fullAssessment(h: Harness): Promise<{ requestId: string; assessmentId: string; riskA: string; riskB: string; riskIds: string[] }> {
  const full = await tableFixture(h);
  const riskIds = [full.riskA, full.riskB];
  for (let index = 0; index < 998; index += 1) {
    riskIds.push(await h.createRiskRegisterFixture(full.assessmentId, { riskNumber: `RSK-FULL-${String(sequence).padStart(3, "0")}-${String(index).padStart(4, "0")}`, riskStatement: `Filler ${index}` }));
  }
  assert.equal(await h.countRisksForAssessment(full.assessmentId), 1000, "NOT_FULL");
  return { ...full, riskIds };
}

/*
 * The Phase 18 code review amendment R5 (TS-06; record 3, "Bounds"): the specification publishes details.cells and
 * details.conflicts as 1 to 5,000 items, so a refusal that would list more lists the first 5,000 in the order the core
 * checks them (updates, then creates, then control entries, each in the body's order), and nothing is written.
 */
test("18-REVIEW TS-06 (R5): a refusal lists at most the first 5,000 invalid cells or stale cells, in the order checked, and writes nothing", async () => {
  const h = await harnessPromise;
  const full = await fullAssessment(h);
  const unknown = (index: number, field: number) => `unknown${String(index).padStart(4, "0")}${field}`.padEnd(24, "x");
  const recordFields = ["riskType", "informationSystemImpacted", "informationAssetImpacted", "riskOwner", "treatmentOwner", "executiveApprover"];
  const updates = full.riskIds.map((riskId, index) => ({ riskId, fields: Object.fromEntries(recordFields.map((field, at) => [field, unknown(index, at)])) }));
  const invalid = await refused(h, full.assessmentId, [full.riskA, full.riskB], { updates }, 400, "RISK_CHANGES_INVALID", "SIX_THOUSAND_CELLS");
  const cells = invalid.cells as Json[];
  assert.equal(cells.length, 5000, "NOT_THE_FIRST_5000_CELLS");
  const expected = full.riskIds.flatMap((riskId) => recordFields.map((field) => [riskId, field])).slice(0, 5000);
  assert.deepEqual(cells.map((entry) => [entry.riskId, entry.field]), expected, "CELLS_NOT_IN_THE_ORDER_CHECKED");

  const textFields = ["issueStatement", "riskCause", "potentialImpact", "comments", "treatmentPlan", "riskCategory"];
  const staleUpdates = full.riskIds.map((riskId) => ({
    riskId,
    fields: Object.fromEntries(textFields.map((field) => [field, `New ${field}`])),
    bases: Object.fromEntries(textFields.map((field) => [field, `A stale ${field}`])),
  }));
  const conflict = await refused(h, full.assessmentId, [full.riskA, full.riskB], { updates: staleUpdates }, 409, "RISK_CHANGES_CONFLICT", "SIX_THOUSAND_CONFLICTS");
  const conflicts = conflict.conflicts as Json[];
  assert.equal(conflicts.length, 5000, "NOT_THE_FIRST_5000_CONFLICTS");
  assert.deepEqual(conflicts.map((entry) => [entry.riskId, entry.field]), full.riskIds.flatMap((riskId) => textFields.map((field) => [riskId, field])).slice(0, 5000), "CONFLICTS_NOT_IN_THE_ORDER_CHECKED");
});

/*
 * The Phase 18 code review amendment R4 (TS-01; record 3, "Bounds"): an assessment holds at most 1,000 risks on every
 * create path. The single create and an AI risk suggestion's accept refuse a create past 1,000 stored risks, withdrawn
 * ones included, with the bulk save's 409 ASSESSMENT_RISK_LIMIT, and nothing is written; the bulk save's one create is
 * refused the same way, which proves the withdrawn risk counts.
 */
test("18-REVIEW TS-01 (R4): the single create, an AI risk suggestion's accept and the bulk save each refuse a create past 1,000 stored risks, a withdrawn one included, with 409 ASSESSMENT_RISK_LIMIT, deep-equal", async () => {
  const h = await harnessPromise;
  const { questionnaireId } = await h.seedUatALikeRequest("RISK-LIMIT");
  const { assessmentId } = await h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst);
  // A completed risk-suggestions run on the draft, before it fills, so its context reads a small assessment.
  const started = await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_suggestions`, identity: h.identities.analyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ instruction: "Risks about payment file integrity" }) } });
  assert.equal(started.status, 202, `SUGGESTIONS_NOT_STARTED ${await started.clone().text()}`);
  const jobId = String(((await started.json()) as { data: Json }).data.jobId);
  let runId = "";
  for (let attempt = 0; attempt < 500 && !runId; attempt += 1) {
    const job = ((await (await h.request({ path: `/api/v1/risk_proposal_jobs/${encodeURIComponent(jobId)}`, identity: h.identities.analyst })).json()) as { data: Json }).data;
    assert.notEqual(job.status, "failed", `SUGGESTIONS_FAILED ${JSON.stringify(job)}`);
    if (job.status === "completed") runId = String(job.runId);
    else await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(runId, "SUGGESTIONS_DID_NOT_COMPLETE");
  const run = await h.withBackendFixture(async (backend) => (backend.documents as unknown as (uid: string) => { findOne: (query: Json) => Promise<Json | null> })("api::csrm-ai-run.csrm-ai-run").findOne({ documentId: runId }));
  const item = String((((run?.proposal as Json | undefined)?.items as Json[] | undefined) ?? [])[0]?.key ?? "");
  assert.ok(item, "NO_SUGGESTED_RISK");

  // Filled to 1,000 stored risks, one of them withdrawn.
  const drafted = await h.countRisksForAssessment(assessmentId);
  let withdrawn = "";
  for (let index = drafted; index < 1000; index += 1) {
    const riskId = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-LIMIT-${String(index).padStart(4, "0")}`, riskStatement: `Filler ${index}` });
    withdrawn ||= riskId;
  }
  await h.setRiskWithdrawalFactsFixture(withdrawn, { withdrawnAt: "2026-11-22T03:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "A duplicate" });
  assert.equal(await h.countRisksForAssessment(assessmentId), 1000, "NOT_FULL");
  const persistence = () => h.snapshot([
    () => h.countRisksForAssessment(assessmentId),
    () => h.getAssessment(assessmentId),
    () => h.withBackendFixture(async (backend) => (await (backend.documents as unknown as (uid: string) => { findOne: (query: Json) => Promise<Json | null> })("api::csrm-ai-run.csrm-ai-run").findOne({ documentId: runId }))?.decisions ?? null),
  ]);
  const refusedAtTheLimit = async (response: Response, label: string, before: unknown[]): Promise<void> => {
    const text = await response.text();
    assert.equal(response.status, 409, `${label}_STATUS ${text}`);
    const error = (JSON.parse(text) as { error?: { message?: unknown; details?: { reason?: unknown } } }).error;
    assert.equal(error?.details?.reason, "ASSESSMENT_RISK_LIMIT", `${label}_REASON ${text}`);
    assert.equal(error?.message, "CSRM assessment Risk limit is exceeded.", `${label}_MESSAGE ${text}`);
    assert.deepEqual(await persistence(), before, `${label}_CHANGED_PERSISTENCE`);
  };
  const before = await persistence();
  await refusedAtTheLimit(await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks`, identity: h.identities.analyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskStatement: "The 1,001st risk" }) } }), "SINGLE_CREATE", before);
  await refusedAtTheLimit(await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/ai_proposal_decisions`, identity: h.identities.analyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decisions: [{ target: { kind: "proposal", runId, item }, action: "accept" }] }) } }), "AI_ACCEPT", before);
  await refusedAtTheLimit(await save(h, assessmentId, { creates: [{ key: "one", fields: { riskStatement: "One too many" } }] }), "BULK_CREATE", before);
});

test("koa-body's 1 MiB default holds on this route: 1,048,577 bytes is 413 before the handler, 1,000,000 and 1,048,576 bytes are parsed (ruling 6)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  // A change set that changes nothing, padded with JSON whitespace to an exact byte length.
  const padded = (bytes: number): string => {
    const core = JSON.stringify({ updates: [] });
    return core + " ".repeat(bytes - Buffer.byteLength(core));
  };
  const post = (body: string) => h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_changes`, identity: h.identities.analyst, init: { method: "POST", headers: { "content-type": "application/json" }, body } });
  for (const bytes of [1_000_000, 1_048_576]) {
    const body = padded(bytes);
    assert.equal(Buffer.byteLength(body), bytes);
    const answered = await ok(await post(body), `PARSED_${bytes}`);
    assert.equal((answered.data as Json).changed, false, `HANDLER_DID_NOT_ANSWER_${bytes}`);
  }
  const before = await refusedPersistence(h, assessmentId, [riskA, riskB]);
  const over = padded(1048577);
  assert.equal(Buffer.byteLength(over), 1048577);
  const refusedOver = await post(over);
  assert.equal(refusedOver.status, 413, "OVER_THE_LIMIT_NOT_413");
  assert.deepEqual(await refusedPersistence(h, assessmentId, [riskA, riskB]), before, "OVER_THE_LIMIT_CHANGED_PERSISTENCE");
});

test("a stale cell refuses the whole save with every conflict, who changed it and when; another cell of the same risk merges (D-14; T-18-19)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  await h.updateFixtureDocument(RISK_UID, riskA, { residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High" });
  const statementA = String((await stored(h, riskA)).riskStatement);
  await ok(await save(h, assessmentId, { updates: [{ riskId: riskA, fields: { residualLikelihood: "Likely" }, bases: { residualLikelihood: "Possible" } }] }, h.identities.secondAnalyst), "SECOND_ANALYST_SAVE");
  const details = await refused(h, assessmentId, [riskA, riskB], {
    updates: [
      { riskId: riskA, fields: { residualLikelihood: "Rare" }, bases: { residualLikelihood: "Possible" } },
      { riskId: riskB, fields: { comments: "A valid cell that must not apply" } },
    ],
  }, 409, "RISK_CHANGES_CONFLICT", "STALE_CELL");
  const conflicts = details.conflicts as Json[];
  assert.equal(conflicts.length, 1, "CONFLICT_COUNT");
  assert.deepEqual({ ...conflicts[0], changedAt: undefined, changedBy: undefined }, { riskId: riskA, field: "residualLikelihood", base: "Possible", current: "Likely", changedAt: undefined, changedBy: undefined }, "CONFLICT_CELL");
  assert.equal((conflicts[0].changedBy as Json | null)?.documentId, h.users.secondAnalyst, "CONFLICT_BY");
  assert.equal(typeof conflicts[0].changedAt, "string", "CONFLICT_AT");
  // Bob's edit of another cell of the same risk merges.
  await ok(await save(h, assessmentId, { updates: [{ riskId: riskA, fields: { riskStatement: "Bob's restatement" }, bases: { riskStatement: statementA } }] }), "OTHER_CELL_MERGES");
  const merged = await stored(h, riskA);
  assert.equal(merged.riskStatement, "Bob's restatement");
  assert.equal(merged.residualLikelihood, "Likely", "MERGE_LOST_THE_SECOND_ANALYSTS_CELL");
});

test("every invalid cell is listed with its closed reason and nothing applies (D-13; D-03 item 8)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const details = await refused(h, assessmentId, [riskA, riskB], {
    updates: [
      { riskId: riskA, fields: { residualLikelihood: "likely", targetDate: "2026-02-31", isExempted: true } },
      { riskId: riskB, fields: { riskStatement: "", riskOwner: h.users.analyst, inherentRating: "High" } },
    ],
    creates: [{ key: "new-1", fields: { riskStatement: "A new risk", treatmentOwner: h.users.inactiveAnalyst } }],
  }, 400, "RISK_CHANGES_INVALID", "INVALID_CELLS");
  const key = (entry: Json) => `${entry.riskId ?? entry.newRowKey}|${entry.field}|${entry.reason}`;
  assert.deepEqual((details.cells as Json[]).map(key).sort(), [
    `${riskA}|residualLikelihood|SCALE_VALUE_INVALID`,
    `${riskA}|targetDate|DATE_INVALID`,
    `${riskA}|isExempted|DECISION_FIELD_NOT_WRITABLE`,
    `${riskB}|riskStatement|VALUE_REQUIRED`,
    `${riskB}|riskOwner|OWNER_IS_ASSIGNED_ANALYST`,
    `${riskB}|inherentRating|RATING_SCALE_VALUES_REQUIRED`,
    "new-1|treatmentOwner|OWNER_NOT_ELIGIBLE",
  ].sort(), "INVALID_CELL_LIST");
});

test("creates in one save take distinct risk numbers; a colliding generator retries, and one that always collides fails the save (research Answer 4)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const existing = String((await stored(h, riskA)).riskNumber);
  const three = [1, 2, 3].map((n) => ({ key: `n-${n}`, fields: { riskStatement: `Numbered ${n}` } }));
  const run = (values: readonly string[], body: Json) => {
    let index = 0;
    return h.withBackendFixture((backend) => saveRiskChanges(backend as never, {
      assessmentDocumentId: assessmentId, actor: h.users.analyst, body, source: { kind: "table" }, humanAnalyst: true,
      generateRiskNumber: () => values[Math.min(index++, values.length - 1)],
    }));
  };
  // The first value is an existing risk's number: the validator refuses it inside the transaction and the create retries.
  const first = await run([existing, `RSK-NUM-${sequence}-1`, `RSK-NUM-${sequence}-2`, `RSK-NUM-${sequence}-3`], { creates: three });
  assert.deepEqual(first.created.map((entry) => entry.riskNumber), [`RSK-NUM-${sequence}-1`, `RSK-NUM-${sequence}-2`, `RSK-NUM-${sequence}-3`], "DISTINCT_NUMBERS");
  const rows = (await Promise.all(first.created.map((entry) => h.riskHistoryRowsFixture(entry.riskId)))).flat();
  assert.deepEqual(rows.map((row) => [row.kind, row.sourceKind, row.batchId]), first.created.map(() => ["created", "table", first.batchId]), "ONE_BATCH");
  // The same value twice inside one save: the second create sees the first's insert and retries.
  const twice = await run([`RSK-TWICE-${sequence}`, `RSK-TWICE-${sequence}`, `RSK-TWICE-${sequence}-B`], { creates: three.slice(0, 2) });
  assert.deepEqual(twice.created.map((entry) => entry.riskNumber), [`RSK-TWICE-${sequence}`, `RSK-TWICE-${sequence}-B`], "RETRIED_NOT_DUPLICATED");
  // Always colliding: the whole save fails, its update included.
  const before = await refusedPersistence(h, assessmentId, [riskA, riskB]);
  await assert.rejects(run([existing], { updates: [{ riskId: riskB, fields: { comments: "Rolled back" } }], creates: three.slice(0, 1) }));
  assert.deepEqual(await refusedPersistence(h, assessmentId, [riskA, riskB]), before, "COLLIDING_SAVE_CHANGED_PERSISTENCE");
});

/*
 * Task 3 (D-13; ASSESS-24, 17.1 D-38, D-40; rulings 8 and 9; F-B15, F-B16): control entries, a save that changes nothing,
 * the voids at resubmission that only the changed risks' decisions take, the rating rule on the bulk path, the Security
 * Analyst Agent's own history source, and a history read that serves every stored row with closed values.
 */
const CONTROL_UID = "api::csrm-control.csrm-control";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
type Documents = { findOne: (input: Json) => Promise<Json | null>; findMany: (input: Json) => Promise<Json[]> };
const documentsOf = (backend: unknown, uid: string) => (backend as { documents: (uid: string) => Documents }).documents(uid);

async function controlFixture(h: Harness, label: string): Promise<string> {
  sequence += 1;
  return h.createFixtureDocument(CONTROL_UID, { controlNumber: `CTL-TBL-${String(sequence).padStart(3, "0")}-${label}`, name: `Table control ${label}`, framework: "ISM" });
}

test("a control entry adds a Planned implementation or updates the one on the risk under its bases, in the same act; nothing removes one (D-13)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const added = await controlFixture(h, "ADD");
  const kept = await controlFixture(h, "KEEP");
  const keptImplementation = await h.createRiskRegisterMitigationFixture(riskA, kept, "Existing");
  const body = await ok(await save(h, assessmentId, {
    updates: [{ riskId: riskA, fields: { comments: "Controls reviewed" } }],
    controls: [
      { riskId: riskA, controlId: added },
      { riskId: riskA, controlId: kept, fields: { evidence: "Quarterly access review" }, bases: { evidence: null } },
    ],
  }), "CONTROL_ENTRIES");
  const data = body.data as Json;
  const controls = data.controls as Json[];
  assert.deepEqual(controls.map((entry) => [entry.riskId, entry.created]), [[riskA, true], [riskA, false]], "CONTROL_RESULTS");
  assert.equal(controls[1].controlImplementationId, keptImplementation, "UPDATED_THE_EXISTING_IMPLEMENTATION");
  const created = await h.getControlImplementation(String(controls[0].controlImplementationId));
  assert.equal(created?.controlStatus, "Planned", "NOT_PLANNED");
  assert.equal((await h.getControlImplementation(keptImplementation))?.evidence, "Quarterly access review", "NOT_UPDATED");
  const rows = await h.riskHistoryRowsFixture(riskA);
  assert.deepEqual(rows.map((row) => [row.kind, row.sourceKind, row.batchId]), [
    ["updated", "table", data.batchId],
    ["control-implementation-added", "table", data.batchId],
    ["control-implementation-updated", "table", data.batchId],
  ], "ONE_ACT_WITH_THE_CONTROLS");
  assert.equal(await h.countControlImplementationsForRisk(riskA), 2, "AN_IMPLEMENTATION_WAS_REMOVED");
  // A stale base on the implementation conflicts, and nothing applies.
  const details = await refused(h, assessmentId, [riskA, riskB], { controls: [{ riskId: riskA, controlId: kept, fields: { evidence: "Overwritten" }, bases: { evidence: null } }] }, 409, "RISK_CHANGES_CONFLICT", "STALE_CONTROL");
  assert.deepEqual((details.conflicts as Json[]).map((entry) => [entry.riskId, entry.field, entry.base, entry.current]), [[riskA, "evidence", null, "Quarterly access review"]], "CONTROL_CONFLICT");
});

test("18-REVIEW BB-06: a control entry that creates an implementation with a null status creates it Planned, as the record says", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA } = await tableFixture(h);
  const control = await controlFixture(h, "NULL");
  const data = (await ok(await save(h, assessmentId, { controls: [{ riskId: riskA, controlId: control, fields: { controlStatus: null } }] }), "NULL_STATUS")).data as Json;
  const created = await h.getControlImplementation(String((data.controls as Json[])[0].controlImplementationId));
  assert.equal(created?.controlStatus, "Planned", "A_NULL_STATUS_CREATED_AN_IMPLEMENTATION_WITH_NO_STATUS");
});

test("18-REVIEW BB-05: a stale control cell names who changed that implementation, not the newest change of the field on another one", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const first = await controlFixture(h, "FIRST");
  const second = await controlFixture(h, "SECOND");
  await h.createRiskRegisterMitigationFixture(riskA, first, "Planned");
  await h.createRiskRegisterMitigationFixture(riskA, second, "Planned");
  // Bob changes the first implementation's status, then the second analyst changes the second one's, later.
  await ok(await save(h, assessmentId, { controls: [{ riskId: riskA, controlId: first, fields: { controlStatus: "Implemented" }, bases: { controlStatus: "Planned" } }] }), "BOB_FIRST");
  await ok(await save(h, assessmentId, { controls: [{ riskId: riskA, controlId: second, fields: { controlStatus: "Implemented" }, bases: { controlStatus: "Planned" } }] }, h.identities.secondAnalyst), "SECOND_ANALYST_SECOND");
  const details = await refused(h, assessmentId, [riskA, riskB], {
    controls: [{ riskId: riskA, controlId: first, fields: { controlStatus: "Existing" }, bases: { controlStatus: "Planned" } }],
  }, 409, "RISK_CHANGES_CONFLICT", "STALE_FIRST");
  const conflict = (details.conflicts as Json[])[0];
  assert.equal((conflict.changedBy as Json | null)?.documentId, h.users.analyst, "THE_CONFLICT_NAMED_ANOTHER_IMPLEMENTATION'S_AUTHOR");
  assert.equal("controlId" in conflict, false, "THE_CONFLICT_GAINED_A_CONTROL_ID");
});

test("a save whose every cell equals its current value changes nothing, writes no history row and leaves a standing review (D-13; D-23)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const before = await refusedPersistence(h, assessmentId, [riskA, riskB]);
  const statementA = String((await stored(h, riskA)).riskStatement);
  const body = await ok(await save(h, assessmentId, {
    updates: [{ riskId: riskA, fields: { riskStatement: statementA }, bases: { riskStatement: statementA } }, { riskId: riskB, fields: { comments: null } }],
  }), "NO_OP_SAVE");
  assert.equal((body.data as Json).changed, false, "A_NO_OP_CHANGED");
  assert.equal((body.data as Json).firstChangedRiskId, null);
  assert.deepEqual((body.data as Json).updated, []);
  assert.deepEqual(await refusedPersistence(h, assessmentId, [riskA, riskB]), before, "A_NO_OP_WROTE");
  const assessment = await h.getAssessment(assessmentId);
  assert.equal(assessment?.reviewWithdrawnAt ?? null, null, "A_NO_OP_WITHDREW_THE_REVIEW");
});

test("a bulk row with a rating that departs from the matrix and no reason is a RATING_OVERRIDE_REASON_REQUIRED cell (D-22, the bulk path shares the rule)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  await h.updateFixtureDocument(RISK_UID, riskA, { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" });
  const details = await refused(h, assessmentId, [riskA, riskB], { updates: [{ riskId: riskA, fields: { residualRating: "Critical" } }] }, 400, "RISK_CHANGES_INVALID", "OVERRIDE_WITHOUT_REASON");
  assert.deepEqual(details.cells, [{ riskId: riskA, field: "residualRating", reason: "RATING_OVERRIDE_REASON_REQUIRED" }], "OVERRIDE_CELL");
});

test("18-REVIEW BS-01 (Critical): a bulk row resending a High rating with a space keeps the executive approver, and the pre-check reads the rating the write stores", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const high = { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High", executiveApprover: h.users.owner };
  await h.updateFixtureDocument(RISK_UID, riskA, high);
  await h.updateFixtureDocument(RISK_UID, riskB, high);
  assert.equal(await relationOf(h, riskA, "executiveApprover"), h.users.owner, "FIXTURE_APPROVER");

  // The write: an uncarried "High " beside a real change is stored as "High", and the approver stays.
  await ok(await save(h, assessmentId, { updates: [{ riskId: riskA, fields: { residualRating: "High ", comments: "Resent with a trailing space" } }] }), "RESENT_RATING");
  assert.equal(await relationOf(h, riskA, "executiveApprover"), h.users.owner, "THE_EXECUTIVE_APPROVER_WAS_SILENTLY_CLEARED");
  assert.equal((await stored(h, riskA)).residualRating, "High", "THE_UNTRIMMED_RATING_WAS_STORED");

  // The pre-check: a new approver beside the resent "High " is needed, not refused as EXECUTIVE_APPROVER_NOT_NEEDED.
  await ok(await save(h, assessmentId, { updates: [{ riskId: riskB, fields: { residualRating: " High", executiveApprover: h.users.executiveApprover } }] }), "NEW_APPROVER_BESIDE_RESENT_RATING");
  assert.equal((await stored(h, riskB)).residualRating, "High", "THE_UNTRIMMED_RATING_WAS_STORED_ON_B");
  assert.equal(await relationOf(h, riskB, "executiveApprover"), h.users.executiveApprover, "THE_NEW_APPROVER_WAS_NOT_NAMED");
});

test("18-REVIEW BB-02 (R2): a category over 255 characters and long text over 65,535 are VALUE_TOO_LONG cells, not a database error, and the bounds are saved (the record's bounded text)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const long = "C".repeat(256);
  const details = await refused(h, assessmentId, [riskA, riskB], {
    updates: [{ riskId: riskA, fields: { riskCategory: long } }, { riskId: riskB, fields: { riskStatement: "R".repeat(65_536) } }],
    creates: [{ key: "long-sub", fields: { riskStatement: "A new risk with a long sub-category", riskSubCategory: long } }],
  }, 400, "RISK_CHANGES_INVALID", "LONG_TEXT");
  assert.deepEqual(details.cells, [
    { riskId: riskA, field: "riskCategory", reason: "VALUE_TOO_LONG" },
    { riskId: riskB, field: "riskStatement", reason: "VALUE_TOO_LONG" },
    { newRowKey: "long-sub", field: "riskSubCategory", reason: "VALUE_TOO_LONG" },
  ], "LONG_TEXT_CELLS");
  await ok(await save(h, assessmentId, { updates: [
    { riskId: riskA, fields: { riskCategory: "C".repeat(255), riskSubCategory: ` ${"S".repeat(255)} ` } },
    { riskId: riskB, fields: { riskStatement: "R".repeat(65_535) } },
  ] }), "AT_THE_BOUND");
  const risk = await stored(h, riskA);
  assert.equal(String(risk.riskCategory).length, 255, "CATEGORY_AT_THE_BOUND");
  assert.equal(String(risk.riskSubCategory).length, 255, "SUB_CATEGORY_TRIMMED_TO_THE_BOUND");
  assert.equal(String((await stored(h, riskB)).riskStatement).length, 65_535, "LONG_TEXT_AT_THE_BOUND");
  // A control entry's evidence is long text too.
  const control = await controlFixture(h, "LONG");
  const evidence = await refused(h, assessmentId, [riskA, riskB], { controls: [{ riskId: riskA, controlId: control, fields: { evidence: "E".repeat(65_536) } }] }, 400, "RISK_CHANGES_INVALID", "LONG_EVIDENCE");
  assert.deepEqual(evidence.cells, [{ riskId: riskA, field: "evidence", reason: "VALUE_TOO_LONG" }], "LONG_EVIDENCE_CELLS");
});

/* An assessment ready to submit, as acceptance-rounds.integration's readyFixture holds it: two Moderate risks, one owned by the risk owner, one by Jane. */
async function readyFixture(h: Harness): Promise<{ requestId: string; assessmentId: string; riskIds: string[] }> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-TBLVOID-${number}`, title: `Table void request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-TVD${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The table void fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  for (const [index, ownerId] of [h.users.riskOwner, h.users.owner].entries()) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-TVD-${number}-${index + 1}`, riskStatement: `Table void risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: ownerId, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.",
    }));
  }
  return { requestId, assessmentId, riskIds };
}

async function analystPost(h: Harness, path: string, body: unknown, status: number, label: string): Promise<Json> {
  const response = await h.request({ path, identity: h.identities.analyst, init: postJson(body) });
  const text = await response.text();
  assert.equal(response.status, status, `${label}: ${text}`);
  return text ? JSON.parse(text) as Json : {};
}

test("after a recall, a bulk save that changes risk A voids only A's decisions at resubmission, and the analyst read flags A until then (ASSESS-24; 17.1 D-38, D-40)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const [riskA, riskB] = fixture.riskIds;
  const rounds = `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/acceptance_rounds`;
  await analystPost(h, rounds, {}, 201, "SUBMIT_ROUND_1");
  // Each owner decides in round 1, as the decision operation writes it (acceptance-rounds.integration's ownerDecides).
  const decided = await h.withBackendFixture(async (backend) => {
    const [round1] = await documentsOf(backend, ROUND_UID).findMany({ filters: { assessment: { documentId: { $eq: fixture.assessmentId } }, kind: { $eq: "acceptance" } }, sort: ["number:asc"] });
    const ids: string[] = [];
    for (const [index, ownerId] of [h.users.riskOwner, h.users.owner].entries()) {
      const risk = await documentsOf(backend, RISK_UID).findOne({ documentId: fixture.riskIds[index], populate: DECISION_SCOPE_POPULATE as never });
      assert.ok(risk && round1, "DECISION_FIXTURE");
      ids.push(String((await (backend as unknown as { documents: (uid: string) => { create: (input: Json) => Promise<Json> } }).documents(DECISION_UID).create({ data: {
        risk: fixture.riskIds[index], assessment: fixture.assessmentId, round: round1.documentId, actor: ownerId, part: "risk-owner", act: "decide",
        choice: "Accept", rationale: "Within appetite for this quarter.", reviewDate: "2027-05-01", residualRating: "Moderate", authority: "risk-owner",
        fingerprint: decisionFingerprint(risk, 1), fingerprintVersion: 1, snapshot: decisionSnapshot(risk, 1), revision: 1, recordedAt: new Date().toISOString(),
      } })).documentId));
    }
    return ids;
  });
  await analystPost(h, `${rounds}/1/recall`, { reason: "The owners asked for the compensating controls first" }, 200, "RECALL");

  // Bob's bulk save changes risk A only; risk B's row resends its stored values.
  const statementB = String((await stored(h, riskB)).riskStatement);
  await ok(await save(h, fixture.assessmentId, { updates: [
    { riskId: riskA, fields: { residualRatingRationale: "Compensating controls were reassessed." } },
    { riskId: riskB, fields: { riskStatement: statementB } },
  ] }), "BULK_SAVE_BETWEEN_ROUNDS");
  const read = await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}`, identity: h.identities.analyst });
  const detail = (await ok(read, "ANALYST_READ")).data as Json;
  const outlook = (riskId: string) => ((detail.risks as Json[]).find((risk) => risk.documentId === riskId)?.decisionOutlook as Json | null)?.stands;
  assert.deepEqual([outlook(riskA), outlook(riskB)], [false, true], "WILL_BE_DECIDED_AGAIN");

  await analystPost(h, `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/review`, {}, 200, "REVIEW_AGAIN");
  await analystPost(h, rounds, {}, 201, "SUBMIT_ROUND_2");
  const voids = await h.withBackendFixture(async (backend) => (await documentsOf(backend, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: fixture.assessmentId } }, act: { $eq: "void" } }, populate: { risk: { fields: ["documentId"] } },
  })).map((row) => [relationId(row.risk), row.voids, row.voidCause]));
  assert.deepEqual(voids, [[riskA, [decided[0]], "risk-changed"]], "ONLY_THE_CHANGED_RISK_IS_VOIDED");
});

/*
 * Ruling 9 (F-B16) recorded the Security Analyst Agent's risk and control edits with source analyst-agent. 22-16 (Phase 22
 * D-09): the agent holds no explicit grant any longer, so the analyst risk and control routes refuse it with nothing
 * written; the analyst-agent source kind stays, because the history reader still names it for earlier rows. A human
 * analyst's edits are still recorded with source analyst.
 */
test("the Security Analyst Agent is refused the risk and control edits with nothing written; a human analyst's are recorded with source analyst (ruling 9; F-B16; Phase 22 D-09)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA, riskB } = await tableFixture(h);
  const control = await controlFixture(h, "AGENT");
  const implementation = await h.createRiskRegisterMitigationFixture(riskA, control, "Planned");
  const patch = (identity: string, path: string, body: Json) => h.request({ path, identity, init: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
  const implementationRow = () => h.withBackendFixture(async (strapi) => (strapi as unknown as { db: { query: (uid: string) => { findOne: (query: Json) => Promise<unknown> } } })
    .db.query("api::csrm-control-implementation.csrm-control-implementation").findOne({ where: { documentId: implementation } }));
  const agentPersistence = () => h.snapshot([() => persisted(h, assessmentId, [riskA, riskB]), implementationRow]);
  const before = await agentPersistence();
  const agentRisk = await patch(h.identities.serviceAnalystAgent, `/api/v1/risks/${encodeURIComponent(riskA)}`, { comments: "Edited by AGENT" });
  assert.equal(agentRisk.status, 403, `AGENT_RISK_PATCH ${await agentRisk.text()}`);
  const agentControl = await patch(h.identities.serviceAnalystAgent, `/api/v1/control_implementations/${encodeURIComponent(implementation)}`, { evidence: "Agent evidence" });
  assert.equal(agentControl.status, 403, `AGENT_CONTROL_PATCH ${await agentControl.text()}`);
  assert.deepEqual(await agentPersistence(), before, "AGENT_EDIT_WROTE");

  const risk = await patch(h.identities.analyst, `/api/v1/risks/${encodeURIComponent(riskB)}`, { comments: "Edited by HUMAN" });
  assert.equal(risk.status, 200, `HUMAN_RISK_PATCH ${await risk.text()}`);
  const riskRows = await h.riskHistoryRowsFixture(riskB);
  assert.deepEqual([riskRows[riskRows.length - 1].kind, riskRows[riskRows.length - 1].sourceKind, riskRows[riskRows.length - 1].batchId ?? null], ["updated", "analyst", null], "HUMAN_RISK_SOURCE");
  const updated = await patch(h.identities.analyst, `/api/v1/control_implementations/${encodeURIComponent(implementation)}`, { evidence: "Human evidence" });
  assert.equal(updated.status, 200, `HUMAN_CONTROL_PATCH ${await updated.text()}`);
  const rows = await h.riskHistoryRowsFixture(riskA);
  assert.deepEqual([rows[rows.length - 1].kind, rows[rows.length - 1].sourceKind], ["control-implementation-updated", "analyst"], "HUMAN_CONTROL_SOURCE");
});

test("a stored row with an off-contract source or kind is served as unrecognised beside the others, with one warning naming no value or person (ruling 8; F-B15)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA } = await tableFixture(h);
  await ok(await save(h, assessmentId, { updates: [{ riskId: riskA, fields: { comments: "A contract row" } }] }), "CONTRACT_ROW");
  const raw = { occurredAt: "2026-11-19T04:00:00.000Z", actor: h.users.analyst, assessment: assessmentId, risk: riskA, undo: false, changes: { schemaVersion: 1, fields: [{ field: "comments", from: null, to: "x" }] } };
  await h.writeRawHistoryRowFixture({ ...raw, kind: "updated", sourceKind: "bulk" });
  await h.writeRawHistoryRowFixture({ ...raw, kind: "reassessed", sourceKind: "analyst", occurredAt: "2026-11-19T05:00:00.000Z" });
  await h.withStrapiWarnings(async (warnings) => {
    const page = await ok(await h.request({ path: `/api/v1/risks/${encodeURIComponent(riskA)}/history`, identity: h.identities.analyst }), "HISTORY_READ");
    const events = page.data as Json[];
    assert.equal(events.length, 3, "A_ROW_WAS_HIDDEN");
    assert.deepEqual(events.map((event) => [event.kind, event.sourceKind]).sort(), [["unrecognised", "analyst"], ["updated", "table"], ["updated", "unrecognised"]].sort(), "SERVED_VALUES");
    const logged = warnings().filter((line) => line.includes("CSRM risk history:"));
    assert.deepEqual(logged, [`CSRM risk history: 2 event(s) with an off-contract kind or source served as unrecognised (risk ${riskA}).`], "ONE_WARNING");
    assert.ok(!logged[0].includes("bulk") && !logged[0].includes("reassessed") && !logged[0].includes(h.users.analyst), "THE_WARNING_NAMES_A_VALUE_OR_PERSON");
  });
});

/*
 * Code review TS-05 (18-REVIEW.md; cross-cutting check 1, no existence oracle): refusal parity by body, not status. A
 * risk of another assessment, an absent one, a well-formed fabricated one and another assessment's withdrawn one each
 * fail the whole save with the same 404 body (existence is checked before withdrawal); a well-formed fabricated
 * assessment reads as the analyst detail's 404; and a caller without the grant reads the same 403 on the fixture's
 * assessment as on a fabricated one. Every refusal leaves persistence deep-equal.
 */
const FABRICATED_ASSESSMENT_ID = "e2emissingrecord00000000";
const FABRICATED_RISK_ID = "e2emissingrisk0000000000";

test("18-REVIEW TS-05: a foreign, an absent, a fabricated and a foreign withdrawn risk give one 404 body; a fabricated assessment reads as the analyst detail's 404; a non-grant caller's 403 is the same on a fabricated assessment, deep-equal", async () => {
  const h = await harnessPromise;
  const mine = await tableFixture(h);
  const other = await tableFixture(h);
  await h.setRiskWithdrawalFactsFixture(other.riskB, { withdrawnAt: "2026-11-19T03:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Withdrawn elsewhere" });
  const ids = [mine.riskA, mine.riskB, other.riskA, other.riskB];
  const reply = async (send: () => Promise<Response>, label: string): Promise<[number, unknown]> => {
    const before = await refusedPersistence(h, mine.assessmentId, ids);
    const response = await send();
    const text = await response.text();
    assert.deepEqual(await refusedPersistence(h, mine.assessmentId, ids), before, `${label}_CHANGED_PERSISTENCE`);
    return [response.status, text ? JSON.parse(text) : null];
  };
  const naming = (riskId: string) => ({ updates: [{ riskId: mine.riskA, fields: { comments: "A valid edit" } }, { riskId, fields: { comments: "Not this assessment's" } }] });
  const foreign = await reply(() => save(h, mine.assessmentId, naming(other.riskA)), "FOREIGN_RISK");
  assert.equal(foreign[0], 404, `FOREIGN_RISK_STATUS ${JSON.stringify(foreign[1])}`);
  assert.deepEqual(await reply(() => save(h, mine.assessmentId, naming("no-such-risk")), "ABSENT_RISK"), foreign, "ABSENT_RISK_BODY_DIFFERS");
  assert.deepEqual(await reply(() => save(h, mine.assessmentId, naming(FABRICATED_RISK_ID)), "FABRICATED_RISK"), foreign, "FABRICATED_RISK_BODY_DIFFERS");
  assert.deepEqual(await reply(() => save(h, mine.assessmentId, naming(other.riskB)), "FOREIGN_WITHDRAWN_RISK"), foreign, "FOREIGN_WITHDRAWN_RISK_IS_NOT_THE_404");

  const detail = await h.request({ path: `/api/v1/risk_assessments/${FABRICATED_ASSESSMENT_ID}`, identity: h.identities.analyst });
  const detailReply: [number, unknown] = [detail.status, JSON.parse(await detail.text())];
  assert.equal(detailReply[0], 404, "ANALYST_DETAIL_OF_A_FABRICATED_ASSESSMENT");
  assert.deepEqual(await reply(() => save(h, FABRICATED_ASSESSMENT_ID, oneEdit(mine.riskA)), "FABRICATED_ASSESSMENT"), detailReply, "FABRICATED_ASSESSMENT_IS_NOT_THE_DETAIL_404");

  for (const [label, identity] of [["OWNER", h.identities.owner], ["OTHER_REQUESTOR", h.identities.otherRequestor], ["SERVICE_AGENT", h.identities.serviceAnalystAgent]] as const) {
    const real = await reply(() => save(h, mine.assessmentId, oneEdit(mine.riskA), identity), `${label}_REAL`);
    assert.equal(real[0], 403, `${label}_REAL_STATUS`);
    assert.deepEqual(await reply(() => save(h, FABRICATED_ASSESSMENT_ID, oneEdit(mine.riskA), identity), `${label}_FABRICATED`), real, `${label}_403_DIFFERS_ON_A_FABRICATED_ASSESSMENT`);
  }
});

/*
 * Code review TS-03 (18-REVIEW.md; T-18-13, T-18-19, T-18-20): the races, made observable, on 17.2's withParkedRead
 * pattern (contest-points.integration.test.ts), in this file only. The harness's SQLite holds one connection, and the
 * document service opens a transaction for every read, so a read parked inside the lock would also hold back the second
 * act's reads outside it. This seam therefore parks the first act at the transaction its request lock opens
 * (withRequestLock, told apart by name on the stack), after it holds the lock's in-process queue and before it holds the
 * connection. The second act is sent then: its reads outside the lock run against the state before the first act's
 * writes, and it must wait at the lock. A check moved outside the lock would pass in both acts, so both would land.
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

/* Parks `first` at its request lock, sends `second` while it waits, proves `second` waits, and returns both replies. */
async function race(h: Harness, first: () => Promise<Response>, second: () => Promise<Response>, label: string): Promise<[Response, Response]> {
  return withParkedLock(h, "withRequestLock", async (seam) => {
    const one = first();
    const early = one.then((reply) => { throw new Error(`${label}_FIRST_SETTLED_BEFORE_IT_WAS_PARKED: ${reply.status}`); });
    early.catch(() => undefined);
    await Promise.race([seam.reached, early]);
    const two = second();
    assert.ok(await stillWaiting(two), `${label}_THE_SECOND_ACT_DID_NOT_WAIT_FOR_THE_FIRST'S_LOCK`);
    seam.release();
    return Promise.all([one, two]);
  });
}

async function refusalOf(response: Response, status: number, reason: string, label: string): Promise<Json> {
  const text = await response.text();
  assert.equal(response.status, status, `${label}_STATUS ${text}`);
  const details = ((JSON.parse(text) as Json).error as Json | undefined)?.details as Json | undefined;
  assert.equal(details?.reason, reason, `${label}_REASON ${text}`);
  return details ?? {};
}

test("18-REVIEW TS-03: two bulk saves with the same base at once: the first lands, the second waits at the lock and is 409 RISK_CHANGES_CONFLICT, and one history row is written (T-18-19)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA } = await tableFixture(h);
  const base = String((await stored(h, riskA)).riskStatement);
  const edit = (statement: string) => ({ updates: [{ riskId: riskA, fields: { riskStatement: statement }, bases: { riskStatement: base } }] });
  const [first, second] = await race(h,
    () => save(h, assessmentId, edit("The first analyst's statement")),
    () => save(h, assessmentId, edit("The second analyst's statement"), h.identities.secondAnalyst), "TWO_SAVES");
  await ok(first, "FIRST_SAVE");
  const conflict = await refusalOf(second, 409, "RISK_CHANGES_CONFLICT", "SECOND_SAVE");
  assert.deepEqual((conflict.conflicts as Json[]).map((entry) => [entry.riskId, entry.field, entry.base, entry.current]), [[riskA, "riskStatement", base, "The first analyst's statement"]], "SECOND_SAVE_CONFLICTS");
  assert.equal((await stored(h, riskA)).riskStatement, "The first analyst's statement", "THE_SECOND_SAVE_OVERWROTE_THE_FIRST");
  assert.equal((await h.riskHistoryRowsFixture(riskA)).length, 1, "NOT_ONE_HISTORY_ROW");
});

test("18-REVIEW TS-03: a bulk save racing the single risk PATCH with the same base: the save lands, the PATCH waits at the lock and is 409 RISK_CHANGES_CONFLICT (T-18-13)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskA } = await tableFixture(h);
  const base = String((await stored(h, riskA)).riskStatement);
  const patch = () => h.request({ path: `/api/v1/risks/${encodeURIComponent(riskA)}`, identity: h.identities.secondAnalyst,
    init: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskStatement: "The PATCH's statement", bases: { riskStatement: base } }) } });
  const [saved, patched] = await race(h,
    () => save(h, assessmentId, { updates: [{ riskId: riskA, fields: { riskStatement: "The table's statement" }, bases: { riskStatement: base } }] }),
    patch, "SAVE_THEN_PATCH");
  await ok(saved, "THE_SAVE");
  await refusalOf(patched, 409, "RISK_CHANGES_CONFLICT", "THE_PATCH");
  assert.equal((await stored(h, riskA)).riskStatement, "The table's statement", "THE_PATCH_OVERWROTE_THE_SAVE");
  assert.equal((await h.riskHistoryRowsFixture(riskA)).length, 1, "NOT_ONE_HISTORY_ROW");
});

test("18-REVIEW TS-03: two one-create saves at 999 risks at once: the first takes the 1,000th place, the second waits at the lock and is 409 ASSESSMENT_RISK_LIMIT, and 1,000 risks are stored (T-18-20)", async () => {
  const h = await harnessPromise;
  const full = await tableFixture(h);
  for (let index = 0; index < 997; index += 1) {
    await h.createRiskRegisterFixture(full.assessmentId, { riskNumber: `RSK-RACE-${String(sequence).padStart(3, "0")}-${String(index).padStart(4, "0")}`, riskStatement: `Filler ${index}` });
  }
  assert.equal(await h.countRisksForAssessment(full.assessmentId), 999, "NOT_999");
  const create = (statement: string) => ({ creates: [{ key: "one", fields: { riskStatement: statement } }] });
  const [first, second] = await race(h,
    () => save(h, full.assessmentId, create("The 1,000th risk")),
    () => save(h, full.assessmentId, create("The 1,001st risk"), h.identities.secondAnalyst), "TWO_CREATES_AT_999");
  await ok(first, "THE_1000TH");
  await refusalOf(second, 409, "ASSESSMENT_RISK_LIMIT", "THE_1001ST");
  assert.equal(await h.countRisksForAssessment(full.assessmentId), 1000, "THE_BOUND_WAS_PASSED");
});
