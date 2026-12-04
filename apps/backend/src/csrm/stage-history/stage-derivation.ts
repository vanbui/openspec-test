/*
 * The stage a request is in (Phase 21 D-06; docs/contract-gaps/phase-21-stage-history.md, "The Stage Vocabulary and
 * Its Derivation"; 21-RESEARCH R1).
 *
 * The vocabulary is closed. One pure function derives the stage from the facts an act already loads, first match wins:
 * 1. a draft is `returned-to-draft` when it was returned to its Requestor, and otherwise has no stage (a never-submitted
 *    draft has no history and never ages);
 * 2. a released request (`approved` or `closed`, or a released assessment; 17.1 D-45) is `released`;
 * 3. with an assessment, Phase 17's `deriveAssessmentStage` decides, mapped one to one, so 17.1's and 17.2's widenings
 *    reach the stage history unchanged;
 * 4. submitted answers are `drafting`, even with no released questionnaire, so a malformed record never reads
 *    `questionnaire`;
 * 5. a released questionnaire is `questionnaire`;
 * 6. otherwise `intake`.
 *
 * The module is pure: it imports no zod, no Strapi and no database client, and it takes plain values.
 */
import { deriveAssessmentStage } from "../../api/csrm-assessment/services/assessment-participation";

/** D-06: the stages in process order, `returned-to-draft` and `released` last. */
export const REQUEST_STAGES = Object.freeze([
  "intake",
  "questionnaire",
  "drafting",
  "response",
  "rework",
  "acceptance",
  "returned-to-draft",
  "released",
] as const);
export type RequestStage = (typeof REQUEST_STAGES)[number];

/** The stages a request waits in: the queue's `stage` filter and ageing take these only. */
export const OPEN_REQUEST_STAGES = Object.freeze([
  "intake",
  "questionnaire",
  "drafting",
  "response",
  "rework",
  "acceptance",
] as const satisfies readonly RequestStage[]);
export type OpenRequestStage = (typeof OPEN_REQUEST_STAGES)[number];

/** The request statuses that mean released (`RELEASED_REQUEST_STATUSES`, 17.1 D-45). */
const RELEASED_STATUSES: ReadonlySet<string> = new Set(["approved", "closed"]);

/**
 * The facts the derivation reads, loaded by the recorder inside the act's transaction (21-RESEARCH R1):
 * - `requestStatus`: the request's stored status;
 * - `returnedToDraft`: the request's `revertedAt` is set;
 * - `questionnaireReleased`: the questionnaire exists and its `releasedAt` is set;
 * - `answersSubmitted`: `questionnaireState(questionnaire) === "submitted"`;
 * - `assessmentExists` and `released`: the assessment exists, and the caller's released rule holds;
 * - `openRoundKind`: the kind of the assessment's round with no `closedAt`, if any (at most one is open; 17.1 D-22);
 * - `gateSetAt`: the assessment's `sharedWithParticipantsAt` as an ISO string, or null.
 */
export type StageFacts = {
  requestStatus: string;
  returnedToDraft: boolean;
  questionnaireReleased: boolean;
  answersSubmitted: boolean;
  assessmentExists: boolean;
  released: boolean;
  openRoundKind: "response" | "acceptance" | null;
  gateSetAt: string | null;
};

const STAGE_SET: ReadonlySet<string> = new Set(REQUEST_STAGES);

export function isRequestStage(value: unknown): value is RequestStage {
  return typeof value === "string" && STAGE_SET.has(value);
}

/** The request's stage, or null for a draft its Requestor never submitted. */
export function deriveRequestStage(facts: StageFacts): RequestStage | null {
  if (facts.requestStatus === "draft") return facts.returnedToDraft ? "returned-to-draft" : null;
  if (facts.released || RELEASED_STATUSES.has(facts.requestStatus)) return "released";
  if (facts.assessmentExists) {
    switch (deriveAssessmentStage({
      released: false,
      responseRoundOpen: facts.openRoundKind === "response",
      acceptanceRoundOpen: facts.openRoundKind === "acceptance",
      sharedWithParticipantsAt: facts.gateSetAt,
    })) {
      case "released-for-response":
        return "response";
      case "awaiting-acceptance":
        return "acceptance";
      case "with-security-analyst":
        return "rework";
      default:
        return "drafting";
    }
  }
  if (facts.answersSubmitted) return "drafting";
  return facts.questionnaireReleased ? "questionnaire" : "intake";
}
