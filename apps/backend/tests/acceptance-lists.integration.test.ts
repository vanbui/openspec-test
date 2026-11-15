import assert from "node:assert/strict";
import test, { after } from "node:test";

import { countMyRiskAssessments, parseMyRiskAssessmentFilters } from "../src/api/csrm-assessment/services/assessment-participation-repository";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 on a mounted Strapi (D-45, D-49, D-50; UI-D13, UI-D14; 17.1-UI-SPEC §11.1 to §11.3; 17.1-PLAN-CHECK
 * iteration 2, B4): every list says whose turn it is while an acceptance round is open. "My risk assessments" gains the
 * executive approver's part, the awaiting-acceptance stage, the viewer's pending decide and approve counts and the closed
 * awaiting filter (me unchanged, decision and any added), with every count equal to its list; the analyst list gains
 * filters[peer]=me, on the list and its export, and the caption fact readyToReleaseAndClose. Jane Doe is the Requestor,
 * the risk owner and the executive approver are the harness's, Bob Doe the assigned Security Analyst, the second
 * Security Analyst the one asked to approve, and Maya the other Requestor, who takes part in nothing here.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const USER_UID = "api::idambox-user.idambox-user";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Rating = "Moderate" | "High" | "Critical";
type Reply = { status: number; data: unknown; text: string };
type ListPage = { status: number; rows: Json[]; total: number | null };

/* The residual fields that give each rating. */
const RESIDUAL: Readonly<Record<Rating, Json>> = {
  Moderate: { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
  High: { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" },
  Critical: { residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical" },
};

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: unknown } | null;
  return { status: response.status, data: parsed?.data ?? null, text };
}

async function ok(h: Harness, identity: string, method: string, path: string, body: unknown, status: number, label: string): Promise<Json> {
  const reply = await send(h, identity, method, path, body);
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
  return (reply.data ?? {}) as Json;
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;

async function myList(h: Harness, identity: string, query = ""): Promise<ListPage> {
  const response = await h.request({ path: `/api/v1/my_risk_assessments?pageSize=100${query ? `&${query}` : ""}`, identity });
  const body = await response.json() as { data?: unknown; meta?: { pagination?: { total?: unknown } } };
  return {
    status: response.status,
    rows: Array.isArray(body.data) ? body.data as Json[] : [],
    total: typeof body.meta?.pagination?.total === "number" ? body.meta.pagination.total : null,
  };
}

async function analystList(h: Harness, identity: string, query: string): Promise<ListPage> {
  const response = await h.request({ path: `/api/v1/risk_assessments?pageSize=100&${query}`, identity });
  const body = await response.json() as { data?: unknown; meta?: { pagination?: { total?: unknown } } };
  return {
    status: response.status,
    rows: Array.isArray(body.data) ? body.data as Json[] : [],
    total: typeof body.meta?.pagination?.total === "number" ? body.meta.pagination.total : null,
  };
}

const rowOf = (page: ListPage, assessmentId: string): Json | undefined => page.rows.find((row) => row.documentId === assessmentId);
const listed = (page: ListPage, assessmentId: string): boolean => rowOf(page, assessmentId) !== undefined;

let sequence = 0;

type RiskSpec = { owner: string; rating: Rating; approver?: string };
type Fixture = { requestId: string; assessmentId: string; assessmentNumber: string; riskIds: string[] };

/*
 * An assessment of its own on Jane's request, assigned to Bob, in review and reviewed by him, with one active risk per
 * spec (each with a Treat recommendation), submitted through "Submit final assessment" when `submit`.
 */
async function fixture(h: Harness, specs: readonly RiskSpec[], options: { submit: boolean }): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const assessmentNumber = `ASM-2026-ACL${number}`;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-ACL-${number}`, title: `Acceptance lists request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: `Acceptance lists summary ${number}`, overallRating: "Moderate", overallRiskRationale: "Within appetite",
    reviewedBy: h.users.analyst, reviewedAt: new Date(Date.now() - 60_000).toISOString(),
  });
  const riskIds: string[] = [];
  for (const [index, spec] of specs.entries()) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-ACL-${number}-${index + 1}`, riskStatement: `Acceptance lists risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      ...RESIDUAL[spec.rating],
      riskOwner: spec.owner, treatmentAction: "Treat", treatmentPlan: "Apply the recommended treatment.",
      ...(spec.approver === undefined ? {} : { executiveApprover: spec.approver }),
    }));
  }
  if (options.submit) await ok(h, h.identities.analyst, "POST", `${base(assessmentId)}/acceptance_rounds`, {}, 201, "SUBMIT");
  return { requestId, assessmentId, assessmentNumber, riskIds };
}

/* The viewer's act waiting on one risk, as their participant risk list serves it (viewerActs). */
async function pendingAct(h: Harness, identity: string, assessmentId: string, riskId: string): Promise<Json> {
  const risks = await ok(h, identity, "GET", `${base(assessmentId)}/risks`, undefined, 200, "PARTICIPANT_RISKS") as unknown as Json[];
  const risk = risks.find((candidate) => candidate.documentId === riskId);
  assert.ok(risk, `RISK_NOT_LISTED_${riskId}`);
  const act = (Array.isArray(risk.viewerActs) ? risk.viewerActs as Json[] : []).find((candidate) => candidate.allowed === true && candidate.pending === true);
  assert.ok(act, `NO_PENDING_ACT_${riskId}`);
  return act;
}

async function accept(h: Harness, identity: string, assessmentId: string, riskIds: readonly string[]): Promise<void> {
  const items = riskIds.map((riskId) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it." }));
  await ok(h, identity, "POST", `${base(assessmentId)}/risk_decisions`, { items }, 200, "DECIDE");
}

async function approve(h: Harness, identity: string, assessmentId: string, riskId: string): Promise<void> {
  const act = await pendingAct(h, identity, assessmentId, riskId);
  assert.equal(act.act, "approve", "NOT_AN_APPROVAL");
  await ok(h, identity, "POST", `${base(assessmentId)}/risk_decisions`, { items: [{ riskId, roundNumber: 1, act: "approve", approvesDecisionId: act.approvesDecisionId }] }, 200, "APPROVE");
}

/* The viewer as the repository reads them: their documentId and numeric row id. */
async function viewerOf(h: Harness, documentId: string): Promise<{ documentId: string; rowId: number }> {
  return h.withBackendFixture(async (backend) => {
    const user = await (backend.documents as unknown as (uid: string) => { findOne: (query: Json) => Promise<Json | null> })(USER_UID).findOne({ documentId, fields: ["documentId"] });
    assert.ok(user && typeof user.id === "number", `VIEWER_ROW_MISSING_${documentId}`);
    return { documentId, rowId: user.id };
  });
}

/* countMyRiskAssessments({ awaiting: "any" }), the sidebar figure (UI-D13), equals the filtered list's total. */
async function assertAnyCountEqualsList(h: Harness, label: string, identity: string, documentId: string): Promise<void> {
  const viewer = await viewerOf(h, documentId);
  const filters = parseMyRiskAssessmentFilters({ filters: { awaiting: "any" } }, { paged: false }).filters;
  const count = await h.withBackendFixture((backend) => countMyRiskAssessments(backend, { viewer, filters }));
  const list = await myList(h, identity, "filters[awaiting]=any");
  assert.equal(list.status, 200, `${label}_ANY_LIST`);
  assert.equal(count, list.total, `${label}_ANY_COUNT_IS_NOT_THE_LIST`);
  assert.equal(list.total, list.rows.length, `${label}_ANY_TOTAL_IS_NOT_ITS_ROWS`);
  for (const query of ["filters[awaiting]=decision", "filters[awaiting]=me", "filters[part]=executive-approver", "filters[stage]=awaiting-acceptance"]) {
    const page = await myList(h, identity, query);
    assert.equal(page.status, 200, `${label}_${query}`);
    assert.equal(page.total, page.rows.length, `${label}_${query}_TOTAL_IS_NOT_ITS_ROWS`);
  }
}

test("an open acceptance round lists each decider's acts in My risk assessments, with the part, the stage, the counts and the filters equal to the lists (D-50; UI-D13; B4)", async () => {
  const h = await harnessPromise;
  const { owner, riskOwner, executiveApprover } = h.users;
  const ids = h.identities;
  // Two risks for the risk owner (one High, approved by the executive approver once decided) and one for Jane.
  const f = await fixture(h, [
    { owner: riskOwner, rating: "Moderate" },
    { owner: riskOwner, rating: "High", approver: executiveApprover },
    { owner, rating: "Moderate" },
  ], { submit: true });
  const [ownerModerate, ownerHigh, janeRisk] = f.riskIds;

  // Round 1 is open: the risk owner decides two risks, Jane one, and the executive approver waits on the owner.
  const ownerRow = rowOf(await myList(h, ids.riskOwner), f.assessmentId);
  assert.ok(ownerRow, "OWNER_MISSES_THE_ASSESSMENT");
  assert.deepEqual([ownerRow.parts, ownerRow.stage, ownerRow.pendingDecideCount, ownerRow.pendingApproveCount], [["risk-owner"], "awaiting-acceptance", 2, 0], "OWNER_ROW_BEFORE_DECIDING");
  const janeRow = rowOf(await myList(h, ids.owner), f.assessmentId);
  assert.ok(janeRow, "JANE_MISSES_THE_ASSESSMENT");
  assert.deepEqual([janeRow.parts, janeRow.stage, janeRow.pendingDecideCount, janeRow.pendingApproveCount], [["requestor", "risk-owner"], "awaiting-acceptance", 1, 0], "JANE_ROW");
  const approverRow = rowOf(await myList(h, ids.executiveApprover), f.assessmentId);
  assert.ok(approverRow, "APPROVER_MISSES_THE_ASSESSMENT");
  assert.deepEqual([approverRow.parts, approverRow.stage, approverRow.pendingDecideCount, approverRow.pendingApproveCount], [["executive-approver"], "awaiting-acceptance", 0, 0], "APPROVER_ROW_BEFORE_THE_OWNER");
  assert.ok(listed(await myList(h, ids.riskOwner, "filters[awaiting]=decision"), f.assessmentId), "OWNER_DECISION_FILTER_MISSES_IT");
  assert.ok(listed(await myList(h, ids.riskOwner, "filters[stage]=awaiting-acceptance"), f.assessmentId), "OWNER_STAGE_FILTER_MISSES_IT");
  assert.equal(listed(await myList(h, ids.riskOwner, "filters[stage]=with-security-analyst"), f.assessmentId), false, "OWNER_WITH_ANALYST_FILTER_LISTS_IT");
  assert.equal(listed(await myList(h, ids.executiveApprover, "filters[awaiting]=decision"), f.assessmentId), false, "APPROVER_DECISION_FILTER_LISTS_IT_EARLY");
  assert.ok(listed(await myList(h, ids.executiveApprover, "filters[part]=executive-approver"), f.assessmentId), "APPROVER_PART_FILTER_MISSES_IT");
  assert.equal(listed(await myList(h, ids.riskOwner, "filters[part]=executive-approver"), f.assessmentId), false, "OWNER_APPROVER_PART_LISTS_IT");
  for (const [label, identity, documentId] of [["JANE", ids.owner, owner], ["OWNER", ids.riskOwner, riskOwner], ["APPROVER", ids.executiveApprover, executiveApprover]] as const) {
    await assertAnyCountEqualsList(h, `${label}_OPEN`, identity, documentId);
  }

  // The risk owner decides both: their item reads none waiting, and the executive approver's one approval waits.
  await accept(h, ids.riskOwner, f.assessmentId, [ownerModerate, ownerHigh]);
  const decided = rowOf(await myList(h, ids.riskOwner), f.assessmentId);
  assert.deepEqual([decided?.pendingDecideCount, decided?.pendingApproveCount], [0, 0], "OWNER_ROW_AFTER_DECIDING");
  assert.equal(listed(await myList(h, ids.riskOwner, "filters[awaiting]=decision"), f.assessmentId), false, "OWNER_DECISION_FILTER_STILL_LISTS_IT");
  assert.equal(listed(await myList(h, ids.riskOwner, "filters[awaiting]=any"), f.assessmentId), false, "OWNER_ANY_FILTER_STILL_LISTS_IT");
  const approving = rowOf(await myList(h, ids.executiveApprover), f.assessmentId);
  assert.deepEqual([approving?.parts, approving?.stage, approving?.pendingDecideCount, approving?.pendingApproveCount], [["executive-approver"], "awaiting-acceptance", 0, 1], "APPROVER_ROW_AFTER_THE_OWNER");
  const both = await myList(h, ids.executiveApprover, "filters[part]=executive-approver&filters[awaiting]=decision");
  assert.ok(listed(both, f.assessmentId), "APPROVER_PART_AND_DECISION_FILTERS_MISS_IT");
  for (const [label, identity, documentId] of [["JANE", ids.owner, owner], ["OWNER", ids.riskOwner, riskOwner], ["APPROVER", ids.executiveApprover, executiveApprover]] as const) {
    await assertAnyCountEqualsList(h, `${label}_DECIDING`, identity, documentId);
  }

  // Not yet ready on the analyst list; once Jane decides and the approver approves, every risk is decided.
  assert.equal(rowOf(await analystList(h, ids.analyst, `q=${f.assessmentNumber}`), f.assessmentId)?.readyToReleaseAndClose, false, "READY_TOO_EARLY");
  await accept(h, ids.owner, f.assessmentId, [janeRisk]);
  await approve(h, ids.executiveApprover, f.assessmentId, ownerHigh);
  const ready = rowOf(await analystList(h, ids.analyst, `q=${f.assessmentNumber}`), f.assessmentId);
  assert.deepEqual([ready?.stage, ready?.readyToReleaseAndClose], ["awaiting-acceptance", true], "READY_TO_RELEASE_AND_CLOSE");
  for (const identity of [ids.owner, ids.riskOwner, ids.executiveApprover]) {
    assert.equal(listed(await myList(h, identity, "filters[awaiting]=any"), f.assessmentId), false, `NOTHING_WAITS_${identity}`);
  }

  // Maya takes part in nothing here: her list, its filters, its count and her rating summary never hold it.
  for (const query of ["", "filters[awaiting]=any", "filters[awaiting]=decision", "filters[part]=executive-approver", "filters[stage]=awaiting-acceptance"]) {
    const maya = await myList(h, ids.otherRequestor, query);
    assert.equal(maya.status, 200, `MAYA_${query}`);
    assert.equal(listed(maya, f.assessmentId), false, `MAYA_LISTS_IT_${query}`);
    assert.equal(maya.total, maya.rows.length, `MAYA_TOTAL_${query}`);
  }
  await assertAnyCountEqualsList(h, "MAYA", ids.otherRequestor, h.users.otherRequestor);
  const mayaSummary = await h.request({ path: "/api/v1/my_risk_assessments/rating_summary", identity: ids.otherRequestor });
  assert.equal(mayaSummary.status, 200, "MAYA_RATING_SUMMARY");
  const mayaReleased = (await myList(h, ids.otherRequestor)).rows.filter((row) => row.stage === "released").length;
  assert.equal((await mayaSummary.json() as { data: { total: number } }).data.total, mayaReleased, "MAYA_RATING_SUMMARY_COUNTS_ANOTHER");

  // Release and close: nothing waits on anybody, and the closed request still lists for Jane and the risk owner.
  const detail = await ok(h, ids.analyst, "GET", base(f.assessmentId), undefined, 200, "ANALYST_DETAIL");
  const round = detail.acceptanceRound as Json;
  await ok(h, ids.analyst, "POST", `${base(f.assessmentId)}/release`, { roundNumber: (round.current as Json).number, lastDecisionId: round.lastDecisionId }, 200, "RELEASE_AND_CLOSE");
  for (const [label, identity] of [["JANE", ids.owner], ["OWNER", ids.riskOwner]] as const) {
    const row = rowOf(await myList(h, identity), f.assessmentId);
    assert.ok(row, `${label}_LOSES_THE_CLOSED_REQUEST`);
    assert.notEqual(row.stage, "awaiting-acceptance", `${label}_CLOSED_STILL_AWAITING_ACCEPTANCE`);
    assert.deepEqual([row.pendingDecideCount, row.pendingApproveCount], [0, 0], `${label}_CLOSED_COUNTS`);
    assert.equal(listed(await myList(h, identity, "filters[awaiting]=any"), f.assessmentId), false, `${label}_CLOSED_WAITS`);
    /*
     * The released half is Phase 19's one released predicate (released-assessment-read.ts), which 17.1-12 widens to a
     * closed request in its three twins together (D-45). Until then a closed request is not in the released half, so
     * its stage is not yet released, the released filter leaves it out and the rating summary does not count it;
     * 17.1-12 flips these three.
     */
    assert.equal(row.stage, "with-security-analyst", `${label}_CLOSED_STAGE_UNTIL_17_1_12`);
    assert.equal(listed(await myList(h, identity, "filters[stage]=released"), f.assessmentId), false, `${label}_CLOSED_RELEASED_UNTIL_17_1_12`);
  }
});

test("filters[awaiting]=me keeps its meaning, the viewer's awaited response, beside decision and any, and any other value is a 400 (B4)", async () => {
  const h = await harnessPromise;
  const ids = h.identities;
  const at = (minute: number) => `2026-11-08T06:${String(minute).padStart(2, "0")}:00.000Z`;
  // A response round is open and Jane's response is requested; the risk owner's is submitted.
  const responding = await fixture(h, [{ owner: h.users.riskOwner, rating: "Moderate" }], { submit: false });
  await h.updateFixtureDocument(ASSESSMENT_UID, responding.assessmentId, { sharedWithParticipantsAt: at(1), sharedWithParticipantsBy: h.users.analyst });
  const roundId = await h.createFixtureDocument("api::csrm-assessment-round.csrm-assessment-round", {
    assessment: responding.assessmentId, kind: "response", number: 1, openedAt: at(1), openedBy: h.users.analyst,
  });
  for (const [responder, status] of [[h.users.owner, "requested"], [h.users.riskOwner, "submitted"]] as const) {
    await h.createFixtureDocument("api::csrm-round-response.csrm-round-response", {
      round: roundId, assessment: responding.assessmentId, responder, status, ...(status === "submitted" ? { submittedAt: at(3) } : {}),
    });
  }
  // An acceptance round is open and Jane has a risk to decide.
  const deciding = await fixture(h, [{ owner: h.users.owner, rating: "Moderate" }], { submit: true });

  const me = await myList(h, ids.owner, "filters[awaiting]=me");
  assert.ok(listed(me, responding.assessmentId), "ME_MISSES_THE_AWAITED_RESPONSE");
  assert.equal(listed(me, deciding.assessmentId), false, "ME_LISTS_A_DECISION");
  assert.equal(me.total, me.rows.length, "ME_TOTAL");
  const decision = await myList(h, ids.owner, "filters[awaiting]=decision");
  assert.ok(listed(decision, deciding.assessmentId), "DECISION_MISSES_THE_DECISION");
  assert.equal(listed(decision, responding.assessmentId), false, "DECISION_LISTS_A_RESPONSE");
  const any = await myList(h, ids.owner, "filters[awaiting]=any");
  assert.ok(listed(any, responding.assessmentId) && listed(any, deciding.assessmentId), "ANY_MISSES_ONE");
  assert.equal(any.total, any.rows.length, "ANY_TOTAL");
  assert.equal(listed(await myList(h, ids.riskOwner, "filters[awaiting]=me"), responding.assessmentId), false, "A_SUBMITTED_RESPONSE_AWAITED");
  assert.deepEqual([rowOf(me, responding.assessmentId)?.stage, rowOf(decision, deciding.assessmentId)?.stage], ["released-for-response", "awaiting-acceptance"], "STAGES");
  await assertAnyCountEqualsList(h, "JANE_BOTH", ids.owner, h.users.owner);

  // The export takes the same values.
  const exported = await h.request({ path: "/api/v1/my_risk_assessments/export?format=csv&filters[awaiting]=decision", identity: ids.owner });
  assert.equal(exported.status, 200, `MY_EXPORT_DECISION: ${await exported.clone().text()}`);
  const text = await exported.text();
  assert.ok(text.includes(deciding.assessmentNumber), "MY_EXPORT_MISSES_THE_DECISION");
  assert.equal(text.includes(responding.assessmentNumber), false, "MY_EXPORT_LISTS_A_RESPONSE");

  for (const query of ["filters[awaiting]=everyone", "filters[awaiting]=Decision", "filters[awaiting]=me&filters[awaiting]=decision", "filters[awaiting][$in]=me", "filters[peer]=me"]) {
    for (const path of ["/api/v1/my_risk_assessments", "/api/v1/my_risk_assessments/export?format=csv"]) {
      const refused = await h.request({ path: `${path}${path.includes("?") ? "&" : "?"}${query}`, identity: ids.owner });
      assert.equal(refused.status, 400, `MY_FILTER_NOT_REFUSED_${path}_${query}`);
    }
  }
});

test("the second Security Analyst asked to approve finds the assessment with filters[peer]=me on the list and its export, and loses it once they approve (UI-D14)", async () => {
  const h = await harnessPromise;
  const ids = h.identities;
  // A Critical risk needs a peer approval before submission (decision 17's default policy).
  const f = await fixture(h, [{ owner: h.users.riskOwner, rating: "Critical", approver: h.users.executiveApprover }], { submit: false });
  const scope = `q=${f.assessmentNumber}`;
  assert.equal(listed(await analystList(h, ids.secondAnalyst, `${scope}&filters[peer]=me`), f.assessmentId), false, "LISTED_BEFORE_THE_ASK");

  const review = (await ok(h, ids.analyst, "GET", base(f.assessmentId), undefined, 200, "ANALYST_DETAIL")).review as Json;
  assert.equal((review.peerApproval as Json).state, "not-asked", "PEER_APPROVAL_NOT_NEEDED");
  await ok(h, ids.analyst, "PUT", `${base(f.assessmentId)}/peer_approver`, { approverId: h.users.secondAnalyst, expectedApproverId: null }, 200, "ASK_PEER");

  const asked = await analystList(h, ids.secondAnalyst, "filters[peer]=me");
  assert.equal(asked.status, 200, "PEER_LIST");
  assert.ok(listed(asked, f.assessmentId), "PEER_FILTER_MISSES_THE_ASK");
  assert.equal(asked.total, asked.rows.length, "PEER_TOTAL_IS_NOT_ITS_ROWS");
  assert.equal(rowOf(asked, f.assessmentId)?.readyToReleaseAndClose, false, "NOT_READY_BEFORE_SUBMISSION");
  // Only the colleague asked: the assigned analyst is not asked to approve it.
  assert.equal(listed(await analystList(h, ids.analyst, "filters[peer]=me"), f.assessmentId), false, "PEER_FILTER_LISTS_ANOTHER_ANALYSTS_ASK");
  const unfiltered = await analystList(h, ids.secondAnalyst, scope);
  assert.ok(listed(unfiltered, f.assessmentId), "UNFILTERED_MISSES_IT");

  const exported = await h.request({ path: "/api/v1/risk_assessments/export?format=csv&filters[peer]=me", identity: ids.secondAnalyst });
  assert.equal(exported.status, 200, `PEER_EXPORT: ${await exported.clone().text()}`);
  assert.equal(Number(exported.headers.get("x-csrm-row-count")), asked.total, "PEER_EXPORT_ROWS_ARE_NOT_THE_LIST");
  assert.ok((await exported.text()).includes(f.assessmentNumber), "PEER_EXPORT_MISSES_THE_ASK");

  await ok(h, ids.secondAnalyst, "POST", `${base(f.assessmentId)}/peer_approval`, { reviewedAt: review.reviewedAt }, 200, "APPROVE_AS_PEER");
  const approved = await analystList(h, ids.secondAnalyst, "filters[peer]=me");
  assert.equal(listed(approved, f.assessmentId), false, "PEER_FILTER_KEEPS_AN_APPROVED_ASK");
  assert.equal(approved.total, approved.rows.length, "PEER_TOTAL_AFTER_APPROVAL");
  const afterExport = await h.request({ path: `/api/v1/risk_assessments/export?format=csv&filters[peer]=me&${scope}`, identity: ids.secondAnalyst });
  assert.equal(afterExport.status, 200, "PEER_EXPORT_AFTER_APPROVAL");
  assert.equal(Number(afterExport.headers.get("x-csrm-row-count")), 0, "PEER_EXPORT_KEEPS_AN_APPROVED_ASK");

  // The filter is closed: any other value or member is the list's 400, on the list and its export alike.
  for (const query of ["filters[peer]=you", "filters[peer]=", "filters[awaiting]=me", "filters[peer][$eq]=me", "filters=me"]) {
    for (const path of ["/api/v1/risk_assessments", "/api/v1/risk_assessments/export?format=csv"]) {
      const refused = await h.request({ path: `${path}${path.includes("?") ? "&" : "?"}${query}`, identity: ids.secondAnalyst });
      assert.equal(refused.status, 400, `PEER_FILTER_NOT_REFUSED_${path}_${query}`);
    }
  }
});
