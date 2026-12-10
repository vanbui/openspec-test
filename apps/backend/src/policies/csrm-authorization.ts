import { requestedAccessApplication } from "../api/csrm-current-user/routes/access";
import type { Core } from "@strapi/strapi";
import { CSRM_ANALYST_INSIGHT_EXPORT_OPERATIONS, CSRM_ANALYST_INSIGHT_OPERATIONS } from "../api/csrm-analyst-insight/operations";
import { CSRM_AI_RUN_OPERATIONS } from "../api/csrm-ai-run/operations";
import { CSRM_ASSESSMENT_OPERATIONS, CSRM_RESPONSE_OPERATIONS } from "../api/csrm-assessment/operations";
import { CSRM_REQUEST_ASSIGNMENT_OPERATIONS, listAnalystReviewRequests } from "../api/csrm-assessment-request/operations";
import { CSRM_QUESTIONNAIRE_OPERATIONS } from "../api/csrm-questionnaire/operations";
import { CSRM_REQUEST_ATTACHMENT_OPERATIONS } from "../api/csrm-request-attachment/operations";
import { CSRM_REQUEST_NOTE_OPERATIONS } from "../api/csrm-request-note/operations";
import { CSRM_RISK_OPERATIONS } from "../api/csrm-risk/operations";
import { NOTIFICATION_KINDS, notificationKindSpec, type NotificationKind } from "../api/csrm-notification/notification-kinds";
import { CSRM_NOTIFICATION_OPERATIONS } from "../api/csrm-notification/operations";
import { isEligiblePerson, SECURITY_ANALYST_AGENT_ROLE_NAME } from "../csrm/people/eligible-person";
import { isSelectorQuery } from "../utils/selector-query";
import { APPLICATION_SLUGS } from "../platform/application-slugs";
import { admitEffectiveGrants, loadEffectiveGrants as loadApplicationGrants, type GrantReader } from "../platform/effective-grants";
import { evaluateFunctionApiGate, type GateState } from "../platform/function-api-gate";

export { admitEffectiveGrants };

/** The human Security Analyst role (Phase 13 eligibility reads it from here, never from a duplicated literal). */
export const HUMAN_SECURITY_ANALYST_ROLE_NAME = "Security Analyst";
/*
 * Phase 22 (22-04; D-02, D-05; record 1): the Admin role, which alone holds the reference data writes (and, from later
 * Phase 22 plans, every other Admin-only operation). Role names are unique across applications (api::role.role.name is
 * unique), so the name identifies it; lms's actorRole "Admin" is an event label, not a Role.
 */
export const ADMIN_ROLE_NAME = "Admin";
export { SECURITY_ANALYST_AGENT_ROLE_NAME };
const SECURITY_ANALYST_ROLE_NAMES = new Set([
  HUMAN_SECURITY_ANALYST_ROLE_NAME,
  SECURITY_ANALYST_AGENT_ROLE_NAME,
]);
const RELEASE_ASSESSMENT_OPERATION = "POST:/api/v1/risk_assessments/{assessmentId}/release";
/* Phase 13 (D-26, D-30): the AI-input mark on a request note, which refuses automation in its own words. */
const NOTE_AI_INPUT_OPERATION: string = CSRM_REQUEST_NOTE_OPERATIONS.setAiInput;
/* Phase 14 (D-30, D-31, D-38): the AI inclusion of a request attachment and its text preview, which refuse automation in their own words. */
const ATTACHMENT_AI_INPUT_OPERATION: string = CSRM_REQUEST_ATTACHMENT_OPERATIONS.setAiInput;
const ATTACHMENT_AI_OPERATIONS: ReadonlySet<string> = new Set([CSRM_REQUEST_ATTACHMENT_OPERATIONS.setAiInput, CSRM_REQUEST_ATTACHMENT_OPERATIONS.getAiText]);
const ANALYST_INSIGHT_OPERATIONS: ReadonlySet<string> = new Set(Object.values(CSRM_ANALYST_INSIGHT_OPERATIONS));
/*
 * Phase 18 (D-13, D-25; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Functions, Grants and Reasons"):
 * the risk table's operations, human Security Analyst work, which refuse automation in their own words.
 */
const RISK_TABLE_OPERATIONS: ReadonlySet<string> = new Set([
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_changes",
  // 18-09 (D-23, D-25): the import's preview, commit, template and error report (function.risk_table.import_api).
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview",
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit",
  "GET:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template",
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report",
]);
/*
 * Phase 18 (D-09, D-25; 18-10; docs/contract-gaps/phase-18-saved-views.md "Operations, Grants and Ownership"): the saved
 * views, a human Security Analyst's own, which refuse automation in their own words (function.saved_views.manage_api).
 */
const SAVED_VIEW_OPERATIONS: ReadonlySet<string> = new Set([
  "GET:/api/v1/saved_views",
  "POST:/api/v1/saved_views",
  "PATCH:/api/v1/saved_views/{viewId}",
  "DELETE:/api/v1/saved_views/{viewId}",
]);
/* Phase 13 (G-1, D-30): the request assignment operations, which refuse automation in their own words. */
const REQUEST_ASSIGNMENT_OPERATIONS: ReadonlySet<string> = new Set(Object.values(CSRM_REQUEST_ASSIGNMENT_OPERATIONS));
/* Phase 12 (D-24, D-25, D-32): starting, following and retrying a draft, reading an AI run and deciding on its proposals. */
const AI_ASSISTANCE_OPERATIONS: ReadonlySet<string> = new Set([
  "POST:/api/v1/questionnaires/{questionnaireId}/generate_assessment",
  "GET:/api/v1/assessment_draft_jobs/{jobId}",
  "POST:/api/v1/assessment_draft_jobs/{jobId}/retry",
  "GET:/api/v1/ai_runs/{runId}",
  "POST:/api/v1/risk_assessments/{assessmentId}/ai_proposal_decisions",
]);

/*
 * Phase 15 (D-31, W-9): asking the AI about a questionnaire and deciding its proposals is human analyst work, refused to
 * automation in its own sentence.
 */
const QUESTIONNAIRE_AI_OPERATIONS: ReadonlySet<string> = new Set([
  "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
  "GET:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
  "POST:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}/rewrite",
  "GET:/api/v1/questionnaire_proposal_jobs/{jobId}",
  "POST:/api/v1/questionnaire_proposal_jobs/{jobId}/retry",
  "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposal_decisions",
]);

/*
 * Phase 16 (D-43): withdrawing a Risk, reinstating it and reading its history are human analyst work. The catalogue
 * grants them to role.security_analyst alone through API-only Functions, and this set refuses automation again, in its
 * own sentence. Listed as literals, each with the handler it guards.
 */
const RISK_CURATION_OPERATIONS: ReadonlySet<string> = new Set([
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_withdrawals",
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_reinstatements",
  "GET:/api/v1/risks/{riskId}/history",
]);

/*
 * Phase 16 (D-26, D-41, D-43; G-3): asking the AI to suggest more risks or rewrite one, following and retrying a risk
 * proposal job and reading an assessment's AI proposals are human analyst work, so every run names an accountable analyst. The catalogue grants them
 * to role.security_analyst alone through API-only Functions, and this set refuses automation again, in its own sentence.
 * Listed as literals, each with the handler it guards.
 */
const RISK_AI_PROPOSAL_OPERATIONS: ReadonlySet<string> = new Set([
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_suggestions",
  "POST:/api/v1/risks/{riskId}/rewrite",
  "GET:/api/v1/risk_proposal_jobs/{jobId}",
  "POST:/api/v1/risk_proposal_jobs/{jobId}/retry",
  "GET:/api/v1/risk_assessments/{assessmentId}/ai_proposals",
  // Phase 17 (D-46; plan 17-14): "Reassess residual risk" is the same human analyst work, refused to automation in this sentence.
  "POST:/api/v1/risk_assessments/{assessmentId}/residual_reassessments",
]);

/*
 * Phase 19 (D-13): the analyst exports are human analyst work only. The catalogue grants each to role.security_analyst
 * alone through a human-only API Function, and HUMAN_ANALYST_ONLY_OPERATIONS (which spreads this set) refuses automation
 * again; the human-only refusal words each in the exports' own words (BE2-06). Listed as literals, each with the handler
 * it guards; SERVICE_IDENTITY_REFUSED_OPERATIONS below refuses the service identity on every export as well.
 */
export const HUMAN_ONLY_EXPORT_OPERATIONS: ReadonlySet<string> = new Set([
  "GET:/api/v1/risks/export?format={format}",
  // 19-07: the review queue's export (exportReviewRequests), with the queue read it discloses.
  "GET:/api/v1/assessment_requests/export",
  // 19-08: the questionnaire review list's export (exportQuestionnaires), with the review list read it discloses.
  "GET:/api/v1/questionnaires/export",
  // 19-08: the alert list's export (exportAlerts), with the alert read and the insight scope's underlying reads. It is
  // outside ANALYST_INSIGHT_OPERATIONS, so it refuses in the exports' words, not the insights'.
  "GET:/api/v1/alerts/export",
  // 19-09: the reserved report export (reports.export), with the report read and the insight scope's underlying reads.
  // Outside ANALYST_INSIGHT_OPERATIONS as well, so it refuses in the exports' words.
  "POST:/api/v1/reports/{reportKey}/export",
  // 19-10: the analyst Risk assessments list's export (exportAssessments), with the list read it discloses.
  "GET:/api/v1/risk_assessments/export",
  // 22-04 (D-02, D-06): 19-14's four reference-list exports left this set. The human Security Analyst and the Admin read
  // them through the Administration read scope, and SERVICE_IDENTITY_REFUSED_OPERATIONS still refuses the service identity.
  // Phase 18 (18-09; D-24, D-25): the risk table's current view (exportRiskTable), granted to role.security_analyst alone
  // (function.risk_table.export_api), with the analyst assessment read as its underlying read.
  "POST:/api/v1/risk_assessments/{assessmentId}/risks/export",
]);

/*
 * Operations no automation identity may reach, whatever the catalogue says: the
 * assessment release, the five questionnaire governance operations, the read of a
 * request's current generation jobs and the five analyst insight operations. An
 * identity holding an analyst-shaped role name is
 * denied each of them unless the grant comes from the human Security Analyst role.
 *
 * For the assessment release this set is the refusal itself. Its FunctionAPI
 * belongs to the Risk Assessment Details Function
 * (`function.risk_assessments.risk_assessment_details`), which the catalogue grants
 * to `role.security_analyst_agent` as well as to `role.security_analyst`. The
 * service agent's role therefore carries the release grant, and only this guard
 * keeps AI-assisted automation from becoming a releasing authority (the
 * authorization matrix's release row refuses the seeded agent).
 *
 * The catalogue grants the other eleven to `role.security_analyst` only, so for them
 * the set is a second, independent refusal: a later catalogue edit that
 * accidentally widened one of those Functions still could not reach automation.
 * The five questionnaire governance URLs are listed as literals so the guard is in
 * place from the moment each handler is mounted. The read of a request's current
 * generation jobs (Phase 10 D-25) is listed the same way: every human analyst
 * may see what is generating on a request, and no automation identity may. The
 * analyst insight operations (D-07) summarise workload across every record in the analyst's scope, so they
 * are human analyst work only, and the guard is in place before any insight
 * handler is mounted. Phase 12 (D-32, G-3): every AI run needs an accountable human initiator, so starting,
 * following and retrying a draft are human analyst work only, as is reading what any AI run used (D-25).
 * Phase 13 (G-1, D-30): a request's accountable analyst is a human, so changing who holds a request is human
 * analyst work only; the catalogue grants it to `role.security_analyst` alone, and this set refuses automation again.
 * Reading who may hold a request (D-06) names people, so it is human analyst work only as well. Marking a request
 * note as changing the AI inputs (D-26, D-30) chooses what free text reaches the AI provider, so it is a human
 * analyst's decision only: the catalogue grants it to `role.security_analyst` alone, and this set refuses
 * automation again. The literal is listed with the handler it guards, so it is guarded the moment it is served.
 * Phase 14 (D-30, D-31, D-38, G-3): including a request attachment's text in the AI inputs, and reading that text,
 * choose what file content reaches the AI provider, so they are a human analyst's alone: the catalogue grants them to
 * `role.security_analyst` alone, and this set refuses automation again. Both are listed as literals, as the note mark is.
 */
/*
 * Phase 17 (D-09, D-12, D-64; 17-PLAN-CHECK decision 5, W3): opening and closing a response round, granted to
 * role.security_analyst alone (function.response_rounds.manage_api) and refused to automation here again, in their own
 * sentence; deciding the responses (17-13; function.response_rounds.decide_api) joins them. Listed as literals, each with
 * the handler it guards.
 */
export const RESPONSE_ROUND_CONTROL_OPERATIONS: ReadonlySet<string> = new Set([
  // 17-09: release for response (openResponseRound).
  "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds",
  // 17-09: close round {n} (closeResponseRound).
  "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close",
  // 17-13: the decisions on the submitted responses (decideResponseItems).
  "POST:/api/v1/risk_assessments/{assessmentId}/response_decisions",
]);

/*
 * Phase 17 (D-32, D-36, D-37; 17-PLAN-CHECK decision 5, W3): a participant's own response (read, save and submit) and
 * the rounds read, granted through the Requestor birthright (and the rounds read to role.security_analyst as well): a
 * response is a human act, so SERVICE_IDENTITY_REFUSED_OPERATIONS spreads this set and the service identity is refused
 * every member whatever it holds, in the responses' own sentence. Listed as literals, each with the handler it guards.
 */
export const RESPONSE_READ_OPERATIONS: ReadonlySet<string> = new Set([
  // 17-11: every round with its submitted responses, for analysts and participants (listResponseRounds).
  "GET:/api/v1/risk_assessments/{assessmentId}/response_rounds",
  // 17-11: the caller's own response in the open or latest round (getMyResponse).
  "GET:/api/v1/risk_assessments/{assessmentId}/my_response",
  // 17-11: autosave of the caller's own draft (saveMyResponse).
  "PUT:/api/v1/risk_assessments/{assessmentId}/my_response",
  // 17-11: submission of the caller's own response (submitMyResponse).
  "POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit",
]);

/*
 * Phase 17.1 (D-02, D-05, D-59; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "Operations, Functions,
 * Reasons and Bounds"; 17.1-PLAN-CHECK new decision 15): the explicit review, its Undo and peer approval, granted to
 * role.security_analyst alone (function.assessment_review.review_api and
 * function.assessment_review.peer_approval_api) and refused to automation here again, in their own sentence. Listed as
 * literals, each with the handler it guards.
 */
export const ASSESSMENT_REVIEW_OPERATIONS: ReadonlySet<string> = new Set([
  // 17.1-05: "Mark reviewed" (markReviewed).
  "POST:/api/v1/risk_assessments/{assessmentId}/review",
  // 17.1-05: its Undo (undoReview).
  "POST:/api/v1/risk_assessments/{assessmentId}/review/undo",
  // 17.1-05: the eligible-colleague read (listPeerApprovers).
  "GET:/api/v1/risk_assessments/{assessmentId}/peer_approvers",
  // 17.1-05: asking a named colleague (setPeerApprover).
  "PUT:/api/v1/risk_assessments/{assessmentId}/peer_approver",
  // 17.1-05: the named colleague's approval (approveAsPeer).
  "POST:/api/v1/risk_assessments/{assessmentId}/peer_approval",
]);

/*
 * Phase 17.1 (D-19 to D-25, D-59; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md "Operations,
 * Functions, Reasons and Bounds"; 17.1-PLAN-CHECK new decision 15): submitting the final assessment and recalling its
 * acceptance round, granted to role.security_analyst alone (function.acceptance_rounds.manage_api) and refused to
 * automation here again, in their own sentence. Listed as literals, each with the handler it guards.
 */
export const ACCEPTANCE_ROUND_OPERATIONS: ReadonlySet<string> = new Set([
  // 17.1-07: "Submit final assessment", opening acceptance round n (submitFinalAssessment).
  "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
  // 17.1-07: "Recall round {n}", closing the open acceptance round with a reason (recallAcceptanceRound).
  "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall",
]);

/*
 * Phase 22 (22-14; G-20; D-02, D-03 group 8, D-22; docs/contract-gaps/phase-22-manual-start.md): starting a
 * questionnaire or an assessment draft without AI, granted to role.security_analyst alone
 * (function.generation.manual_start_api) and refused to automation in its own sentence. Listed as literals, each with the
 * handler it guards.
 */
export const MANUAL_START_OPERATIONS: ReadonlySet<string> = new Set([
  // 22-14 Task 1: "Start without AI" on a submitted request (startQuestionnaireWithoutAi).
  "POST:/api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai",
  // 22-14 Task 2: "Start without AI" on submitted answers (startAssessmentWithoutAi).
  "POST:/api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai",
]);

export const HUMAN_ANALYST_ONLY_OPERATIONS: ReadonlySet<string> = new Set([
  ...AI_ASSISTANCE_OPERATIONS,
  ...QUESTIONNAIRE_AI_OPERATIONS,
  ...RISK_CURATION_OPERATIONS,
  ...RISK_AI_PROPOSAL_OPERATIONS,
  RELEASE_ASSESSMENT_OPERATION,
  "POST:/api/v1/questionnaires/{questionnaireId}/release",
  "POST:/api/v1/questionnaires/{questionnaireId}/return_to_review",
  "POST:/api/v1/questionnaires/{questionnaireId}/questions",
  "PATCH:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
  "DELETE:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
  "GET:/api/v1/assessment_requests/{requestId}/generation_jobs",
  "PUT:/api/v1/assessment_requests/{requestId}/assignee",
  "GET:/api/v1/assessment_requests/{requestId}/assignable_analysts",
  "PUT:/api/v1/assessment_requests/{requestId}/notes/{noteId}/ai_input",
  "PUT:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_input",
  "GET:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_text",
  // Phase 19 (D-13): the human-only analyst exports (HUMAN_ONLY_EXPORT_OPERATIONS above).
  ...HUMAN_ONLY_EXPORT_OPERATIONS,
  ...ANALYST_INSIGHT_OPERATIONS,
  // Phase 17 (D-17, D-64; 17-PLAN-CHECK decision 5): risk owner nomination (nominateRiskOwners), granted to
  // role.security_analyst alone and refused to automation here again, in its own sentence.
  "PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners",
  // Phase 17 (D-09, D-12, D-64): response round control (RESPONSE_ROUND_CONTROL_OPERATIONS above).
  ...RESPONSE_ROUND_CONTROL_OPERATIONS,
  // Phase 17.1 (D-05, D-59): the explicit review and peer approval (ASSESSMENT_REVIEW_OPERATIONS above).
  ...ASSESSMENT_REVIEW_OPERATIONS,
  // Phase 17.1 (D-15, D-59; 17.1-06; new decision 15): executive approver naming (setExecutiveApprovers), granted to
  // role.security_analyst alone (function.risk_owners.executive_approvers_api) and refused to automation here again,
  // in its own sentence.
  "PUT:/api/v1/risk_assessments/{assessmentId}/executive_approvers",
  // Phase 17.1 (D-19 to D-25, D-59; 17.1-07): the acceptance rounds (ACCEPTANCE_ROUND_OPERATIONS above).
  ...ACCEPTANCE_ROUND_OPERATIONS,
  // Phase 17.2 (D-08, D-20; 17.2-04): answering a contest point (answerContestPoint), granted to role.security_analyst
  // alone (function.contest_points.answer_api) and refused to automation here again, in its own sentence.
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers",
  // Phase 18 (D-13, D-25; 18-07): the risk table's bulk save (saveRiskChanges), granted to role.security_analyst alone
  // (function.risk_table.changes_api) and refused to automation here again, in its own sentence; 18-09 (D-23): the
  // import's four operations (function.risk_table.import_api) with it.
  ...RISK_TABLE_OPERATIONS,
  // Phase 18 (D-09, D-25; 18-10): the saved views (SAVED_VIEW_OPERATIONS above), granted to role.security_analyst alone
  // (function.saved_views.manage_api) and refused to automation here again, in their own sentence.
  ...SAVED_VIEW_OPERATIONS,
  // Phase 20 (D-14 to D-16; 20-08): the post-release analyst acts (function.risk_register.post_release_api).
  "POST:/api/v1/risks/{riskId}/close",
  "POST:/api/v1/risks/{riskId}/reopen",
  "POST:/api/v1/risks/{riskId}/residual_reviews",
  "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
  // 22-04 (D-02, D-06): Phase 20's four Used in reads (20-12) left this set. The human Security Analyst and the Admin
  // read them through the Administration read scope, and SERVICE_IDENTITY_REFUSED_OPERATIONS still refuses the service
  // identity.
  // Phase 21 (21-12; D-02, D-25): the register's heat map (function.risk_register.heat_map_api), refused to automation in
  // the register's own sentence.
  "GET:/api/v1/risk_heat_map",
  // Phase 22 (22-14; D-02, D-22): the two starts without AI (MANUAL_START_OPERATIONS above), human analyst work, refused
  // to automation in their own sentence; SERVICE_IDENTITY_REFUSED_OPERATIONS keeps them too.
  ...MANUAL_START_OPERATIONS,
]);

/* Phase 17.2 (17.2-04): answering a contest point, which refuses automation in its own sentence. */
const CONTEST_POINT_ANSWER_OPERATION = "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers";

/* Phase 17 (17-PLAN-CHECK decision 5): risk owner nomination, which refuses automation in its own sentence. */
const RISK_OWNER_NOMINATION_OPERATION = CSRM_RESPONSE_OPERATIONS.nominateRiskOwners;

/* Phase 17.1 (17.1-06; new decision 15): executive approver naming, which refuses automation in its own sentence. */
const EXECUTIVE_APPROVER_NAMING_OPERATION = "PUT:/api/v1/risk_assessments/{assessmentId}/executive_approvers";

/*
 * Phase 17.1 (D-02, D-59; record 2's "Operations, Functions, Reasons and Bounds"; 17.1-PLAN-CHECK new decision 15): the
 * risk acceptance operations granted through the Requestor birthright (and the analyst role), every person's and never
 * the service identity's: SERVICE_IDENTITY_REFUSED_OPERATIONS spreads this set, refused in their own sentence. 17.1-08
 * added the decision operation. Listed as literals, each with the handler it guards.
 */
export const RISK_ACCEPTANCE_SERVICE_REFUSED_OPERATIONS: ReadonlySet<string> = new Set([
  // 17.1-07: every acceptance round and decision row, for analysts and participants (listAcceptanceRounds).
  "GET:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
  // 17.1-08: each named decider's decisions, never the service identity's, whatever it holds (recordRiskDecisions).
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_decisions",
]);

/*
 * Phase 17.2 (D-02, D-20; docs/contract-gaps/phase-17.2-contest-points.md "Operations, Functions, Reasons and Bounds"):
 * the contest point operations of function.contest_points.read_api and function.contest_points.raise_api, granted
 * through the Requestor birthright (and the read to the analyst role), every person's and never the service identity's
 * (G-3: automation needs no first-line challenge text): SERVICE_IDENTITY_REFUSED_OPERATIONS spreads this set, refused in
 * its own sentence. Listed as literals, each with the handler it guards.
 */
export const CONTEST_POINT_SERVICE_REFUSED_OPERATIONS: ReadonlySet<string> = new Set([
  // 17.2-04: raising a point in the open acceptance round (raiseContestPoint).
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points",
  // 17.2-04: the points list (listContestPoints), one point with its thread (getContestPoint) and a reply
  // (replyToContestPoint).
  "GET:/api/v1/risk_assessments/{assessmentId}/contest_points",
  "GET:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies",
  // 17.2-04: the raiser's resolve (resolveContestPoint), withdraw (withdrawContestPoint) and undo (undoContestPointAct).
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo",
  // 17.2-05: a risk owner's or executive approver's send back of the open acceptance round (returnAcceptanceRound).
  "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return",
]);

/*
 * Phase 22 (22-04; D-02, D-06; G-B5; record 1, "The operation sets"): the 24 reference data writes, moved from the eight
 * Administration Functions into the four Admin-only manage Functions (function.administration.<kind>_manage_api, .api.01
 * to .api.06), each kind's six in that order: create, import, import preview, import template, import error report and
 * update. Only the Admin role grants them (requireAdminScope). Listed as served literals, each with the handler it guards.
 */
export const REFERENCE_DATA_MANAGE_OPERATIONS: ReadonlySet<string> = new Set([
  // createRiskType, importRiskTypes, previewRiskTypesImport, downloadRiskTypesImportTemplate,
  // downloadRiskTypesImportErrorReport, updateRiskType.
  "POST:/api/v1/risk_types",
  "POST:/api/v1/risk_types/import",
  "POST:/api/v1/risk_types/import/preview",
  "GET:/api/v1/risk_types/import/template",
  "POST:/api/v1/risk_types/import/error_report",
  "PATCH:/api/v1/risk_types/{riskTypeId}",
  // createControl, importControls, previewControlsImport, downloadControlsImportTemplate,
  // downloadControlsImportErrorReport, updateControl.
  "POST:/api/v1/controls",
  "POST:/api/v1/controls/import",
  "POST:/api/v1/controls/import/preview",
  "GET:/api/v1/controls/import/template",
  "POST:/api/v1/controls/import/error_report",
  "PATCH:/api/v1/controls/{controlId}",
  // createInformationSystem, importInformationSystems, previewInformationSystemsImport,
  // downloadInformationSystemsImportTemplate, downloadInformationSystemsImportErrorReport, updateInformationSystem.
  "POST:/api/v1/information_systems",
  "POST:/api/v1/information_systems/import",
  "POST:/api/v1/information_systems/import/preview",
  "GET:/api/v1/information_systems/import/template",
  "POST:/api/v1/information_systems/import/error_report",
  "PATCH:/api/v1/information_systems/{informationSystemId}",
  // createInformationAsset, importInformationAssets, previewInformationAssetsImport,
  // downloadInformationAssetsImportTemplate, downloadInformationAssetsImportErrorReport, updateInformationAsset.
  "POST:/api/v1/information_assets",
  "POST:/api/v1/information_assets/import",
  "POST:/api/v1/information_assets/import/preview",
  "GET:/api/v1/information_assets/import/template",
  "POST:/api/v1/information_assets/import/error_report",
  "PATCH:/api/v1/information_assets/{informationAssetId}",
]);

/*
 * Phase 22 (22-04; D-02, D-06; record 1): every Admin-only operation, refused to the service identity whatever it holds
 * (SERVICE_IDENTITY_REFUSED_OPERATIONS spreads this set) and reported by /v1/me/access through the Admin role alone. It
 * opens with the reference writes; each later Phase 22 plan appends its own Admin-only literals after that spread, in the
 * commit that serves them, so the set never names an unserved operation.
 */
export const ADMIN_ONLY_OPERATIONS: ReadonlySet<string> = new Set([
  ...REFERENCE_DATA_MANAGE_OPERATIONS,
  // 22-05 (D-02, D-10): the configuration settings, function.configuration.settings_api's three operations
  // (listConfigurationSettings, getConfigurationSetting, updateConfigurationSetting).
  "GET:/api/v1/configuration_settings",
  "GET:/api/v1/configuration_settings/{settingKey}",
  "PUT:/api/v1/configuration_settings/{settingKey}",
  // 22-09 (D-18, D-03 group 3): retiring and reinstating a Risk Type, function.administration.risk_types_manage_api .api.07
  // and .api.08 (retireRiskType, reinstateRiskType); under /api/v1/risk_types, so refused in the reference data words.
  "POST:/api/v1/risk_types/{riskTypeId}/retire",
  "POST:/api/v1/risk_types/{riskTypeId}/reinstate",
  // 22-10 (D-19, D-03 group 2): the division and business unit lists, function.configuration.request_lists_api .api.01,
  // .api.02 and .api.06 (listDivisions, createDivision, createBusinessUnit); outside the four reference collections, so
  // refused in the administration words.
  "GET:/api/v1/divisions",
  "POST:/api/v1/divisions",
  "POST:/api/v1/divisions/{divisionId}/business_units",
  // 22-10 Task 2: .api.03 to .api.05 and .api.07 to .api.09 (updateDivision, retireDivision, reinstateDivision,
  // updateBusinessUnit, retireBusinessUnit, reinstateBusinessUnit), in the same words.
  "PATCH:/api/v1/divisions/{divisionId}",
  "POST:/api/v1/divisions/{divisionId}/retire",
  "POST:/api/v1/divisions/{divisionId}/reinstate",
  "PATCH:/api/v1/business_units/{businessUnitId}",
  "POST:/api/v1/business_units/{businessUnitId}/retire",
  "POST:/api/v1/business_units/{businessUnitId}/reinstate",
  // 22-12 (D-07, D-03 group 5): the role holders read, function.access_review.role_holders_api .api.01 (listRoleHolders);
  // outside the four reference collections, so refused in the administration words.
  "GET:/api/v1/role_holders",
  // 22-12 (D-12, D-03 group 6): the change log read, function.access_review.change_log_api .api.01 (listChanges).
  "GET:/api/v1/configuration_changes",
  // 22-12 (D-07, D-12; decision 12): both access review exports, .api.02 of each access review Function (exportRoleHolders,
  // exportChanges), each with its list as the underlying read.
  "GET:/api/v1/role_holders/export",
  "GET:/api/v1/configuration_changes/export",
  // 22-13 (D-20, D-03 group 7): shared-view governance, function.saved_views.governance_api .api.01 and .api.05
  // (listSharedViews, transferSharedView); outside the four reference collections, so refused in the administration words.
  "GET:/api/v1/shared_views",
  "POST:/api/v1/shared_views/{viewId}/transfer",
  // 22-13 Task 2 (D-20): .api.02 to .api.04 (renameSharedView, unshareSharedView, restoreSharedViewSharing).
  "PATCH:/api/v1/shared_views/{viewId}",
  "POST:/api/v1/shared_views/{viewId}/unshare",
  "POST:/api/v1/shared_views/{viewId}/restore_sharing",
]);

/* The four reference collections: an Admin-only operation under one of them refuses in the reference data sentences. */
const REFERENCE_COLLECTION_PREFIXES = [
  "/api/v1/risk_types",
  "/api/v1/controls",
  "/api/v1/information_systems",
  "/api/v1/information_assets",
] as const;

function isReferenceCollectionOperation(operation: string): boolean {
  const url = operation.slice(operation.indexOf(":") + 1);
  return REFERENCE_COLLECTION_PREFIXES.some((prefix) => url === prefix || url.startsWith(`${prefix}/`) || url.startsWith(`${prefix}?`));
}

/* Phase 22 (22-04): the Admin-only refusal to a person, in the reference data sentence or the generic one. */
function adminOnlyDenialMessage(operation: string): string {
  return isReferenceCollectionOperation(operation)
    ? "CSRM reference data changes require the Admin role."
    : "CSRM administration requires the Admin role.";
}

/*
 * Operations the service identity is refused whatever it holds (Phase 19 D-13; G-1). A caller that is not an eligible
 * person under isEligiblePerson (the holder of the role SECURITY_ANALYST_AGENT_ROLE_NAME names) is denied every member,
 * through any grant: a grant through the Requestor birthright would otherwise admit the service identity to an own-record
 * export, which HUMAN_ANALYST_ONLY_OPERATIONS cannot list without refusing human Requestors. The set is generic: Phase 19
 * adds its 14 export operations, and Phases 19.1 and 17 add their own members, each with its own denial sentence in
 * serviceIdentityDenialMessage. Listed as literals, each with the handler it guards.
 */
export const SERVICE_IDENTITY_REFUSED_OPERATIONS: ReadonlySet<string> = new Set([
  "GET:/api/v1/risks/export?format={format}",
  // 19-07: the review queue's export (exportReviewRequests).
  "GET:/api/v1/assessment_requests/export",
  // 19-07: the caller's own requests (exportMyRequests), granted through the Requestor birthright: not human-only.
  "GET:/api/v1/my_requests/export",
  // 19-08: the questionnaire review list's export (exportQuestionnaires).
  "GET:/api/v1/questionnaires/export",
  // 19-08: the caller's own questionnaires (exportMyQuestionnaires), granted through the Requestor birthright: not human-only.
  "GET:/api/v1/my_questionnaires/export",
  // 19-08: the alert list's export (exportAlerts).
  "GET:/api/v1/alerts/export",
  // 19-09: the reserved report export (reports.export).
  "POST:/api/v1/reports/{reportKey}/export",
  // 19-10: the released risk assessment (exportReleasedAssessment), granted through the Requestor birthright as well as
  // the Security Analyst role: not human-only, because the one record-read check admits its Requestor.
  "GET:/api/v1/risk_assessments/{assessmentId}/export",
  // 19-10: the analyst Risk assessments list's export (exportAssessments).
  "GET:/api/v1/risk_assessments/export",
  // 19-10: the caller's own released assessments (exportMyAssessments), granted through the Requestor birthright: not
  // human-only.
  "GET:/api/v1/my_risk_assessments/export",
  // 19-14: the four reference-list exports (export<Plural>).
  "GET:/api/v1/risk_types/export?format={format}",
  "GET:/api/v1/controls/export?format={format}",
  "GET:/api/v1/information_systems/export?format={format}",
  "GET:/api/v1/information_assets/export?format={format}",
  // Phase 19.1 (D-35, D-36; G-1): the caller's own unread count (notifications.summary), granted through the Requestor
  // birthright and the Security Analyst role: every person's, never the service identity's.
  "GET:/api/v1/notifications/summary",
  // 19.1-04: the caller's own notification list (notifications.list), granted as the summary is.
  "GET:/api/v1/notifications",
  // 19.1-04: the caller's own read marks, by id, all and their Undo (notifications.mark), granted as the summary is.
  "POST:/api/v1/notifications/read",
  // Phase 17 (D-53; G-17): the people search (searchActiveUsers), under the policy operation the route compares, granted
  // through the Requestor birthright and the Security Analyst role: every person's, never the service identity's.
  "GET:/api/v1/users?search={query}",
  // Phase 17 (D-32, D-37): the responses and the rounds read (RESPONSE_READ_OPERATIONS above), every person's, never the
  // service identity's.
  ...RESPONSE_READ_OPERATIONS,
  // Phase 17.1 (D-59; 17.1-07): the risk acceptance operations (RISK_ACCEPTANCE_SERVICE_REFUSED_OPERATIONS above).
  ...RISK_ACCEPTANCE_SERVICE_REFUSED_OPERATIONS,
  // Phase 17.2 (D-20; 17.2-04): the contest point operations (CONTEST_POINT_SERVICE_REFUSED_OPERATIONS above).
  ...CONTEST_POINT_SERVICE_REFUSED_OPERATIONS,
  // Phase 17.2 (D-15, D-19, D-20; 17.2-08): the assessment history (getHistory), granted through the Requestor birthright
  // and the Security Analyst role (function.contest_points.read_api): every person's, never the service identity's.
  "GET:/api/v1/risk_assessments/{assessmentId}/history",
  // Phase 18 (18-09; D-24, D-25): the risk table's current view (exportRiskTable), as every analyst export is.
  "POST:/api/v1/risk_assessments/{assessmentId}/risks/export",
  // Phase 20 (D-02; 20-06): the treatment acts (risk-tracking), granted through the Requestor birthright and the Security
  // Analyst role (function.risk_register.treatment_api): every person's, never the service identity's.
  "PUT:/api/v1/risks/{riskId}/treatment/progress",
  "POST:/api/v1/risks/{riskId}/treatment/notes",
  "POST:/api/v1/risks/{riskId}/treatment/completion",
  "POST:/api/v1/risks/{riskId}/treatment/reopening",
  "PATCH:/api/v1/risks/{riskId}/treatment",
  // Phase 20 (D-02; 20-07): the treatment evidence operations, every person's with a part, never the service identity's.
  "GET:/api/v1/risks/{riskId}/evidence",
  "POST:/api/v1/risks/{riskId}/evidence",
  "GET:/api/v1/risks/{riskId}/evidence/{evidenceId}/content",
  "PUT:/api/v1/risks/{riskId}/evidence/{evidenceId}/removal",
  // Phase 20 (20-08): the analyst acts and the decision review.
  "POST:/api/v1/risks/{riskId}/close",
  "POST:/api/v1/risks/{riskId}/reopen",
  "POST:/api/v1/risks/{riskId}/residual_reviews",
  "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
  "POST:/api/v1/risks/{riskId}/decision_reviews",
  // Phase 20 (20-09): the owner reads, every person's with a part, never the service identity's.
  "GET:/api/v1/my_risks",
  "GET:/api/v1/my_risks/summary",
  "GET:/api/v1/my_risks/export",
  "GET:/api/v1/my_risks/{riskId}",
  "GET:/api/v1/my_risks/{riskId}/history",
  // Phase 20 (20-12): the Used in reads and the request field suggestions, never the service identity's.
  "GET:/api/v1/information_systems/{informationSystemId}/usage",
  "GET:/api/v1/information_assets/{informationAssetId}/usage",
  "GET:/api/v1/controls/{controlId}/usage",
  "GET:/api/v1/risk_types/{riskTypeId}/usage",
  "GET:/api/v1/request_field_suggestions",
  // Phase 21 (21-09; D-25): the records behind a report figure (reports.records), human analyst work, refused in the
  // insights' words; an analyst insight also refuses automation through HUMAN_ANALYST_ONLY_OPERATIONS.
  "GET:/api/v1/reports/{reportKey}/records",
  // Phase 21 (21-12; D-02, D-25): the register's heat map, human analyst work, refused in the register's own sentence.
  "GET:/api/v1/risk_heat_map",
  // Phase 22 (22-04; D-02, D-06): every Admin-only operation (ADMIN_ONLY_OPERATIONS above), refused in its own sentence.
  ...ADMIN_ONLY_OPERATIONS,
  // Phase 22 (22-14; D-02, D-22): the starts without AI (MANUAL_START_OPERATIONS above), refused in their own sentence.
  ...MANUAL_START_OPERATIONS,
]);

/* Phase 17.2 (the approved record's sentence; 17.2-08): the assessment history, which refuses automation in its own sentence. */
const ASSESSMENT_HISTORY_OPERATIONS: ReadonlySet<string> = new Set(["GET:/api/v1/risk_assessments/{assessmentId}/history"]);

/* Phase 19.1 (pilot ruling 1 on lane B B1): the notification operations, which refuse automation in their own sentence. */
const NOTIFICATION_OPERATION_URLS: ReadonlySet<string> = new Set(Object.values(CSRM_NOTIFICATION_OPERATIONS));

/* Phase 17 (D-53; 17-PLAN-CHECK decision 5): the people search, which refuses automation in its own sentence. */
const PEOPLE_SEARCH_OPERATIONS: ReadonlySet<string> = new Set([CSRM_RISK_OPERATIONS.searchActiveUsers]);

/*
 * 20-review BX-03 (BE2-06): Phase 20's non-export families, each refusing automation in its own sentence. A risk's
 * post-release work: the treatment acts, the evidence, the analyst acts, the decision review and the owner reads (the
 * owner list's export stays an export).
 */
const POST_RELEASE_TRACKING_OPERATIONS: ReadonlySet<string> = new Set([
  "PUT:/api/v1/risks/{riskId}/treatment/progress",
  "POST:/api/v1/risks/{riskId}/treatment/notes",
  "POST:/api/v1/risks/{riskId}/treatment/completion",
  "POST:/api/v1/risks/{riskId}/treatment/reopening",
  "PATCH:/api/v1/risks/{riskId}/treatment",
  "GET:/api/v1/risks/{riskId}/evidence",
  "POST:/api/v1/risks/{riskId}/evidence",
  "GET:/api/v1/risks/{riskId}/evidence/{evidenceId}/content",
  "PUT:/api/v1/risks/{riskId}/evidence/{evidenceId}/removal",
  "POST:/api/v1/risks/{riskId}/close",
  "POST:/api/v1/risks/{riskId}/reopen",
  "POST:/api/v1/risks/{riskId}/residual_reviews",
  "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
  "POST:/api/v1/risks/{riskId}/decision_reviews",
  "GET:/api/v1/my_risks",
  "GET:/api/v1/my_risks/summary",
  "GET:/api/v1/my_risks/{riskId}",
  "GET:/api/v1/my_risks/{riskId}/history",
]);

/* 20-review BX-03: the reference records' Used in reads (20-12), in their own sentences, never governance's or the exports'. */
const REFERENCE_USAGE_OPERATIONS: ReadonlySet<string> = new Set([
  "GET:/api/v1/information_systems/{informationSystemId}/usage",
  "GET:/api/v1/information_assets/{informationAssetId}/usage",
  "GET:/api/v1/controls/{controlId}/usage",
  "GET:/api/v1/risk_types/{riskTypeId}/usage",
]);

/* 20-review BX-03: the request field suggestions (20-12), in their own sentence. */
const REQUEST_FIELD_SUGGESTIONS_OPERATION = "GET:/api/v1/request_field_suggestions";

/* Phase 21 (21-12): the register's own sentence, which its scope check and the heat map's three refusals read. */
const RISK_REGISTER_ACCESS_DENIED = "CSRM Risk Register access is denied.";

/**
 * The service identity's refusal on a SERVICE_IDENTITY_REFUSED_OPERATIONS member, in its family's own sentence. Each
 * non-export family adds its branch ahead of the export fallback (Phase 19.1's notifications and Phase 17's people
 * search and responses here), so a refusal never reads as export wording (BE2-06).
 */
function serviceIdentityDenialMessage(operation: string): string {
  if (NOTIFICATION_OPERATION_URLS.has(operation)) return "CSRM notifications are refused to automation identities.";
  if (PEOPLE_SEARCH_OPERATIONS.has(operation)) return "CSRM people search is refused to automation identities.";
  if (RESPONSE_READ_OPERATIONS.has(operation)) return "CSRM responses are refused to automation identities.";
  // Phase 17.1 (record 2's approved sentence; 17.1-07): risk acceptance, never the exports' wording.
  if (RISK_ACCEPTANCE_SERVICE_REFUSED_OPERATIONS.has(operation)) return "CSRM risk acceptance is refused to automation identities.";
  // Phase 17.2 (the approved record's sentence; 17.2-04): contest points, never the exports' wording.
  if (CONTEST_POINT_SERVICE_REFUSED_OPERATIONS.has(operation)) return "CSRM contest points are refused to automation identities.";
  // Phase 17.2 (the approved record's sentence; 17.2-08): the assessment history, never the exports' wording.
  if (ASSESSMENT_HISTORY_OPERATIONS.has(operation)) return "CSRM assessment history is refused to automation identities.";
  // 20-review BX-03: Phase 20's families, never the exports' wording.
  if (POST_RELEASE_TRACKING_OPERATIONS.has(operation)) return "CSRM post-release risk tracking is refused to automation identities.";
  if (REFERENCE_USAGE_OPERATIONS.has(operation)) return "CSRM reference record usage is refused to automation identities.";
  if (operation === REQUEST_FIELD_SUGGESTIONS_OPERATION) return "CSRM request field suggestions are refused to automation identities.";
  // Phase 21 (21-09): an analyst insight in this set refuses in the insights' own words, as HUMAN_ANALYST_ONLY_OPERATIONS
  // refuses the other insights, never the exports'.
  if (ANALYST_INSIGHT_OPERATIONS.has(operation)) return "CSRM analyst insights require a human Security Analyst.";
  // Phase 21 (21-12; BE2-06, BX-03): the register's heat map refuses in the register's own words, never the exports'.
  if (operation === CSRM_RISK_OPERATIONS.heatMap) return RISK_REGISTER_ACCESS_DENIED;
  // Phase 22 (22-04): an Admin-only operation refuses automation in the reference data words under the four reference
  // collections and in the administration words elsewhere, never the exports'.
  if (ADMIN_ONLY_OPERATIONS.has(operation)) {
    return isReferenceCollectionOperation(operation)
      ? "CSRM reference data changes are refused to automation identities."
      : "CSRM administration is refused to automation identities.";
  }
  // Phase 22 (22-14): a start without AI, never the exports' wording.
  if (MANUAL_START_OPERATIONS.has(operation)) return "CSRM starting work without AI is refused to automation identities.";
  return "CSRM exports are refused to automation identities.";
}

/*
 * D-14: an analyst insight must never widen scope. The dashboard, the alerts and
 * the reports disclose facts from the Risk Register, the review queue, the
 * questionnaire review list and the assessment review list, so the human analyst
 * must hold each of those reads as well as the insight operation itself.
 */
const ANALYST_INSIGHT_UNDERLYING_READS = [
  CSRM_RISK_OPERATIONS.listRegister,
  listAnalystReviewRequests,
  CSRM_QUESTIONNAIRE_OPERATIONS.listAll,
  CSRM_ASSESSMENT_OPERATIONS.list,
] as const;

/*
 * Phase 21 (21-09; D-02, D-25; 21-PLAN-CHECK ruling 13): Phase 12's read of what an AI run used. The AI assistance
 * report discloses runs, so its read, its records and its export require this read as well; every other insight learns
 * only whether the viewer holds it (analystInsightRunRead), never needing it.
 */
const AI_RUN_READ_OPERATION: string = CSRM_AI_RUN_OPERATIONS.getRun;
const AI_ASSISTANCE_REPORT_KEY = "ai-assistance";
const RUN_READ_REPORT_OPERATIONS: ReadonlySet<string> = new Set([
  CSRM_ANALYST_INSIGHT_OPERATIONS.getReport,
  CSRM_ANALYST_INSIGHT_OPERATIONS.listReportRecords,
  CSRM_ANALYST_INSIGHT_EXPORT_OPERATIONS.exportReport,
]);

/**
 * The reads an insight operation discloses, which the human Security Analyst must hold besides the operation itself:
 * the four underlying reads (D-14), and for the AI assistance report's read, records and export the run read too. The
 * report key is the route's, never a query value.
 */
export function analystInsightRequiredReads(operation: string, reportKey: unknown): readonly string[] {
  return reportKey === AI_ASSISTANCE_REPORT_KEY && RUN_READ_REPORT_OPERATIONS.has(operation)
    ? [...ANALYST_INSIGHT_UNDERLYING_READS, AI_RUN_READ_OPERATION]
    : [...ANALYST_INSIGHT_UNDERLYING_READS];
}

/** Phase 20 (D-14 to D-16; 20-08): the post-release analyst acts (function.risk_register.post_release_api). */
const POST_RELEASE_REVIEW_OPERATIONS: ReadonlySet<string> = new Set([
  "POST:/api/v1/risks/{riskId}/close",
  "POST:/api/v1/risks/{riskId}/reopen",
  "POST:/api/v1/risks/{riskId}/residual_reviews",
  "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
]);

function humanAnalystDenialMessage(operation: string): string {
  if (operation === RELEASE_ASSESSMENT_OPERATION) return "CSRM assessment release requires a human Security Analyst.";
  // Phase 21 (21-12; BX-03): the register's heat map, never the governance fallback.
  if (operation === CSRM_RISK_OPERATIONS.heatMap) return RISK_REGISTER_ACCESS_DENIED;
  if (ANALYST_INSIGHT_OPERATIONS.has(operation)) return "CSRM analyst insights require a human Security Analyst.";
  // IN-101: the AI operations refuse automation in their own words, not questionnaire governance's.
  if (AI_ASSISTANCE_OPERATIONS.has(operation)) return "CSRM AI assistance requires a human Security Analyst.";
  if (QUESTIONNAIRE_AI_OPERATIONS.has(operation)) return "Asking the AI about a questionnaire or deciding its proposals requires a human Security Analyst.";
  if (RISK_CURATION_OPERATIONS.has(operation)) return "CSRM risk curation is limited to human Security Analysts.";
  if (RISK_AI_PROPOSAL_OPERATIONS.has(operation)) return "CSRM risk AI proposals are limited to human Security Analysts.";
  if (REQUEST_ASSIGNMENT_OPERATIONS.has(operation)) return "CSRM request assignment requires a human Security Analyst.";
  if (operation === NOTE_AI_INPUT_OPERATION) return "Marking a note as changing the AI inputs requires a human Security Analyst.";
  if (ATTACHMENT_AI_OPERATIONS.has(operation)) return "Choosing which attachment text the AI may read requires a human Security Analyst.";
  // Phase 19: a human-only analyst export refuses in the exports' own words. The branch reads the export set, never the
  // service-identity refusal set, so the non-export members Phases 17 and 19.1 add there keep their own wording (BE2-06).
  if (HUMAN_ONLY_EXPORT_OPERATIONS.has(operation)) return "CSRM analyst exports require a human Security Analyst.";
  // Phase 20 (20-08): the post-release analyst acts refuse automation in their own words, never the governance fallback.
  if (POST_RELEASE_REVIEW_OPERATIONS.has(operation)) return "CSRM post-release risk review requires a human Security Analyst.";
  if (operation === RISK_OWNER_NOMINATION_OPERATION) return "CSRM risk owner nomination requires a human Security Analyst.";
  if (RESPONSE_ROUND_CONTROL_OPERATIONS.has(operation)) return "CSRM response rounds require a human Security Analyst.";
  // Phase 17.1 (record 1's approved sentence): the review and peer approval refuse automation in their own words.
  if (ASSESSMENT_REVIEW_OPERATIONS.has(operation)) return "CSRM assessment review requires a human Security Analyst.";
  // Phase 17.1 (record 2's approved sentence; 17.1-06): executive approver naming, never the governance fallback.
  if (operation === EXECUTIVE_APPROVER_NAMING_OPERATION) return "CSRM executive approver naming requires a human Security Analyst.";
  // Phase 17.1 (record 2's approved sentence; 17.1-07): submitting and recalling, never the governance fallback.
  if (ACCEPTANCE_ROUND_OPERATIONS.has(operation)) return "CSRM acceptance rounds require a human Security Analyst.";
  // Phase 17.2 (the approved record's sentence; 17.2-04): answering a contest point, never the governance fallback.
  if (operation === CONTEST_POINT_ANSWER_OPERATION) return "CSRM contest point answers require a human Security Analyst.";
  // Phase 18 (D-25; 18-07): the risk table's operations, never the governance fallback.
  if (RISK_TABLE_OPERATIONS.has(operation)) return "CSRM risk table changes require a human Security Analyst.";
  // Phase 18 (D-09, D-25; 18-10): the saved views, never the governance fallback.
  if (SAVED_VIEW_OPERATIONS.has(operation)) return "CSRM saved views require a human Security Analyst.";
  // Phase 22 (22-14): the starts without AI, never the governance fallback.
  if (MANUAL_START_OPERATIONS.has(operation)) return "CSRM starting work without AI requires a human Security Analyst.";
  return "CSRM questionnaire governance requires a human Security Analyst.";
}

type AuthorizationConfig = {
  application?: "requested";
  operation: string;
  administrationListOperation?: string;
  requireReferenceDataScope?: boolean;
  /*
   * Phase 22 (22-04; D-02, D-06): set on every reference read (list, detail, export, usage), granted through the human
   * Security Analyst or the Admin role.
   */
  requireAdministrationReadScope?: boolean;
  /* Phase 22 (22-04; D-02, D-06): set on every reference write and every Admin-only operation, granted through the Admin role only. */
  requireAdminScope?: boolean;
  requireAnalystRiskRegisterScope?: boolean;
  /** Set on every analyst insight route: the dashboard summary, alerts and reports. */
  requireAnalystInsightScope?: boolean;
  requireAnalystRequestCollectionScope?: boolean;
  requireRequestOwnership?: boolean;
  requireRequestCollectionScope?: boolean;
  requireAssessmentOwnerCollectionScope?: boolean;
  requireQuestionnaireOwnership?: boolean;
  requireQuestionnaireCollectionScope?: boolean;
  /*
   * Set on every Requestor-reachable questionnaire resource route. The decision
   * reads the dedicated release fact directly (D-14); it never parses the
   * governance event log, so a malformed log cannot deny a released record.
   */
  requireQuestionnaireReleasedForRequestor?: boolean;
  /** Set on the analyst review surfaces, which are deliberately not My lists. */
  allowAnalystQuestionnaireReviewScope?: boolean;
  /*
   * Phase 19 (D-13): set on every export route, the list read the export discloses. The caller must hold it through the
   * same grant path that admitted the export (the human Security Analyst role for an analyst export; the explicit or
   * birthright roles otherwise), as the analyst insights require their underlying reads.
   */
  underlyingRead?: string;
  /*
   * BE2-01 (Phase 19 code review): the further reads an export discloses beyond `underlyingRead`, each required the same
   * way. The released-assessment export discloses the detail, the released risks read and each Risk's control
   * implementations read, so it names all three (D-13, D-21).
   */
  additionalUnderlyingReads?: readonly string[];
  /*
   * Phase 19.1 (D-36): set on every notification route. The caller's scope is the resolved IdamBox User alone
   * (`notificationRecipientId`) with the kinds their human Security Analyst role reads (`notificationAnalystKinds`).
   */
  requireNotificationScope?: boolean;
};

export type IdamBoxIdentity = { documentId: string; id?: number };
type FunctionApi = { url?: string };
type FunctionGrant = { name?: string; menuPath?: string | null; functionApis?: FunctionApi[] };
export type RoleGrant = { name?: string; functions?: FunctionGrant[] };
type IdamBoxUser = IdamBoxIdentity & { accountStatus?: string; displayName?: string; roles?: RoleGrant[] };
type AssessmentRequest = { requestor?: IdamBoxIdentity | null };
type Questionnaire = { assessmentRequest?: AssessmentRequest | null; releasedAt?: unknown };
type CollectionScope = "own" | "all";
type AssessmentRequestActor = "requestor" | "analyst";

type AuthorizationContext = {
  forbidden?: (message: string) => unknown;
  params: { id?: string; requestId?: string; questionnaireId?: string; reportKey?: string };
  query?: Record<string, unknown>;
  request?: { query?: Record<string, unknown> };
  state: {
    idamboxUser?: IdamBoxIdentity;
    csrmAuthorization?: {
      assessmentRequestActor?: AssessmentRequestActor;
      assessmentRequestCollectionScope?: CollectionScope;
      assessmentRequestRequestorId?: number;
      assessmentOwnerCollectionScope?: "own";
      assessmentOwnerDocumentId?: string;
      assessmentReviewCollectionScope?: "all";
      riskRegisterCollectionScope?: "all";
      analystInsightScope?: "all";
      /*
       * Phase 21 (21-09; ruling 13): set with analystInsightScope on every insight grant. Whether the viewer holds Phase
       * 12's run read through the human Security Analyst role; the dashboard summary reads it to show its AI figures.
       */
      analystInsightRunRead?: boolean;
      administrationCollectionScope?: "all";
      /* Phase 22 (22-04; D-02): which Administration scope admitted the caller: a reference read or an Admin-only write. */
      administrationAccess?: "read" | "manage";
      referenceDataCollectionScope?: "all";
      questionnaireActor?: AssessmentRequestActor;
      questionnaireCollectionScope?: CollectionScope;
      questionnaireRequestorId?: number;
      /*
       * Phase 13 (T-13-09): facts of the resolved IdamBox User, never of the query. Whether the caller holds the
       * operation through the human Security Analyst role, and the caller's numeric user id for later SQL.
       */
      humanAnalyst?: boolean;
      viewerId?: number;
      /*
       * WR-101 (G-1, D-05): `humanAnalyst`, held by an eligible person (isEligiblePerson: never a holder of the Security
       * Analyst Agent role, whatever else they hold). Only such a caller acts on, or is offered, a request's assignment.
       */
      eligibleHumanAnalyst?: boolean;
      /*
       * WR-102 (D-26, D-30): the caller holds the AI-input mark operation through the human Security Analyst role, the
       * human-analyst-only guard's own test, and is an eligible person. The mark is set or offered on this fact alone,
       * when posting as later, never on the notes grant.
       */
      canMarkNoteAiInputs?: boolean;
      /*
       * Phase 14 (D-28, D-30): the caller holds the attachment AI inclusion through the human Security Analyst role, the
       * human-analyst-only guard's own test, and is an eligible person. A file's AI facts are served, and its inclusion
       * changed or previewed, on this fact alone, never on the attachments grant.
       */
      canUseAttachmentAiInputs?: boolean;
      /*
       * Phase 19.1 (D-36): the resolved IdamBox User's documentId, the only recipient a notification operation reads or
       * marks, and the kinds whose analyst read the caller holds through the human Security Analyst role.
       */
      notificationRecipientId?: string;
      notificationAnalystKinds?: NotificationKind[];
    };
  };
};

type DocumentService = {
  findMany: (params: unknown) => Promise<RoleGrant[]>;
  findOne: (params: unknown) => Promise<IdamBoxUser | AssessmentRequest | null>;
};
export type AuthorizationStrapi = GrantReader & { documents: (uid: string) => DocumentService };
export type EffectiveGrants = {
  registeredSourceService: boolean;
  displayName: string;
  explicitRoles: RoleGrant[];
  requestorRoles: RoleGrant[];
  requestorId: number;
};

function deny(context: AuthorizationContext, message: string): false {
  context.forbidden?.(message);
  return false;
}

function isIdamBoxIdentity(value: unknown): value is IdamBoxIdentity {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string";
}

export function hasOperation(roles: RoleGrant[], operation: string): boolean {
  return roles.some((role) => role.functions?.some((functionGrant) =>
    functionGrant.functionApis?.some((functionApi) => functionApi.url === operation),
  ));
}

function hasExplicitAnalystOperation(roles: RoleGrant[], operation: string): boolean {
  return roles.some((role) =>
    role.name !== undefined && SECURITY_ANALYST_ROLE_NAMES.has(role.name) && hasOperation([role], operation),
  );
}

/**
 * App-scoped grants (ADR 0007, P1-18): the caller's explicit Roles and the birthright Role of `applicationSlug` only,
 * each with only that application's Functions. CSRM's callers pass `csrm` explicitly.
 */
export async function loadEffectiveGrants(
  strapi: AuthorizationStrapi,
  identity: IdamBoxIdentity,
  applicationSlug: string,
): Promise<EffectiveGrants | null> {
  return loadApplicationGrants(strapi, identity, applicationSlug);
}

function setCollectionScope(context: AuthorizationContext, scope: CollectionScope, requestorId?: number): void {
  context.state.csrmAuthorization = {
    ...context.state.csrmAuthorization,
    assessmentRequestCollectionScope: scope,
    ...(requestorId === undefined ? {} : { assessmentRequestRequestorId: requestorId }),
  };
}

function setAssessmentOwnerCollectionScope(context: AuthorizationContext, ownerDocumentId: string): void {
  context.state.csrmAuthorization = {
    ...context.state.csrmAuthorization,
    assessmentOwnerCollectionScope: "own",
    assessmentOwnerDocumentId: ownerDocumentId,
  };
}

/**
 * The authoritative release gate. A generated questionnaire stays analyst-only
 * until an explicit Analyst release writes this dedicated fact, and an absent
 * fact means never released.
 */
function isReleased(questionnaire: Questionnaire): boolean {
  return typeof questionnaire.releasedAt === "string" && questionnaire.releasedAt.length > 0;
}

export function hasHumanAnalystOperation(roles: RoleGrant[], operation: string): boolean {
  return roles.some((role) =>
    role.name === HUMAN_SECURITY_ANALYST_ROLE_NAME && hasOperation([role], operation),
  );
}

/* Phase 22 (22-04; D-02): whether `roles` hold `operation` through the Admin role. */
export function hasAdminOperation(roles: RoleGrant[], operation: string): boolean {
  return roles.some((role) =>
    role.name === ADMIN_ROLE_NAME && hasOperation([role], operation),
  );
}

/*
 * Verifier W-3 (D-21, G-1): whether the resolved IdamBox User (`ctx.state.idamboxUser`) acts on `operation` as a human
 * Security Analyst, decided as the human-analyst-only guard decides it: an active user holding the operation through the
 * human Security Analyst Role. An automation identity holding it only through an analyst-shaped Role (the Security
 * Analyst Agent) is not one. It reads only the user's grants, never the auth mode.
 */
export async function isHumanSecurityAnalyst(strapi: AuthorizationStrapi, identity: unknown, operation: string): Promise<boolean> {
  if (!isIdamBoxIdentity(identity)) return false;
  const grants = await admitEffectiveGrants(strapi, identity, APPLICATION_SLUGS.CSRM);
  return grants !== null && !grants.registeredSourceService && hasHumanAnalystOperation(grants.explicitRoles, operation);
}

/**
 * Phase 20 (20-15; D-25, D-27): the analyst kinds the notification read admits `recipientDocumentId` to, as the policy
 * computes them for a request, so the reminder email's send-time readability is the notification read's own rule.
 */
export async function notificationAnalystKindsFor(strapi: AuthorizationStrapi, recipientDocumentId: string): Promise<NotificationKind[]> {
  const grants = await admitEffectiveGrants(strapi, { documentId: recipientDocumentId } as never, APPLICATION_SLUGS.CSRM);
  if (grants === null || grants.registeredSourceService) return [];
  return notificationAnalystKinds(grants.explicitRoles);
}

/** The notification kinds whose analyst read operation `roles` hold through the human Security Analyst role (D-13). */
function notificationAnalystKinds(roles: RoleGrant[]): NotificationKind[] {
  return NOTIFICATION_KINDS.filter((kind) => {
    const operation = notificationKindSpec(kind)?.analystReadOperation ?? null;
    return operation !== null && hasHumanAnalystOperation(roles, operation);
  });
}

function isCanonicalPickerPaginationQuery(query: Record<string, unknown>): boolean {
  const entries = Object.entries(query);
  if (entries.length === 0) return true;
  const values = new Map(entries);
  if (values.size !== entries.length || [...values.keys()].some((key) => key !== "page" && key !== "pageSize")) return false;
  const page = values.get("page");
  const pageSize = values.get("pageSize");
  if (page !== undefined && (typeof page !== "string" || !/^[1-9]\d*$/.test(page)
    || !Number.isSafeInteger(Number(page)) || Number(page) > 1_000_000)) return false;
  if (pageSize !== undefined && (typeof pageSize !== "string" || ![10, 25, 50, 100].includes(Number(pageSize)))) return false;
  return true;
}

function setAssessmentRequestActor(context: AuthorizationContext, actor: AssessmentRequestActor): void {
  context.state.csrmAuthorization = {
    ...context.state.csrmAuthorization,
    assessmentRequestActor: actor,
  };
}

function setQuestionnaireDecision(
  context: AuthorizationContext,
  actor: AssessmentRequestActor,
  scope?: CollectionScope,
  requestorId?: number,
): void {
  context.state.csrmAuthorization = {
    ...context.state.csrmAuthorization,
    questionnaireActor: actor,
    ...(scope === undefined ? {} : { questionnaireCollectionScope: scope }),
    ...(requestorId === undefined ? {} : { questionnaireRequestorId: requestorId }),
  };
}

function routeOperation(policyContext: AuthorizationContext, config: AuthorizationConfig): string | undefined {
  const requestQuery = policyContext.query ?? policyContext.request?.query ?? {};
  return config.administrationListOperation && !isSelectorQuery(requestQuery)
    ? config.administrationListOperation
    : config.operation;
}

/*
 * The CSRM composite every CSRM route registers (record 10, option A): the generic grant gate for `csrm`, the same
 * function `global::idambox-function-api` runs (client binding, record 5 admission, the operation held through a csrm
 * Role), then CSRM record scope. Route configs, denial sentences and `state.csrmAuthorization` are unchanged.
 */
export default async function csrmAuthorization(
  policyContext: AuthorizationContext,
  config: AuthorizationConfig,
  { strapi }: { strapi: Core.Strapi },
): Promise<boolean> {
  const operation = routeOperation(policyContext, config);
  const requested = config.application === "requested";
  if (requested && operation !== "GET:/api/v1/me/access") return deny(policyContext, "CSRM FunctionAPI access is denied.");
  const application = requested ? requestedAccessApplication(policyContext) : APPLICATION_SLUGS.CSRM;
  const refuse = () => {
    if (requested) throw Object.assign(new Error("CSRM FunctionAPI access is denied."), { status: 403, name: "ForbiddenError", expose: true });
    return deny(policyContext, "CSRM FunctionAPI access is denied.");
  };
  if (application === APPLICATION_SLUGS.IAM) return refuse();
  if (!isIdamBoxIdentity(policyContext.state.idamboxUser) || !operation) return refuse();
  const gate = await evaluateFunctionApiGate(strapi as unknown as GrantReader, policyContext.state as GateState,
    { application, operation });
  if (!gate.ok) return requested ? refuse() : deny(policyContext, gate.message);
  if (application !== APPLICATION_SLUGS.CSRM) return true;
  return applyCsrmRecordScope(policyContext, config, { strapi }, gate.grants);
}

/*
 * CSRM record scope (record 10): everything CSRM decides once the generic gate has admitted the caller with the
 * operation. Ownership, collection scopes, release and closed rules, human-only and service-identity restrictions,
 * underlying reads and eligibility; `global::csrm-record-scope` runs it on its own.
 */
export async function applyCsrmRecordScope(
  policyContext: AuthorizationContext,
  config: AuthorizationConfig,
  { strapi }: { strapi: Core.Strapi },
  grants: EffectiveGrants,
): Promise<boolean> {
  const identity = policyContext.state.idamboxUser;
  const requestQuery = policyContext.query ?? policyContext.request?.query ?? {};
  const operation = routeOperation(policyContext, config);
  if (!isIdamBoxIdentity(identity) || !operation) {
    return deny(policyContext, "CSRM FunctionAPI access is denied.");
  }

  const authorizationStrapi = strapi as unknown as AuthorizationStrapi;
  if (grants.registeredSourceService) {
    return deny(policyContext, "CSRM FunctionAPI access is denied.");
  }

  const explicitAnalystOperation = hasExplicitAnalystOperation(grants.explicitRoles, operation);
  const requestorOperation = hasOperation(grants.requestorRoles, operation);
  const effectiveOperation = explicitAnalystOperation || hasOperation(grants.explicitRoles, operation) || requestorOperation;
  if (!effectiveOperation) {
    return deny(policyContext, "CSRM FunctionAPI access is denied.");
  }
  // Phase 19 (D-13, G-1): the service identity is refused these whatever it holds, its Requestor birthright included.
  // loadEffectiveGrants admits an active user only, so eligibility here turns on the roles held.
  if (SERVICE_IDENTITY_REFUSED_OPERATIONS.has(operation)
    && !isEligiblePerson({ accountStatus: "active", roles: grants.explicitRoles, registeredSourceService: grants.registeredSourceService })) {
    return deny(policyContext, serviceIdentityDenialMessage(operation));
  }
  if (HUMAN_ANALYST_ONLY_OPERATIONS.has(operation)
    && !hasHumanAnalystOperation(grants.explicitRoles, operation)) {
    return deny(policyContext, humanAnalystDenialMessage(operation));
  }
  // Phase 19 (D-13): an export never widens its list. The list read must be held through the path that admitted the
  // export, checked before any scope branch (the register's returns early).
  if (config.underlyingRead !== undefined || config.additionalUnderlyingReads !== undefined) {
    const throughAnalystRole = hasHumanAnalystOperation(grants.explicitRoles, operation);
    const holds = (read: string) => throughAnalystRole
      ? hasHumanAnalystOperation(grants.explicitRoles, read)
      : hasOperation(grants.explicitRoles, read) || hasOperation(grants.requestorRoles, read);
    const reads = [...(config.underlyingRead === undefined ? [] : [config.underlyingRead]), ...(config.additionalUnderlyingReads ?? [])];
    // Phase 21 (21-12): the heat map is a register read, not an export, so its missing list read is the register's refusal.
    if (!reads.every(holds)) return deny(policyContext, operation === CSRM_RISK_OPERATIONS.heatMap ? RISK_REGISTER_ACCESS_DENIED : "CSRM export requires the list read.");
  }

  setAssessmentRequestActor(policyContext, explicitAnalystOperation ? "analyst" : "requestor");
  const humanAnalyst = hasHumanAnalystOperation(grants.explicitRoles, operation);
  // loadEffectiveGrants admits an active user only, so eligibility here turns on the roles held.
  const eligiblePerson = isEligiblePerson({ accountStatus: "active", roles: grants.explicitRoles, registeredSourceService: grants.registeredSourceService });
  policyContext.state.csrmAuthorization = {
    ...policyContext.state.csrmAuthorization,
    humanAnalyst,
    eligibleHumanAnalyst: humanAnalyst && eligiblePerson,
    canMarkNoteAiInputs: eligiblePerson && hasHumanAnalystOperation(grants.explicitRoles, NOTE_AI_INPUT_OPERATION),
    canUseAttachmentAiInputs: eligiblePerson && hasHumanAnalystOperation(grants.explicitRoles, ATTACHMENT_AI_INPUT_OPERATION),
    viewerId: grants.requestorId,
  };

  // Phase 19.1 (D-36): the caller's own notifications only. The recipient is the resolved IdamBox User, never a query or
  // body value, and an analyst part is readable only for the kinds whose analyst read the human Security Analyst role
  // grants (D-13). The service identity never reaches here: the refusal set above refused it.
  if (config.requireNotificationScope) {
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      notificationRecipientId: identity.documentId,
      notificationAnalystKinds: notificationAnalystKinds(grants.explicitRoles),
    };
    return true;
  }

  // A bounded reference-data read (the selector hydration routes) is authorised
  // by its own FunctionAPI grant and nothing wider. The option was declared here
  // from the start but never implemented, so the hydration services asserted a
  // scope no route could grant them.
  if (config.requireReferenceDataScope) {
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      referenceDataCollectionScope: "all",
    };
    return true;
  }

  // Phase 22 (22-04; D-02, D-06): a reference read (or a picker's Administration list query) through the human Security
  // Analyst or the Admin role.
  if (config.requireAdministrationReadScope || (config.administrationListOperation && operation === config.administrationListOperation)) {
    if (!hasHumanAnalystOperation(grants.explicitRoles, operation) && !hasAdminOperation(grants.explicitRoles, operation)) {
      return deny(policyContext, "CSRM reference data requires a human Security Analyst or the Admin role.");
    }
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      administrationCollectionScope: "all",
      administrationAccess: "read",
    };
    return true;
  }

  // Phase 22 (22-04; D-02, D-06): a reference write, and every Admin-only operation, through the Admin role only.
  if (config.requireAdminScope) {
    if (!hasAdminOperation(grants.explicitRoles, operation)) {
      return deny(policyContext, adminOnlyDenialMessage(operation));
    }
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      administrationCollectionScope: "all",
      administrationAccess: "manage",
    };
    return true;
  }

  if (config.administrationListOperation) {
    if (operation === config.operation) {
      policyContext.state.csrmAuthorization = {
        ...policyContext.state.csrmAuthorization,
        referenceDataCollectionScope: "all",
      };
      return true;
    }
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      administrationCollectionScope: "all",
    };
    return true;
  }

  if (config.requireAnalystRiskRegisterScope) {
    if (!hasHumanAnalystOperation(grants.explicitRoles, config.operation)) {
      return deny(policyContext, "CSRM Risk Register access is denied.");
    }
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      riskRegisterCollectionScope: "all",
    };
    return true;
  }

  if (config.requireAnalystInsightScope) {
    // Phase 21 (21-09; ruling 13): the reads this operation discloses for the route's report key, each held through the
    // human Security Analyst role; a missing one is the same message-only denial, with no reason.
    const requiredOperations = [config.operation, ...analystInsightRequiredReads(config.operation, policyContext.params?.reportKey)];
    if (!requiredOperations.every((required) => hasHumanAnalystOperation(grants.explicitRoles, required))) {
      return deny(policyContext, "CSRM analyst insight access is denied.");
    }
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      analystInsightScope: "all",
      analystInsightRunRead: hasHumanAnalystOperation(grants.explicitRoles, AI_RUN_READ_OPERATION),
    };
    return true;
  }

  if (config.requireAnalystRequestCollectionScope) {
    if (!explicitAnalystOperation) {
      return deny(policyContext, "CSRM assessment review access is denied.");
    }
    policyContext.state.csrmAuthorization = {
      ...policyContext.state.csrmAuthorization,
      assessmentReviewCollectionScope: "all",
    };
    return true;
  }

  if (config.requireQuestionnaireCollectionScope) {
    // A My list is owner-scoped for every actor. The analyst review surfaces are
    // separate routes and keep the wider scope their explicit grant carries.
    if (config.allowAnalystQuestionnaireReviewScope && explicitAnalystOperation) {
      setQuestionnaireDecision(policyContext, "analyst", "all");
      return true;
    }
    setQuestionnaireDecision(policyContext, explicitAnalystOperation ? "analyst" : "requestor", "own", grants.requestorId);
    return true;
  }

  if (config.requireQuestionnaireOwnership) {
    setQuestionnaireDecision(policyContext, explicitAnalystOperation ? "analyst" : "requestor");
    const documentId = policyContext.params.questionnaireId;
    if (!documentId) return deny(policyContext, "CSRM questionnaire access is denied.");
    if (explicitAnalystOperation) return true;
    // One read resolves both record-level questions: who owns the questionnaire
    // and whether it has been released. The release fact is selected by name so
    // this decision never depends on the mutable governance log.
    const questionnaire = (await authorizationStrapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({
      documentId,
      populate: { assessmentRequest: { populate: { requestor: true } } },
    })) as Questionnaire | null;
    if (questionnaire?.assessmentRequest?.requestor?.documentId !== identity.documentId) {
      return deny(policyContext, "CSRM questionnaire access is denied.");
    }
    if (config.requireQuestionnaireReleasedForRequestor && !isReleased(questionnaire)) {
      // Ownership is established first. Only answer mutations disclose this recoverable state to their owner.
      if (config.operation === "PATCH:/api/v1/questionnaires/{questionnaireId}/answers" || config.operation === "POST:/api/v1/questionnaires/{questionnaireId}/submit") {
        throw Object.assign(new Error("CSRM questionnaire is not currently answerable."), {
          name: "ConflictError", status: 409, expose: true, details: { reason: "QUESTIONNAIRE_NOT_ANSWERABLE" },
        });
      }
      return deny(policyContext, "CSRM questionnaire access is denied.");
    }
    return true;
  }

  if (config.requireRequestCollectionScope) {
    setCollectionScope(policyContext, "own", grants.requestorId);
    return true;
  }

  if (config.requireAssessmentOwnerCollectionScope) {
    setAssessmentOwnerCollectionScope(policyContext, identity.documentId);
    return true;
  }

  if (!config.requireRequestOwnership) {
    return true;
  }

  const documentId = policyContext.params.id ?? policyContext.params.requestId;
  if (!documentId) {
    return deny(policyContext, "CSRM assessment request access is denied.");
  }
  if (explicitAnalystOperation) {
    return true;
  }

  const assessmentRequestService = authorizationStrapi.documents("api::csrm-assessment-request.csrm-assessment-request");
  const assessmentRequest = (await assessmentRequestService.findOne({
    documentId,
    populate: { requestor: true },
  })) as AssessmentRequest | null;
  if (!assessmentRequest || assessmentRequest.requestor?.documentId !== identity.documentId) {
    return deny(policyContext, "CSRM assessment request access is denied.");
  }
  return true;
}
