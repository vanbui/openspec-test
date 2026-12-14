import { isActiveRisk } from "../../../csrm/active-risk";
import { requireAppetite } from "../../../csrm/acceptance/decision-sequence";
import { criteriaAppetite, criteriaFor } from "../../../csrm/configuration/round-criteria";
import { isException, scaleLabel, type RiskAppetite } from "../../../csrm/risk-scale";
import type { PeerApprovalState } from "../../../csrm/acceptance/review-currency";
import { isReleased } from "../../csrm-assessment/services/assessment-workflow";
import { questionnaireManualStartEntry, questionnaireState } from "../../csrm-questionnaire/services/questionnaire-scope";
import { projectRequestRelationships, requestActorFacts } from "./relationship-scope";

type RecordValue = Record<string, unknown>;
export type LifecycleKey = typeof REQUEST_LIFECYCLE_STEPS[number]["key"] | typeof LEGACY_RELEASED_STEP["key"] | typeof QUESTIONNAIRE_STARTED_STEP["key"];
/** Phase 17 D-07 (X-41): `skipped` is a step a request never used, read as "Not used" (the response or acceptance step). */
type LifecycleState = "completed" | "current" | "future" | "skipped";
type RequestActor = "requestor" | "analyst";
/**
 * Phase 17 D-08: `participants` holds a request while its open round waits on someone other than the Requestor;
 * Phase 17.1 D-49: also while an open acceptance round waits on a decision that is not the Requestor's.
 */
export type RequestHolder = "requestor" | "participants" | "analyst" | "none";

const isRecord = (value: unknown): value is RecordValue => typeof value === "object" && value !== null && !Array.isArray(value);
const nonEmptyString = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/*
 * The ten steps (Phase 17.1 D-49, D-53; UI-D15; 17.1-UI-SPEC §11.4): after Phase 17's "Released for response",
 * "Assessment reviewed", "Awaiting acceptance" and the terminal "Closed". A request released before this flow reads its
 * tenth step as LEGACY_RELEASED_STEP, "Assessment released", in Closed's place, so every request reads ten steps.
 */
export const REQUEST_LIFECYCLE_STEPS = Object.freeze([
  { key: "draft", label: "Draft" }, { key: "submitted", label: "Submitted" },
  { key: "questionnaire-generated", label: "Questionnaire generated" }, { key: "questionnaire-released", label: "Questionnaire released" },
  { key: "questionnaire-submitted", label: "Questionnaire submitted" }, { key: "assessment-drafted", label: "Assessment drafted" },
  { key: "released-for-response", label: "Released for response" },
  { key: "assessment-reviewed", label: "Assessment reviewed" }, { key: "awaiting-acceptance", label: "Awaiting acceptance" },
  { key: "closed", label: "Closed" },
] as const);

/** The tenth step of a request released before this flow (D-53): "Assessment released", never "Closed". */
export const LEGACY_RELEASED_STEP = Object.freeze({ key: "assessment-released", label: "Assessment released" } as const);

/*
 * 22-15 Task 3 (P22-E1 item 6, option (a); 22-UI-SPEC pilot amendment 11; INT-06): the third step of a request whose
 * questionnaire the analyst started without AI (22-14), in "Questionnaire generated"'s place, so a questionnaire nobody
 * generated is never called generated and every request still reads ten steps.
 */
export const QUESTIONNAIRE_STARTED_STEP = Object.freeze({ key: "questionnaire-started", label: "Questionnaire started" } as const);

/**
 * Every step key the lifecycle serves (MyRequestItem.stage.key's enum): the ten steps with the started third step right
 * after the generated one, and the legacy tenth.
 */
export const REQUEST_LIFECYCLE_KEYS: readonly LifecycleKey[] = Object.freeze(REQUEST_LIFECYCLE_STEPS.flatMap(({ key }): LifecycleKey[] => (
  key === "questionnaire-generated" ? [key, QUESTIONNAIRE_STARTED_STEP.key] : [key]
)).concat(LEGACY_RELEASED_STEP.key));

const GENERATED_STEP = 2;
const DRAFTED_STEP = 5;
const RESPONSE_STEP = 6;
const REVIEWED_STEP = 7;
const ACCEPTANCE_STEP = 8;
const LAST_STEP = 9;

/**
 * Phase 17.1 (D-22 to D-30, D-49): the request's acceptance rounds as the lifecycle reads them (loadLifecycleRoundFacts).
 * - openNumber: the open acceptance round's number, or null when none is open;
 * - closedCount: how many acceptance rounds have closed, recalled, returned or completed (any round with closedAt);
 * - requestorDecideCount and requestorApproveCount: the Requestor's pending acts in the open round: the risks they
 *   decide (an awaiting-owner risk they own, or a Critical awaiting-executive risk they approve) and the decisions they
 *   approve (a High awaiting-executive risk they approve);
 * - pendingNames: the display names of everyone with a pending act in the open round, the Requestor first;
 * - allRisksDecided: no active risk waits on its owner or its executive approver;
 * - Phase 17.2 (D-12, D-13): openContestPointCount, how many contest points of the assessment are open, whichever round
 *   raised them, and latestAcceptanceRound, the highest-numbered acceptance round with its outcome as stored (`returned`
 *   included) and, once closed, who closed it: their display name (null when they have none to show) and part.
 */
export type LifecycleAcceptanceFacts = {
  openNumber: number | null;
  closedCount: number;
  requestorDecideCount: number;
  requestorApproveCount: number;
  pendingNames: readonly string[];
  allRisksDecided: boolean;
  openContestPointCount: number;
  latestAcceptanceRound: LatestAcceptanceRound | null;
};

/** Phase 17.2 (D-13): the latest acceptance round as the next actions read it. */
export type LatestAcceptanceRound = Readonly<{ number: number; outcome: string | null; closedByName: string | null; closedByPart: string | null }>;

/** No acceptance round ever opened. */
export const NO_ACCEPTANCE_ROUND: LifecycleAcceptanceFacts = Object.freeze({
  openNumber: null, closedCount: 0, requestorDecideCount: 0, requestorApproveCount: 0, pendingNames: Object.freeze([]), allRisksDecided: false,
  openContestPointCount: 0, latestAcceptanceRound: null,
});

/**
 * Phase 17.1 (D-09 to D-14): where the assessment's review stands (assessment-review.ts's loadLifecycleReviewFacts):
 * recorded when the explicit review is current, the peer approval's state, and the named colleague's display name.
 */
export type LifecycleReviewFacts = { recorded: boolean; peerApproval: PeerApprovalState; peerApproverName: string | null };

/** No review recorded (an assessment the review read does not cover, or no assessment). */
export const NO_REVIEW: LifecycleReviewFacts = Object.freeze({ recorded: false, peerApproval: "not-required", peerApproverName: null });

/**
 * Phase 17 D-07, D-08: the request's response rounds as the lifecycle reads them (loadLifecycleRoundFacts).
 * - openNumber: the open round's number, or null when no round is open;
 * - closedCount: how many rounds have closed (rounds are numbered from 1, so the last closed round is this number);
 * - requestorSubmitted: the Requestor's response in the open round is not awaited (submitted, or not asked);
 * - outstandingNames: the display names of the participants whose response in the open round is not submitted, the
 *   Requestor first; a responder with no display name adds none, so the names are for the sentences only;
 * - outstandingCount (ruling 10): how many responders of the open round, the Requestor included, named or not, have not
 *   submitted their response: the holder reads it, as the SQL holder does, which joins no name;
 * - undecidedCount and firstUndecidedRiskId: the undecided proposals of submitted responses on active Risks.
 * Phase 17.1 (D-49) adds the assessment's acceptance rounds and its review (absent: none ever opened, not reviewed).
 */
export type LifecycleRoundFacts = {
  openNumber: number | null;
  closedCount: number;
  requestorSubmitted: boolean;
  outstandingNames: readonly string[];
  outstandingCount: number;
  undecidedCount: number;
  firstUndecidedRiskId: string | null;
  acceptance?: LifecycleAcceptanceFacts;
  review?: LifecycleReviewFacts;
};

/** No response round ever opened: every request before Phase 17's flow, and every request whose assessment never left the analyst. */
export const NO_RESPONSE_ROUNDS: LifecycleRoundFacts = Object.freeze({
  openNumber: null, closedCount: 0, requestorSubmitted: false, outstandingNames: Object.freeze([]), outstandingCount: 0, undecidedCount: 0, firstUndecidedRiskId: null,
  acceptance: NO_ACCEPTANCE_ROUND, review: NO_REVIEW,
});

/** A review counts for the lifecycle once it is recorded with any peer approval the policy needs (D-49). */
export function reviewIsCurrent(review: LifecycleReviewFacts | undefined): boolean {
  return review !== undefined && review.recorded && (review.peerApproval === "not-required" || review.peerApproval === "approved");
}

/**
 * The facts the lifecycle derives from. An absent `responseRounds` means no round of either kind ever opened.
 * `reviewCurrent` (Phase 17.1 D-49) is reviewIsCurrent of the assessment's review facts: the explicit review is current
 * with any peer approval it needs.
 */
export type RequestLifecycleFacts = {
  requestStatus: unknown; questionnaireExists: boolean; questionnaireReleased: boolean; questionnaireSubmitted: boolean;
  assessmentExists: boolean; reviewCurrent: boolean; assessmentReleased: boolean; responseRounds?: LifecycleRoundFacts;
  /** 22-15 Task 3: the questionnaire was started without AI and never generated (questionnaireStartedWithoutAi); absent reads false. */
  questionnaireStartedWithoutAi?: boolean;
};
type NextAction = { actor: RequestActor | "none"; holder: RequestHolder; summary: string; href?: string };
/** The served lifecycle (AssessmentRequestLifecycle): exactly the published keys. */
export type ServedRequestLifecycle = { currentKey: LifecycleKey; currentLabel: string; terminal: boolean; nextAction: NextAction | null; steps: readonly { key: LifecycleKey; label: string; state: LifecycleState }[] };
/**
 * The lifecycle with the holder its facts decide (D-20, Phase 17 D-08), for the server's own lists. The holder is not a
 * published key of the lifecycle, so a route serves servedRequestLifecycle(lifecycle), never the lifecycle as is.
 */
export type RequestLifecycle = ServedRequestLifecycle & { readonly holder: RequestHolder };

/*
 * D-20: who holds the work at each step, whoever is looking. The Requestor holds a draft and a released
 * questionnaire; nobody holds a released assessment or a closed request; the Security Analyst holds every other step.
 * While a response round or an acceptance round is open (Phase 17 D-08, Phase 17.1 D-49) the holder follows the
 * responses or the decisions instead (decideHolder). Plan 11-10's "waiting on me" predicate must equal holderFor, so
 * its equivalence test reads it.
 */
const REQUEST_HOLDERS: Readonly<Record<LifecycleKey, RequestHolder>> = Object.freeze({
  draft: "requestor", submitted: "analyst", "questionnaire-generated": "analyst", "questionnaire-started": "analyst", "questionnaire-released": "requestor",
  "questionnaire-submitted": "analyst", "assessment-drafted": "analyst", "released-for-response": "analyst", "assessment-reviewed": "analyst",
  "awaiting-acceptance": "participants", closed: "none", "assessment-released": "none",
});

/**
 * Phase 17 D-08: while a response round is open, the Requestor holds the request until their response is submitted,
 * then the other participants until theirs are, then the Security Analyst. Phase 17.1 D-49: while an acceptance round
 * is open, the Requestor while they have a pending act, the participants while only others do, then the Security
 * Analyst once every active risk is decided. Otherwise the step's D-20 holder.
 */
function decideHolder(currentKey: LifecycleKey, terminal: boolean, rounds: LifecycleRoundFacts): RequestHolder {
  if (terminal) return "none";
  if (currentKey === "awaiting-acceptance") {
    const acceptance = rounds.acceptance ?? NO_ACCEPTANCE_ROUND;
    if (acceptance.requestorDecideCount + acceptance.requestorApproveCount > 0) return "requestor";
    return acceptance.allRisksDecided ? "analyst" : "participants";
  }
  if (currentKey === "released-for-response") {
    if (!rounds.requestorSubmitted) return "requestor";
    // Ruling 10: a count, never the names, so a responder with no display name still holds the turn.
    return rounds.outstandingCount > 0 ? "participants" : "analyst";
  }
  return REQUEST_HOLDERS[currentKey];
}

/** Who holds the request at its lifecycle stage (D-20; Phase 17 D-08), the same for every viewer. */
export function holderFor(lifecycle: RequestLifecycle): RequestHolder {
  return lifecycle.holder;
}

/** The lifecycle as a route serves it: the published keys alone (AssessmentRequestLifecycle, additionalProperties false). */
export function servedRequestLifecycle(lifecycle: RequestLifecycle): ServedRequestLifecycle {
  const { currentKey, currentLabel, terminal, nextAction, steps } = lifecycle;
  return { currentKey, currentLabel, terminal, nextAction, steps };
}

function highestMatchingStep(facts: RequestLifecycleFacts): number {
  if (facts.requestStatus === "closed") return LAST_STEP;
  if (facts.assessmentReleased) return LAST_STEP;
  if (facts.reviewCurrent) return REVIEWED_STEP;
  if (facts.assessmentExists) return DRAFTED_STEP;
  if (facts.questionnaireSubmitted) return 4;
  if (facts.questionnaireReleased) return 3;
  if (facts.questionnaireExists) return GENERATED_STEP;
  return facts.requestStatus === "draft" ? 0 : 1;
}

/*
 * Phase 17 D-07 (research §C): the response step is decided apart from the highest milestone. While a round is open
 * it is the current step; once one has closed it is completed and the current step is at least "Assessment
 * reviewed", so exactly one step is current; a request that never ran a round reads it as skipped once it moved past
 * it, and as future before.
 *
 * Phase 17.1 (D-49, D-53; 17.1-PLAN-CHECK iteration 2, W10): "Assessment reviewed" is reached once the review is current
 * with any peer approval it needs. While an acceptance round is open (at most one round of either kind is open, D-22)
 * "Awaiting acceptance" is current; once the request is closed it is completed when an acceptance round ran, and a
 * request that moved past it with none (a release before this flow, or a close with no round) reads it as skipped. A
 * recalled round leaves it to come. The tenth step is "Closed", or "Assessment released" for a request released before
 * this flow and never closed.
 */
export function deriveRequestLifecycle(facts: RequestLifecycleFacts): RequestLifecycle {
  const rounds = facts.responseRounds ?? NO_RESPONSE_ROUNDS;
  const acceptance = rounds.acceptance ?? NO_ACCEPTANCE_ROUND;
  const terminal = facts.requestStatus === "closed";
  const highest = highestMatchingStep(facts);
  const beforeTheEnd = !terminal && highest < LAST_STEP;
  const acceptanceOpen = acceptance.openNumber !== null && beforeTheEnd;
  const roundOpen = !acceptanceOpen && rounds.openNumber !== null && beforeTheEnd;
  const roundClosed = rounds.closedCount > 0;
  const currentIndex = acceptanceOpen ? ACCEPTANCE_STEP
    : roundOpen ? RESPONSE_STEP
      : roundClosed && beforeTheEnd ? Math.max(highest, REVIEWED_STEP) : highest;
  const legacyRelease = !terminal && facts.assessmentReleased;
  const tenSteps: readonly { key: LifecycleKey; label: string }[] = legacyRelease
    ? [...REQUEST_LIFECYCLE_STEPS.slice(0, LAST_STEP), LEGACY_RELEASED_STEP]
    : REQUEST_LIFECYCLE_STEPS;
  // 22-15 Task 3 (P22-E1 item 6, option (a)): a questionnaire started without AI reads its step as started, never generated.
  const steps = facts.questionnaireStartedWithoutAi === true
    ? tenSteps.map((step, index) => (index === GENERATED_STEP ? QUESTIONNAIRE_STARTED_STEP : step))
    : tenSteps;
  const current = steps[currentIndex];
  const stateOf = (index: number): LifecycleState => {
    if (index === RESPONSE_STEP && !roundOpen) {
      if (roundClosed) return "completed";
      return terminal || currentIndex > RESPONSE_STEP ? "skipped" : "future";
    }
    if (index === ACCEPTANCE_STEP && !acceptanceOpen) {
      if (!terminal && currentIndex <= ACCEPTANCE_STEP) return "future";
      return acceptance.closedCount > 0 ? "completed" : "skipped";
    }
    if (terminal || index < currentIndex) return "completed";
    return index === currentIndex ? "current" : "future";
  };
  return {
    currentKey: current.key, currentLabel: current.label, terminal, nextAction: null,
    steps: steps.map((step, index) => ({ key: step.key, label: step.label, state: stateOf(index) })),
    holder: decideHolder(current.key, terminal, rounds),
  };
}

/**
 * Who the Requestor's sentences may name (D-17): the assigned analyst's display name alone, or nobody. Every served
 * lifecycle is told its response rounds (Phase 17, loadLifecycleRoundFacts), so none reads "no round" by omission.
 */
export type RequestLifecycleOptions = {
  assigneeName?: string | null;
  responseRounds: LifecycleRoundFacts;
  /**
   * Whether the Requestor reading is a human Security Analyst, so their awaited response or decision links to the analyst
   * page: before release the participant page reads as missing to them (17 D-27). Absent, it is false.
   */
  opensAnalystPage?: boolean;
};

type AnalystHeldStep = "submitted" | "questionnaire-generated" | "questionnaire-started" | "questionnaire-submitted" | "assessment-drafted" | "assessment-reviewed" | "release-and-close";

/*
 * 13-UI-SPEC §12.1 (D-17): while a Security Analyst holds the work, the Requestor reads the assigned analyst's display
 * name, or, when nobody has picked the request up, a sentence that says so at the submitted step and names "a Security
 * Analyst" after it. The analysts' sentences and the holder are unchanged. Phase 17.1 (17.1-UI-SPEC §11.4): once the
 * review is recorded the analyst is finishing the assessment before asking for decisions, and once every risk is
 * decided they will release it and close the request.
 */
const REQUESTOR_WAITING_SENTENCES: Readonly<Record<AnalystHeldStep, { named: (name: string) => string; unassigned: string }>> = Object.freeze({
  submitted: {
    named: (name) => `${name} is reviewing your request and will send you a questionnaire to answer.`,
    unassigned: "Your request is waiting for a Security Analyst to pick it up. They’ll then send you a questionnaire to answer.",
  },
  "questionnaire-generated": {
    named: (name) => `${name} is checking your questionnaire before sending it to you.`,
    unassigned: "A Security Analyst is checking your questionnaire before sending it to you.",
  },
  // 22-15 Task 3 (22-UI-SPEC pilot amendment 11, option (a)): the analyst writes a started questionnaire's questions.
  "questionnaire-started": {
    named: (name) => `${name} is preparing your questionnaire before sending it to you.`,
    unassigned: "A Security Analyst is preparing your questionnaire before sending it to you.",
  },
  "questionnaire-submitted": {
    named: (name) => `${name} is reviewing your answers to assess the request’s risk.`,
    unassigned: "A Security Analyst is reviewing your answers to assess the request’s risk.",
  },
  "assessment-drafted": {
    named: (name) => `${name} is preparing your risk assessment.`,
    unassigned: "A Security Analyst is preparing your risk assessment.",
  },
  "assessment-reviewed": {
    named: (name) => `${name} is finishing your risk assessment before asking for decisions.`,
    unassigned: "A Security Analyst is finishing your risk assessment before asking for decisions.",
  },
  "release-and-close": {
    named: (name) => `${name} will release the assessment and close the request.`,
    unassigned: "A Security Analyst will release the assessment and close the request.",
  },
});

function requestorWaitingSentence(step: AnalystHeldStep, assigneeName: string | null | undefined): string {
  const sentences = REQUESTOR_WAITING_SENTENCES[step];
  return nonEmptyString(assigneeName) ? sentences.named(assigneeName.trim()) : sentences.unassigned;
}

/**
 * 17-UI-SPEC §14.4: up to two names (`Ana Li and Sam Roe`), then `{k} participants`. Code review BA-06 (17.1-PLAN-CHECK
 * ruling 41; 17.1-UI-SPEC amendment 9): a pending person with no display name adds none (nameOf, the responder read),
 * so the line lists only the names that exist, and with none it reads `the participants`: an empty name never renders.
 */
function namesText(names: readonly string[]): string {
  if (names.length === 0) return "the participants";
  if (names.length >= 3) return `${names.length} participants`;
  return names.join(" and ");
}

/** The assigned analyst as the Requestor's round sentences name them (13 §12.1): `A Security Analyst` when unpicked. */
function analystName(assigneeName: string | null | undefined): string {
  return nonEmptyString(assigneeName) ? assigneeName.trim() : "A Security Analyst";
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * 17.1-UI-SPEC §11.2, §11.4: the Requestor's own acts in the open acceptance round, `Decide {k} {risk|risks}.`,
 * `Approve {k} {decision|decisions}.`, or both joined by `and`.
 */
function decisionsSentence(decide: number, approve: number): string {
  if (decide > 0 && approve > 0) return `Decide ${plural(decide, "risk", "risks")} and approve ${plural(approve, "decision", "decisions")}.`;
  if (decide > 0) return `Decide ${plural(decide, "risk", "risks")}.`;
  return `Approve ${plural(approve, "decision", "decisions")}.`;
}

type ActionSentences = { requestor: string; analyst: string; href?: string };

/*
 * 17-UI-SPEC §14.4 (D-07): the response stage's sentences. The holder's own sentence is verb-first and linked where
 * the server can; the participants holder is never the viewer, so its sentence is never linked (RB-I1). Phase 17.1
 * (17.1-UI-SPEC §11.4; D-49): the acceptance stage's sentences, in the same form.
 */
function roundAction(input: {
  currentKey: LifecycleKey; holder: RequestHolder; actor: RequestActor; rounds: LifecycleRoundFacts; assigneeName: string | null | undefined;
  requestorAssessmentId: string | undefined; analystAssessmentId: string | undefined; opensAnalystPage: boolean;
}): ActionSentences | null {
  const { currentKey, holder, actor, rounds, assigneeName, requestorAssessmentId, analystAssessmentId, opensAnalystPage } = input;
  const analystHref = (fragment: string) => (actor === "analyst" && analystAssessmentId
    ? `/app/review/assessments/${encodeURIComponent(analystAssessmentId)}#${fragment}` : undefined);
  const requestorHref = (fragment: string) => (actor === "requestor" && requestorAssessmentId
    ? `${opensAnalystPage ? "/app/review/assessments" : "/app/assessments"}/${encodeURIComponent(requestorAssessmentId)}#${fragment}` : undefined);
  const acceptance = rounds.acceptance ?? NO_ACCEPTANCE_ROUND;
  if (currentKey === "awaiting-acceptance" && acceptance.openNumber !== null) {
    const waiting = `Waiting for ${namesText(acceptance.pendingNames)} to decide.`;
    if (holder === "requestor") {
      const href = requestorHref("your-decisions");
      return { requestor: decisionsSentence(acceptance.requestorDecideCount, acceptance.requestorApproveCount), analyst: waiting, ...(href ? { href } : {}) };
    }
    if (holder === "participants") return { requestor: waiting, analyst: waiting };
    // Phase 17.2 (D-12, D-13; 17.2-UI-SPEC §11): every risk is decided, but an open contest point holds release back.
    const points = acceptance.openContestPointCount;
    if (points > 0) {
      const contestHref = analystHref("contest-points");
      return {
        requestor: "The Security Analyst is answering contest points before releasing the assessment.",
        analyst: `Answer ${plural(points, "contest point", "contest points")}, then release and close.`,
        ...(contestHref ? { href: contestHref } : {}),
      };
    }
    const href = analystHref("acceptance-round");
    return { requestor: requestorWaitingSentence("release-and-close", assigneeName), analyst: "Release and close.", ...(href ? { href } : {}) };
  }
  if (currentKey === "released-for-response" && rounds.openNumber !== null) {
    const round = rounds.openNumber;
    const waiting = `Waiting for ${namesText(rounds.outstandingNames)} to respond to round ${round}.`;
    if (holder === "requestor") {
      const href = requestorHref("your-response");
      return { requestor: `Respond to round ${round}.`, analyst: waiting, ...(href ? { href } : {}) };
    }
    if (holder === "participants") return { requestor: waiting, analyst: waiting };
    const href = analystHref("response-round");
    return { requestor: `${analystName(assigneeName)} is reviewing the responses to round ${round}.`, analyst: `Close round ${round} and decide the responses.`, ...(href ? { href } : {}) };
  }
  if (currentKey === "assessment-reviewed" && rounds.openNumber === null && rounds.closedCount > 0 && rounds.undecidedCount > 0) {
    const undecided = rounds.undecidedCount;
    const href = analystHref(rounds.firstUndecidedRiskId ? `risk-${encodeURIComponent(rounds.firstUndecidedRiskId)}-responses` : "response-round");
    return {
      requestor: `${analystName(assigneeName)} is deciding the responses and updating your risk assessment.`,
      analyst: `Decide ${undecided} ${undecided === 1 ? "proposal" : "proposals"} from round ${rounds.closedCount}.`,
      ...(href ? { href } : {}),
    };
  }
  return null;
}

/*
 * Phase 17.1 (17.1-UI-SPEC §11.4; D-09 to D-14): the analyst's step while they prepare the assessment for decisions,
 * from where its review stands: mark it reviewed, then ask a second Security Analyst to approve where the policy needs
 * it (or wait on the one asked), then submit the final assessment. The Requestor reads that the analyst is preparing it
 * until the review is recorded, then that they are finishing it before asking for decisions.
 */
function preparingAction(review: LifecycleReviewFacts, assigneeName: string | null | undefined, analystHref: (fragment: string) => string | undefined): ActionSentences {
  const requestor = requestorWaitingSentence(review.recorded ? "assessment-reviewed" : "assessment-drafted", assigneeName);
  const linked = (analyst: string): ActionSentences => {
    const href = analystHref("review-and-submit");
    return { requestor, analyst, ...(href ? { href } : {}) };
  };
  if (!review.recorded) return linked("Mark the assessment reviewed.");
  if (review.peerApproval === "not-asked") return linked("Ask a second Security Analyst to approve.");
  if (review.peerApproval === "asked") return { requestor, analyst: `Waiting for ${review.peerApproverName ?? "a second Security Analyst"} to approve.` };
  return linked("Submit the final assessment.");
}

/*
 * Phase 17.2 (D-12, D-13; 17.2-UI-SPEC §11; pilot amendment 3): while the analyst prepares the assessment with no
 * acceptance round open and contest points still open, answering them comes before 17.1's Mark reviewed and Submit rows,
 * because Mark reviewed waits for every answer. After a return the Requestor reads who sent the assessment back, or its
 * nameless form when the sender has no name to show; otherwise (a recalled round's points) the Requestor reads 17.1's
 * preparing sentence. Null when no point is open, so 17.1's rows follow.
 */
function reworkAction(acceptance: LifecycleAcceptanceFacts, analystHref: (fragment: string) => string | undefined): { analyst: string; requestor: string | null; href?: string } | null {
  const points = acceptance.openContestPointCount;
  if (acceptance.openNumber !== null || points <= 0) return null;
  const round = acceptance.latestAcceptanceRound;
  const requestor = round?.outcome === "returned"
    ? `${nonEmptyString(round.closedByName) ? `${round.closedByName.trim()} sent the assessment back.` : "The assessment was sent back."} The Security Analyst is reworking it.`
    : null;
  const href = analystHref("contest-points");
  return { analyst: `Answer ${plural(points, "contest point", "contest points")}.`, requestor, ...(href ? { href } : {}) };
}

function actionFor(lifecycle: RequestLifecycle, actor: RequestActor, request: RecordValue, relationships: RecordValue, options: RequestLifecycleOptions): NextAction {
  const { currentKey, holder } = lifecycle;
  const requestId = nonEmptyString(request.documentId) ? request.documentId : undefined;
  const assigneeName = options.assigneeName;
  const questionnaire = isRecord(relationships.questionnaire) ? relationships.questionnaire : {};
  const assessment = isRecord(relationships.assessment) ? relationships.assessment : {};
  const questionnaireId = questionnaire.availability === "available" && nonEmptyString(questionnaire.documentId) ? questionnaire.documentId : undefined;
  const assessmentId = assessment.availability === "available" && nonEmptyString(assessment.documentId) ? assessment.documentId : undefined;
  const requestHref = requestId ? actor === "analyst" ? `/app/review/requests/${encodeURIComponent(requestId)}` : `/app/requests/${encodeURIComponent(requestId)}` : undefined;
  const questionnaireHref = questionnaireId ? actor === "analyst" ? `/app/review/questionnaires/${encodeURIComponent(questionnaireId)}` : `/app/questionnaires/${encodeURIComponent(questionnaireId)}` : undefined;
  /*
   * A Requestor whose response or decision is awaited is a participant of the assessment (Phase 17 D-22; Phase 17.1
   * D-25), so their sentence links to the participant page's response or decisions area even before release; the
   * relationship still names no unreleased record. A human Security Analyst takes part on the analyst page instead.
   */
  const requestAssessment = isRecord(request.assessment) && nonEmptyString(request.assessment.documentId) ? request.assessment.documentId : undefined;
  const round = roundAction({
    currentKey, holder, actor, rounds: options.responseRounds, assigneeName,
    requestorAssessmentId: requestAssessment, analystAssessmentId: actor === "analyst" ? assessmentId : undefined,
    opensAnalystPage: options.opensAnalystPage === true,
  });
  if (round) return { actor, holder, summary: round[actor], ...(round.href ? { href: round.href } : {}) };
  /*
   * UI-SPEC §6.1 (D-27): the holder's own action is verb-first; whoever waits reads what the holder is doing,
   * naming them: the Requestor reads the assigned analyst's display name (13-UI-SPEC §12.1, D-17). A Requestor's
   * sentence names no unreleased record, and an href goes only to the viewer who holds the step.
   */
  const waiting = (step: AnalystHeldStep) => requestorWaitingSentence(step, assigneeName);
  const analystHref = (fragment: string) => (actor === "analyst" && assessmentId
    ? `/app/review/assessments/${encodeURIComponent(assessmentId)}#${fragment}` : undefined);
  const preparing = (): ActionSentences => {
    const prepared = preparingAction(options.responseRounds.review ?? NO_REVIEW, assigneeName, analystHref);
    const rework = reworkAction(options.responseRounds.acceptance ?? NO_ACCEPTANCE_ROUND, analystHref);
    return rework === null ? prepared : { analyst: rework.analyst, requestor: rework.requestor ?? prepared.requestor, ...(rework.href ? { href: rework.href } : {}) };
  };
  const actions: Record<Exclude<LifecycleKey, "released-for-response" | "awaiting-acceptance" | "assessment-drafted" | "assessment-reviewed">, ActionSentences> = {
    draft: { requestor: "Complete and submit this request.", analyst: "The Requestor hasn’t submitted this request yet.", href: actor === "requestor" ? requestHref : undefined },
    submitted: { requestor: waiting("submitted"), analyst: "Generate the questionnaire.", href: actor === "analyst" ? requestHref : undefined },
    "questionnaire-generated": { requestor: waiting("questionnaire-generated"), analyst: "Review and release the questionnaire.", href: actor === "analyst" ? questionnaireHref : undefined },
    "questionnaire-started": { requestor: waiting("questionnaire-started"), analyst: "Add questions, then release the questionnaire.", href: actor === "analyst" ? questionnaireHref : undefined },
    "questionnaire-released": { requestor: "Answer and submit the questionnaire.", analyst: "The Requestor is answering the questionnaire.", href: actor === "requestor" ? questionnaireHref : undefined },
    "questionnaire-submitted": { requestor: waiting("questionnaire-submitted"), analyst: "Draft the assessment.", href: actor === "analyst" ? questionnaireHref : undefined },
    "assessment-released": { requestor: "No action is required.", analyst: "No action is required." },
    closed: { requestor: "No action is required.", analyst: "No action is required." },
  };
  // The response and acceptance steps are current only while their round is open, which roundAction answers.
  const action = currentKey === "assessment-drafted" || currentKey === "assessment-reviewed" || currentKey === "released-for-response" || currentKey === "awaiting-acceptance"
    ? preparing()
    : actions[currentKey];
  return { actor, holder, summary: action[actor], ...(action.href ? { href: action.href } : {}) };
}

/**
 * 22-15 Task 3 (P22-E1 item 6): whether a populated questionnaire was started without AI (22-14's governance entry) and
 * never generated since, so its lifecycle step reads "Questionnaire started".
 */
export function questionnaireStartedWithoutAi(questionnaire: unknown): boolean {
  return isRecord(questionnaire) && questionnaireManualStartEntry(questionnaire) !== null;
}

/**
 * The request's lifecycle as `state`'s viewer reads it, with its holder. `options.assigneeName` is the assigned
 * analyst's display name, read with PERSON_FIELDS by the caller; only the Requestor's sentences use it (D-17).
 * `options.responseRounds` is the request's loadLifecycleRoundFacts answer (Phase 17 D-07, D-08; Phase 17.1 D-49, with
 * the acceptance rounds and the review). A route serves servedRequestLifecycle of the result.
 */
export function projectRequestLifecycle(document: unknown, state: unknown, options: RequestLifecycleOptions): RequestLifecycle {
  const request = isRecord(document) ? document : {};
  const questionnaire = isRecord(request.questionnaire) ? request.questionnaire : null;
  const assessment = isRecord(request.assessment) ? request.assessment : null;
  const lifecycle = deriveRequestLifecycle({
    requestStatus: request.requestStatus, questionnaireExists: questionnaire !== null,
    questionnaireReleased: questionnaire !== null && nonEmptyString(questionnaire.releasedAt),
    questionnaireSubmitted: questionnaire !== null && questionnaireState(questionnaire) === "submitted",
    questionnaireStartedWithoutAi: questionnaireStartedWithoutAi(questionnaire),
    assessmentExists: assessment !== null,
    reviewCurrent: assessment !== null && reviewIsCurrent(options.responseRounds.review),
    assessmentReleased: assessment !== null && isReleased(assessment),
    responseRounds: options.responseRounds,
  });
  if (lifecycle.terminal) return lifecycle;
  const actor: RequestActor = requestActorFacts(state).analyst ? "analyst" : "requestor";
  return { ...lifecycle, nextAction: actionFor(lifecycle, actor, request, projectRequestRelationships(request, state), options) };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The round facts (Phase 17 D-07, D-08; 17-10 "Who supplies the facts"; Phase 17.1 D-49 adds the acceptance rounds
 * and the review): one batched read for a page of requests.
 * ------------------------------------------------------------------------------------------------------------------- */

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
/* The participant parts a sender's closedByParts may name, in their closed order (17.2-05). */
const CLOSING_PARTS: readonly string[] = Object.freeze(["requestor", "risk-owner", "executive-approver"]);
const ACCEPTANCE_KIND = "acceptance";
const RESPONSE_KIND = "response";
/* A person as the sentences name them: the documentId and the display name alone (PERSON_FIELDS). */
const PERSON = { fields: ["documentId", "displayName"] } as const;
/** The most requests one read takes: a page of My requests or one batch of an export's hydration. */
export const MAX_LIFECYCLE_ROUND_REQUESTS = 500;

type FindMany = { findMany: (query: RecordValue) => Promise<RecordValue[]> };
type DocumentReader = { documents: (uid: string) => unknown };
const documents = (strapi: DocumentReader, uid: string): FindMany => strapi.documents(uid) as FindMany;

const idOf = (value: unknown): string | null => (isRecord(value) && nonEmptyString(value.documentId) ? value.documentId : null);

const nameOf = (value: unknown): string | null => (isRecord(value) && nonEmptyString(value.displayName) ? value.displayName.trim() : null);

/*
 * Phase 17.1 (D-49; research "Lifecycle, Holder, Queues and Lists"): the pending acts of the open acceptance round, over
 * the assessment's active risks: an awaiting-owner risk waits on its risk owner, an awaiting-executive one on its
 * executive approver. A person's decide count is the awaiting-owner risks they own and the awaiting-executive risks
 * whose rating the round's appetite makes the executive approver's exception (they decide those, D-29); their approve
 * count is the other awaiting-executive risks they approve. Every active risk is decided when none waits. The same
 * predicate as the queue's and My requests' SQL (review-queue-repository.ts's acceptanceActPending). Phase 22 (22
 * verification gap 1; D-11, D-14): the split follows `appetite`, the open round's criteria, never a fixed rating.
 */
export function acceptanceFactsOf(input: {
  openNumber: number | null; closedCount: number; risks: readonly RecordValue[]; requestorId: string | null;
  /** Phase 17.2 (D-12, D-13): the assessment's open contest points and its latest acceptance round (none when absent). */
  openContestPointCount?: number; latestAcceptanceRound?: LatestAcceptanceRound | null;
  /** Phase 22 (D-11): the appetite of the open round's criteria (criteriaFor); required while a round is open. */
  appetite?: RiskAppetite;
}): LifecycleAcceptanceFacts {
  const { openNumber, closedCount, requestorId } = input;
  const contest = { openContestPointCount: input.openContestPointCount ?? 0, latestAcceptanceRound: input.latestAcceptanceRound ?? null };
  if (openNumber === null) return Object.freeze({ ...NO_ACCEPTANCE_ROUND, closedCount, ...contest });
  const appetite = requireAppetite(input.appetite);
  let requestorDecideCount = 0;
  let requestorApproveCount = 0;
  let waiting = 0;
  const others = new Map<string, string>();
  let requestorName: string | null = null;
  for (const risk of input.risks) {
    if (!isActiveRisk(risk)) continue;
    const awaited = risk.acceptanceState === "awaiting-owner" ? risk.riskOwner : risk.acceptanceState === "awaiting-executive" ? risk.executiveApprover : undefined;
    if (awaited === undefined) continue;
    waiting += 1;
    const personId = idOf(awaited);
    if (!personId) continue;
    if (personId === requestorId) {
      requestorName = nameOf(awaited) ?? requestorName;
      const rating = scaleLabel("rating", risk.residualRating);
      if (risk.acceptanceState === "awaiting-owner" || (rating !== null && isException(rating, appetite))) requestorDecideCount += 1;
      else requestorApproveCount += 1;
    } else {
      const name = nameOf(awaited);
      if (name) others.set(personId, name);
    }
  }
  const names = [...others.values()].sort((left, right) => left.localeCompare(right));
  return Object.freeze({
    openNumber, closedCount, requestorDecideCount, requestorApproveCount,
    pendingNames: Object.freeze([...(requestorName && requestorDecideCount + requestorApproveCount > 0 ? [requestorName] : []), ...names]),
    allRisksDecided: waiting === 0,
    ...contest,
  });
}

/**
 * The round facts of each of `requestDocumentIds`, keyed by request documentId: every id is in the map, a request with
 * no assessment or no round reading NO_RESPONSE_ROUNDS. A fixed number of reads whatever the page's size, never one per
 * row: the assessments with their active risks' decision states, the rounds of both kinds, the open response rounds'
 * responses, the undecided proposals and the review facts (assessment-review.ts's loadLifecycleReviewFacts). The names
 * are display names alone (PERSON_FIELDS), and only the sentences carry them (T-17-27).
 */
export async function loadLifecycleRoundFacts(strapi: unknown, requestDocumentIds: readonly string[]): Promise<Map<string, LifecycleRoundFacts>> {
  const facts = new Map<string, LifecycleRoundFacts>(requestDocumentIds.map((id) => [id, NO_RESPONSE_ROUNDS]));
  if (requestDocumentIds.length === 0) return facts;
  if (requestDocumentIds.length > MAX_LIFECYCLE_ROUND_REQUESTS) throw new RangeError("CSRM lifecycle round read is too large.");
  if (!isRecord(strapi) || typeof strapi.documents !== "function") throw new TypeError("CSRM lifecycle round facts are unavailable.");
  const reader = strapi as unknown as DocumentReader;

  const assessments = await documents(reader, ASSESSMENT_UID).findMany({
    filters: { assessmentRequest: { documentId: { $in: [...requestDocumentIds] } } },
    fields: ["documentId"],
    populate: {
      assessmentRequest: { fields: ["documentId"], populate: { requestor: { fields: ["documentId"] } } },
      risks: { fields: ["documentId", "residualRating", "withdrawnAt", "acceptanceState"], populate: { riskOwner: PERSON, executiveApprover: PERSON } },
    },
    limit: requestDocumentIds.length,
  });
  const byAssessment = new Map<string, { requestId: string; requestorId: string | null; risks: RecordValue[] }>();
  for (const assessment of assessments) {
    const assessmentId = idOf(assessment);
    const requestId = idOf(assessment.assessmentRequest);
    if (!assessmentId || !requestId) continue;
    const request = assessment.assessmentRequest as RecordValue;
    byAssessment.set(assessmentId, { requestId, requestorId: idOf(request.requestor), risks: Array.isArray(assessment.risks) ? assessment.risks.filter(isRecord) : [] });
  }
  if (byAssessment.size === 0) return facts;
  const assessmentIds = [...byAssessment.keys()];

  const rounds = await documents(reader, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $in: assessmentIds } }, kind: { $in: [RESPONSE_KIND, ACCEPTANCE_KIND] } },
    fields: ["documentId", "kind", "number", "closedAt", "outcome", "closedByParts", "criteria"],
    populate: { assessment: { fields: ["documentId"] }, closedBy: PERSON },
  });
  const openRounds = new Map<string, { assessmentId: string; number: number }>();
  const closedCounts = new Map<string, number>();
  const openAcceptance = new Map<string, number>();
  // Phase 22 (D-11; 22 verification gap 1): the open acceptance round's appetite, which splits decide from approve.
  const openAcceptanceAppetite = new Map<string, RiskAppetite>();
  const closedAcceptance = new Map<string, number>();
  // Phase 17.2 (D-13): the highest-numbered acceptance round of each assessment, with its stored outcome and closer.
  const latestAcceptance = new Map<string, LatestAcceptanceRound>();
  for (const round of rounds) {
    const assessmentId = idOf(round.assessment);
    const roundId = idOf(round);
    if (!assessmentId || !roundId || !Number.isSafeInteger(round.number)) continue;
    const open = round.closedAt === null || round.closedAt === undefined;
    if (round.kind === ACCEPTANCE_KIND) {
      if ((latestAcceptance.get(assessmentId)?.number ?? 0) < (round.number as number)) {
        const parts = isRecord(round.closedByParts) && Array.isArray(round.closedByParts.parts) ? round.closedByParts.parts : [];
        latestAcceptance.set(assessmentId, Object.freeze({
          number: round.number as number,
          outcome: typeof round.outcome === "string" && round.outcome.length > 0 ? round.outcome : null,
          closedByName: open ? null : nameOf(round.closedBy),
          closedByPart: open ? null : CLOSING_PARTS.find((part) => parts.includes(part)) ?? null,
        }));
      }
      // An open round is never counted as closed; of two open rounds (which CSRM refuses to open), the highest is read.
      if (open) {
        if ((round.number as number) >= (openAcceptance.get(assessmentId) ?? 0)) {
          openAcceptance.set(assessmentId, round.number as number);
          openAcceptanceAppetite.set(assessmentId, criteriaAppetite(criteriaFor(round)));
        }
      } else closedAcceptance.set(assessmentId, (closedAcceptance.get(assessmentId) ?? 0) + 1);
    } else if (open) openRounds.set(roundId, { assessmentId, number: round.number as number });
    else closedCounts.set(assessmentId, (closedCounts.get(assessmentId) ?? 0) + 1);
  }

  const responses = openRounds.size === 0 ? [] : await documents(reader, RESPONSE_UID).findMany({
    filters: { round: { documentId: { $in: [...openRounds.keys()] } } },
    fields: ["documentId", "status"],
    populate: { round: { fields: ["documentId"] }, responder: { fields: ["documentId", "displayName"] } },
  });
  const outstanding = new Map<string, { requestorAwaited: boolean; requestorName: string | null; others: string[]; count: number }>();
  for (const response of responses) {
    const round = openRounds.get(idOf(response.round) ?? "");
    const responderId = idOf(response.responder);
    if (!round || !responderId || response.status === "submitted") continue;
    const owner = byAssessment.get(round.assessmentId);
    const entry = outstanding.get(round.assessmentId) ?? { requestorAwaited: false, requestorName: null, others: [], count: 0 };
    // Ruling 10: every responder not yet submitted counts, the Requestor included, named or not.
    entry.count += 1;
    const name = isRecord(response.responder) && nonEmptyString(response.responder.displayName) ? response.responder.displayName.trim() : null;
    if (responderId === owner?.requestorId) {
      entry.requestorAwaited = true;
      entry.requestorName = name;
    } else if (name) {
      entry.others.push(name);
    }
    outstanding.set(round.assessmentId, entry);
  }

  const items = await documents(reader, ITEM_UID).findMany({
    // A comment takes no decision (D-38, D-41; 17-13), so it never awaits one.
    filters: { assessment: { documentId: { $in: assessmentIds } }, decision: { $null: true }, kind: { $ne: "comment" }, response: { status: { $eq: "submitted" } } },
    fields: ["documentId"],
    populate: { assessment: { fields: ["documentId"] }, risk: { fields: ["documentId", "riskNumber", "withdrawnAt"] } },
  });
  const undecided = new Map<string, RecordValue[]>();
  for (const item of items) {
    const assessmentId = idOf(item.assessment);
    // An item on a withdrawn Risk lapses with the withdrawal (D-40) and is not counted.
    if (!assessmentId || !isRecord(item.risk) || !isActiveRisk(item.risk)) continue;
    undecided.set(assessmentId, [...(undecided.get(assessmentId) ?? []), item.risk]);
  }

  /*
   * Phase 17.2 (D-12, D-13): the open contest points of each assessment, whichever round raised them, read by their
   * cached status, the fact every gate reads.
   */
  const openPoints = await documents(reader, POINT_UID).findMany({
    filters: { assessment: { documentId: { $in: assessmentIds } }, status: { $eq: "open" } },
    fields: ["documentId"],
    populate: { assessment: { fields: ["documentId"] } },
  });
  const openPointCounts = new Map<string, number>();
  for (const point of openPoints) {
    const assessmentId = idOf(point.assessment);
    if (assessmentId) openPointCounts.set(assessmentId, (openPointCounts.get(assessmentId) ?? 0) + 1);
  }

  /*
   * Read at call time: assessment-review.ts imports the assessment workflow, which this module imports, so a static
   * import here could load the review module before the workflow's classes.
   */
  const { loadLifecycleReviewFacts } = await import("../../csrm-assessment/services/assessment-review");
  const reviews = await loadLifecycleReviewFacts(reader, assessmentIds);

  for (const [assessmentId, { requestId, requestorId, risks: decisionRisks }] of byAssessment) {
    const open = [...openRounds.values()].filter((round) => round.assessmentId === assessmentId).sort((left, right) => right.number - left.number)[0];
    const waiting = outstanding.get(assessmentId);
    const risks = undecided.get(assessmentId) ?? [];
    const first = [...risks].sort((left, right) => String(left.riskNumber ?? "").localeCompare(String(right.riskNumber ?? "")))[0];
    const others = [...(waiting?.others ?? [])].sort((left, right) => left.localeCompare(right));
    facts.set(requestId, Object.freeze({
      openNumber: open ? open.number : null,
      closedCount: closedCounts.get(assessmentId) ?? 0,
      requestorSubmitted: !waiting?.requestorAwaited,
      outstandingNames: Object.freeze([...(waiting?.requestorAwaited && waiting.requestorName ? [waiting.requestorName] : []), ...others]),
      outstandingCount: waiting?.count ?? 0,
      undecidedCount: risks.length,
      firstUndecidedRiskId: first ? idOf(first) : null,
      acceptance: acceptanceFactsOf({
        openNumber: openAcceptance.get(assessmentId) ?? null, closedCount: closedAcceptance.get(assessmentId) ?? 0, risks: decisionRisks, requestorId,
        appetite: openAcceptanceAppetite.get(assessmentId),
        openContestPointCount: openPointCounts.get(assessmentId) ?? 0, latestAcceptanceRound: latestAcceptance.get(assessmentId) ?? null,
      }),
      review: reviews.get(assessmentId) ?? NO_REVIEW,
    }));
  }
  return facts;
}

/** One request's round facts from a loadLifecycleRoundFacts answer; a request the read did not cover is a defect, never "no round". */
export function roundFactsOf(facts: ReadonlyMap<string, LifecycleRoundFacts>, requestDocumentId: unknown): LifecycleRoundFacts {
  const found = typeof requestDocumentId === "string" ? facts.get(requestDocumentId) : undefined;
  if (!found) throw new Error("CSRM lifecycle round facts are missing for a request.");
  return found;
}
