import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Knex } from "knex";

import { loadHistoryFacts, type HistoryStrapi } from "../src/api/csrm-assessment/services/assessment-history";
import { decideForReleaseAndClose, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.2 the assessment history on a mounted Strapi (D-03, D-10, D-15, D-19, D-20, D-22, D-26; ASSESS-26 criterion
 * 4; SC4; docs/contract-gaps/phase-17.2-contest-points.md "Comparisons and History"). GET
 * /api/v1/risk_assessments/{assessmentId}/history serves structured events of a closed kind vocabulary grouped in round
 * windows, newest window first and events oldest first, each with who, their parts and when. Participants read it from
 * the gate on and through the released record without the analyst-only facts; analysts also read the review log and
 * each rework period's changed risks, between rounds. Maya and a former participant read 404, the service identity 403.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[]; riskNumbers: string[] };
type Reply = { status: number; data: Json | null; text: string };

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  let parsed: { data?: Json | null } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: response.status, data: parsed?.data ?? null, text };
}

function ok(reply: Reply, status: number, label: string): Json {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
  assert.ok(reply.data, `${label}_NO_DATA`);
  return reply.data;
}

function refused(reply: Reply, status: number, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
  assert.equal(reply.data, null, `${label}_DATA: ${reply.text.slice(0, 300)}`);
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const historyPath = (assessmentId: string, query = "") => `${base(assessmentId)}/history${query}`;
const pointsPath = (assessmentId: string) => `${base(assessmentId)}/contest_points`;

const ROUND_1_MESSAGE = "Please decide by Friday.";
const SEND_BACK_MESSAGE = "Point 1 needs the plan owner changed.";
const POINT_1_REASON = "Payroll Operations, not IT, must implement the signing with the bank's tool";
const POINT_2_REASON = "Is Moderate right for the payroll exposure?";
const JANE_REPLY = "Which bank tool is meant?";
const KEPT_ANSWER = "Moderate stands: the residual exposure is within appetite.";
const CHANGED_ANSWER = "Payroll Operations now implements the signing with the bank's tool.";

let sequence = 0;

/*
 * An assessment of its own on Jane's request, assigned to Bob, reviewed before submission (2026-11-09) and ready to
 * submit, with two active Moderate Risks owned by the risk owner (so Jane, the Requestor, owns and approves none), each
 * with a recommended Accept and a treatment plan and no executive approver.
 */
async function readyFixture(h: Harness, options: { risks?: Json[] } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-HIST-${number}`, title: `History request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-HIS${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The history fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  const riskNumbers: string[] = [];
  for (let index = 0; index < Math.max(2, options.risks?.length ?? 0); index += 1) {
    const riskNumber = `R-HIS-${number}-${index + 1}`;
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber, riskStatement: `History fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
      ...options.risks?.[index],
    }));
    riskNumbers.push(riskNumber);
  }
  return { requestId, assessmentId, riskIds, riskNumbers };
}

async function submit(h: Harness, fixture: Fixture, body: Json = {}, label = "SUBMIT"): Promise<Json> {
  return ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, body), 201, label);
}

async function raised(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Json> {
  return ok(await send(h, identity, "POST", pointsPath(fixture.assessmentId), { roundNumber, target, reason }), 201, "RAISE");
}

async function answer(h: Harness, fixture: Fixture, pointNumber: number, outcome: "changed" | "kept", body: string, expectedSequence: number): Promise<void> {
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/${pointNumber}/answers`, { outcome, body, expectedSequence }), 201, `ANSWER_${pointNumber}`);
}

/*
 * SC4's story: Bob marks the assessment reviewed and opens round 1 with a message; the risk owner decides both risks; the risk owner raises point 1 on
 * R-002's treatment plan and Jane point 2 on the overall rating; Jane replies to point 1; Bob answers point 2 kept; the
 * risk owner sends the assessment back with a message; Bob answers point 1 changed after the return, edits R-002's
 * plan, marks the assessment reviewed and submits: round 2 opens with a void on R-002.
 */
async function twoRoundStory(h: Harness): Promise<Fixture> {
  const fixture = await readyFixture(h);
  // R3 (BR-06): the review the first round is submitted on, recorded in the review log before the round opens.
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED_BEFORE_ROUND_1");
  await submit(h, fixture, { message: ROUND_1_MESSAGE }, "SUBMIT_ROUND_1");
  const items = fixture.riskIds.map((riskId) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." }));
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items }), 200, "OWNER_DECIDES");
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[1], field: "treatmentPlan" }, POINT_1_REASON);
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "overallRating" }, POINT_2_REASON);
  ok(await send(h, h.identities.owner, "POST", `${pointsPath(fixture.assessmentId)}/1/replies`, { body: JANE_REPLY, expectedSequence: 0 }), 201, "JANE_REPLIES");
  await answer(h, fixture, 2, "kept", KEPT_ANSWER, 0);
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/return`, { message: SEND_BACK_MESSAGE }), 200, "SEND_BACK");
  await answer(h, fixture, 1, "changed", CHANGED_ANSWER, 1);
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${fixture.riskIds[1]}`, { treatmentPlan: "Payroll Operations implements the signing with the bank's tool." });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text.slice(0, 300)}`);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  await submit(h, fixture, {}, "SUBMIT_ROUND_2");
  return fixture;
}

async function historyOf(h: Harness, identity: string, fixture: Fixture, query = ""): Promise<{ windows: Json[]; earlierWindowCount: number }> {
  const data = ok(await send(h, identity, "GET", historyPath(fixture.assessmentId, query)), 200, `HISTORY${query}`);
  assert.deepEqual(Object.keys(data).sort(), ["earlierWindowCount", "windows"], "HISTORY_KEYS");
  return data as { windows: Json[]; earlierWindowCount: number };
}

const eventsOf = (window: Json): Json[] => window.events as Json[];
const kindsOf = (window: Json): string[] => eventsOf(window).map((event) => event.kind as string);

/* Every event names who (a resolved name, or null only for a rework row), their parts and when, oldest first. */
function assertWhoPartsAndWhen(windows: readonly Json[], label: string): void {
  for (const window of windows) {
    const events = eventsOf(window);
    for (const event of events) {
      assert.equal(typeof event.at, "string", `${label}_AT_${event.kind}`);
      assert.ok(Array.isArray(event.parts), `${label}_PARTS_${event.kind}`);
      if (event.kind !== "rework-risks-changed") {
        assert.ok(typeof event.actorName === "string" && event.actorName.length > 0, `${label}_WHO_${event.kind}`);
        assert.ok((event.parts as unknown[]).length > 0, `${label}_PART_${event.kind}`);
      }
    }
    const times = events.map((event) => Date.parse(event.at as string));
    assert.deepEqual(times, [...times].sort((left, right) => left - right), `${label}_OLDEST_FIRST`);
  }
}

test("Jane reads both rounds newest first: round 2's opening and the void on R-002 with its comparison, then round 1's story oldest first, both points with the reply and the answers, the return with its message and part, and the changed answer after it, each with who, part and when (D-15; ASSESS-26 criterion 4; SC4)", async () => {
  const h = await harnessPromise;
  const fixture = await twoRoundStory(h);
  const history = await historyOf(h, h.identities.owner, fixture);
  assert.equal(history.earlierWindowCount, 0, "NO_EARLIER_WINDOW");
  assert.equal(history.windows.length, 2, `TWO_WINDOWS: ${JSON.stringify(history.windows.map((window) => [window.kind, (window.round as Json).number]))}`);
  const [second, first] = history.windows;
  assert.deepEqual([second.kind, second.between, (second.round as Json).kind, (second.round as Json).number, (second.round as Json).outcome],
    ["round", null, "acceptance", 2, null], "ROUND_2_WINDOW");
  assert.deepEqual([first.kind, (first.round as Json).number, (first.round as Json).outcome], ["round", 1, "returned"], "ROUND_1_WINDOW");
  assertWhoPartsAndWhen(history.windows, "JANE");

  // Round 2: its opening, then the void of the risk owner's decision on R-002, compared with the risk now.
  assert.deepEqual(kindsOf(second), ["acceptance-round-opened", "decision-voided"], "ROUND_2_EVENTS");
  const [opened2, voided] = eventsOf(second);
  assert.deepEqual([opened2.actorName, opened2.parts, opened2.roundNumber, opened2.message], ["Bob Doe", ["security-analyst"], 2, null], "ROUND_2_OPENED");
  assert.deepEqual([voided.riskId, voided.riskNumber, voided.roundNumber, voided.voidCause, voided.actorName, voided.parts],
    [fixture.riskIds[1], fixture.riskNumbers[1], 2, "risk-changed", "Risk Owner", ["risk-owner"]], "THE_VOID");
  assert.deepEqual(voided.decision, { act: "decide", choice: "Accept", revision: 1, roundNumber: 1, approvesOwnerName: null }, "THE_VOIDED_DECISION");
  const comparison = voided.comparison as Json | null;
  assert.ok(comparison && Array.isArray(comparison.fields), "THE_VOID_HAS_A_COMPARISON");
  assert.ok((comparison.fields as Json[]).some((field) => field.key === "treatmentPlan" && field.state === "changed"), `THE_PLAN_CHANGED: ${JSON.stringify(comparison)}`);
  assert.ok(!("fingerprint" in voided) && !("snapshot" in voided), "NO_FINGERPRINT_OR_SNAPSHOT");
  // The one projector: the history's comparison is the acceptance read's own for the same void row.
  const acceptance = ok(await send(h, h.identities.owner, "GET", `${base(fixture.assessmentId)}/acceptance_rounds`), 200, "ACCEPTANCE_READ");
  const voidRow = (acceptance.decisions as Json[]).find((row) => row.act === "void");
  assert.deepEqual(voided.comparison, voidRow?.comparison, "THE_HISTORY_AND_THE_ACCEPTANCE_READ_AGREE");

  // Round 1, oldest first: the whole story, the changed answer after the return.
  assert.deepEqual(kindsOf(first), [
    "acceptance-round-opened", "decision-recorded", "decision-recorded", "contest-point-raised", "contest-point-raised",
    "contest-point-replied", "contest-point-answered", "acceptance-round-returned", "contest-point-answered",
  ], "ROUND_1_EVENTS");
  const [opened1, decided1, decided2, raised1, raised2, replied, kept, returned, changed] = eventsOf(first);
  assert.deepEqual([opened1.actorName, opened1.parts, opened1.roundNumber, opened1.message], ["Bob Doe", ["security-analyst"], 1, ROUND_1_MESSAGE], "ROUND_1_OPENED");
  assert.deepEqual([decided1.riskId, decided2.riskId].sort(), [...fixture.riskIds].sort(), "BOTH_DECISIONS");
  for (const decided of [decided1, decided2]) {
    assert.deepEqual([decided.actorName, decided.parts, decided.roundNumber], ["Risk Owner", ["risk-owner"], 1], "DECIDED_BY_THE_RISK_OWNER");
    assert.deepEqual(decided.decision, { act: "decide", choice: "Accept", revision: 1, roundNumber: 1, approvesOwnerName: null }, "THE_DECISION");
  }
  assert.deepEqual([raised1.pointNumber, raised1.text, raised1.actorName, raised1.parts, raised1.roundNumber], [1, POINT_1_REASON, "Risk Owner", ["risk-owner"], 1], "POINT_1_RAISED");
  assert.ok(typeof raised1.targetLabel === "string" && (raised1.targetLabel as string).length > 0, "POINT_1_TARGET_LABEL");
  assert.deepEqual([raised2.pointNumber, raised2.text, raised2.actorName, raised2.parts], [2, POINT_2_REASON, "Jane Doe", ["requestor"]], "POINT_2_RAISED");
  assert.deepEqual([replied.pointNumber, replied.text, replied.actorName, replied.parts], [1, JANE_REPLY, "Jane Doe", ["requestor"]], "JANE_REPLIED");
  assert.deepEqual([kept.pointNumber, kept.answerOutcome, kept.text, kept.actorName, kept.parts], [2, "kept", KEPT_ANSWER, "Bob Doe", ["security-analyst"]], "POINT_2_KEPT");
  assert.deepEqual([returned.message, returned.actorName, returned.parts, returned.roundNumber], [SEND_BACK_MESSAGE, "Risk Owner", ["risk-owner"], 1], "THE_RETURN");
  assert.deepEqual([changed.pointNumber, changed.answerOutcome, changed.text, changed.actorName], [1, "changed", CHANGED_ANSWER, "Bob Doe"], "POINT_1_CHANGED_AFTER_THE_RETURN");
  assert.ok(Date.parse(changed.at as string) > Date.parse(returned.at as string), "THE_CHANGED_ANSWER_IS_AFTER_THE_RETURN");

  // A participant never reads the analyst-only kinds.
  const kinds = history.windows.flatMap(kindsOf);
  assert.ok(!kinds.includes("review-logged") && !kinds.includes("rework-risks-changed"), "NO_ANALYST_ONLY_EVENT");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 17.2-08 Task 2: what each reader sees: analyst extras, participant exclusions, filters, windows and refusals (D-03,
 * D-10, D-15, D-19, D-26)
 * ------------------------------------------------------------------------------------------------------------------- */

test("Bob reads the same history with the review log and a 'Between rounds 1 and 2' window holding the changed answer and the rework listing R-002; Jane's read has neither (D-15; 17.2-UI-SPEC §9)", async () => {
  const h = await harnessPromise;
  const fixture = await twoRoundStory(h);
  const bob = await historyOf(h, h.identities.analyst, fixture);
  assert.deepEqual(bob.windows.map((window) => [window.kind, (window.round as Json).number, window.between]),
    [["round", 2, null], ["between", 1, { fromRoundNumber: 1, toRoundNumber: 2 }], ["round", 1, null]], "BOB_WINDOWS");
  assertWhoPartsAndWhen(bob.windows, "BOB");
  const [, between, first] = bob.windows;
  // Round 1's group ends with its own close; everything after the return reads between rounds.
  assert.equal(kindsOf(first)[kindsOf(first).length - 1], "acceptance-round-returned", "THE_RETURN_CLOSES_ROUND_1'S_GROUP");
  // R3 (BR-06; the record's amendment of 2026-11-18): the review before the first round opens round 1's group, oldest
  // first, before the round's opening; nothing between rounds reads in round 1.
  assert.deepEqual(kindsOf(first).slice(0, 2), ["review-logged", "acceptance-round-opened"], "THE_FIRST_REVIEW_OPENS_ROUND_1'S_GROUP");
  assert.deepEqual([eventsOf(first)[0].reviewAction, eventsOf(first)[0].actorName], ["reviewed", "Bob Doe"], "THE_FIRST_REVIEW_IS_BOB'S_MARK_REVIEWED");
  assert.equal(kindsOf(first).filter((kind) => kind === "review-logged").length, 1, "ONLY_THE_PRE_ROUND_REVIEW_IN_ROUND_1");
  assert.ok(!kindsOf(first).includes("rework-risks-changed"), "NO_REWORK_IN_ROUND_1");
  const betweenEvents = eventsOf(between);
  assert.deepEqual([...new Set(kindsOf(between))].sort(), ["contest-point-answered", "review-logged", "rework-risks-changed"], `BETWEEN_KINDS: ${kindsOf(between)}`);
  const changed = betweenEvents.find((event) => event.kind === "contest-point-answered");
  assert.deepEqual([changed?.pointNumber, changed?.answerOutcome, changed?.text], [1, "changed", CHANGED_ANSWER], "THE_CHANGED_ANSWER_READS_BETWEEN_ROUNDS");
  const reviews = betweenEvents.filter((event) => event.kind === "review-logged");
  assert.deepEqual(reviews.map((event) => event.reviewAction), ["withdrawn", "reviewed"], "THE_EDIT_WITHDREW_THE_REVIEW_THEN_BOB_MARKED_IT_REVIEWED");
  assert.deepEqual([reviews[0].riskId, reviews[0].riskNumber, reviews[0].actorName, reviews[0].parts], [fixture.riskIds[1], fixture.riskNumbers[1], "Bob Doe", ["security-analyst"]], "THE_WITHDRAWAL_NAMES_THE_EDITED_RISK");
  // Phase 18 (ruling 2): the withdrawal serves the review log's edit kind, here a single risk PATCH's `fields`.
  assert.equal(reviews[0].reviewEditKind, "fields", "THE_WITHDRAWAL_SERVES_ITS_EDIT_KIND");
  assert.equal(reviews[1].reviewEditKind, null, "A_REVIEW_SERVES_NO_EDIT_KIND");
  const rework = betweenEvents.find((event) => event.kind === "rework-risks-changed");
  assert.deepEqual(rework?.changedRisks, [{ riskId: fixture.riskIds[1], riskNumber: fixture.riskNumbers[1] }], "THE_REWORK_LISTS_R-002");
  assert.equal(rework?.roundNumber, 1, "THE_REWORK_PERIOD_FOLLOWS_ROUND_1");

  // Jane: no analyst-only event and no between window; the changed answer stays at the end of round 1's story.
  const jane = await historyOf(h, h.identities.owner, fixture);
  assert.deepEqual(jane.windows.map((window) => window.kind), ["round", "round"], "JANE_HAS_NO_BETWEEN_WINDOW");
  const janeKinds = jane.windows.flatMap(kindsOf);
  assert.ok(!janeKinds.includes("review-logged") && !janeKinds.includes("rework-risks-changed"), "JANE_HAS_NO_ANALYST_ONLY_EVENT");
  assert.ok(!JSON.stringify(jane).includes("reviewAction") && !JSON.stringify(jane).includes("changedRisks") && !JSON.stringify(jane).includes("reviewEditKind"), "JANE_HAS_NO_ANALYST_ONLY_KEY");
});

test("a risk withdrawn between rounds: its decisions and its risk-withdrawn void are absent from Jane's read and present in Bob's; the point raised on it stays in Jane's read with its target label and no withdrawal reason, actor or time (D-10, D-15; 17.1 D-39)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  await submit(h, fixture, {}, "SUBMIT_ROUND_1");
  const [withdrawn, kept] = fixture.riskIds;
  const items = fixture.riskIds.map((riskId) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." }));
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items }), 200, "OWNER_DECIDES");
  const point = await raised(h, h.identities.owner, fixture, { kind: "risk", riskId: withdrawn }, "Why is this risk in scope at all?");
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "Reworking the scope" }), 200, "RECALL");
  const WITHDRAWAL_REASON = "Out of scope: the payroll bank link is decommissioned";
  const withdrawal = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/risk_withdrawals`, { riskIds: [withdrawn], reason: WITHDRAWAL_REASON });
  assert.equal(withdrawal.status, 200, `WITHDRAW: ${withdrawal.text.slice(0, 300)}`);

  const jane = await historyOf(h, h.identities.owner, fixture);
  const janeEvents = jane.windows.flatMap(eventsOf);
  assert.ok(!janeEvents.some((event) => event.riskId === withdrawn), "NO_EVENT_ON_THE_WITHDRAWN_RISK_FOR_JANE");
  assert.ok(!janeEvents.some((event) => event.kind === "decision-voided"), "NO_WITHDRAWAL_VOID_FOR_JANE");
  assert.deepEqual(janeEvents.filter((event) => event.kind === "decision-recorded").map((event) => event.riskId), [kept], "ONLY_THE_KEPT_RISK'S_DECISION");
  const janePoint = janeEvents.find((event) => event.kind === "contest-point-raised");
  assert.ok(janePoint, "THE_POINT_ON_THE_WITHDRAWN_RISK_STAYS");
  assert.deepEqual(Object.keys(janePoint).sort(), ["actorName", "at", "kind", "parts", "pointNumber", "roundNumber", "targetLabel", "text"], "THE_POINT_EVENT'S_KEYS");
  assert.equal(janePoint.targetLabel, (point.target as Json).label, "THE_SNAPSHOT'S_LABEL");
  assert.ok(!JSON.stringify(jane).includes(WITHDRAWAL_REASON), "NO_WITHDRAWAL_REASON_FOR_JANE");
  assert.ok(!/withdrawnAt|withdrawnBy|withdrawalReason/u.test(JSON.stringify(jane)), "NO_WITHDRAWAL_FACT_KEY_FOR_JANE");

  const bob = await historyOf(h, h.identities.analyst, fixture);
  const bobEvents = bob.windows.flatMap(eventsOf);
  assert.deepEqual(bobEvents.filter((event) => event.kind === "decision-recorded").map((event) => event.riskId).sort(), [...fixture.riskIds].sort(), "BOB_READS_BOTH_DECISIONS");
  const voids = bobEvents.filter((event) => event.kind === "decision-voided");
  assert.deepEqual(voids.map((event) => [event.riskId, event.voidCause, event.actorName]), [[withdrawn, "risk-withdrawn", "Risk Owner"]], "BOB_READS_THE_WITHDRAWAL'S_VOID");
  assert.ok(bobEvents.some((event) => event.kind === "contest-point-raised" && event.pointNumber === 1), "BOB_READS_THE_POINT");
});

test("show and rounds narrow the read: contest-points keeps only contest kinds, decisions-and-rounds only round and decision kinds; with three windows rounds=recent returns two and earlierWindowCount 1 and rounds=all returns three; any other key or value is 400 (D-15)", async () => {
  const h = await harnessPromise;
  const fixture = await twoRoundStory(h);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/2/recall`, { reason: "One more pass on the plan" }), 200, "RECALL_ROUND_2");
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED_AGAIN");
  await submit(h, fixture, {}, "SUBMIT_ROUND_3");

  const recent = await historyOf(h, h.identities.owner, fixture);
  assert.deepEqual(recent.windows.map((window) => (window.round as Json).number), [3, 2], "RECENT_IS_THE_TWO_NEWEST");
  assert.equal(recent.earlierWindowCount, 1, "ONE_EARLIER_WINDOW");
  const all = await historyOf(h, h.identities.owner, fixture, "?rounds=all");
  assert.deepEqual(all.windows.map((window) => (window.round as Json).number), [3, 2, 1], "ALL_IS_EVERY_WINDOW");
  assert.equal(all.earlierWindowCount, 0, "NO_EARLIER_WINDOW_WITH_ALL");
  assert.deepEqual(await historyOf(h, h.identities.owner, fixture, "?rounds=recent&show=everything"), recent, "THE_DEFAULTS_ARE_RECENT_AND_EVERYTHING");

  const contest = await historyOf(h, h.identities.analyst, fixture, "?rounds=all&show=contest-points");
  const contestKinds = contest.windows.flatMap(kindsOf);
  assert.ok(contestKinds.length > 0 && contestKinds.every((kind) => kind.startsWith("contest-point-")), `ONLY_CONTEST_KINDS: ${contestKinds}`);
  const rounds = await historyOf(h, h.identities.analyst, fixture, "?show=decisions-and-rounds&rounds=all");
  const roundKinds = rounds.windows.flatMap(kindsOf);
  assert.ok(roundKinds.includes("decision-voided") && roundKinds.includes("acceptance-round-recalled"), `ROUND_AND_DECISION_KINDS: ${roundKinds}`);
  assert.ok(roundKinds.every((kind) => kind.startsWith("acceptance-round-") || kind.startsWith("response-") || kind.startsWith("decision-")), `ONLY_ROUND_AND_DECISION_KINDS: ${roundKinds}`);

  for (const query of ["?show=comments", "?rounds=newest", "?rounds=all&rounds=recent", "?page=2", "?show[$eq]=everything", "?rounds="]) {
    refused(await send(h, h.identities.owner, "GET", historyPath(fixture.assessmentId, query)), 400, `QUERY_${query}`);
  }
});

test("Maya reads 404 before submission, during a round and after release, a participant before the gate and a former participant 404 and the service identity 403, with persistence deep-equal; after release and close the history ends with acceptance-round-completed and reads the same for Jane and the risk owner (D-15, D-19; G-12)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const persistence = async () => {
    const read = await h.withBackendFixture(async (backend) => {
      type Documents = { findMany: (query: Json) => Promise<Json[]> };
      const documents = (uid: string) => (backend as unknown as { documents: (uid: string) => Documents }).documents(uid);
      const filters = { assessment: { documentId: { $eq: fixture.assessmentId } } };
      return Promise.all([
        documents("api::csrm-assessment-round.csrm-assessment-round").findMany({ filters, sort: ["id:asc"] }),
        documents("api::csrm-risk-decision.csrm-risk-decision").findMany({ filters, sort: ["id:asc"] }),
        documents("api::csrm-contest-point.csrm-contest-point").findMany({ filters, sort: ["id:asc"] }),
        documents(ASSESSMENT_UID).findMany({ filters: { documentId: { $eq: fixture.assessmentId } } }),
      ]);
    });
    return JSON.stringify(read);
  };
  const outsiders = async (stage: string) => {
    const before = await persistence();
    const maya = await send(h, h.identities.otherRequestor, "GET", historyPath(fixture.assessmentId));
    refused(maya, 404, `MAYA_${stage}`);
    // TS-03: Maya's refusal reads exactly as her read of an assessment id no record holds.
    const fabricated = await send(h, h.identities.otherRequestor, "GET", historyPath("e2emissingrecord00000000"));
    assert.deepEqual([maya.status, JSON.parse(maya.text)], [fabricated.status, JSON.parse(fabricated.text)], `MAYA_READS_AS_MISSING_${stage}`);
    refused(await send(h, h.identities.otherRequestor, "GET", historyPath(fixture.assessmentId, "?rounds=all")), 404, `MAYA_ALL_${stage}`);
    refused(await send(h, h.identities.serviceAnalystAgent, "GET", historyPath(fixture.assessmentId)), 403, `SERVICE_${stage}`);
    assert.equal(await persistence(), before, `PERSISTENCE_${stage}`);
  };
  await outsiders("BEFORE_SUBMISSION");
  refused(await send(h, h.identities.owner, "GET", historyPath(fixture.assessmentId)), 404, "JANE_BEFORE_THE_GATE");
  refused(await send(h, h.identities.analyst, "GET", historyPath("no-such-assessment")), 404, "UNKNOWN_ASSESSMENT");

  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  await outsiders("DURING_THE_ROUND");
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/release`, tokens), 200, "RELEASE_AND_CLOSE");
  await outsiders("AFTER_RELEASE");

  const jane = await historyOf(h, h.identities.owner, fixture);
  const owner = await historyOf(h, h.identities.riskOwner, fixture);
  assert.deepEqual(owner, jane, "JANE_AND_THE_RISK_OWNER_READ_THE_SAME_HISTORY");
  assert.equal(jane.windows.length, 1, "ONE_ROUND");
  const completed = eventsOf(jane.windows[0])[eventsOf(jane.windows[0]).length - 1];
  assert.deepEqual([completed?.kind, completed?.actorName, completed?.parts, completed?.roundNumber], ["acceptance-round-completed", "Bob Doe", ["security-analyst"], 1], "RELEASE_AND_CLOSE_ENDS_THE_STORY");
  assert.equal((jane.windows[0].round as Json).outcome, "completed", "THE_ROUND_IS_COMPLETED");
  // BR-01: release and close ends the rounds, so the analyst's read has no period between rounds after it, and release's
  // own risk writes are never rework.
  const bob = await historyOf(h, h.identities.analyst, fixture);
  assert.deepEqual(bob.windows.map((window) => [window.kind, (window.round as Json).number, (window.round as Json).outcome]), [["round", 1, "completed"]], "BOB_HAS_NO_BETWEEN_WINDOW_AFTER_RELEASE");
  assert.ok(!bob.windows.flatMap(eventsOf).some((event) => event.kind === "rework-risks-changed" && event.roundNumber === 1), "NO_REWORK_FOR_THE_COMPLETED_ROUND");
  assert.equal(kindsOf(bob.windows[0]).at(-1), "acceptance-round-completed", "BOB'S_STORY_ENDS_WITH_RELEASE_AND_CLOSE");

  // Renamed off both risks, the risk owner no longer takes part and reads 404; Jane still reads it.
  for (const riskId of fixture.riskIds) await h.setRiskOwnerFixture(riskId, h.users.executiveApprover);
  refused(await send(h, h.identities.riskOwner, "GET", historyPath(fixture.assessmentId)), 404, "FORMER_PARTICIPANT");
  assert.deepEqual(await historyOf(h, h.identities.owner, fixture), jane, "JANE_STILL_READS_IT");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 17.2-08 Task 3: the history at volume, under the event cap and the query bound (D-15, D-26; research §4 "Volume";
 * T-17.2-27)
 * ------------------------------------------------------------------------------------------------------------------- */

const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";

/* The history's own reads (research §4's table and the batched people lookup) are bounded by this many queries. */
const HISTORY_FACT_QUERY_MAX = 12;
/* One rounds=all read of the volume assessment completes within this many milliseconds on the test database. */
const HISTORY_READ_BUDGET_MS = 5_000;

type JoinTable = { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } };
type ModelMeta = { tableName: string; attributes: Record<string, { columnName?: string; joinTable?: JoinTable }> };
type Database = { connection: Knex; metadata: { get: (uid: string) => ModelMeta } };

const databaseOf = (backend: unknown): Database => (backend as { db: Database }).db;
const HOUR = 3_600_000;

/* The knex query counter: every query the connection emits while `action` runs. */
async function countingQueries<T>(h: Harness, action: (backend: unknown) => Promise<T>): Promise<{ result: T; queries: number }> {
  return h.withBackendFixture(async (backend) => {
    const connection = databaseOf(backend).connection;
    let queries = 0;
    const count = () => {
      queries += 1;
    };
    connection.on("query", count);
    try {
      const result = await action(backend);
      return { result, queries };
    } finally {
      connection.removeListener("query", count);
    }
  });
}

/*
 * `count` more replies on stored points, cloned in bulk from one entry written through the Document Service (its row,
 * its point link and its author link, each with only the entry's own facts changed), so the volume arrangement takes
 * seconds. Each spec names the point's row id, the reply's sequence and its time.
 */
async function cloneReplies(h: Harness, templateEntryId: string, replies: ReadonlyArray<{ pointRowId: number; sequence: number; postedAt: Date }>): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    const { connection, metadata } = databaseOf(backend);
    const model = metadata.get(ENTRY_UID);
    const column = (attribute: string) => model.attributes[attribute].columnName as string;
    const template = await connection(model.tableName).where(column("documentId"), templateEntryId).first() as Json;
    assert.ok(template, "TEMPLATE_ENTRY");
    const { id: _templateId, ...templateRow } = template;
    const prefix = `hist${Date.now().toString(36)}x`;
    // Each time in the stored form of the template's own (epoch milliseconds or text), as the driver binds it.
    const storedTime = (at: Date): number | string => (typeof template[column("postedAt")] === "number" ? at.getTime() : at.toISOString());
    const rows = replies.map((reply, index) => ({
      ...templateRow,
      [column("documentId")]: `${prefix}${index}`,
      [column("sequence")]: reply.sequence,
      [column("body")]: `Volume reply ${reply.sequence}`,
      [column("postedAt")]: storedTime(reply.postedAt),
    }));
    await connection.batchInsert(model.tableName, rows, 50);
    const inserted = await connection(model.tableName).where(column("documentId"), "like", `${prefix}%`).select("id", column("documentId")) as Json[];
    const idOf = new Map(inserted.map((row) => [row[column("documentId")], row.id]));
    assert.equal(idOf.size, replies.length, "EVERY_REPLY_INSERTED");
    for (const attribute of ["point", "author"] as const) {
      const link = model.attributes[attribute].joinTable as JoinTable;
      const templateLink = await connection(link.name).where(link.joinColumn.name, template.id as number).first() as Json;
      assert.ok(templateLink, `TEMPLATE_${attribute}_LINK`);
      const { id: _linkId, ...linkRow } = templateLink;
      const links = replies.map((reply, index) => ({
        ...linkRow,
        [link.joinColumn.name]: idOf.get(`${prefix}${index}`),
        ...(attribute === "point" ? { [link.inverseJoinColumn.name]: reply.pointRowId } : {}),
      }));
      await connection.batchInsert(link.name, links, 100);
    }
  });
}

type VolumeShape = { risks: number; roundsOfPoints: number[]; repliesPerPoint: number };

/*
 * A long, contested assessment written directly: `shape.risks` Moderate risks owned in turn by three deciders (the risk
 * owner, the executive approver and Jane), three acceptance rounds (returned, recalled, open), one decision by each
 * risk's owner in every round, and per round its points (`roundsOfPoints[r]`) raised in turn by the deciders, each with
 * `repliesPerPoint` replies.
 */
async function volumeFixture(h: Harness, shape: VolumeShape): Promise<Fixture & { start: number }> {
  const deciders = [h.users.riskOwner, h.users.executiveApprover, h.users.owner];
  const fixture = await readyFixture(h, { risks: Array.from({ length: shape.risks }, (_, index) => ({ riskOwner: deciders[index % 3] })) });
  const start = Date.parse("2026-11-01T00:00:00.000Z");
  const roundIds: string[] = [];
  for (const [index, closing] of [["returned", h.users.riskOwner], ["recalled", h.users.analyst], [null, null]].entries()) {
    const openedAt = start + index * 10 * HOUR;
    roundIds.push(await h.createFixtureDocument(ROUND_UID, {
      assessment: fixture.assessmentId, kind: "acceptance", number: index + 1, openedAt: new Date(openedAt).toISOString(), openedBy: h.users.analyst,
      message: `Volume round ${index + 1}`,
      ...(closing[0] === null ? {} : {
        closedAt: new Date(openedAt + 8 * HOUR).toISOString(), closedBy: closing[1], outcome: closing[0], outcomeReason: `Volume close ${index + 1}`,
        ...(closing[0] === "returned" ? { closedByParts: { schemaVersion: 1, parts: ["risk-owner"] } } : {}),
      }),
    }));
  }
  for (const [round, roundId] of roundIds.entries()) {
    for (const [index, riskId] of fixture.riskIds.entries()) {
      await h.createFixtureDocument(DECISION_UID, {
        risk: riskId, assessment: fixture.assessmentId, round: roundId, actor: deciders[index % 3], part: "risk-owner", act: "decide",
        choice: "Accept", rationale: "Within appetite for this quarter.", revision: 1, recordedAt: new Date(start + round * 10 * HOUR + HOUR + index * 1_000).toISOString(),
      });
    }
  }
  let number = 0;
  const points: Array<{ documentId: string; raisedAt: number }> = [];
  for (const [round, count] of shape.roundsOfPoints.entries()) {
    for (let index = 0; index < count; index += 1) {
      number += 1;
      const raisedAt = start + round * 10 * HOUR + 2 * HOUR + index * 60_000;
      points.push({ raisedAt, documentId: await h.createFixtureDocument(POINT_UID, {
        assessment: fixture.assessmentId, round: roundIds[round], number, raisedBy: deciders[index % 3], raiserParts: ["risk-owner"],
        raisedAt: new Date(raisedAt).toISOString(), targetKind: "assessment-field", targetField: "summary", targetSnapshot: { schemaVersion: 0 },
        reason: `Volume point ${number}: is the summary complete?`, status: "open",
      }) });
    }
  }
  if (shape.repliesPerPoint > 0 && points.length > 0) {
    const template = await h.createFixtureDocument(ENTRY_UID, {
      point: points[0].documentId, sequence: 1, kind: "reply", author: h.users.owner, authorParts: ["requestor"], body: "Volume reply 1",
      postedAt: new Date(points[0].raisedAt + 1_000).toISOString(), viaUndo: false,
    });
    const rowIds = await h.withBackendFixture(async (backend) => {
      type Documents = { findMany: (query: Json) => Promise<Json[]> };
      const stored = await (backend as unknown as { documents: (uid: string) => Documents }).documents(POINT_UID).findMany({
        filters: { assessment: { documentId: { $eq: fixture.assessmentId } } }, fields: ["documentId"], limit: 10_000,
      });
      return new Map(stored.map((row) => [row.documentId as string, row.id as number]));
    });
    const replies = points.flatMap((point, pointIndex) => Array.from({ length: shape.repliesPerPoint }, (_, index) => ({
      pointRowId: rowIds.get(point.documentId) as number, sequence: index + 1, postedAt: new Date(point.raisedAt + (index + 1) * 1_000),
    })).filter((reply) => !(pointIndex === 0 && reply.sequence === 1)));
    await cloneReplies(h, template, replies);
  }
  return { ...fixture, start };
}

async function assessmentRow(h: Harness, assessmentId: string): Promise<{ id: number; reviewLog: unknown }> {
  return h.withBackendFixture(async (backend) => {
    type Documents = { findOne: (query: Json) => Promise<Json | null> };
    const row = await (backend as unknown as { documents: (uid: string) => Documents }).documents(ASSESSMENT_UID).findOne({ documentId: assessmentId });
    assert.ok(row && typeof row.id === "number", "ASSESSMENT_ROW");
    return { id: row.id as number, reviewLog: row.reviewLog };
  });
}

/* One rounds=all read through the mounted route, timed, with the queries it took counted. */
async function timedRead(h: Harness, identity: string, fixture: Fixture): Promise<{ history: { windows: Json[]; earlierWindowCount: number }; ms: number; queries: number }> {
  const started = performance.now();
  const { result, queries } = await countingQueries(h, () => historyOf(h, identity, fixture, "?rounds=all"));
  return { history: result, ms: performance.now() - started, queries };
}

test("at volume (50 risks, three deciders, three acceptance rounds, 100 points with 10 entries each) one rounds=all read returns every window under 5,000 ms, the history's own reads take at most 12 queries, and the read's queries do not grow with the assessment (D-15; T-17.2-27)", async (t) => {
  const h = await harnessPromise;
  const fixture = await volumeFixture(h, { risks: 50, roundsOfPoints: [34, 33, 33], repliesPerPoint: 10 });
  const small = await volumeFixture(h, { risks: 3, roundsOfPoints: [2, 1, 1], repliesPerPoint: 2 });

  // The history's own reads, counted through the knex connection's query event.
  const row = await assessmentRow(h, fixture.assessmentId);
  const facts = await countingQueries(h, (backend) => loadHistoryFacts(backend as HistoryStrapi, { assessmentRowId: row.id, viewer: "analyst", reviewLog: row.reviewLog }));
  assert.equal(facts.result.points.length, 100, "EVERY_POINT_READ");
  assert.equal(facts.result.entries.length, 1_000, "EVERY_ENTRY_READ");
  assert.equal(facts.result.decisionRows.length, 150, "EVERY_DECISION_READ");
  assert.ok(facts.queries <= HISTORY_FACT_QUERY_MAX, `HISTORY_FACT_QUERIES_${facts.queries}`);

  // The whole read through the route: every window, within the budget, as many queries as a small assessment's.
  await timedRead(h, h.identities.analyst, small);
  const smallRead = await timedRead(h, h.identities.analyst, small);
  const read = await timedRead(h, h.identities.analyst, fixture);
  t.diagnostic(`history volume read: ${read.ms.toFixed(0)} ms, ${read.queries} queries for the whole read (small: ${smallRead.queries}); the history's own reads: ${facts.queries} queries`);
  assert.ok(read.ms < HISTORY_READ_BUDGET_MS, `HISTORY_READ_TOOK_${read.ms.toFixed(0)}_MS`);
  assert.equal(read.queries, smallRead.queries, `THE_READ'S_QUERIES_GROW_WITH_THE_ASSESSMENT_${smallRead.queries}_${read.queries}`);
  assert.equal(read.history.earlierWindowCount, 0, "NO_EARLIER_WINDOW");
  assert.deepEqual(read.history.windows.filter((window) => window.kind === "round").map((window) => (window.round as Json).number), [3, 2, 1], "EVERY_ROUND");
  const events = read.history.windows.flatMap(eventsOf);
  assert.equal(events.filter((event) => event.kind === "contest-point-raised").length, 100, "EVERY_POINT");
  assert.equal(events.filter((event) => event.kind === "contest-point-replied").length, 1_000, "EVERY_REPLY");
  assert.equal(events.filter((event) => event.kind === "decision-recorded").length, 150, "EVERY_DECISION");
  assert.ok(events.length <= 5_000, "WITHIN_THE_CAP");
});

test("a window past 5,000 events is returned whole and alone, and the rest is reported in earlierWindowCount (D-15; research §4)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const start = Date.parse("2026-11-02T00:00:00.000Z");
  const round1 = await h.createFixtureDocument(ROUND_UID, {
    assessment: fixture.assessmentId, kind: "acceptance", number: 1, openedAt: new Date(start).toISOString(), openedBy: h.users.analyst,
    closedAt: new Date(start + HOUR).toISOString(), closedBy: h.users.analyst, outcome: "recalled", outcomeReason: "Reworking",
  });
  const round2 = await h.createFixtureDocument(ROUND_UID, {
    assessment: fixture.assessmentId, kind: "acceptance", number: 2, openedAt: new Date(start + 2 * HOUR).toISOString(), openedBy: h.users.analyst,
  });
  await h.createFixtureDocument(POINT_UID, {
    assessment: fixture.assessmentId, round: round1, number: 1, raisedBy: h.users.owner, raiserParts: ["requestor"], raisedAt: new Date(start + 60_000).toISOString(),
    targetKind: "assessment-field", targetField: "summary", targetSnapshot: { schemaVersion: 0 }, reason: "Round 1's point", status: "open",
  });
  const busy = await h.createFixtureDocument(POINT_UID, {
    assessment: fixture.assessmentId, round: round2, number: 2, raisedBy: h.users.owner, raiserParts: ["requestor"], raisedAt: new Date(start + 2 * HOUR + 60_000).toISOString(),
    targetKind: "assessment-field", targetField: "summary", targetSnapshot: { schemaVersion: 0 }, reason: "Round 2's busy point", status: "open",
  });
  const template = await h.createFixtureDocument(ENTRY_UID, {
    point: busy, sequence: 1, kind: "reply", author: h.users.owner, authorParts: ["requestor"], body: "Volume reply 1",
    postedAt: new Date(start + 2 * HOUR + 120_000).toISOString(), viaUndo: false,
  });
  const busyRowId = await h.withBackendFixture(async (backend) => {
    type Documents = { findOne: (query: Json) => Promise<Json | null> };
    return ((await (backend as unknown as { documents: (uid: string) => Documents }).documents(POINT_UID).findOne({ documentId: busy })) as Json).id as number;
  });
  await cloneReplies(h, template, Array.from({ length: 4_999 }, (_, index) => ({ pointRowId: busyRowId, sequence: index + 2, postedAt: new Date(start + 2 * HOUR + 120_000 + (index + 1) * 10) })));

  for (const query of ["?rounds=all", "", "?rounds=all&show=contest-points"]) {
    // Bob reads it: the rounds written directly set no participant gate.
    const data = ok(await send(h, h.identities.analyst, "GET", historyPath(fixture.assessmentId, query)), 200, `CAPPED${query}`) as { windows: Json[]; earlierWindowCount: number };
    assert.deepEqual(data.windows.map((window) => (window.round as Json).number), [2], `ONLY_ROUND_2${query}`);
    assert.equal(data.earlierWindowCount, 1, `ROUND_1_REPORTED${query}`);
    const events = eventsOf(data.windows[0]);
    assert.ok(events.length > 5_000, `THE_WHOLE_WINDOW${query}_${events.length}`);
    assert.equal(events.filter((event) => event.kind === "contest-point-replied").length, 5_000, `NO_REPLY_DROPPED${query}`);
  }
});
