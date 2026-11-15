import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";
import { parseRiskHistoryChanges } from "../src/csrm/risk-history-changes";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 risk owner nomination on a mounted Strapi (D-16, D-17, D-19, D-20, D-64; docs/contract-gaps/
 * phase-17-participant-read.md "Separation of Duties"). A Security Analyst names the owner of every Risk of an
 * assessment in one call, or of one Risk, and sends the previous owners back as pairs to undo it. Every applied pair
 * writes one `nomination` history row with the call's batch id; a refusal changes nothing.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const USER_UID = "api::idambox-user.idambox-user";
const INVALID = "CSRM risk owner nomination is invalid.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Pair = { riskId: string; ownerId: string | null };
type Nomination = { applied: Array<{ riskId: string; previousOwnerId: string | null; ownerId: string | null }>; unchanged: Array<{ riskId: string }> };
type Documents = {
  findOne: (input: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<unknown>;
};

const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

let sequence = 0;

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob (Phase 13's assignment facts,
 * written directly), with every drafted Risk's owner cleared so each case starts from no owner.
 */
async function draftedAssignedAssessment(h: AuthorizationHttpHarness, label: string): Promise<{ requestId: string; assessmentId: string; riskIds: string[] }> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`NOMINATION-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Array<Record<string, unknown>> | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "NOMINATION_DRAFT_NEEDS_TWO_RISKS");
  for (const riskId of riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { riskOwner: null });
  return { requestId: fixture.requestId, assessmentId, riskIds };
}

async function nominate(h: AuthorizationHttpHarness, identity: string, assessmentId: string, body: unknown): Promise<Response> {
  return h.request({
    path: `/api/v1/risk_assessments/${assessmentId}/risk_owners`,
    identity,
    init: { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  });
}

async function nominated(response: Response): Promise<Nomination> {
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json() as { data: Nomination }).data;
}

async function refusal(response: Response, status: number): Promise<{ message: string; reason: string | undefined }> {
  assert.equal(response.status, status, await response.clone().text());
  const body = await response.json() as { error: { message: string; details?: { reason?: string } } };
  return { message: body.error.message, reason: body.error.details?.reason };
}

async function ownersOf(h: AuthorizationHttpHarness, riskIds: readonly string[]): Promise<Record<string, string | null>> {
  const owners: Record<string, string | null> = {};
  for (const riskId of riskIds) owners[riskId] = relationId((await h.getRisk(riskId))?.riskOwner);
  return owners;
}

async function snapshots(h: AuthorizationHttpHarness, riskIds: readonly string[]): Promise<unknown[]> {
  return Promise.all(riskIds.map((riskId) => h.getRisk(riskId)));
}

async function nominationRows(h: AuthorizationHttpHarness, riskId: string): Promise<Array<Record<string, unknown>>> {
  return (await h.riskHistoryRowsFixture(riskId)).filter((row) => row.sourceKind === "nomination");
}

async function historyCount(h: AuthorizationHttpHarness, riskIds: readonly string[]): Promise<number> {
  let count = 0;
  for (const riskId of riskIds) count += (await h.riskHistoryRowsFixture(riskId)).length;
  return count;
}

async function displayNameOf(h: AuthorizationHttpHarness, userDocumentId: string): Promise<string> {
  return h.withBackendFixture(async (backend) => String((await documents(backend, USER_UID).findOne({ documentId: userDocumentId, fields: ["displayName"] }))?.displayName ?? ""));
}

/* The facts the accepted-edit transition writes: the assessment's status, reviewer and update time, and the request's status. */
async function editFacts(h: AuthorizationHttpHarness, assessmentId: string): Promise<Record<string, unknown>> {
  return h.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, "api::csrm-assessment.csrm-assessment").findOne({
      documentId: assessmentId,
      populate: { reviewedBy: { fields: ["documentId"] }, assessmentRequest: { fields: ["documentId", "requestStatus"] } },
    });
    return {
      assessmentStatus: assessment?.assessmentStatus,
      reviewedBy: relationId(assessment?.reviewedBy),
      updatedAt: String(assessment?.updatedAt),
      requestStatus: (assessment?.assessmentRequest as { requestStatus?: unknown } | null)?.requestStatus,
    };
  });
}

/* One applied pair's history row: an `updated` row from the nomination batch, by the actor, recording the owner change. */
function assertNominationRow(row: Record<string, unknown>, expected: { actor: string; batchId: string; from: { documentId: string; label: string } | null; to: { documentId: string; label: string } | null }, label: string): void {
  assert.equal(row.kind, "updated", label);
  assert.equal(row.sourceKind, "nomination", label);
  assert.equal(row.actor, expected.actor, label);
  assert.equal(row.batchId, expected.batchId, label);
  assert.equal(row.proposalItem ?? null, null, label);
  assert.equal(row.aiRun, null, label);
  assert.deepEqual(parseRiskHistoryChanges(row.changes)?.fields, [{ field: "riskOwner", from: expected.from, to: expected.to }], label);
}

test("one call names Jane owner of every risk, a repeat changes nothing, one risk takes another owner, and Undo restores the previous owners (D-17, D-19)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "ONE-STEP");
  const jane = { documentId: h.users.owner, label: await displayNameOf(h, h.users.owner) };
  const riskOwner = { documentId: h.users.riskOwner, label: await displayNameOf(h, h.users.riskOwner) };
  assert.equal((await editFacts(h, assessmentId)).assessmentStatus, "draft", "NOMINATION_STARTS_ON_A_DRAFT");

  // Set one owner for every risk, in one step.
  const first = await nominated(await nominate(h, h.identities.analyst, assessmentId, { owners: riskIds.map((riskId) => ({ riskId, ownerId: jane.documentId })) }));
  assert.deepEqual(first, { applied: riskIds.map((riskId) => ({ riskId, previousOwnerId: null, ownerId: jane.documentId })), unchanged: [] });
  assert.deepEqual(await ownersOf(h, riskIds), Object.fromEntries(riskIds.map((riskId) => [riskId, jane.documentId])));
  const firstRows = await Promise.all(riskIds.map((riskId) => nominationRows(h, riskId)));
  const firstBatch = String(firstRows[0][0]?.batchId);
  assert.match(firstBatch, UUID, "NOMINATION_BATCH_ID_NOT_A_UUID");
  firstRows.forEach((rows, index) => {
    assert.equal(rows.length, 1, `NOMINATION_ROWS_${index}`);
    assertNominationRow(rows[0], { actor: h.users.analyst, batchId: firstBatch, from: null, to: jane }, `NOMINATION_ROW_${index}`);
  });
  // The accepted-edit transition ran once: the drafted assessment is in review. Phase 17.1 (D-04, D-06): no edit stamps
  // a reviewer, so reviewedBy stays as it was (null).
  const reviewed = await editFacts(h, assessmentId);
  assert.deepEqual({ assessmentStatus: reviewed.assessmentStatus, reviewedBy: reviewed.reviewedBy, requestStatus: reviewed.requestStatus },
    { assessmentStatus: "in-review", reviewedBy: null, requestStatus: "under-review" }, "NOMINATION_TRANSITION");

  // The same call again changes nothing: every pair is unchanged, no row is written and no transition runs.
  const rowsBefore = await historyCount(h, riskIds);
  const repeat = await nominated(await nominate(h, h.identities.analyst, assessmentId, { owners: riskIds.map((riskId) => ({ riskId, ownerId: jane.documentId })) }));
  assert.deepEqual(repeat, { applied: [], unchanged: riskIds.map((riskId) => ({ riskId })) });
  assert.equal(await historyCount(h, riskIds), rowsBefore, "UNCHANGED_NOMINATION_WROTE_HISTORY");
  assert.deepEqual(await editFacts(h, assessmentId), reviewed, "UNCHANGED_NOMINATION_RAN_THE_TRANSITION");

  // A different first-line person for one risk.
  const single = await nominated(await nominate(h, h.identities.analyst, assessmentId, { owners: [{ riskId: riskIds[0], ownerId: riskOwner.documentId }] }));
  assert.deepEqual(single, { applied: [{ riskId: riskIds[0], previousOwnerId: jane.documentId, ownerId: riskOwner.documentId }], unchanged: [] });
  const singleRows = await nominationRows(h, riskIds[0]);
  assert.equal(singleRows.length, 2, "SINGLE_NOMINATION_ROWS");
  const singleBatch = String(singleRows[1].batchId);
  assert.match(singleBatch, UUID);
  assert.notEqual(singleBatch, firstBatch, "SINGLE_NOMINATION_REUSED_A_BATCH_ID");
  assertNominationRow(singleRows[1], { actor: h.users.analyst, batchId: singleBatch, from: jane, to: riskOwner }, "SINGLE_NOMINATION_ROW");
  for (const riskId of riskIds.slice(1)) assert.equal((await nominationRows(h, riskId)).length, 1, "SINGLE_NOMINATION_TOUCHED_ANOTHER_RISK");

  // Undo sends the returned previous owners back as pairs, as its own batch.
  const undo = await nominated(await nominate(h, h.identities.analyst, assessmentId, { owners: single.applied.map(({ riskId, previousOwnerId }) => ({ riskId, ownerId: previousOwnerId })) }));
  assert.deepEqual(undo, { applied: [{ riskId: riskIds[0], previousOwnerId: riskOwner.documentId, ownerId: jane.documentId }], unchanged: [] });
  const undoRows = await nominationRows(h, riskIds[0]);
  assert.equal(undoRows.length, 3, "UNDO_NOMINATION_ROWS");
  assert.ok(![firstBatch, singleBatch].includes(String(undoRows[2].batchId)), "UNDO_REUSED_A_BATCH_ID");
  assertNominationRow(undoRows[2], { actor: h.users.analyst, batchId: String(undoRows[2].batchId), from: riskOwner, to: jane }, "UNDO_NOMINATION_ROW");

  // The Undo of the first nomination clears every owner again (ownerId null).
  const cleared = await nominated(await nominate(h, h.identities.analyst, assessmentId, { owners: first.applied.map(({ riskId, previousOwnerId }) => ({ riskId, ownerId: previousOwnerId })) }));
  assert.deepEqual(cleared, { applied: riskIds.map((riskId) => ({ riskId, previousOwnerId: jane.documentId, ownerId: null })), unchanged: [] });
  assert.deepEqual(await ownersOf(h, riskIds), Object.fromEntries(riskIds.map((riskId) => [riskId, null])));
  const clearedRows = await Promise.all(riskIds.map(async (riskId) => (await nominationRows(h, riskId)).at(-1) as Record<string, unknown>));
  const clearedBatch = String(clearedRows[0].batchId);
  clearedRows.forEach((row, index) => assertNominationRow(row, { actor: h.users.analyst, batchId: clearedBatch, from: jane, to: null }, `CLEARED_ROW_${index}`));
});

test("a second human analyst on the request may nominate, and only a batch that applies a pair runs the edit transition (D-17, D-23)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "SECOND-ANALYST");
  const before = await editFacts(h, assessmentId);
  const unchanged = await nominated(await nominate(h, h.identities.secondAnalyst, assessmentId, { owners: riskIds.map((riskId) => ({ riskId, ownerId: null })) }));
  assert.deepEqual(unchanged, { applied: [], unchanged: riskIds.map((riskId) => ({ riskId })) });
  assert.deepEqual(await editFacts(h, assessmentId), before, "ALL_UNCHANGED_BATCH_RAN_THE_TRANSITION");
  const applied = await nominated(await nominate(h, h.identities.secondAnalyst, assessmentId, { owners: [{ riskId: riskIds[1], ownerId: h.users.owner }] }));
  assert.deepEqual(applied, { applied: [{ riskId: riskIds[1], previousOwnerId: null, ownerId: h.users.owner }], unchanged: [] });
  const after = await editFacts(h, assessmentId);
  // Phase 17.1 (D-04, D-06): the transition ran (draft moved to in-review) and stamped nobody.
  assert.deepEqual({ assessmentStatus: after.assessmentStatus, reviewedBy: after.reviewedBy, requestStatus: after.requestStatus },
    { assessmentStatus: "in-review", reviewedBy: null, requestStatus: "under-review" }, "SECOND_ANALYST_TRANSITION");
  const rows = await nominationRows(h, riskIds[1]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].actor, h.users.secondAnalyst);
});

test("the body is closed: an empty list, 201 pairs, a duplicate risk, an extra key or a malformed pair is a 400 and changes nothing (D-17)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "CLOSED-BODY");
  const before = await snapshots(h, riskIds);
  const rowsBefore = await historyCount(h, riskIds);
  const pair = { riskId: riskIds[0], ownerId: h.users.owner };
  const bodies: Array<[string, unknown]> = [
    ["EMPTY_LIST", { owners: [] }],
    ["TOO_MANY_PAIRS", { owners: Array.from({ length: 201 }, (_, index) => ({ riskId: `risk-${index}`, ownerId: h.users.owner })) }],
    ["DUPLICATE_RISK", { owners: [pair, { ...pair }] }],
    ["EXTRA_BODY_KEY", { owners: [pair], reason: "Because" }],
    ["EXTRA_PAIR_KEY", { owners: [{ ...pair, role: "owner" }] }],
    ["MISSING_OWNER_KEY", { owners: [{ riskId: riskIds[0] }] }],
    ["NUMERIC_OWNER", { owners: [{ riskId: riskIds[0], ownerId: 7 }] }],
    ["EMPTY_RISK_ID", { owners: [{ riskId: "", ownerId: h.users.owner }] }],
    ["LONG_OWNER_ID", { owners: [{ riskId: riskIds[0], ownerId: "x".repeat(256) }] }],
    ["OWNERS_NOT_A_LIST", { owners: pair }],
    ["NO_OWNERS", {}],
    ["WRAPPED", { data: { owners: [pair] } }],
  ];
  for (const [label, body] of bodies) {
    const refused = await refusal(await nominate(h, h.identities.analyst, assessmentId, body), 400);
    assert.equal(refused.message, INVALID, label);
  }
  assert.deepEqual(await snapshots(h, riskIds), before, "REFUSED_BODY_CHANGED_A_RISK");
  assert.equal(await historyCount(h, riskIds), rowsBefore, "REFUSED_BODY_WROTE_HISTORY");
});

test("a risk of another assessment, or an unknown risk, refuses the whole batch with 404 and changes nothing (D-17; T-17-12)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "FOREIGN-A");
  const other = await draftedAssignedAssessment(h, "FOREIGN-B");
  const all = [...riskIds, ...other.riskIds];
  const before = await snapshots(h, all);
  const rowsBefore = await historyCount(h, all);
  for (const foreign of [other.riskIds[0], "no-such-risk"]) {
    const refused = await refusal(await nominate(h, h.identities.analyst, assessmentId, { owners: [{ riskId: riskIds[0], ownerId: h.users.owner }, { riskId: foreign, ownerId: h.users.owner }] }), 404);
    assert.equal(refused.reason, undefined, foreign);
  }
  assert.deepEqual(await snapshots(h, all), before, "FOREIGN_BATCH_CHANGED_A_RISK");
  assert.equal(await historyCount(h, all), rowsBefore, "FOREIGN_BATCH_WROTE_HISTORY");
});

test("Jane, a risk owner and the service identity are refused 403 by grant and nothing changes (D-64)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "REFUSED-CALLERS");
  await h.setRiskOwnerFixture(riskIds[0], h.users.riskOwner);
  const before = await snapshots(h, riskIds);
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent, h.identities.analystAgent]) {
    const response = await nominate(h, identity, assessmentId, { owners: riskIds.map((riskId) => ({ riskId, ownerId: h.users.owner })) });
    assert.equal(response.status, 403, `${identity}: ${await response.clone().text()}`);
  }
  assert.deepEqual(await snapshots(h, riskIds), before, "REFUSED_CALLER_CHANGED_A_RISK");
});

let registeredServicePromise: Promise<string> | null = null;

/* A registered source service user (iam's), created the way iam's human-selector test creates one. */
function registeredService(h: AuthorizationHttpHarness): Promise<string> {
  registeredServicePromise ??= h.withBackendFixture(async (backend) => {
    const root = path.resolve(__dirname, "../../..");
    const { registerIdentitySource } = require(path.join(root, "dist/src/iam/identity/source-registration")) as typeof import("../src/iam/identity/source-registration");
    const source = await registerIdentitySource(backend, {
      name: "Nomination source", username: "nomination-service", email: "nomination-service@idambox.test", displayName: "Nomination Service",
    });
    return source.serviceUser.documentId;
  });
  return registeredServicePromise;
}

async function patchRisk(h: AuthorizationHttpHarness, riskId: string, body: Record<string, unknown>): Promise<Response> {
  return h.request({ path: `/api/v1/risks/${riskId}`, identity: h.identities.analyst, init: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
}

async function writeControlImplementation(h: AuthorizationHttpHarness, path: string, method: "POST" | "PATCH", body: Record<string, unknown>): Promise<Response> {
  return h.request({ path, identity: h.identities.analyst, init: { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
}

test("the batch refuses a registered service, an ineligible person, the assigned analyst and a withdrawn risk for the whole batch, and names a second analyst (D-16, D-20)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "ELIGIBILITY");
  const service = await registeredService(h);
  const before = await snapshots(h, riskIds);
  const rowsBefore = await historyCount(h, riskIds);
  const valid = { riskId: riskIds[0], ownerId: h.users.owner };
  const refusals: Array<[string, string, number, string | undefined]> = [
    ["REGISTERED_SERVICE", service, 400, undefined],
    ["INACTIVE_ANALYST", h.users.inactiveAnalyst, 409, "OWNER_NOT_ELIGIBLE"],
    ["SERVICE_IDENTITY", h.users.serviceAnalystAgent, 409, "OWNER_NOT_ELIGIBLE"],
    ["ASSIGNED_ANALYST", h.users.analyst, 409, "OWNER_IS_ASSIGNED_ANALYST"],
    ["NO_SUCH_USER", "no-such-user", 400, undefined],
  ];
  for (const [label, ownerId, status, reason] of refusals) {
    const refused = await refusal(await nominate(h, h.identities.analyst, assessmentId, { owners: [valid, { riskId: riskIds[1], ownerId }] }), status);
    assert.equal(refused.reason, reason, label);
    if (status === 400) assert.equal(refused.message, INVALID, label);
  }
  assert.deepEqual(await snapshots(h, riskIds), before, "REFUSED_OWNER_CHANGED_A_RISK");
  assert.equal(await historyCount(h, riskIds), rowsBefore, "REFUSED_OWNER_WROTE_HISTORY");

  // A withdrawn risk refuses the batch too, with its own reason.
  await h.setRiskWithdrawalFactsFixture(riskIds[1], { withdrawnAt: new Date().toISOString(), withdrawnBy: h.users.analyst, withdrawalReason: "Duplicate" });
  const withdrawnBefore = await snapshots(h, riskIds);
  const withdrawn = await refusal(await nominate(h, h.identities.analyst, assessmentId, { owners: [valid, { riskId: riskIds[1], ownerId: h.users.owner }] }), 409);
  assert.equal(withdrawn.reason, "RISK_WITHDRAWN");
  assert.deepEqual(await snapshots(h, riskIds), withdrawnBefore, "WITHDRAWN_BATCH_CHANGED_A_RISK");
  await h.setRiskWithdrawalFactsFixture(riskIds[1], { withdrawnAt: null, withdrawnBy: null, withdrawalReason: null });

  // Another human analyst who is not the request's assigned analyst may own a risk.
  const second = await nominated(await nominate(h, h.identities.analyst, assessmentId, { owners: [{ riskId: riskIds[1], ownerId: h.users.secondAnalyst }] }));
  assert.deepEqual(second, { applied: [{ riskId: riskIds[1], previousOwnerId: null, ownerId: h.users.secondAnalyst }], unchanged: [] });
});

test("the risk create and update refuse an ineligible owner and the assigned analyst as risk owner, and keep iam's 400 for a registered service (D-16, D-20; decision 7)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssignedAssessment(h, "SINGLE-PATH");
  const service = await registeredService(h);
  const riskId = riskIds[0];
  await h.updateFixtureDocument(RISK_UID, riskId, { treatmentOwner: null });
  const cases: Array<[string, Record<string, unknown>, number, string | undefined, string | undefined]> = [
    ["RISK_OWNER_SERVICE_IDENTITY", { riskOwner: h.users.serviceAnalystAgent }, 409, "OWNER_NOT_ELIGIBLE", undefined],
    ["RISK_OWNER_INACTIVE", { riskOwner: h.users.inactiveAnalyst }, 409, "OWNER_NOT_ELIGIBLE", undefined],
    ["RISK_OWNER_ASSIGNED_ANALYST", { riskOwner: h.users.analyst }, 409, "OWNER_IS_ASSIGNED_ANALYST", undefined],
    ["TREATMENT_OWNER_SERVICE_IDENTITY", { treatmentOwner: h.users.serviceAnalystAgent }, 409, "OWNER_NOT_ELIGIBLE", undefined],
    ["TREATMENT_OWNER_INACTIVE", { treatmentOwner: h.users.inactiveAnalyst }, 409, "OWNER_NOT_ELIGIBLE", undefined],
    ["RISK_OWNER_MISSING_USER", { riskOwner: "no-such-user" }, 400, undefined, "CSRM Risk reference is invalid."],
    ["RISK_OWNER_REGISTERED_SERVICE", { riskOwner: service }, 400, undefined, "CSRM Risk reference is invalid."],
    ["TREATMENT_OWNER_REGISTERED_SERVICE", { treatmentOwner: service }, 400, undefined, "CSRM Risk reference is invalid."],
  ];
  for (const [label, body, status, reason, message] of cases) {
    const before = await h.getRisk(riskId);
    const refused = await refusal(await patchRisk(h, riskId, body), status);
    assert.equal(refused.reason, reason, label);
    if (message) assert.equal(refused.message, message, label);
    assert.deepEqual(await h.getRisk(riskId), before, `${label}_CHANGED_THE_RISK`);
  }
  // The create path refuses the assigned analyst as risk owner too, and writes no Risk.
  const count = await h.countRisksForAssessment(assessmentId);
  const created = await refusal(await h.request({
    path: `/api/v1/risk_assessments/${assessmentId}/risks`, identity: h.identities.analyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskStatement: "Owned by the assessor", riskOwner: h.users.analyst }) },
  }), 409);
  assert.equal(created.reason, "OWNER_IS_ASSIGNED_ANALYST");
  assert.equal(await h.countRisksForAssessment(assessmentId), count, "REFUSED_CREATE_WROTE_A_RISK");

  // Jane may own the risk; the single path records its change as the analyst's.
  const rowsBefore = (await h.riskHistoryRowsFixture(riskId)).length;
  const accepted = await patchRisk(h, riskId, { riskOwner: h.users.owner, treatmentOwner: h.users.analyst });
  assert.equal(accepted.status, 200, await accepted.clone().text());
  const rows = await h.riskHistoryRowsFixture(riskId);
  assert.equal(rows.length, rowsBefore + 1, "SINGLE_PATH_HISTORY_ROWS");
  const row = rows.at(-1) as Record<string, unknown>;
  assert.equal(row.sourceKind, "analyst");
  assert.equal(row.batchId ?? null, null);
  assert.deepEqual(parseRiskHistoryChanges(row.changes)?.fields.map((change) => change.field), ["riskOwner", "treatmentOwner"]);
});

test("control implementation creates and updates refuse an ineligible owner and keep iam's 400 for a registered service (D-16; decision 7)", async () => {
  const h = await harnessPromise;
  const { riskIds } = await draftedAssignedAssessment(h, "CONTROL-OWNER");
  const service = await registeredService(h);
  const controlId = (await h.seedAssessmentWorkflowFixtures()).aggregate.control;
  const riskId = riskIds[0];
  const createPath = `/api/v1/risks/${riskId}/control_implementations`;
  const count = await h.countControlImplementationsForRisk(riskId);
  for (const [label, ownerId, status, reason] of [
    ["SERVICE_IDENTITY", h.users.serviceAnalystAgent, 409, "OWNER_NOT_ELIGIBLE"],
    ["INACTIVE", h.users.inactiveAnalyst, 409, "OWNER_NOT_ELIGIBLE"],
    ["REGISTERED_SERVICE", service, 400, undefined],
  ] as Array<[string, string, number, string | undefined]>) {
    const refused = await refusal(await writeControlImplementation(h, createPath, "POST", { control: controlId, controlOwner: ownerId, controlStatus: "Planned" }), status);
    assert.equal(refused.reason, reason, `CREATE_${label}`);
    if (status === 400) assert.equal(refused.message, "CSRM ControlImplementation owner is invalid.", `CREATE_${label}`);
  }
  assert.equal(await h.countControlImplementationsForRisk(riskId), count, "REFUSED_CONTROL_OWNER_CREATED_AN_IMPLEMENTATION");
  const created = await writeControlImplementation(h, createPath, "POST", { control: controlId, controlOwner: h.users.owner, controlStatus: "Planned" });
  assert.equal(created.status, 201, await created.clone().text());
  const implementationId = (await created.json() as { data: { documentId: string } }).data.documentId;
  const updatePath = `/api/v1/control_implementations/${implementationId}`;
  for (const [label, ownerId, status, reason] of [
    ["SERVICE_IDENTITY", h.users.serviceAnalystAgent, 409, "OWNER_NOT_ELIGIBLE"],
    ["INACTIVE", h.users.inactiveAnalyst, 409, "OWNER_NOT_ELIGIBLE"],
    ["REGISTERED_SERVICE", service, 400, undefined],
  ] as Array<[string, string, number, string | undefined]>) {
    const before = await h.getControlImplementation(implementationId);
    const refused = await refusal(await writeControlImplementation(h, updatePath, "PATCH", { controlOwner: ownerId }), status);
    assert.equal(refused.reason, reason, `UPDATE_${label}`);
    if (status === 400) assert.equal(refused.message, "CSRM ControlImplementation owner is invalid.", `UPDATE_${label}`);
    assert.deepEqual(await h.getControlImplementation(implementationId), before, `UPDATE_${label}_CHANGED_THE_IMPLEMENTATION`);
  }
  const updated = await writeControlImplementation(h, updatePath, "PATCH", { controlOwner: h.users.riskOwner });
  assert.equal(updated.status, 200, await updated.clone().text());
});
