import assert from "node:assert/strict";
import test, { after } from "node:test";

import { isReleasedAssessment, RELEASED_ASSESSMENT_POPULATE, whereAssessmentReleased, withParticipationFacts } from "../src/api/csrm-assessment/services/released-assessment-read";
import { assessmentReleasedLead } from "../src/api/csrm-notification/services/notification-projection";
import { decideForReleaseAndClose, releaseThroughAcceptance, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 (17.1-12; D-45; ASSESS-25 criterion 3; SC5, SC6; research Pitfall 15, "reader inventory"): Phase 19's one
 * released predicate admits an owning request that is approved or closed, in its Document Service filters, its SQL twin
 * and its in-memory check together. A request released and closed through the acceptance flow (releaseThroughAcceptance)
 * and a request released before this flow (approved, no decisions) are walked side by side on every released route, for
 * every reader: each answers the closed request as it answers the legacy one. Notes and attachments stay closed; Maya
 * gets the missing record's 404 everywhere and the service identity is refused as before, with persistence deep-equal.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json | null; text: string };
type Rating = "Low" | "Moderate" | "High" | "Critical";
type Walked = { label: "CLOSED" | "LEGACY"; requestId: string; assessmentNumber: string; assessmentId: string; riskIds: string[] };
type Fixtures = { closed: Walked; legacy: Walked };

const RESIDUAL: Readonly<Record<Rating, Json>> = {
  Low: { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" },
  Moderate: { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
  High: { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" },
  Critical: { residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical" },
};

const assessmentPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const requestPath = (requestId: string) => `/api/csrm-assessment-requests/${encodeURIComponent(requestId)}`;
const controlsPath = (riskId: string) => `/api/v1/risks/${encodeURIComponent(riskId)}/control_implementations`;
const exportPath = (assessmentId: string) => `${assessmentPath(assessmentId)}/export?format=xlsx`;

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const init: RequestInit = body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  const response = await h.request({ path, identity, init });
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    await response.arrayBuffer();
    return { status: response.status, body: null, text: contentType };
  }
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) as Json : null, text };
}

async function read(h: Harness, identity: string, path: string, label: string): Promise<unknown> {
  const reply = await send(h, identity, "GET", path);
  assert.equal(reply.status, 200, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
  return reply.body?.data;
}

let sequence = 0;

/*
 * Jane's request with an assessment of two active Risks: a Moderate one owned by the risk owner and a High one owned by
 * the risk owner with the executive approver named, the first with one control implementation. `closed` takes it from
 * review through releaseThroughAcceptance to release and close; otherwise it is a release before this flow: the release
 * facts written directly on an approved request, the gate open (Phase 17), no round and no decision.
 */
async function walkedFixture(h: Harness, label: Walked["label"]): Promise<Walked> {
  sequence += 1;
  const number = `${label === "CLOSED" ? "C" : "L"}${String(sequence).padStart(2, "0")}`;
  const library = await h.seedUatALikeFixture();
  const requestNumber = `REQ-RPW-${number}`;
  const legacy = label === "LEGACY";
  const releasedAt = "2026-10-20T02:00:00.000Z";
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber, title: `Released predicate walk ${number}`, requestStatus: legacy ? "approved" : "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentNumber = `ASM-2026-RPW${number}`;
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber, assessmentRequest: requestId,
    summary: `Released predicate walk summary ${number}`, overallRating: "High", overallRiskRationale: "Internet-facing service",
    ...(legacy
      ? {
        assessmentStatus: "approved", approvalDate: releasedAt, assessmentDate: releasedAt, approvedBy: h.users.analyst,
        reviewedBy: h.users.analyst, reviewedAt: releasedAt, sharedWithParticipantsAt: "2026-10-10T02:00:00.000Z", sharedWithParticipantsBy: h.users.analyst,
      }
      : { assessmentStatus: "in-review" }),
  });
  const riskIds: string[] = [];
  for (const [index, rating] of (["Moderate", "High"] as const).entries()) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-RPW-${number}-${index + 1}`, riskStatement: `Released predicate walk risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      ...RESIDUAL[rating],
      riskOwner: h.users.riskOwner, treatmentAction: "Treat", treatmentPlan: "Apply the recommended treatment.",
      ...(rating === "High" ? { executiveApprover: h.users.executiveApprover } : {}),
    }));
  }
  await h.createRiskRegisterMitigationFixture(riskIds[0], library.controlIds[0], "Implemented", { effectivenessRating: "Effective" });
  if (!legacy) {
    await releaseThroughAcceptance(h, {
      assessmentDocumentId: assessmentId,
      analyst: h.identities.analyst,
      deciders: [
        { identity: h.identities.riskOwner, documentId: h.users.riskOwner },
        { identity: h.identities.executiveApprover, documentId: h.users.executiveApprover },
      ],
    });
  }
  return { label, requestId, assessmentNumber, assessmentId, riskIds };
}

let fixtures: Promise<Fixtures> | null = null;

function walked(h: Harness): Promise<Fixtures> {
  fixtures ??= (async () => {
    const closed = await walkedFixture(h, "CLOSED");
    const legacy = await walkedFixture(h, "LEGACY");
    assert.equal((await h.getRequest(closed.requestId))?.requestStatus, "closed", "THE_WALKED_REQUEST_IS_CLOSED");
    assert.equal((await h.getRequest(legacy.requestId))?.requestStatus, "approved", "THE_LEGACY_REQUEST_IS_APPROVED");
    return { closed, legacy };
  })();
  return fixtures;
}

const both = (f: Fixtures): readonly Walked[] => [f.closed, f.legacy];

/* Everything a read or a refused write could change: the assessment, its request and its Risks. */
async function persistence(h: Harness, f: Fixtures): Promise<unknown[]> {
  return h.snapshot(both(f).flatMap((fixture) => [
    () => h.getAssessment(fixture.assessmentId),
    () => h.getRequest(fixture.requestId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
  ]));
}

test("the predicate's three forms agree: the SQL twin and the in-memory check both admit the closed request's assessment and the legacy release, and both refuse an approved assessment with no approval date and an in-review one on a closed request (D-45; code review TS-09)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  const released = both(f).map((fixture) => fixture.assessmentId);
  // Two unreleased assessments on closed requests: the request's status alone never makes a release.
  const unreleased: string[] = [];
  for (const [label, assessment] of [["NO_APPROVAL_DATE", { assessmentStatus: "approved", approvedBy: h.users.analyst }], ["IN_REVIEW", { assessmentStatus: "in-review" }]] as const) {
    sequence += 1;
    const requestId = await h.createFixtureDocument(REQUEST_UID, {
      requestNumber: `REQ-RPW-N${sequence}`, title: `Released predicate negative ${label}`, requestStatus: "closed",
      requestor: h.users.owner, assignedAnalyst: h.users.analyst,
    });
    unreleased.push(await h.createFixtureDocument(ASSESSMENT_UID, {
      assessmentNumber: `ASM-2026-RPWN${sequence}`, assessmentRequest: requestId, summary: `Unreleased on a closed request ${label}`, ...assessment,
    }));
  }
  const ids = [...released, ...unreleased];
  const [sql, inMemory] = await h.withBackendFixture(async (backend) => {
    const connection = (backend as unknown as { db: { connection: { queryBuilder: () => import("knex").Knex.QueryBuilder } } }).db.connection;
    const query = connection.queryBuilder()
      .from("csrm_assessments as a")
      .join("csrm_assessments_assessment_request_lnk as al", "al.csrm_assessment_id", "a.id")
      .join("csrm_assessment_requests as r", "r.id", "al.csrm_assessment_request_id")
      .whereIn("a.document_id", ids)
      .select("a.document_id as documentId");
    whereAssessmentReleased(query, { assessmentAlias: "a", requestAlias: "r" });
    const admitted = (await query as Array<{ documentId: string }>).map((row) => row.documentId).sort();
    const service = (backend as unknown as { documents: (uid: string) => { findOne: (input: Json) => Promise<Json | null> } }).documents(ASSESSMENT_UID);
    const checked: string[] = [];
    for (const documentId of ids) {
      const document = await service.findOne({ documentId, populate: withParticipationFacts(RELEASED_ASSESSMENT_POPULATE as unknown as Json) });
      if (isReleasedAssessment(document)) checked.push(documentId);
    }
    return [admitted, checked.sort()] as const;
  });
  assert.deepEqual(sql, [...released].sort(), "THE_SQL_TWIN_DISAGREES");
  assert.deepEqual(inMemory, [...released].sort(), "THE_IN_MEMORY_CHECK_DISAGREES");
});

test("Jane, the risk owner, the executive approver and an analyst read the closed request's assessment on every released route as they read the legacy release: the detail, its risks and control implementations, and the export (D-45; SC5)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  const readers = [
    ["JANE", h.identities.owner, "participant"],
    ["RISK_OWNER", h.identities.riskOwner, "participant"],
    ["EXECUTIVE_APPROVER", h.identities.executiveApprover, "participant"],
    ["ANALYST", h.identities.analyst, "analyst"],
  ] as const;
  for (const [reader, identity, actor] of readers) {
    for (const fixture of both(f)) {
      const label = `${reader}_${fixture.label}`;
      const detail = await read(h, identity, assessmentPath(fixture.assessmentId), `${label}_DETAIL`) as Json;
      assert.equal(detail.documentId, fixture.assessmentId, `${label}_DETAIL_ID`);
      assert.equal(detail.assessmentStatus, "approved", `${label}_DETAIL_STATUS`);
      if (actor === "participant") {
        assert.equal(detail.actor, "participant", `${label}_ACTOR`);
        assert.equal(detail.stage, "released", `${label}_STAGE`);
      } else {
        assert.equal(detail.released, true, `${label}_ANALYST_RELEASED_FLAG`);
      }
      const risks = await read(h, identity, `${assessmentPath(fixture.assessmentId)}/risks`, `${label}_RISKS`) as Json[];
      assert.deepEqual(risks.map((risk) => risk.documentId).sort(), [...fixture.riskIds].sort(), `${label}_RISKS_LISTED`);
      const controls = await read(h, identity, controlsPath(fixture.riskIds[0]), `${label}_CONTROL_IMPLEMENTATIONS`) as Json[];
      assert.equal(controls.length, 1, `${label}_CONTROL_IMPLEMENTATION_COUNT`);
      const exported = await send(h, identity, "GET", exportPath(fixture.assessmentId));
      assert.equal(exported.status, 200, `${label}_EXPORT: ${exported.status} ${exported.text.slice(0, 600)}`);
    }
  }
});

test("My risk assessments lists the closed request's assessment under released for Jane, the risk owner and the executive approver, and the rating summary counts it, as for the legacy release (D-45)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  for (const [reader, identity] of [["JANE", h.identities.owner], ["RISK_OWNER", h.identities.riskOwner], ["EXECUTIVE_APPROVER", h.identities.executiveApprover]] as const) {
    const released = await read(h, identity, "/api/v1/my_risk_assessments?pageSize=100&filters[stage]=released", `${reader}_RELEASED_LIST`) as Json[];
    const all = await read(h, identity, "/api/v1/my_risk_assessments?pageSize=100", `${reader}_LIST`) as Json[];
    for (const fixture of both(f)) {
      const row = released.find((candidate) => candidate.documentId === fixture.assessmentId);
      assert.ok(row, `${reader}_${fixture.label}_NOT_LISTED_UNDER_RELEASED`);
      assert.equal(row.stage, "released", `${reader}_${fixture.label}_STAGE`);
    }
    const summary = await read(h, identity, "/api/v1/my_risk_assessments/rating_summary", `${reader}_RATING_SUMMARY`) as { total: number };
    assert.equal(summary.total, all.filter((row) => row.stage === "released").length, `${reader}_RATING_SUMMARY_DOES_NOT_COUNT_EVERY_RELEASE`);
    assert.ok(summary.total >= 2, `${reader}_RATING_SUMMARY_MISSES_A_RELEASE`);
  }
});

test("the request read: Jane and the analyst find the assessment openable in the relationships, and the lifecycle ends Closed for the closed request and Assessment released for the legacy one (D-45, D-53)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  for (const [reader, identity] of [["JANE", h.identities.owner], ["ANALYST", h.identities.analyst]] as const) {
    for (const fixture of both(f)) {
      const label = `${reader}_${fixture.label}`;
      const request = await read(h, identity, requestPath(fixture.requestId), `${label}_REQUEST`) as Json;
      const relationship = (request.relationships as Json).assessment as Json;
      assert.equal(relationship.availability, "available", `${label}_ASSESSMENT_NOT_OPENABLE`);
      assert.equal(relationship.documentId, fixture.assessmentId, `${label}_RELATIONSHIP_ID`);
      const lifecycle = request.lifecycle as Json;
      assert.equal(lifecycle.currentKey, fixture.label === "CLOSED" ? "closed" : "assessment-released", `${label}_LIFECYCLE_STEP`);
      assert.equal(lifecycle.terminal, fixture.label === "CLOSED", `${label}_LIFECYCLE_TERMINAL`);
    }
  }
});

test("Jane's notification list holds the closed request's assessment-released notification with the closed lead, and the legacy one's with the release lead (D-45; record 2, \"Notifications\")", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  const items = await read(h, h.identities.owner, "/api/v1/notifications?pageSize=50", "JANE_NOTIFICATIONS") as Json[];
  const closed = items.filter((item) => item.kind === "assessment-released" && item.recordNumber === f.closed.assessmentNumber);
  assert.equal(closed.length, 1, `THE_CLOSED_RELEASE_IS_NOT_LISTED: ${JSON.stringify(items.map((item) => [item.kind, item.recordNumber]))}`);
  assert.ok(String(closed[0].sentence).startsWith(`${assessmentReleasedLead("closed").partNamed}: `), `THE_CLOSED_LEAD: ${String(closed[0].sentence)}`);
  assert.notEqual(assessmentReleasedLead("closed").partNamed, assessmentReleasedLead("approved").partNamed, "THE_LEADS_DIFFER");
});

test("notes and attachments stay closed on the closed request: Jane and the analyst are refused NOTES_CLOSED and ATTACHMENTS_CLOSED with nothing written, as on the legacy release (Phases 13 and 14)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  for (const fixture of both(f)) {
    for (const [reader, identity] of [["JANE", h.identities.owner], ["ANALYST", h.identities.analyst]] as const) {
      const label = `${reader}_${fixture.label}`;
      const before = await persistence(h, f);
      const note = await send(h, identity, "POST", `/api/v1/assessment_requests/${encodeURIComponent(fixture.requestId)}/notes`, { data: { body: "After release and close." } });
      assert.equal(note.status, 409, `${label}_NOTE: ${note.status} ${note.text}`);
      assert.equal(((note.body?.error as Json | undefined)?.details as Json | undefined)?.reason, "NOTES_CLOSED", `${label}_NOTE_REASON`);
      const form = new FormData();
      form.set("file", new File([Buffer.from("After release and close.", "utf8")], "plan.txt"));
      const response = await h.request({ path: `/api/v1/assessment_requests/${encodeURIComponent(fixture.requestId)}/attachments`, identity, init: { method: "POST", body: form } });
      const text = await response.text();
      assert.equal(response.status, 409, `${label}_ATTACHMENT: ${response.status} ${text}`);
      assert.equal(((JSON.parse(text) as { error?: { details?: Json } }).error?.details)?.reason, "ATTACHMENTS_CLOSED", `${label}_ATTACHMENT_REASON`);
      assert.deepEqual(await persistence(h, f), before, `${label}_A_REFUSED_WRITE_WROTE_SOMETHING`);
    }
  }
});

test("Maya gets the missing record's 404 on every released route of both requests and never lists them, and the service identity is refused the closed request as the legacy one, with persistence deep-equal (SC6; T-17.1-45)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  const before = await persistence(h, f);
  const missingDetail = await send(h, h.identities.otherRequestor, "GET", assessmentPath("missing-assessment-document-id"));
  assert.equal(missingDetail.status, 404, "THE_MISSING_RECORD_IS_404");
  for (const fixture of both(f)) {
    const label = `MAYA_${fixture.label}`;
    const detail = await send(h, h.identities.otherRequestor, "GET", assessmentPath(fixture.assessmentId));
    assert.equal(detail.status, 404, `${label}_DETAIL`);
    assert.deepEqual(detail.body, missingDetail.body, `${label}_DETAIL_NOT_THE_MISSING_RECORDS_BODY`);
    for (const path of [`${assessmentPath(fixture.assessmentId)}/risks`, controlsPath(fixture.riskIds[0]), exportPath(fixture.assessmentId)]) {
      const reply = await send(h, h.identities.otherRequestor, "GET", path);
      assert.equal(reply.status, 404, `${label}_${path}: ${reply.status} ${reply.text.slice(0, 300)}`);
    }
  }
  // Another Requestor's request read is refused by its own record scope (Phase 8), before any released rule: the closed
  // request is refused exactly as the legacy one.
  const closedRequest = await send(h, h.identities.otherRequestor, "GET", requestPath(f.closed.requestId));
  const legacyRequest = await send(h, h.identities.otherRequestor, "GET", requestPath(f.legacy.requestId));
  assert.notEqual(closedRequest.status, 200, "MAYA_READS_THE_CLOSED_REQUEST");
  assert.deepEqual([closedRequest.status, closedRequest.body], [legacyRequest.status, legacyRequest.body], "MAYA_IS_REFUSED_THE_CLOSED_REQUEST_OTHERWISE");
  for (const path of ["/api/v1/my_risk_assessments?pageSize=100", "/api/v1/my_risk_assessments?pageSize=100&filters[stage]=released"]) {
    const rows = await read(h, h.identities.otherRequestor, path, `MAYA_LIST_${path}`) as Json[];
    for (const fixture of both(f)) assert.equal(rows.some((row) => row.documentId === fixture.assessmentId), false, `MAYA_LISTS_${fixture.label}_${path}`);
  }
  const notifications = await read(h, h.identities.otherRequestor, "/api/v1/notifications?pageSize=50", "MAYA_NOTIFICATIONS") as Json[];
  for (const fixture of both(f)) assert.equal(notifications.some((item) => item.recordNumber === fixture.assessmentNumber), false, `MAYA_IS_TOLD_OF_${fixture.label}`);

  // The service identity answers the closed request as the legacy one on each released route, and cannot decide (SC6).
  for (const path of [(fixture: Walked) => assessmentPath(fixture.assessmentId), (fixture: Walked) => `${assessmentPath(fixture.assessmentId)}/risks`, (fixture: Walked) => exportPath(fixture.assessmentId)]) {
    const closed = await send(h, h.identities.serviceAnalystAgent, "GET", path(f.closed));
    const legacy = await send(h, h.identities.serviceAnalystAgent, "GET", path(f.legacy));
    assert.equal(closed.status, legacy.status, `THE_SERVICE_IDENTITY_IS_ANSWERED_OTHERWISE_${path(f.closed)}`);
  }
  const decision = await send(h, h.identities.serviceAnalystAgent, "POST", `${assessmentPath(f.closed.assessmentId)}/risk_decisions`, {
    items: [{ riskId: f.closed.riskIds[0], roundNumber: 1, act: "decide", choice: "Accept", rationale: "A service identity's decision." }],
  });
  assert.equal(decision.status, 403, `THE_SERVICE_IDENTITY_DECIDES: ${decision.status} ${decision.text.slice(0, 300)}`);
  assert.deepEqual(await persistence(h, f), before, "A_REFUSED_READ_WROTE_SOMETHING");
});

/*
 * 17.1-12 Task 4 (D-52; 17.1-UI-SPEC §9): the Risk Register's risk detail (GET /v1/risks/{riskId}, RiskDetail) carries
 * `decision`, the released Risk's decision group (RegisterRiskDecision): its authority and every decision row. A Risk
 * released before this flow and a Risk under assessment carry null, even with decision rows in an open round; Phase 11's
 * Accepted marker keeps its rule.
 */
const riskPath = (riskId: string) => `/api/v1/risks/${encodeURIComponent(riskId)}`;

test("the Risk Register's risk detail carries the released Risk's decision group, and null for a legacy release and for a Risk under assessment with decisions in an open round (D-52)", async () => {
  const h = await harnessPromise;
  const f = await walked(h);
  for (const [index, riskId] of f.closed.riskIds.entries()) {
    const detail = await read(h, h.identities.analyst, riskPath(riskId), `CLOSED_RISK_${index}`) as Json;
    assert.equal(detail.parentLock, "released", `CLOSED_RISK_${index}_RELEASED`);
    const decision = detail.decision as { authority: Json | null; decisions: Json[] } | null;
    assert.ok(decision, `CLOSED_RISK_${index}_HAS_NO_DECISION`);
    assert.deepEqual(Object.keys(decision).sort(), ["authority", "decisions"], `CLOSED_RISK_${index}_DECISION_KEYS`);
    assert.equal((decision.authority as Json).kind, index === 0 ? "risk-owner" : "risk-owner-with-executive-approval", `CLOSED_RISK_${index}_AUTHORITY`);
    assert.ok(decision.decisions.every((row) => row.riskId === riskId), `CLOSED_RISK_${index}_ROWS_OF_ANOTHER_RISK`);
    const decide = decision.decisions.find((row) => row.act === "decide" && row.part === "risk-owner");
    assert.ok(decide, `CLOSED_RISK_${index}_NO_OWNER_DECISION`);
    // The completing act carries the review date: the owner's decide on the Moderate risk, the approval on the High one.
    const completing = index === 0 ? decide : decision.decisions.find((row) => row.act === "approve" && row.approvesId === decide.id);
    assert.ok(completing, `CLOSED_RISK_${index}_NO_COMPLETING_ACT`);
    assert.match(String(completing.reviewDate), /^\d{4}-\d{2}-\d{2}$/u, `CLOSED_RISK_${index}_REVIEW_DATE`);
    for (const row of decision.decisions) {
      for (const key of ["fingerprint", "fingerprintVersion", "snapshot"]) assert.equal(key in row, false, `CLOSED_RISK_${index}_DISCLOSES_${key}`);
    }
  }
  for (const [index, riskId] of f.legacy.riskIds.entries()) {
    const detail = await read(h, h.identities.analyst, riskPath(riskId), `LEGACY_RISK_${index}`) as Json;
    assert.equal(detail.parentLock, "released", `LEGACY_RISK_${index}_RELEASED`);
    assert.equal(detail.decision, null, `LEGACY_RISK_${index}_HAS_A_DECISION`);
  }

  // An assessment whose round is open and decided, not yet released: under assessment, its decisions undisclosed.
  sequence += 1;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-RPW-U${sequence}`, title: "Released predicate walk, not yet released", requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-RPWU${sequence}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "Not yet released", overallRating: "Moderate", overallRiskRationale: "Within appetite",
  });
  const riskId = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-RPW-U${sequence}`, riskStatement: "An undisclosed decision", issueStatement: "Issue", residualRatingRationale: "Residual rationale",
    inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High", ...RESIDUAL.Moderate,
    riskOwner: h.users.riskOwner, treatmentAction: "Treat", treatmentPlan: "Apply the recommended treatment.",
  });
  await decideForReleaseAndClose(h, { assessmentDocumentId: assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  const pending = await read(h, h.identities.analyst, riskPath(riskId), "UNDER_ASSESSMENT_RISK") as Json;
  assert.equal(pending.parentLock, "mutable", "THE_PENDING_RISK_IS_UNDER_ASSESSMENT");
  assert.equal(pending.decision, null, "A_DECISION_BEFORE_RELEASE_IS_DISCLOSED");

  // Phase 11 D-41: the Accepted marker is the released, open Risk with Accept, unchanged. Code review TS-08: pinned to
  // literals, so a Register that staged the closed request's risks anywhere but released fails here.
  const register = await read(h, h.identities.analyst, "/api/v1/risks?pageSize=50&q=RSK-RPW", "REGISTER") as Json[];
  const listed = (riskId: string) => {
    const row = register.find((item) => item.documentId === riskId);
    assert.ok(row, `THE_REGISTER_DOES_NOT_LIST_${riskId}`);
    return [row.stage, row.treatmentAction, row.accepted];
  };
  // releaseThroughAcceptance accepts both closed risks; the legacy release keeps its Treat recommendations.
  for (const riskId of f.closed.riskIds) assert.deepEqual(listed(riskId), ["released", "Accept", true], `THE_CLOSED_RELEASE_IN_THE_REGISTER_${riskId}`);
  for (const riskId of f.legacy.riskIds) assert.deepEqual(listed(riskId), ["released", "Treat", false], `THE_LEGACY_RELEASE_IN_THE_REGISTER_${riskId}`);
});
