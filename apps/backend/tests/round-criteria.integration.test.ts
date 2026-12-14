import assert from "node:assert/strict";
import path from "node:path";
import test, { after, afterEach } from "node:test";

import { DEFAULT_ROUND_CRITERIA } from "../src/csrm/configuration/round-criteria";
import { addUtcMonths, utcToday } from "../src/csrm/insights/utc-date";
import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-07; D-01 item 6, D-11; ruling 10; 22-RESEARCH §3): a configuration change applies forward. "Submit final
 * assessment" reads the configuration once and records it on the acceptance round as its criteria, with the setting
 * versions; every act of that round evaluates under them, whatever the Admin changes meanwhile; the next submission takes
 * the configuration then current. A round written before Phase 22 (no criteria) evaluates under the code defaults, and a
 * round whose criteria cannot be read fails its act closed. Each test restores the settings it changed in its teardown
 * (the setting and change rows deleted and the mounted store emptied).
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, any>;
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[] };
type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; text: string };
type Rating = "Low" | "Moderate" | "High" | "Critical";

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose `dist` Strapi mounts.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const mounted = (...parts: string[]) => require(path.join(backendDir, "dist", "src", ...parts));

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const RISK_UID = "api::csrm-risk.csrm-risk";
const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const UNREADABLE = "CSRM acceptance round criteria are unreadable.";

type Documents = { findMany: (input: Json) => Promise<Json[]> };
type Rows = { deleteMany: (query: Json) => Promise<unknown> };
const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

afterEach(async () => {
  const h = await harnessPromise;
  await h.withBackendFixture(async (backend) => {
    await rowsOf(backend, CHANGE_UID).deleteMany({ where: {} });
    await rowsOf(backend, SETTING_UID).deleteMany({ where: {} });
  });
  (mounted("csrm", "configuration", "configuration-store.js") as { resetConfigurationStore: () => void }).resetConfigurationStore();
});

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function send(h: Harness, identity: string, method: string, requestPath: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path: requestPath, identity, init: json(method, body) });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json | null; error?: Json & { details?: Json } } | null;
  const details = parsed?.error?.details ?? null;
  return { status: response.status, data: parsed?.data ?? null, reason: typeof details?.reason === "string" ? details.reason : null, details, text };
}

async function ok(h: Harness, identity: string, method: string, requestPath: string, body: unknown, status: number, label: string): Promise<Json> {
  const reply = await send(h, identity, method, requestPath, body);
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
  return reply.data ?? {};
}

const assessmentPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;

/* The Admin changes one setting from its current read, with a reason; `change` maps the read value to the new one. */
async function changeSetting(h: Harness, key: string, change: (value: Json) => Json): Promise<Json> {
  const settingPath = `/api/v1/configuration_settings/${key}`;
  const current = await ok(h, h.identities.admin, "GET", settingPath, undefined, 200, `READ_${key}`);
  return ok(h, h.identities.admin, "PUT", settingPath, {
    value: change(JSON.parse(JSON.stringify(current.value))), expectedVersion: current.version, reason: "Risk Committee 2026-12-06: forward application",
  }, 200, `CHANGE_${key}`);
}

/* The Admin shortens the High band's review interval to `months`. */
const shortenHigh = (h: Harness, months: number) => changeSetting(h, "risk-appetite", (value) => {
  value.bands.High.reviewIntervalMonths = months;
  return value;
});

const RESIDUAL: Readonly<Record<Rating, Json>> = {
  Low: { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" },
  Moderate: { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
  High: { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" },
  Critical: { residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical" },
};

let sequence = 0;

type RiskSpec = { rating: Rating; approver?: boolean; extra?: Json };

/*
 * An assessment of its own on Jane's request, assigned to Bob, in review and reviewed, one active risk per spec owned by
 * the risk owner with a recommended Treat. `round` "submit" opens round 1 through "Submit final assessment"; "none" opens
 * no round (between rounds); otherwise round 1 is written directly with the gate and each risk awaiting its owner, its
 * `criteria` as given (absent: none).
 */
async function fixtureWith(h: Harness, specs: readonly RiskSpec[], round: "submit" | "none" | { criteria?: unknown }): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const submit = round === "submit" || round === "none";
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-CRIT-${number}`, title: `Criteria request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-CRT${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The criteria fixture's summary", overallRating: "High", overallRiskRationale: "Within appetite once treated",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
    ...(submit ? {} : { sharedWithParticipantsAt: "2026-11-09T00:01:00.000Z", sharedWithParticipantsBy: h.users.analyst }),
  });
  const riskIds: string[] = [];
  for (const [index, spec] of specs.entries()) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-CRT-${number}-${index + 1}`, riskStatement: `Criteria fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      ...RESIDUAL[spec.rating],
      riskOwner: h.users.riskOwner, treatmentAction: "Treat", treatmentPlan: "Apply the recommended treatment.",
      ...(spec.approver ? { executiveApprover: h.users.executiveApprover } : {}),
      ...(submit ? {} : { acceptanceState: "awaiting-owner" }),
      ...spec.extra,
    }));
  }
  if (round === "submit") {
    await ok(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/acceptance_rounds`, {}, 201, "SUBMIT");
  } else if (round !== "none") {
    await h.createFixtureDocument(ROUND_UID, {
      assessment: assessmentId, kind: "acceptance", number: 1, openedAt: "2026-11-09T00:01:00.000Z", openedBy: h.users.analyst,
      ...(round.criteria === undefined ? {} : { criteria: round.criteria }),
    });
  }
  return { requestId, assessmentId, riskIds };
}

/* The assessment's acceptance rounds, by number. */
async function roundsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, kind: { $eq: "acceptance" } },
    sort: ["number:asc"],
  }));
}

/* One risk's decision rows, oldest first, with their relations as documentIds. */
async function rowsOfRisk(h: Harness, assessmentId: string, riskId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, risk: { documentId: { $eq: riskId } } },
    populate: { round: { fields: ["number"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, round: (row.round as Json | null)?.number ?? null }));
}

/* The review date a row records: its own UTC date plus `months` (code review TS-12: never the test's clock). */
const reviewDateOf = (row: Json, months: number): string => addUtcMonths(utcToday(new Date(String(row.recordedAt))), months);

const decisions = (assessmentId: string) => `${assessmentPath(assessmentId)}/risk_decisions`;

/* The risk owner's Treat, the owner as treatment owner, resolved six months out. */
function treat(h: Harness, riskId: string, roundNumber: number, revisesDecisionId: string | null = null): Json {
  return {
    riskId, roundNumber, act: "decide", choice: "Treat", treatmentPlan: "Deliver a tested restore.", treatmentOwnerId: h.users.riskOwner,
    treatmentResolveDate: addUtcMonths(utcToday(new Date()), 6), ...(revisesDecisionId === null ? {} : { revisesDecisionId }),
  };
}

/* A High risk decided in `roundNumber`: the owner's Treat, then the executive approver's approval; returns the approval row. */
async function decideHigh(h: Harness, fixture: Fixture, roundNumber: number): Promise<Json> {
  const [riskId] = fixture.riskIds;
  const owned = await ok(h, h.identities.riskOwner, "POST", decisions(fixture.assessmentId), { items: [treat(h, riskId, roundNumber)] }, 200, "OWNER_DECIDES");
  const decisionId = String((owned.applied as Json[])[0].decisionId);
  const approval = await ok(h, h.identities.executiveApprover, "POST", decisions(fixture.assessmentId), {
    items: [{ riskId, roundNumber, act: "approve", approvesDecisionId: decisionId, comment: "Agreed." }],
  }, 200, "APPROVER_APPROVES");
  assert.deepEqual((approval.applied as Json[]).map((entry) => entry.acceptanceState), ["decided"], "THE_APPROVAL_DECIDES");
  const rows = await rowsOfRisk(h, fixture.assessmentId, riskId);
  const approve = rows.filter((row) => row.act === "approve" && row.round === roundNumber).pop();
  assert.ok(approve, "THE_APPROVAL_ROW_IS_MISSING");
  return approve;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: the snapshot, the decisions under it, and the next submission
 * ------------------------------------------------------------------------------------------------------------------- */

test("an appetite change mid-round leaves the round's decisions as it opened: the round records the criteria at submission, its completing act takes six months under them, and the resubmitted round takes the Admin's three months at version 1 (D-11; D-01 item 6)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "High", approver: true }], "submit");
  const [round1] = await roundsOf(h, fixture.assessmentId);
  assert.ok(round1.criteria, "THE_ROUND_HOLDS_NO_CRITERIA");
  assert.equal(round1.criteria.schemaVersion, 1, "THE_SCHEMA_VERSION");
  assert.equal(round1.criteria.takenAt, new Date(round1.openedAt).toISOString(), "TAKEN_AT_THE_SUBMISSION");
  assert.deepEqual(round1.criteria.appetite.bands.High, { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 6 }, "THE_HIGH_BAND");
  assert.deepEqual([round1.criteria.scale.version, round1.criteria.appetite.version, round1.criteria.reviewPolicy.version], [0, 0, 0], "EVERY_VERSION_ZERO");
  assert.deepEqual(round1.criteria.scale.bands, { lowMax: 4, moderateMax: 9, highMax: 16 }, "THE_SCALE");
  assert.equal(round1.criteria.reviewPolicy.peerApproval, "critical", "THE_REVIEW_POLICY");

  await shortenHigh(h, 3);
  const approve1 = await decideHigh(h, fixture, 1);
  assert.deepEqual([approve1.authority, approve1.reviewDate], ["risk-owner-with-executive-approval", reviewDateOf(approve1, 6)], "THE_ROUND_KEEPS_SIX_MONTHS");

  // Bob recalls, the risk changes (so its decisions are voided at the next submission), he reviews and submits again.
  await ok(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "The restore test moved." }, 200, "RECALL");
  await ok(h, h.identities.analyst, "PATCH", `/api/v1/risks/${fixture.riskIds[0]}`, { residualRatingRationale: "The restore test was rescheduled." }, 200, "RISK_EDIT");
  await ok(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/review`, {}, 200, "REVIEW");
  await ok(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds`, {}, 201, "RESUBMIT");
  const [, round2] = await roundsOf(h, fixture.assessmentId);
  assert.equal(round2.number, 2);
  assert.equal(round2.criteria.appetite.bands.High.reviewIntervalMonths, 3, "THE_NEXT_ROUND_TAKES_THE_CHANGE");
  assert.deepEqual([round2.criteria.scale.version, round2.criteria.appetite.version, round2.criteria.reviewPolicy.version], [0, 1, 0], "THE_APPETITE_AT_VERSION_ONE");
  const approve2 = await decideHigh(h, fixture, 2);
  assert.deepEqual([approve2.authority, approve2.reviewDate], ["risk-owner-with-executive-approval", reviewDateOf(approve2, 3)], "THE_NEXT_ROUND_TAKES_THREE_MONTHS");
  // Nothing recorded moves: round 1's approval keeps its six months.
  const kept = (await rowsOfRisk(h, fixture.assessmentId, fixture.riskIds[0])).find((row) => row.documentId === approve1.documentId);
  assert.equal(kept?.reviewDate, approve1.reviewDate, "A_RECORDED_REVIEW_DATE_MOVED");
});

test("a round written before Phase 22 (no criteria) evaluates under the code defaults, not the Admin's later change (D-11; 22-RESEARCH §3)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "High", approver: true }], {});
  const [round] = await roundsOf(h, fixture.assessmentId);
  assert.equal(round.criteria ?? null, null, "THE_FIXTURE_ROUND_HOLDS_CRITERIA");
  await shortenHigh(h, 3);
  const approve = await decideHigh(h, fixture, 1);
  assert.deepEqual([approve.authority, approve.reviewDate], ["risk-owner-with-executive-approval", reviewDateOf(approve, 6)], "THE_CODE_DEFAULT_GOVERNS");
});

test("a round whose criteria cannot be read fails its decision closed: 500 with nothing written, one log line, and no detail leaked (D-11; ruling 10)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "Moderate" }], { criteria: { schemaVersion: 1, takenAt: "not an instant" } });
  const [riskId] = fixture.riskIds;
  const logged: string[] = [];
  const reply = await h.withBackendFixture(async (backend) => {
    const log = (backend as unknown as { log: { error: (...args: unknown[]) => unknown } }).log;
    const original = log.error;
    log.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => (arg instanceof Error ? `${arg.name}: ${arg.message}` : String(arg))).join(" "));
      return original.apply(log, args);
    };
    try {
      return await send(h, h.identities.riskOwner, "POST", decisions(fixture.assessmentId), {
        items: [{ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it." }],
      });
    } finally {
      log.error = original;
    }
  });
  assert.equal(reply.status, 500, `THE_DECISION_DID_NOT_FAIL_CLOSED: ${reply.status} ${reply.text.slice(0, 300)}`);
  assert.doesNotMatch(reply.text, /takenAt|schemaVersion|not an instant/u, "THE_PROBLEMS_LEAKED");
  assert.equal(logged.filter((line) => line.includes(UNREADABLE)).length, 1, `ONE_LOG_LINE: ${JSON.stringify(logged).slice(0, 600)}`);
  assert.deepEqual(await rowsOfRisk(h, fixture.assessmentId, riskId), [], "A_DECISION_ROW_WAS_WRITTEN");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: every other in-round reader on the snapshot; everything between rounds on the current configuration
 * ------------------------------------------------------------------------------------------------------------------- */

/* A snapshot of the code defaults, as a round written by "Submit final assessment" under them holds it. */
const DEFAULT_CRITERIA = (): Json => JSON.parse(JSON.stringify({ ...DEFAULT_ROUND_CRITERIA, takenAt: "2026-11-09T00:01:00.000Z" })) as Json;

/* The risk owner's (a participant's) risk list, as the decision panel reads it. */
async function participantRisks(h: Harness, identity: string, assessmentId: string): Promise<Json[]> {
  return await ok(h, identity, "GET", `${assessmentPath(assessmentId)}/risks`, undefined, 200, "PARTICIPANT_RISKS") as unknown as Json[];
}

/* The analyst detail (the review, both readinesses, the round summary and the risks). */
const analystDetail = (h: Harness, assessmentId: string) => ok(h, h.identities.analyst, "GET", assessmentPath(assessmentId), undefined, 200, "ANALYST_DETAIL");

/* The release-and-close readiness row of one risk on the analyst detail. */
function decisionRow(detail: Json, riskId: string): Json | undefined {
  return ((detail.releaseReadiness as Json).requirements as Json[]).find((row) => row.key === "decision" && row.destination === `risk-${encodeURIComponent(riskId)}`);
}

/* Release and close, with the tokens the analyst detail serves. */
async function release(h: Harness, assessmentId: string): Promise<Json> {
  const detail = await analystDetail(h, assessmentId);
  const round = (detail.acceptanceRound as Json).current as Json;
  return ok(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/release`, {
    roundNumber: round.number, lastDecisionId: (detail.acceptanceRound as Json).lastDecisionId,
  }, 200, "RELEASE_AND_CLOSE");
}

/* The stored risk. */
async function storedRisk(h: Harness, riskId: string): Promise<Json> {
  const [risk] = await h.withBackendFixture(async (backend) => documents(backend, RISK_UID).findMany({ filters: { documentId: { $eq: riskId } }, limit: 1 }));
  assert.ok(risk, "THE_RISK_IS_GONE");
  return risk;
}

test("mid-round, the Admin gives High to the risk owner and Critical to an approval: the round's High risk still waits on its approval, Critical on its exception, both projections and release-and-close readiness say so, and release writes the snapshot's exception flag (ruling 10; G-B11)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "High", approver: true }, { rating: "Critical", approver: true }], { criteria: DEFAULT_CRITERIA() });
  const [highId, criticalId] = fixture.riskIds;
  await changeSetting(h, "risk-appetite", (value) => {
    value.bands.High.authority = "risk-owner";
    value.bands.Critical.authority = "risk-owner-with-executive-approval";
    return value;
  });

  // The participant projection: the authority each rating needs under the round's criteria, and the acts it allows.
  const listed = await participantRisks(h, h.identities.riskOwner, fixture.assessmentId);
  const high = listed.find((risk) => risk.documentId === highId) as Json;
  const critical = listed.find((risk) => risk.documentId === criticalId) as Json;
  assert.deepEqual([high.authority.kind, high.authority.executiveApproverRequired, high.authority.exception], ["risk-owner-with-executive-approval", true, false], "THE_PARTICIPANT_HIGH_AUTHORITY");
  assert.deepEqual([critical.authority.kind, critical.authority.exception], ["executive-exception", true], "THE_PARTICIPANT_CRITICAL_AUTHORITY");
  assert.deepEqual((critical.viewerActs as Json[]).map((act) => [act.act, act.allowed]), [["propose", true]], "THE_OWNER_PROPOSES_ON_CRITICAL");
  assert.equal((high.viewerActs as Json[])[0]?.previewReviewDate ?? null, null, "THE_OWNER'S_DECIDE_DOES_NOT_COMPLETE_HIGH");
  // The analyst detail's risks read the same authority.
  const detail = await analystDetail(h, fixture.assessmentId);
  const analystHigh = (detail.risks as Json[]).find((risk) => risk.documentId === highId) as Json;
  assert.equal(analystHigh.authority.kind, "risk-owner-with-executive-approval", "THE_ANALYST_HIGH_AUTHORITY");

  // The owner's High decide waits on the approval; the owner proposes on Critical.
  const owned = await ok(h, h.identities.riskOwner, "POST", decisions(fixture.assessmentId), {
    items: [treat(h, highId, 1), { riskId: criticalId, roundNumber: 1, act: "propose", choice: "Accept", rationale: "Retain until the restore lands." }],
  }, 200, "OWNER_ACTS");
  assert.deepEqual((owned.applied as Json[]).map((entry) => [entry.riskId, entry.act, entry.acceptanceState]),
    [[highId, "decide", "awaiting-executive"], [criticalId, "propose", "awaiting-executive"]], "BOTH_AWAIT_THE_APPROVER");
  const waiting = await analystDetail(h, fixture.assessmentId);
  assert.equal(decisionRow(waiting, highId)?.state, "outstanding", "RELEASE_READINESS_WAITS_ON_THE_HIGH_APPROVAL");
  assert.equal((decisionRow(waiting, highId)?.waitingOn as unknown[] | undefined)?.length, 1, "THE_HIGH_ROW_NAMES_THE_APPROVER");
  assert.equal(decisionRow(waiting, criticalId)?.state, "outstanding", "RELEASE_READINESS_WAITS_ON_THE_EXCEPTION");
  assert.equal((waiting.releaseReadiness as Json).ready, false, "READY_BEFORE_THE_APPROVER_ACTS");

  // The executive approver approves High and decides Critical; release writes the snapshot's exception flag.
  const decideId = String((owned.applied as Json[])[0].decisionId);
  await ok(h, h.identities.executiveApprover, "POST", decisions(fixture.assessmentId), {
    items: [
      { riskId: highId, roundNumber: 1, act: "approve", approvesDecisionId: decideId, comment: "Agreed." },
      { riskId: criticalId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "A time-limited exception until the restore lands." },
    ],
  }, 200, "APPROVER_ACTS");
  assert.equal(((await analystDetail(h, fixture.assessmentId)).releaseReadiness as Json).ready, true, "READY_ONCE_BOTH_ARE_DECIDED");
  await release(h, fixture.assessmentId);
  const exception = (await rowsOfRisk(h, fixture.assessmentId, criticalId)).find((row) => row.act === "decide" && row.part === "executive-approver") as Json;
  assert.deepEqual([exception.authority, exception.reviewDate], ["executive-exception", reviewDateOf(exception, 3)], "THE_EXCEPTION_ROW");
  const releasedCritical = await storedRisk(h, criticalId);
  assert.deepEqual([releasedCritical.isExempted, new Date(String(releasedCritical.exemptionReviewDate)).toISOString()],
    [true, `${String(exception.reviewDate)}T00:00:00.000Z`], "THE_RELEASED_EXCEPTION_FOLLOWS_THE_SNAPSHOT");
  const releasedHigh = await storedRisk(h, highId);
  assert.deepEqual([releasedHigh.isExempted, releasedHigh.exemptionReviewDate ?? null], [false, null], "THE_HIGH_RISK_IS_NO_EXCEPTION");
});

test("mid-round, the Admin narrows the bands: release-and-close readiness is unaffected and the released risk keeps its stored ratings (D-11; decision 9)", async () => {
  const h = await harnessPromise;
  // Possible x Moderate (9) is Moderate under decision 8's bands and High under { 4, 8, 12 }.
  const fixture = await fixtureWith(h, [{ rating: "Moderate" }], { criteria: DEFAULT_CRITERIA() });
  const [riskId] = fixture.riskIds;
  await ok(h, h.identities.riskOwner, "POST", decisions(fixture.assessmentId), {
    items: [{ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it." }],
  }, 200, "OWNER_ACCEPTS");
  await changeSetting(h, "risk-scale", (value) => ({ ...value, bands: { lowMax: 4, moderateMax: 8, highMax: 12 } }));
  const detail = await analystDetail(h, fixture.assessmentId);
  assert.equal(decisionRow(detail, riskId)?.state, "met", "THE_DECISION_STILL_MEETS_RELEASE_READINESS");
  assert.equal((detail.releaseReadiness as Json).ready, true, "RELEASE_READINESS_MOVED");
  await release(h, fixture.assessmentId);
  const released = await storedRisk(h, riskId);
  assert.deepEqual([released.residualRating, released.inherentRating, released.treatmentAction], ["Moderate", "High", "Accept"], "A_STORED_RATING_MOVED");
});

test("naming an executive approver: refused ACCEPTANCE_ROUND_OPEN while a round is open; between rounds refused or allowed as the current appetite needs one (17.1 D-17; ruling 10)", async () => {
  const h = await harnessPromise;
  const approversPath = (assessmentId: string) => `${assessmentPath(assessmentId)}/executive_approvers`;
  const inRound = await fixtureWith(h, [{ rating: "High" }], { criteria: DEFAULT_CRITERIA() });
  const during = await send(h, h.identities.analyst, "PUT", approversPath(inRound.assessmentId), { items: [{ riskId: inRound.riskIds[0], approverId: h.users.executiveApprover }] });
  assert.deepEqual([during.status, during.reason], [409, "ACCEPTANCE_ROUND_OPEN"], `NAMING_DURING_A_ROUND: ${during.text.slice(0, 300)}`);

  const between = await fixtureWith(h, [{ rating: "Moderate" }], "none");
  const item = { items: [{ riskId: between.riskIds[0], approverId: h.users.executiveApprover }] };
  const notNeeded = await send(h, h.identities.analyst, "PUT", approversPath(between.assessmentId), item);
  assert.deepEqual([notNeeded.status, notNeeded.reason], [409, "EXECUTIVE_APPROVER_NOT_NEEDED"], `A_MODERATE_RISK_UNDER_DECISION_8: ${notNeeded.text.slice(0, 300)}`);
  await changeSetting(h, "risk-appetite", (value) => {
    value.bands.Moderate.authority = "risk-owner-with-executive-approval";
    return value;
  });
  const named = await ok(h, h.identities.analyst, "PUT", approversPath(between.assessmentId), item, 200, "A_MODERATE_RISK_UNDER_THE_ADMIN'S_APPETITE");
  assert.deepEqual((named.applied as Json[]).map((entry) => entry.riskId), [between.riskIds[0]], "THE_APPROVER_IS_NAMED");
});

/* `months` calendar months after today's UTC date, clamped to the month's last day (BX-11: worked out here). */
function monthsAfterToday(months: number): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(now.getUTCDate(), last));
  return target.toISOString().slice(0, 10);
}

function utcDate(offsetDays: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)).toISOString().slice(0, 10);
}

async function setRisk(h: Harness, riskId: string, data: Json): Promise<void> {
  await h.withBackendFixture(async (backend) => (backend.documents(RISK_UID as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({ documentId: riskId, data }));
}

test("after release, the decision review and the register read the current appetite: a review renews under the Admin's three months, refuses REVIEW_AUTHORITY_MISSING once the rating needs an executive approver nobody is named as, and the register's authority follows (20 D-17; D-11)", async () => {
  const h = await harnessPromise;
  const f = await seedReleasedTrackedAssessment(h, { label: "criteria review" });
  const registerAuthority = async (): Promise<Json> => ((await ok(h, h.identities.analyst, "GET", `/api/v1/risks/${f.acceptRiskId}`, undefined, 200, "REGISTER_DETAIL")).decision as Json).authority as Json;
  assert.equal((await registerAuthority()).kind, "risk-owner", "THE_REGISTER_UNDER_DECISION_8");

  await changeSetting(h, "risk-appetite", (value) => {
    for (const rating of ["Moderate", "High", "Critical"]) value.bands[rating].reviewIntervalMonths = 3;
    return value;
  });
  const due = utcDate(2);
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: due });
  const confirmed = await ok(h, h.identities.riskOwner, "POST", `/api/v1/risks/${f.acceptRiskId}/decision_reviews`, {
    outcome: "confirmed", rationale: "Still within appetite.", base: { reviewDate: due },
  }, 200, "THE_OWNER_CONFIRMS");
  assert.ok(confirmed, "THE_REVIEW_ANSWERED");
  assert.equal(String((await storedRisk(h, f.acceptRiskId)).decisionReviewDate).slice(0, 10), monthsAfterToday(3), "THE_REVIEW_RENEWS_UNDER_THE_CURRENT_APPETITE");
  assert.equal((await registerAuthority()).reviewIntervalMonths, 3, "THE_REGISTER_READS_THE_CURRENT_INTERVAL");

  await changeSetting(h, "risk-appetite", (value) => {
    value.bands.Moderate.authority = "risk-owner-with-executive-approval";
    return value;
  });
  assert.equal((await registerAuthority()).kind, "risk-owner-with-executive-approval", "THE_REGISTER_FOLLOWS_THE_CURRENT_APPETITE");
  const next = utcDate(1);
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: next });
  const missing = await send(h, h.identities.riskOwner, "POST", `/api/v1/risks/${f.acceptRiskId}/decision_reviews`, {
    outcome: "confirmed", rationale: "Still within appetite.", base: { reviewDate: next },
  });
  assert.deepEqual([missing.status, missing.reason], [409, "REVIEW_AUTHORITY_MISSING"], `NOBODY_NAMED: ${missing.text.slice(0, 300)}`);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: readiness says what a change makes outstanding, and the round says which criteria it follows
 * ------------------------------------------------------------------------------------------------------------------- */

/* One submission readiness row of the analyst detail, by key and, for a risk row, the risk. */
function submissionRow(detail: Json, key: string, riskId?: string): Json | undefined {
  return ((detail.submissionReadiness as Json).requirements as Json[]).find((row) => row.key === key
    && (riskId === undefined ? row.scope === "assessment" : row.destination === `risk-${encodeURIComponent(riskId)}`));
}

test("between rounds, the Admin's bands, review policy and appetite each raise the readiness item they govern, naming what it follows; clearing an unneeded approver removes its item, and submission refuses with the new key (D-11; §6.7)", async () => {
  const h = await harnessPromise;
  // Possible x Moderate (9) stored Moderate: High under { 4, 8, 12 }.
  const moderate = await fixtureWith(h, [{ rating: "Moderate" }], "none");
  assert.equal(submissionRow(await analystDetail(h, moderate.assessmentId), "ratingsFollowScale", moderate.riskIds[0])?.state, "met", "THE_SCALE_BEFORE");
  await changeSetting(h, "risk-scale", (value) => ({ ...value, bands: { lowMax: 4, moderateMax: 8, highMax: 12 } }));
  const scale = submissionRow(await analystDetail(h, moderate.assessmentId), "ratingsFollowScale", moderate.riskIds[0]);
  assert.deepEqual([scale?.state, scale?.follows], ["outstanding", "rating-bands"], "THE_BANDS_RAISE_RATINGS_FOLLOW_THE_SCALE");

  const high = await fixtureWith(h, [{ rating: "High", approver: true }], "none");
  assert.equal(submissionRow(await analystDetail(h, high.assessmentId), "peerApproval"), undefined, "NO_PEER_APPROVAL_FOR_HIGH_UNDER_CRITICAL");
  await changeSetting(h, "review-policy", (value) => ({ ...value, peerApproval: "high" }));
  const peer = submissionRow(await analystDetail(h, high.assessmentId), "peerApproval");
  assert.deepEqual([peer?.state, peer?.follows], ["outstanding", "peer-review"], "THE_POLICY_RAISES_PEER_APPROVAL");
  assert.equal(submissionRow(await analystDetail(h, high.assessmentId), "executiveApprover", high.riskIds[0])?.follows, "risk-appetite", "THE_APPROVER_FOLLOWS_THE_APPETITE");

  await changeSetting(h, "risk-appetite", (value) => {
    value.bands.High.authority = "risk-owner";
    return value;
  });
  const detail = await analystDetail(h, high.assessmentId);
  assert.deepEqual(submissionRow(detail, "executiveApproverNotNeeded", high.riskIds[0]), {
    scope: "risk", key: "executiveApproverNotNeeded", label: "No executive approver needed", state: "outstanding", follows: "risk-appetite",
    riskNumber: (detail.risks as Json[]).find((risk) => risk.documentId === high.riskIds[0])?.riskNumber, destination: `risk-${encodeURIComponent(high.riskIds[0])}`,
  }, "THE_UNNEEDED_APPROVER");
  assert.equal(submissionRow(detail, "executiveApprover", high.riskIds[0]), undefined, "NO_APPROVER_NEEDED_NOW");
  for (const row of ((detail.releaseReadiness as Json).requirements as Json[])) assert.equal(row.follows, null, `RELEASE_${row.key}_FOLLOWS_NOTHING`);
  const refused = await send(h, h.identities.analyst, "POST", `${assessmentPath(high.assessmentId)}/acceptance_rounds`, {});
  assert.deepEqual([refused.status, refused.reason], [409, "SUBMISSION_NOT_READY"], `SUBMIT: ${refused.text.slice(0, 300)}`);
  assert.ok((refused.details?.outstanding as Json[]).some((item) => item.scope === "risk" && item.key === "executiveApproverNotNeeded"), `THE_NEW_KEY_IS_LISTED: ${JSON.stringify(refused.details?.outstanding)}`);
  await ok(h, h.identities.analyst, "PUT", `${assessmentPath(high.assessmentId)}/executive_approvers`, { items: [{ riskId: high.riskIds[0], approverId: null }] }, 200, "CLEAR_THE_APPROVER");
  assert.equal(submissionRow(await analystDetail(h, high.assessmentId), "executiveApproverNotNeeded", high.riskIds[0]), undefined, "CLEARING_REMOVES_THE_ITEM");
});

test("the open round's summary serves its criteria versions and whether they differ from the configuration in force; its authority keeps the snapshot's treatment expectation until the next submission (D-11, D-14; §6.7)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "Moderate" }], "submit");
  const [round] = await roundsOf(h, fixture.assessmentId);
  const summaryOf = async (): Promise<Json> => (await analystDetail(h, fixture.assessmentId)).acceptanceRound as Json;
  const before = await summaryOf();
  assert.deepEqual([before.criteria, before.criteriaDifferFromCurrent], [{ takenAt: new Date(round.openedAt).toISOString(), scaleVersion: 0, appetiteVersion: 0, reviewPolicyVersion: 0 }, false], "BEFORE_A_CHANGE");
  const authorityOf = async (): Promise<Json> => ((await participantRisks(h, h.identities.riskOwner, fixture.assessmentId))[0].authority) as Json;
  assert.equal((await authorityOf()).treatmentExpected, false, "MODERATE_EXPECTS_NO_TREATMENT_UNDER_THE_SNAPSHOT");

  await changeSetting(h, "risk-appetite", (value) => {
    value.bands.Moderate.treatmentExpected = true;
    return value;
  });
  const after = await summaryOf();
  assert.deepEqual([after.criteria, after.criteriaDifferFromCurrent], [before.criteria, true], "AFTER_A_CHANGE");
  assert.equal((await authorityOf()).treatmentExpected, false, "THE_ROUND_KEEPS_ITS_TREATMENT_EXPECTATION");
  const analystRisk = ((await analystDetail(h, fixture.assessmentId)).risks as Json[])[0];
  assert.equal((analystRisk.authority as Json).treatmentExpected, false, "THE_ANALYST_READS_THE_SNAPSHOT_TOO");

  // Recalled and resubmitted, the next round follows the change: Moderate now expects treatment.
  await ok(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "The appetite changed." }, 200, "RECALL");
  const between = await summaryOf();
  assert.deepEqual([between.criteria, between.criteriaDifferFromCurrent], [null, false], "NO_ROUND_OPEN");
  await ok(h, h.identities.analyst, "PATCH", `/api/v1/risks/${fixture.riskIds[0]}`, { residualRatingRationale: "Re-read under the new appetite." }, 200, "RISK_EDIT");
  await ok(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/review`, {}, 200, "REVIEW");
  await ok(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds`, {}, 201, "RESUBMIT");
  const next = await summaryOf();
  assert.deepEqual([(next.criteria as Json).appetiteVersion, next.criteriaDifferFromCurrent], [1, false], "THE_NEXT_ROUND_FOLLOWS_THE_CHANGE");
  assert.equal((await authorityOf()).treatmentExpected, true, "THE_NEXT_ROUND_EXPECTS_TREATMENT");
});

test("a round opened before Phase 22 records no criteria versions, and still says when the configuration in force differs from the code defaults it follows (D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "Moderate" }], {});
  const before = (await analystDetail(h, fixture.assessmentId)).acceptanceRound as Json;
  assert.deepEqual([before.criteria, before.criteriaDifferFromCurrent], [null, false], "UNDER_THE_DEFAULTS");
  await shortenHigh(h, 3);
  const after = (await analystDetail(h, fixture.assessmentId)).acceptanceRound as Json;
  assert.deepEqual([after.criteria, after.criteriaDifferFromCurrent], [null, true], "AFTER_A_CHANGE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 22 verification gap 1 (P22-E3; D-11, D-14): whether an executive approver decides or approves a risk awaiting them
 * follows the authority the round's criteria give its rating, never a fixed Critical: the Requestor's lifecycle facts and
 * the participant's pending acts both read it. The appetite in force here is the code default, so only the snapshot can
 * make High a decide or Critical an approve.
 * ------------------------------------------------------------------------------------------------------------------- */

/* The Requestor's lifecycle facts (My requests and the request header), read through the one batched read. */
async function requestorAcceptanceFacts(h: Harness, requestId: string): Promise<Json> {
  const { loadLifecycleRoundFacts } = require("../src/api/csrm-assessment-request/services/request-lifecycle") as typeof import("../src/api/csrm-assessment-request/services/request-lifecycle");
  const facts = await h.withBackendFixture(async (backend) => loadLifecycleRoundFacts(backend, [requestId]));
  return (facts.get(requestId) as unknown as Json).acceptance as Json;
}

/*
 * Jane's pending decide and approve counts on the assessment, read through My risk assessments' one batched read scoped
 * to this assessment: her whole list would also cover the earlier test's assessment whose snapshot is unreadable on
 * purpose, and that read fails closed (22-07 decision 4).
 */
async function janePendingActs(h: Harness, assessmentId: string): Promise<[unknown, unknown]> {
  const { loadPendingAcceptanceActs } = require("../src/api/csrm-assessment/services/assessment-participation-repository") as typeof import("../src/api/csrm-assessment/services/assessment-participation-repository");
  return h.withBackendFixture(async (backend) => {
    const db = (backend as unknown as { db: { query: (uid: string) => { findOne: (input: unknown) => Promise<{ id: number } | null> } } }).db;
    const assessment = await db.query("api::csrm-assessment.csrm-assessment").findOne({ where: { documentId: assessmentId }, select: ["id"] });
    const jane = await db.query("api::idambox-user.idambox-user").findOne({ where: { documentId: h.users.owner }, select: ["id"] });
    assert.ok(assessment && jane, "JANE_OR_THE_ASSESSMENT_IS_MISSING");
    const acts = (await loadPendingAcceptanceActs(backend, [assessment.id], jane.id)).get(assessment.id);
    assert.ok(acts, "JANE_MISSES_THE_ASSESSMENT");
    return [acts.decide, acts.approve] as [unknown, unknown];
  });
}

/* One risk of `rating` awaiting its executive approver, Jane (the Requestor), in a round opened under `criteria`. */
function awaitingJane(h: Harness, rating: Rating): RiskSpec {
  return { rating, extra: { executiveApprover: h.users.owner, acceptanceState: "awaiting-executive" } };
}

test("22 gap 1: a round whose criteria give High the executive approver's exception counts a High risk awaiting its approver as one they decide, in the Requestor's lifecycle facts and the participant's pending acts (D-11, D-14; P22-E3)", async () => {
  const h = await harnessPromise;
  const criteria = DEFAULT_CRITERIA();
  criteria.appetite.bands.High.authority = "executive-exception";
  const fixture = await fixtureWith(h, [awaitingJane(h, "High")], { criteria });
  const facts = await requestorAcceptanceFacts(h, fixture.requestId);
  assert.deepEqual([facts.requestorDecideCount, facts.requestorApproveCount], [1, 0], "THE_REQUESTOR_DECIDES_THE_HIGH_EXCEPTION");
  assert.deepEqual(await janePendingActs(h, fixture.assessmentId), [1, 0], "THE_PARTICIPANT_DECIDES_THE_HIGH_EXCEPTION");
});

test("22 gap 1: a round whose criteria give Critical the risk owner with the executive approver's approval counts a Critical risk awaiting its approver as one they approve (D-11, D-14; P22-E3)", async () => {
  const h = await harnessPromise;
  const criteria = DEFAULT_CRITERIA();
  criteria.appetite.bands.Critical.authority = "risk-owner-with-executive-approval";
  const fixture = await fixtureWith(h, [awaitingJane(h, "Critical")], { criteria });
  const facts = await requestorAcceptanceFacts(h, fixture.requestId);
  assert.deepEqual([facts.requestorDecideCount, facts.requestorApproveCount], [0, 1], "THE_REQUESTOR_APPROVES_THE_CRITICAL_DECISION");
  assert.deepEqual(await janePendingActs(h, fixture.assessmentId), [0, 1], "THE_PARTICIPANT_APPROVES_THE_CRITICAL_DECISION");
});

test("22 gap 1: under the default criteria a High risk awaiting its approver is still approved and a Critical one decided (D-14)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [awaitingJane(h, "High"), awaitingJane(h, "Critical")], { criteria: DEFAULT_CRITERIA() });
  const facts = await requestorAcceptanceFacts(h, fixture.requestId);
  assert.deepEqual([facts.requestorDecideCount, facts.requestorApproveCount], [1, 1], "THE_DEFAULT_SPLIT");
  assert.deepEqual(await janePendingActs(h, fixture.assessmentId), [1, 1], "THE_DEFAULT_PENDING_SPLIT");
});

/*
 * 22 review (22-VERIFICATION, request-lifecycle.ts:669-673): an open acceptance round is never counted as closed. Two open
 * rounds cannot arise through CSRM (a second submission is refused ACCEPTANCE_ROUND_OPEN), so they are written directly,
 * the higher-numbered first, so the read meets the lower-numbered open round after it.
 */
test("a lower-numbered open acceptance round is not counted as a closed one in the lifecycle facts (22 review, verification request-lifecycle.ts:669-673)", async () => {
  const h = await harnessPromise;
  const fixture = await fixtureWith(h, [{ rating: "Moderate" }], "none");
  for (const number of [2, 1]) {
    await h.createFixtureDocument(ROUND_UID, {
      assessment: fixture.assessmentId, kind: "acceptance", number, openedAt: "2026-11-09T00:01:00.000Z", openedBy: h.users.analyst, criteria: DEFAULT_CRITERIA(),
    });
  }
  const facts = await requestorAcceptanceFacts(h, fixture.requestId);
  assert.deepEqual([facts.openNumber, facts.closedCount], [2, 0], "THE_HIGHEST_OPEN_ROUND_AND_NONE_CLOSED");
});
