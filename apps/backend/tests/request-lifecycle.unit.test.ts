import assert from "node:assert/strict";
import test from "node:test";

import { reviewProgressOf } from "../src/csrm/acceptance/review-currency";
import { DEFAULT_RISK_APPETITE } from "../src/csrm/risk-scale";
import {
  acceptanceFactsOf,
  deriveRequestLifecycle,
  holderFor,
  LEGACY_RELEASED_STEP,
  NO_ACCEPTANCE_ROUND,
  NO_RESPONSE_ROUNDS,
  projectRequestLifecycle,
  REQUEST_LIFECYCLE_KEYS,
  REQUEST_LIFECYCLE_STEPS,
  servedRequestLifecycle,
  type LifecycleRoundFacts,
  type RequestLifecycleFacts,
} from "../src/api/csrm-assessment-request/services/request-lifecycle";
import { selectReviewQueueBucket } from "../src/api/csrm-assessment-request/services/collection-scope";

const statuses = ["draft", "submitted", "questionnaire-in-progress", "risk-assessment-drafted", "under-review", "approved", "closed"] as const;

/*
 * Phase 17 D-07 (X-41): "Released for response" is step 7. Phase 17.1 (D-49, D-53; 17.1-UI-SPEC §11.4): "Awaiting
 * acceptance" is step 9, and the tenth is the terminal "Closed", or "Assessment released" for a request released before
 * this flow, so a request reads ten steps.
 */
const RESPONSE_STEP = 6;
const ACCEPTANCE_STEP = 8;
const LAST_STEP = 9;

function expectedIndex(facts: RequestLifecycleFacts): number {
  if (facts.requestStatus === "closed" || facts.assessmentReleased) return LAST_STEP;
  if (facts.reviewCurrent) return 7;
  if (facts.assessmentExists) return 5;
  if (facts.questionnaireSubmitted) return 4;
  if (facts.questionnaireReleased) return 3;
  if (facts.questionnaireExists) return 2;
  return facts.requestStatus === "draft" ? 0 : 1;
}

test("every lifecycle fact combination derives exactly one highest matching step", () => {
  for (const requestStatus of statuses) for (let mask = 0; mask < 64; mask += 1) {
    const facts: RequestLifecycleFacts = {
      requestStatus,
      questionnaireExists: Boolean(mask & 1), questionnaireReleased: Boolean(mask & 2), questionnaireSubmitted: Boolean(mask & 4),
      assessmentExists: Boolean(mask & 8), reviewCurrent: Boolean(mask & 16), assessmentReleased: Boolean(mask & 32),
    };
    const lifecycle = deriveRequestLifecycle(facts);
    assert.equal(lifecycle.steps.length, 10, `TEN_STEPS_${requestStatus}_${mask}`);
    if (requestStatus === "closed") {
      assert.equal(lifecycle.terminal, true, `CLOSED_TERMINAL_${mask}`);
      assert.equal(lifecycle.currentKey, "closed", `CLOSED_TERMINAL_KEY_${mask}`);
      assert.equal(lifecycle.currentLabel, "Closed", `CLOSED_TERMINAL_LABEL_${mask}`);
      // A closed request that never ran a round of either kind did not use those steps (X-41).
      lifecycle.steps.forEach((step, stepIndex) => assert.equal(step.state, stepIndex === RESPONSE_STEP || stepIndex === ACCEPTANCE_STEP ? "skipped" : "completed", `CLOSED_COMPLETE_${mask}_${stepIndex}`));
      continue;
    }
    const index = expectedIndex(facts);
    const legacy = facts.assessmentReleased;
    assert.equal(lifecycle.currentKey, index === LAST_STEP && legacy ? "assessment-released" : REQUEST_LIFECYCLE_STEPS[index].key, `HIGHEST_MATCH_${requestStatus}_${mask}`);
    assert.equal(lifecycle.steps[LAST_STEP].key, legacy ? "assessment-released" : "closed", `LAST_STEP_KEY_${requestStatus}_${mask}`);
    assert.equal(lifecycle.steps.filter((step) => step.state === "current").length, 1, `ONE_CURRENT_${requestStatus}_${mask}`);
    lifecycle.steps.forEach((step, stepIndex) => {
      // With no round, the response and acceptance steps are never current: Not used once the request moved past them, else future.
      const expected = stepIndex === RESPONSE_STEP || stepIndex === ACCEPTANCE_STEP ? (index > stepIndex ? "skipped" : "future")
        : stepIndex < index ? "completed" : stepIndex === index ? "current" : "future";
      assert.equal(step.state, expected, `PARTITION_${requestStatus}_${mask}_${stepIndex}`);
    });
  }
});

test("named scenarios and backward movement do not latch forward", () => {
  const scenarios: Array<[string, RequestLifecycleFacts, string]> = [
    ["fresh draft", { requestStatus: "draft", questionnaireExists: false, questionnaireReleased: false, questionnaireSubmitted: false, assessmentExists: false, reviewCurrent: false, assessmentReleased: false }, "draft"],
    ["submitted without questionnaire", { requestStatus: "submitted", questionnaireExists: false, questionnaireReleased: false, questionnaireSubmitted: false, assessmentExists: false, reviewCurrent: false, assessmentReleased: false }, "submitted"],
    ["generated questionnaire", { requestStatus: "questionnaire-in-progress", questionnaireExists: true, questionnaireReleased: false, questionnaireSubmitted: false, assessmentExists: false, reviewCurrent: false, assessmentReleased: false }, "questionnaire-generated"],
    ["released questionnaire", { requestStatus: "questionnaire-in-progress", questionnaireExists: true, questionnaireReleased: true, questionnaireSubmitted: false, assessmentExists: false, reviewCurrent: false, assessmentReleased: false }, "questionnaire-released"],
    ["submitted questionnaire", { requestStatus: "questionnaire-in-progress", questionnaireExists: true, questionnaireReleased: true, questionnaireSubmitted: true, assessmentExists: false, reviewCurrent: false, assessmentReleased: false }, "questionnaire-submitted"],
    ["draft assessment", { requestStatus: "risk-assessment-drafted", questionnaireExists: true, questionnaireReleased: true, questionnaireSubmitted: true, assessmentExists: true, reviewCurrent: false, assessmentReleased: false }, "assessment-drafted"],
    ["reviewed assessment", { requestStatus: "under-review", questionnaireExists: true, questionnaireReleased: true, questionnaireSubmitted: true, assessmentExists: true, reviewCurrent: true, assessmentReleased: false }, "assessment-reviewed"],
    ["released assessment", { requestStatus: "approved", questionnaireExists: true, questionnaireReleased: true, questionnaireSubmitted: true, assessmentExists: true, reviewCurrent: true, assessmentReleased: true }, "assessment-released"],
  ];
  for (const [name, facts, key] of scenarios) assert.equal(deriveRequestLifecycle(facts).currentKey, key, name);
  const reverted = deriveRequestLifecycle({ ...scenarios[1][1], requestStatus: "draft" });
  assert.equal(reverted.currentKey, "draft"); assert.ok(reverted.steps.every((step) => step.state !== "completed"));
  assert.equal(deriveRequestLifecycle({ ...scenarios[3][1], questionnaireReleased: false }).currentKey, "questionnaire-generated");
  assert.equal(deriveRequestLifecycle({ ...scenarios[4][1], questionnaireReleased: false, questionnaireSubmitted: false }).currentKey, "questionnaire-generated");
  assert.equal(deriveRequestLifecycle({ ...scenarios[6][1], reviewCurrent: false }).currentKey, "assessment-drafted");
});

/* Every served lifecycle is told its round facts (17-10, "Who supplies the facts"): none here. */
const noRounds = { responseRounds: NO_RESPONSE_ROUNDS };

test("projection supplies actor-specific actions and only authorised relation links", () => {
  const base = { documentId: "request-1", requestStatus: "questionnaire-in-progress", questionnaire: { documentId: "questionnaire-1", releasedAt: "2026-01-01T00:00:00.000Z", questions: [] } };
  const requestor = projectRequestLifecycle(base, { csrmAuthorization: { assessmentRequestActor: "requestor" } }, noRounds);
  const analyst = projectRequestLifecycle(base, { csrmAuthorization: { assessmentRequestActor: "analyst" } }, noRounds);
  assert.equal(requestor.currentKey, analyst.currentKey);
  assert.notEqual(requestor.nextAction?.summary, analyst.nextAction?.summary);
  assert.equal(requestor.nextAction?.href, "/app/questionnaires/questionnaire-1");
  assert.equal(analyst.nextAction?.href, undefined);
  const unreleased = projectRequestLifecycle({ ...base, questionnaire: { ...base.questionnaire, releasedAt: null } }, { csrmAuthorization: { assessmentRequestActor: "requestor" } }, noRounds);
  assert.equal(unreleased.nextAction?.href, undefined, "REQUESTOR_CANNOT_OPEN_UNRELEASED_QUESTIONNAIRE");
  const assessment = projectRequestLifecycle({ documentId: "request-1", requestStatus: "risk-assessment-drafted", assessment: { documentId: "assessment-1", assessmentStatus: "draft", risks: [] } }, { csrmAuthorization: { assessmentRequestActor: "requestor" } }, noRounds);
  assert.equal(assessment.nextAction?.href, undefined, "REQUESTOR_CANNOT_OPEN_UNRELEASED_ASSESSMENT");
});

/*
 * D-27, UI-SPEC §6.1: the next action names who holds the work. `actor` stays the viewer; `holder` is the
 * D-20 party whose turn it is, the same for both viewers. The holder's own sentence is verb-first and links
 * where the server can; the other party reads what the holder is doing, in words that name them, with no link.
 */
const at = "2026-01-01T00:00:00.000Z";
const submittedQuestion = {
  documentId: "question-a", questionText: "Question a", answerType: "Text",
  options: { schemaVersion: 1, questionKey: "a", section: { key: "context", title: "Context", order: 0 }, order: 0, required: true },
  answer: { schemaVersion: 1, value: "Yes", state: "submitted", updatedAt: at, submittedAt: at },
};
const generatedQuestionnaire = { documentId: "questionnaire-1", questionnaireNumber: "QUES-0001", releasedAt: null, questions: [] };
const releasedQuestionnaire = { ...generatedQuestionnaire, releasedAt: at };
const submittedQuestionnaire = { ...releasedQuestionnaire, questions: [submittedQuestion] };
const readyRisk = {
  riskStatement: "Customer data exposure", inherentLikelihood: "Likely", highestInherentConsequence: "Major",
  residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", inherentRating: "High", residualRating: "Low",
  riskOwner: { documentId: "user-1" }, treatmentAction: "Accept", targetDate: "2026-12-31",
};
const draftAssessment = { documentId: "assessment-1", assessmentNumber: "ASM-0001", assessmentStatus: "draft", risks: [] };
const reviewedAssessment = {
  // Phase 17.1 (D-10): reviewed means an explicit review, recorded at reviewedAt and not withdrawn.
  ...draftAssessment, assessmentStatus: "in-review", reviewedBy: { documentId: "analyst-1" }, reviewedAt: "2026-11-07T09:00:00.000Z",
  summary: "Summary", overallRating: "High", overallRiskRationale: "Rationale", risks: [readyRisk],
};
const releasedAssessment = { ...reviewedAssessment, assessmentStatus: "approved", approvedBy: { documentId: "analyst-1" }, approvalDate: at };

/* Phase 17.1 (D-09 to D-14): the review facts loadLifecycleRoundFacts reads for each request's assessment. */
const reviewedFacts = { recorded: true, peerApproval: "not-required", peerApproverName: null } as const;
const reviewedRounds = (facts: Partial<LifecycleRoundFacts> = {}): LifecycleRoundFacts => ({ ...NO_RESPONSE_ROUNDS, review: reviewedFacts, ...facts });
/* An open acceptance round (D-22 to D-30): Jane Doe, the Requestor, and Riley Chen, a risk owner, each with acts to take. */
const acceptanceOpen = (facts: Partial<LifecycleRoundFacts["acceptance"]> = {}): LifecycleRoundFacts => reviewedRounds({
  acceptance: { ...NO_ACCEPTANCE_ROUND, openNumber: 1, requestorDecideCount: 2, pendingNames: ["Jane Doe", "Riley Chen"], allRisksDecided: false, ...facts },
});

type HolderRow = {
  key: string; document: Record<string, unknown>; holder: "requestor" | "participants" | "analyst" | "none";
  /** The request's response rounds; none unless the row says otherwise. */
  rounds?: LifecycleRoundFacts;
  requestor: string; requestorHref?: string; analyst: string; analystHref?: string;
  /** 13-UI-SPEC §12.1: the Requestor's sentence when a Security Analyst holds the request; absent where no analyst holds the step. */
  requestorNamed?: string;
};
const request = (fields: Record<string, unknown>) => ({ documentId: "request-1", ...fields });
const holderTable: HolderRow[] = [
  { key: "draft", document: request({ requestStatus: "draft" }), holder: "requestor",
    requestor: "Complete and submit this request.", requestorHref: "/app/requests/request-1",
    analyst: "The Requestor hasn’t submitted this request yet." },
  { key: "submitted", document: request({ requestStatus: "submitted" }), holder: "analyst",
    requestor: "Your request is waiting for a Security Analyst to pick it up. They’ll then send you a questionnaire to answer.",
    requestorNamed: "Bob Doe is reviewing your request and will send you a questionnaire to answer.",
    analyst: "Generate the questionnaire.", analystHref: "/app/review/requests/request-1" },
  { key: "questionnaire-generated", document: request({ requestStatus: "questionnaire-in-progress", questionnaire: generatedQuestionnaire }), holder: "analyst",
    requestor: "A Security Analyst is checking your questionnaire before sending it to you.",
    requestorNamed: "Bob Doe is checking your questionnaire before sending it to you.",
    analyst: "Review and release the questionnaire.", analystHref: "/app/review/questionnaires/questionnaire-1" },
  { key: "questionnaire-released", document: request({ requestStatus: "questionnaire-in-progress", questionnaire: releasedQuestionnaire }), holder: "requestor",
    requestor: "Answer and submit the questionnaire.", requestorHref: "/app/questionnaires/questionnaire-1",
    analyst: "The Requestor is answering the questionnaire." },
  { key: "questionnaire-submitted", document: request({ requestStatus: "questionnaire-in-progress", questionnaire: submittedQuestionnaire }), holder: "analyst",
    requestor: "A Security Analyst is reviewing your answers to assess the request’s risk.",
    requestorNamed: "Bob Doe is reviewing your answers to assess the request’s risk.",
    analyst: "Draft the assessment.", analystHref: "/app/review/questionnaires/questionnaire-1" },
  { key: "assessment-drafted", document: request({ requestStatus: "risk-assessment-drafted", questionnaire: submittedQuestionnaire, assessment: draftAssessment }), holder: "analyst",
    requestor: "A Security Analyst is preparing your risk assessment.",
    requestorNamed: "Bob Doe is preparing your risk assessment.",
    analyst: "Mark the assessment reviewed.", analystHref: "/app/review/assessments/assessment-1#review-and-submit" },
  // Phase 17 D-07, D-08: a round is open and every response is in, so the assigned analyst closes it (17-UI-SPEC §14.4).
  { key: "released-for-response", document: request({ requestStatus: "under-review", questionnaire: submittedQuestionnaire, assessment: reviewedAssessment }), holder: "analyst",
    rounds: { ...NO_RESPONSE_ROUNDS, openNumber: 1, requestorSubmitted: true },
    requestor: "A Security Analyst is reviewing the responses to round 1.",
    requestorNamed: "Bob Doe is reviewing the responses to round 1.",
    analyst: "Close round 1 and decide the responses.", analystHref: "/app/review/assessments/assessment-1#response-round" },
  // Phase 17.1 (D-49; 17.1-UI-SPEC §11.4): reviewed, with no peer approval needed, so the analyst submits it.
  { key: "assessment-reviewed", document: request({ requestStatus: "under-review", questionnaire: submittedQuestionnaire, assessment: reviewedAssessment }), holder: "analyst",
    rounds: reviewedRounds(),
    requestor: "A Security Analyst is finishing your risk assessment before asking for decisions.",
    requestorNamed: "Bob Doe is finishing your risk assessment before asking for decisions.",
    analyst: "Submit the final assessment.", analystHref: "/app/review/assessments/assessment-1#review-and-submit" },
  // An acceptance round is open and the Requestor has two risks to decide.
  { key: "awaiting-acceptance", document: request({ requestStatus: "under-review", questionnaire: submittedQuestionnaire, assessment: reviewedAssessment }), holder: "requestor",
    rounds: acceptanceOpen(),
    requestor: "Decide 2 risks.", requestorHref: "/app/assessments/assessment-1#your-decisions",
    analyst: "Waiting for Jane Doe and Riley Chen to decide." },
  { key: "assessment-released", document: request({ requestStatus: "approved", questionnaire: submittedQuestionnaire, assessment: releasedAssessment }), holder: "none",
    requestor: "No action is required.", analyst: "No action is required." },
];
const viewer = (actor: "requestor" | "analyst") => ({ csrmAuthorization: { assessmentRequestActor: actor } });
const roundsOf = (row: HolderRow) => ({ responseRounds: row.rounds ?? NO_RESPONSE_ROUNDS });

test("holderFor gives the D-20 holder of every lifecycle step", () => {
  const expected: Record<string, string> = {
    draft: "requestor", submitted: "analyst", "questionnaire-generated": "analyst", "questionnaire-released": "requestor",
    "questionnaire-submitted": "analyst", "assessment-drafted": "analyst", "released-for-response": "analyst", "assessment-reviewed": "analyst",
    "awaiting-acceptance": "requestor", "assessment-released": "none",
  };
  const holders = holderTable.map((row) => [row.key, holderFor(projectRequestLifecycle(row.document, viewer("analyst"), roundsOf(row)))]);
  assert.deepEqual(holders, Object.entries(expected), "UNEXPECTED_HOLDER_MAP");
});

test("each step's next action names its holder in the UI-SPEC §6.1 sentence for both viewers, linking only the holder's own step", () => {
  // Every step a request can stand at with a next action: the terminal Closed has none, and a legacy release ends at Assessment released.
  assert.deepEqual(holderTable.map(({ key }) => key), [...REQUEST_LIFECYCLE_STEPS.slice(0, -1).map(({ key }) => key), LEGACY_RELEASED_STEP.key], "TABLE_COVERS_EVERY_STEP");
  for (const row of holderTable) {
    for (const actor of ["requestor", "analyst"] as const) {
      const lifecycle = projectRequestLifecycle(row.document, viewer(actor), roundsOf(row));
      assert.equal(lifecycle.currentKey, row.key, `FIXTURE_STEP_${row.key}_${actor}`);
      const expectedHref = actor === "requestor" ? row.requestorHref : row.analystHref;
      assert.deepEqual(lifecycle.nextAction, {
        actor, holder: row.holder, summary: row[actor], ...(expectedHref ? { href: expectedHref } : {}),
      }, `NEXT_ACTION_${row.key}_${actor}`);
      // T-11-06: the viewer who does not hold the step gets no link, and a Requestor's sentence names no record.
      if (row.holder !== actor) assert.equal(lifecycle.nextAction?.href, undefined, `NO_LINK_FOR_NON_HOLDER_${row.key}_${actor}`);
      if (actor === "requestor") assert.doesNotMatch(lifecycle.nextAction?.summary ?? "", /QUES-|ASM-|questionnaire-1|assessment-1/, `REQUESTOR_SENTENCE_NAMES_NO_RECORD_${row.key}`);
      assert.doesNotMatch(lifecycle.nextAction?.summary ?? "", /other party/, `RETIRED_SENTENCE_${row.key}_${actor}`);
    }
  }
});

/*
 * D-17, 13-UI-SPEC §12.1: the Requestor reads the assigned analyst's display name at every step an analyst holds, and
 * a plain "waiting" or "A Security Analyst" sentence when nobody holds the request. The analyst's own sentences, the
 * holder and the links never change with the assignee.
 */
test("the Requestor's sentences name the assigned Security Analyst, or say nobody has picked the request up (D-17)", () => {
  for (const row of holderTable) {
    for (const assigneeName of ["Bob Doe", null, undefined, "", "   "] as const) {
      const named = typeof assigneeName === "string" && assigneeName.trim().length > 0;
      const options = assigneeName === undefined ? roundsOf(row) : { ...roundsOf(row), assigneeName };
      const requestor = projectRequestLifecycle(row.document, viewer("requestor"), options);
      const analyst = projectRequestLifecycle(row.document, viewer("analyst"), options);
      const label = `${row.key}_${String(assigneeName)}`;
      assert.deepEqual(requestor.nextAction, {
        actor: "requestor", holder: row.holder,
        summary: named && row.requestorNamed ? row.requestorNamed : row.requestor,
        ...(row.requestorHref ? { href: row.requestorHref } : {}),
      }, `REQUESTOR_NEXT_ACTION_${label}`);
      assert.deepEqual(analyst.nextAction, {
        actor: "analyst", holder: row.holder, summary: row.analyst, ...(row.analystHref ? { href: row.analystHref } : {}),
      }, `ANALYST_NEXT_ACTION_UNCHANGED_${label}`);
      assert.equal(requestor.nextAction?.holder, holderFor(requestor), `HOLDER_UNCHANGED_${label}`);
      assert.doesNotMatch(requestor.nextAction?.summary ?? "", /^The Security Analyst is/, `OLD_HOLDER_SENTENCE_${label}`);
    }
  }
  // The name is served as given: the display name, never more (D-04, D-17).
  assert.equal(
    projectRequestLifecycle(holderTable[1].document, viewer("requestor"), { ...noRounds, assigneeName: "Dr Ana O’Neil-Smith" }).nextAction?.summary,
    "Dr Ana O’Neil-Smith is reviewing your request and will send you a questionnaire to answer.",
    "NAME_NOT_SERVED_AS_GIVEN",
  );
});

test("a closed request has no next action and no holder", () => {
  const closed = request({ requestStatus: "closed", questionnaire: submittedQuestionnaire, assessment: releasedAssessment });
  for (const actor of ["requestor", "analyst"] as const) {
    const lifecycle = projectRequestLifecycle(closed, viewer(actor), noRounds);
    assert.equal(lifecycle.terminal, true, `CLOSED_TERMINAL_${actor}`);
    assert.equal(lifecycle.nextAction, null, `CLOSED_HAS_NO_NEXT_ACTION_${actor}`);
  }
});

/*
 * Phase 17 D-07, D-08 (17-UI-SPEC §14.4, §14.5): the response step and whose turn it is, from the request's round facts.
 * Jane Doe is the Requestor and Riley Chen a nominated risk owner; Bob Doe is the assigned Security Analyst.
 */
const sharedRequest = request({ requestStatus: "under-review", questionnaire: submittedQuestionnaire, assessment: { ...reviewedAssessment, sharedWithParticipantsAt: at } });
const draftedRequest = request({ requestStatus: "risk-assessment-drafted", questionnaire: submittedQuestionnaire, assessment: draftAssessment });
const releasedRequest = request({ requestStatus: "approved", questionnaire: submittedQuestionnaire, assessment: releasedAssessment });
/* Ruling 10: the holder reads the count of outstanding responders; here every outstanding responder is named unless a case says otherwise. */
const openRound = (facts: Partial<LifecycleRoundFacts>): LifecycleRoundFacts =>
  ({ ...NO_RESPONSE_ROUNDS, openNumber: 1, outstandingCount: facts.outstandingNames?.length ?? 0, ...facts }) as unknown as LifecycleRoundFacts;
type RoundCase = {
  name: string; document: Record<string, unknown>; rounds: LifecycleRoundFacts; key: string; holder: string; responseState: string;
  requestor: string | null; requestorHref?: string; analyst: string | null; analystHref?: string;
};
const roundCases: RoundCase[] = [
  { name: "round open, the Requestor's response requested", document: sharedRequest, key: "released-for-response", holder: "requestor", responseState: "current",
    rounds: openRound({ requestorSubmitted: false, outstandingNames: ["Jane Doe", "Riley Chen"] }),
    requestor: "Respond to round 1.", requestorHref: "/app/assessments/assessment-1#your-response",
    analyst: "Waiting for Jane Doe and Riley Chen to respond to round 1." },
  { name: "round open, the Requestor submitted and the owner not", document: sharedRequest, key: "released-for-response", holder: "participants", responseState: "current",
    rounds: openRound({ requestorSubmitted: true, outstandingNames: ["Riley Chen"] }),
    requestor: "Waiting for Riley Chen to respond to round 1.", analyst: "Waiting for Riley Chen to respond to round 1." },
  { name: "round open, three still to respond", document: sharedRequest, key: "released-for-response", holder: "participants", responseState: "current",
    rounds: openRound({ openNumber: 2, closedCount: 1, requestorSubmitted: true, outstandingNames: ["Ana Li", "Riley Chen", "Sam Roe"] }),
    requestor: "Waiting for 3 participants to respond to round 2.", analyst: "Waiting for 3 participants to respond to round 2." },
  { name: "round open, every response submitted", document: sharedRequest, key: "released-for-response", holder: "analyst", responseState: "current",
    rounds: openRound({ requestorSubmitted: true }),
    requestor: "Bob Doe is reviewing the responses to round 1.",
    analyst: "Close round 1 and decide the responses.", analystHref: "/app/review/assessments/assessment-1#response-round" },
  { name: "round closed, three proposals undecided", document: request({ ...draftedRequest, requestStatus: "under-review", assessment: { ...draftAssessment, sharedWithParticipantsAt: at } }),
    key: "assessment-reviewed", holder: "analyst", responseState: "completed",
    rounds: { ...NO_RESPONSE_ROUNDS, closedCount: 1, requestorSubmitted: true, undecidedCount: 3, firstUndecidedRiskId: "risk-9" },
    requestor: "Bob Doe is deciding the responses and updating your risk assessment.",
    analyst: "Decide 3 proposals from round 1.", analystHref: "/app/review/assessments/assessment-1#risk-risk-9-responses" },
  { name: "round closed, one proposal undecided", document: sharedRequest, key: "assessment-reviewed", holder: "analyst", responseState: "completed",
    rounds: { ...NO_RESPONSE_ROUNDS, closedCount: 2, requestorSubmitted: true, undecidedCount: 1, firstUndecidedRiskId: "risk-9" },
    requestor: "Bob Doe is deciding the responses and updating your risk assessment.",
    analyst: "Decide 1 proposal from round 2.", analystHref: "/app/review/assessments/assessment-1#risk-risk-9-responses" },
  { name: "round closed, every proposal decided, the review recorded", document: sharedRequest, key: "assessment-reviewed", holder: "analyst", responseState: "completed",
    rounds: reviewedRounds({ closedCount: 1, requestorSubmitted: true }),
    requestor: "Bob Doe is finishing your risk assessment before asking for decisions.",
    analyst: "Submit the final assessment.", analystHref: "/app/review/assessments/assessment-1#review-and-submit" },
  // A closed round and its decisions withdraw nothing on their own; with no review recorded the analyst marks it reviewed.
  { name: "round closed, every proposal decided, not reviewed", document: sharedRequest, key: "assessment-reviewed", holder: "analyst", responseState: "completed",
    rounds: { ...NO_RESPONSE_ROUNDS, closedCount: 1, requestorSubmitted: true },
    requestor: "Bob Doe is preparing your risk assessment.",
    analyst: "Mark the assessment reviewed.", analystHref: "/app/review/assessments/assessment-1#review-and-submit" },
  { name: "released after a round", document: releasedRequest, key: "assessment-released", holder: "none", responseState: "completed",
    rounds: { ...NO_RESPONSE_ROUNDS, closedCount: 1, requestorSubmitted: true },
    requestor: "No action is required.", analyst: "No action is required." },
  { name: "released with no round", document: releasedRequest, key: "assessment-released", holder: "none", responseState: "skipped",
    rounds: NO_RESPONSE_ROUNDS, requestor: "No action is required.", analyst: "No action is required." },
  { name: "drafted with no round", document: draftedRequest, key: "assessment-drafted", holder: "analyst", responseState: "future",
    rounds: NO_RESPONSE_ROUNDS, requestor: "Bob Doe is preparing your risk assessment.",
    analyst: "Mark the assessment reviewed.", analystHref: "/app/review/assessments/assessment-1#review-and-submit" },
];

test("the response step and whose turn it is follow the round facts, with exactly one current step (D-07, D-08)", () => {
  assert.deepEqual(REQUEST_LIFECYCLE_STEPS.map(({ key }) => key), [
    "draft", "submitted", "questionnaire-generated", "questionnaire-released", "questionnaire-submitted", "assessment-drafted",
    "released-for-response", "assessment-reviewed", "awaiting-acceptance", "closed",
  ], "TEN_STEPS_IN_ORDER");
  assert.deepEqual(LEGACY_RELEASED_STEP, { key: "assessment-released", label: "Assessment released" }, "LEGACY_TERMINAL_STEP");
  assert.deepEqual(REQUEST_LIFECYCLE_STEPS[RESPONSE_STEP], { key: "released-for-response", label: "Released for response" }, "RESPONSE_STEP_LABEL");
  for (const row of roundCases) {
    for (const actor of ["requestor", "analyst"] as const) {
      const lifecycle = projectRequestLifecycle(row.document, viewer(actor), { assigneeName: "Bob Doe", responseRounds: row.rounds });
      const label = `${row.name}_${actor}`;
      assert.equal(lifecycle.currentKey, row.key, `ROUND_STEP_${label}`);
      assert.equal(lifecycle.steps.length, 10, `ROUND_TEN_STEPS_${label}`);
      assert.equal(lifecycle.steps.filter((step) => step.state === "current").length, 1, `ROUND_ONE_CURRENT_${label}`);
      assert.equal(lifecycle.steps[RESPONSE_STEP].state, row.responseState, `ROUND_RESPONSE_STATE_${label}`);
      assert.equal(holderFor(lifecycle), row.holder, `ROUND_HOLDER_${label}`);
      const expectedHref = actor === "requestor" ? row.requestorHref : row.analystHref;
      assert.deepEqual(lifecycle.nextAction, {
        actor, holder: row.holder, summary: row[actor], ...(expectedHref ? { href: expectedHref } : {}),
      }, `ROUND_NEXT_ACTION_${label}`);
      // A participants holder is never the viewer, so its sentence is never linked (RB-I1).
      if (row.holder === "participants") assert.equal(lifecycle.nextAction?.href, undefined, `ROUND_PARTICIPANTS_UNLINKED_${label}`);
    }
  }
});

test("an unpicked request's Requestor reads A Security Analyst in the round sentences (13 §12.1)", () => {
  const read = (rounds: LifecycleRoundFacts) => projectRequestLifecycle(sharedRequest, viewer("requestor"), { assigneeName: null, responseRounds: rounds }).nextAction?.summary;
  assert.equal(read(openRound({ requestorSubmitted: true })), "A Security Analyst is reviewing the responses to round 1.", "UNPICKED_REVIEWING");
  assert.equal(
    read({ ...NO_RESPONSE_ROUNDS, closedCount: 1, requestorSubmitted: true, undecidedCount: 2, firstUndecidedRiskId: "risk-9" }),
    "A Security Analyst is deciding the responses and updating your risk assessment.",
    "UNPICKED_DECIDING",
  );
  assert.equal(read(openRound({ requestorSubmitted: true, outstandingNames: ["Riley Chen", "Sam Roe"] })), "Waiting for Riley Chen and Sam Roe to respond to round 1.", "TWO_NAMES");
});

test("the pure derivation reads the round facts, and their absence means no round ever opened", () => {
  const facts: RequestLifecycleFacts = {
    requestStatus: "under-review", questionnaireExists: true, questionnaireReleased: true, questionnaireSubmitted: true,
    assessmentExists: true, reviewCurrent: true, assessmentReleased: false,
  };
  assert.equal(deriveRequestLifecycle(facts).steps[RESPONSE_STEP].state, "skipped", "NO_FACTS_SKIPPED_PAST_THE_STEP");
  assert.equal(holderFor(deriveRequestLifecycle(facts)), "analyst", "NO_FACTS_HOLDER");
  const open = deriveRequestLifecycle({ ...facts, responseRounds: openRound({ requestorSubmitted: false, outstandingNames: ["Jane Doe"] }) });
  assert.equal(open.currentKey, "released-for-response", "OPEN_CURRENT");
  assert.equal(open.currentLabel, "Released for response", "OPEN_LABEL");
  assert.equal(holderFor(open), "requestor", "OPEN_REQUESTOR_HOLDER");
  assert.equal(holderFor(deriveRequestLifecycle({ ...facts, responseRounds: openRound({ requestorSubmitted: true, outstandingNames: ["Riley Chen"] }) })), "participants", "OPEN_PARTICIPANTS_HOLDER");
  assert.equal(holderFor(deriveRequestLifecycle({ ...facts, responseRounds: openRound({ requestorSubmitted: true }) })), "analyst", "OPEN_ANALYST_HOLDER");
  // A closed request that ran a response round and an acceptance round has every step completed and no holder.
  const closed = deriveRequestLifecycle({ ...facts, requestStatus: "closed", assessmentReleased: true, responseRounds: { ...NO_RESPONSE_ROUNDS, closedCount: 1, acceptance: { ...NO_ACCEPTANCE_ROUND, closedCount: 1 } } });
  assert.ok(closed.steps.every((step) => step.state === "completed"), "CLOSED_AFTER_A_ROUND_COMPLETE");
  assert.equal(holderFor(closed), "none", "CLOSED_HOLDER");
});

test("the served lifecycle carries exactly the published keys, never the holder or a round fact (T-17-27)", () => {
  const lifecycle = projectRequestLifecycle(sharedRequest, viewer("analyst"), { assigneeName: "Bob Doe", responseRounds: openRound({ outstandingNames: ["Jane Doe"] }) });
  const served = servedRequestLifecycle(lifecycle);
  assert.deepEqual(Object.keys(served).sort(), ["currentKey", "currentLabel", "nextAction", "steps", "terminal"], "SERVED_LIFECYCLE_KEYS");
  assert.doesNotMatch(JSON.stringify({ ...served, nextAction: null }), /Jane Doe/u, "SERVED_LIFECYCLE_CARRIES_A_NAME_OUTSIDE_THE_SENTENCE");
});

/*
 * Phase 17.1 (D-49, D-53; UI-D15; 17.1-UI-SPEC §11.4; 17.1-PLAN-CHECK iteration 2, W10): review, peer approval, the
 * acceptance round and the closed end. Jane Doe is the Requestor, Riley Chen a risk owner, Bob Doe the assigned
 * Security Analyst and Sam Roe the second Security Analyst asked to approve.
 */
const assigned = (rounds: LifecycleRoundFacts) => ({ assigneeName: "Bob Doe", responseRounds: rounds });
const read = (document: Record<string, unknown>, actor: "requestor" | "analyst", rounds: LifecycleRoundFacts) => projectRequestLifecycle(document, viewer(actor), assigned(rounds));
const stateOf = (lifecycle: ReturnType<typeof read>, key: string) => lifecycle.steps.find((step) => step.key === key)?.state;
/* The review facts of a reviewed assessment with one Critical active risk, by the rule loadLifecycleRoundFacts applies. */
const criticalReview = (peer: Partial<Parameters<typeof reviewProgressOf>[0]> = {}) => {
  const progress = reviewProgressOf({
    reviewedAt: "2026-11-07T09:00:00.000Z", reviewedById: "analyst-1", reviewWithdrawnAt: null, assigneeId: "analyst-1", latestAcceptanceRoundClosedAt: null,
    activeRisks: [{ riskNumber: "RSK-0001", residualRating: "Critical" }],
    peerApproverId: null, peerApprovalRequestedAt: null, peerApprovedById: null, peerApprovedAt: null, approverEligible: false,
    ...peer,
  });
  return { ...NO_RESPONSE_ROUNDS, review: { recorded: progress.recorded, peerApproval: progress.peerApproval, peerApproverName: "Sam Roe" } };
};

test("a drafted assessment not yet reviewed waits on the analyst to mark it reviewed (D-49)", () => {
  for (const rounds of [NO_RESPONSE_ROUNDS, { ...NO_RESPONSE_ROUNDS, review: { recorded: false, peerApproval: "not-required", peerApproverName: null } } as LifecycleRoundFacts]) {
    const analyst = read(sharedRequest, "analyst", rounds);
    assert.equal(analyst.currentKey, "assessment-drafted", "UNREVIEWED_CURRENT");
    assert.equal(stateOf(analyst, "assessment-reviewed"), "future", "UNREVIEWED_STEP_NOT_COMPLETE");
    assert.equal(holderFor(analyst), "analyst", "UNREVIEWED_HOLDER");
    assert.deepEqual(analyst.nextAction, { actor: "analyst", holder: "analyst", summary: "Mark the assessment reviewed.", href: "/app/review/assessments/assessment-1#review-and-submit" }, "UNREVIEWED_ANALYST");
    assert.equal(read(sharedRequest, "requestor", rounds).nextAction?.summary, "Bob Doe is preparing your risk assessment.", "UNREVIEWED_REQUESTOR");
  }
});

test("a reviewed assessment that needs a peer approval asks for one, then is submitted once approved (D-11 to D-14)", () => {
  const notAsked = criticalReview();
  assert.equal(notAsked.review.peerApproval, "not-asked", "CRITICAL_NEEDS_PEER_APPROVAL");
  const analyst = read(sharedRequest, "analyst", notAsked);
  assert.equal(analyst.currentKey, "assessment-drafted", "PEER_OUTSTANDING_NOT_YET_REVIEWED_STEP");
  assert.deepEqual(analyst.nextAction, { actor: "analyst", holder: "analyst", summary: "Ask a second Security Analyst to approve.", href: "/app/review/assessments/assessment-1#review-and-submit" }, "ASK_PEER");
  assert.deepEqual(read(sharedRequest, "requestor", notAsked).nextAction, { actor: "requestor", holder: "analyst", summary: "Bob Doe is finishing your risk assessment before asking for decisions." }, "PEER_OUTSTANDING_REQUESTOR");

  const asked = criticalReview({ peerApproverId: "analyst-2", peerApprovalRequestedAt: "2026-11-07T10:00:00.000Z", approverEligible: true });
  assert.equal(asked.review.peerApproval, "asked", "PEER_ASKED");
  assert.deepEqual(read(sharedRequest, "analyst", asked).nextAction, { actor: "analyst", holder: "analyst", summary: "Waiting for Sam Roe to approve." }, "WAITING_FOR_PEER");

  const approved = criticalReview({
    peerApproverId: "analyst-2", peerApprovalRequestedAt: "2026-11-07T10:00:00.000Z", peerApprovedById: "analyst-2", peerApprovedAt: "2026-11-07T11:00:00.000Z", approverEligible: true,
  });
  assert.equal(approved.review.peerApproval, "approved", "PEER_APPROVED");
  const ready = read(sharedRequest, "analyst", approved);
  assert.equal(ready.currentKey, "assessment-reviewed", "APPROVED_REVIEWED_CURRENT");
  assert.equal(stateOf(ready, "assessment-drafted"), "completed", "APPROVED_DRAFTED_COMPLETE");
  assert.deepEqual(ready.nextAction, { actor: "analyst", holder: "analyst", summary: "Submit the final assessment.", href: "/app/review/assessments/assessment-1#review-and-submit" }, "SUBMIT_FINAL");
  assert.equal(read(sharedRequest, "requestor", approved).nextAction?.summary, "Bob Doe is finishing your risk assessment before asking for decisions.", "READY_REQUESTOR");
});

test("an open acceptance round is held by whoever still has to decide, then by the analyst (D-49)", () => {
  const janePending = acceptanceOpen();
  for (const actor of ["requestor", "analyst"] as const) {
    const lifecycle = read(sharedRequest, actor, janePending);
    assert.equal(lifecycle.currentKey, "awaiting-acceptance", `ACCEPTANCE_CURRENT_${actor}`);
    assert.equal(lifecycle.currentLabel, "Awaiting acceptance", `ACCEPTANCE_LABEL_${actor}`);
    assert.equal(lifecycle.steps.length, 10, `ACCEPTANCE_TEN_STEPS_${actor}`);
    assert.equal(stateOf(lifecycle, "assessment-reviewed"), "completed", `ACCEPTANCE_REVIEWED_COMPLETE_${actor}`);
    assert.equal(stateOf(lifecycle, "released-for-response"), "skipped", `ACCEPTANCE_NO_RESPONSE_ROUND_${actor}`);
    assert.equal(stateOf(lifecycle, "closed"), "future", `ACCEPTANCE_CLOSED_FUTURE_${actor}`);
    assert.equal(holderFor(lifecycle), "requestor", `ACCEPTANCE_REQUESTOR_HOLDER_${actor}`);
  }
  assert.deepEqual(read(sharedRequest, "requestor", janePending).nextAction, { actor: "requestor", holder: "requestor", summary: "Decide 2 risks.", href: "/app/assessments/assessment-1#your-decisions" }, "JANE_DECIDES");
  // The v2.0 milestone audit (W6): a Requestor who is a human Security Analyst takes part on the analyst page.
  assert.deepEqual(projectRequestLifecycle(sharedRequest, viewer("requestor"), { responseRounds: janePending, opensAnalystPage: true }).nextAction,
    { actor: "requestor", holder: "requestor", summary: "Decide 2 risks.", href: "/app/review/assessments/assessment-1#your-decisions" }, "AN_ANALYST_REQUESTOR_DECIDES");
  assert.deepEqual(read(sharedRequest, "analyst", janePending).nextAction, { actor: "analyst", holder: "requestor", summary: "Waiting for Jane Doe and Riley Chen to decide." }, "ANALYST_WAITS_ON_BOTH");

  // 17.1-UI-SPEC §11.2: one risk reads singular; an approval reads Approve; both join with "and".
  assert.equal(read(sharedRequest, "requestor", acceptanceOpen({ requestorDecideCount: 1 })).nextAction?.summary, "Decide 1 risk.", "ONE_RISK");
  assert.equal(read(sharedRequest, "requestor", acceptanceOpen({ requestorDecideCount: 0, requestorApproveCount: 1 })).nextAction?.summary, "Approve 1 decision.", "ONE_APPROVAL");
  assert.equal(read(sharedRequest, "requestor", acceptanceOpen({ requestorDecideCount: 1, requestorApproveCount: 2 })).nextAction?.summary, "Decide 1 risk and approve 2 decisions.", "BOTH_ACTS");

  const ownerPending = acceptanceOpen({ requestorDecideCount: 0, pendingNames: ["Riley Chen"] });
  for (const actor of ["requestor", "analyst"] as const) {
    const lifecycle = read(sharedRequest, actor, ownerPending);
    assert.equal(holderFor(lifecycle), "participants", `OWNER_PENDING_HOLDER_${actor}`);
    assert.deepEqual(lifecycle.nextAction, { actor, holder: "participants", summary: "Waiting for Riley Chen to decide." }, `OWNER_PENDING_${actor}`);
  }
  assert.equal(read(sharedRequest, "analyst", acceptanceOpen({ requestorDecideCount: 0, pendingNames: ["Ana Li", "Riley Chen", "Sam Roe"] })).nextAction?.summary,
    "Waiting for 3 participants to decide.", "THREE_DECIDERS");

  const decided = acceptanceOpen({ requestorDecideCount: 0, pendingNames: [], allRisksDecided: true });
  const analyst = read(sharedRequest, "analyst", decided);
  assert.equal(analyst.currentKey, "awaiting-acceptance", "DECIDED_STILL_AWAITING_ACCEPTANCE");
  assert.equal(holderFor(analyst), "analyst", "DECIDED_HOLDER");
  assert.deepEqual(analyst.nextAction, { actor: "analyst", holder: "analyst", summary: "Release and close.", href: "/app/review/assessments/assessment-1#acceptance-round" }, "RELEASE_AND_CLOSE");
  assert.deepEqual(read(sharedRequest, "requestor", decided).nextAction, { actor: "requestor", holder: "analyst", summary: "Bob Doe will release the assessment and close the request." }, "REQUESTOR_WAITS_ON_RELEASE");
  assert.equal(projectRequestLifecycle(sharedRequest, viewer("requestor"), { assigneeName: null, responseRounds: decided }).nextAction?.summary,
    "A Security Analyst will release the assessment and close the request.", "UNPICKED_RELEASE");
});

/*
 * Code review BA-06 (17.1-PLAN-CHECK ruling 41; 17.1-UI-SPEC amendment 9): a waiting line never renders an empty name.
 * When no pending person has a display name it reads `the participants`; when only some do, it lists the names it has.
 * Phase 17's response-round line (17 §14.5) shares the shape and follows the same rule.
 */
test("code review BA-06: the waiting lines list only the names that exist and read the participants when none does, for the acceptance round and the response round (ruling 41; 17.1-UI-SPEC amendment 9)", () => {
  // The facts: a pending person with no display name (missing, empty or blank, or no relation) adds no name.
  const awaiting = (owner: unknown) => ({ withdrawnAt: null, acceptanceState: "awaiting-owner", residualRating: "Moderate", riskOwner: owner });
  const factsOf = (risks: unknown[]) => acceptanceFactsOf({ openNumber: 1, closedCount: 0, requestorId: "jane", risks: risks as Record<string, unknown>[], appetite: DEFAULT_RISK_APPETITE });
  const nameless = [awaiting({ documentId: "ana", displayName: "" }), awaiting({ documentId: "sam", displayName: "   " }), awaiting({ documentId: "lee" }), awaiting(null)];
  const allMissing = factsOf(nameless);
  assert.deepEqual([allMissing.pendingNames, allMissing.allRisksDecided], [[], false], "ALL_MISSING_FACTS");
  const someMissing = factsOf([...nameless, awaiting({ documentId: "riley", displayName: " Riley Chen " })]);
  assert.deepEqual(someMissing.pendingNames, ["Riley Chen"], "SOME_MISSING_FACTS");
  const noneMissing = factsOf([awaiting({ documentId: "riley", displayName: "Riley Chen" }), awaiting({ documentId: "ana", displayName: "Ana Li" })]);
  assert.deepEqual(noneMissing.pendingNames, ["Ana Li", "Riley Chen"], "NONE_MISSING_FACTS");

  // The acceptance round's line (17.1-UI-SPEC §11.4), held by the participants, for both viewers.
  for (const actor of ["requestor", "analyst"] as const) {
    const line = (pendingNames: string[]) => read(sharedRequest, actor, acceptanceOpen({ requestorDecideCount: 0, pendingNames })).nextAction;
    assert.deepEqual(line([...allMissing.pendingNames]), { actor, holder: "participants", summary: "Waiting for the participants to decide." }, `ACCEPTANCE_ALL_MISSING_${actor}`);
    assert.deepEqual(line([...someMissing.pendingNames]), { actor, holder: "participants", summary: "Waiting for Riley Chen to decide." }, `ACCEPTANCE_SOME_MISSING_${actor}`);
    assert.deepEqual(line([...noneMissing.pendingNames]), { actor, holder: "participants", summary: "Waiting for Ana Li and Riley Chen to decide." }, `ACCEPTANCE_NONE_MISSING_${actor}`);
  }
  // Held by a Requestor with no display name: the analyst's line still names nobody empty.
  assert.equal(read(sharedRequest, "analyst", acceptanceOpen({ pendingNames: [] })).nextAction?.summary, "Waiting for the participants to decide.", "ACCEPTANCE_NAMELESS_REQUESTOR");

  // The response round's line (17 §14.5): the analyst's while the Requestor holds it, and both while the participants do.
  const responding = (requestorSubmitted: boolean, outstandingNames: string[]) => openRound({ requestorSubmitted, outstandingNames });
  assert.equal(read(sharedRequest, "analyst", responding(false, [])).nextAction?.summary, "Waiting for the participants to respond to round 1.", "RESPONSE_ALL_MISSING");
  assert.equal(read(sharedRequest, "analyst", responding(false, ["Riley Chen"])).nextAction?.summary, "Waiting for Riley Chen to respond to round 1.", "RESPONSE_SOME_MISSING");
  assert.equal(read(sharedRequest, "analyst", responding(false, ["Jane Doe", "Riley Chen"])).nextAction?.summary, "Waiting for Jane Doe and Riley Chen to respond to round 1.", "RESPONSE_NONE_MISSING");
  for (const actor of ["requestor", "analyst"] as const) {
    assert.deepEqual(read(sharedRequest, actor, responding(true, ["Riley Chen"])).nextAction, { actor, holder: "participants", summary: "Waiting for Riley Chen to respond to round 1." }, `RESPONSE_PARTICIPANTS_${actor}`);
  }
  for (const actor of ["requestor", "analyst"] as const) {
    for (const rounds of [acceptanceOpen({ pendingNames: [] }), acceptanceOpen({ requestorDecideCount: 0, pendingNames: [] }), responding(false, [])]) {
      assert.doesNotMatch(read(sharedRequest, actor, rounds).nextAction?.summary ?? "", /Waiting for {2}/u, `NO_EMPTY_NAME_${actor}`);
    }
  }
});

test("a request closed under this flow ends at Closed, and one released before it at Assessment released (D-45, D-53; W10)", () => {
  const closedRequest = request({ requestStatus: "closed", questionnaire: submittedQuestionnaire, assessment: releasedAssessment });
  const ranAcceptance = { ...NO_RESPONSE_ROUNDS, review: reviewedFacts, acceptance: { ...NO_ACCEPTANCE_ROUND, closedCount: 1 } };
  for (const actor of ["requestor", "analyst"] as const) {
    const closed = read(closedRequest, actor, ranAcceptance);
    assert.equal(closed.terminal, true, `CLOSED_TERMINAL_${actor}`);
    assert.equal(closed.currentKey, "closed", `CLOSED_KEY_${actor}`);
    assert.equal(closed.currentLabel, "Closed", `CLOSED_LABEL_${actor}`);
    assert.equal(closed.steps.length, 10, `CLOSED_TEN_STEPS_${actor}`);
    assert.deepEqual(closed.steps.at(-1), { key: "closed", label: "Closed", state: "completed" }, `CLOSED_LAST_STEP_${actor}`);
    assert.equal(stateOf(closed, "awaiting-acceptance"), "completed", `CLOSED_ACCEPTANCE_COMPLETE_${actor}`);
    assert.equal(stateOf(closed, "released-for-response"), "skipped", `CLOSED_NO_RESPONSE_ROUND_${actor}`);
    assert.equal(holderFor(closed), "none", `CLOSED_HOLDER_${actor}`);
    // The stepper's terminal line stands for "No action is required." on a closed request: no next action is served.
    assert.equal(closed.nextAction, null, `CLOSED_NO_NEXT_ACTION_${actor}`);
    assert.ok(!closed.steps.some((step) => step.key === "assessment-released"), `CLOSED_NOT_ASSESSMENT_RELEASED_${actor}`);

    const legacy = read(releasedRequest, actor, NO_RESPONSE_ROUNDS);
    assert.equal(legacy.currentKey, "assessment-released", `LEGACY_KEY_${actor}`);
    assert.equal(legacy.steps.length, 10, `LEGACY_TEN_STEPS_${actor}`);
    assert.deepEqual(legacy.steps.at(-1), { key: "assessment-released", label: "Assessment released", state: "current" }, `LEGACY_LAST_STEP_${actor}`);
    assert.equal(stateOf(legacy, "released-for-response"), "skipped", `LEGACY_RESPONSE_NOT_USED_${actor}`);
    assert.equal(stateOf(legacy, "awaiting-acceptance"), "skipped", `LEGACY_ACCEPTANCE_NOT_USED_${actor}`);
    assert.ok(!legacy.steps.some((step) => step.key === "closed"), `LEGACY_NOT_CLOSED_${actor}`);
    assert.equal(holderFor(legacy), "none", `LEGACY_HOLDER_${actor}`);
    assert.deepEqual(legacy.nextAction, { actor, holder: "none", summary: "No action is required." }, `LEGACY_NEXT_ACTION_${actor}`);

    // W10: a request that ran a Phase 17 response round and was then released through v1 used the response step.
    const respondedLegacy = read(releasedRequest, actor, { ...NO_RESPONSE_ROUNDS, closedCount: 1, requestorSubmitted: true });
    assert.equal(stateOf(respondedLegacy, "released-for-response"), "completed", `LEGACY_RESPONSE_COMPLETED_${actor}`);
    assert.equal(stateOf(respondedLegacy, "awaiting-acceptance"), "skipped", `LEGACY_RESPONSE_ACCEPTANCE_NOT_USED_${actor}`);
    assert.equal(respondedLegacy.currentKey, "assessment-released", `LEGACY_RESPONSE_KEY_${actor}`);
  }
});

test("a recalled acceptance round leaves the acceptance step to come and the review to be recorded again (D-24)", () => {
  // reviewCurrency reads a review recorded before the recall as reviewed-before-recall, so it is not recorded.
  const recalled = { ...NO_RESPONSE_ROUNDS, acceptance: { ...NO_ACCEPTANCE_ROUND, closedCount: 1 } };
  const analyst = read(sharedRequest, "analyst", recalled);
  assert.equal(analyst.currentKey, "assessment-drafted", "RECALLED_CURRENT");
  assert.equal(stateOf(analyst, "awaiting-acceptance"), "future", "RECALLED_ACCEPTANCE_FUTURE");
  assert.equal(analyst.nextAction?.summary, "Mark the assessment reviewed.", "RECALLED_MARK_REVIEWED");
});

/*
 * Phase 17.2 (D-13; 17.2-UI-SPEC §11 next action rows; pilot amendment 3): after a return with contest points open the
 * analyst answers them before 17.1's Mark reviewed and Submit rows, and the Requestor reads who sent the assessment back;
 * with a round open, every risk decided and points open, the analyst answers them before releasing. The holder is the
 * analyst in both, and no stepper step or stage is added. Riley Chen is the risk owner who sent the assessment back.
 */
type AcceptanceFacts = NonNullable<LifecycleRoundFacts["acceptance"]>;
const RETURNED_ROUND = { number: 1, outcome: "returned", closedByName: "Riley Chen", closedByPart: "risk-owner" };
const returnedRounds = (facts: Record<string, unknown> = {}, rounds: Partial<LifecycleRoundFacts> = {}): LifecycleRoundFacts =>
  ({ ...NO_RESPONSE_ROUNDS, ...rounds, acceptance: { ...NO_ACCEPTANCE_ROUND, closedCount: 1, openContestPointCount: 1, latestAcceptanceRound: RETURNED_ROUND, ...facts } as AcceptanceFacts }) as LifecycleRoundFacts;
const contestHref = "/app/review/assessments/assessment-1#contest-points";

test("after a return with a contest point open the analyst answers it, then marks the assessment reviewed and submits; the Requestor reads who sent it back; the analyst holds it (D-13)", () => {
  const analyst = read(sharedRequest, "analyst", returnedRounds());
  assert.equal(analyst.currentKey, "assessment-drafted", "RETURNED_CURRENT");
  assert.equal(holderFor(analyst), "analyst", "RETURNED_HOLDER");
  assert.deepEqual(analyst.nextAction, { actor: "analyst", holder: "analyst", summary: "Answer 1 contest point.", href: contestHref }, "ANSWER_ONE");
  assert.deepEqual(analyst.steps.map((step) => step.key), REQUEST_LIFECYCLE_STEPS.map((step) => step.key), "NO_NEW_STEP");
  assert.deepEqual(read(sharedRequest, "requestor", returnedRounds()).nextAction,
    { actor: "requestor", holder: "analyst", summary: "Riley Chen sent the assessment back. The Security Analyst is reworking it." }, "REQUESTOR_READS_THE_RETURN");
  assert.equal(read(sharedRequest, "analyst", returnedRounds({ openContestPointCount: 2 })).nextAction?.summary, "Answer 2 contest points.", "ANSWER_TWO");
  // Once every point is answered, 17.1's rows follow: Mark reviewed, then Submit.
  assert.equal(read(sharedRequest, "analyst", returnedRounds({ openContestPointCount: 0 })).nextAction?.summary, "Mark the assessment reviewed.", "THEN_MARK_REVIEWED");
  assert.equal(read(sharedRequest, "analyst", returnedRounds({ openContestPointCount: 0 }, { review: reviewedFacts })).nextAction?.summary, "Submit the final assessment.", "THEN_SUBMIT");
});

test("pilot amendment 3: with no name to show, the Requestor reads the nameless sent-back line, never an empty name (D-13; ruling 41)", () => {
  for (const closedByName of [null, " ", ""]) {
    const rounds = returnedRounds({ latestAcceptanceRound: { ...RETURNED_ROUND, closedByName } });
    assert.deepEqual(read(sharedRequest, "requestor", rounds).nextAction,
      { actor: "requestor", holder: "analyst", summary: "The assessment was sent back. The Security Analyst is reworking it." }, `NAMELESS_${JSON.stringify(closedByName)}`);
    assert.equal(read(sharedRequest, "analyst", rounds).nextAction?.summary, "Answer 1 contest point.", `NAMELESS_ANALYST_${JSON.stringify(closedByName)}`);
  }
  assert.equal(read(sharedRequest, "requestor", returnedRounds({ latestAcceptanceRound: { ...RETURNED_ROUND, closedByName: "  Riley Chen " } })).nextAction?.summary,
    "Riley Chen sent the assessment back. The Security Analyst is reworking it.", "TRIMMED_NAME");
});

test("with a round open, every risk decided and contest points open, the analyst answers them before releasing, and holds the request (D-12, D-13)", () => {
  const decided = (count: number) => acceptanceOpen({ requestorDecideCount: 0, pendingNames: [], allRisksDecided: true, openContestPointCount: count } as Partial<AcceptanceFacts>);
  const analyst = read(sharedRequest, "analyst", decided(1));
  assert.equal(analyst.currentKey, "awaiting-acceptance", "STILL_AWAITING_ACCEPTANCE");
  assert.equal(holderFor(analyst), "analyst", "POINTS_OPEN_HOLDER");
  assert.deepEqual(analyst.nextAction, { actor: "analyst", holder: "analyst", summary: "Answer 1 contest point, then release and close.", href: contestHref }, "ANSWER_THEN_RELEASE");
  assert.equal(read(sharedRequest, "analyst", decided(3)).nextAction?.summary, "Answer 3 contest points, then release and close.", "ANSWER_THREE_THEN_RELEASE");
  assert.deepEqual(read(sharedRequest, "requestor", decided(1)).nextAction,
    { actor: "requestor", holder: "analyst", summary: "The Security Analyst is answering contest points before releasing the assessment." }, "REQUESTOR_WAITS_ON_THE_ANSWERS");
  // With no point open, 17.1's release row stands.
  assert.equal(read(sharedRequest, "analyst", decided(0)).nextAction?.summary, "Release and close.", "RELEASE_WITH_NO_POINT_OPEN");
  // While a decision still waits, the points change nobody's turn.
  const pending = acceptanceOpen({ requestorDecideCount: 0, pendingNames: ["Riley Chen"], openContestPointCount: 2 } as Partial<AcceptanceFacts>);
  assert.equal(holderFor(read(sharedRequest, "analyst", pending)), "participants", "POINTS_DO_NOT_MOVE_THE_DECIDERS_TURN");
});

test("ruling 10: an outstanding responder with no display name keeps the response round with the participants; with every response submitted it is the analyst's", () => {
  const nameless = openRound({ requestorSubmitted: true, outstandingNames: [], outstandingCount: 1 } as Partial<LifecycleRoundFacts>);
  for (const actor of ["requestor", "analyst"] as const) {
    const lifecycle = read(sharedRequest, actor, nameless);
    assert.equal(holderFor(lifecycle), "participants", `NAMELESS_RESPONDER_HOLDER_${actor}`);
    assert.deepEqual(lifecycle.nextAction, { actor, holder: "participants", summary: "Waiting for the participants to respond to round 1." }, `NAMELESS_RESPONDER_LINE_${actor}`);
  }
  assert.equal(holderFor(read(sharedRequest, "analyst", openRound({ requestorSubmitted: true, outstandingNames: [], outstandingCount: 0 } as Partial<LifecycleRoundFacts>))), "analyst", "EVERY_RESPONSE_SUBMITTED");
});

test("F-W4: a returned acceptance round counts as closed exactly as a recalled one does", () => {
  const recalled = returnedRounds({ openContestPointCount: 0, latestAcceptanceRound: { ...RETURNED_ROUND, outcome: "recalled", closedByName: "Bob Doe", closedByPart: null } });
  const returned = returnedRounds({ openContestPointCount: 0 });
  for (const actor of ["requestor", "analyst"] as const) {
    const [left, right] = [read(sharedRequest, actor, recalled), read(sharedRequest, actor, returned)];
    assert.deepEqual([right.currentKey, right.steps, holderFor(right)], [left.currentKey, left.steps, holderFor(left)], `RETURNED_READS_AS_RECALLED_${actor}`);
  }
  const facts = acceptanceFactsOf({ openNumber: null, closedCount: 2, risks: [], requestorId: "jane" });
  assert.equal(facts.closedCount, 2, "CLOSED_COUNT_KEPT");
});

/*
 * 22-15 Task 3 (P22-E1 item 6, option (a); 22-UI-SPEC pilot amendment 11; INT-06): a questionnaire the analyst started
 * without AI (22-14) reads its third step as "Questionnaire started", never "Questionnaire generated", with its own
 * sentences; every other request reads as before, and every request still reads ten steps.
 */
const startedQuestionnaire = {
  ...generatedQuestionnaire, generatedDate: null,
  governanceLog: [{ schemaVersion: 1, kind: "started-without-ai", at: "2026-12-01T09:00:00.000Z", by: "bob-1", reason: "AI_CLASSIFICATION_ABOVE_CEILING" }],
};

test("a questionnaire started without AI reads step 3 as Questionnaire started with its own sentences, held by the analyst (P22-E1 item 6)", () => {
  const started = request({ requestStatus: "questionnaire-in-progress", questionnaire: startedQuestionnaire });
  for (const actor of ["requestor", "analyst"] as const) {
    const lifecycle = projectRequestLifecycle(started, viewer(actor), { assigneeName: "Bob Doe", responseRounds: NO_RESPONSE_ROUNDS });
    assert.equal(lifecycle.currentKey, "questionnaire-started", `STARTED_KEY_${actor}`);
    assert.equal(lifecycle.currentLabel, "Questionnaire started", `STARTED_LABEL_${actor}`);
    assert.equal(lifecycle.steps.length, 10, `STARTED_TEN_STEPS_${actor}`);
    assert.deepEqual(lifecycle.steps[2], { key: "questionnaire-started", label: "Questionnaire started", state: "current" }, `STARTED_STEP_${actor}`);
    assert.equal(JSON.stringify(servedRequestLifecycle(lifecycle)).includes("Questionnaire generated"), false, `STARTED_READS_GENERATED_${actor}`);
    assert.equal(holderFor(lifecycle), "analyst", `STARTED_HOLDER_${actor}`);
  }
  assert.deepEqual(projectRequestLifecycle(started, viewer("requestor"), { assigneeName: "Bob Doe", responseRounds: NO_RESPONSE_ROUNDS }).nextAction,
    { actor: "requestor", holder: "analyst", summary: "Bob Doe is preparing your questionnaire before sending it to you." }, "STARTED_REQUESTOR_NAMED");
  assert.deepEqual(projectRequestLifecycle(started, viewer("requestor"), noRounds).nextAction,
    { actor: "requestor", holder: "analyst", summary: "A Security Analyst is preparing your questionnaire before sending it to you." }, "STARTED_REQUESTOR_UNASSIGNED");
  assert.deepEqual(projectRequestLifecycle(started, viewer("analyst"), noRounds).nextAction,
    { actor: "analyst", holder: "analyst", summary: "Add questions, then release the questionnaire.", href: "/app/review/questionnaires/questionnaire-1" }, "STARTED_ANALYST_ACTION");

  // Once released, the third step stays "Questionnaire started", completed.
  const released = projectRequestLifecycle(request({ requestStatus: "questionnaire-in-progress", questionnaire: { ...startedQuestionnaire, releasedAt: at } }), viewer("analyst"), noRounds);
  assert.equal(released.currentKey, "questionnaire-released", "STARTED_THEN_RELEASED");
  assert.deepEqual(released.steps[2], { key: "questionnaire-started", label: "Questionnaire started", state: "completed" }, "STARTED_STEP_COMPLETED");

  // A questionnaire generated (by AI, later) and one with no start entry read as generated, unchanged.
  for (const questionnaire of [{ ...startedQuestionnaire, generatedDate: "2026-12-02T09:00:00.000Z" }, generatedQuestionnaire]) {
    const lifecycle = projectRequestLifecycle(request({ requestStatus: "questionnaire-in-progress", questionnaire }), viewer("requestor"), { assigneeName: "Bob Doe", responseRounds: NO_RESPONSE_ROUNDS });
    assert.deepEqual(lifecycle.steps[2], { key: "questionnaire-generated", label: "Questionnaire generated", state: "current" }, "GENERATED_UNCHANGED");
    assert.equal(lifecycle.nextAction?.summary, "Bob Doe is checking your questionnaire before sending it to you.", "GENERATED_SENTENCE_UNCHANGED");
  }

  // The fact itself, as deriveRequestLifecycle reads it; the ten steps and the legacy tenth are unchanged.
  const facts = { requestStatus: "questionnaire-in-progress", questionnaireExists: true, questionnaireReleased: false, questionnaireSubmitted: false, assessmentExists: false, reviewCurrent: false, assessmentReleased: false, questionnaireStartedWithoutAi: true };
  assert.equal(deriveRequestLifecycle(facts).currentKey, "questionnaire-started", "THE_FACT_SUBSTITUTES_THE_STEP");
  const withoutTheFact = { ...facts, questionnaireStartedWithoutAi: false };
  assert.equal(deriveRequestLifecycle(withoutTheFact).currentKey, "questionnaire-generated", "NO_FACT_NO_SUBSTITUTION");
  assert.deepEqual(REQUEST_LIFECYCLE_STEPS[2], { key: "questionnaire-generated", label: "Questionnaire generated" }, "THE_TEN_STEPS_UNCHANGED");
  const keys = [...REQUEST_LIFECYCLE_KEYS] as string[];
  assert.equal(keys.indexOf("questionnaire-started"), keys.indexOf("questionnaire-generated") + 1, "STARTED_KEY_SERVED_AFTER_GENERATED");

  // The review queue reads a started questionnaire as the analyst's, as it reads a generated one (D-30).
  assert.equal(selectReviewQueueBucket("requires-attention", started, () => false), true, "STARTED_REQUIRES_ATTENTION");
  assert.equal(selectReviewQueueBucket("awaiting-requestor", started, () => false), false, "STARTED_NOT_AWAITING_THE_REQUESTOR");
});
