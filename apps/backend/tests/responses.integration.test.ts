import assert from "node:assert/strict";
import test, { after } from "node:test";

import csrmAuthorization from "../src/policies/csrm-authorization";
import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { releaseThroughAcceptance, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 responses on a mounted Strapi (D-24, D-31 to D-37; ASSESS-11 criterion 2; ASSESS-12 criteria 1 and 3;
 * docs/contract-gaps/phase-17-response-rounds.md "Responses"). In an open round each participant reads, saves and submits
 * their own response through GET, PUT and POST /api/v1/risk_assessments/{assessmentId}/my_response[/submit]: a save
 * keeps whatever shape-valid input it is given (an autosave never loses input) under a compare-and-set of savedAt, a
 * submission checks completeness and then creates the items once and freezes the response. Who may respond on which
 * Risk is the participation module's rule (mayRespondOn); everyone else is refused, the service identity in the
 * responses' own sentence. Every round is opened through 17-09's operation, on this file's own fixtures.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const RESPONSES_REFUSED_TO_AUTOMATION = "CSRM responses are refused to automation identities.";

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
  const fixture = await h.seedUatALikeRequest(`RESPONSES-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(fixture.requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? [])
    .sort((left, right) => String(left.riskNumber).localeCompare(String(right.riskNumber)))
    .map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "RESPONSES_DRAFT_NEEDS_TWO_RISKS");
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

function readMine(h: Harness, identity: string, assessmentId: string): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/my_response`, identity });
}

function saveMine(h: Harness, identity: string, assessmentId: string, body: unknown): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/my_response`, identity, init: json("PUT", body) });
}

function submitMine(h: Harness, identity: string, assessmentId: string, body: unknown): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/my_response/submit`, identity, init: json("POST", body) });
}

async function ok(response: Response): Promise<Json> {
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json() as { data: Json }).data;
}

async function refusal(response: Response, status: number): Promise<{ message: string; reason: string | undefined; issues: unknown }> {
  assert.equal(response.status, status, await response.clone().text());
  const body = await response.json() as { data: unknown; error: { message: string; details?: { reason?: string; issues?: unknown } } };
  assert.equal(body.data, null);
  return { message: body.error.message, reason: body.error.details?.reason, issues: body.error.details?.issues };
}

/* The assessment's responses, oldest first, each relation as its documentId. */
async function responsesOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, RESPONSE_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { round: { fields: ["number"] }, responder: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, round: (row.round as Json | null)?.number ?? null, responder: relationId(row.responder) }));
}

/* The assessment's response items, in creation order, each relation as its documentId. */
async function itemsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, ITEM_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { response: { fields: ["documentId"] }, round: { fields: ["number"] }, risk: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, response: relationId(row.response), round: (row.round as Json | null)?.number ?? null, risk: relationId(row.risk) }));
}

/* Everything a refused response operation could change: the responses, their items and the assessment's Risks. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => responsesOf(h, fixture.assessmentId),
    () => itemsOf(h, fixture.assessmentId),
    () => h.getAssessment(fixture.assessmentId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
  ]);
}

/* A due date the server accepts: 30 days from today (UTC), as a calendar date. */
function dueIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

const MY_RESPONSE_KEYS = ["assignedAnalystId", "carriedFromRound", "draft", "nothingToAdd", "people", "permittedRiskIds", "round", "savedAt", "status", "submittedAt"];

test("in round 1 the risk owner saves a half-filled control, is told what is missing, completes it and submits once: one frozen item (D-31, D-33, D-35)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "OWNER");
  const ownRisk = fixture.riskIds[0];
  await openRound(h, fixture.assessmentId);

  // The read: round 1, requested, the one Risk the owner may respond on, and an empty draft.
  const first = await ok(await readMine(h, h.identities.riskOwner, fixture.assessmentId));
  assert.deepEqual(Object.keys(first).sort(), MY_RESPONSE_KEYS, "MY_RESPONSE_KEYS");
  assert.equal((first.round as Json).number, 1);
  assert.equal((first.round as Json).closedAt, null);
  assert.deepEqual([first.status, first.savedAt, first.submittedAt, first.nothingToAdd, first.carriedFromRound], ["requested", null, null, false, null]);
  assert.deepEqual(first.permittedRiskIds, [ownRisk], "OWNER_PERMITTED_ONLY_OWN_RISK");
  assert.deepEqual(first.draft, { schemaVersion: 1, nothingToAdd: false, risks: [] });

  // A save of a half-filled Planned control succeeds (no due date yet), creates no item and stamps savedAt.
  const half = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: ownRisk, controls: [{ key: "c1", title: "Sign payroll files", status: "Planned", ownerId: h.users.riskOwner }] }] };
  const saved = await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: half }));
  assert.equal(saved.status, "draft");
  assert.ok(typeof saved.savedAt === "string" && Number.isFinite(Date.parse(saved.savedAt)), "SAVED_AT_MISSING");
  assert.deepEqual(saved.draft, half, "SAVE_CHANGED_THE_DRAFT");
  assert.deepEqual(await itemsOf(h, fixture.assessmentId), [], "A_SAVE_CREATED_ITEMS");

  // A second tab's stale savedAt is refused and changes nothing (T-17-32).
  const before = await persistence(h, fixture);
  assert.equal((await refusal(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: half }), 409)).reason, "RESPONSE_CHANGED");
  assert.equal((await refusal(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: "2020-01-01T00:00:00.000Z" }), 409)).reason, "RESPONSE_CHANGED");
  // A shape the envelope does not allow is a 400 (an extra key, no draft, an eleventh control on one Risk).
  const eleven = Array.from({ length: 11 }, (_, index) => ({ key: `c${index + 1}`, title: "Sign payroll files", status: "Planned", ownerId: h.users.riskOwner }));
  for (const [label, body] of [
    ["EXTRA_BODY_KEY", { expectedSavedAt: saved.savedAt, draft: half, status: "submitted" }],
    ["EXTRA_DRAFT_KEY", { expectedSavedAt: saved.savedAt, draft: { ...half, items: [] } }],
    ["NO_DRAFT", { expectedSavedAt: saved.savedAt }],
    ["ELEVENTH_CONTROL", { expectedSavedAt: saved.savedAt, draft: { ...half, risks: [{ riskId: ownRisk, controls: eleven }] } }],
  ] as Array<[string, unknown]>) {
    assert.equal((await refusal(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, body), 400)).reason, undefined, label);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_SAVE_WROTE");

  // Submitting the half-filled control is refused with the closed issue list.
  const incomplete = await refusal(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: saved.savedAt }), 409);
  assert.equal(incomplete.reason, "RESPONSE_INCOMPLETE");
  assert.deepEqual(incomplete.issues, [{ riskId: ownRisk, key: "c1", field: "dueDate" }]);
  assert.deepEqual(await persistence(h, fixture), before, "AN_INCOMPLETE_SUBMIT_WROTE");

  // Completing it and submitting creates the one item, with its proposal, and freezes the response.
  const dueDate = dueIn(30);
  const complete = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: ownRisk, controls: [{ key: "c1", title: "Sign payroll files", status: "Planned", ownerId: h.users.riskOwner, dueDate }] }] };
  const resaved = await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: saved.savedAt, draft: complete }));
  const submitted = await ok(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: resaved.savedAt }));
  assert.equal(submitted.status, "submitted");
  assert.ok(typeof submitted.submittedAt === "string" && Number.isFinite(Date.parse(submitted.submittedAt)), "SUBMITTED_AT_MISSING");
  assert.equal(submitted.nothingToAdd, false);
  assert.deepEqual(submitted.draft, complete, "SUBMIT_CHANGED_THE_DRAFT");
  const items = await itemsOf(h, fixture.assessmentId);
  assert.equal(items.length, 1, "ONE_ITEM_PER_PROPOSAL");
  const [mine] = (await responsesOf(h, fixture.assessmentId)).filter((response) => response.responder === h.users.riskOwner);
  assert.deepEqual([items[0].kind, items[0].position, items[0].risk, items[0].round, items[0].response, items[0].decision ?? null],
    ["proposed-control", 1, ownRisk, 1, mine.documentId, null]);
  assert.deepEqual(items[0].proposal, { schemaVersion: 1, key: "c1", title: "Sign payroll files", description: null, status: "Planned", ownerId: h.users.riskOwner, dueDate, evidence: null });
  assert.equal(mine.status, "submitted");

  // A submitted response is immutable: a further save or submit is refused and writes nothing.
  const frozen = await persistence(h, fixture);
  assert.equal((await refusal(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: resaved.savedAt, draft: half }), 409)).reason, "RESPONSE_ALREADY_SUBMITTED");
  assert.equal((await refusal(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: resaved.savedAt }), 409)).reason, "RESPONSE_ALREADY_SUBMITTED");
  assert.deepEqual(await persistence(h, fixture), frozen, "A_SUBMITTED_RESPONSE_CHANGED");
  // The read shows the submitted response.
  assert.equal((await ok(await readMine(h, h.identities.riskOwner, fixture.assessmentId))).status, "submitted");
});

test("an empty draft submits only with Nothing to add chosen, and then creates no item (D-35)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "NOTHING");
  await openRound(h, fixture.assessmentId);
  const jane = await ok(await readMine(h, h.identities.owner, fixture.assessmentId));
  // Jane is the Requestor and an owner: she may respond on every active Risk.
  assert.deepEqual(jane.permittedRiskIds, fixture.riskIds, "REQUESTOR_PERMITTED_EVERY_ACTIVE_RISK");

  const blank = await refusal(await submitMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: null }), 409);
  assert.deepEqual([blank.reason, blank.issues], ["RESPONSE_INCOMPLETE", [{ riskId: null, field: "nothingToAdd" }]]);
  const empty = await ok(await saveMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: null, draft: { schemaVersion: 1, nothingToAdd: false, risks: [] } }));
  assert.equal((await refusal(await submitMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: empty.savedAt }), 409)).reason, "RESPONSE_INCOMPLETE");

  const chosen = await ok(await saveMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: empty.savedAt, draft: { schemaVersion: 1, nothingToAdd: true, risks: [] } }));
  const submitted = await ok(await submitMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: chosen.savedAt }));
  assert.deepEqual([submitted.status, submitted.nothingToAdd], ["submitted", true]);
  assert.deepEqual(await itemsOf(h, fixture.assessmentId), [], "NOTHING_TO_ADD_CREATED_ITEMS");
});

/*
 * T-17-32 under concurrency (TS-07): two saves naming the same savedAt, then two submissions, sent together. On SQLite
 * the one connection serialises their transactions, so this proves the serialised outcome (the request-assignment race
 * pattern): exactly one of each pair wins, the other gets the documented 409, one draft is kept and one item set written.
 */
test("two saves with one savedAt and two submissions sent at once are serialised: one wins and the other is told RESPONSE_CHANGED or RESPONSE_ALREADY_SUBMITTED, with one draft kept and one item set (T-17-32)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "RACE");
  const ownRisk = fixture.riskIds[0];
  await openRound(h, fixture.assessmentId);
  const mine = `/api/v1/risk_assessments/${fixture.assessmentId}/my_response`;

  const saves = await h.simultaneousRequests([
    { path: mine, identity: h.identities.riskOwner, init: json("PUT", { expectedSavedAt: null, draft: draftOf(commentOn(ownRisk, "The first tab's words.")) }) },
    { path: mine, identity: h.identities.riskOwner, init: json("PUT", { expectedSavedAt: null, draft: draftOf(commentOn(ownRisk, "The second tab's words.")) }) },
  ]);
  assert.deepEqual(saves.map((response) => response.status).sort(), [200, 409], "SAVE_RACE_STATUSES");
  const [savedWinner, savedLoser] = saves[0].status === 200 ? [saves[0], saves[1]] : [saves[1], saves[0]];
  assert.equal((await refusal(savedLoser, 409)).reason, "RESPONSE_CHANGED", "SAVE_RACE_REASON");
  const won = await ok(savedWinner);
  const stored = await ok(await readMine(h, h.identities.riskOwner, fixture.assessmentId));
  assert.deepEqual([stored.draft, stored.savedAt], [won.draft, won.savedAt], "SAVE_RACE_KEPT_THE_LOSERS_DRAFT");
  assert.equal((await responsesOf(h, fixture.assessmentId)).filter((response) => response.responder === h.users.riskOwner).length, 1, "SAVE_RACE_RESPONSE_COUNT");

  const submits = await h.simultaneousRequests([
    { path: `${mine}/submit`, identity: h.identities.riskOwner, init: json("POST", { expectedSavedAt: won.savedAt }) },
    { path: `${mine}/submit`, identity: h.identities.riskOwner, init: json("POST", { expectedSavedAt: won.savedAt }) },
  ]);
  assert.deepEqual(submits.map((response) => response.status).sort(), [200, 409], "SUBMIT_RACE_STATUSES");
  const submitLoser = submits[0].status === 200 ? submits[1] : submits[0];
  assert.equal((await refusal(submitLoser, 409)).reason, "RESPONSE_ALREADY_SUBMITTED", "SUBMIT_RACE_REASON");
  const items = await itemsOf(h, fixture.assessmentId);
  assert.deepEqual(items.map((item) => [item.kind, item.position, item.risk]), [["comment", 1, ownRisk]], "SUBMIT_RACE_ITEMS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Who responds where, and everyone else refused (D-16, D-24, D-32, D-37)
 * ------------------------------------------------------------------------------------------------------------------- */

const draftOf = (...risks: unknown[]) => ({ schemaVersion: 1, nothingToAdd: false, risks });
const commentOn = (riskId: string, comment = "Our controls are described below.") => ({ riskId, controls: [], comment });

test("the risk owner responds only on their own Risk and Jane on any active Risk; unknown, foreign or withdrawn Risks and ineligible owners refuse the whole save; with no round open nothing saves (D-16, D-32)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "PERMIT");
  const [ownRisk, janeRisk] = fixture.riskIds;
  const foreign = (await h.seedParticipantFixtures()).risks.requestor;
  await openRound(h, fixture.assessmentId);

  const before = await persistence(h, fixture);
  const owner = (draft: unknown) => saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft });
  // Jane's Risk is readable to the risk owner, but not theirs to respond on.
  assert.equal((await refusal(await owner(draftOf(commentOn(janeRisk))), 403)).reason, "RESPONSE_NOT_PERMITTED");
  assert.equal((await refusal(await owner(draftOf(commentOn(ownRisk), commentOn(janeRisk))), 403)).reason, "RESPONSE_NOT_PERMITTED");
  // An unknown Risk, or another assessment's, is the missing Risk for the whole save.
  for (const riskId of ["no-such-risk", foreign]) {
    const missing = await refusal(await owner(draftOf(commentOn(ownRisk), commentOn(riskId))), 404);
    assert.equal(missing.reason, undefined, riskId);
  }
  // A control owner who is not an eligible person (the service identity, an inactive user) and a proposed owner who is
  // the request's assigned analyst are refused.
  for (const ownerId of [h.users.serviceAnalystAgent, h.users.inactiveAnalyst]) {
    const draft = draftOf({ riskId: ownRisk, controls: [{ key: "c1", title: "Signed files", status: "Existing", ownerId }] });
    assert.equal((await refusal(await owner(draft), 409)).reason, "OWNER_NOT_ELIGIBLE", ownerId);
  }
  const assignee = draftOf({ riskId: ownRisk, controls: [], proposedOwner: { ownerId: h.users.analyst, reason: "Bob knows it best." } });
  assert.equal((await refusal(await owner(assignee), 409)).reason, "OWNER_IS_ASSIGNED_ANALYST");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_SAVE_WROTE");

  // Jane, the Requestor, saves on every active Risk.
  const everywhere = draftOf(...fixture.riskIds.map((riskId) => commentOn(riskId)));
  const saved = await ok(await saveMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: null, draft: everywhere }));
  assert.deepEqual(saved.draft, everywhere);

  // A Risk withdrawn since (written directly: the guard refuses a withdrawal while the round is open) is the missing Risk
  // for a save and for a submission that still names it.
  await h.updateFixtureDocument(RISK_UID, janeRisk, { withdrawnAt: new Date().toISOString(), withdrawnBy: h.users.analyst, withdrawalReason: "Duplicate of another Risk." });
  const withdrawn = await persistence(h, fixture);
  assert.equal((await refusal(await saveMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: saved.savedAt, draft: everywhere }), 404)).reason, undefined);
  assert.equal((await refusal(await submitMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: saved.savedAt }), 404)).reason, undefined);
  assert.deepEqual(await persistence(h, fixture), withdrawn, "A_SAVE_ON_A_WITHDRAWN_RISK_WROTE");
  assert.ok(!(await ok(await readMine(h, h.identities.owner, fixture.assessmentId)) as { permittedRiskIds: string[] }).permittedRiskIds.includes(janeRisk), "WITHDRAWN_RISK_STILL_PERMITTED");

  // Once the round closes, nobody saves or submits.
  await closeRound(h, fixture.assessmentId, 1);
  const closed = await persistence(h, fixture);
  assert.equal((await refusal(await owner(draftOf(commentOn(ownRisk))), 409)).reason, "RESPONSE_ROUND_NOT_OPEN");
  assert.equal((await refusal(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null }), 409)).reason, "RESPONSE_ROUND_NOT_OPEN");
  assert.deepEqual(await persistence(h, fixture), closed, "A_SAVE_AFTER_CLOSE_WROTE");
  // The read still shows the risk owner's response, closed without a submission.
  const after = await ok(await readMine(h, h.identities.riskOwner, fixture.assessmentId));
  assert.equal(after.status, "not-submitted");
  assert.ok(typeof (after.round as Json).closedAt === "string", "CLOSED_ROUND_NOT_SHOWN");
});

type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
type MountedRouter = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[] } }> };

/* The authorization policy configuration of a mounted assessment route, as Strapi registered it. */
function mountedPolicyConfig(h: Harness, method: string, routePath: string): Promise<PolicyConfig> {
  return h.withBackendFixture(async (backend) => {
    const routers = (backend as unknown as { apis: Record<string, { routes: Record<string, MountedRouter> }> }).apis["csrm-assessment"]?.routes ?? {};
    const route = Object.values(routers).flatMap((router) => router.routes).find((candidate) => candidate.method === method && candidate.path === routePath);
    assert.ok(route, `ROUTE_MISSING_${method}_${routePath}`);
    const policy = route.config?.policies?.find((entry) => typeof entry === "object" && entry !== null && (entry as { name?: string }).name === "global::csrm-authorization");
    assert.ok(policy, `ROUTE_POLICY_MISSING_${method}_${routePath}`);
    return (policy as { config: PolicyConfig }).config;
  });
}

/*
 * Strapi answers a policy refusal over HTTP with its generic body, so the exact sentence is read by running the route's
 * own policy configuration through the mounted policy, against this database's grants (the people search's pattern).
 * Null when the policy admits the caller.
 */
async function policyRefusal(h: Harness, config: PolicyConfig, userDocumentId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    let refused: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (message: string) => { refused = message; } },
      config,
      { strapi: backend },
    );
    return allowed ? null : refused ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

function readRounds(h: Harness, identity: string, assessmentId: string): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_rounds`, identity });
}

const RESPONSE_ROUTES: ReadonlyArray<readonly [method: string, routePath: string, operation: string]> = [
  ["GET", "/v1/risk_assessments/:assessmentId/response_rounds", "GET:/api/v1/risk_assessments/{assessmentId}/response_rounds"],
  ["GET", "/v1/risk_assessments/:assessmentId/my_response", "GET:/api/v1/risk_assessments/{assessmentId}/my_response"],
  ["PUT", "/v1/risk_assessments/:assessmentId/my_response", "PUT:/api/v1/risk_assessments/{assessmentId}/my_response"],
  ["POST", "/v1/risk_assessments/:assessmentId/my_response/submit", "POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit"],
];

test("a reader who takes no part gets 404, a human Security Analyst who takes no part 403 NOT_A_PARTICIPANT, the service identity 403 in the responses' sentence, and an analyst named owner responds on their own Risk (D-24, D-32, D-37)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "REFUSE");
  // The second analyst is named owner of the second Risk before the round opens, so they are asked (D-37).
  await h.updateFixtureDocument(RISK_UID, fixture.riskIds[1], { riskOwner: h.users.secondAnalyst });
  await openRound(h, fixture.assessmentId);

  const body = { expectedSavedAt: null, draft: { schemaVersion: 1, nothingToAdd: true, risks: [] } };
  const operations: ReadonlyArray<readonly [string, (identity: string) => Promise<Response>]> = [
    ["READ", (identity) => readMine(h, identity, fixture.assessmentId)],
    ["SAVE", (identity) => saveMine(h, identity, fixture.assessmentId, body)],
    ["SUBMIT", (identity) => submitMine(h, identity, fixture.assessmentId, { expectedSavedAt: null })],
  ];
  const before = await persistence(h, fixture);
  for (const [label, call] of operations) {
    // Another Requestor: the missing record.
    assert.equal((await refusal(await call(h.identities.otherRequestor), 404)).reason, undefined, `OTHER_${label}`);
    // Bob, a human Security Analyst who takes no part, admitted to the route only through the Requestor birthright.
    const bob = await refusal(await call(h.identities.analyst), 403);
    assert.equal(bob.reason, "NOT_A_PARTICIPANT", `ANALYST_${label}`);
    // The service identity: refused by the policy, whatever it holds.
    assert.equal((await call(h.identities.serviceAnalystAgent)).status, 403, `SERVICE_${label}`);
  }
  assert.equal((await readRounds(h, h.identities.otherRequestor, fixture.assessmentId)).status, 404, "OTHER_ROUNDS_READ");
  assert.equal((await readRounds(h, h.identities.serviceAnalystAgent, fixture.assessmentId)).status, 403, "SERVICE_ROUNDS_READ");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_CALLER_WROTE");

  // The service identity's refusal, read through each route's own policy: the responses' sentence, never another's.
  for (const [method, routePath, operation] of RESPONSE_ROUTES) {
    const config = await mountedPolicyConfig(h, method, routePath);
    assert.equal(config.operation, operation, `POLICY_OPERATION_${method}_${routePath}`);
    const message = await policyRefusal(h, config, h.users.serviceAnalystAgent);
    assert.equal(message, RESPONSES_REFUSED_TO_AUTOMATION, `${method}_${routePath}`);
    assert.doesNotMatch(String(message), /export|notification|search/i, `RESPONSE_REFUSAL_IN_ANOTHER_FAMILYS_SENTENCE_${method}_${routePath}`);
    for (const user of [h.users.owner, h.users.riskOwner, h.users.analyst]) {
      assert.equal(await policyRefusal(h, config, user), null, `POLICY_REFUSED_${user}_${method}_${routePath}`);
    }
  }

  // The second analyst, a participant as a named owner, reads and saves their own response on their own Risk.
  const second = await ok(await readMine(h, h.identities.secondAnalyst, fixture.assessmentId));
  assert.deepEqual([second.status, second.permittedRiskIds], ["requested", [fixture.riskIds[1]]]);
  const draft = draftOf(commentOn(fixture.riskIds[1], "I own this one now."));
  const saved = await ok(await saveMine(h, h.identities.secondAnalyst, fixture.assessmentId, { expectedSavedAt: null, draft }));
  assert.deepEqual([saved.status, saved.draft], ["draft", draft]);
});

/*
 * SC5 at every stage (TS-06): the four response routes give the missing record's 404, the body a fabricated id gets, to a
 * nominated owner before the gate, and to a Requestor who takes no part before the gate, between rounds and after
 * release, and nothing is written. The owner's read once the round opens shows the participation is real.
 */
test("the four response routes answer the missing record's 404 to a nominated owner before the gate and to a Requestor who takes no part between rounds and after release, writing nothing (SC5, D-24)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "STAGES");
  const calls = (assessmentId: string): ReadonlyArray<readonly [string, (identity: string) => Promise<Response>]> => [
    ["ROUNDS", (identity) => readRounds(h, identity, assessmentId)],
    ["READ", (identity) => readMine(h, identity, assessmentId)],
    ["SAVE", (identity) => saveMine(h, identity, assessmentId, { expectedSavedAt: null, draft: draftOf(commentOn(fixture.riskIds[0])) })],
    ["SUBMIT", (identity) => submitMine(h, identity, assessmentId, { expectedSavedAt: null })],
  ];
  const fabricated = calls("missing-assessment-document-id");
  const assertMissing = async (identity: string, stage: string): Promise<void> => {
    const before = await persistence(h, fixture);
    for (const [index, [label, call]] of calls(fixture.assessmentId).entries()) {
      const refused = await call(identity);
      const text = await refused.text();
      assert.equal(refused.status, 404, `${stage}_${label}: ${text}`);
      const missing = await fabricated[index][1](identity);
      assert.equal(missing.status, 404, `${stage}_${label}_MISSING_STATUS`);
      assert.deepEqual(JSON.parse(text), await missing.json(), `${stage}_${label}_NOT_THE_MISSING_RECORDS_BODY`);
    }
    assert.deepEqual(await persistence(h, fixture), before, `${stage}_WROTE`);
  };

  // Before the gate: the risk owner is already the named owner of the first Risk and reads nothing; nor does Maya.
  await assertMissing(h.identities.riskOwner, "OWNER_BEFORE_GATE");
  await assertMissing(h.identities.otherRequestor, "OTHER_BEFORE_GATE");
  await openRound(h, fixture.assessmentId);
  assert.equal((await readMine(h, h.identities.riskOwner, fixture.assessmentId)).status, 200, "THE_OWNER_IS_NOT_A_PARTICIPANT_ONCE_SHARED");

  // Between rounds, and once released, Maya still reads nothing.
  await closeRound(h, fixture.assessmentId, 1);
  await assertMissing(h.identities.otherRequestor, "OTHER_BETWEEN_ROUNDS");
  // Phase 17.1 (17.1-10): released and closed through review, submission and each owner's decision.
  for (const riskId of fixture.riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { treatmentPlan: "Accept the residual risk within appetite." });
  await releaseThroughAcceptance(h, {
    assessmentDocumentId: fixture.assessmentId,
    analyst: h.identities.analyst,
    deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }, { identity: h.identities.owner, documentId: h.users.owner }],
  });
  assert.equal((await h.getRequest(fixture.requestId))?.requestStatus, "closed", "THE_REQUEST_IS_NOT_CLOSED");
  await assertMissing(h.identities.otherRequestor, "OTHER_AFTER_RELEASE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * The rounds read (D-36) and carry-forward (D-34)
 * ------------------------------------------------------------------------------------------------------------------- */

const SUBMITTED_RESPONSE_KEYS = ["documentId", "former", "items", "nothingToAdd", "parts", "responder", "submittedAt"];
const ITEM_VIEW_KEYS = ["controlKey", "controlStatus", "decision", "description", "documentId", "dueDate", "evidence", "kind", "owner", "position", "reason", "riskId", "text", "title"];

async function roundsView(h: Harness, identity: string, assessmentId: string): Promise<Json[]> {
  const view = await ok(await readRounds(h, identity, assessmentId));
  assert.deepEqual(Object.keys(view), ["rounds"], "ROUNDS_VIEW_KEYS");
  return view.rounds as Json[];
}

test("the rounds read shows analysts and participants every round with its submitted responses, attributed, items in order with owner names and no decision yet, and never a draft (D-36)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "ROUNDS");
  const [ownRisk, janeRisk] = fixture.riskIds;
  await openRound(h, fixture.assessmentId);
  const janeDraft = draftOf({
    riskId: janeRisk,
    controls: [{ key: "c1", title: "Payroll file signing", status: "Existing", ownerId: h.users.riskOwner, evidence: "Signing log reviewed monthly." }],
    proposedOwner: { ownerId: h.users.riskOwner, reason: "Riley runs the payroll files." },
    comment: "Happy to walk through it.",
  });
  const saved = await ok(await saveMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: null, draft: janeDraft }));
  const submitted = await ok(await submitMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: saved.savedAt }));
  // The risk owner keeps a draft: nobody but them ever reads it.
  await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: draftOf(commentOn(ownRisk, "Private draft words")) }));

  for (const identity of [h.identities.analyst, h.identities.riskOwner, h.identities.owner]) {
    const rounds = await roundsView(h, identity, fixture.assessmentId);
    assert.equal(rounds.length, 1, `ROUND_COUNT_${identity}`);
    assert.deepEqual(Object.keys(rounds[0]).sort(), ["responses", "round"], `ROUND_VIEW_KEYS_${identity}`);
    const round = rounds[0].round as Json;
    assert.deepEqual([round.number, round.askedCount, round.submittedCount, round.closedAt], [1, 2, 1, null], `ROUND_FACTS_${identity}`);
    const responses = rounds[0].responses as Json[];
    assert.equal(responses.length, 1, `ONLY_SUBMITTED_RESPONSES_${identity}`);
    const [jane] = responses;
    assert.deepEqual(Object.keys(jane).sort(), SUBMITTED_RESPONSE_KEYS, `SUBMITTED_RESPONSE_KEYS_${identity}`);
    assert.deepEqual(jane.responder, { documentId: h.users.owner, displayName: "Jane Doe" });
    assert.deepEqual([jane.parts, jane.former, jane.submittedAt, jane.nothingToAdd], [["requestor", "risk-owner"], false, submitted.submittedAt, false]);
    const items = jane.items as Json[];
    for (const item of items) assert.deepEqual(Object.keys(item).sort(), ITEM_VIEW_KEYS, `ITEM_VIEW_KEYS_${identity}`);
    assert.deepEqual(items.map((item) => [item.kind, item.position, item.riskId, item.decision]), [
      ["proposed-control", 1, janeRisk, null], ["proposed-owner", 2, janeRisk, null], ["comment", 3, janeRisk, null],
    ], `ITEM_ORDER_${identity}`);
    const riley = { documentId: h.users.riskOwner, displayName: "Risk Owner" };
    assert.deepEqual(items[0], { ...items[0], controlKey: "c1", title: "Payroll file signing", description: null, controlStatus: "Existing", owner: riley, dueDate: null, evidence: "Signing log reviewed monthly.", reason: null, text: null });
    assert.deepEqual(items[1], { ...items[1], controlKey: null, title: null, controlStatus: null, owner: riley, reason: "Riley runs the payroll files.", text: null });
    assert.deepEqual(items[2], { ...items[2], owner: null, reason: null, text: "Happy to walk through it." });
    assert.doesNotMatch(JSON.stringify(rounds), /Private draft words/, `A_DRAFT_WAS_DISCLOSED_${identity}`);
  }
  assert.equal((await readRounds(h, h.identities.otherRequestor, fixture.assessmentId)).status, 404, "OTHER_READS_ROUNDS");
});

test("a former participant's submitted response stays, marked former, and participants never receive items on withdrawn Risks (D-36)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "FORMER");
  const [ownRisk, janeRisk] = fixture.riskIds;
  await openRound(h, fixture.assessmentId);
  for (const [identity, riskId] of [[h.identities.riskOwner, ownRisk], [h.identities.owner, janeRisk]] as const) {
    const saved = await ok(await saveMine(h, identity, fixture.assessmentId, { expectedSavedAt: null, draft: draftOf(commentOn(riskId, `Comment on ${riskId}`)) }));
    await ok(await submitMine(h, identity, fixture.assessmentId, { expectedSavedAt: saved.savedAt }));
  }
  await closeRound(h, fixture.assessmentId, 1);
  // The risk owner's Risk is now Jane's, so they take no part any more; Jane's Risk is withdrawn.
  await h.updateFixtureDocument(RISK_UID, ownRisk, { riskOwner: h.users.owner });
  await h.updateFixtureDocument(RISK_UID, janeRisk, { withdrawnAt: new Date().toISOString(), withdrawnBy: h.users.analyst, withdrawalReason: "Merged into another Risk." });

  const byResponder = (rounds: Json[]) => new Map(((rounds[0].responses as Json[]) ?? []).map((response) => [(response.responder as Json).documentId, response]));
  const analyst = byResponder(await roundsView(h, h.identities.analyst, fixture.assessmentId));
  assert.deepEqual([analyst.get(h.users.riskOwner)?.former, analyst.get(h.users.riskOwner)?.parts], [true, ["risk-owner"]], "FORMER_OWNER_NOT_MARKED");
  assert.equal(analyst.get(h.users.owner)?.former, false);
  assert.deepEqual(((analyst.get(h.users.owner)?.items as Json[]) ?? []).map((item) => item.riskId), [janeRisk], "ANALYST_LOST_A_WITHDRAWN_RISK_ITEM");
  const jane = byResponder(await roundsView(h, h.identities.owner, fixture.assessmentId));
  assert.equal(jane.get(h.users.riskOwner)?.former, true, "FORMER_OWNER_NOT_MARKED_FOR_PARTICIPANTS");
  assert.deepEqual(((jane.get(h.users.riskOwner)?.items as Json[]) ?? []).map((item) => item.text), [`Comment on ${ownRisk}`]);
  assert.deepEqual(jane.get(h.users.owner)?.items, [], "A_WITHDRAWN_RISK_ITEM_REACHED_A_PARTICIPANT");
  // The former owner no longer reads the assessment at all.
  assert.equal((await readRounds(h, h.identities.riskOwner, fixture.assessmentId)).status, 404, "FORMER_OWNER_READS_ROUNDS");
});

test("a draft left unsubmitted when round 1 closes seeds the person's round 2 response, without a Risk they no longer own (D-34)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "CARRY");
  const [first, second] = fixture.riskIds;
  // In round 1 the risk owner owns the first two Risks.
  await h.updateFixtureDocument(RISK_UID, second, { riskOwner: h.users.riskOwner });
  await openRound(h, fixture.assessmentId);
  const kept = { riskId: first, controls: [{ key: "c1", title: "Signed payroll files", status: "Planned", ownerId: h.users.riskOwner }] };
  await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: draftOf(kept, commentOn(second, "This one is shared.")) }));
  await closeRound(h, fixture.assessmentId, 1);
  // The second Risk goes back to Jane before round 2.
  await h.updateFixtureDocument(RISK_UID, second, { riskOwner: h.users.owner });
  await openRound(h, fixture.assessmentId);

  const mine = await ok(await readMine(h, h.identities.riskOwner, fixture.assessmentId));
  assert.equal((mine.round as Json).number, 2);
  assert.deepEqual([mine.status, mine.savedAt, mine.carriedFromRound, mine.permittedRiskIds], ["requested", null, 1, [first]]);
  assert.deepEqual(mine.draft, draftOf(kept), "CARRIED_DRAFT");
  const round2 = (await responsesOf(h, fixture.assessmentId)).filter((response) => response.round === 2);
  const stored = new Map(round2.map((response) => [response.responder, response]));
  assert.equal(stored.get(h.users.riskOwner)?.carriedFromRound, 1);
  // Jane left nothing in round 1, so nothing carries for her.
  assert.equal(stored.get(h.users.owner)?.carriedFromRound ?? null, null);
  assert.equal(stored.get(h.users.owner)?.draft ?? null, null);
  // The carried draft saves as the first save of round 2.
  const saved = await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: draftOf(kept) }));
  assert.equal(saved.status, "draft");
});

/* A user's account status, written directly (a person who stops being eligible after a draft named them). */
async function setAccountStatus(h: Harness, userId: string, accountStatus: "active" | "inactive"): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { update: (input: Json) => Promise<unknown> } })
      .documents("api::idambox-user.idambox-user").update({ documentId: userId, data: { accountStatus } });
  });
}

/* The display names of `userIds`, by documentId, read directly. */
async function displayNames(h: Harness, userIds: readonly string[]): Promise<Map<string, string>> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, "api::idambox-user.idambox-user").findMany({
    filters: { documentId: { $in: [...userIds] } }, fields: ["documentId", "displayName"],
  }));
  return new Map(rows.map((row) => [String(row.documentId), String(row.displayName)]));
}

test("MyResponse names each eligible person its draft names, in first-mention order, resolved at each read and never stored, and the request's assigned analyst (amendment items 1 and 2)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "PEOPLE");
  const [first, second] = fixture.riskIds;
  await openRound(h, fixture.assessmentId);

  // Before any save the draft names nobody, and the assigned analyst is Bob.
  const empty = await ok(await readMine(h, h.identities.owner, fixture.assessmentId));
  assert.deepEqual(empty.people, [], "EMPTY_DRAFT_NAMES_PEOPLE");
  assert.equal(empty.assignedAnalystId, h.users.analyst, "ASSIGNED_ANALYST_ID");

  // Jane names the risk owner as a control owner and a second analyst as the proposed risk owner, then herself and the
  // risk owner again on the second Risk: three people, each once, in the order the draft first mentions them.
  const draft = draftOf(
    { riskId: first, controls: [{ key: "c1", title: "Signed payroll files", status: "Existing", ownerId: h.users.riskOwner }], proposedOwner: { ownerId: h.users.secondAnalyst, reason: "Sam runs payroll now." } },
    { riskId: second, controls: [{ key: "c2", title: "Dual approval", status: "Existing", ownerId: h.users.owner }, { key: "c3", title: "Bank file hash", status: "Existing", ownerId: h.users.riskOwner }] },
  );
  const names = await displayNames(h, [h.users.riskOwner, h.users.secondAnalyst, h.users.owner]);
  const person = (id: string) => ({ documentId: id, displayName: names.get(id) });
  const saved = await ok(await saveMine(h, h.identities.owner, fixture.assessmentId, { expectedSavedAt: null, draft }));
  assert.deepEqual(saved.people, [person(h.users.riskOwner), person(h.users.secondAnalyst), person(h.users.owner)], "SAVE_PEOPLE");
  assert.equal(saved.assignedAnalystId, h.users.analyst);
  const read = await ok(await readMine(h, h.identities.owner, fixture.assessmentId));
  assert.deepEqual(read.people, saved.people, "READ_PEOPLE");
  // Never stored: the stored draft is exactly the saved draft.
  const [stored] = (await responsesOf(h, fixture.assessmentId)).filter((response) => response.responder === h.users.owner);
  assert.deepEqual(stored.draft, draft, "PEOPLE_STORED_IN_THE_DRAFT");
  assert.equal("people" in stored, false, "PEOPLE_STORED_ON_THE_RESPONSE");

  // A person no longer eligible is left out at the next read.
  await setAccountStatus(h, h.users.secondAnalyst, "inactive");
  try {
    const later = await ok(await readMine(h, h.identities.owner, fixture.assessmentId));
    assert.deepEqual(later.people, [person(h.users.riskOwner), person(h.users.owner)], "INELIGIBLE_PERSON_NAMED");
  } finally {
    await setAccountStatus(h, h.users.secondAnalyst, "active");
  }

  // `people` and `assignedAnalystId` are not part of the draft envelope: a save body carrying either is refused whole.
  const before = await persistence(h, fixture);
  for (const [label, body] of [
    ["BODY_PEOPLE", { expectedSavedAt: saved.savedAt, draft, people: saved.people }],
    ["DRAFT_PEOPLE", { expectedSavedAt: saved.savedAt, draft: { ...draft, people: saved.people } }],
    ["BODY_ASSIGNED_ANALYST", { expectedSavedAt: saved.savedAt, draft, assignedAnalystId: h.users.analyst }],
  ] as const) {
    assert.equal((await refusal(await saveMine(h, h.identities.owner, fixture.assessmentId, body), 400)).reason, undefined, label);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_PEOPLE_SAVE_WROTE");

  // Nobody holds the request (written directly): the assigned analyst is null.
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: null });
  assert.equal((await ok(await readMine(h, h.identities.owner, fixture.assessmentId))).assignedAnalystId, null, "UNASSIGNED_ANALYST_ID");
});

test("a save or a submission naming a round that is not the open one is refused with RESPONSE_ROUND_NOT_OPEN before the compare-and-set, and writes nothing (amendment item 4)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "ROUND");
  const ownRisk = fixture.riskIds[0];
  await openRound(h, fixture.assessmentId);
  await closeRound(h, fixture.assessmentId, 1);
  await openRound(h, fixture.assessmentId);
  const draft = draftOf(commentOn(ownRisk, "Written on round 1's page."));

  // A page still showing round 1, for a person who never saved there: `expectedSavedAt: null` matches round 2's fresh
  // response, so only the round stops it.
  const before = await persistence(h, fixture);
  const save = await refusal(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber: 1, expectedSavedAt: null, draft }), 409);
  assert.equal(save.reason, "RESPONSE_ROUND_NOT_OPEN", "STALE_ROUND_SAVE");
  const submit = await refusal(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber: 1, expectedSavedAt: null }), 409);
  assert.equal(submit.reason, "RESPONSE_ROUND_NOT_OPEN", "STALE_ROUND_SUBMIT");
  // The round is checked before the compare-and-set: a stale round with a stale savedAt is still the round's refusal.
  const both = await refusal(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber: 1, expectedSavedAt: "2020-01-01T00:00:00.000Z", draft }), 409);
  assert.equal(both.reason, "RESPONSE_ROUND_NOT_OPEN", "ROUND_BEFORE_COMPARE_AND_SET");
  assert.deepEqual(await persistence(h, fixture), before, "A_STALE_ROUND_WROTE");

  // A round number outside 1 to 20, or not an integer, is a malformed body.
  for (const roundNumber of [0, 21, 1.5, "2", null]) {
    assert.equal((await refusal(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber, expectedSavedAt: null, draft }), 400)).reason, undefined, `SAVE_${String(roundNumber)}`);
    assert.equal((await refusal(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber, expectedSavedAt: null }), 400)).reason, undefined, `SUBMIT_${String(roundNumber)}`);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_MALFORMED_ROUND_WROTE");

  // The open round's number saves and submits as now; with no round named, as now too.
  const saved = await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber: 2, expectedSavedAt: null, draft }));
  assert.deepEqual([(saved.round as Json).number, saved.status], [2, "draft"]);
  const resaved = await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: saved.savedAt, draft }));
  const submitted = await ok(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { roundNumber: 2, expectedSavedAt: resaved.savedAt }));
  assert.equal(submitted.status, "submitted");
});

/* Every notification stored about the request, as kind, recipient and read state, oldest first. */
async function notificationsOn(h: Harness, requestId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, "api::csrm-notification.csrm-notification").findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
    limit: 1_000,
  }));
  return rows.map((row) => ({ kind: row.kind, recipient: relationId(row.recipient), read: (row.readAt ?? null) !== null }));
}

/*
 * T-17-35 on the submit path (17-SECURITY.md, Informational): `notify` runs inside the submission's lock transaction, so
 * a failed notification write fails the submission whole. The items, the frozen response and the analyst's
 * response-submitted notification are written together or not at all; the next submission succeeds and tells once.
 */
test("a failed response-submitted notification write fails the submission: no item, no frozen response and no notification survive, and the retry tells the analyst once (T-17-35)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "SUBMIT-ROLLBACK");
  await openRound(h, fixture.assessmentId);
  const saved = await ok(await saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: draftOf(commentOn(fixture.riskIds[0]!)) }));
  const before = await persistence(h, fixture);
  const notificationsBefore = await notificationsOn(h, fixture.requestId);

  const failed = await h.withDocumentWriteFailure("api::csrm-notification.csrm-notification", "create", 1,
    () => submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: saved.savedAt }));
  assert.equal(failed.status, 500, `SUBMIT_SURVIVED_A_FAILED_NOTIFICATION_${failed.status}`);
  assert.doesNotMatch(await failed.text(), /infrastructure detail/, "FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, fixture), before, "A_FAILED_NOTIFICATION_LEFT_A_SUBMISSION_WRITE");
  assert.deepEqual(await notificationsOn(h, fixture.requestId), notificationsBefore, "A_FAILED_SUBMISSION_LEFT_A_NOTIFICATION");

  const submitted = await ok(await submitMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: saved.savedAt }));
  assert.equal(submitted.status, "submitted", "RETRY_NOT_SUBMITTED");
  assert.equal((await itemsOf(h, fixture.assessmentId)).length, 1, "RETRY_NOT_ONE_ITEM");
  const told = (await notificationsOn(h, fixture.requestId)).filter((row) => row.kind === "response-submitted");
  assert.deepEqual(told, [{ kind: "response-submitted", recipient: h.users.analyst, read: false }], "RETRY_NOT_TOLD_ONCE");
});

/*
 * Phase 17.1 (17.1-PLAN-CHECK iteration 2, new decision 17; 17.1-07): a participant's own response is saved under the
 * request lock then the assessment's; an assessment moved to another request between the readable read and the one
 * under the locks is a stale view, 409 ASSESSMENT_CHANGED, reached through the API, and nothing is written.
 */
test("saving one's own response while the assessment moves to another request under the lock is 409 ASSESSMENT_CHANGED, with nothing written (decision 17)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "MOVED");
  await openRound(h, fixture.assessmentId);
  sequence += 1;
  const elsewhere = await h.createAssessmentRequestFixture({ requestor: "owner", requestNumber: `REQ-RESPONSE-MOVED-${sequence}`, title: "Moved response", requestStatus: "under-review" });
  const before = await persistence(h, fixture);
  const save = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere },
    () => saveMine(h, h.identities.riskOwner, fixture.assessmentId, { expectedSavedAt: null, draft: draftOf(commentOn(fixture.riskIds[0], "Saved while the assessment moved.")) }));
  assert.equal(save.moved, true, "THE_SAVE_WAS_NOT_MOVED");
  assert.equal((await refusal(save.result, 409)).reason, "ASSESSMENT_CHANGED");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_SAVE_WROTE");
});
