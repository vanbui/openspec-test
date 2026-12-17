import { submittedQuestionAnswers, QuestionnaireNotSubmittedError, buildAssessmentContextFor, failureAttachmentIds, failureAttachmentsEntry, resolveContextAttachments, type ContextAttachmentReader, type ResolvedContextAttachment } from "../../../csrm/ai/assessment-context-loader";
import { AssessmentContextTooLargeError } from "../../../csrm/ai/assessment-context";
import { aiPolicyRefusalMessage, evaluateAiDataPolicy, readAiDataPolicyConfiguration } from "../../../csrm/ai/data-policy";
import { createRunningAiRun, completeAiRun, failAiRun, appendAiRunDecisions, AiRunRecordError, runProposalEnvelope, type AiRunDecisionEvent } from "../../../csrm/ai/ai-run-record";
import { ASSESSMENT_AI_FIELDS, RISK_AI_FIELDS, RISK_STATEMENT_FIELDS, aiDraftedAssessmentProvenance, applyAiFieldEdit, parseAssessmentAiProvenance, parseRiskAiProvenance, proposedFieldsOf, type AssessmentAiProvenanceV1, type AssessmentManualStartProvenance, type AssessmentProvenance, type RiskAiProvenanceV1 } from "../../../csrm/ai/ai-provenance";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import type { Core } from "@strapi/strapi";
import { createWithRiskNumber } from "../../csrm-risk/services/risk-number";
import { createWithAssessmentNumber } from "./assessment-number";
import { recordRiskHistory } from "../../../csrm/risk-history";
import { RISK_HISTORY_FIELDS, RISK_HISTORY_RELATIONS_POPULATE, riskChanges } from "../../../csrm/risk-history-changes";
import { assertNoOpenProposals } from "../../csrm-questionnaire/services/questionnaire-proposal-gates";
import { activeOnKey, AiJobError, AiJobFailure, currentOnKey, defineAiJobs, isActiveAiJob, mayRetryAiJob, safeAiJobFailure, type AiJob, type AiJobFailureRecord } from "../../../csrm/ai/ai-jobs";
import { parseAssessmentDraftProposal, type AssessmentDraftProposal, type AssessmentRiskDraftProposal } from "./assessment-draft-provider";
import { deterministicAssessmentDraftProvider } from "./deterministic-assessment-draft-provider";
import { openaiCompatibleAssessmentDraftProvider } from "./openai-compatible-assessment-draft-provider";
import { CSRM_AI_PROVIDER_MODE } from "../../../csrm/ai-provider-selection";
import { RATING_FIELDS, RATING_STAGES, resolveRatingWrite, RISK_RATINGS, scaleLabel, type RatingWriteRefusal, type RiskAppetite, type RiskRating } from "../../../csrm/risk-scale";
import { criteriaAppetite, criteriaFor } from "../../../csrm/configuration/round-criteria";
import { activeRisks, isActiveRisk } from "../../../csrm/active-risk";
import { DATA_CLASSIFICATIONS } from "../../../csrm/ai/data-policy";
import { generationJobViewerFacts, resolveGenerationJobInitiators, type GenerationJobViewerFacts } from "../../../csrm/generation-job-viewer";
import type { Knex } from "knex";
import { readNotificationsOnActing, readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { parseReviewLog, REVIEW_EDIT_RISK_KINDS, REVIEW_LOG_MAX_ENTRIES, type ReviewEdit, type ReviewEditRiskKind, type ReviewLogEntry } from "../../../csrm/acceptance/review-currency";
import { normalizeDateTime } from "../../../csrm/insights/utc-date";
import { notify, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { loadOpenResponseRound, loadResponseDecisionFacts, type OpenResponseRound } from "./response-rounds";
import { loadOpenAcceptanceRound, type OpenAcceptanceRound } from "./acceptance-round-fact";
import { mapDecisionToRiskFields, nextReviewDateAtRelease, type DecisionToMap, type ReleasedRiskFields } from "../../../csrm/acceptance/release-mapping";
import { withRequestLock } from "../../csrm-assessment-request/services/request-lock";
import { validDecisionOf, type DecisionRowFacts, type ValidDecision } from "../../../csrm/acceptance/decision-sequence";
import { projectReleaseAndCloseReadiness, type ProjectedReadiness, type ReadinessContestPointFacts, type ReadinessRequirement, type ReleaseAndCloseRiskFacts } from "../../../csrm/acceptance/readiness";
import { newestRoundDecisionId } from "./acceptance-projection";
import type { StoredDecisionRow } from "./acceptance-rounds";
import type { StageRecordingStrapi } from "../../../csrm/stage-history/stage-recorder";
import { assertManualStartAssignee, assertManualStartAvailable, manualStartAvailability, type ManualStartCaller } from "../../../csrm/generation/manual-start";

type RecordValue = Record<string, unknown>;

/** Phase 18 (D-14; RiskCellConflict): one stale cell, with who last changed its field and when, from the risk history. */
export type RiskCellConflictView = Readonly<{
  riskId: string;
  field: string;
  base: string | number | boolean | null;
  current: string | number | boolean | null;
  changedBy: Readonly<{ documentId: string; displayName: string }> | null;
  changedAt: string | null;
}>;

export const ASSESSMENT_RATINGS = RISK_RATINGS;
export type AssessmentRating = RiskRating;

export class AssessmentWorkflowError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    message: string,
    public readonly reason?: ConflictReason,
    /** Phase 17 (D-10): RELEASE_FOR_RESPONSE_NOT_READY's outstanding readiness keys, each named once. */
    public readonly outstanding?: readonly string[],
    /**
     * Phase 17.1 (D-16): EXECUTIVE_APPROVER_NOT_ELIGIBLE's risk and why the person cannot be named
     * (ExecutiveApproverRefusalErrorResponse's details).
     */
    public readonly approverRefusal?: Readonly<{ riskId: string; eligibility: string }>,
    /** Phase 18 (D-14): RISK_CHANGES_CONFLICT's stale cells (RiskChangesConflictErrorResponse's details.conflicts). */
    public readonly conflicts?: readonly RiskCellConflictView[],
  ) {
    super(message);
    this.name = "AssessmentWorkflowError";
  }
}

const ASSESSMENT_WRITABLE_FIELDS = [
  "summary", "overallRating", "overallControlEffectiveness", "recommendationsSummary", "overallRiskRationale", "nextReviewDate",
] as const;

export const RISK_WRITABLE_FIELDS = [
  "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact", "riskType", "riskOwner",
  "informationSystemImpacted", "informationAssetImpacted", "dataClassification", "inherentLikelihood", "highestInherentConsequence",
  "inherentRating", "inherentRatingRationale", "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale",
  "controlEffectiveness", "riskVelocity", "identifiedDate", "targetDate", "closureDate", "isExempted", "exemptionReviewDate",
  "escalationDetails", "comments", "riskCommunicationDate", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate",
  "treatmentStatus",
  // Phase 17.1 (D-15, D-16): the risk's executive approver, a person relation validated on every write path.
  "executiveApprover",
  // Phase 18 (D-22; docs/contract-gaps/phase-18-risk-scales-and-rating-override.md): why a stored rating departs from
  // the matrix, written only through the one rule (validateWritableRiskFields, resolveRatingWrite).
  "inherentRatingOverrideReason", "residualRatingOverrideReason",
] as const;

/** Phase 18 (D-20): the six scale fields, compared exactly by the one rule, so the parser neither trims nor types them. */
const RISK_SCALE_FIELDS: readonly string[] = Object.freeze([
  ...RATING_STAGES.flatMap((stage) => [RATING_FIELDS[stage].likelihood, RATING_FIELDS[stage].consequence, RATING_FIELDS[stage].rating]),
]);

/** Phase 18 (D-03 item 8): one invalid cell of a risk write, with its closed cell reason. */
export type RiskCellError = Readonly<{ field: string; reason: RatingWriteRefusal }>;

/**
 * Phase 18 (D-20, D-22): every rating cell error a risk write would make against `current` (an empty record for a
 * create), one per stage at most, from the one rule (`resolveRatingWrite`), in stage order. The bulk core collects
 * them; a single write refuses with the first (`ratingRefusal`).
 */
export function validateWritableRiskFields(fields: RecordValue, current: RecordValue): RiskCellError[] {
  const errors: RiskCellError[] = [];
  for (const stage of RATING_STAGES) {
    const resolution = resolveRatingWrite({ stage, current, incoming: fields });
    if (!resolution.ok) errors.push({ field: resolution.field, reason: resolution.reason });
  }
  return errors;
}

const RATING_REFUSAL_MESSAGES: Readonly<Record<RatingWriteRefusal, string>> = Object.freeze({
  SCALE_VALUE_INVALID: "CSRM Risk scale value is not one of its scale's labels.",
  RATING_SCALE_VALUES_REQUIRED: "CSRM Risk rating needs both its likelihood and its consequence.",
  RATING_OVERRIDE_REASON_REQUIRED: "CSRM Risk rating that differs from the derived rating needs its reason.",
  VALUE_TOO_LONG: "CSRM Risk rating override reason is too long.",
});

/**
 * Phase 18: a single write's refusal for its first rating cell error, a 400 naming the cell reason. VALUE_TOO_LONG is a
 * cell reason of the bulk body only (RiskCellReason), not a top-level refusal, so it is the generic 400.
 */
export function ratingRefusal(error: RiskCellError): AssessmentWorkflowError {
  return error.reason === "VALUE_TOO_LONG"
    ? new AssessmentWorkflowError(400, RATING_REFUSAL_MESSAGES.VALUE_TOO_LONG)
    : new AssessmentWorkflowError(400, RATING_REFUSAL_MESSAGES[error.reason], error.reason);
}

const CONTROL_IMPLEMENTATION_WRITABLE_FIELDS = [
  "control", "controlOwner", "controlStatus", "effectivenessRating", "evidence", "implementationDueDate", "implementedDate", "reviewDate",
] as const;

// Resolved at call time: the provider modules import back into this module, so a
// module-load selection can observe a provider that has not finished initialising.
function activeAssessmentDraftProvider() {
  return CSRM_AI_PROVIDER_MODE === "openai-compatible"
    ? openaiCompatibleAssessmentDraftProvider
    : deterministicAssessmentDraftProvider;
}

const CONTROL_EFFECTIVENESS = ["Effective", "Partially Effective", "Ineffective", "Not Assessed"] as const;
const RISK_VELOCITIES = ["Low", "Moderate", "High", "Very High"] as const;
const TREATMENT_ACTIONS = ["Accept", "Treat"] as const;
const TREATMENT_STATUSES = ["Not Started", "In Progress", "Overdue", "Complete"] as const;
const CONTROL_STATUSES = ["Existing", "Planned", "Implemented", "Retired"] as const;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRelation(value: unknown): boolean {
  if (isNonEmptyString(value)) return true;
  if (!isRecord(value)) return false;
  return isNonEmptyString(value.documentId)
    || (typeof value.id === "number" && Number.isSafeInteger(value.id) && value.id > 0);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function isDateTime(value: unknown): value is string {
  return typeof value === "string"
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && isDate(value.slice(0, 10))
    && Number.isFinite(Date.parse(value));
}

function inValues<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === "string" && values.includes(value as T);
}

function assertPayload(input: unknown, allowed: readonly string[]): asserts input is RecordValue {
  if (!isRecord(input) || Object.keys(input).length === 0 || Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new AssessmentWorkflowError(400, "CSRM assessment mutation data is invalid.");
  }
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, "CSRM assessment mutation data is invalid.");
}

function nullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function nullableRelation(value: unknown): boolean {
  return value === null || isNonEmptyString(value);
}

function nullableDate(value: unknown): boolean {
  return value === null || isDate(value);
}

function nullableDateTime(value: unknown): boolean {
  return value === null || isDateTime(value);
}

function nullableEnum(value: unknown, values: readonly string[]): boolean {
  return value === null || inValues(value, values);
}

export function isAssessmentRating(value: unknown): value is AssessmentRating {
  return inValues(value, ASSESSMENT_RATINGS);
}

export function isReleased(value: unknown): boolean {
  return isRecord(value)
    && value.assessmentStatus === "approved"
    && isRelation(value.approvedBy)
    && isDateTime(value.approvalDate);
}

/** An assessment that can still change: draft or in review, with no release fact. */
export function isMutableAssessment(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const hasReleaseFact = value.assessmentStatus === "approved" || value.approvedBy != null || value.approvalDate != null;
  return !hasReleaseFact && (value.assessmentStatus === "draft" || value.assessmentStatus === "in-review");
}

export function assertMutableAssessment(value: unknown): void {
  if (!isMutableAssessment(value)) throw new AssessmentWorkflowError(409, "CSRM assessment is not mutable.", "ASSESSMENT_NOT_MUTABLE");
}

/** The person changing an assessment: the resolved IdamBox User's documentId. */
export type AssessmentActor = { documentId: string };

/**
 * Phase 17 G-11 (D-18, D-20): nobody who owns a risk assesses it. An actor who is currently the named owner of a
 * non-withdrawn Risk of the assessment (the one active-risk rule) is refused 409 ACTOR_IS_RISK_OWNER. Ownership is
 * current: it is read from the Risks the caller loaded with `riskOwner` and `withdrawnAt` (assessmentReleasePopulate,
 * which withAssessmentLock reads), never from a stored copy. The owner of withdrawn Risks only is no owner. An
 * assessment loaded without its Risks names no owner.
 */
export function assertActorNotRiskOwner(input: { assessment: unknown; actor: AssessmentActor }): void {
  // 18-REVIEW BS-06: the one copy of the rule, which assessmentEditability reads too.
  if (namesActiveRiskRelation(input.assessment, "riskOwner", input.actor)) throw new AssessmentWorkflowError(409, "CSRM assessment cannot be changed by an owner of one of its risks.", "ACTOR_IS_RISK_OWNER");
}

/**
 * Phase 17.1 G-11 (D-18, D-23, D-56; 17.1-06): nobody who decides a risk with its owner assesses it. An actor who is
 * currently the named executive approver of a non-withdrawn Risk of the assessment is refused 409
 * ACTOR_IS_EXECUTIVE_APPROVER, after the owner rule. The approver is read from the Risks the caller loaded with
 * `executiveApprover` (assessmentReleasePopulate, which withAssessmentLock reads), never from a stored copy; the
 * approver of withdrawn Risks only is no approver. Reads never call the guard, so the approver keeps the analyst reads.
 */
export function assertActorNotExecutiveApprover(input: { assessment: unknown; actor: AssessmentActor }): void {
  // 18-REVIEW BS-06: the one copy of the rule, which assessmentEditability reads too.
  if (namesActiveRiskRelation(input.assessment, "executiveApprover", input.actor)) throw new AssessmentWorkflowError(409, "CSRM assessment cannot be changed by an executive approver of one of its risks.", "ACTOR_IS_EXECUTIVE_APPROVER");
}

/**
 * Phase 17 (W13; plan 17-09): the open response round as the loader read it. Every loader of the guard attaches
 * `openResponseRound` (the open round's documentId and number, or null) inside its transaction where it has one
 * (withAssessmentLock, the risk proposal job's execution and the proposals read). A record without the key was loaded
 * by a path that never read the round, so it fails closed with a plain error (a 500 at a route): it is never read as
 * "no round open", never answered as a 409 and never as `false`.
 */
function responseRoundFactOf(assessment: RecordValue): OpenResponseRound | null {
  const fact = assessment.openResponseRound;
  if (fact === undefined) throw new Error("CSRM assessment round state was not loaded.");
  return fact as OpenResponseRound | null;
}

/**
 * Phase 17 D-14, D-43, D-44 (ASSESS-11 criterion 2): while a response round is open no analyst changes the assessment's
 * content, so its participants respond to stable content: 409 RESPONSE_ROUND_OPEN. A record that is not an assessment
 * is left to the record check before it.
 */
export function assertNoResponseRoundOpen(assessment: unknown): void {
  if (!isRecord(assessment)) return;
  if (responseRoundFactOf(assessment) !== null) {
    throw new AssessmentWorkflowError(409, "CSRM assessment cannot be changed while a response round is open.", "RESPONSE_ROUND_OPEN");
  }
}

/**
 * Phase 17.1 (D-23; 17.1-PLAN-CHECK iteration 2, B3): the open acceptance round as the loader read it, beside the
 * response round's. Every loader of the guard attaches `openAcceptanceRound` (the open round's documentId and number, or
 * null) right after `openResponseRound`, inside its transaction. A record without the key fails closed with a plain
 * error, as the response round's does: it is never read as "no round open", never a 409 and never `false`.
 */
function acceptanceRoundFactOf(assessment: RecordValue): OpenAcceptanceRound | null {
  const fact = assessment.openAcceptanceRound;
  if (fact === undefined) throw new Error("CSRM assessment acceptance round state was not loaded.");
  return fact as OpenAcceptanceRound | null;
}

/**
 * Phase 17.1 D-22, D-23 (ASSESS-24 criterion 2): while an acceptance round is open no analyst changes the assessment's
 * content by any route, so its deciders decide on stable content: 409 ACCEPTANCE_ROUND_OPEN. A record that is not an
 * assessment is left to the record check before it.
 */
export function assertNoAcceptanceRoundOpen(assessment: unknown): void {
  if (!isRecord(assessment)) return;
  if (acceptanceRoundFactOf(assessment) !== null) {
    throw new AssessmentWorkflowError(409, "CSRM assessment cannot be changed while an acceptance round is open.", "ACCEPTANCE_ROUND_OPEN");
  }
}

/** The guard's five refusals, in 17.1 D-23's order: the reasons `assessmentEditability` answers with. */
export type AssessmentEditabilityReason =
  | "ASSESSMENT_NOT_MUTABLE"
  | "RESPONSE_ROUND_OPEN"
  | "ACCEPTANCE_ROUND_OPEN"
  | "ACTOR_IS_RISK_OWNER"
  | "ACTOR_IS_EXECUTIVE_APPROVER";

/**
 * Phase 18 (D-05; F-W3; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md, "The table's mode"): whether the
 * actor may change the assessment now, and if not the guard's first refusal, with the open round's number where the
 * refusal is a round. It is the guard's own answer, never a copy of it: assertEditableSteps throws from it.
 */
export type AssessmentEditability =
  | { editable: true }
  | { editable: false; reason: AssessmentEditabilityReason; roundNumber: number | null };

/** The steps a guard variant runs: every one by default; the round-close and recall variants each leave one out. */
export type AssessmentEditableSteps = { responseRound: boolean; acceptanceRound: boolean };

const EDITABILITY_REFUSAL_MESSAGES: Readonly<Record<AssessmentEditabilityReason, string>> = {
  ASSESSMENT_NOT_MUTABLE: "CSRM assessment is not mutable.",
  RESPONSE_ROUND_OPEN: "CSRM assessment cannot be changed while a response round is open.",
  ACCEPTANCE_ROUND_OPEN: "CSRM assessment cannot be changed while an acceptance round is open.",
  ACTOR_IS_RISK_OWNER: "CSRM assessment cannot be changed by an owner of one of its risks.",
  ACTOR_IS_EXECUTIVE_APPROVER: "CSRM assessment cannot be changed by an executive approver of one of its risks.",
};

function namesActiveRiskRelation(assessment: unknown, relation: "riskOwner" | "executiveApprover", actor: AssessmentActor): boolean {
  const risks = isRecord(assessment) && Array.isArray(assessment.risks) ? assessment.risks : [];
  return risks.some((risk) => isActiveRisk(risk) && relationDocumentId((risk as RecordValue)[relation]) === actor.documentId);
}

/*
 * The guard's steps, in their fixed order (17.1 D-23), with the one record rule. The response round check runs for
 * every step set but the response round's own close (B-I1), which needs the record and actor checks and every check a
 * later phase adds here, but not the rule that a response round is open. The acceptance round check (17.1-07) runs for
 * every step set but the acceptance round's own recall, likewise. A blank actor is malformed input (400), and a loaded
 * record without its round facts fails closed with a plain error before any rule is decided (W13, B3): neither is ever
 * read as an answer.
 */
export function assessmentEditability(
  input: { assessment: unknown; actor: AssessmentActor },
  steps: AssessmentEditableSteps = { responseRound: true, acceptanceRound: true },
): AssessmentEditability {
  if (!isRecord(input.actor) || !isNonEmptyString(input.actor.documentId)) {
    throw new AssessmentWorkflowError(400, "CSRM assessment mutation data is invalid.");
  }
  // W13: a loaded record must carry the round facts before any rule is decided, so a missing read never passes. The
  // acceptance round's fact is required on every step set, the recall's included, which reads it next.
  const responseRound = steps.responseRound && isRecord(input.assessment) ? responseRoundFactOf(input.assessment) : null;
  const acceptanceRound = isRecord(input.assessment) ? acceptanceRoundFactOf(input.assessment) : null;
  const refuse = (reason: AssessmentEditabilityReason, roundNumber: number | null = null): AssessmentEditability => (
    { editable: false, reason, roundNumber }
  );
  if (!isMutableAssessment(input.assessment)) return refuse("ASSESSMENT_NOT_MUTABLE");
  if (steps.responseRound && responseRound !== null) return refuse("RESPONSE_ROUND_OPEN", responseRound.number);
  if (steps.acceptanceRound && acceptanceRound !== null) return refuse("ACCEPTANCE_ROUND_OPEN", acceptanceRound.number);
  if (namesActiveRiskRelation(input.assessment, "riskOwner", input.actor)) return refuse("ACTOR_IS_RISK_OWNER");
  if (namesActiveRiskRelation(input.assessment, "executiveApprover", input.actor)) return refuse("ACTOR_IS_EXECUTIVE_APPROVER");
  return { editable: true };
}

/** The guard and its two variants throw the first refusal assessmentEditability answers with, so they never diverge. */
function assertEditableSteps(input: { assessment: unknown; actor: AssessmentActor }, steps: AssessmentEditableSteps): void {
  const editability = assessmentEditability(input, steps);
  if (!editability.editable) {
    throw new AssessmentWorkflowError(409, EDITABILITY_REFUSAL_MESSAGES[editability.reason], editability.reason);
  }
}

/**
 * Phase 16 D-22: the one server-side guard that decides whether this actor may change this assessment now. Every
 * mutation of an assessment, its Risks and their control implementations passes it inside the locked transaction
 * (withMutableAssessmentMutation, withAssessmentLock, releaseAssessment), and every Phase 16 entry point and AI run
 * checks it. Its order is fixed (Phase 17 D-45), record-level checks before the actor's, each with its own reason:
 *
 * 1. a blank actor (400);
 * 2. an assessment that is not mutable (409 ASSESSMENT_NOT_MUTABLE: released, closed, or carrying any release fact);
 * 3. a response round is open (Phase 17 D-43, plan 17-09; 409 RESPONSE_ROUND_OPEN), read from the round fact the loader
 *    attached inside its transaction; a record loaded without that fact fails closed with a plain error (W13);
 * 4. an acceptance round is open (Phase 17.1 D-23, plan 17.1-07; 409 ACCEPTANCE_ROUND_OPEN), read from the round fact
 *    the loader attached beside the response round's; a record loaded without it fails closed likewise (B3);
 * 5. G-11's owner rule (Phase 17): a current owner of an active Risk of the assessment (409 ACTOR_IS_RISK_OWNER);
 * 6. G-11's executive approver rule (Phase 17.1, 17.1-06): a current executive approver of an active Risk of the
 *    assessment (409 ACTOR_IS_EXECUTIVE_APPROVER).
 *
 * The edit transition is not part of the guard (D-23): a caller decides it from what its change did.
 */
export function assertAssessmentEditable(input: { assessment: unknown; actor: AssessmentActor }): void {
  assertEditableSteps(input, { responseRound: true, acceptanceRound: true });
}

/**
 * Phase 17 D-12 (B-I1): the guard as closing a response round reads it: every step of assertAssessmentEditable but the
 * response round check, never a bare record check, so a close passes the record and actor rules and every rule a later
 * phase adds to the guard (Phase 17.1's acceptance round check included).
 */
export function assertAssessmentEditableForRoundClose(input: { assessment: unknown; actor: AssessmentActor }): void {
  assertEditableSteps(input, { responseRound: false, acceptanceRound: true });
}

/**
 * Phase 17.1 D-25 (17.1-07): the guard as recalling an acceptance round reads it, in the form of the round-close
 * variant: every step of assertAssessmentEditable but the acceptance round check, never a bare record check, so a
 * recall passes the record rule (ASSESSMENT_NOT_MUTABLE), an open response round and the actor rules
 * (ACTOR_IS_RISK_OWNER, ACTOR_IS_EXECUTIVE_APPROVER), and every rule a later phase adds to the guard. The acceptance
 * round's fact is still required: the recall reads it next.
 */
export function assertAssessmentEditableForAcceptanceRecall(input: { assessment: unknown; actor: AssessmentActor }): void {
  assertEditableSteps(input, { responseRound: true, acceptanceRound: false });
}

/**
 * The guard's non-throwing form, the record-level rules only (D-45): false where the assessment cannot change now,
 * released, with a response round open (plan 17-09) or with an acceptance round open (plan 17.1-07), so an AI job that
 * finishes during a round lapses. It applies no rule about the actor, so a job's lapse never depends on who started
 * it; a blank actor still throws its 400, as malformed input, and a record loaded without either round fact throws a
 * plain error (W13, B3).
 */
export function isAssessmentEditable(input: { assessment: unknown; actor: AssessmentActor }): boolean {
  if (!isRecord(input.actor) || !isNonEmptyString(input.actor.documentId)) {
    throw new AssessmentWorkflowError(400, "CSRM assessment mutation data is invalid.");
  }
  if (!isRecord(input.assessment)) return false;
  const round = responseRoundFactOf(input.assessment);
  const acceptanceRound = acceptanceRoundFactOf(input.assessment);
  return isMutableAssessment(input.assessment) && round === null && acceptanceRound === null;
}

/**
 * Phase 17.1 (D-07, D-08; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "The reviewLog envelope v1"): what
 * an accepted content edit changed, named in the `withdrawn` entry it appends when it withdraws a review. Every content
 * path names its own: `{ target: "assessment", kind: "fields" }` for the assessment's fields, or the Risk it edited
 * with one of EDIT_DESCRIPTOR_KINDS. A batch names its first Risk.
 */
export type EditDescriptor = ReviewEdit;
export const EDIT_DESCRIPTOR_KINDS = REVIEW_EDIT_RISK_KINDS;
export type EditDescriptorKind = ReviewEditRiskKind;

/** The assessment's own fields (the assessment PATCH and an AI decision on the assessment's fields). */
export const ASSESSMENT_FIELDS_EDIT: EditDescriptor = { target: "assessment", kind: "fields" };

/** The descriptor of an edit to `risk`, the Risk record the content path holds (its documentId and number). */
export function riskEditDescriptor(risk: unknown, kind: EditDescriptorKind): EditDescriptor {
  if (!isRecord(risk) || !isNonEmptyString(risk.documentId) || !isNonEmptyString(risk.riskNumber)) {
    throw new AssessmentWorkflowError(409, "CSRM Risk persistence is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  }
  return { target: "risk", riskId: risk.documentId, riskNumber: risk.riskNumber, kind };
}

/** The descriptor of an edit to the Risk `riskDocumentId` names, its number read inside the caller's transaction. */
export async function loadRiskEditDescriptor(strapi: AssessmentMutationStrapi, riskDocumentId: string, kind: EditDescriptorKind): Promise<EditDescriptor> {
  const risk = await strapi.documents("api::csrm-risk.csrm-risk").findOne({ documentId: riskDocumentId, fields: ["documentId", "riskNumber"] });
  return riskEditDescriptor(risk, kind);
}

type AcceptedEditState = {
  assessmentStatus?: unknown;
  requestStatus?: unknown;
  /** The review facts as they stood before the edit (17.1-03's schema). */
  reviewedAt?: unknown;
  reviewWithdrawnAt?: unknown;
};

/** The accepted edit: what it changed, who made it (the editor's IdamBox User) and when (the server clock). */
export type AcceptedEdit = { descriptor: EditDescriptor; by: string; at: string };

/** A recorded review's withdrawal by an edit: the two facts and the `withdrawn` entry the edit appends. */
export type ReviewWithdrawal = { at: string; by: string; entry: Extract<ReviewLogEntry, { action: "withdrawn" }> };

/**
 * The transition table for an accepted content edit (Phase 17.1 D-04, D-06; 06.8 D-13 reversed).
 *
 * | Pre-edit assessment | Pre-edit request        | Result                                        |
 * | ------------------- | ----------------------- | --------------------------------------------- |
 * | draft               | risk-assessment-drafted | assessment in-review, request under-review    |
 * | draft               | under-review            | assessment in-review, request unchanged       |
 * | in-review           | under-review            | unchanged                                     |
 * | any other pair      |                         | 409 ASSESSMENT_CHANGED                        |
 *
 * No row writes `reviewedBy` and none returns an assessment to draft: a review is recorded only by the explicit "Mark
 * reviewed" (17.1-05), and release readiness is no input. The second row moves the legacy 06.8 D-13 regressed row
 * (draft on an under-review request) to in-review on its next edit, so no assessment is stranded.
 *
 * On every accepted row, a recorded review that is not yet withdrawn (`reviewedAt` set, `reviewWithdrawnAt` null) is
 * withdrawn by this edit: `withdrawReview` carries the withdrawal's facts and its `withdrawn` entry naming the edit,
 * which the caller writes in the edit's own transaction. The rule is "a recorded review not yet withdrawn", not "a
 * current review", so it needs neither the assignee nor the rounds, and a review already stale is still closed
 * honestly by the first edit. Later edits withdraw nothing more. A peer approval falls with its review, with no write
 * of its own (17.1-02's peerApprovalState).
 */
export function transitionForAcceptedEdit(
  current: AcceptedEditState,
  edit: AcceptedEdit,
): { assessmentStatus: "in-review"; requestStatus: "under-review"; withdrawReview: ReviewWithdrawal | null } {
  if (!isRecord(edit) || !isNonEmptyString(edit.by)) {
    throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  }
  const accepted = (current.assessmentStatus === "draft"
      && (current.requestStatus === "risk-assessment-drafted" || current.requestStatus === "under-review"))
    || (current.assessmentStatus === "in-review" && current.requestStatus === "under-review");
  if (!accepted) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
  const recorded = current.reviewedAt !== null && current.reviewedAt !== undefined;
  const withdrawn = current.reviewWithdrawnAt !== null && current.reviewWithdrawnAt !== undefined;
  return {
    assessmentStatus: "in-review",
    requestStatus: "under-review",
    withdrawReview: recorded && !withdrawn
      ? { at: edit.at, by: edit.by, entry: { action: "withdrawn", by: edit.by, at: edit.at, edit: edit.descriptor } }
      : null,
  };
}

export type ReleaseReadiness = { ready: boolean; missing: string[] };

/* Phase 16 D-42: every risk AI proposal ("Suggest more risks", "Rewrite this risk") has a human decision. */
const AI_DECISIONS_REQUIREMENT = { key: "aiProposalsDecided" } as const;

/*
 * Phase 17 D-14, D-41 (plan 17-09): release waits for no open response round and every response decided; release and
 * close keeps both rows (17.1-10; W6).
 */
const NO_ROUND_OPEN_REQUIREMENT = { key: "noResponseRoundOpen", label: "No response round open", destination: "response-round" } as const;
const RESPONSES_DECIDED_REQUIREMENT = { key: "responsesDecided", label: "Responses decided" } as const;

/**
 * The response round facts v1 release readiness reads (Phase 17 D-14, D-41): the open round's number or null, and the
 * undecided items of submitted responses on active Risks with the first such Risk (its responses' anchor is the row's
 * destination).
 */
export type ReleaseReadinessRoundFacts = { openRoundNumber: number | null; undecidedCount: number; firstUndecidedRiskId: string | null };

/**
 * Facts the field-completeness check (validateReleaseReadiness) reads beside the assessment record (Phase 16 D-42):
 * `openAiProposals`, the assessment's open risk AI proposal count, and (Phase 17, plan 17-09) `responseRounds`. Phase
 * 17.1 (17.1-10): no production path reads this check any more; release and close reads release-and-close readiness,
 * and submission readiness holds these requirements. Only tests call it (code review BW-06; its removal, with the tests
 * that pin it, is TS-03's). It keeps v1's per-risk rules, which record 3 retired, so no new caller may revive it.
 */
export type ReleaseReadinessFacts = { openAiProposals: number; responseRounds?: ReleaseReadinessRoundFacts };

function riskDestination(documentId: unknown): string {
  if (!isNonEmptyString(documentId) || documentId.length > 255) {
    throw new AssessmentWorkflowError(400, "CSRM assessment Risk identity is invalid.");
  }
  return `risk-${encodeURIComponent(documentId)}`;
}

/*
 * Phase 16 D-12, D-13 (16-RESEARCH Pitfall 2): the Risks release readiness counts, in their order. Both readiness
 * functions iterate this one list, so a `risks[index]` path names the same Risk in each. A withdrawn Risk drops out
 * (activeRisks); an entry that is not a record stays, so readiness keeps failing closed on it as before.
 */
function releaseReadinessRisks(risks: readonly unknown[]): unknown[] {
  const active = new Set(activeRisks(risks));
  return risks.filter((risk) => !isRecord(risk) || active.has(risk));
}

/*
 * CR-01: the review of AI proposals a record's stored aiProvenance asks for. Null (or absent) is a record from before
 * AI provenance and asks for none. Any other value that does not parse closed stands for AI proposals whose review can
 * no longer be shown, so it fails closed: the review stays outstanding until an administrator repairs the record. A draft
 * started without AI (22-14; C-W5) parses with no AI field and asks for none.
 */
function aiReviewOf(stored: unknown, parse: (value: unknown) => AssessmentProvenance | RiskAiProvenanceV1 | null): "none" | "met" | "outstanding" {
  if (stored === null || stored === undefined) return "none";
  const envelope = parse(stored);
  if (!envelope) return "outstanding";
  if (Object.keys(envelope.fields).length === 0) return "none";
  return proposedFieldsOf(envelope).length > 0 ? "outstanding" : "met";
}

/**
 * Whether a loaded assessment (`scope` "assessment") or Risk ("risk") holds an AI-proposed value awaiting a human's
 * review, by the rule release readiness reads (CR-01: an unreadable record fails closed). Phase 17's release-for-response
 * readiness asks it of the assessment and of each active Risk (D-10).
 */
export function aiValuesAwaitingReview(record: unknown, scope: "assessment" | "risk"): boolean {
  if (!isRecord(record)) return false;
  return aiReviewOf(record.aiProvenance, scope === "assessment" ? parseAssessmentAiProvenance : parseRiskAiProvenance) === "outstanding";
}

/*
 * Phase 17.1 (D-10): until release and close replaces v1 release (17.1-10), "Reviewed by" is met only by an explicit
 * review: a reviewer with reviewedAt set and the review not withdrawn. v1's save-driven reviewedBy stamp without
 * reviewedAt is no review, so an assessment under review when this phase deploys is marked reviewed explicitly.
 */
function hasExplicitReview(value: RecordValue): boolean {
  return isRelation(value.reviewedBy) && normalizeDateTime(value.reviewedAt) !== null
    && (value.reviewWithdrawnAt === null || value.reviewWithdrawnAt === undefined);
}

export function validateReleaseReadiness(value: unknown, facts?: ReleaseReadinessFacts): ReleaseReadiness {
  const missing: string[] = [];
  if (!isRecord(value)) return { ready: false, missing: ["assessment"] };
  if (value.assessmentStatus !== "in-review") missing.push("assessmentStatus");
  if (!hasExplicitReview(value)) missing.push("reviewedBy");
  if (!isNonEmptyString(value.summary)) missing.push("summary");
  if (!isAssessmentRating(value.overallRating)) missing.push("overallRating");
  if (!isNonEmptyString(value.overallRiskRationale)) missing.push("overallRiskRationale");
  if (aiReviewOf(value.aiProvenance, parseAssessmentAiProvenance) === "outstanding") missing.push("aiProposalsReviewed");
  // Phase 16 D-42: outstanding while any risk AI proposal is open (a damaged run counts none, so it fails open).
  if (facts && facts.openAiProposals > 0) missing.push(AI_DECISIONS_REQUIREMENT.key);
  // Phase 17 D-14, D-41: outstanding while a response round is open, and while a submitted response item is undecided.
  if (facts?.responseRounds && facts.responseRounds.openRoundNumber !== null) missing.push(NO_ROUND_OPEN_REQUIREMENT.key);
  if (facts?.responseRounds && facts.responseRounds.undecidedCount > 0) missing.push(RESPONSES_DECIDED_REQUIREMENT.key);
  // Phase 16 D-12, D-13: only active Risks count. An incomplete withdrawn Risk never blocks release, and an
  // assessment whose Risks are all withdrawn has "At least one Risk" outstanding. The release path and the
  // analyst detail read readiness through this function, so they inherit the rule.
  const risks = Array.isArray(value.risks) ? releaseReadinessRisks(value.risks) : [];
  if (risks.length === 0) {
    missing.push("risks");
    return { ready: false, missing };
  }

  risks.forEach((risk, index) => {
    const prefix = `risks[${index}]`;
    if (!isRecord(risk)) {
      missing.push(prefix);
      return;
    }
    if (aiReviewOf(risk.aiProvenance, parseRiskAiProvenance) === "outstanding") missing.push(`${prefix}.aiProposalsReviewed`);
    const requiredStrings = ["riskStatement", "inherentLikelihood", "highestInherentConsequence", "residualLikelihood", "highestResidualConsequence"];
    for (const field of requiredStrings) if (!isNonEmptyString(risk[field])) missing.push(`${prefix}.${field}`);
    for (const field of ["inherentRating", "residualRating"]) if (!isAssessmentRating(risk[field])) missing.push(`${prefix}.${field}`);
    if (!isRelation(risk.riskOwner)) missing.push(`${prefix}.riskOwner`);
    if (!inValues(risk.treatmentAction, TREATMENT_ACTIONS)) missing.push(`${prefix}.treatmentAction`);
    if (!isDate(risk.targetDate)) missing.push(`${prefix}.targetDate`);
    if (risk.treatmentAction === "Treat") {
      if (!isNonEmptyString(risk.treatmentPlan)) missing.push(`${prefix}.treatmentPlan`);
      if (!isRelation(risk.treatmentOwner)) missing.push(`${prefix}.treatmentOwner`);
      if (!isDate(risk.treatmentResolveDate)) missing.push(`${prefix}.treatmentResolveDate`);
      const controls = Array.isArray(risk.controlImplementations) ? risk.controlImplementations : [];
      if (controls.length === 0) missing.push(`${prefix}.controlImplementations`);
      else if (!controls.some((implementation) => isRecord(implementation) && isRelation(implementation.control))) {
        missing.push(`${prefix}.controlImplementations.control`);
      }
    }
  });
  return { ready: missing.length === 0, missing };
}

export function parseWritableAssessmentFields(input: unknown): RecordValue {
  assertPayload(input, ASSESSMENT_WRITABLE_FIELDS);
  for (const [field, value] of Object.entries(input)) {
    if (["summary", "recommendationsSummary", "overallRiskRationale"].includes(field) && typeof value !== "string") invalid();
    if (field === "overallRating" && !isAssessmentRating(value)) invalid();
    if (field === "overallControlEffectiveness" && !inValues(value, CONTROL_EFFECTIVENESS)) invalid();
    if (field === "nextReviewDate" && !nullableDate(value)) invalid();
  }
  return { ...input };
}

export type AssessmentMutationDocumentService = {
  create?: (query: { data: RecordValue }) => Promise<RecordValue>;
  findMany?: (query: RecordValue) => Promise<RecordValue[]>;
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};

export type AssessmentMutationStrapi = {
  documents: (uid: string) => AssessmentMutationDocumentService;
  db: AssessmentDraftStrapi["db"];
};

const assessmentMutationQueues = new WeakMap<object, Map<string, Promise<void>>>();

async function serializeAssessmentMutation<T>(strapi: AssessmentMutationStrapi, documentId: string, work: () => Promise<T>): Promise<T> {
  const key = strapi as object;
  const queues = assessmentMutationQueues.get(key) ?? new Map<string, Promise<void>>();
  assessmentMutationQueues.set(key, queues);
  const previous = queues.get(documentId) ?? Promise.resolve();
  let release: (() => void) | undefined;
  const current = new Promise<void>((resolve) => { release = resolve; });
  queues.set(documentId, current);
  await previous;
  try {
    return await work();
  } finally {
    release?.();
    if (queues.get(documentId) === current) queues.delete(documentId);
  }
}

async function lockAssessment(strapi: AssessmentMutationStrapi, documentId: string, transaction: unknown): Promise<void> {
  const query = strapi.db.queryBuilder("api::csrm-assessment.csrm-assessment");
  query.select(["id"]);
  query.where({ documentId });
  query.forUpdate();
  query.transacting(transaction);
  await query.execute<unknown>();
}

// The release path and the mutation path must never disagree about what release
// readiness means, so both reload through this one relation set.
export const assessmentReleasePopulate = {
  assessmentRequest: { populate: { requestor: true } },
  risks: {
    populate: {
      riskOwner: true,
      // Phase 17.1 (17.1-06; I3): the guard's executive approver rule reads it beside the owner.
      executiveApprover: true,
      treatmentOwner: true,
      controlImplementations: { populate: { control: true } },
    },
  },
  generatedBy: true,
  reviewedBy: true,
  approvedBy: true,
};

const assessmentMutationPopulate = {
  assessmentRequest: true,
  generatedBy: true,
  reviewedBy: true,
  approvedBy: true,
};

export type AssessmentMutationTransition = "accepted-edit" | "none";

/*
 * Phase 17.1 (D-07; research Pitfall 2): the wrapper's edit option. A mutation that can take the accepted-edit
 * transition names its edit, so leaving `editDescriptor` out is a type error; one that never takes it says so with
 * `transition: "none"`.
 */
export type AssessmentMutationEdit<T> =
  | { transition: "none"; editDescriptor?: undefined }
  | {
    transition?: "accepted-edit" | ((result: T) => AssessmentMutationTransition);
    editDescriptor: EditDescriptor | ((result: T) => EditDescriptor | Promise<EditDescriptor>);
  };

/*
 * Phase 17.1 (D-06, D-08, D-55; record 1 "Write Discipline" and "Bounds"): the withdrawal's write, inside the edit's
 * transaction under the lock its caller holds (it never serialises). It returns the facts the edit's one assessment
 * write adds: `reviewWithdrawnAt`, `reviewWithdrawnBy` and the review log with the `withdrawn` entry appended (parsed
 * closed, written back as v1). A log that cannot take the entry (unreadable, or at REVIEW_LOG_MAX_ENTRIES) refuses
 * the edit with 409 HISTORY_UNAVAILABLE and nothing is written, so no review fact changes without its entry. When a
 * colleague was asked to approve the review, their unread ask is read (the `review-withdrawn` reversal): the review
 * they were asked about is gone. Nothing changes the peer facts; the approval's validity is derived.
 */
async function withdrawReviewInMutation(strapi: AssessmentMutationStrapi, input: {
  assessment: RecordValue;
  assessmentDocumentId: string;
  withdrawal: ReviewWithdrawal;
  transaction: unknown;
}): Promise<RecordValue> {
  const log = parseReviewLog(input.assessment.reviewLog);
  if (!log.readable || log.entries.length >= REVIEW_LOG_MAX_ENTRIES) {
    throw new AssessmentWorkflowError(409, "CSRM assessment review history cannot record more changes.", "HISTORY_UNAVAILABLE");
  }
  const peer = await strapi.documents("api::csrm-assessment.csrm-assessment").findOne({
    documentId: input.assessmentDocumentId,
    fields: ["documentId"],
    populate: { peerApprover: { fields: ["documentId"] } },
  });
  const peerApproverDocumentId = relationDocumentId(peer?.peerApprover);
  if (peerApproverDocumentId) {
    await readNotificationsOnReversal(input.transaction as Knex.Transaction, {
      reversal: "review-withdrawn",
      subjectDocumentId: input.assessmentDocumentId,
      recipientDocumentId: peerApproverDocumentId,
      now: new Date(input.withdrawal.at),
    });
  }
  return {
    reviewWithdrawnAt: input.withdrawal.at,
    reviewWithdrawnBy: input.withdrawal.by,
    reviewLog: { schemaVersion: 1, entries: [...log.entries, input.withdrawal.entry] },
  };
}

/*
 * WR-103: a decision on an AI proposal, and an edit of a proposed or accepted AI field, are recorded in the run's
 * decision history inside the mutation's transaction. A history that cannot take the record (the run was deleted, its
 * history no longer parses, or it is full at AI_RUN_BOUNDS.decisionEvents) refuses the change with its own closed
 * reason, and the transaction rolls back: no decision and no AI field edit is ever applied without its audit record.
 * Repairing the run is an administrator's task; the refusal says so to the analyst.
 */
export async function appendAiRunDecisionsWithinMutation(strapi: unknown, runId: string, events: readonly AiRunDecisionEvent[]): Promise<void> {
  try {
    await appendAiRunDecisions(strapi as Core.Strapi, runId, events);
  } catch (error) {
    if (error instanceof AiRunRecordError) throw new AssessmentWorkflowError(409, error.safeMessage, "AI_RUN_RECORD_UNAVAILABLE");
    throw error;
  }
}

/**
 * Phase 16 D-22 (16-RESEARCH Pitfall 1): the actor-free core of every assessment mutation. It serialises on the
 * assessment, opens the transaction, takes the row lock and loads the assessment through the release relation set
 * (404 when it is gone), then runs `work` inside that transaction. It applies no guard and no transition. Never nest
 * it for the same assessment: the inner call would wait on the queue its caller holds. Transaction-scoped inner
 * functions (createRiskWithinMutation, updateRiskWithinMutation, the control implementation ones) never call it, so a
 * batch calls them as often as it needs inside one lock.
 */
export async function withAssessmentLock<T>(
  strapi: AssessmentMutationStrapi,
  assessmentDocumentId: string,
  work: (context: { assessment: RecordValue; trx: unknown }) => Promise<T>,
): Promise<T> {
  if (!isNonEmptyString(assessmentDocumentId)) throw new AssessmentWorkflowError(400, "CSRM assessment mutation data is invalid.");
  return serializeAssessmentMutation(strapi, assessmentDocumentId, async () =>
    strapi.db.transaction(async ({ trx }) => {
      await lockAssessment(strapi, assessmentDocumentId, trx);
      // Reloaded through the release relation set so the mutation and the release path read the same record.
      const assessment = await strapi.documents("api::csrm-assessment.csrm-assessment").findOne({
        documentId: assessmentDocumentId,
        populate: assessmentReleasePopulate,
      });
      if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
      // Phase 17 (W13): the open response round, read inside this transaction, for the guard and the caller.
      assessment.openResponseRound = await loadOpenResponseRound(strapi, assessmentDocumentId);
      // Phase 17.1 (B3): and the open acceptance round beside it.
      assessment.openAcceptanceRound = await loadOpenAcceptanceRound(strapi, assessmentDocumentId);
      return work({ assessment, trx });
    }));
}

/**
 * The analyst mutation wrapper: the lock core, the one editable guard (D-22), then `mutate`, then the accepted-edit
 * transition when the selected `transition` says so (D-23). `transition` is a value or a function of the mutation's
 * result (default `accepted-edit`); a caller whose change may change nothing passes
 * `(result) => result.changed ? "accepted-edit" : "none"`, so a no-op withdraws no review. The transition is computed
 * from the state captured before the mutation and written after it, in the mutation's transaction.
 *
 * Phase 17.1 (D-07; research Pitfall 2): an accepted-edit mutation names what it edited in `editDescriptor`, a value or
 * a function of the mutation's result (a batch names its first Risk), read only when the transition is taken. The
 * option is required by the type whenever the transition can be `accepted-edit`; `transition: "none"` takes none.
 *
 * 18-REVIEW BB-03 (the lock order): Phase 13's request lock is a database row lock as well as an in-process tail, and
 * the accepted-edit transition writes the request row from inside the assessment queue (a drafted assessment's first
 * accepted edit). So every mutation takes the request lock first, then the assessment queue and its row lock, the
 * order reassignment, nomination and the person-naming writes take; no path holds the queue while it waits for the
 * request row. A caller that already holds the request lock passes `requestLock: "held"`, because nesting
 * `withRequestLock` for one request waits on its own tail forever.
 */
export async function withMutableAssessmentMutation<T>(input: {
  strapi: AssessmentMutationStrapi;
  assessmentDocumentId: string;
  analystDocumentId: string;
  /** BB-03: the caller already holds this assessment's request lock (withRequestLock), taken before this call. */
  requestLock?: "held";
  mutate: (context: {
    assessment: RecordValue;
    assessmentRequest: RecordValue;
    transaction: unknown;
  }) => Promise<T>;
} & AssessmentMutationEdit<T>): Promise<T> {
  if (!isNonEmptyString(input.assessmentDocumentId) || !isNonEmptyString(input.analystDocumentId)) {
    throw new AssessmentWorkflowError(400, "CSRM assessment mutation data is invalid.");
  }
  if (input.requestLock === "held") return mutableAssessmentMutation(input, null);
  const requestDocumentId = await mutationRequestDocumentId(input.strapi, input.assessmentDocumentId);
  return withRequestLock(input.strapi, requestDocumentId, () => mutableAssessmentMutation(input, requestDocumentId));
}

/*
 * BB-03: the request whose lock a mutation takes, read before any lock. A gone assessment is the lock core's 404, and
 * one with no request the wrapper's broken-record 409, in their own words.
 */
async function mutationRequestDocumentId(strapi: AssessmentMutationStrapi, assessmentDocumentId: string): Promise<string> {
  const assessment = await strapi.documents("api::csrm-assessment.csrm-assessment").findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const request = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest.documentId : null;
  if (!isNonEmptyString(request)) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return request;
}

/* The wrapper's body, under the request lock (`lockedRequestId`, or the caller's when it is null). */
async function mutableAssessmentMutation<T>(input: Parameters<typeof withMutableAssessmentMutation<T>>[0], lockedRequestId: string | null): Promise<T> {
  return withAssessmentLock(input.strapi, input.assessmentDocumentId, async ({ assessment, trx }) => {
    assertAssessmentEditable({ assessment, actor: { documentId: input.analystDocumentId } });
    const assessmentRequest = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
    // Phase 17.1 (carried W-1): an assessment with no request is a broken record, never a stale view.
    if (!assessmentRequest || !isNonEmptyString(assessmentRequest.documentId)) {
      throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
    }
    // BB-03: the request locked before the queue is still this assessment's, read again under its row lock.
    if (lockedRequestId !== null && assessmentRequest.documentId !== lockedRequestId) {
      throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    }
    const captured: AcceptedEditState = {
      assessmentStatus: assessment.assessmentStatus,
      requestStatus: assessmentRequest.requestStatus,
      reviewedAt: assessment.reviewedAt,
      reviewWithdrawnAt: assessment.reviewWithdrawnAt,
    };
    const result = await input.mutate({ assessment, assessmentRequest, transaction: trx });
    const selectedTransition = typeof input.transition === "function" ? input.transition(result) : input.transition ?? "accepted-edit";
    if (selectedTransition === "accepted-edit") {
      const option = input.editDescriptor;
      // The type requires the descriptor; a caller that bypasses it fails closed and the transaction rolls back.
      if (option === undefined) throw new Error("CSRM assessment edit descriptor is missing.");
      const descriptor = typeof option === "function" ? await option(result) : option;
      const transition = transitionForAcceptedEdit(captured, { descriptor, by: input.analystDocumentId, at: new Date().toISOString() });
      const data: RecordValue = { assessmentStatus: transition.assessmentStatus };
      if (transition.withdrawReview) {
        Object.assign(data, await withdrawReviewInMutation(input.strapi, {
          assessment,
          assessmentDocumentId: input.assessmentDocumentId,
          withdrawal: transition.withdrawReview,
          transaction: trx,
        }));
      }
      await input.strapi.documents("api::csrm-assessment.csrm-assessment").update({ documentId: input.assessmentDocumentId, data });
      if (captured.requestStatus !== transition.requestStatus) {
        await input.strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update({
          documentId: String(assessmentRequest.documentId),
          data: { requestStatus: transition.requestStatus },
        });
      }
    }
    return result;
  });
}

export async function updateAssessment(input: {
  strapi: AssessmentMutationStrapi;
  assessmentDocumentId: string;
  analystDocumentId: string;
  /** Verifier W-3: the editor holds the update through the human Security Analyst Role, so its edit reviews an AI field. */
  humanAnalyst: boolean;
  body: unknown;
}): Promise<RecordValue> {
  await withMutableAssessmentMutation({
    strapi: input.strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.analystDocumentId,
    // Phase 17.1 (D-07): the assessment's own fields.
    editDescriptor: ASSESSMENT_FIELDS_EDIT,
    mutate: async ({ assessment }) => {
      const data = parseWritableAssessmentFields(input.body);
      // 22-14 (C-W5): a draft started without AI holds no AI field; its saves leave the stored envelope as it is.
      const provenance = aiDraftedAssessmentProvenance(assessment.aiProvenance);
      const valueChanged = provenance ? Object.keys(data).filter((field) => data[field] !== assessment[field]) : [];
      const at = new Date().toISOString();
      // D-21, verifier W-3: who edits decides each changed AI field's review state, in this transaction with its run event.
      const edit = provenance ? applyAiFieldEdit(provenance, valueChanged, { documentId: input.analystDocumentId, humanAnalyst: input.humanAnalyst }, at) : null;
      await input.strapi.documents("api::csrm-assessment.csrm-assessment").update({
        documentId: input.assessmentDocumentId,
        data: { ...data, ...(edit?.fields.length ? { aiProvenance: edit.provenance } : {}) },
      });
      if (provenance && edit?.fields.length) await appendAiRunDecisionsWithinMutation(input.strapi, provenance.runId, [
        { schemaVersion: 1, kind: "edited", at, by: input.analystDocumentId, target: "assessment", fields: edit.fields },
      ]);
    },
  });
  const updated = await input.strapi.documents("api::csrm-assessment.csrm-assessment").findOne({
    documentId: input.assessmentDocumentId,
    populate: assessmentMutationPopulate,
  });
  if (!updated) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  return updated;
}

/**
 * The response round facts of v1 release readiness (Phase 17 D-14, D-41): `openRound` as the caller read it (inside its
 * lock for the release) and the undecided items of submitted responses on active Risks.
 */
export async function releaseReadinessRoundFacts(strapi: unknown, assessmentDocumentId: string, openRound: OpenResponseRound | null): Promise<ReleaseReadinessRoundFacts> {
  const decisions = await loadResponseDecisionFacts(strapi as never, assessmentDocumentId);
  return { openRoundNumber: openRound?.number ?? null, undecidedCount: decisions.undecidedCount, firstUndecidedRiskId: decisions.firstUndecidedRiskId };
}

/**
 * Release and close's body (record 3, "The body"): the acceptance round and its newest decision the analyst saw, or
 * null when that round holds no decision row (record 3's amendment of 2026-11-15; code review BW-01).
 */
export type ReleaseAndCloseTokens = { roundNumber: number; lastDecisionId: string | null };

const RELEASE_INVALID = "CSRM assessment release data is invalid.";

/**
 * The closed release-and-close body `{ roundNumber, lastDecisionId }` (17.1-10; Orchestrator Confirmation; research
 * Pitfall 26): `roundNumber` a whole number of at least 1, `lastDecisionId` a documentId of 1 to 255 characters or null
 * (record 3's amendment of 2026-11-15: a round that holds no decision row serves it as null), both keys required, and no
 * other key. Anything else is the release's 400.
 */
export function parseReleaseAndCloseBody(body: unknown): ReleaseAndCloseTokens {
  if (!isRecord(body)) throw new AssessmentWorkflowError(400, RELEASE_INVALID);
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes("roundNumber") || !keys.includes("lastDecisionId")) throw new AssessmentWorkflowError(400, RELEASE_INVALID);
  const { roundNumber, lastDecisionId } = body;
  if (typeof roundNumber !== "number" || !Number.isSafeInteger(roundNumber) || roundNumber < 1) throw new AssessmentWorkflowError(400, RELEASE_INVALID);
  if (lastDecisionId !== null && (!isNonEmptyString(lastDecisionId) || lastDecisionId.length > 255)) throw new AssessmentWorkflowError(400, RELEASE_INVALID);
  return { roundNumber, lastDecisionId };
}

/** One risk RELEASE_NOT_READY names (ReleaseNotReadyErrorResponse): its id, its number and who its decision waits on. */
export type ReleaseNotReadyRisk = { riskId: string; riskNumber: string; waitingOn: string[] };

/**
 * 409 RELEASE_NOT_READY (record 3, "The order" steps 4 and 7): the release-and-close assessment keys still outstanding
 * (`acceptanceRoundOpen`, `noResponseRoundOpen`, `responsesDecided`), each named once, and each active risk without a
 * valid decision with who it waits on, served in ReleaseNotReadyErrorResponse. It is an AssessmentWorkflowError, so a
 * handler that does not know it still answers its 409 with the closed reason.
 */
export class ReleaseNotReadyError extends AssessmentWorkflowError {
  /** Phase 17.2 (D-12; record 3's amendment): the open contest points that block, by number; empty when none does. */
  constructor(readonly outstandingKeys: readonly string[], readonly risks: readonly ReleaseNotReadyRisk[], readonly contestPoints: readonly { number: number }[] = []) {
    super(409, "CSRM assessment is not ready to be released and closed.", "RELEASE_NOT_READY");
    this.name = "ReleaseNotReadyError";
  }
}

const RELEASE_AND_CLOSE_ASSESSMENT_KEYS: ReadonlySet<string> = new Set(["acceptanceRoundOpen", NO_ROUND_OPEN_REQUIREMENT.key, RESPONSES_DECIDED_REQUIREMENT.key, "noContestPointOpen"]);

/** What release-and-close readiness reads beside the risks' facts (D-41; record 3, "Readiness"). */
export type ReleaseAndCloseReadinessFacts<T extends DecisionRowFacts = DecisionRowFacts> = {
  /** The assessment can still change (unreleased, carrying no release fact). */
  mutable: boolean;
  openAcceptanceRoundNumber: number | null;
  responseRounds: ReleaseReadinessRoundFacts;
  risks: readonly ReleaseAndCloseRiskFacts<T>[];
  /** Phase 17.2 (D-12): every contest point of the assessment, every round's (loadContestPointsForAssessment). */
  openContestPoints: readonly ReadinessContestPointFacts[];
  /**
   * Phase 22 (22-07; D-11; ruling 10): the appetite each risk's decision state is derived under: the open round's
   * criteria snapshot during a round, the appetite in force otherwise.
   */
  appetite: RiskAppetite;
};

/**
 * Release-and-close readiness (D-41; 17.1-PLAN-CHECK iteration 2, W6): 17.1-02's projection (`acceptanceRoundOpen`,
 * then a `decision` row per active risk with who it waits on), with Phase 17's `noResponseRoundOpen` and
 * `responsesDecided` kept beside the acceptance round's row as fail-closed checks (an open acceptance round implies no
 * response round open, and submission already needs the responses decided). An assessment that can no longer change
 * presents no requirement (Walk D13(a)), as v1's checklist did. The analyst detail serves it as `releaseReadiness` and
 * release and close refuses from it, so the two never disagree.
 */
export function projectReleaseReadiness<T extends DecisionRowFacts>(facts: ReleaseAndCloseReadinessFacts<T>): ProjectedReadiness {
  if (!facts.mutable) return { ready: false, requirements: [] };
  const base = projectReleaseAndCloseReadiness(
    { openAcceptanceRoundNumber: facts.openAcceptanceRoundNumber, risks: facts.risks, openContestPoints: facts.openContestPoints },
    { appetite: facts.appetite },
  );
  const rounds = facts.responseRounds;
  const undecided = rounds.undecidedCount > 0;
  const kept: ReadinessRequirement[] = [
    { scope: "assessment", ...NO_ROUND_OPEN_REQUIREMENT, state: rounds.openRoundNumber === null ? "met" : "outstanding", follows: null },
    {
      scope: "assessment",
      ...RESPONSES_DECIDED_REQUIREMENT,
      state: undecided ? "outstanding" : "met",
      follows: null,
      ...(undecided && isNonEmptyString(rounds.firstUndecidedRiskId) ? { destination: `${riskDestination(rounds.firstUndecidedRiskId)}-responses` } : {}),
    },
  ];
  // Phase 17.2 (D-12): the contest row follows the round rows, before the risks.
  const [roundRow, contestRow, ...riskRows] = base.requirements;
  const requirements = [roundRow, ...kept, contestRow, ...riskRows];
  return { ready: base.ready && kept.every((requirement) => requirement.state === "met"), requirements };
}

/*
 * The refusal a not-ready checklist answers with: each outstanding assessment key once, each waiting risk, and (Phase
 * 17.2, D-12) every open contest point by number, read from the points themselves, so a point whose stored snapshot
 * gives no label is named too.
 */
function releaseNotReady(readiness: ProjectedReadiness, risks: readonly ReleaseAndCloseRiskFacts[], points: readonly ReadinessContestPointFacts[]): never {
  const outstanding = readiness.requirements.filter((requirement) => requirement.state === "outstanding");
  const keys = [...new Set(outstanding.filter((requirement) => requirement.scope === "assessment" && RELEASE_AND_CLOSE_ASSESSMENT_KEYS.has(requirement.key)).map((requirement) => requirement.key))];
  const byNumber = new Map(risks.map((risk) => [risk.riskNumber, risk]));
  const waiting = outstanding.filter((requirement) => requirement.scope === "risk").map((requirement) => {
    const risk = byNumber.get(requirement.riskNumber);
    return { riskId: String(risk?.documentId ?? ""), riskNumber: String(requirement.riskNumber), waitingOn: [...(requirement.waitingOn ?? [])] };
  });
  const open = points.filter((point) => point.status === "open").map((point) => point.number).sort((left, right) => left - right);
  throw new ReleaseNotReadyError(keys, waiting, [...new Set(open)].map((number) => ({ number })));
}

/* The decision's facts the release-time mapping reads (D-43), from its stored row. */
function decisionToMap(valid: ValidDecision<StoredDecisionRow>): DecisionToMap {
  const row = valid.decision.row;
  return {
    choice: valid.decision.choice === "Accept" ? "Accept" : "Treat",
    rationale: typeof row.rationale === "string" ? row.rationale : null,
    treatmentPlan: typeof row.treatmentPlan === "string" ? row.treatmentPlan : null,
    treatmentOwnerId: relationDocumentId(row.treatmentOwner),
    treatmentResolveDate: typeof row.treatmentResolveDate === "string" ? row.treatmentResolveDate.slice(0, 10) : null,
    reviewDate: valid.reviewDate,
  };
}

const RISK_RELEASE_HISTORY_POPULATE = { assessment: true, ...RISK_HISTORY_RELATIONS_POPULATE } as const;

/**
 * Release and close's inner Risk writer (D-43; record 3, "The Decision's Reach"): the risk's JDL treatment and exception
 * fields from its valid decision, then one Phase 16 history event with source `decision` listing the fields that
 * changed, actor the releasing analyst. It bypasses the analyst update parser and the edit transition on purpose: the
 * exception fields are the executive's and only release writes them (D-44). It runs inside release and close's
 * transaction and never serialises. A change of nothing records nothing, so the recommendation stays on the record
 * exactly where it differed.
 */
async function applyDecisionToRiskInRelease(strapi: AssessmentMutationStrapi, input: {
  riskDocumentId: string;
  assessmentDocumentId: string;
  actorDocumentId: string;
  fields: ReleasedRiskFields;
  at: Date;
}): Promise<void> {
  const risks = strapi.documents("api::csrm-risk.csrm-risk");
  const before = await risks.findOne({ documentId: input.riskDocumentId, populate: RISK_RELEASE_HISTORY_POPULATE });
  if (!before) throw new Error("CSRM Risk was not found at release.");
  await risks.update({ documentId: input.riskDocumentId, data: { ...input.fields } });
  const after = await risks.findOne({ documentId: input.riskDocumentId, populate: RISK_RELEASE_HISTORY_POPULATE });
  if (!after) throw new Error("CSRM Risk was not found after its release write.");
  const fields = riskChanges(before, after, RISK_HISTORY_FIELDS);
  if (fields.length === 0) return;
  await recordRiskHistory(strapi, {
    kind: "updated",
    riskDocumentId: input.riskDocumentId,
    assessmentDocumentId: input.assessmentDocumentId,
    actorDocumentId: input.actorDocumentId,
    sourceKind: "decision",
    occurredAt: input.at,
    changes: { fields },
  });
}

/* A stored calendar date as `YYYY-MM-DD`, or null. */
function calendarDateOf(value: unknown): string | null {
  return typeof value === "string" && isDate(value.slice(0, 10)) ? value.slice(0, 10) : null;
}

/**
 * Release and close (POST /api/v1/risk_assessments/{assessmentId}/release, body `{ roundNumber, lastDecisionId }`;
 * D-41 to D-44, D-46, D-54; record 3, "Release and Close"): the existing release operation, in place. Under Phase 13's
 * request lock, the caller rules (OWN_REQUEST, REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST), then the assessment's
 * serialisation, transaction and row lock (withAssessmentLock, never the editable guard: the round is open by design),
 * it refuses, in order: ASSESSMENT_NOT_MUTABLE; a request gone (ASSESSMENT_RECORD_UNAVAILABLE) or no longer under
 * review (ASSESSMENT_CHANGED); the G-11 rules (ACTOR_IS_RISK_OWNER, ACTOR_IS_EXECUTIVE_APPROVER); no open acceptance
 * round (RELEASE_NOT_READY with `acceptanceRoundOpen`); a `roundNumber` that is not the open round
 * (ACCEPTANCE_ROUND_CHANGED); a `lastDecisionId` that is not the round's newest decision row, null passing only while the
 * round holds none (DECISION_CHANGED; record 3's amendment of 2026-11-15, code review BW-01); and
 * release-and-close readiness over each active risk's rows and fingerprints as loaded here (RELEASE_NOT_READY with the
 * risks and who they wait on). Then, with sequential awaits in one transaction: the assessment `approved` with
 * `approvedBy`, `approvalDate`, `assessmentDate` and `nextReviewDate` (G-13: the earliest decision review date unless
 * the analyst set an earlier one), the request `closed`, the round `completed`, each active risk's fields from its valid
 * decision with its history event, the analyst's `decision-recorded` read, and `assessment-released` to every
 * participant. No path writes request `approved` any more (D-46). After the transaction it re-reads the record and
 * answers 409 RELEASE_NOT_CONFIRMED when it cannot confirm the release. Every refusal writes nothing.
 */
export async function releaseAssessment(input: {
  strapi: AssessmentMutationStrapi;
  assessmentDocumentId: string;
  caller: { documentId: string; humanAnalyst: boolean };
  body: unknown;
  now?: () => Date;
}): Promise<RecordValue> {
  if (!isNonEmptyString(input.assessmentDocumentId) || !isRecord(input.caller) || !isNonEmptyString(input.caller.documentId)) {
    throw new AssessmentWorkflowError(400, RELEASE_INVALID);
  }
  const tokens = parseReleaseAndCloseBody(input.body);
  const analystDocumentId = input.caller.documentId;
  /*
   * Read at call time: assessment-review.ts and acceptance-rounds.ts import this module, and assessment-review.ts's
   * error class extends this module's at load, so a static import here would load them before this module's classes.
   */
  const [{ withAssignedAnalystAct }, { loadAcceptanceReadFacts, releaseAndCloseRiskFactsOf }, { loadContestPointsForAssessment, readinessContestPointsOf }, { withStageRecording }] = await Promise.all([
    import("./assessment-review"),
    import("./acceptance-rounds"),
    // Phase 17.2: the contest service imports this module, so it is read at call time too.
    import("../../csrm-contest-point/services/contest-points"),
    // Phase 21 (D-07): and the stage history's recorder, whose fact reader imports this module.
    import("../../../csrm/stage-history/stage-recorder"),
  ]);
  await withAssignedAnalystAct(input.strapi as never, {
    assessmentDocumentId: input.assessmentDocumentId,
    caller: { documentId: analystDocumentId, humanAnalyst: input.caller.humanAnalyst === true },
    guard: "release-and-close",
    act: async ({ requestDocumentId, transaction, assessment }) => {
      // 2. The record: still mutable, its request present and still the one under review.
      assertMutableAssessment(assessment);
      const assessmentRequest = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
      if (!assessmentRequest || !isNonEmptyString(assessmentRequest.documentId)) {
        throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
      }
      if (assessmentRequest.documentId !== requestDocumentId || assessmentRequest.requestStatus !== "under-review" || assessment.assessmentStatus !== "in-review") {
        throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
      }
      // 3. G-11: nobody named on a risk of the assessment releases it.
      assertActorNotRiskOwner({ assessment, actor: { documentId: analystDocumentId } });
      assertActorNotExecutiveApprover({ assessment, actor: { documentId: analystDocumentId } });
      // 4 to 6. The open acceptance round, and the round and newest decision the analyst saw.
      const open = acceptanceRoundFactOf(assessment);
      if (open === null) throw new ReleaseNotReadyError(["acceptanceRoundOpen"], []);
      if (open.number !== tokens.roundNumber) {
        throw new AssessmentWorkflowError(409, "CSRM acceptance round is not the round this release names.", "ACCEPTANCE_ROUND_CHANGED");
      }
      // 22-07 (D-11; ruling 10): the closing round's criteria snapshot governs readiness, the valid decisions and the
      // fields release writes (the exception flag), whatever the Admin changed since the round opened.
      const appetite = criteriaAppetite(criteriaFor(open));
      const now = (input.now ?? (() => new Date()))();
      const facts = await loadAcceptanceReadFacts(input.strapi, input.assessmentDocumentId, now);
      // Code review BW-01: null is the token of a round that holds no decision row, compared exactly like a string, so a
      // decider who acts during the confirmation writes a row and null then fails (the last-revision race stays closed).
      if (newestRoundDecisionId(facts.rows, open.number) !== tokens.lastDecisionId) {
        throw new AssessmentWorkflowError(409, "CSRM risk decisions changed since this release was asked for.", "DECISION_CHANGED");
      }
      // 7. Release-and-close readiness over the risks as loaded in this transaction (Pitfall 26), and (Phase 17.2, D-12;
      // record 3's amended step 7) over every contest point of the assessment as read here, under the lock a raise takes.
      const risks = releaseAndCloseRiskFactsOf(facts);
      const openContestPoints = readinessContestPointsOf(await loadContestPointsForAssessment(input.strapi, input.assessmentDocumentId));
      const readiness = projectReleaseReadiness({
        mutable: true,
        openAcceptanceRoundNumber: open.number,
        responseRounds: await releaseReadinessRoundFacts(input.strapi, input.assessmentDocumentId, responseRoundFactOf(assessment)),
        risks,
        openContestPoints,
        appetite,
      });
      if (!readiness.ready) releaseNotReady(readiness, risks, openContestPoints);
      const decided = risks.map((risk) => {
        // 18-REVIEW BS-02 (E-12 decision 3): the stored rating read through readScaleValue, as readiness reads it (projectReleaseAndCloseReadiness).
        const rating = scaleLabel("rating", risk.residualRating);
        const valid = rating !== null
          ? validDecisionOf({ rating, rows: risk.rows, currentFingerprint: risk.currentFingerprint, appetite })
          : null;
        if (!valid || rating === null) throw new Error("CSRM assessment release readiness and its decisions disagree.");
        return { riskId: String(risk.documentId), valid, fields: mapDecisionToRiskFields({ decision: decisionToMap(valid), rating, appetite }) };
      });

      // 8. The writes, in one transaction with sequential awaits (research Pitfall 16).
      const releasedAt = now.toISOString();
      /*
       * Phase 21 (D-07, D-11; Orchestrator Confirmation): the writes are the request's entry to released, recorded at
       * approvalDate with the completed round, under the request lock withAssignedAnalystAct took first.
       */
      await withStageRecording(input.strapi as unknown as StageRecordingStrapi, {
        requestDocumentId, cause: "released-and-closed", actorDocumentId: analystDocumentId, at: now, roundDocumentId: open.documentId,
      }, async () => {
        await input.strapi.documents("api::csrm-assessment.csrm-assessment").update({
          documentId: input.assessmentDocumentId,
          data: {
            assessmentStatus: "approved",
            approvedBy: analystDocumentId,
            approvalDate: releasedAt,
            assessmentDate: releasedAt,
            nextReviewDate: nextReviewDateAtRelease({
              analystNextReviewDate: calendarDateOf(assessment.nextReviewDate),
              reviewDates: decided.map((risk) => risk.valid.reviewDate),
            }),
          },
        });
        // G-13: release closes the request; `approved` stays only on requests released before this flow (D-46).
        await input.strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update({
          documentId: requestDocumentId,
          data: { requestStatus: "closed" },
        });
        await input.strapi.documents("api::csrm-assessment-round.csrm-assessment-round").update({
          documentId: open.documentId,
          data: { outcome: "completed", closedAt: releasedAt, closedBy: analystDocumentId },
        });
        for (const risk of decided) {
          await applyDecisionToRiskInRelease(input.strapi, {
            riskDocumentId: risk.riskId,
            assessmentDocumentId: input.assessmentDocumentId,
            actorDocumentId: analystDocumentId,
            fields: risk.fields,
            at: now,
          });
        }
        // D-55: releasing is the act the analyst's recorded-decision notices asked for.
        await readNotificationsOnActing(transaction as Knex.Transaction, {
          act: "release-and-close",
          recipientDocumentId: analystDocumentId,
          subjectDocumentId: input.assessmentDocumentId,
          now,
        });
        /*
         * Phase 19.1 (D-05, D-11) and 17.1 (D-54): every participant is told in the release's transaction, at its own
         * instant, worded at read time with the closed lead; a failed write fails the release. `notify` never tells the
         * releasing analyst and skips the service identity (G-1).
         */
        await notify(input.strapi as unknown as NotifyStrapi, {
          kind: "assessment-released",
          actorDocumentId: analystDocumentId,
          requestDocumentId,
          assessmentDocumentId: input.assessmentDocumentId,
          at: now,
        });
        /*
         * Phase 20 (D-03 item 9, D-12, D-25): each Treat risk's treatment owner is told their treatment is theirs, in the
         * release's transaction, in the app only. notify drops the releasing analyst, the service identity and anyone
         * inactive.
         */
        for (const risk of decided) {
          if (risk.fields.treatmentAction !== "Treat" || typeof risk.fields.treatmentOwner !== "string") continue;
          await notify(input.strapi as unknown as NotifyStrapi, {
            kind: "treatment-assigned",
            actorDocumentId: analystDocumentId,
            requestDocumentId,
            riskDocumentId: risk.riskId,
            recipients: [{ userDocumentId: risk.fields.treatmentOwner, part: "treatment-owner" }],
            at: now,
          });
        }
      });
    },
  });
  const released = await input.strapi.documents("api::csrm-assessment.csrm-assessment").findOne({
    documentId: input.assessmentDocumentId,
    populate: assessmentReleasePopulate,
  });
  const request = released && isRecord(released.assessmentRequest) ? released.assessmentRequest : null;
  if (!released || !isReleased(released) || request?.requestStatus !== "closed") {
    throw new AssessmentWorkflowError(409, "CSRM assessment release could not be confirmed.", "RELEASE_NOT_CONFIRMED");
  }
  return released;
}

/** Phase 17.1 (D-44): the risk fields that record the executive's exception, which only release and close writes. */
export const DECISION_ONLY_RISK_FIELDS = Object.freeze(["isExempted", "exemptionReviewDate"] as const);

/**
 * Phase 17.1 (D-44; record 3, "The exception fields are the executive's"): an analyst's risk write never records an
 * exception. Every inner Risk writer calls this after the editable guard has passed (so a released assessment still
 * answers ASSESSMENT_NOT_MUTABLE first), on a risk of an unreleased assessment: an update naming `isExempted` or
 * `exemptionReviewDate`, or a create giving either a value, is refused with 409 DECISION_FIELD_NOT_WRITABLE and
 * nothing is written. A create's null is the field's empty start, which the editor sends until 17.1-14 drops the fields.
 * `treatmentAction` and the treatment fields stay writable as the analyst's recommendation.
 */
export function assertNoDecisionOnlyRiskFields(fields: RecordValue, write: "create" | "update"): void {
  const named = DECISION_ONLY_RISK_FIELDS.some((field) => field in fields && (write === "update" || (fields[field] !== null && fields[field] !== undefined)));
  if (named) {
    throw new AssessmentWorkflowError(409, "CSRM risk exemption is recorded from the executive approver's decision at release.", "DECISION_FIELD_NOT_WRITABLE");
  }
}

export function parseWritableRiskFields(input: unknown): RecordValue {
  assertPayload(input, RISK_WRITABLE_FIELDS);
  // Phase 18 (D-20): the scale fields reach the one rule as sent, so ` Rare ` is refused, never trimmed into a label.
  const normalized = Object.fromEntries(Object.entries(input).map(([field, value]) => [
    field,
    typeof value === "string" && !RISK_SCALE_FIELDS.includes(field) ? value.trim() : value,
  ]));
  for (const [field, value] of Object.entries(normalized)) {
    if (RISK_SCALE_FIELDS.includes(field)) continue;
    if (["riskType", "riskOwner", "executiveApprover", "informationSystemImpacted", "informationAssetImpacted", "treatmentOwner"].includes(field) && !nullableRelation(value)) invalid();
    else if (field === "dataClassification" && !nullableEnum(value, DATA_CLASSIFICATIONS)) invalid();
    else if (field === "controlEffectiveness" && !nullableEnum(value, CONTROL_EFFECTIVENESS)) invalid();
    else if (field === "riskVelocity" && !nullableEnum(value, RISK_VELOCITIES)) invalid();
    else if (field === "treatmentAction" && !nullableEnum(value, TREATMENT_ACTIONS)) invalid();
    else if (field === "treatmentStatus" && !nullableEnum(value, TREATMENT_STATUSES)) invalid();
    else if (["identifiedDate", "targetDate", "closureDate", "riskCommunicationDate", "treatmentResolveDate"].includes(field) && !nullableDate(value)) invalid();
    else if (field === "exemptionReviewDate" && !nullableDateTime(value)) invalid();
    else if (field === "isExempted" && value !== null && typeof value !== "boolean") invalid();
    else if (![
      "riskType", "riskOwner", "executiveApprover", "informationSystemImpacted", "informationAssetImpacted", "treatmentOwner", "inherentRating", "residualRating",
      "dataClassification", "controlEffectiveness", "riskVelocity", "treatmentAction", "treatmentStatus", "identifiedDate", "targetDate",
      "closureDate", "riskCommunicationDate", "treatmentResolveDate", "exemptionReviewDate", "isExempted",
    ].includes(field) && !nullableString(value)) invalid();
  }
  if ("riskStatement" in normalized && normalized.riskStatement === "") invalid();
  return normalized;
}

export function parseWritableControlImplementationFields(input: unknown): RecordValue {
  assertPayload(input, CONTROL_IMPLEMENTATION_WRITABLE_FIELDS);
  for (const [field, value] of Object.entries(input)) {
    if (["control", "controlOwner"].includes(field) && !nullableRelation(value)) invalid();
    else if (field === "controlStatus" && !nullableEnum(value, CONTROL_STATUSES)) invalid();
    else if (field === "effectivenessRating" && !nullableEnum(value, CONTROL_EFFECTIVENESS)) invalid();
    else if (["implementationDueDate", "implementedDate", "reviewDate"].includes(field) && !nullableDate(value)) invalid();
    else if (field === "evidence" && !nullableString(value)) invalid();
  }
  return { ...input };
}

type DraftDocumentService = {
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};

type AssessmentDraftStrapi = {
  documents: (uid: string) => DraftDocumentService;
  config: { get: (key: string) => unknown };
  db: {
    transaction: <T>(work: (context: { trx: unknown }) => Promise<T>) => Promise<T>;
    queryBuilder: (uid: string) => {
      select: (columns: string[]) => unknown;
      where: (where: RecordValue) => unknown;
      forUpdate: () => unknown;
      transacting: (transaction: unknown) => unknown;
      execute: <T>() => Promise<T>;
    };
  };
};

const AI_PROPOSALS_OPEN_MESSAGE = "Decide every AI proposal on the questionnaire before generating the assessment draft.";

export class AssessmentDraftWorkflowError extends Error {
  constructor(public readonly status: 400 | 403 | 404 | 409, message: string, public readonly reason?: ConflictReason) {
    super(message);
    this.name = "AssessmentDraftWorkflowError";
  }
}

function relationDocumentId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0
    ? value.documentId
    : null;
}

function submittedAnswers(questionnaire: RecordValue): ReturnType<typeof submittedQuestionAnswers> {
  try {
    return submittedQuestionAnswers(questionnaire);
  } catch (error) {
    if (error instanceof QuestionnaireNotSubmittedError) throw new AssessmentDraftWorkflowError(409, error.message, "QUESTIONNAIRE_NOT_SUBMITTED");
    throw error;
  }
}

/*
 * Phase 22 (22-14; ruling 17; 10 W-1): each 409 names its reason: REQUEST_NOT_ELIGIBLE (no request, or the request is
 * not at the questionnaire stage), ASSESSMENT_STARTED (an assessment exists and the request has moved past its draft)
 * and QUESTIONNAIRE_NOT_SUBMITTED (the answers are not submitted).
 */
async function loadDraftTarget(strapi: AssessmentDraftStrapi, questionnaireDocumentId: string) {
  if (typeof questionnaireDocumentId !== "string" || questionnaireDocumentId.length === 0) {
    throw new AssessmentDraftWorkflowError(400, "CSRM questionnaire identifier is invalid.");
  }
  const questionnaire = await strapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({
    documentId: questionnaireDocumentId,
    populate: { assessmentRequest: { populate: { assessment: true, informationAssets: true } }, questions: true },
  });
  if (!questionnaire) throw new AssessmentDraftWorkflowError(404, "CSRM questionnaire was not found.");
  const request = isRecord(questionnaire.assessmentRequest) ? questionnaire.assessmentRequest : null;
  if (!request || typeof request.documentId !== "string") {
    throw new AssessmentDraftWorkflowError(409, "CSRM questionnaire cannot generate an assessment draft.", "REQUEST_NOT_ELIGIBLE");
  }
  const existingAssessmentId = relationDocumentId(request.assessment);
  if (existingAssessmentId) {
    if (request.requestStatus !== "risk-assessment-drafted") {
      throw new AssessmentDraftWorkflowError(409, "CSRM assessment draft already exists.", "ASSESSMENT_STARTED");
    }
    return { questionnaire, request, existingAssessmentId };
  }
  if (request.requestStatus !== "questionnaire-in-progress") {
    throw new AssessmentDraftWorkflowError(409, "CSRM questionnaire cannot generate an assessment draft.", "REQUEST_NOT_ELIGIBLE");
  }
  submittedAnswers(questionnaire);
  return { questionnaire, request, existingAssessmentId: null };
}

/**
 * 22-15 (D-03 item 8; D-22): the questionnaire's draft target when draft generation's own lifecycle rule admits it
 * (loadDraftTarget: the answers submitted on a questionnaire-in-progress request, or the draft already made on a
 * risk-assessment-drafted one), else null, so the jobs read serves the draft card's manual start state only there.
 */
export async function assessmentDraftLifecyclePoint(strapi: AssessmentDraftStrapi, questionnaireDocumentId: string): Promise<{ questionnaire: RecordValue; request: RecordValue } | null> {
  try {
    const target = await loadDraftTarget(strapi, questionnaireDocumentId);
    return { questionnaire: target.questionnaire, request: target.request };
  } catch (error) {
    if (error instanceof AssessmentDraftWorkflowError) return null;
    throw error;
  }
}

async function lockAssessmentRequest(strapi: AssessmentDraftStrapi, documentId: string, transaction: unknown): Promise<void> {
  const query = strapi.db.queryBuilder("api::csrm-assessment-request.csrm-assessment-request");
  query.select(["id"]);
  query.where({ documentId });
  query.forUpdate();
  query.transacting(transaction);
  await query.execute<unknown>();
}

function initialAssessmentAiProvenance(proposal: AssessmentDraftProposal, runId: string): AssessmentAiProvenanceV1 {
  const sources: Record<string, string[]> = {
    summary: proposal.summarySources, overallRiskRationale: proposal.overallRiskRationaleSources,
    recommendationsSummary: proposal.recommendationsSummarySources,
  };
  return { schemaVersion: 1, runId, proposalKey: "assessment", fields: Object.fromEntries(ASSESSMENT_AI_FIELDS.map((name) =>
    [name, { state: "proposed", ...(name in sources ? { sources: sources[name] } : {}) }])) };
}
/**
 * A proposed Risk's AI provenance: each AI-written field `proposed`, with its citations on the statement fields, and its
 * suggested controls as Phase 12 suggestions. The draft keeps its facts without `runId` (the envelope's run); a Risk
 * added from a "Suggest more risks" item (Phase 16 D-25, D-33) passes `options` so each field names the suggestion run
 * and the envelope's `proposalKey` names the item.
 */
export function initialRiskAiProvenance(risk: AssessmentRiskDraftProposal, runId: string, options: { fieldRunIds?: boolean; proposalKey?: string } = {}): RiskAiProvenanceV1 {
  const fields = Object.fromEntries(RISK_AI_FIELDS.filter((name) =>
    name === "riskType" || name === "informationSystemImpacted" && risk.informationSystem !== null
    || name === "informationAssetImpacted" && risk.informationAsset !== null
    || name === "dataClassification" && risk.dataClassification !== null
    || !["informationSystemImpacted", "informationAssetImpacted", "dataClassification"].includes(name)
  ).map((name) => [name, { state: "proposed", ...(RISK_STATEMENT_FIELDS.includes(name as typeof RISK_STATEMENT_FIELDS[number])
    ? { sources: risk.sources[name as keyof typeof risk.sources] } : {}), ...(options.fieldRunIds ? { runId } : {}) }]));
  return {
    schemaVersion: 1, runId, proposalKey: options.proposalKey ?? risk.proposalKey, fields,
    uncitedClaims: risk.uncitedClaims,
    suggestions: risk.suggestedControls.map((suggestion) => ({ key: suggestion.controlNumber, ...suggestion, state: "proposed" as const })),
    adjustments: risk.adjustments,
  };
}
/*
 * WR-206 and IN-103 (D-20: every provider call has exactly one run, which completes or fails). When the request has
 * gained an assessment elsewhere by the time the draft's transaction holds it, the provider's proposal is not saved.
 * The run still ends: failed, with this closed code, recorded outside the transaction as every run failure is. The job
 * reports the assessment the request holds, as the pre-check does for a request that already has one.
 */
const ASSESSMENT_ALREADY_EXISTS = {
  code: "ASSESSMENT_ALREADY_EXISTS",
  message: "An assessment already exists for this request, so this draft was not saved.",
} as const;

type AssessmentDraftJobData = { questionnaireId: string; providerName: string; providerVersion: string };
export type AssessmentDraftJobRecord = AiJob<AssessmentDraftJobData>;
type AssessmentDraftJobExecution = Pick<AssessmentDraftJobRecord, "jobId" | "questionnaireId" | "initiatingAnalystDocumentId" | "attempt">;
const DRAFT_GENERIC_FAILURE = Object.freeze({ code: "DRAFT_GENERATION_FAILED", message: "Assessment draft generation failed safely." });

/** IN-102: the one safe code and message a draft failure is recorded with, on the job and on its run alike. */
export const safeAssessmentDraftFailure = (error: unknown): AiJobFailureRecord => safeAiJobFailure(error, DRAFT_GENERIC_FAILURE);

export async function persistAssessmentDraft(strapi: AssessmentDraftStrapi, job: AssessmentDraftJobExecution): Promise<{ assessmentId: string }> {
  const { questionnaireId: questionnaireDocumentId, initiatingAnalystDocumentId } = job;
  const target = await loadDraftTarget(strapi, questionnaireDocumentId);
  if (target.existingAssessmentId) return { assessmentId: target.existingAssessmentId };
  const core = strapi as unknown as Core.Strapi;
  const requestId = String(target.request.documentId);
  let built: Awaited<ReturnType<typeof buildAssessmentContextFor>>;
  // Phase 19.1 (D-20): the instant before the context reads the answers. The draft is built from the answers submitted
  // by then, so only a submission notified by then is the one this draft acts on.
  const contextAt = new Date();
  try { built = await buildAssessmentContextFor(strapi, { operation: "assessment-draft", requestId, questionnaireId: questionnaireDocumentId }); }
  // D-33: the failure keeps the files the refused context included, which the analyst's job reads name.
  catch (error) { if (error instanceof AssessmentContextTooLargeError) throw new AiJobFailure(error.code, error.safeMessage, error.attachmentDocumentIds); throw error; }
  if (built.policy.status === "refused") throw new AiJobFailure(built.policy.reason ?? "AI_POLICY_NOT_CONFIGURED", aiPolicyRefusalMessage(built.policy) ?? "The request cannot be sent to the provider.");
  const provider = activeAssessmentDraftProvider();
  const run = await createRunningAiRun(core, {
    operation: "assessment-draft", initiatedBy: initiatingAnalystDocumentId, providerName: provider.name,
    providerVersion: provider.version, assessmentRequest: requestId, contextSummary: built.context.summary,
    jobId: job.jobId, attempt: job.attempt, questionnaire: questionnaireDocumentId,
  });
  const generatedAt = new Date().toISOString();
  let outcome: { assessmentId: string; saved: boolean };
  try {
  const proposal = parseAssessmentDraftProposal(await provider.generate(built), built.context.allowed);
  // WR-104 (D-06): a proposal the run record cannot keep (over 1 MB) is invalid provider output, refused before anything is saved.
  const envelope = runProposalEnvelope(proposal as unknown as RecordValue, proposal.adjustments);
  if (!envelope) throw new AiJobFailure("PROVIDER_OUTPUT_INVALID", "Provider returned invalid output.");
  /*
   * Phase 21 (ruling 10; F-B10): the draft persist records the request's move to drafting as the initiating analyst.
   * Read at call time: the stage history's fact reader imports this module.
   */
  const { withStageRecording } = await import("../../../csrm/stage-history/stage-recorder");
  outcome = await strapi.db.transaction(async ({ trx }) => {
    await lockAssessmentRequest(strapi, String(target.request.documentId), trx);
    /*
     * Phase 21 code review MD-01: the row is stamped at the persist's own commit instant, taken here after the request
     * lock, not at the job's start: a return to draft that committed while the provider ran precedes it. The
     * assessment keeps generatedDate as the job's start.
     */
    const persistedAt = new Date();
    // After the request row lock, as every act: a persist on submitted answers leaves the stage at drafting and writes
    // no row; one after the answers were returned to draft while the job ran moves it from the questionnaire stage.
    return withStageRecording(strapi as unknown as StageRecordingStrapi, {
      requestDocumentId: String(target.request.documentId),
      cause: "assessment-drafted",
      actorDocumentId: initiatingAnalystDocumentId,
      at: persistedAt,
    }, async () => {
      const authoritativeRequest = await strapi.documents("api::csrm-assessment-request.csrm-assessment-request").findOne({
        documentId: String(target.request.documentId),
        populate: { assessment: true },
      });
      const existingAssessmentId = relationDocumentId(authoritativeRequest?.assessment);
      if (existingAssessmentId) return { assessmentId: existingAssessmentId, saved: false };
      if (!authoritativeRequest || authoritativeRequest.requestStatus !== "questionnaire-in-progress") {
        throw new AssessmentDraftWorkflowError(409, "CSRM assessment draft state changed.");
      }
      // Phase 15 D-08, again inside the transaction: an item reopened while the job ran fails it before anything is saved.
      // The draft path keeps locking only the request row (15-RESEARCH §M).
      await assertNoOpenProposals(strapi as never, questionnaireDocumentId, (reason) => {
        throw new AiJobFailure(reason, AI_PROPOSALS_OPEN_MESSAGE);
      });

      const assessment = await createWithAssessmentNumber((assessmentNumber) =>
        strapi.documents("api::csrm-assessment.csrm-assessment").create({ data: {
          assessmentNumber,
          assessmentStatus: "draft",
          generatedDate: generatedAt,
          generatedBy: initiatingAnalystDocumentId,
          providerName: provider.name,
          providerVersion: provider.version,
          summary: proposal.summary,
          overallRating: proposal.overallRating,
          recommendationsSummary: proposal.recommendationsSummary,
          overallRiskRationale: proposal.overallRiskRationale,
          aiProvenance: initialAssessmentAiProvenance(proposal, run.documentId),
          assessmentRequest: String(target.request.documentId),
        } }));
      if (typeof assessment.documentId !== "string") throw new Error("Assessment draft persistence failed.");

      for (const risk of proposal.risks) {
        const riskType = risk.riskTypeName === null ? null : built.context.allowed.riskTypes[risk.riskTypeName];
        if (risk.riskTypeName !== null && !riskType) throw new AssessmentDraftWorkflowError(409, "CSRM assessment draft reference data changed.");
        const created = await createWithRiskNumber((riskNumber) =>
          strapi.documents("api::csrm-risk.csrm-risk").create({ data: {
            riskNumber,
            assessment: assessment.documentId,
            riskType,
            informationSystemImpacted: risk.informationSystem,
            informationAssetImpacted: risk.informationAsset,
            dataClassification: risk.dataClassification,
            issueStatement: risk.issueStatement,
            riskStatement: risk.riskStatement,
            riskCategory: risk.riskCategory,
            riskSubCategory: risk.riskSubCategory,
            riskCause: risk.riskCause,
            potentialImpact: risk.potentialImpact,
            inherentLikelihood: risk.inherentLikelihood,
            highestInherentConsequence: risk.highestInherentConsequence,
            inherentRating: risk.inherentRating,
            inherentRatingRationale: risk.inherentRatingRationale,
            residualLikelihood: risk.residualLikelihood,
            highestResidualConsequence: risk.highestResidualConsequence,
            residualRating: risk.residualRating,
            residualRatingRationale: risk.residualRatingRationale,
            treatmentAction: risk.treatmentAction,
            treatmentPlan: risk.treatmentPlan,
            treatmentStatus: "Not Started",
            aiProvenance: initialRiskAiProvenance(risk, run.documentId),
          } }));
        if (typeof created.documentId !== "string") throw new Error("Assessment draft persistence failed.");
        // Phase 16 D-19: a drafted Risk's history starts with its creation by the draft run, in the draft's transaction,
        // listing each starting value with `from: null` (the approved record).
        const stored = await strapi.documents("api::csrm-risk.csrm-risk").findOne({ documentId: created.documentId, populate: RISK_HISTORY_RELATIONS_POPULATE });
        if (!stored) throw new Error("Assessment draft persistence failed.");
        await recordRiskHistory(strapi, {
          kind: "created",
          riskDocumentId: created.documentId,
          assessmentDocumentId: assessment.documentId,
          actorDocumentId: initiatingAnalystDocumentId,
          sourceKind: "ai-run",
          aiRunDocumentId: run.documentId,
          changes: { fields: riskChanges(null, stored, RISK_HISTORY_FIELDS) },
        });
      }
      await strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update({
        documentId: String(target.request.documentId),
        data: { requestStatus: "risk-assessment-drafted" },
      });
      /*
       * Phase 19.1 (D-18, D-20): the draft is real, so the submission notification of the analyst who started it no
       * longer waits for them. It is read on this transaction, at this transaction's own instant, and only when it was
       * notified by the time the draft's context was taken: answers returned and submitted again while the job ran are not
       * the answers this draft was built from, so their notification stays unread. A colleague's notification is never
       * read, and the enqueue, a failed job and the early return for an existing assessment read nothing.
       */
      await readNotificationsOnActing(trx as Knex.Transaction, {
        act: "persist-assessment-draft",
        recipientDocumentId: initiatingAnalystDocumentId,
        subjectDocumentId: questionnaireDocumentId,
        notifiedThrough: contextAt,
        now: new Date(),
      });
      await completeAiRun(core, run.documentId, { proposal: envelope, assessment: assessment.documentId });
      return { assessmentId: assessment.documentId, saved: true };
    });
  });
  } catch (error) {
    // IN-102: the run records the code and message the job records for the same failure.
    await failAiRun(core, run.documentId, safeAssessmentDraftFailure(error));
    throw error;
  }
  if (!outcome.saved) await failAiRun(core, run.documentId, ASSESSMENT_ALREADY_EXISTS);
  return { assessmentId: outcome.assessmentId };
}

const assessmentDraftJobs = defineAiJobs<AssessmentDraftJobData>({
  type: "csrm-assessment-draft",
  genericFailure: DRAFT_GENERIC_FAILURE,
  execute: async (strapi, job) => ({ resultId: (await persistAssessmentDraft(strapi as unknown as AssessmentDraftStrapi, job)).assessmentId }),
  savedResult: ({ assessmentId }) => assessmentId ? { resultId: assessmentId } : null,
});
export const createAssessmentDraftJobHandler = assessmentDraftJobs.handler;

/**
 * Who reads or acts on a draft job: the resolved IdamBox User's documentId and, from the policy (13-03), whether the
 * route admitted them through the human Security Analyst role. D-18: that fact, never a constant, opens every job to
 * the human analyst, so a later route that reuses this workflow cannot widen by accident; without it a caller stays
 * with the jobs they started (fail closed).
 */
export type DraftJobViewer = { analystDocumentId: string; humanAnalyst?: boolean };

type AssessmentDraftJobActor = { documentId: string; canReadAllDraftJobs: boolean };

function draftActor(analystDocumentId: string, humanAnalyst?: boolean): AssessmentDraftJobActor {
  if (typeof analystDocumentId !== "string" || analystDocumentId.length === 0) {
    throw new AssessmentDraftWorkflowError(403, "CSRM assessment draft job access is denied.");
  }
  return { documentId: analystDocumentId, canReadAllDraftJobs: humanAnalyst === true };
}

/* D-18: the analyst who started the job follows it, and so does every human Security Analyst. */
const mayFollowDraftJob = (job: AssessmentDraftJobRecord, actor: AssessmentDraftJobActor): boolean => actor.documentId === job.initiatingAnalystDocumentId || actor.canReadAllDraftJobs;
const mayRetryDraftJob = (jobs: readonly AssessmentDraftJobRecord[], job: AssessmentDraftJobRecord, actor: AssessmentDraftJobActor): boolean => mayRetryAiJob(jobs, job) && mayFollowDraftJob(job, actor);

async function accessibleDraftJob(strapi: AssessmentDraftStrapi, jobId: string, actor: AssessmentDraftJobActor): Promise<AssessmentDraftJobRecord> {
  const job = await assessmentDraftJobs.on(strapi).get(jobId);
  if (!job) throw new AiJobError(404, "Assessment draft job was not found.");
  if (!mayFollowDraftJob(job, actor)) throw new AiJobError(403, "Assessment draft job access is denied.");
  return job;
}

/*
 * The bounded draft job projection, with the D-18 facts for its viewer (generation-job-viewer.ts). Phase 14 D-33: a
 * CONTEXT_TOO_LARGE failure also names the files it counted (failureAttachments), by their current names in `names`.
 */
export function projectAssessmentDraftJob(job: AssessmentDraftJobRecord, viewer: GenerationJobViewerFacts, names: ReadonlyMap<string, ResolvedContextAttachment> = new Map()): RecordValue {
  return {
    jobId: job.jobId,
    questionnaireId: job.questionnaireId,
    attempt: job.attempt,
    queuedAt: job.queuedAt,
    ...(job.startedAt ? { startedAt: job.startedAt } : {}),
    ...(job.completedAt ? { completedAt: job.completedAt } : {}),
    ...(job.resultId ? { assessmentId: job.resultId } : {}),
    ...(job.failure ? { failureCode: job.failure.code, failureMessage: job.failure.message, ...failureAttachmentsEntry(job.failure, names) } : {}),
    status: job.status,
    canRetry: viewer.canRetry,
    initiatedBy: viewer.initiatedBy,
    initiatedByViewer: viewer.initiatedByViewer,
  };
}

/* Projects one draft job for its viewer, resolving its initiator's display name and its failure's files with one bounded read each. */
async function projectDraftJobFor(strapi: AssessmentDraftStrapi, job: AssessmentDraftJobRecord, actor: AssessmentDraftJobActor): Promise<RecordValue> {
  const jobs = await assessmentDraftJobs.on(strapi).current();
  const initiators = await resolveGenerationJobInitiators(strapi, [job.initiatingAnalystDocumentId]);
  const names = await resolveContextAttachments(strapi as unknown as ContextAttachmentReader, failureAttachmentIds(job.failure));
  return projectAssessmentDraftJob(job, generationJobViewerFacts({
    initiatorDocumentId: job.initiatingAnalystDocumentId,
    viewerDocumentId: actor.documentId,
    canRetry: mayRetryDraftJob(jobs, job, actor),
    initiators,
  }), names);
}

/* D-28: the AI data policy a draft for this request would face, refused with a 409 and its reason before any job is queued. */
function refuseDraftByAiDataPolicy(strapi: AssessmentDraftStrapi, request: RecordValue): void {
  const assets = Array.isArray(request.informationAssets) ? request.informationAssets.filter(isRecord) : [];
  const policy = evaluateAiDataPolicy({ assets, ...readAiDataPolicyConfiguration(strapi) });
  if (policy.status === "refused") throw new AssessmentDraftWorkflowError(409, aiPolicyRefusalMessage(policy) ?? "The request cannot be sent to the provider.", policy.reason ?? undefined);
}

export async function generateAssessment(input: {
  strapi: AssessmentDraftStrapi;
  questionnaireDocumentId: string;
} & DraftJobViewer): Promise<RecordValue> {
  const target = await loadDraftTarget(input.strapi, input.questionnaireDocumentId);
  refuseDraftByAiDataPolicy(input.strapi, target.request);
  const actor = draftActor(input.analystDocumentId, input.humanAnalyst);
  // Phase 15 D-08: the draft waits for every AI proposal on the questionnaire, refused before anything is queued.
  await assertNoOpenProposals(input.strapi as never, input.questionnaireDocumentId, (reason) => {
    throw new AssessmentDraftWorkflowError(409, AI_PROPOSALS_OPEN_MESSAGE, reason);
  });
  // A start may hand back the questionnaire's current job, which another analyst started; the projection says so. The
  // request's row lock orders two starts, so they share one job.
  const { name: providerName, version: providerVersion } = activeAssessmentDraftProvider();
  const jobs = assessmentDraftJobs.on(input.strapi);
  const job = await input.strapi.db.transaction(async ({ trx }) => {
    await lockAssessmentRequest(input.strapi, String(target.request.documentId), trx);
    const known = await jobs.current();
    return currentOnKey(known, input.questionnaireDocumentId) ?? jobs.enqueue({
      key: input.questionnaireDocumentId, initiatingAnalystDocumentId: actor.documentId,
      data: { questionnaireId: input.questionnaireDocumentId, providerName, providerVersion },
    }, known);
  });
  jobs.wake();
  return projectDraftJobFor(input.strapi, job, actor);
}

export async function getAssessmentDraftJob(input: {
  strapi: AssessmentDraftStrapi;
  jobId: string;
} & DraftJobViewer): Promise<RecordValue> {
  const actor = draftActor(input.analystDocumentId, input.humanAnalyst);
  return projectDraftJobFor(input.strapi, await accessibleDraftJob(input.strapi, input.jobId, actor), actor);
}

/**
 * D-25, D-18: the questionnaire's current draft job, with whether this viewer may retry it.
 * The caller projects it (projectAssessmentDraftJob), so the request's jobs read resolves both jobs' initiators at once.
 */
export async function latestAssessmentDraftJobForQuestionnaire(
  strapi: AssessmentDraftStrapi,
  questionnaireId: string,
  viewer: DraftJobViewer,
): Promise<{ job: AssessmentDraftJobRecord; canRetry: boolean } | null> {
  const actor = draftActor(viewer.analystDocumentId, viewer.humanAnalyst);
  const jobs = await assessmentDraftJobs.on(strapi).current();
  const job = currentOnKey(jobs, questionnaireId);
  return job ? { job, canRetry: mayRetryDraftJob(jobs, job, actor) } : null;
}

/** Phase 22 (22-14; D-22): whether the questionnaire has a draft job queued or running. */
export async function assessmentDraftJobActive(strapi: AssessmentDraftStrapi, questionnaireId: string): Promise<boolean> {
  return activeOnKey(await assessmentDraftJobs.on(strapi).active(), questionnaireId) !== null;
}

/** Phase 22 (22-14; D-22): the safe failure code of the questionnaire's current draft job, when it failed. */
export async function latestAssessmentDraftFailureCode(strapi: AssessmentDraftStrapi, questionnaireId: string): Promise<string | null> {
  return currentOnKey(await assessmentDraftJobs.on(strapi).current(), questionnaireId)?.failure?.code ?? null;
}

/*
 * Phase 22 (22-14; G-20; D-22, D-23; ruling 21; MD-01; docs/contract-gaps/phase-22-manual-start.md): the request's
 * assigned analyst starts its assessment draft without AI. In one transaction, under the request row lock, in this order:
 * the questionnaire (404), the assignee rule (OWN_REQUEST, REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST), draft generation's
 * own lifecycle point (loadDraftTarget's refusals), then the start's availability (409 MANUAL_START_NOT_AVAILABLE with
 * `because`). The instant is taken after the lock (MD-01), and the act records through the recorder with the cause
 * manual-start: an empty draft with no risks, no summary, no generation date and no run, whose provenance is the manual
 * start member, and the request moved to risk-assessment-drafted as the draft persist moves it. As the persist does, the
 * starting analyst's submission notification is read: the draft exists.
 */
export async function startAssessmentWithoutAi(input: {
  strapi: AssessmentDraftStrapi;
  questionnaireDocumentId: string;
  caller: ManualStartCaller;
}): Promise<RecordValue> {
  const { strapi, questionnaireDocumentId, caller } = input;
  if (typeof questionnaireDocumentId !== "string" || questionnaireDocumentId.length === 0) {
    throw new AssessmentDraftWorkflowError(400, "CSRM questionnaire identifier is invalid.");
  }
  if (typeof caller?.documentId !== "string" || caller.documentId.length === 0) throw new AssessmentDraftWorkflowError(403, "CSRM assessment draft access is denied.");
  const located = await strapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({
    documentId: questionnaireDocumentId,
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!located) throw new AssessmentDraftWorkflowError(404, "CSRM questionnaire was not found.");
  const requestDocumentId = relationDocumentId(located.assessmentRequest);
  if (requestDocumentId === null) throw new AssessmentDraftWorkflowError(409, "CSRM questionnaire cannot generate an assessment draft.");
  // Read at call time, as the persist reads it: the stage history's fact reader imports this module.
  const { withStageRecording } = await import("../../../csrm/stage-history/stage-recorder");
  return strapi.db.transaction(async ({ trx }) => {
    await lockAssessmentRequest(strapi, requestDocumentId, trx);
    const request = await strapi.documents("api::csrm-assessment-request.csrm-assessment-request").findOne({
      documentId: requestDocumentId,
      populate: { requestor: { fields: ["documentId"] }, assignedAnalyst: { fields: ["documentId"] } },
    });
    if (!request) throw new AssessmentDraftWorkflowError(404, "CSRM questionnaire was not found.");
    await assertManualStartAssignee(strapi as never, { request, caller });
    const target = await loadDraftTarget(strapi, questionnaireDocumentId);
    if (relationDocumentId(target.request.documentId) !== requestDocumentId) throw new AssessmentDraftWorkflowError(409, "CSRM assessment draft state changed.");
    const reason = assertManualStartAvailable(await manualStartAvailability(strapi as never, {
      kind: "assessment-draft", request: target.request, questionnaire: target.questionnaire,
    }));
    // MD-01: the act's one instant, after the request lock.
    const at = new Date();
    return withStageRecording(strapi as unknown as StageRecordingStrapi, {
      requestDocumentId, cause: "manual-start", actorDocumentId: caller.documentId, at,
    }, async () => {
      const aiProvenance: { schemaVersion: 2; start: AssessmentManualStartProvenance["start"] } = {
        schemaVersion: 2, start: { origin: "manual", by: caller.documentId, at: at.toISOString(), reason },
      };
      const assessment = await createWithAssessmentNumber((assessmentNumber) =>
        strapi.documents("api::csrm-assessment.csrm-assessment").create({ data: {
          assessmentNumber,
          assessmentStatus: "draft",
          aiProvenance,
          assessmentRequest: requestDocumentId,
        } }));
      if (typeof assessment.documentId !== "string" || typeof assessment.assessmentNumber !== "string") throw new Error("Assessment draft persistence failed.");
      await strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update({
        documentId: requestDocumentId,
        data: { requestStatus: "risk-assessment-drafted" },
      });
      await readNotificationsOnActing(trx as Knex.Transaction, {
        act: "persist-assessment-draft",
        recipientDocumentId: caller.documentId,
        subjectDocumentId: questionnaireDocumentId,
        notifiedThrough: at,
        now: new Date(),
      });
      return { documentId: assessment.documentId, assessmentNumber: assessment.assessmentNumber, assessmentStatus: "draft" };
    });
  });
}

/*
 * IN-104 and WR-308 (D-28): a retry is a new attempt, so the AI data policy that refuses an enqueue refuses a retry the
 * same way, with the same 409 reason, before anything is queued: no new attempt and no run. The job first answers
 * for itself (404, or 403 for a caller who may not follow it), and a job that has not failed keeps its own 409. A
 * request that can no longer be read is left to the job's execution, which re-checks everything before any run or
 * provider call. D-18: the retry is the retrying analyst's attempt.
 */
export async function retryAssessmentDraftJob(input: {
  strapi: AssessmentDraftStrapi;
  jobId: string;
} & DraftJobViewer): Promise<RecordValue> {
  const { strapi } = input;
  const actor = draftActor(input.analystDocumentId, input.humanAnalyst);
  const job = await accessibleDraftJob(strapi, input.jobId, actor);
  if (job.status === "failed") {
    const questionnaire = await input.strapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({
      documentId: job.questionnaireId,
      populate: { assessmentRequest: { populate: { informationAssets: true } } },
    });
    if (questionnaire && isRecord(questionnaire.assessmentRequest)) refuseDraftByAiDataPolicy(input.strapi, questionnaire.assessmentRequest);
  }
  const jobs = assessmentDraftJobs.on(strapi);
  const retried = await strapi.db.transaction(async ({ trx }) => {
    const questionnaire = await strapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({ documentId: job.questionnaireId, populate: { assessmentRequest: { fields: ["documentId"] } } });
    const requestId = relationDocumentId(questionnaire?.assessmentRequest);
    if (requestId) await lockAssessmentRequest(strapi, requestId, trx);
    const known = await jobs.current();
    const current = await accessibleDraftJob(strapi, input.jobId, actor);
    // Phase 22 (22-14; ruling 17): the refusal names why: the job completed (its assessment exists), or a draft job for
    // the questionnaire is queued or running, this one or another.
    if (current.status === "completed") throw new AiJobError(409, "Only failed jobs can be retried.", "ASSESSMENT_STARTED");
    if (isActiveAiJob(current) || activeOnKey(known, current.key)) throw new AiJobError(409, "Only failed jobs can be retried.", "ASSESSMENT_DRAFT_IN_PROGRESS");
    return jobs.retry(current, actor.documentId, known);
  });
  jobs.wake();
  return projectDraftJobFor(strapi, retried, actor);
}
