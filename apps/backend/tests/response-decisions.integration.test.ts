import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 response decisions on a mounted Strapi (D-38 to D-43; ASSESS-12 criterion 2; ASSESS-21 criterion 3; SC3;
 * docs/contract-gaps/phase-17-response-rounds.md "Decisions on Responses"). Once round 1 is closed, a human Security
 * Analyst decides the participants' proposals through one batch, POST /api/v1/risk_assessments/{assessmentId}/
 * response_decisions: an accepted proposed control becomes a control implementation of the Risk, through the existing
 * creation path, in the batch's one mutation, with a history row whose source is the response item; a rejection keeps
 * its reason, which the participants read; the rounds read shows each decision. Rounds and responses go through 17-09's
 * and 17-11's operations, on this file's own fixtures.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const CONTROL_UID = "api::csrm-control.csrm-control";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";

type Json = Record<string, unknown>;
type Documents = { findMany: (input: Json) => Promise<Json[]> };
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[] };

const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

let sequence = 0;

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob, made ready to release for
 * response (17-09's fixture, written directly): the first Risk owned by the risk owner, every other Risk by Jane.
 */
async function readyAssessment(h: Harness, label: string): Promise<Fixture> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`DECISIONS-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(fixture.requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? [])
    .sort((left, right) => String(left.riskNumber).localeCompare(String(right.riskNumber)))
    .map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "DECISIONS_DRAFT_NEEDS_TWO_RISKS");
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", reviewedBy: h.users.analyst, aiProvenance: null,
    summary: "Payroll changes are reviewed before each pay run.", overallRating: "High", overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, riskId] of riskIds.entries()) {
    await h.updateFixtureDocument(RISK_UID, riskId, {
      aiProvenance: null,
      riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      treatmentAction: "Accept", targetDate: "2027-08-30",
      riskOwner: index === 0 ? h.users.riskOwner : h.users.owner,
    });
  }
  return { requestId: fixture.requestId, assessmentId, riskIds };
}

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function openRound(h: Harness, assessmentId: string): Promise<void> {
  const response = await h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_rounds`, identity: h.identities.analyst, init: json("POST", {}) });
  assert.equal(response.status, 201, await response.clone().text());
}

async function closeRound(h: Harness, assessmentId: string, roundNumber: number): Promise<void> {
  const response = await h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_rounds/${roundNumber}/close`, identity: h.identities.analyst, init: json("POST", {}) });
  assert.equal(response.status, 200, await response.clone().text());
}

async function ok(response: Response): Promise<Json> {
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json() as { data: Json }).data;
}

async function refusal(response: Response, status: number): Promise<{ message: string; reason: string | undefined }> {
  assert.equal(response.status, status, await response.clone().text());
  const body = await response.json() as { data: unknown; error: { message: string; details?: { reason?: string } } };
  assert.equal(body.data, null);
  return { message: body.error.message, reason: body.error.details?.reason };
}

/* The participant `identity` saves `draft` in the open round and submits it. */
async function respond(h: Harness, identity: string, assessmentId: string, draft: unknown): Promise<void> {
  const saved = await ok(await h.request({ path: `/api/v1/risk_assessments/${assessmentId}/my_response`, identity, init: json("PUT", { expectedSavedAt: null, draft }) }));
  await ok(await h.request({ path: `/api/v1/risk_assessments/${assessmentId}/my_response/submit`, identity, init: json("POST", { expectedSavedAt: saved.savedAt }) }));
}

function decide(h: Harness, identity: string, assessmentId: string, decisions: unknown[]): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_decisions`, identity, init: json("POST", { decisions }) });
}

/* A due date the server accepts: `days` from today (UTC), as a calendar date. */
function dueIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

/* The assessment's response items, in creation order, each relation as its documentId. */
async function itemsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, ITEM_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { risk: { fields: ["documentId"] }, decidedBy: { fields: ["documentId"] }, controlImplementation: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, risk: relationId(row.risk), decidedBy: relationId(row.decidedBy), controlImplementation: relationId(row.controlImplementation) }));
}

/* The item whose proposal carries the control key `key`, or the first item of `kind` on the Risk. */
async function itemId(h: Harness, assessmentId: string, match: { key?: string; kind?: string; riskId?: string }): Promise<string> {
  const items = await itemsOf(h, assessmentId);
  const found = items.find((item) => (match.key === undefined || (item.proposal as Json | null)?.key === match.key)
    && (match.kind === undefined || item.kind === match.kind)
    && (match.riskId === undefined || item.risk === match.riskId));
  assert.ok(found, `ITEM_MISSING_${JSON.stringify(match)}`);
  return String(found.documentId);
}

/* A Risk's control implementations, oldest first, each relation as its documentId. */
async function implementationsOf(h: Harness, riskId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, IMPLEMENTATION_UID).findMany({
    filters: { risk: { documentId: { $eq: riskId } } },
    populate: { control: { fields: ["documentId"] }, controlOwner: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, control: relationId(row.control), controlOwner: relationId(row.controlOwner) }));
}

/* Everything a refused decision could change: the items, the assessment, its Risks, their implementations and histories. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => itemsOf(h, fixture.assessmentId),
    () => h.getAssessment(fixture.assessmentId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
    ...fixture.riskIds.map((riskId) => () => implementationsOf(h, riskId)),
    ...fixture.riskIds.map((riskId) => () => h.riskHistoryRowsFixture(riskId)),
  ]);
}

let controlSequence = 0;

/* A library control of this file's own, so no draft ever implemented it. */
async function libraryControl(h: Harness, name: string): Promise<string> {
  controlSequence += 1;
  return h.createFixtureDocument(CONTROL_UID as never, {
    controlNumber: `P17D-CTL-${String(controlSequence).padStart(3, "0")}`,
    name,
    framework: "Phase 17 decision fixtures",
  });
}

/* The rounds read as `identity` sees it: round 1's responses, flattened to their items. */
async function roundOneItems(h: Harness, identity: string, assessmentId: string): Promise<Json[]> {
  const view = await ok(await h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_rounds`, identity }));
  const rounds = view.rounds as Json[];
  const first = rounds.find((entry) => (entry.round as Json).number === 1);
  assert.ok(first, "ROUND_ONE_MISSING");
  return (first.responses as Json[]).flatMap((response) => response.items as Json[]);
}

async function assessmentStatusOf(h: Harness, assessmentId: string): Promise<unknown> {
  return (await h.getAssessment(assessmentId))?.assessmentStatus;
}

/*
 * Round 1 with Jane's response on her Risk (the second): an Existing control with evidence (c1) and a Planned control
 * with a due date (c2), each owned by the risk owner, a third control (c3), Planned and owned by Jane, and a comment;
 * then the round closes. The assessment is set to draft under its reviewer, so the accepted-edit transition is visible: it
 * moves the assessment to in-review (Phase 16 D-23).
 */
async function decidedFixture(h: Harness, label: string): Promise<Fixture & { janeRisk: string; dueDate: string }> {
  const fixture = await readyAssessment(h, label);
  const janeRisk = fixture.riskIds[1];
  const dueDate = dueIn(60);
  await openRound(h, fixture.assessmentId);
  await respond(h, h.identities.owner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [{
    riskId: janeRisk,
    controls: [
      { key: "c1", title: "Payroll file reconciliation", status: "Existing", ownerId: h.users.riskOwner, evidence: "Signed reconciliation each pay run." },
      { key: "c2", title: "Payment file signing", status: "Planned", ownerId: h.users.riskOwner, dueDate },
      { key: "c3", title: "Second approver on payroll changes", status: "Planned", ownerId: h.users.owner, dueDate },
    ],
    comment: "Happy to walk through these.",
  }] });
  await closeRound(h, fixture.assessmentId, 1);
  await h.updateFixtureDocument(ASSESSMENT_UID, fixture.assessmentId, { assessmentStatus: "draft", reviewedBy: h.users.analyst });
  return { ...fixture, janeRisk, dueDate };
}

test("Bob adds Jane's Planned proposed control to the risk as a mitigation control: a Planned, Not Assessed implementation with the proposal's owner and due date, a history row from the item, and one accepted-edit transition (D-38, D-19, D-42)", async () => {
  const h = await harnessPromise;
  const fixture = await decidedFixture(h, "ACCEPT");
  const planned = await itemId(h, fixture.assessmentId, { key: "c2" });
  const controlId = await libraryControl(h, "Payment files are signed before release");
  const before = await implementationsOf(h, fixture.janeRisk);

  const result = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "accept", accept: { controlId } }]));
  assert.deepEqual(Object.keys(result).sort(), ["applied", "unchanged"], "DECISION_RESULT_KEYS");
  const applied = result.applied as Json[];
  assert.equal(applied.length, 1, "ONE_APPLIED");
  assert.deepEqual([applied[0].itemId, applied[0].action], [planned, "accept"]);
  assert.ok(typeof applied[0].controlImplementationId === "string", "ACCEPT_NAMES_ITS_IMPLEMENTATION");
  assert.deepEqual(result.unchanged, []);

  // The Risk now has the Planned control implementation, as proposed, with effectiveness Not Assessed.
  const after = await implementationsOf(h, fixture.janeRisk);
  assert.equal(after.length, before.length + 1, "ONE_IMPLEMENTATION_CREATED");
  const created = after.find((row) => row.documentId === applied[0].controlImplementationId);
  assert.ok(created, "CREATED_IMPLEMENTATION_MISSING");
  assert.deepEqual(
    [created.control, created.controlStatus, created.controlOwner, created.implementationDueDate, created.effectivenessRating],
    [controlId, "Planned", h.users.riskOwner, fixture.dueDate, "Not Assessed"],
  );

  // The item records the decision; the rounds read shows it to Bob, attributed.
  const [item] = (await itemsOf(h, fixture.assessmentId)).filter((row) => row.documentId === planned);
  assert.deepEqual([item.decision, item.decidedBy, item.controlImplementation], ["accepted", h.users.analyst, applied[0].controlImplementationId]);
  assert.match(String(item.acceptedFingerprint), /^[0-9a-f]{64}$/, "ACCEPTED_FINGERPRINT_IS_A_SHA256");
  const shown = (await roundOneItems(h, h.identities.analyst, fixture.assessmentId)).find((entry) => entry.documentId === planned);
  const decision = shown?.decision as Json | null;
  assert.ok(decision, "DECISION_NOT_IN_THE_ROUNDS_READ");
  assert.equal(decision.decision, "accepted");
  assert.equal((decision.decidedBy as Json).documentId, h.users.analyst);
  assert.deepEqual([decision.reason, decision.changed, decision.controlImplementationId], [null, [], applied[0].controlImplementationId]);
  assert.match(String(decision.controlLabel), /^P17D-CTL-\d{3}/, "CONTROL_LABEL_NAMES_THE_CONTROL");

  // One history row, from the item.
  const rows = (await h.riskHistoryRowsFixture(fixture.janeRisk)).filter((row) => row.sourceKind === "response");
  assert.equal(rows.length, 1, "ONE_RESPONSE_HISTORY_ROW");
  assert.deepEqual([rows[0].kind, rows[0].proposalItem, rows[0].actor], ["control-implementation-added", planned, h.users.analyst]);

  // The accepted-edit transition ran: the draft assessment is back in review.
  assert.equal(await assessmentStatusOf(h, fixture.assessmentId), "in-review", "ACCEPT_TOOK_NO_TRANSITION");
});

test("Bob rejects Jane's Existing proposed control with a reason the participants read, and the rejection takes no transition (D-38, D-42)", async () => {
  const h = await harnessPromise;
  const fixture = await decidedFixture(h, "REJECT");
  const existing = await itemId(h, fixture.assessmentId, { key: "c1" });
  const reason = "Already recorded as the reconciliation control.";
  const implementations = await implementationsOf(h, fixture.janeRisk);

  const result = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "reject", reason }]));
  assert.deepEqual(result.applied, [{ itemId: existing, action: "reject" }]);
  assert.deepEqual(await implementationsOf(h, fixture.janeRisk), implementations, "A_REJECTION_WROTE_AN_IMPLEMENTATION");
  assert.equal(await assessmentStatusOf(h, fixture.assessmentId), "draft", "A_REJECTION_TOOK_THE_TRANSITION");

  // Jane and the risk owner read the reason.
  for (const identity of [h.identities.owner, h.identities.riskOwner]) {
    const shown = (await roundOneItems(h, identity, fixture.assessmentId)).find((entry) => entry.documentId === existing);
    const decision = shown?.decision as Json | null;
    assert.ok(decision, `REJECTION_NOT_SHOWN_${identity}`);
    assert.deepEqual([decision.decision, decision.reason, decision.controlImplementationId, decision.controlLabel], ["rejected", reason, null, null], identity);
  }
  // A reason is required: a rejection without one is the batch's 400 and writes nothing.
  const other = await itemId(h, fixture.assessmentId, { key: "c2" });
  const before = await persistence(h, fixture);
  for (const decision of [{ itemId: other, action: "reject" }, { itemId: other, action: "reject", reason: "   " }, { itemId: other, action: "reject", reason: "x".repeat(501) }]) {
    assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [decision]), 400)).reason, undefined, JSON.stringify(decision).slice(0, 80));
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_REJECTION_WROTE");
});

test("changing a proposed value while accepting needs a reason, the item records what changed, and a library control already on the risk is refused (D-38)", async () => {
  const h = await harnessPromise;
  const fixture = await decidedFixture(h, "CHANGE");
  const third = await itemId(h, fixture.assessmentId, { key: "c3" });
  const planned = await itemId(h, fixture.assessmentId, { key: "c2" });
  const controlId = await libraryControl(h, "A second approver signs off payroll changes");

  // Bob makes the risk owner the control's owner instead of Jane: without a reason it is refused and writes nothing.
  const before = await persistence(h, fixture);
  const changedOwner = { controlId, ownerId: h.users.riskOwner };
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: third, action: "accept", accept: changedOwner }]), 400)).reason, undefined);
  // A proposed control accepted with no library control is the batch's 400 too.
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: third, action: "accept" }]), 400)).reason, undefined);
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_CHANGE_WROTE");

  // With a reason, the item records the changed value and the reason.
  const reason = "The risk owner runs this control.";
  const result = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: third, action: "accept", accept: changedOwner, reason }]));
  const [applied] = result.applied as Json[];
  const created = (await implementationsOf(h, fixture.janeRisk)).find((row) => row.documentId === applied.controlImplementationId);
  assert.deepEqual([created?.control, created?.controlOwner], [controlId, h.users.riskOwner]);
  const [item] = (await itemsOf(h, fixture.assessmentId)).filter((row) => row.documentId === third);
  assert.deepEqual([item.decision, item.decisionReason, (item.decidedValues as Json).changed], ["accepted", reason, ["ownerId"]]);
  const shown = (await roundOneItems(h, h.identities.owner, fixture.assessmentId)).find((entry) => entry.documentId === third);
  assert.deepEqual([(shown?.decision as Json).changed, (shown?.decision as Json).reason], [["ownerId"], reason]);

  // Accepting a second item into the same library control is refused, and nothing changes.
  const held = await persistence(h, fixture);
  const conflict = await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "accept", accept: { controlId } }]), 409);
  assert.equal(conflict.reason, "CONTROL_ALREADY_ON_RISK");
  assert.deepEqual(await persistence(h, fixture), held, "CONTROL_ALREADY_ON_RISK_WROTE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Owner proposals, Undo, the refusals and the lapse (D-21, D-38 to D-40, D-43)
 * ------------------------------------------------------------------------------------------------------------------- */

const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";

type ReadinessRow = { scope: string; key: string; label: string; state: string; destination?: string };

async function readinessOf(h: Harness, assessmentId: string): Promise<ReadinessRow[]> {
  const detail = await ok(await h.request({ path: `/api/v1/risk_assessments/${assessmentId}`, identity: h.identities.analyst }));
  return (detail.releaseReadiness as { requirements: ReadinessRow[] }).requirements;
}

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const strapiDir = path.resolve(__dirname, "..", "..", "..");

/* The compiled request lifecycle Strapi runs (the type is structural): the request's response round facts. */
type CompiledRequestLifecycle = {
  loadLifecycleRoundFacts: (strapi: unknown, requestIds: readonly string[]) => Promise<Map<string, { undecidedCount: number; firstUndecidedRiskId: string | null }>>;
};

/* How many proposals the request's lifecycle says await a decision ("Decide {n} proposals from round {n}."). */
async function lifecycleUndecided(h: Harness, requestId: string): Promise<number | undefined> {
  const lifecycle = require(path.join(strapiDir, "dist", "src", "api", "csrm-assessment-request", "services", "request-lifecycle.js")) as CompiledRequestLifecycle;
  return h.withBackendFixture(async (backend) => (await lifecycle.loadLifecycleRoundFacts(backend, [requestId])).get(requestId)?.undecidedCount);
}

function curate(h: Harness, operation: "risk_withdrawals" | "risk_reinstatements", assessmentId: string, body: unknown): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/${operation}`, identity: h.identities.analyst, init: json("POST", body) });
}

function riskOwnerOf(risk: Json | null): string | null {
  return relationId(risk?.riskOwner) ?? (typeof risk?.riskOwner === "string" ? risk.riskOwner : null);
}

async function currentOwner(h: Harness, riskId: string): Promise<string | null> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, RISK_UID).findMany({
    filters: { documentId: { $eq: riskId } }, fields: ["documentId"], populate: { riskOwner: { fields: ["documentId"] } },
  }));
  return riskOwnerOf(rows[0] ?? null);
}

function logActions(item: Json): unknown[] {
  return ((item.decisionLog as Json[] | null) ?? []).map((event) => event.action);
}

async function itemById(h: Harness, assessmentId: string, documentId: string): Promise<Json> {
  const [item] = (await itemsOf(h, assessmentId)).filter((row) => row.documentId === documentId);
  assert.ok(item, `ITEM_GONE_${documentId}`);
  return item;
}

test("accepting the risk owner's proposed owner makes Jane the owner with a history row from the item; restoring returns the previous owner only while unchanged; the assigned analyst is never accepted (D-21, D-38, D-39)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "OWNER");
  const ownRisk = fixture.riskIds[0];
  await openRound(h, fixture.assessmentId);
  await respond(h, h.identities.riskOwner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [
    { riskId: ownRisk, controls: [], proposedOwner: { ownerId: h.users.owner, reason: "Jane runs the payroll files." } },
  ] });
  await closeRound(h, fixture.assessmentId, 1);
  const proposal = await itemId(h, fixture.assessmentId, { kind: "proposed-owner", riskId: ownRisk });

  // Accept: Jane owns the Risk, recorded with the item as its source.
  const accepted = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "accept" }]));
  assert.deepEqual(accepted.applied, [{ itemId: proposal, action: "accept" }]);
  assert.equal(await currentOwner(h, ownRisk), h.users.owner, "ACCEPT_DID_NOT_SET_THE_OWNER");
  const decided = await itemById(h, fixture.assessmentId, proposal);
  assert.deepEqual([decided.decision, decided.decidedBy, (decided.decidedValues as Json).previousOwnerId], ["accepted", h.users.analyst, h.users.riskOwner]);
  const ownerRows = () => h.riskHistoryRowsFixture(ownRisk).then((rows) => rows.filter((row) => row.sourceKind === "response"));
  const [acceptRow] = await ownerRows();
  assert.deepEqual([acceptRow.kind, acceptRow.proposalItem, (acceptRow.changes as Json).fields], ["updated", proposal, [{ field: "riskOwner", from: { documentId: h.users.riskOwner, label: "Risk Owner" }, to: { documentId: h.users.owner, label: "Jane Doe" } }]]);
  // An applied repeat is a no-op.
  assert.deepEqual((await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "accept" }]))).unchanged, [{ itemId: proposal }]);

  // Restore while Jane is still the owner: the risk owner is back, the item undecided, both steps recorded.
  const restored = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "restore" }]));
  assert.deepEqual(restored.applied, [{ itemId: proposal, action: "restore" }]);
  assert.equal(await currentOwner(h, ownRisk), h.users.riskOwner, "RESTORE_DID_NOT_RETURN_THE_OWNER");
  const undone = await itemById(h, fixture.assessmentId, proposal);
  assert.deepEqual([undone.decision ?? null, undone.decidedBy, undone.decidedValues ?? null], [null, null, null]);
  assert.deepEqual(logActions(undone), ["accept", "restore"]);
  assert.equal((await ownerRows()).length, 2, "RESTORE_WROTE_NO_HISTORY_ROW");

  // Accept again, then a later nomination changes the owner: the restore can no longer apply.
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "accept" }]));
  const nominated = await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/risk_owners`, identity: h.identities.analyst, init: json("PUT", { owners: [{ riskId: ownRisk, ownerId: h.users.otherRequestor }] }) });
  assert.equal(nominated.status, 200, await nominated.clone().text());
  const held = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "restore" }]), 409)).reason, "RESPONSE_DECISION_UNDO_UNAVAILABLE");
  assert.deepEqual(await persistence(h, fixture), held, "AN_UNAVAILABLE_RESTORE_WROTE");

  // A proposed owner who is now the request's assigned analyst is refused (G-11), and nothing changes.
  const [response] = await h.withBackendFixture(async (backend) => documents(backend, RESPONSE_UID).findMany({
    filters: { assessment: { documentId: { $eq: fixture.assessmentId } }, responder: { documentId: { $eq: h.users.riskOwner } } },
    populate: { round: { fields: ["documentId"] } },
  }));
  const analystProposal = await h.createFixtureDocument(ITEM_UID as never, {
    response: String(response.documentId), round: relationId(response.round), assessment: fixture.assessmentId, risk: ownRisk,
    position: 2, kind: "proposed-owner", proposal: { schemaVersion: 1, ownerId: h.users.analyst, reason: "Bob knows the payroll files." },
  });
  const before = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: analystProposal, action: "accept" }]), 409)).reason, "OWNER_IS_ASSIGNED_ANALYST");
  assert.deepEqual(await persistence(h, fixture), before, "AN_ASSIGNED_ANALYST_OWNER_WROTE");
});

test("restoring an accepted control removes its implementation while it is unchanged, never after an edit; a rejection restores; conflicts, repeats, comments and unknown items follow the rules (D-38, D-39)", async () => {
  const h = await harnessPromise;
  const fixture = await decidedFixture(h, "UNDO");
  const existing = await itemId(h, fixture.assessmentId, { key: "c1" });
  const planned = await itemId(h, fixture.assessmentId, { key: "c2" });
  const third = await itemId(h, fixture.assessmentId, { key: "c3" });
  const comment = await itemId(h, fixture.assessmentId, { kind: "comment" });
  const controlId = await libraryControl(h, "Payment files are signed before release");
  const accept = { itemId: planned, action: "accept", accept: { controlId } };

  // Accept, then restore: the implementation is removed with its history row, and the item is undecided again.
  const first = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [accept]));
  const implementationId = String((first.applied as Json[])[0].controlImplementationId);
  const before = await implementationsOf(h, fixture.janeRisk);
  const restored = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "restore" }]));
  assert.deepEqual(restored.applied, [{ itemId: planned, action: "restore" }]);
  const after = await implementationsOf(h, fixture.janeRisk);
  assert.deepEqual(after.map((row) => row.documentId), before.map((row) => row.documentId).filter((id) => id !== implementationId), "RESTORE_DID_NOT_REMOVE_THE_IMPLEMENTATION");
  const removal = (await h.riskHistoryRowsFixture(fixture.janeRisk)).filter((row) => row.sourceKind === "response").map((row) => [row.kind, row.proposalItem]);
  assert.deepEqual(removal, [["control-implementation-added", planned], ["control-implementation-removed", planned]]);
  const undone = await itemById(h, fixture.assessmentId, planned);
  assert.deepEqual([undone.decision ?? null, undone.controlImplementation, undone.acceptedFingerprint ?? null], [null, null, null]);
  assert.deepEqual(logActions(undone), ["accept", "restore"]);
  // Restoring an undecided item is a no-op.
  assert.deepEqual((await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "restore" }]))).unchanged, [{ itemId: planned }]);

  // Accept again, then edit the implementation: the restore can no longer remove it.
  const second = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [accept]));
  const editedId = String((second.applied as Json[])[0].controlImplementationId);
  // An applied repeat is a no-op.
  assert.deepEqual((await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [accept]))).unchanged, [{ itemId: planned }]);
  const edit = await h.request({ path: `/api/v1/control_implementations/${editedId}`, identity: h.identities.analyst, init: json("PATCH", { evidence: "Signing log kept by treasury." }) });
  assert.equal(edit.status, 200, await edit.clone().text());
  const edited = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "restore" }]), 409)).reason, "RESPONSE_DECISION_UNDO_UNAVAILABLE");
  assert.deepEqual(await persistence(h, fixture), edited, "A_RESTORE_OF_AN_EDITED_IMPLEMENTATION_WROTE");

  // A rejection restores to undecided, and may be rejected again; a repeated rejection is a no-op.
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "reject", reason: "Already recorded." }]));
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "restore" }]));
  const cleared = await itemById(h, fixture.assessmentId, existing);
  assert.deepEqual([cleared.decision ?? null, cleared.decisionReason ?? null], [null, null]);
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "reject", reason: "Already recorded." }]));
  assert.deepEqual((await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "reject", reason: "Already recorded." }]))).unchanged, [{ itemId: existing }]);
  assert.deepEqual(logActions(await itemById(h, fixture.assessmentId, existing)), ["reject", "restore", "reject"]);

  // A conflicting decision, a comment and an unknown item are refused, and write nothing.
  const held = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "reject", reason: "Changed my mind." }]), 409)).reason, "RESPONSE_ITEM_DECIDED");
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "accept", accept: { controlId } }]), 409)).reason, "RESPONSE_ITEM_DECIDED");
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: comment, action: "reject", reason: "Noted." }]), 400)).reason, undefined);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: third, action: "reject", reason: "Not needed." }, { itemId: "no-such-item", action: "reject", reason: "Not needed." }]), 404)).reason, undefined);
  // A later refusal in a batch rolls back the decisions before it.
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: third, action: "reject", reason: "Not needed." }, { itemId: comment, action: "reject", reason: "Noted." }]), 400)).reason, undefined);
  assert.deepEqual(await persistence(h, fixture), held, "A_REFUSED_BATCH_WROTE");
});

test("decisions are refused while round 2 is open, to a named owner, after release, and to Jane, the risk owner and the service identity, each writing nothing (D-38, D-43)", async () => {
  const h = await harnessPromise;
  const fixture = await decidedFixture(h, "REFUSE");
  const existing = await itemId(h, fixture.assessmentId, { key: "c1" });
  const reject = [{ itemId: existing, action: "reject", reason: "Already recorded." }];

  // Round 2 opens: every decision waits for its close.
  await h.updateFixtureDocument(ASSESSMENT_UID, fixture.assessmentId, { assessmentStatus: "in-review", reviewedBy: h.users.analyst });
  await openRound(h, fixture.assessmentId);
  const open = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, reject), 409)).reason, "RESPONSE_ROUND_OPEN");
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    assert.equal((await decide(h, identity, fixture.assessmentId, reject)).status, 403, `NOT_REFUSED_${identity}`);
  }
  assert.deepEqual(await persistence(h, fixture), open, "A_DECISION_DURING_A_ROUND_WROTE");
  await closeRound(h, fixture.assessmentId, 2);

  // The second analyst, a named owner of an active Risk of the assessment, decides nothing of it (G-11).
  await h.updateFixtureDocument(RISK_UID, fixture.riskIds[0], { riskOwner: h.users.secondAnalyst });
  const owned = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.secondAnalyst, fixture.assessmentId, reject), 409)).reason, "ACTOR_IS_RISK_OWNER");
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    assert.equal((await decide(h, identity, fixture.assessmentId, reject)).status, 403, `NOT_REFUSED_AFTER_CLOSE_${identity}`);
  }
  assert.deepEqual(await persistence(h, fixture), owned, "A_REFUSED_OWNER_DECISION_WROTE");

  // After release nothing is decided.
  await h.updateFixtureDocument(ASSESSMENT_UID, fixture.assessmentId, { assessmentStatus: "approved", approvedBy: h.users.analyst, approvalDate: new Date().toISOString() });
  const released = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, reject), 409)).reason, "ASSESSMENT_NOT_MUTABLE");
  assert.deepEqual(await persistence(h, fixture), released, "A_DECISION_AFTER_RELEASE_WROTE");
});

test("an item undecided when its Risk is withdrawn lapses: refused RISK_WITHDRAWN while withdrawn and RESPONSE_ITEM_DECIDED after reinstatement, shown only to analysts, and Responses decided counts neither it nor a comment (D-40, D-41)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "LAPSE");
  const [ownRisk, janeRisk] = fixture.riskIds;
  await openRound(h, fixture.assessmentId);
  await respond(h, h.identities.owner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [{
    riskId: janeRisk,
    controls: [{ key: "j1", title: "Payroll file reconciliation", status: "Existing", ownerId: h.users.owner, evidence: "Signed reconciliation each pay run." }],
    comment: "Happy to walk through it.",
  }] });
  await respond(h, h.identities.riskOwner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [{
    riskId: ownRisk,
    controls: [{ key: "r1", title: "Bank file checksum", status: "Planned", ownerId: h.users.riskOwner, dueDate: dueIn(45) }],
  }] });
  await closeRound(h, fixture.assessmentId, 1);
  const janeControl = await itemId(h, fixture.assessmentId, { key: "j1" });
  const ownerControl = await itemId(h, fixture.assessmentId, { key: "r1" });
  const rowOf = async (key: string) => (await readinessOf(h, fixture.assessmentId)).find((row) => row.key === key);
  assert.equal((await rowOf("responsesDecided"))?.state, "outstanding", "UNDECIDED_ITEMS_NOT_COUNTED");
  // The lifecycle counts the two proposals, never the comment (deviation, Rule 1).
  assert.equal(await lifecycleUndecided(h, fixture.requestId), 2, "LIFECYCLE_COUNTS_A_COMMENT");

  // Withdrawing the risk owner's Risk lapses its undecided item, citing the withdrawal.
  const reason = "Duplicate of the payment file risk.";
  assert.equal((await curate(h, "risk_withdrawals", fixture.assessmentId, { riskIds: [ownRisk], reason })).status, 200);
  const lapsed = await itemById(h, fixture.assessmentId, ownerControl);
  assert.equal(lapsed.decision, "lapsed");
  assert.deepEqual(((lapsed.decisionLog as Json[]) ?? []).map((event) => [event.action, event.by, event.reason]), [["lapse", h.users.analyst, reason]]);
  // A lapsed item shows only to analysts.
  const analystView = (await roundOneItems(h, h.identities.analyst, fixture.assessmentId)).find((entry) => entry.documentId === ownerControl);
  assert.equal((analystView?.decision as Json | null)?.decision, "lapsed", "ANALYST_DOES_NOT_SEE_THE_LAPSE");
  assert.equal((await roundOneItems(h, h.identities.owner, fixture.assessmentId)).some((entry) => entry.documentId === ownerControl), false, "A_PARTICIPANT_SAW_A_LAPSED_ITEM");

  // While withdrawn it is refused for the withdrawal; after reinstatement it stays lapsed and is decided.
  const controlId = await libraryControl(h, "Bank files carry a checksum");
  const held = await persistence(h, fixture);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: ownerControl, action: "accept", accept: { controlId } }]), 409)).reason, "RISK_WITHDRAWN");
  assert.deepEqual(await persistence(h, fixture), held, "A_DECISION_ON_A_WITHDRAWN_RISK_WROTE");
  assert.equal((await curate(h, "risk_reinstatements", fixture.assessmentId, { riskIds: [ownRisk], reason: "Not a duplicate after all." })).status, 200);
  assert.equal((await itemById(h, fixture.assessmentId, ownerControl)).decision, "lapsed", "REINSTATEMENT_REOPENED_THE_ITEM");
  const reinstated = await persistence(h, fixture);
  for (const decision of [{ itemId: ownerControl, action: "accept", accept: { controlId } }, { itemId: ownerControl, action: "reject", reason: "No." }]) {
    assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [decision]), 409)).reason, "RESPONSE_ITEM_DECIDED", decision.action);
  }
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: ownerControl, action: "restore" }]), 409)).reason, "RESPONSE_DECISION_UNDO_UNAVAILABLE");
  assert.deepEqual(await persistence(h, fixture), reinstated, "A_DECISION_ON_A_LAPSED_ITEM_WROTE");

  // Once Jane's control is decided, Responses decided is met: neither the lapsed item nor the comment awaits a decision.
  assert.equal((await rowOf("responsesDecided"))?.state, "outstanding", "JANES_CONTROL_NOT_COUNTED");
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: janeControl, action: "reject", reason: "Already recorded." }]));
  assert.equal((await rowOf("responsesDecided"))?.state, "met", "A_COMMENT_OR_A_LAPSED_ITEM_STILL_AWAITS_A_DECISION");
  assert.equal(await lifecycleUndecided(h, fixture.requestId), 0, "LIFECYCLE_STILL_COUNTS_A_COMMENT_OR_A_LAPSED_ITEM");
});

/* A user's account status, written directly (a previous owner who has since been deactivated). */
async function setAccountStatus(h: Harness, userId: string, accountStatus: "active" | "inactive"): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { update: (input: Json) => Promise<unknown> } })
      .documents("api::idambox-user.idambox-user").update({ documentId: userId, data: { accountStatus } });
  });
}

test("an accepted proposed owner's decision names the owner it replaced, resolved at read time; every other decision, and a replaced owner no longer active, reads null (amendment item 3)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "PREVIOUS");
  const [ownRisk, janeRisk] = fixture.riskIds;
  const unowned = fixture.riskIds[2];
  assert.ok(unowned, "PREVIOUS_NEEDS_THREE_RISKS");
  await openRound(h, fixture.assessmentId);
  await respond(h, h.identities.riskOwner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [
    { riskId: ownRisk, controls: [], proposedOwner: { ownerId: h.users.owner, reason: "Jane runs the payroll files." } },
  ] });
  await respond(h, h.identities.owner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [
    { riskId: janeRisk, controls: [{ key: "c1", title: "Payroll file reconciliation", status: "Existing", ownerId: h.users.owner, evidence: "Signed each pay run." }], proposedOwner: { ownerId: h.users.secondAnalyst, reason: "Sam reconciles the files now." } },
    { riskId: unowned, controls: [], proposedOwner: { ownerId: h.users.secondAnalyst, reason: "Sam should own this one." } },
  ] });
  await closeRound(h, fixture.assessmentId, 1);
  // The third Risk has no owner by the time its proposal is accepted (written directly).
  await h.updateFixtureDocument(RISK_UID, unowned, { riskOwner: null });
  const acceptedOwner = await itemId(h, fixture.assessmentId, { kind: "proposed-owner", riskId: ownRisk });
  const rejectedOwner = await itemId(h, fixture.assessmentId, { kind: "proposed-owner", riskId: janeRisk });
  const unownedProposal = await itemId(h, fixture.assessmentId, { kind: "proposed-owner", riskId: unowned });
  const control = await itemId(h, fixture.assessmentId, { key: "c1" });
  const controlId = await libraryControl(h, "Payroll files are reconciled");
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [
    { itemId: acceptedOwner, action: "accept" },
    { itemId: rejectedOwner, action: "reject", reason: "Jane keeps this risk." },
    { itemId: unownedProposal, action: "accept" },
    { itemId: control, action: "accept", accept: { controlId } },
  ]));

  const [riskOwnerUser] = await h.withBackendFixture(async (backend) => documents(backend, "api::idambox-user.idambox-user").findMany({
    filters: { documentId: { $eq: h.users.riskOwner } }, fields: ["documentId", "displayName"],
  }));
  const decisionOf = (items: Json[], itemDocumentId: string) => (items.find((item) => item.documentId === itemDocumentId)?.decision ?? null) as Json | null;
  for (const identity of [h.identities.analyst, h.identities.owner]) {
    const items = await roundOneItems(h, identity, fixture.assessmentId);
    for (const item of items) assert.ok("previousOwner" in (item.decision as Json), `PREVIOUS_OWNER_KEY_MISSING_${String(item.documentId)}`);
    assert.deepEqual(decisionOf(items, acceptedOwner)?.previousOwner, { documentId: h.users.riskOwner, displayName: riskOwnerUser.displayName }, `ACCEPTED_OWNER_${identity}`);
    assert.equal(decisionOf(items, rejectedOwner)?.previousOwner, null, `REJECTED_OWNER_${identity}`);
    assert.equal(decisionOf(items, unownedProposal)?.previousOwner, null, `NO_PREVIOUS_OWNER_${identity}`);
    assert.equal(decisionOf(items, control)?.previousOwner, null, `ACCEPTED_CONTROL_${identity}`);
  }

  // The replaced owner is resolved at read time: once they are no longer an active user, null.
  await setAccountStatus(h, h.users.riskOwner, "inactive");
  try {
    const items = await roundOneItems(h, h.identities.analyst, fixture.assessmentId);
    assert.equal(decisionOf(items, acceptedOwner)?.previousOwner, null, "INACTIVE_PREVIOUS_OWNER_NAMED");
  } finally {
    await setAccountStatus(h, h.users.riskOwner, "active");
  }
});

test("an accepted control's evidence is trimmed and checked as the participant's is, and a control accepted as Existing records no due date (BR-04; D-33, D-38)", async () => {
  const h = await harnessPromise;
  const fixture = await decidedFixture(h, "VALUES");
  const existing = await itemId(h, fixture.assessmentId, { key: "c1" });
  const planned = await itemId(h, fixture.assessmentId, { key: "c2" });
  const reconciliation = await libraryControl(h, "Payroll files are reconciled each run");
  const signing = await libraryControl(h, "Payment files are signed");

  // A control character in the evidence is the batch's 400, and nothing is written.
  const before = await persistence(h, fixture);
  const bell = String.fromCharCode(7);
  assert.equal((await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "accept", accept: { controlId: reconciliation, evidence: `Signed${bell} reconciliation.` }, reason: "Clearer evidence." }]), 400)).reason, undefined, "CONTROL_CHARACTER_ACCEPTED");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_EVIDENCE_WROTE");

  // The proposal's evidence with whitespace around it is the same evidence: no reason is needed and nothing is changed.
  const padded = await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: existing, action: "accept", accept: { controlId: reconciliation, evidence: "  Signed reconciliation each pay run.  " } }]));
  const created = (await implementationsOf(h, fixture.janeRisk)).find((row) => row.documentId === (padded.applied as Json[])[0].controlImplementationId);
  assert.equal(created?.evidence, "Signed reconciliation each pay run.", "EVIDENCE_NOT_TRIMMED");
  assert.deepEqual(((await itemById(h, fixture.assessmentId, existing)).decidedValues as Json).changed, [], "TRIMMED_EVIDENCE_COUNTED_AS_CHANGED");

  // The Planned proposal accepted as Existing: the implementation and the decision both hold no due date.
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: planned, action: "accept", accept: { controlId: signing, controlStatus: "Existing", evidence: "Signed since March." }, reason: "Already in place." }]));
  const decided = (await itemById(h, fixture.assessmentId, planned)).decidedValues as Json;
  assert.deepEqual([decided.controlStatus, decided.dueDate], ["Existing", null], "EXISTING_DECISION_KEPT_A_DUE_DATE");
});

test("an Undo of an accepted owner whose previous owner may no longer own the risk is 409 RESPONSE_DECISION_UNDO_UNAVAILABLE and changes nothing (BR-05; D-39, G-11)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "UNDO-OWNER");
  const ownRisk = fixture.riskIds[0];
  await openRound(h, fixture.assessmentId);
  await respond(h, h.identities.riskOwner, fixture.assessmentId, { schemaVersion: 1, nothingToAdd: false, risks: [
    { riskId: ownRisk, controls: [], proposedOwner: { ownerId: h.users.owner, reason: "Jane runs the payroll files." } },
  ] });
  await closeRound(h, fixture.assessmentId, 1);
  const proposal = await itemId(h, fixture.assessmentId, { kind: "proposed-owner", riskId: ownRisk });
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "accept" }]));

  // The previous owner has since been deactivated: restoring them is refused as an unavailable Undo.
  await setAccountStatus(h, h.users.riskOwner, "inactive");
  try {
    const before = await persistence(h, fixture);
    const refused = await refusal(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "restore" }]), 409);
    assert.equal(refused.reason, "RESPONSE_DECISION_UNDO_UNAVAILABLE", "INELIGIBLE_PREVIOUS_OWNER_REASON");
    assert.deepEqual(await persistence(h, fixture), before, "AN_UNAVAILABLE_OWNER_UNDO_WROTE");
  } finally {
    await setAccountStatus(h, h.users.riskOwner, "active");
  }
  // Active again, the Undo applies.
  await ok(await decide(h, h.identities.analyst, fixture.assessmentId, [{ itemId: proposal, action: "restore" }]));
  assert.equal(await currentOwner(h, ownRisk), h.users.riskOwner);
});
