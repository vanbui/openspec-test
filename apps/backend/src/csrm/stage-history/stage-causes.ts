/*
 * The acts that can change a request's stage (Phase 21 D-07, ruling 10, F-I4; docs/contract-gaps/phase-21-stage-history.md,
 * "The Recorder, the Acts and the Lock Order"; 21-RESEARCH R2).
 *
 * Fourteen causes, in act order (Phase 22's 22-14 adds manual-start, the draft start without AI, after assessment-drafted). Each is recorded by exactly one act, which `STAGE_CAUSE_ACTS` names by its site (a
 * repository-relative file) and its public function, so the coverage test enumerates the acts from this one table.
 * Every other act is verified not to change the stage and records nothing (21-RESEARCH R2, "Acts verified not to
 * change the stage").
 *
 * `from` lists the stages an act moves a request out of (`"none"`: a request with no stage, a draft never submitted)
 * and `to` the stage it moves it into. The recorder still derives both from the facts; the table documents the moves.
 *
 * The module is pure: it imports no zod, no Strapi and no database client.
 */
import type { RequestStage } from "./stage-derivation";

export const STAGE_CAUSES = Object.freeze([
  "request-submitted",
  "request-returned-to-draft",
  "questionnaire-released",
  "questionnaire-returned-to-review",
  "answers-submitted",
  "answers-returned-to-draft",
  "assessment-drafted",
  "manual-start",
  "response-round-opened",
  "response-round-closed",
  "final-assessment-submitted",
  "acceptance-round-recalled",
  "acceptance-round-returned",
  "released-and-closed",
] as const);
export type StageCause = (typeof STAGE_CAUSES)[number];

const CAUSE_SET: ReadonlySet<string> = new Set(STAGE_CAUSES);

export function isStageCause(value: unknown): value is StageCause {
  return typeof value === "string" && CAUSE_SET.has(value);
}

export type StageCauseAct = Readonly<{
  /** The file that holds the act, relative to the repository root. */
  site: string;
  /** The act's public function (the request `PUT`: the controller method `update`). */
  act: string;
  from: readonly (RequestStage | "none")[];
  to: RequestStage;
}>;

const REQUEST_API = "apps/backend/src/api/csrm-assessment-request";
const QUESTIONNAIRE_API = "apps/backend/src/api/csrm-questionnaire/services";
const ASSESSMENT_API = "apps/backend/src/api/csrm-assessment/services";

function act(site: string, name: string, from: readonly (RequestStage | "none")[], to: RequestStage): StageCauseAct {
  return Object.freeze({ site, act: name, from: Object.freeze([...from]), to });
}

export const STAGE_CAUSE_ACTS: Readonly<Record<StageCause, StageCauseAct>> = Object.freeze({
  "request-submitted": act(`${REQUEST_API}/controllers/csrm-assessment-request.ts`, "update", ["none", "returned-to-draft"], "intake"),
  "request-returned-to-draft": act(`${REQUEST_API}/services/request-workflow.ts`, "revertRequestToDraft", ["intake"], "returned-to-draft"),
  "questionnaire-released": act(`${QUESTIONNAIRE_API}/questionnaire-governance-workflow.ts`, "releaseQuestionnaire", ["intake"], "questionnaire"),
  "questionnaire-returned-to-review": act(`${QUESTIONNAIRE_API}/questionnaire-governance-workflow.ts`, "returnQuestionnaireToAnalystReview", ["questionnaire", "drafting"], "intake"),
  "answers-submitted": act(`${QUESTIONNAIRE_API}/questionnaire-workflow.ts`, "submitQuestionnaire", ["questionnaire"], "drafting"),
  "answers-returned-to-draft": act(`${QUESTIONNAIRE_API}/questionnaire-workflow.ts`, "revertQuestionnaireToDraft", ["drafting"], "questionnaire"),
  /*
   * Ruling 10 (F-B10): the draft persist moves the request to `risk-assessment-drafted`. Answers returned to draft
   * while the draft job ran leave the stage at `questionnaire`, and the persist moves it to `drafting`.
   */
  "assessment-drafted": act(`${ASSESSMENT_API}/assessment-workflow.ts`, "persistAssessmentDraft", ["questionnaire", "drafting"], "drafting"),
  /*
   * Phase 22 (22-14; ruling 21; docs/contract-gaps/phase-22-manual-start.md "What It Records"): the draft start without AI
   * moves the request to `risk-assessment-drafted` as the draft persist does, so it documents the same moves. The
   * questionnaire start without AI is no act: its questionnaire is unreleased.
   */
  "manual-start": act(`${ASSESSMENT_API}/assessment-workflow.ts`, "startAssessmentWithoutAi", ["questionnaire", "drafting"], "drafting"),
  "response-round-opened": act(`${ASSESSMENT_API}/response-rounds.ts`, "openResponseRound", ["drafting", "rework"], "response"),
  "response-round-closed": act(`${ASSESSMENT_API}/response-rounds.ts`, "closeResponseRound", ["response"], "rework"),
  "final-assessment-submitted": act(`${ASSESSMENT_API}/acceptance-rounds.ts`, "submitFinalAssessment", ["drafting", "rework"], "acceptance"),
  /* F-I4: the two early closes are the public acts; both reach the shared close, which is not an act. */
  "acceptance-round-recalled": act(`${ASSESSMENT_API}/acceptance-rounds.ts`, "recallAcceptanceRound", ["acceptance"], "rework"),
  "acceptance-round-returned": act(`${ASSESSMENT_API}/acceptance-rounds.ts`, "returnAcceptanceRound", ["acceptance"], "rework"),
  "released-and-closed": act(`${ASSESSMENT_API}/assessment-workflow.ts`, "releaseAssessment", ["acceptance"], "released"),
});
