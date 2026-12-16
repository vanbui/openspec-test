import { CSRM_ANALYST_INSIGHT_OPERATIONS } from "../../src/api/csrm-analyst-insight/operations";
import type { AdministrationFixtureKind, AuthorizationHttpHarness } from "../helpers/strapi-http-harness";

/*
 * Phase 8 D-16: one row per served operation, keyed by the catalogue URL that
 * docs/references/served-operations.json records for the mounted route, plus one
 * row per plugin route the inventory lists. Each row states the outcome for six
 * callers of the mounted HTTP surface:
 *
 *   owner        Jane, the harness's seeded Requestor, who owns every "owner" record
 *   other        the second Requestor (Maya's counterpart), who owns the "other" records
 *   analyst      Bob, the human Security Analyst
 *   serviceAgent the seeded Security Analyst Agent role holder
 *   noIdentity   a non-human API bearer without a user credential
 *   noToken      no bearer credential
 *
 * Conventions the rows encode: a policy denial is 403; an unauthorised
 * assessment read is 404 by design; a request with no identity is 403 on every
 * application route; a request with no token answers per token family (D-51,
 * observed on the first run and asserted since). Every denial is issued. A
 * success the row does not issue, because it would spend a fixture another row
 * or test depends on, cites a mounted test through `provenBy` for that actor,
 * and the matrix checks that the cited test sends a request as that actor
 * (SR-02, tests/helpers/matrix-provenance.ts). `seeAlso` keeps related proofs
 * for traceability only.
 */

/*
 * Phase 17 (D-66, D-75): `riskOwner` is the seventh caller, a risk owner who is not the Requestor (17-02's persona). On
 * every route it takes the other Requestor's outcome, except the participant reads it is admitted to from the gate on.
 */
export type MatrixActor = "owner" | "other" | "riskOwner" | "analyst" | "serviceAgent" | "noIdentity" | "noToken" | "admin";
export const MATRIX_ACTORS: readonly MatrixActor[] = ["owner", "other", "riskOwner", "analyst", "serviceAgent", "noIdentity", "noToken", "admin"];

export type MatrixFamily =
  | "assessment-requests"
  | "questionnaires"
  | "assessments"
  | "risks"
  | "control-implementations"
  | "administration"
  | "reference-data"
  | "analyst-insights"
  | "current-user"
  | "notifications"
  /* Phase 18 (18-10; D-09): a human Security Analyst's own saved views of a table. */
  | "saved-views"
  /* Phase 22 (22-05; D-02, D-10): the Admin's configuration settings. */
  | "configuration"
  | "identity-provisioning"
  | "plugin";

/**
 * How a served route authenticates the bearer credential, as the inventory's
 * `authStrategies` records it: `["idambox-keycloak"]` restricts the route to
 * the token; `null` leaves Strapi's default content-API strategies in place.
 */
export type TokenFamily = "idambox-keycloak" | "default-strategies";

/**
 * D-51: the status a request without the bearer credential receives, per token family.
 * Recorded from the first matrix run on 2026-09-25 and asserted since: a
 * token-only route has no strategy left to answer and is 401; a default-strategy
 * route falls through to the users-permissions public role, which holds no
 * permission for any CSRM action, and is 403.
 */
export const MISSING_TOKEN_STATUS_BY_FAMILY: Readonly<Record<TokenFamily, number>> = {
  "idambox-keycloak": 401,
  "default-strategies": 403,
};

export function tokenFamilyOf(authStrategies: readonly string[] | null | undefined): TokenFamily {
  return Array.isArray(authStrategies) && authStrategies.length === 1 && authStrategies[0] === "idambox-keycloak"
    ? "idambox-keycloak"
    : "default-strategies";
}

/*
 * The operations no automation identity may reach (csrm-authorization.ts
 * HUMAN_ANALYST_ONLY_OPERATIONS): the assessment release, the five questionnaire
 * governance operations, the read of a request's current generation jobs (Phase
 * 10 D-25), the five analyst insight operations, and Phase 12's draft generation, its
 * job read and retry, the AI run read and the proposal decisions (D-24, D-25, D-32), and Phase 13's assignment,
 * eligible-analyst read and AI-input mark on a request note (G-1, D-06, D-26, D-30), and Phase 14's AI inclusion of a
 * request attachment and its text preview (D-30, D-31, D-38), and Phase 16's risk curation (D-43) and risk AI proposal
 * operations (D-26, D-41, D-43), and Phase 19's analyst exports (D-13), each the policy literal (an export's catalogue
 * URL carries its query; the served and row lookups strip it, as the inventory does). The matrix test
 * checks each literal is still in the policy source and that its row denies the
 * service agent, the owner and the other Requestor.
 */
export const HUMAN_ANALYST_ONLY_OPERATIONS: readonly string[] = [
  "POST:/api/v1/risk_assessments/{assessmentId}/release",
  "POST:/api/v1/questionnaires/{questionnaireId}/release",
  "POST:/api/v1/questionnaires/{questionnaireId}/return_to_review",
  "POST:/api/v1/questionnaires/{questionnaireId}/questions",
  "PATCH:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
  "DELETE:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
  "GET:/api/v1/assessment_requests/{requestId}/generation_jobs",
  "POST:/api/v1/questionnaires/{questionnaireId}/generate_assessment",
  "GET:/api/v1/assessment_draft_jobs/{jobId}",
  "POST:/api/v1/assessment_draft_jobs/{jobId}/retry",
  "GET:/api/v1/ai_runs/{runId}",
  "POST:/api/v1/risk_assessments/{assessmentId}/ai_proposal_decisions",
  // Phase 13 (G-1, D-30): a request's accountable analyst is a human, and only a human assigns one.
  "PUT:/api/v1/assessment_requests/{requestId}/assignee",
  // Phase 13 (D-06, D-07): the eligible-analyst read names people, so only a human analyst reads it.
  "GET:/api/v1/assessment_requests/{requestId}/assignable_analysts",
  // Phase 13 (D-26, D-30, G-1): choosing which notes reach the AI is a human analyst decision, never automation's.
  "PUT:/api/v1/assessment_requests/{requestId}/notes/{noteId}/ai_input",
  // Phase 14 (D-30, D-31, D-38, G-1): choosing which file text reaches the AI, and reading it, is a human analyst's alone.
  "PUT:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_input",
  "GET:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_text",
  // Phase 15 (D-31, D-32): asking the AI about a questionnaire and deciding its proposals is human analyst work.
  "GET:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
  "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
  "POST:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}/rewrite",
  "GET:/api/v1/questionnaire_proposal_jobs/{jobId}",
  "POST:/api/v1/questionnaire_proposal_jobs/{jobId}/retry",
  "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposal_decisions",
  // Phase 16 (D-43): withdrawing a Risk, reinstating it and reading its history are human analyst work.
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_withdrawals",
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_reinstatements",
  "GET:/api/v1/risks/{riskId}/history",
  // Phase 16 (D-26, D-41, D-43; G-3): asking the AI about Risks, following and retrying its jobs and reading its proposals.
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_suggestions",
  "POST:/api/v1/risks/{riskId}/rewrite",
  "GET:/api/v1/risk_proposal_jobs/{jobId}",
  "POST:/api/v1/risk_proposal_jobs/{jobId}/retry",
  "GET:/api/v1/risk_assessments/{assessmentId}/ai_proposals",
  // Phase 19 (D-13): the analyst exports are human analyst work; the register export first (19-05).
  "GET:/api/v1/risks/export?format={format}",
  // 19-07: the review queue's export. The My requests export is the birthright's, so it is not listed here.
  "GET:/api/v1/assessment_requests/export",
  // 19-08: the questionnaire review list's export, and the alert list's, each its own literal: the alert export is not
  // one of the insight operations spread below. The My questionnaires export is the birthright's, so it is not listed.
  "GET:/api/v1/questionnaires/export",
  "GET:/api/v1/alerts/export",
  // 19-09: the reserved report export, its own literal for the same reason as the alert export's.
  "POST:/api/v1/reports/{reportKey}/export",
  // 19-10: the analyst Risk assessments list's export. The released assessment's export and My risk assessments' are
  // reachable through the Requestor's grants (the released row's other is 404), so neither is listed here.
  "GET:/api/v1/risk_assessments/export",
  // 22-04 (D-02, D-06): 19-14's four reference-list exports left this list. The human Security Analyst and the Admin read
  // them through the Administration read scope; SERVICE_IDENTITY_REFUSED_OPERATIONS still refuses the service identity.
  // Phase 17 (D-17, D-64; 17-05): naming the owners of an assessment's Risks is human analyst work.
  "PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners",
  // Phase 17 (D-09, D-12, D-64; 17-09): releasing an assessment for response and closing its round are human analyst work.
  "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds",
  "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close",
  // Phase 17 (D-38, D-64; 17-13): deciding the participants' proposals is human analyst work.
  "POST:/api/v1/risk_assessments/{assessmentId}/response_decisions",
  // Phase 17 (D-46, D-64; 17-14): asking the AI to reassess residual risk is the same human analyst work as Phase 16's.
  "POST:/api/v1/risk_assessments/{assessmentId}/residual_reassessments",
  // Phase 17.1 (D-05, D-59; 17.1-05): marking an assessment reviewed and its Undo are the assigned human analyst's work.
  "POST:/api/v1/risk_assessments/{assessmentId}/review",
  "POST:/api/v1/risk_assessments/{assessmentId}/review/undo",
  // Phase 17.1 (D-11 to D-14, D-59; 17.1-05): the eligible-colleague read, asking a colleague and approving as peer.
  "GET:/api/v1/risk_assessments/{assessmentId}/peer_approvers",
  "PUT:/api/v1/risk_assessments/{assessmentId}/peer_approver",
  "POST:/api/v1/risk_assessments/{assessmentId}/peer_approval",
  // Phase 17.1 (D-15, D-59; 17.1-06): naming the executive approvers of an assessment's Risks in one batch.
  "PUT:/api/v1/risk_assessments/{assessmentId}/executive_approvers",
  // Phase 17.1 (D-19 to D-22, D-59; 17.1-07): submitting the final assessment is the assigned human analyst's work.
  "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
  // Phase 17.1 (D-25, D-59; 17.1-07): recalling an acceptance round is the assigned human analyst's work.
  "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall",
  // Phase 17.2 (D-08, D-20; 17.2-04): answering a contest point is a human Security Analyst's work.
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers",
  // Phase 18 (D-13, D-25; 18-07): saving the risk table's changes in one call is human Security Analyst work.
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_changes",
  // Phase 18 (D-24, D-25; 18-09): exporting the risk table's current view is human Security Analyst work.
  "POST:/api/v1/risk_assessments/{assessmentId}/risks/export",
  // Phase 18 (D-23, D-25; 18-09): importing an assessment's risks or mitigation controls is human Security Analyst work.
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview",
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit",
  "GET:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template",
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report",
  // Phase 18 (D-09, D-25; 18-10): listing, saving, changing and deleting saved views is human Security Analyst work.
  "GET:/api/v1/saved_views",
  "POST:/api/v1/saved_views",
  "PATCH:/api/v1/saved_views/{viewId}",
  "DELETE:/api/v1/saved_views/{viewId}",
  ...Object.values(CSRM_ANALYST_INSIGHT_OPERATIONS),
  // Phase 20 (20-08): the post-release analyst acts.
  "POST:/api/v1/risks/{riskId}/close",
  "POST:/api/v1/risks/{riskId}/reopen",
  "POST:/api/v1/risks/{riskId}/residual_reviews",
  "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
  // 22-04 (D-02, D-06): Phase 20's four Used in reads (20-12) left this list, read through the Administration read scope.
  // Phase 21 (21-12; D-02, D-25): the register's heat map.
  "GET:/api/v1/risk_heat_map",
  // Phase 22 (22-14; D-02, D-22): the two starts without AI (MANUAL_START_OPERATIONS).
  "POST:/api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai",
  "POST:/api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai",
];

/*
 * The operations the service identity is refused whatever it holds (csrm-authorization.ts
 * SERVICE_IDENTITY_REFUSED_OPERATIONS; Phase 19 D-13, G-1): every export, as the policy literal. The matrix test checks
 * each literal is still in the policy source, that it is served and that its row denies the service agent. Phases 19.1
 * and 17 add their members here as they add them to the policy: Phase 19.1's three notification operations, each
 * in the plan task that serves its route.
 */
export const SERVICE_IDENTITY_REFUSED_OPERATIONS: readonly string[] = [
  "GET:/api/v1/risks/export?format={format}",
  // 19-07: the request lists' exports.
  "GET:/api/v1/assessment_requests/export",
  "GET:/api/v1/my_requests/export",
  // 19-08: the questionnaire lists' exports and the alert list's.
  "GET:/api/v1/questionnaires/export",
  "GET:/api/v1/my_questionnaires/export",
  "GET:/api/v1/alerts/export",
  // 19-09: the report export.
  "POST:/api/v1/reports/{reportKey}/export",
  // 19-10: the released risk assessment's export and the two assessment lists' exports.
  "GET:/api/v1/risk_assessments/{assessmentId}/export",
  "GET:/api/v1/risk_assessments/export",
  "GET:/api/v1/my_risk_assessments/export",
  // 19-14: the four reference-list exports.
  "GET:/api/v1/risk_types/export?format={format}",
  "GET:/api/v1/controls/export?format={format}",
  "GET:/api/v1/information_systems/export?format={format}",
  "GET:/api/v1/information_assets/export?format={format}",
  // Phase 19.1 (D-35, D-36; G-1): the notification operations, held through the Requestor birthright.
  "GET:/api/v1/notifications/summary",
  "GET:/api/v1/notifications",
  "POST:/api/v1/notifications/read",
  // Phase 17 (D-53; G-17): the people search, under its policy operation; its row is keyed with the query stripped.
  "GET:/api/v1/users?search={query}",
  // Phase 17 (D-32, D-36, D-37; 17-11): the rounds read and the participant's own response, a human act whatever the
  // service identity holds (RESPONSE_READ_OPERATIONS).
  "GET:/api/v1/risk_assessments/{assessmentId}/response_rounds",
  "GET:/api/v1/risk_assessments/{assessmentId}/my_response",
  "PUT:/api/v1/risk_assessments/{assessmentId}/my_response",
  "POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit",
  // Phase 17.1 (D-22, D-59; 17.1-07): the acceptance read, every person's and never the service identity's
  // (RISK_ACCEPTANCE_SERVICE_REFUSED_OPERATIONS).
  "GET:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
  // Phase 17.1 (D-31, D-59; 17.1-08): the decision operation, every named decider's and never the service identity's.
  "POST:/api/v1/risk_assessments/{assessmentId}/risk_decisions",
  // Phase 17.2 (D-20; 17.2-04): the contest point operations, every person's and never the service identity's
  // (CONTEST_POINT_SERVICE_REFUSED_OPERATIONS).
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points",
  "GET:/api/v1/risk_assessments/{assessmentId}/contest_points",
  "GET:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw",
  "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo",
  // Phase 17.2 (D-11, D-20; 17.2-05): sending an assessment back, every risk owner's and executive approver's and never
  // the service identity's (CONTEST_POINT_SERVICE_REFUSED_OPERATIONS).
  "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return",
  // Phase 17.2 (D-15, D-19, D-20; 17.2-08): the assessment history, every participant's and human Security Analyst's and
  // never the service identity's.
  "GET:/api/v1/risk_assessments/{assessmentId}/history",
  // Phase 18 (D-24, D-25; 18-09): the risk table's current view, as every analyst export is.
  "POST:/api/v1/risk_assessments/{assessmentId}/risks/export",
  // Phase 20 (D-02; 20-06): the treatment acts, every person's with a part and never the service identity's.
  "PUT:/api/v1/risks/{riskId}/treatment/progress",
  "POST:/api/v1/risks/{riskId}/treatment/notes",
  "POST:/api/v1/risks/{riskId}/treatment/completion",
  "POST:/api/v1/risks/{riskId}/treatment/reopening",
  "PATCH:/api/v1/risks/{riskId}/treatment",
  // Phase 20 (D-02; 20-07): the treatment evidence operations.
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
  // Phase 20 (20-09): the owner reads.
  "GET:/api/v1/my_risks",
  "GET:/api/v1/my_risks/summary",
  "GET:/api/v1/my_risks/export",
  "GET:/api/v1/my_risks/{riskId}",
  "GET:/api/v1/my_risks/{riskId}/history",
  // Phase 20 (20-12): the Used in reads and the request field suggestions.
  "GET:/api/v1/information_systems/{informationSystemId}/usage",
  "GET:/api/v1/information_assets/{informationAssetId}/usage",
  "GET:/api/v1/controls/{controlId}/usage",
  "GET:/api/v1/risk_types/{riskTypeId}/usage",
  "GET:/api/v1/request_field_suggestions",
  // Phase 21 (21-09; D-25): the records behind a report figure, in the insights' words.
  "GET:/api/v1/reports/{reportKey}/records",
  // Phase 21 (21-12; D-02, D-25): the register's heat map, in the register's own sentence.
  "GET:/api/v1/risk_heat_map",
  // Phase 22 (22-04; D-02, D-06): the 24 reference data writes (REFERENCE_DATA_MANAGE_OPERATIONS, which opens
  // ADMIN_ONLY_OPERATIONS), each kind's six in its manage Function's order, refused in the reference data words.
  "POST:/api/v1/risk_types",
  "POST:/api/v1/risk_types/import",
  "POST:/api/v1/risk_types/import/preview",
  "GET:/api/v1/risk_types/import/template",
  "POST:/api/v1/risk_types/import/error_report",
  "PATCH:/api/v1/risk_types/{riskTypeId}",
  "POST:/api/v1/controls",
  "POST:/api/v1/controls/import",
  "POST:/api/v1/controls/import/preview",
  "GET:/api/v1/controls/import/template",
  "POST:/api/v1/controls/import/error_report",
  "PATCH:/api/v1/controls/{controlId}",
  "POST:/api/v1/information_systems",
  "POST:/api/v1/information_systems/import",
  "POST:/api/v1/information_systems/import/preview",
  "GET:/api/v1/information_systems/import/template",
  "POST:/api/v1/information_systems/import/error_report",
  "PATCH:/api/v1/information_systems/{informationSystemId}",
  "POST:/api/v1/information_assets",
  "POST:/api/v1/information_assets/import",
  "POST:/api/v1/information_assets/import/preview",
  "GET:/api/v1/information_assets/import/template",
  "POST:/api/v1/information_assets/import/error_report",
  "PATCH:/api/v1/information_assets/{informationAssetId}",
  // Phase 22 (22-05; D-02, D-10): the three configuration settings operations (ADMIN_ONLY_OPERATIONS after the reference
  // writes), refused in the administration words.
  "GET:/api/v1/configuration_settings",
  "GET:/api/v1/configuration_settings/{settingKey}",
  "PUT:/api/v1/configuration_settings/{settingKey}",
  // Phase 22 (22-09; D-18, D-03 group 3): retiring and reinstating a Risk Type (ADMIN_ONLY_OPERATIONS after 22-05's),
  // refused in the reference data words.
  "POST:/api/v1/risk_types/{riskTypeId}/retire",
  "POST:/api/v1/risk_types/{riskTypeId}/reinstate",
  // Phase 22 (22-10; D-19, D-03 group 2): the division and business unit lists (ADMIN_ONLY_OPERATIONS after 22-09's),
  // refused in the administration words.
  "GET:/api/v1/divisions",
  "POST:/api/v1/divisions",
  "POST:/api/v1/divisions/{divisionId}/business_units",
  "PATCH:/api/v1/divisions/{divisionId}",
  "POST:/api/v1/divisions/{divisionId}/retire",
  "POST:/api/v1/divisions/{divisionId}/reinstate",
  "PATCH:/api/v1/business_units/{businessUnitId}",
  "POST:/api/v1/business_units/{businessUnitId}/retire",
  "POST:/api/v1/business_units/{businessUnitId}/reinstate",
  // Phase 22 (22-12; D-07, D-03 group 5): the role holders read (ADMIN_ONLY_OPERATIONS after 22-10's), refused in the
  // administration words.
  "GET:/api/v1/role_holders",
  // Phase 22 (22-12; D-12, D-03 group 6): the change log read, beside it.
  "GET:/api/v1/configuration_changes",
  // Phase 22 (22-12; D-07, D-12; decision 12): both access review exports, refused to automation identities as every export is.
  "GET:/api/v1/role_holders/export",
  "GET:/api/v1/configuration_changes/export",
  // Phase 22 (22-13; D-20, D-03 group 7): the shared-view list and the transfer (ADMIN_ONLY_OPERATIONS after 22-12's),
  // refused in the administration words.
  "GET:/api/v1/shared_views",
  "POST:/api/v1/shared_views/{viewId}/transfer",
  // Phase 22 (22-13 Task 2; D-20): rename, unshare and restore sharing, beside them.
  "PATCH:/api/v1/shared_views/{viewId}",
  "POST:/api/v1/shared_views/{viewId}/unshare",
  "POST:/api/v1/shared_views/{viewId}/restore_sharing",
  // Phase 22 (22-14; D-02, D-22): the two starts without AI (MANUAL_START_OPERATIONS), refused in their own sentence.
  "POST:/api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai",
  "POST:/api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai",
];

/** Seeded titles and values no denial may echo (the alerts-test pattern, widened to every fixture family). */
export const FIXTURE_TITLE_PATTERN =
  /Owner request|Other request|Submitted request|secret draft|Must never leak|Owner draft questionnaire|Owner submitted questionnaire|Other Requestor questionnaire|Governance (unreleased|released|returnable|editable) questionnaire|Assessment release fixture|Mounted aggregate|Administration (update|unchanged)|Matrix notes request|Matrix note on the request|Matrix attachments draft|Participant fixture/;

/** Internals no response may echo. */
export const LEAK_PATTERN = /SQL|stack|database/i;

export type MatrixFixtures = {
  harness: AuthorizationHttpHarness;
  users: AuthorizationHttpHarness["users"];
  requests: AuthorizationHttpHarness["requests"];
  workflow: Awaited<ReturnType<AuthorizationHttpHarness["seedRequestWorkflowFixtures"]>>;
  questionnaires: Awaited<ReturnType<AuthorizationHttpHarness["seedQuestionnaireWorkflowFixtures"]>>;
  governance: Awaited<ReturnType<AuthorizationHttpHarness["seedQuestionnaireGovernanceFixtures"]>>;
  assessments: Awaited<ReturnType<AuthorizationHttpHarness["seedAssessmentWorkflowFixtures"]>>;
  administration: Awaited<ReturnType<AuthorizationHttpHarness["seedAdministrationFixtures"]>>;
  /**
   * IN-204: a draft assessment whose one Risk holds a readable AI record over a run that can take its decisions: the
   * risk statement confirmed, the issue statement still proposed.
   */
  aiDecision: { assessment: string; risk: string; run: string };
  /**
   * WR-203: a submitted request of Jane's holding one real note of hers, so the mark-read and AI-input rows name a note
   * that exists: a caller canUseRequestNotes wrongly admitted would then succeed, and the row's 404 can fail.
   */
  notes: { request: string; note: string };
  /**
   * 14-06 (D-16, D-18): a draft of Jane's of its own, so the attachment rows add to and list a request no other row
   * changes: an upload a guard failed to refuse would be stored and seen. 14-07 (D-23): one clean file on it, with
   * real stored bytes, so a download a guard failed to refuse would send them.
   */
  attachments: { draft: string; attachment: string };
  /**
   * Phase 15 (15-09): Jane's UAT-A-like request with its released, submitted questionnaire, which a human analyst may
   * ask the AI about and read the proposals of.
   */
  questionnaireAi: { request: string; questionnaire: string; optionalQuestion: string };
  /**
   * Phase 16 (16-05): a draft assessment on Jane's request with one active Risk, for the curation rows. A curation a
   * guard failed to refuse would withdraw it and write a history row, and the row's persistence would see both.
   */
  curation: { assessment: string; risk: string };
  /**
   * Phase 16 (16-09): a draft assessment on Jane's request with one active Risk and one failed "Suggest more risks" job,
   * for the risk AI proposal rows. A start, rewrite or retry a guard failed to refuse would queue a job and record a run,
   * and the rows' persistence would see the run and the job's attempt.
   */
  riskAiProposals: { assessment: string; risk: string; failedJob: string };
  /**
   * Phase 19.1 (19.1-04): one notification of Jane's (a note-added on the notes request, in her requestor part), so the
   * mark row names a notification that exists: a caller the recipient scope wrongly admitted would then succeed, and the
   * row's 404 can fail.
   */
  notifications: { owner: string };
  /**
   * Phase 17 (17-07; D-66, D-75): Jane's assessment shared with its participants, round 1 open, with P2 owned by the
   * risk owner (one control implementation) and P3 withdrawn; the participant variants of the three reads use it.
   */
  participant: Awaited<ReturnType<AuthorizationHttpHarness["seedParticipantFixtures"]>>;
  /**
   * Phase 17 review TE-02 (D-26, CONTEXT N5): a released questionnaire with one question on the participant fixture's
   * request, so the questionnaire reads' participant variants name a record that exists.
   */
  participantQuestionnaire: { questionnaire: string; question: string };
  /**
   * Phase 17.1 (17.1-08; D-31, D-68): Jane's request assigned to Bob, its assessment shared with its participants and
   * acceptance round 1 open, with one Moderate Risk awaiting its owner, the risk owner: the decision row's fixture.
   * Phase 17.2 (17.2-04; D-22): and contest point `point`, raised by the risk owner on that Risk's treatment plan, so the
   * contest rows have a subject.
   */
  acceptance: { request: string; assessment: string; risk: string; point: number };
  /**
   * Phase 18 (18-10; D-09): one view of Bob's shared with the analysts, so the change and delete rows name a view that
   * exists: a caller the grant wrongly admitted would then reach it, and the rows' persistence would see the change.
   */
  savedViews: { shared: string };
  /**
   * Phase 20 (20-06; F-W3): a request raised by Jane, released and closed through the acceptance flow, whose Treat risk
   * has Jane as treatment owner and the risk owner persona as risk owner, for the treatment act rows.
   */
  tracking: { assessment: string; risk: string; evidence: string; acceptRisk: string; controlImplementation: string; riskNumbers: readonly string[] };
};

export type MatrixRequest = { path: string; init?: RequestInit };

export type MatrixExpectation = {
  owner: number;
  other: number;
  /** Phase 17 (D-75): the risk owner who is not the Requestor. */
  riskOwner: number;
  analyst: number;
  serviceAgent: number;
  noIdentity: number;
  /**
   * Phase 22 (22-04; D-02, D-05): the Admin, the eighth caller, a human holding the Admin role and the Requestor
   * birthright and no Security Analyst grant. Required, so every row states its outcome.
   */
  admin: number;
  /**
   * A served row leaves this out and takes MISSING_TOKEN_STATUS_BY_FAMILY for
   * the route's token family; a plugin row records what it observed.
   */
  noToken?: number;
};

export type MatrixProbe = {
  /** Builds the request for one actor; a plugin mutation that needs a unique body uses the actor. */
  request: (f: MatrixFixtures, actor: MatrixActor) => MatrixRequest;
  expect: MatrixExpectation;
  /**
   * Per actor, the mounted tests (`<file> › <test title>`) that prove a success this probe does not
   * issue. Every actor the probe allows needs one unless the probe issues its allowed requests, and
   * each cited test must send a request as that actor (SR-02).
   */
  provenBy?: Partial<Record<MatrixActor, readonly string[]>>;
  /** Related mounted proofs kept for traceability; each must exist, and none stands in for a success. */
  seeAlso?: readonly string[];
  /** Issue the requests expected to succeed as well (a read, or a mutation the row may make). */
  exercisesAllowed?: boolean;
};

export type MatrixVariant = MatrixProbe & {
  /** A second query shape on the same route with its own outcome (the dual picker and Administration routes). */
  label: string;
  /** Strings the actor's response body must not carry on this variant, beside the row's own. */
  mustNotDisclose?: (f: MatrixFixtures, actor: MatrixActor) => readonly string[];
};

export type MatrixRow = MatrixProbe & {
  /** `<METHOD>:<catalogue URL>` for a served operation, or `<METHOD>:<mounted path>` for a plugin route. */
  operation: string;
  family: MatrixFamily;
  /** The records a denial must leave untouched, snapshotted before and after every non-2xx mutation. */
  persistence?: (f: MatrixFixtures) => Promise<unknown[]>;
  /** Strings the actor's response body must not carry, whatever its status. */
  mustNotDisclose?: (f: MatrixFixtures, actor: MatrixActor) => readonly string[];
  /**
   * A count-only "My" summary carries no record identifier for `mustNotDisclose`
   * to find, so its owner scoping is read from `data.total` instead: "none" for an
   * actor who owns no seeded record, "some" for one who does. A "My" list is read
   * the same way from `meta.pagination.total`, beside its `mustNotDisclose`.
   * Checked on every successful response the row issues.
   */
  ownedRecordTotal?: (actor: MatrixActor) => "none" | "some";
  variants?: readonly MatrixVariant[];
  /** A route mounted by a plugin (the inventory's `pluginRoutes`), outside the CSRM policy. */
  plugin?: true;
  /**
   * A route the application unmounts: a plugin route (14-04, D-08), which must be absent from the inventory's
   * `pluginRoutes`, or an application path no router serves (Phase 16 D-16, the Risk deletes), which must be absent from
   * its `served` rows. Every caller gets the unmounted-path answer (strapi-http-hardening.md, "Unmounted paths").
   */
  unmounted?: true;
};

const JSON_HEADERS = { "content-type": "application/json" } as const;

/* Phase 19.1: the mounted notification proofs the notification rows cite. */
/* Phase 17 (17-07): the mounted participant reads the participant variants cite beside their own issued requests. */
const PARTICIPANT_DETAIL_PROOF = "participant-read.integration.test.ts › participants read the whole assessment from the gate on, through the existing detail route, and nobody else does";
const RISK_OWNER_BIRTHRIGHT_PROOF = "participant-read.integration.test.ts › the risk owner holds the Requestor birthright: raises a request of their own and exports their own My lists (D-75)";
/* Phase 17 (17-08): the mounted My list, rating summary and exports for every participant. */
const MY_LIST_PARTICIPATION_PROOF = "participant-read.integration.test.ts › My risk assessments lists every participation with its part, stage and round, and Maya's never holds Jane's assessment (D-28; SC2, SC5)";
const PARTICIPANT_EXPORT_PROOF = "exports.integration.test.ts › released-assessment: every participant exports the released assessment with the Requestor's tables; before release a participant gets 409 and anyone else 404 (D-29)";
const RISK_OWNER_MY_EXPORT_PROOF = "exports.integration.test.ts › my-risk-assessments: the risk owner's export holds exactly their list's rows, with the Stage and Your part columns when chosen (D-28)";
const PARTICIPANT_LIST_PROOF = "participant-read.integration.test.ts › participants list the active Risks with the participant fields, a Risk being prepared masked, and its controls empty";
/*
 * Phase 17 (D-22 to D-27, D-75): a participant reads the shared assessment through the existing reads, from the gate on:
 * Jane and the risk owner as participants, the human analyst by grant; Maya gets the missing record's 404, and so does the
 * service agent, which holds only the birthright since Phase 22 D-09 (22-16). The reads are side-effect free, so the
 * matrix issues every success itself.
 */
const PARTICIPANT_READERS: MatrixExpectation = { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 404, noIdentity: 403, admin: 404 };

const NOTIFICATION_SUMMARY_PROOF = "notifications.integration.test.ts › mounted: each person's GET /api/v1/notifications/summary counts only their own unread notifications, and the service identity is refused (D-03, D-36)";
const NOTIFICATION_LIST_PROOF = "notifications.integration.test.ts › mounted: Jane lists her own notifications newest first, worded and linked, paged, and the unread view totals her unread count (D-03, D-16, D-17)";
const NOTIFICATION_ISOLATION_PROOF = "notifications.integration.test.ts › mounted: Maya lists only her own notifications and never a word of Jane's, and the service identity is refused the list and the mark (D-36; success criterion 4)";
const NOTIFICATION_MARK_PROOF = "notifications.integration.test.ts › mounted: Jane marks her own notification read once and unread again, and any id that is not hers to read refuses the whole call as not found (D-15, D-18, D-19)";

/** The owner's fixture notification's read time: a denied mark must leave it as it was. */
async function notificationReadPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([async () => (await f.harness.getNotifications(f.users.owner))
    .filter((row) => row.documentId === f.notifications.owner)
    .map((row) => row.readAt ?? null)]);
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: JSON_HEADERS, body: JSON.stringify(body) };
}

/** A multipart body with no file: the import routes refuse it after authorization, without a write. */
function emptyMultipart(): RequestInit {
  return { method: "POST", body: new FormData() };
}

const encode = encodeURIComponent;

/** Every identity holds the birthright: only a missing identity is refused. */
function everyIdentity(status: number): MatrixExpectation {
  return { owner: status, other: status, riskOwner: status, analyst: status, serviceAgent: status, noIdentity: 403, admin: status };
}
/** Every person (the three human callers); the service identity is refused whatever it holds (Phase 19.1 G-1). */
function everyPerson(status: number): MatrixExpectation {
  return { owner: status, other: status, riskOwner: status, analyst: status, serviceAgent: 403, noIdentity: 403, admin: status };
}
/** The human Security Analyst alone. */
function humanAnalystOnly(status: number): MatrixExpectation {
  return { owner: 403, other: 403, riskOwner: 403, analyst: status, serviceAgent: 403, noIdentity: 403, admin: 403 };
}
/** Phase 22 (22-04; D-02, D-06): the 16 Administration reads, held by the human Security Analyst and the Admin. */
function humanAnalystOrAdmin(status: number): MatrixExpectation {
  return { owner: 403, other: 403, riskOwner: 403, analyst: status, serviceAgent: 403, noIdentity: 403, admin: status };
}
/** Phase 22 (22-04; D-02, D-06): an Admin-only operation (the 24 Administration writes first), the Admin's alone. */
function adminOnly(status: number): MatrixExpectation {
  return { owner: 403, other: 403, riskOwner: 403, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: status };
}
/** An unmounted path answers every caller alike: 404 for a GET, 405 for a mutation (strapi-http-hardening.md). */
function unmountedRoute(status: 404 | 405): MatrixExpectation {
  return { owner: status, other: status, riskOwner: status, analyst: status, serviceAgent: status, noIdentity: status, noToken: status, admin: status };
}
/** A plugin route sees two callers: everyone carrying the bearer credential, and nobody at all. */
function pluginRoute(tokenHolder: number, anonymous: number): MatrixExpectation {
  return { owner: tokenHolder, other: tokenHolder, riskOwner: tokenHolder, analyst: tokenHolder, serviceAgent: tokenHolder, noIdentity: tokenHolder, noToken: anonymous, admin: tokenHolder };
}
/**
 * Everyone but the owner is refused Jane's record: the owner sees it, the human analyst reads it by grant. Phase 22 D-09
 * (22-16) withdrew the service agent's grants, so the agent, holding only the birthright, is refused as Maya is.
 */
const OWNER_READ_OTHER_DENIED_403: MatrixExpectation = { owner: 200, other: 403, riskOwner: 403, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 403 };
/**
 * Jane's request: the owner and the human analyst reach it. Phase 12 D-33 (R-08-42) withdrew the service
 * agent's request grants, so the agent, holding only the birthright, is refused another's request.
 */
const OWNER_REQUEST_AGENT_DENIED_403: MatrixExpectation = { owner: 200, other: 403, riskOwner: 403, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 403 };
const requestOutsider = (actor: MatrixActor) => outsider(actor) || actor === "serviceAgent";

const notOwner = (actor: MatrixActor) => actor !== "owner";
const outsider = (actor: MatrixActor) => actor === "other" || actor === "riskOwner" || actor === "noIdentity" || actor === "noToken" || actor === "admin";
const notHumanAnalyst = (actor: MatrixActor) => actor !== "analyst";
/* Phase 22 (22-04): everyone but the two readers of the reference data. */
const notReferenceReader = (actor: MatrixActor) => actor !== "analyst" && actor !== "admin";
/*
 * Phase 17 review TE-02 (D-26, CONTEXT N5): on the participant fixture's request the risk owner is a real participant,
 * the named owner of an active Risk of its shared assessment, and still reads nothing of the request: 403 at the request
 * and questionnaire reads and 404 at the notes and attachments, as any other non-Requestor. Only Jane and the analyst
 * may see the request's id or title.
 */
const PARTICIPANT_REQUEST_LABEL = "participant fixture request, the risk owner named on its shared assessment";
const participantRequestSecrets = (f: MatrixFixtures, actor: MatrixActor): readonly string[] => (
  actor === "owner" || actor === "analyst" ? [] : [f.participant.request, "Participant fixture request"]
);
/* The questionnaire reads refuse the service agent since Phase 22 D-09 (OWNER_READ_OTHER_DENIED_403), so it is named with the refused callers. */
const participantQuestionnaireSecrets = (f: MatrixFixtures, actor: MatrixActor): readonly string[] => (
  requestOutsider(actor)
    ? [...participantRequestSecrets(f, actor), f.participantQuestionnaire.questionnaire, f.participantQuestionnaire.question, "Lifecycle questionnaire", "Draft lifecycle answer"]
    : []
);
/**
 * Both Requestors own seeded requests, questionnaires and a released assessment;
 * the analyst and the service agent own none, so an owner-scoped summary must
 * count nothing for them however much their explicit grants reach (D-17).
 */
const ownedByRequestorsOnly = (actor: MatrixActor): "none" | "some" => (actor === "owner" || actor === "other" ? "some" : "none");

const ADMINISTRATION_KINDS: ReadonlyArray<{
  path: string;
  kind: AdministrationFixtureKind;
  fixture: (f: MatrixFixtures) => { update: string; unchanged: string };
  title: string;
  /** 19-14: the three file operations' row keys (the export's catalogue URL with its `?format={format}` stripped). */
  files: { template: string; errorReport: string; exportList: string };
}> = [
  { path: "risk_types", kind: "risk-types", fixture: (f) => f.administration.riskTypes, title: "Administration import unchanged fixture",
    files: { template: "GET:/api/v1/risk_types/import/template", errorReport: "POST:/api/v1/risk_types/import/error_report", exportList: "GET:/api/v1/risk_types/export" } },
  { path: "controls", kind: "controls", fixture: (f) => f.administration.controls, title: "Administration unchanged control",
    files: { template: "GET:/api/v1/controls/import/template", errorReport: "POST:/api/v1/controls/import/error_report", exportList: "GET:/api/v1/controls/export" } },
  { path: "information_systems", kind: "information-systems", fixture: (f) => f.administration.informationSystems, title: "Administration unchanged system",
    files: { template: "GET:/api/v1/information_systems/import/template", errorReport: "POST:/api/v1/information_systems/import/error_report", exportList: "GET:/api/v1/information_systems/export" } },
  { path: "information_assets", kind: "information-assets", fixture: (f) => f.administration.informationAssets, title: "Administration unchanged asset",
    files: { template: "GET:/api/v1/information_assets/import/template", errorReport: "POST:/api/v1/information_assets/import/error_report", exportList: "GET:/api/v1/information_assets/export" } },
];

/* Phase 22 (22-04; D-05): the Admin's Requestor birthright, proven for the Admin over HTTP. */
const ADMIN_BIRTHRIGHT_PROOF = "administration-admin-role.integration.test.ts › the Admin uses the Requestor birthright as any Requestor: raises a draft request of its own and exports its own requests, questionnaires and risk assessments, none of another person's (D-05)";
const ADMINISTRATION_CRUD_PROOF = "administration.integration.test.ts › ADMIN-01 ADMIN-02 ADMIN-03 mounted CRUD is closed, normalized, paginated, and delete-free";
const ADMINISTRATION_IMPORT_PROOF = "administration.integration.test.ts › ADMIN-04 applies five-state imports for every remaining Administration collection";
/* 19-14 (D-31 to D-33): the templates, the error reports and the reference-list exports, proven for the analyst over HTTP. */
const ADMINISTRATION_TEMPLATE_PROOF = "administration.integration.test.ts › CSV-02 D-31 every collection's template carries its import labels and its reserved example row";
const ADMINISTRATION_ERROR_REPORT_PROOF = "administration.integration.test.ts › CSV-02 D-32 the error report at Review is the rejected and similar rows as typed, the header as typed, and an Issues column, with a BOM and no event";
const ADMINISTRATION_ERROR_REPORT_REFUSAL_PROOF = "administration.integration.test.ts › CSV-02 D-32 error report refusals: another person's or collection's token, a different file, both or neither token and a client's issues";
const REFERENCE_EXPORT_PROOF = "exports.integration.test.ts › reference-lists: each reference list exports as a BOM-led CSV with its import columns then its read-only columns, the leading-zero control number as text, and one export.completed line each";
const REFERENCE_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › reference-lists: Jane, the service agent (even when its role is granted the Function), Jane mis-granted the Function, Bob without the list read and no identity are 403 at all four exports, each in its own words, and no token is 401";
const CANONICAL_ADMINISTRATION_QUERY = "?q=&sort=name%3Aasc&page=1&pageSize=25";
const PICKER_PROOF = "authorization.integration.test.ts › single-owner picker routes keep the legacy envelope and deny the pickers and canonical Administration queries to agents";
const SELECTOR_PROOF = "authorization.integration.test.ts › Requestor selector routes return bounded summaries and reject invalid inventory input";
/*
 * The mounted proofs of the successes the matrix does not issue, each cited only for the actors its test
 * sends a request as (SR-02). The last two exist for the actors the older proofs never sent.
 */
const REQUEST_CREATE_PROOF = "authorization.integration.test.ts › mounted POST derives requestor ownership and rejects PATCH";
const REQUEST_UPDATE_PROOF = "authorization.integration.test.ts › mounted canonical PUT persists only owner and exact-grant analyst changes";
const REQUEST_DELETE_PROOF = "authorization.integration.test.ts › mounted DELETE denies an owning Requestor before an exact-grant analyst removes the record";
const REQUEST_REVERT_PROOF = "request-workflow.integration.test.ts › request revert returns only eligible submitted requests to draft with server-owned audit facts";
const REQUEST_ASSIGNMENT_PROOF = "request-assignment.integration.test.ts › a Security Analyst picks up a submitted request and the facts and one log event are recorded (D-05, D-09)";
const REQUEST_ASSIGNABLE_ANALYSTS_PROOF = "request-assignment.integration.test.ts › a Security Analyst lists exactly the analysts who may hold a request, by name only and searchable (D-06)";
const REQUEST_NOTES_EXCHANGE_PROOF = "request-notes.integration.test.ts › the Requestor and a Security Analyst exchange notes on a submitted request, oldest first, each unread only for the other part (D-21, D-24)";
const REQUEST_NOTE_AI_INPUT_PROOF = "request-notes.integration.test.ts › a Security Analyst marks the Requestor's note as changing the AI inputs and undoes it, one logged event per change and none for the same value (D-26)";
const REQUEST_NOTE_AI_INPUT_REFUSAL_PROOF = "request-notes.integration.test.ts › the AI-input mark is refused to the Requestor, the other Requestor, the service agent and a requesting analyst, outside the notes window, for a note from another request and for an open body, with nothing written (D-26, D-07, D-30)";
const REQUEST_NOTES_REFUSAL_PROOF = "request-notes.integration.test.ts › another Requestor, the service agent and anyone naming a missing request get 404 on every notes route with nothing written (D-23)";
/*
 * Phase 13 (D-23): the request's requestor and every human Security Analyst use its notes; everyone else, the other
 * Requestor and the service agent on Jane's request included, gets the refusal a missing record gets (404).
 */
const REQUEST_NOTES_READERS: MatrixExpectation = { owner: 200, other: 404, riskOwner: 404, analyst: 200, serviceAgent: 404, noIdentity: 403, admin: 404 };
/* WR-204: the whole database's note, read-state and orphaned-note counts join each snapshot, so no refused write hides. */
const requestNotesPersistence = (f: MatrixFixtures) => f.harness.snapshot([
  () => f.harness.listRequestNotes(f.workflow.requests.submitted),
  () => f.harness.listRequestNoteReadStates(f.workflow.requests.submitted),
  () => f.harness.countRequestNoteRows(),
  () => f.harness.countOrphanedRequestNotes(),
]);
/* WR-203: the seeded note's request, for the rows that name a note. */
const seededNotePersistence = (f: MatrixFixtures) => f.harness.snapshot([
  () => f.harness.listRequestNotes(f.notes.request),
  () => f.harness.listRequestNoteReadStates(f.notes.request),
  () => f.harness.countRequestNoteRows(),
  () => f.harness.countOrphanedRequestNotes(),
]);
/*
 * Phase 14 (D-18): the readers of a request's attachments are exactly its notes readers; everyone else, the other
 * Requestor and the service agent on Jane's request included, gets the refusal a missing record gets (404).
 */
const REQUEST_ATTACHMENT_UPLOAD_PROOF = "request-attachments.integration.test.ts › Jane adds the data-flow DOCX to her draft and it is stored byte for byte, clean, with one uploaded event and no name in the log (D-05, D-13, D-16, D-37)";
const REQUEST_ATTACHMENT_LIST_PROOF = "request-attachments.integration.test.ts › Jane lists her draft's file with the add facts, Bob sees it without the add, and a legacy request lists none (D-16, D-28)";
const REQUEST_ATTACHMENT_REFUSAL_PROOF = "request-attachments.integration.test.ts › another Requestor, the service agent and anyone naming a missing request get 404 at the list and the upload with nothing written (D-18)";
const REQUEST_ATTACHMENT_DOWNLOAD_PROOF = "request-attachments.integration.test.ts › Bob downloads Jane's data-flow DOCX byte for byte with hardened headers and one downloaded event without its name, and Jane downloads her own (D-23, D-37)";
const REQUEST_ATTACHMENT_DOWNLOAD_REFUSAL_PROOF = "request-attachments.integration.test.ts › the other Requestor, the service agent and an unknown file id get 404 at the download, with no byte of the file (D-18, D-23)";
const REQUEST_ATTACHMENT_REMOVAL_PROOF = "request-attachments.integration.test.ts › Jane removes the data-flow DOCX from her draft and restores it, with who and when on the record and its bytes kept (D-19, D-20, D-37)";
const REQUEST_ATTACHMENT_REMOVAL_REFUSAL_PROOF = "request-attachments.integration.test.ts › the other Requestor, the service agent and a file id from another request get 404 at the removal, and a malformed body is 400, each with nothing written (D-18, D-20)";
/* Phase 14 (D-30, D-31, D-38): the AI inclusion and the preview, granted to the human Security Analyst alone and human-only. */
const REQUEST_ATTACHMENT_AI_INPUT_PROOF = "attachment-ai-input.integration.test.ts › Bob includes the vendor security pack Jane posted with her note, previews exactly what the AI would read, and excludes it again (D-30, D-31, D-33, D-37)";
const REQUEST_ATTACHMENT_AI_INPUT_REFUSAL_PROOF = "attachment-ai-input.integration.test.ts › Jane, the other Requestor and the service agent get 403 at the AI inclusion and the preview, with nothing written and no text served (D-30, D-38)";
/* The whole database's attachment rows, plugin file records and stored files join each snapshot, so no refused write hides. */
const requestAttachmentsPersistence = (f: MatrixFixtures) => f.harness.snapshot([
  () => f.harness.listRequestAttachments(f.attachments.draft),
  () => f.harness.countRequestAttachmentRows(),
  () => f.harness.countUploadFileRecords(),
  () => f.harness.listAttachmentStorageFiles(),
]);
/** A one-file multipart upload, built per actor so each request carries its own body. */
function attachmentUpload(actor: MatrixActor): RequestInit {
  const form = new FormData();
  form.set("file", new File([`Matrix attachment from ${actor}.`], "matrix.txt"));
  return { method: "POST", body: form };
}
const QUESTIONNAIRE_MUTATION_PROOF = "questionnaire-workflow.integration.test.ts › mounted questionnaire mutations enforce ownership, allowlisting, and immutable submitted batches";
const QUESTIONNAIRE_REVERT_PROOF = "questionnaire-workflow.integration.test.ts › questionnaire reversal preserves values, audit facts, and refusal persistence";
const QUESTION_MUTATION_PROOF = "questionnaire-governance.integration.test.ts › mounted analyst question mutations retain deleted evidence and exclude it from active progress";
const DRAFT_GENERATION_PROOF = "assessment-workflow.integration.test.ts › mounted assessment draft generation exposes a bounded analyst-owned lifecycle";
const REQUEST_WRITES_PROOF = "authorization.integration.test.ts › mounted request writes admit every granted actor, the service agent included";
/* T-08-A1: an analyst's or the service agent's create succeeds as the caller's own request, whatever the body names. */
const REQUEST_CREATE_OWNER_BOUND_PROOF = "authorization.integration.test.ts › T-08-A1 mounted create binds an analyst's or the service agent's request to its creator whatever the body names";
const OWN_REQUEST_LISTED_PROOF = "authorization.integration.test.ts › T-08-A1 an analyst's or the service agent's own new request appears in their own My Requests";
/* T-08-A2: an analyst's or the service agent's update succeeds while writing only the published update body. */
const REQUEST_UPDATE_KEEPS_OWNER_PROOF = "authorization.integration.test.ts › T-08-A2 mounted update keeps a request's owner when an analyst names another Requestor";
const REQUEST_UPDATE_PUBLISHED_BODY_PROOF = "authorization.integration.test.ts › T-08-A2 mounted update ignores server-owned facts and honours only the published submission intent from an analyst";

function administrationRows(): MatrixRow[] {
  return ADMINISTRATION_KINDS.flatMap(({ path, kind, fixture, title, files }): MatrixRow[] => [
    {
      operation: `GET:/api/v1/${path}/{${idParameter(path)}}`,
      family: "administration",
      request: (f) => ({ path: `/api/v1/${path}/${encode(fixture(f).unchanged)}` }),
      expect: humanAnalystOrAdmin(200),
      exercisesAllowed: true,
      mustNotDisclose: (f, actor) => (notReferenceReader(actor) ? [fixture(f).unchanged, title] : []),
    },
    {
      operation: `POST:/api/v1/${path}`,
      family: "administration",
      request: (f, actor) => ({ path: `/api/v1/${path}`, init: json("POST", { name: `Matrix ${path} ${actor}` }) }),
      expect: adminOnly(201),
      persistence: (f) => f.harness.snapshot([() => f.harness.countAdministrationRecords(kind)]),
      provenBy: { admin: [ADMINISTRATION_CRUD_PROOF] },
    },
    {
      operation: `PATCH:/api/v1/${path}/{${idParameter(path)}}`,
      family: "administration",
      request: (f) => ({ path: `/api/v1/${path}/${encode(fixture(f).unchanged)}`, init: json("PATCH", { description: "Matrix edit" }) }),
      expect: adminOnly(200),
      persistence: (f) => f.harness.snapshot([() => f.harness.getAdministrationRecord(kind, fixture(f).unchanged)]),
      provenBy: { admin: [ADMINISTRATION_CRUD_PROOF] },
      mustNotDisclose: (f, actor) => (actor === "admin" ? [] : [fixture(f).unchanged, title]),
    },
    {
      operation: `POST:/api/v1/${path}/import/preview`,
      family: "administration",
      request: () => ({ path: `/api/v1/${path}/import/preview`, init: emptyMultipart() }),
      // 22-04: the Admin reaches the handler, which refuses a multipart body carrying no file (400); every other caller is
      // refused before the handler reads the body.
      expect: adminOnly(400),
      persistence: (f) => f.harness.snapshot([() => f.harness.countAdministrationRecords(kind)]),
      seeAlso: [ADMINISTRATION_IMPORT_PROOF],
    },
    {
      operation: `POST:/api/v1/${path}/import`,
      family: "administration",
      request: () => ({ path: `/api/v1/${path}/import`, init: emptyMultipart() }),
      expect: adminOnly(400),
      persistence: (f) => f.harness.snapshot([() => f.harness.countAdministrationRecords(kind)]),
      seeAlso: [ADMINISTRATION_IMPORT_PROOF],
    },
    {
      // 19-14 (D-31): the import template, generated from the import contract; no record and no event, so it is issued.
      operation: files.template,
      family: "administration",
      request: () => ({ path: `/api/v1/${path}/import/template?format=csv` }),
      expect: adminOnly(200),
      exercisesAllowed: true,
      seeAlso: [ADMINISTRATION_TEMPLATE_PROOF],
    },
    {
      // 19-14 (D-32): the error report. From 22-04 it is the Admin's alone. The Admin's report needs a reviewed file and its
      // token, so its 200 is proven by the administration file; every other caller is refused before the body is read.
      operation: files.errorReport,
      family: "administration",
      request: () => ({ path: `/api/v1/${path}/import/error_report`, init: emptyMultipart() }),
      expect: adminOnly(200),
      persistence: (f) => f.harness.snapshot([() => f.harness.countAdministrationRecords(kind)]),
      provenBy: { admin: [ADMINISTRATION_ERROR_REPORT_PROOF] },
      seeAlso: [ADMINISTRATION_ERROR_REPORT_REFUSAL_PROOF],
    },
    {
      // 19-14 (D-04, D-13, D-33): the reference-list export, keyed by its catalogue URL with the query stripped (the
      // policy literal is GET:/api/v1/{segment}/export?format={format}). Human analyst only; the service agent is refused by
      // both refusal sets. The analyst's file, read back, is proven by the export file.
      operation: files.exportList,
      family: "administration",
      request: () => ({ path: `/api/v1/${path}/export?format=csv` }),
      expect: humanAnalystOrAdmin(200),
      provenBy: { analyst: [REFERENCE_EXPORT_PROOF], admin: [REFERENCE_EXPORT_PROOF] },
      seeAlso: [REFERENCE_EXPORT_DENIAL_PROOF],
      mustNotDisclose: (f, actor) => (notReferenceReader(actor) ? [title] : []),
    },
  ]);
}

function idParameter(path: string): string {
  return {
    risk_types: "riskTypeId",
    controls: "controlId",
    information_systems: "informationSystemId",
    information_assets: "informationAssetId",
  }[path] ?? "id";
}

/** The eight users-permissions user routes (D-37 residual surface), probed for the token holder and the anonymous caller. */
function usersPermissionsUserRows(): MatrixRow[] {
  const missingUser = "999999";
  return [
    {
      operation: "GET:/api/users",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/users" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "POST:/api/users",
      family: "plugin",
      plugin: true,
      request: (_f, actor) => ({
        path: "/api/users",
        // The default Authenticated role (id 1) exists in every users-permissions install; without a role the create is a 400.
        init: json("POST", { username: `matrix-user-${actor}`, email: `matrix-user-${actor}@example.test`, password: "Matrix-Passw0rd!", role: 1 }),
      }),
      // The D-37 residual, measured: the full-access token creates a users-permissions account (201) in this
      // throwaway database; the anonymous caller is refused. CSRM holds no such account and INT-02 replaces the surface.
      expect: pluginRoute(201, 403),
      exercisesAllowed: true,
      persistence: (f) => f.harness.snapshot([() => f.harness.countUsersPermissionsUsers()]),
    },
    {
      operation: "GET:/api/users/:id",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/users/${missingUser}` }),
      // The token holder reaches the account read; a missing account is an empty 204 (the D-37 residual).
      expect: pluginRoute(204, 403),
      exercisesAllowed: true,
    },
    {
      operation: "PUT:/api/users/:id",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/users/${missingUser}`, init: json("PUT", { username: "matrix-renamed" }) }),
      expect: pluginRoute(404, 403),
      persistence: (f) => f.harness.snapshot([() => f.harness.countUsersPermissionsUsers()]),
    },
    {
      operation: "DELETE:/api/users/:id",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/users/${missingUser}`, init: { method: "DELETE" } }),
      // The token holder reaches the account delete; a missing account is an empty 204 (the D-37 residual).
      expect: pluginRoute(204, 403),
      exercisesAllowed: true,
      persistence: (f) => f.harness.snapshot([() => f.harness.countUsersPermissionsUsers()]),
    },
    {
      operation: "GET:/api/users/count",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/users/count" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "GET:/api/users/me",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/users/me" }),
      // No caller carries a users-permissions session: the bearer credential and the CSRM identity are not one (401);
      // with no credential at all the public role answers, and it holds no permission for the route (403).
      expect: pluginRoute(401, 403),
    },
  ];
}

/** The users-permissions authentication routes: registration is disabled (D-37) and no account exists to sign in. */
function usersPermissionsAuthRows(): MatrixRow[] {
  const password = "Matrix-Passw0rd!";
  return [
    {
      operation: "GET:/api/auth/:provider/callback",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/github/callback" }),
      // A public route: every caller reaches it and the provider is disabled.
      expect: pluginRoute(400, 400),
    },
    {
      operation: "POST:/api/auth/change-password",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/change-password", init: json("POST", { currentPassword: password, password, passwordConfirmation: password }) }),
      // The token holder reaches the handler, which refuses a caller with no users-permissions session as a 400.
      expect: pluginRoute(400, 403),
    },
    {
      operation: "GET:/api/auth/email-confirmation",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/email-confirmation?confirmation=matrix" }),
      // A public route: every caller reaches it and an unknown confirmation token is refused.
      expect: pluginRoute(400, 400),
    },
    {
      operation: "POST:/api/auth/forgot-password",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/forgot-password", init: json("POST", { email: "nobody@example.test" }) }),
      // A public route answering { ok: true } for any address so accounts cannot be enumerated; no account exists to reset.
      expect: pluginRoute(200, 200),
      exercisesAllowed: true,
    },
    {
      operation: "POST:/api/auth/local",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/local", init: json("POST", { identifier: "nobody@example.test", password }) }),
      // CSRM holds no users-permissions account, so a well-formed login can only be refused.
      expect: pluginRoute(400, 400),
      persistence: (f) => f.harness.snapshot([() => f.harness.countUsersPermissionsUsers()]),
    },
    {
      operation: "POST:/api/auth/local/register",
      family: "plugin",
      plugin: true,
      request: (_f, actor) => ({
        path: "/api/auth/local/register",
        init: json("POST", { username: `matrix-${actor}`, email: `matrix-${actor}@example.test`, password }),
      }),
      // Registration is disabled at every boot (08-03, D-37): a well-formed registration is refused for every caller.
      expect: pluginRoute(400, 400),
      persistence: (f) => f.harness.snapshot([() => f.harness.countUsersPermissionsUsers()]),
    },
    {
      operation: "POST:/api/auth/logout",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/logout", init: { method: "POST" } }),
      expect: pluginRoute(401, 403),
    },
    {
      operation: "POST:/api/auth/refresh",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/refresh", init: json("POST", {}) }),
      // A public route: every caller reaches it and a missing refresh token is refused.
      expect: pluginRoute(400, 400),
    },
    {
      operation: "POST:/api/auth/reset-password",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/reset-password", init: json("POST", { code: "matrix", password, passwordConfirmation: password }) }),
      // A public route: every caller reaches it and an unknown reset code is refused.
      expect: pluginRoute(400, 400),
    },
    {
      operation: "POST:/api/auth/send-email-confirmation",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/send-email-confirmation", init: json("POST", { email: "nobody@example.test" }) }),
      // A public route answering 200 for any address so accounts cannot be enumerated; no account exists to confirm.
      expect: pluginRoute(200, 200),
      exercisesAllowed: true,
    },
    {
      operation: "GET:/api/auth/sessions",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/sessions" }),
      expect: pluginRoute(401, 403),
    },
    {
      operation: "DELETE:/api/auth/sessions/:sessionId",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/auth/sessions/matrix-session", init: { method: "DELETE" } }),
      expect: pluginRoute(401, 403),
    },
    {
      operation: "GET:/api/connect/(.*)",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/connect/github" }),
      // A public route: every caller reaches it and the provider is disabled.
      expect: pluginRoute(400, 400),
    },
  ];
}

/** The users-permissions role and permission routes, mounted under the plugin's own prefix. */
function usersPermissionsRoleRows(): MatrixRow[] {
  const missingRole = "999999";
  return [
    {
      operation: "GET:/api/users-permissions/permissions",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/users-permissions/permissions" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "GET:/api/users-permissions/roles",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/users-permissions/roles" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "POST:/api/users-permissions/roles",
      family: "plugin",
      plugin: true,
      request: (_f, actor) => ({ path: "/api/users-permissions/roles", init: json("POST", { name: `matrix-role-${actor}`, description: "matrix", permissions: {}, users: [] }) }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "GET:/api/users-permissions/roles/:id",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/users-permissions/roles/${missingRole}` }),
      expect: pluginRoute(404, 403),
    },
    {
      operation: "DELETE:/api/users-permissions/roles/:role",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/users-permissions/roles/${missingRole}`, init: { method: "DELETE" } }),
      expect: pluginRoute(404, 403),
    },
    {
      operation: "PUT:/api/users-permissions/roles/:role",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/users-permissions/roles/${missingRole}`, init: json("PUT", { name: "matrix-renamed" }) }),
      expect: pluginRoute(404, 403),
    },
  ];
}

/** D-08: the mounted proof that the upload plugin's content-API routes answer no caller. */
const UPLOAD_UNMOUNTED_PROOF = "http-hardening.integration.test.ts › the upload plugin's content-API routes are unmounted for every caller, the full-access token included";

/**
 * The content-type-builder, email and i18n content-API routes the plugins keep mounted, and the upload plugin's five,
 * which the application unmounts (14-04, D-08): they keep their rows as unmounted-path assertions.
 */
function otherPluginRows(): MatrixRow[] {
  const uploadRecordsUnchanged = (f: MatrixFixtures) => f.harness.snapshot([() => f.harness.countUploadFileRecords()]);
  return [
    {
      operation: "GET:/api/content-type-builder/components",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/content-type-builder/components" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "GET:/api/content-type-builder/components/:uid",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/content-type-builder/components/matrix.unknown" }),
      expect: pluginRoute(404, 403),
    },
    {
      operation: "GET:/api/content-type-builder/content-types",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/content-type-builder/content-types" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "GET:/api/content-type-builder/content-types/:uid",
      family: "plugin",
      plugin: true,
      request: () => ({ path: `/api/content-type-builder/content-types/${encode("api::matrix.unknown")}` }),
      expect: pluginRoute(404, 403),
    },
    {
      operation: "POST:/api/email",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/email", init: json("POST", {}) }),
      // The token holder reaches the email handler; an empty options object makes the sendmail provider throw,
      // which strapi::errors answers with the bare 500 envelope (nothing is sent, nothing leaks).
      expect: pluginRoute(500, 403),
    },
    {
      operation: "GET:/api/i18n/locales",
      family: "plugin",
      plugin: true,
      request: () => ({ path: "/api/i18n/locales" }),
      expect: pluginRoute(200, 403),
      exercisesAllowed: true,
    },
    {
      operation: "POST:/api/upload",
      family: "plugin",
      plugin: true,
      unmounted: true,
      // JSON, so the router answers: global::multipart-boundary refuses a form here with 415 before routing.
      request: () => ({ path: "/api/upload", init: { method: "POST", headers: { "content-type": "application/json" }, body: "{}" } }),
      expect: unmountedRoute(405),
      persistence: uploadRecordsUnchanged,
      seeAlso: [UPLOAD_UNMOUNTED_PROOF],
    },
    {
      operation: "GET:/api/upload/files",
      family: "plugin",
      plugin: true,
      unmounted: true,
      request: () => ({ path: "/api/upload/files" }),
      expect: unmountedRoute(404),
      seeAlso: [UPLOAD_UNMOUNTED_PROOF],
    },
    {
      operation: "DELETE:/api/upload/files/:id",
      family: "plugin",
      plugin: true,
      unmounted: true,
      request: () => ({ path: "/api/upload/files/999999", init: { method: "DELETE" } }),
      expect: unmountedRoute(405),
      persistence: uploadRecordsUnchanged,
      seeAlso: [UPLOAD_UNMOUNTED_PROOF],
    },
    {
      operation: "GET:/api/upload/files/:id",
      family: "plugin",
      plugin: true,
      unmounted: true,
      request: () => ({ path: "/api/upload/files/999999" }),
      expect: unmountedRoute(404),
      seeAlso: [UPLOAD_UNMOUNTED_PROOF],
    },
    {
      operation: "GET:/api/upload/files/page",
      family: "plugin",
      plugin: true,
      unmounted: true,
      request: () => ({ path: "/api/upload/files/page" }),
      expect: unmountedRoute(404),
      seeAlso: [UPLOAD_UNMOUNTED_PROOF],
    },
  ];
}

/* Phase 16 (16-09): the mounted proofs of the risk AI proposal operations, and what a refused one must leave equal. */
const RISK_AI_SUGGEST_PROOF = "risk-proposals.integration.test.ts › Suggest more risks: Bob's start is a recorded job whose run names him, the instruction, the provider and the risks listed, and changes no risk (D-24 to D-27, ASSESS-10 criterion 3)";
const RISK_AI_READ_PROOF = "risk-proposals.integration.test.ts › the proposals read folds the open suggestions with the payment-file risk, a similar flag with its risk number, the run's adjustments and the analyst's actions (D-41)";
const RISK_AI_START_DENIAL_PROOF = "risk-proposals.integration.test.ts › the Requestor, the Secondary Requestor and the service agent get 403 on the start and the read, and OWN_REQUEST refuses Bob on a request he raised; nothing is queued (D-43, G-1)";
const RISK_AI_REWRITE_PROOF = "risk-proposals.integration.test.ts › Rewrite this risk: Bob's focused rewrite is a recorded run whose changes read as fresh units of the risk, with the uncited cause, and openByRisk lists it (D-34 to D-37)";
const RISK_AI_RETRY_PROOF = "risk-proposals.integration.test.ts › the second analyst reads Bob's failed job and retries it as their own new run; a completed job is not retried (409); OWN_REQUEST refuses Bob's rewrite, job read and retry (D-26, Phase 13 D-18)";
const RISK_AI_REWRITE_DENIAL_PROOF = "risk-proposals.integration.test.ts › the Requestor, the Secondary Requestor and the service agent get 403 on the rewrite and the retry, with nothing queued (D-43)";
/* Phase 17 (17-14): the mounted proofs of "Reassess residual risk", on their own fixtures. */
const RESIDUAL_REASSESSMENT_PROOF = "residual-reassessment.integration.test.ts › Bob reassesses one risk's residual risk: a recorded job whose run proposes Rare × Minor (Low) and a rationale citing the accepted planned control, and changes nothing by itself (D-46 to D-49, ASSESS-13 criterion 1)";
const RESIDUAL_REASSESSMENT_DENIAL_PROOF = "residual-reassessment.integration.test.ts › refused with persistence unchanged: Jane, the risk owner and the service identity (403), an over-long instruction (400), a policy refusal, a named owner, an open round, a released assessment (409) and the analyst who raised the request (403 OWN_REQUEST) (D-46, D-47, T-17-42)";
function riskAiPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.getAssessment(f.riskAiProposals.assessment),
    () => f.harness.getRisk(f.riskAiProposals.risk),
    async () => (await f.harness.listAiRunsForAssessment(f.riskAiProposals.assessment)).map((run) => [run.documentId, run.operation, run.status, run.attempt]),
    // The failed job as the human analyst reads it: a retry a guard failed to refuse would move its status and attempt.
    async () => {
      const response = await f.harness.request({ path: `/api/v1/risk_proposal_jobs/${encode(f.riskAiProposals.failedJob)}`, identity: f.harness.identities.analyst });
      const body = (await response.json()) as { data?: { status?: unknown; attempt?: unknown } };
      return [response.status, body.data?.status, body.data?.attempt];
    },
  ]);
}

/* Phase 16 (16-05): the mounted proofs of the curation operations, and what a refused curation must leave equal. */
/* Phase 18 (D-25; F-W7): the mounted proof of a human Security Analyst's bulk save, the second human analyst's included. */
const RISK_CHANGES_SAVE_PROOF = "risk-changes.integration.test.ts › a human Security Analyst saves, and so does a second human Security Analyst on the same assessment (D-25; F-W7)";
const RISK_CHANGES_DENIAL_PROOF = "risk-changes.integration.test.ts › only a human Security Analyst may save: every other caller is refused before the body is read, deep-equal (D-25; T-18-17)";
/* Phase 18 (18-09; D-23, D-25; F-W7): the risk import, the second human analyst's success included. */
const RISK_TABLE_EXPORT_PROOF = "risk-table-export.integration.test.ts › analysts export at any stage: a released assessment, one with an acceptance round open, withdrawn risks only under show withdrawn, and the second human analyst (D-24; 19 D-15; F-W7)";
const RISK_TABLE_EXPORT_DENIAL_PROOF = "risk-table-export.integration.test.ts › only a human Security Analyst may export the risk table: every other caller is refused, an assessment outside the analyst's read is 404, no token is 401 (D-25; T-18-26, T-18-27)";
/* Phase 18 (18-10; D-09, D-25; F-W7): the mounted saved views, the second human analyst's included. */
const SAVED_VIEW_SAVE_PROOF = "saved-views.integration.test.ts › a human Security Analyst saves a personal view and lists it, and so does a second human Security Analyst, who never sees the first one's personal view (D-09, D-25; F-W7)";
const SAVED_VIEW_OWNER_EDIT_PROOF = "saved-views.integration.test.ts › the owner renames, changes and deletes their own view: 200 with the view, then 204, and it is gone from their list (D-09)";
const SAVED_VIEW_OWNERSHIP_PROOF = "saved-views.integration.test.ts › another analyst's personal view is not found at every operation, a shared view is read by every analyst and changed only by its owner (403 NOT_VIEW_OWNER), and a non-owner saves their own copy (D-09; T-18-29, T-18-30)";
const SAVED_VIEW_STRICT_PROOF = "saved-views.integration.test.ts › a definition is parsed strictly on write: an unknown column, sort key, filter kind or field, a bound exceeded, an unknown body key or table is 400 SAVED_VIEW_INVALID and nothing is stored; an unknown viewKey on list is 400 (D-09; T-18-31)";
const SAVED_VIEW_DENIAL_PROOF = "saved-views.integration.test.ts › only a human Security Analyst may use saved views: at every operation the Requestor, an unrelated Requestor, a risk owner, the service identity, the role-less agent identity and an unresolved identity are 403, no token is 401, and nothing is stored or disclosed (D-25; T-18-69)";

/** The matrix fixture's shared view: its name, which no caller but a human analyst may read. */
export const MATRIX_SHARED_VIEW_NAME = "Matrix shared view";
/** A view definition in the closed envelope (docs/contract-gaps/phase-18-saved-views.md "The View Definition"). */
export const MATRIX_SAVED_VIEW_DEFINITION = {
  schemaVersion: 1,
  columns: [{ key: "riskNumber" }, { key: "residualRating" }],
  sort: [{ key: "residualRating", direction: "desc" }],
  filters: [],
} as const;

/** Every stored saved view, in id order: a denied create, change or delete must leave them all as they were. */
function savedViewPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([() => f.harness.withBackendFixture(async (backend) => {
    const rows = await backend.documents("api::csrm-saved-view.csrm-saved-view" as never).findMany({
      sort: ["id:asc"], populate: { owner: { fields: ["documentId"] } }, limit: 10_000,
    } as never) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => [row.documentId, row.viewKey, row.name, row.visibility, row.definition, (row.owner as { documentId?: unknown } | null)?.documentId ?? null, String(row.updatedAt)]);
  })]);
}

/*
 * Phase 18 (18-10; D-09, D-25; F-W7; docs/contract-gaps/phase-18-saved-views.md "Operations, Grants and Ownership"): the
 * four saved-view operations, human Security Analyst only (function.saved_views.manage_api). Each row states all seven
 * callers: every other person, the service identity and an identity no IdamBox User resolves are 403 from the grant,
 * before any view is read; no token is the keycloak family's 401. The list is a read, so the matrix issues the analyst's
 * success; a create, change or delete would spend the shared fixture, so the analyst's success (Bob's and the second
 * human analyst's) is cited from the mounted file, which proves the record rule: ownership. The grant is decided before
 * the query, the body or the view is read, so each refusal variant is 403 to every caller but the human analyst, whose
 * handler answers it: 400 for a strict parse, 404 for an id that names no view.
 */
function savedViewRows(): MatrixRow[] {
  const expect = (status: number): MatrixExpectation => ({ ...humanAnalystOnly(status), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] });
  const viewPath = (f: MatrixFixtures) => `/api/v1/saved_views/${encode(f.savedViews.shared)}`;
  const common = {
    family: "saved-views" as const,
    seeAlso: [SAVED_VIEW_DENIAL_PROOF],
    mustNotDisclose: (f: MatrixFixtures, actor: MatrixActor) => (notHumanAnalyst(actor) ? [f.savedViews.shared, MATRIX_SHARED_VIEW_NAME] : []),
  };
  return [
    {
      ...common,
      operation: "GET:/api/v1/saved_views",
      request: () => ({ path: "/api/v1/saved_views?viewKey=assessment-risks" }),
      expect: expect(200),
      exercisesAllowed: true,
      seeAlso: [SAVED_VIEW_SAVE_PROOF, SAVED_VIEW_DENIAL_PROOF],
      variants: [{
        // Phase 20 (20-10) made risk-register a saved-view table, so the unknown table is one no phase serves.
        label: "a table that has no saved views",
        request: () => ({ path: "/api/v1/saved_views?viewKey=my-risks" }),
        expect: expect(400),
        seeAlso: [SAVED_VIEW_STRICT_PROOF],
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/saved_views",
      request: () => ({ path: "/api/v1/saved_views", init: json("POST", { viewKey: "assessment-risks", name: "Matrix created view", visibility: "personal", definition: MATRIX_SAVED_VIEW_DEFINITION }) }),
      expect: expect(201),
      persistence: savedViewPersistence,
      provenBy: { analyst: [SAVED_VIEW_SAVE_PROOF] },
      variants: [{
        label: "a definition naming a column the table does not offer",
        request: () => ({ path: "/api/v1/saved_views", init: json("POST", { viewKey: "assessment-risks", name: "Matrix invalid view", visibility: "personal", definition: { ...MATRIX_SAVED_VIEW_DEFINITION, columns: [{ key: "riskNumber" }, { key: "noSuchColumn" }] } }) }),
        expect: expect(400),
        seeAlso: [SAVED_VIEW_STRICT_PROOF],
      }],
    },
    {
      ...common,
      operation: "PATCH:/api/v1/saved_views/{viewId}",
      request: (f) => ({ path: viewPath(f), init: json("PATCH", { name: "Matrix renamed view" }) }),
      expect: expect(200),
      persistence: savedViewPersistence,
      provenBy: { analyst: [SAVED_VIEW_OWNER_EDIT_PROOF] },
      variants: [{
        label: "a change with a key a view does not take",
        request: (f) => ({ path: viewPath(f), init: json("PATCH", { name: "Matrix renamed view", columns: [] }) }),
        expect: expect(400),
        seeAlso: [SAVED_VIEW_STRICT_PROOF],
      }],
    },
    {
      ...common,
      operation: "DELETE:/api/v1/saved_views/{viewId}",
      request: (f) => ({ path: viewPath(f), init: { method: "DELETE" } }),
      expect: expect(204),
      persistence: savedViewPersistence,
      provenBy: { analyst: [SAVED_VIEW_OWNER_EDIT_PROOF] },
      variants: [{
        label: "an id that names no view",
        request: () => ({ path: "/api/v1/saved_views/no-such-view", init: { method: "DELETE" } }),
        expect: expect(404),
        seeAlso: [SAVED_VIEW_OWNERSHIP_PROOF],
      }],
    },
  ];
}

/** Every setting row and change row, in id order: no call the matrix issues may write either. */
function configurationPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([() => f.harness.withBackendFixture(async (backend) => {
    const query = (uid: string) => (backend.db as unknown as { query: (uid: string) => { findMany: (query: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> } }).query(uid);
    const settings = await query("api::csrm-configuration-setting.csrm-configuration-setting").findMany({ orderBy: { id: "asc" } });
    const changes = await query("api::csrm-configuration-change.csrm-configuration-change").findMany({ orderBy: { id: "asc" } });
    return [settings.map((row) => [row.key, row.value, row.version, String(row.changedAt)]), changes.map((row) => [row.documentId, row.subjectRef, row.changes])];
  })]);
}

/*
 * Phase 22 (22-05; D-02, D-10, D-27; docs/contract-gaps/phase-22-configuration-and-change-log.md): the three
 * configuration settings operations, the Admin's alone (function.configuration.settings_api, ADMIN_ONLY_OPERATIONS). Each
 * row states all eight callers: every person but the Admin, the service identity and an identity no IdamBox User resolves
 * are 403 from the grant, before a key or a body is read; no token is the keycloak family's 401. The two reads are issued.
 * The change is issued too without spending the shared fixture: it sends record-retention its default at version 0,
 * which the unchanged-value path answers 200 writing nothing; its variant names a version the setting never had, which the
 * Admin's handler answers 409 CONFIGURATION_CHANGED. The read's variant names a key that is not a setting: 404 for the
 * Admin, 403 for everyone else.
 */
function configurationSettingRows(): MatrixRow[] {
  const expect = (status: number): MatrixExpectation => ({ ...adminOnly(status), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] });
  const unchanged = (expectedVersion: number) => json("PUT", { value: { schemaVersion: 1, years: 7 }, expectedVersion, reason: "Matrix: the records retention setting kept at its default" });
  const common = {
    family: "configuration" as const,
    persistence: configurationPersistence,
    mustNotDisclose: (_f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : ["schemaVersion", "peerApproval", "years"]),
  };
  return [
    {
      ...common,
      operation: "GET:/api/v1/configuration_settings",
      request: () => ({ path: "/api/v1/configuration_settings" }),
      expect: expect(200),
      exercisesAllowed: true,
    },
    {
      ...common,
      operation: "GET:/api/v1/configuration_settings/{settingKey}",
      request: () => ({ path: "/api/v1/configuration_settings/review-policy" }),
      expect: expect(200),
      exercisesAllowed: true,
      variants: [{
        label: "a key that is not a setting",
        request: () => ({ path: "/api/v1/configuration_settings/no-such-setting" }),
        expect: expect(404),
      }],
    },
    {
      ...common,
      operation: "PUT:/api/v1/configuration_settings/{settingKey}",
      request: () => ({ path: "/api/v1/configuration_settings/record-retention", init: unchanged(0) }),
      expect: expect(200),
      exercisesAllowed: true,
      variants: [{
        label: "a version the setting never had",
        request: () => ({ path: "/api/v1/configuration_settings/record-retention", init: unchanged(5) }),
        expect: expect(409),
      }],
    },
  ];
}

/** The Risk Type the retirement rows name, as stored, and every change row about it: a denial may change neither. */
function riskTypeRetirementPersistence(f: MatrixFixtures): Promise<unknown[]> {
  const riskTypeId = f.administration.riskTypes.unchanged;
  return f.harness.snapshot([
    () => f.harness.getAdministrationRecord("risk-types", riskTypeId),
    () => f.harness.withBackendFixture(async (backend) => {
      const changes = await (backend.db as unknown as { query: (uid: string) => { findMany: (query: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> } })
        .query("api::csrm-configuration-change.csrm-configuration-change").findMany({ where: { subjectRef: riskTypeId }, orderBy: { id: "asc" } });
      return changes.map((row) => [row.documentId, row.action, row.changes]);
    }),
  ]);
}

/*
 * Phase 22 (22-09; D-18, D-03 group 3; function.administration.risk_types_manage_api .api.07 and .api.08): retiring and
 * reinstating a Risk Type, the Admin's alone (ADMIN_ONLY_OPERATIONS). Every person but the Admin, the service identity
 * and an identity no IdamBox User resolves are 403 from the grant, before the body is read; no token is the keycloak
 * family's 401. The Admin's 200 is issued on the seeded unchanged Risk Type: the retire row retires it and the reinstate
 * row, which runs next, reinstates it, so the fixture ends active (a reinstate of an active type is a 200 that writes
 * nothing). Each denial leaves the type and its change rows deep-equal.
 */
function riskTypeRetirementRows(): MatrixRow[] {
  const expect = (status: number): MatrixExpectation => ({ ...adminOnly(status), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] });
  const common = {
    family: "administration" as const,
    persistence: riskTypeRetirementPersistence,
    exercisesAllowed: true,
    mustNotDisclose: (f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : [f.administration.riskTypes.unchanged, "Administration import unchanged fixture"]),
  };
  return [
    {
      ...common,
      operation: "POST:/api/v1/risk_types/{riskTypeId}/retire",
      request: (f) => ({ path: `/api/v1/risk_types/${encode(f.administration.riskTypes.unchanged)}/retire`, init: json("POST", {}) }),
      expect: expect(200),
      variants: [{
        label: "a Risk Type that does not exist",
        request: () => ({ path: "/api/v1/risk_types/no-such-risk-type/retire", init: json("POST", {}) }),
        expect: expect(404),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/risk_types/{riskTypeId}/reinstate",
      request: (f) => ({ path: `/api/v1/risk_types/${encode(f.administration.riskTypes.unchanged)}/reinstate`, init: json("POST", {}) }),
      expect: expect(200),
      variants: [{
        label: "a body that is not empty",
        request: (f) => ({ path: `/api/v1/risk_types/${encode(f.administration.riskTypes.unchanged)}/reinstate`, init: json("POST", { isActive: true }) }),
        expect: expect(400),
      }],
    },
  ];
}

/*
 * Phase 22 (22-12; D-02, D-07, D-12, D-03 groups 5 and 6; function.access_review.role_holders_api and
 * function.access_review.change_log_api): the access review reads, the Admin's alone (ADMIN_ONLY_OPERATIONS). Every
 * person but the Admin (Jane, Other, the risk owner, Bob), the service identity and an identity no IdamBox User resolves
 * are 403 from the grant, before anything is read; no token is the keycloak family's 401. The Admin's reads are issued.
 * Each read only reads, so no persistence snapshot is needed; a refusal may disclose no holder's email and no shape.
 */
function accessReviewRows(): MatrixRow[] {
  const expect = (status: number): MatrixExpectation => ({ ...adminOnly(status), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] });
  const common = {
    family: "configuration" as const,
    exercisesAllowed: true,
    mustNotDisclose: (_f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : ["bob.doe@idambox.com", "recordingStartedAt", "reviewNotes"]),
  };
  return [
    {
      ...common,
      operation: "GET:/api/v1/role_holders",
      request: () => ({ path: "/api/v1/role_holders" }),
      expect: expect(200),
      variants: [{
        label: "a page size the read does not take",
        request: () => ({ path: "/api/v1/role_holders?pageSize=7" }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "GET:/api/v1/configuration_changes",
      request: () => ({ path: "/api/v1/configuration_changes" }),
      expect: expect(200),
      mustNotDisclose: (_f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : ["subjectLabel", "actorLabel", "changedBy"]),
      variants: [{
        label: "a subject type without its reference",
        request: () => ({ path: "/api/v1/configuration_changes?subjectType=setting" }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "GET:/api/v1/role_holders/export",
      request: () => ({ path: "/api/v1/role_holders/export?format=csv" }),
      expect: expect(200),
      variants: [{
        label: "a page the export does not take",
        request: () => ({ path: "/api/v1/role_holders/export?format=csv&page=2" }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "GET:/api/v1/configuration_changes/export",
      request: () => ({ path: "/api/v1/configuration_changes/export?format=csv" }),
      expect: expect(200),
      mustNotDisclose: (_f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : ["Changed by", "Import batch"]),
      variants: [{
        label: "a subject type without its reference",
        request: () => ({ path: "/api/v1/configuration_changes/export?format=csv&subjectType=setting" }),
        expect: expect(400),
      }],
    },
  ];
}

/** Every stored saved view and every shared-view change row, in id order: a denied governance act may change none. */
function sharedViewGovernancePersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([() => f.harness.withBackendFixture(async (backend) => {
    const query = (uid: string) => (backend.db as unknown as { query: (uid: string) => { findMany: (query: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> } }).query(uid);
    const views = await query("api::csrm-saved-view.csrm-saved-view").findMany({ populate: { owner: { select: ["documentId"] } }, orderBy: { id: "asc" } });
    const changes = await query("api::csrm-configuration-change.csrm-configuration-change").findMany({ where: { area: "shared-views" }, orderBy: { id: "asc" } });
    return [
      views.map((row) => [row.documentId, row.viewKey, row.name, row.visibility, row.definition, (row.owner as Record<string, unknown> | null)?.documentId ?? null, String(row.updatedAt)]),
      changes.map((row) => [row.documentId, row.subjectRef, row.action, row.changes]),
    ];
  })]);
}

const SHARED_VIEW_TRANSFER_PROOF = "shared-view-governance.integration.test.ts › the Admin lists a leaver's shared view as needing a new owner while it keeps serving the team, and hands it to Bob under both owners' locks with one transferred row (D-20; ruling 20)";
const SHARED_VIEW_RENAME_PROOF = "shared-view-governance.integration.test.ts › the Admin renames a shared view with one renamed row; a stale rename is SHARED_VIEW_CHANGED, a name its owner already uses for the table is SAVED_VIEW_NAME_TAKEN, and the definition never changes (D-20; 22-UI-SPEC §8)";
const SHARED_VIEW_UNSHARE_PROOF = "shared-view-governance.integration.test.ts › the Admin stops sharing a view, which is its owner's personal view again and gone from Bob's list, and restores it exactly once with the unshared row's id (D-20; 22-UI-SPEC §8)";
const SHARED_VIEW_GOVERNANCE_DENIAL_PROOF = "shared-view-governance.integration.test.ts › only the Admin reaches the shared-view governance operations: Bob, Jane, the risk owner and the service identity are 403 at the list and the transfer, and nothing changes (D-02; SC4)";
/** A version no stored view holds: a governance act naming it would be stale for the Admin, and is refused before any read for anyone else. */
const MATRIX_STALE_VERSION = "2000-01-01T00:00:00.000Z";

/*
 * Phase 22 (22-13; D-20, D-03 group 7, D-02; function.saved_views.governance_api): shared-view governance, the Admin's
 * alone (ADMIN_ONLY_OPERATIONS). Every person but the Admin (Jane, Other, the risk owner, Bob), the service identity and
 * an identity no IdamBox User resolves are 403 from the grant, before any view is read; no token is the keycloak family's
 * 401. The Admin's list is issued. A governance act would spend the shared fixture (Bob's shared view, which the saved
 * view rows name), so the Admin's success is cited from the mounted file; its variants are issued: an id that names no
 * view is 404, a body without its version is 400. Each denial leaves every view and every shared-view change row
 * deep-equal.
 */
function sharedViewGovernanceRows(): MatrixRow[] {
  const expect = (status: number): MatrixExpectation => ({ ...adminOnly(status), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] });
  const viewPath = (f: MatrixFixtures, act: string) => `/api/v1/shared_views/${encode(f.savedViews.shared)}${act}`;
  const common = {
    family: "configuration" as const,
    persistence: sharedViewGovernancePersistence,
    seeAlso: [SHARED_VIEW_GOVERNANCE_DENIAL_PROOF],
    mustNotDisclose: (f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : [f.savedViews.shared, MATRIX_SHARED_VIEW_NAME, "ownerNeedsReplacing"]),
  };
  return [
    {
      ...common,
      operation: "GET:/api/v1/shared_views",
      request: () => ({ path: "/api/v1/shared_views" }),
      expect: expect(200),
      exercisesAllowed: true,
      variants: [{
        label: "a page size the read does not take",
        request: () => ({ path: "/api/v1/shared_views?pageSize=7" }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/shared_views/{viewId}/transfer",
      request: (f) => ({ path: viewPath(f, "/transfer"), init: json("POST", { ownerId: f.harness.users.secondAnalyst, expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
      expect: expect(200),
      provenBy: { admin: [SHARED_VIEW_TRANSFER_PROOF] },
      variants: [{
        label: "an id that names no view",
        request: (f) => ({ path: "/api/v1/shared_views/no-such-view/transfer", init: json("POST", { ownerId: f.harness.users.secondAnalyst, expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
        expect: expect(404),
      }, {
        label: "a body without the version the page loaded",
        request: (f) => ({ path: viewPath(f, "/transfer"), init: json("POST", { ownerId: f.harness.users.secondAnalyst }) }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "PATCH:/api/v1/shared_views/{viewId}",
      request: (f) => ({ path: viewPath(f, ""), init: json("PATCH", { name: "Matrix governed name", expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
      expect: expect(200),
      provenBy: { admin: [SHARED_VIEW_RENAME_PROOF] },
      variants: [{
        label: "an id that names no view",
        request: () => ({ path: "/api/v1/shared_views/no-such-view", init: json("PATCH", { name: "Matrix governed name", expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
        expect: expect(404),
      }, {
        label: "a blank name",
        request: (f) => ({ path: viewPath(f, ""), init: json("PATCH", { name: "   ", expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/shared_views/{viewId}/unshare",
      request: (f) => ({ path: viewPath(f, "/unshare"), init: json("POST", { expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
      expect: expect(200),
      provenBy: { admin: [SHARED_VIEW_UNSHARE_PROOF] },
      variants: [{
        label: "an id that names no view",
        request: () => ({ path: "/api/v1/shared_views/no-such-view/unshare", init: json("POST", { expectedUpdatedAt: MATRIX_STALE_VERSION }) }),
        expect: expect(404),
      }, {
        label: "a body without the version the page loaded",
        request: (f) => ({ path: viewPath(f, "/unshare"), init: json("POST", {}) }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/shared_views/{viewId}/restore_sharing",
      request: (f) => ({ path: viewPath(f, "/restore_sharing"), init: json("POST", { undoOf: "matrix-no-such-change" }) }),
      expect: expect(200),
      provenBy: { admin: [SHARED_VIEW_UNSHARE_PROOF] },
      variants: [{
        label: "an id that names no view",
        request: () => ({ path: "/api/v1/shared_views/no-such-view/restore_sharing", init: json("POST", { undoOf: "matrix-no-such-change" }) }),
        expect: expect(404),
      }, {
        label: "a body without the change it undoes",
        request: (f) => ({ path: viewPath(f, "/restore_sharing"), init: json("POST", {}) }),
        expect: expect(400),
      }],
    },
  ];
}

/** Every division, business unit and request list change row, as stored: a denied list act may change none of them. */
function requestListPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([() => f.harness.withBackendFixture(async (backend) => {
    const query = (uid: string) => (backend.db as unknown as { query: (uid: string) => { findMany: (query: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> } }).query(uid);
    const divisions = await query("api::csrm-division.csrm-division").findMany({ orderBy: { id: "asc" } });
    const units = await query("api::csrm-business-unit.csrm-business-unit").findMany({ populate: { division: { select: ["documentId"] } }, orderBy: { id: "asc" } });
    const changes = await query("api::csrm-configuration-change.csrm-configuration-change").findMany({ where: { area: "request-lists" }, orderBy: { id: "asc" } });
    return [
      divisions.map((row) => [row.documentId, row.label, row.position, row.isActive]),
      units.map((row) => [row.documentId, row.label, row.position, row.isActive, row.retiredWithDivision, (row.division as Record<string, unknown> | null)?.documentId ?? null]),
      changes.map((row) => [row.documentId, row.subjectRef, row.action, row.changes]),
    ];
  })]);
}

/*
 * Phase 22 (22-10; D-02, D-03 group 2, D-19; function.configuration.request_lists_api): the division and business unit
 * lists, the Admin's alone (ADMIN_ONLY_OPERATIONS). Every person but the Admin, the service identity and an identity no
 * IdamBox User resolves are 403 from the grant, before a body is read; no token is the keycloak family's 401. The Admin's
 * successes are issued on `Fixture Matrix …` entries: the read lists them, a create adds a new division, and a unit is
 * added to the harness's matrix division. Each denial leaves the lists and the change log deep-equal.
 */
function requestListRows(): MatrixRow[] {
  const expect = (status: number): MatrixExpectation => ({ ...adminOnly(status), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] });
  const common = {
    family: "configuration" as const,
    persistence: requestListPersistence,
    exercisesAllowed: true,
    mustNotDisclose: (_f: MatrixFixtures, actor: MatrixActor) => (actor === "admin" ? [] : ["Fixture Matrix Division", "Fixture Matrix Unit"]),
  };
  return [
    {
      ...common,
      operation: "GET:/api/v1/divisions",
      request: () => ({ path: "/api/v1/divisions" }),
      expect: expect(200),
    },
    {
      ...common,
      operation: "POST:/api/v1/divisions",
      request: () => ({ path: "/api/v1/divisions", init: json("POST", { label: "Fixture Matrix Added Division" }) }),
      expect: expect(201),
      variants: [{
        label: "a blank label",
        request: () => ({ path: "/api/v1/divisions", init: json("POST", { label: "   " }) }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/divisions/{divisionId}/business_units",
      request: (f) => ({ path: `/api/v1/divisions/${encode(f.administration.requestLists.division)}/business_units`, init: json("POST", { label: "Fixture Matrix Added Unit" }) }),
      expect: expect(201),
      variants: [{
        label: "a division that does not exist",
        request: () => ({ path: "/api/v1/divisions/no-such-division/business_units", init: json("POST", { label: "Fixture Matrix Orphan Unit" }) }),
        expect: expect(404),
      }],
    },
    // Task 2's six acts. The Admin's successes are idempotent on the matrix entries, so the rows hold in any order: an
    // update to the label the entry already holds is 200 with no row, and a repeat retire or reinstate is 200 with no
    // row; each reinstate row follows its retire row, so the matrix division and unit end active.
    {
      ...common,
      operation: "PATCH:/api/v1/divisions/{divisionId}",
      request: (f) => ({ path: `/api/v1/divisions/${encode(f.administration.requestLists.division)}`, init: json("PATCH", { label: "Fixture Matrix Division" }) }),
      expect: expect(200),
      variants: [{
        label: "a body with both label and position",
        request: (f) => ({ path: `/api/v1/divisions/${encode(f.administration.requestLists.division)}`, init: json("PATCH", { label: "Fixture Matrix Division", position: 0 }) }),
        expect: expect(400),
      }, {
        label: "a division that does not exist",
        request: () => ({ path: "/api/v1/divisions/no-such-division", init: json("PATCH", { label: "Fixture Matrix Missing" }) }),
        expect: expect(404),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/divisions/{divisionId}/retire",
      request: (f) => ({ path: `/api/v1/divisions/${encode(f.administration.requestLists.division)}/retire`, init: json("POST", {}) }),
      expect: expect(200),
      variants: [{
        label: "a body that is not empty",
        request: (f) => ({ path: `/api/v1/divisions/${encode(f.administration.requestLists.division)}/retire`, init: json("POST", { isActive: false }) }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/divisions/{divisionId}/reinstate",
      request: (f) => ({ path: `/api/v1/divisions/${encode(f.administration.requestLists.division)}/reinstate`, init: json("POST", {}) }),
      expect: expect(200),
      variants: [{
        label: "a division that does not exist",
        request: () => ({ path: "/api/v1/divisions/no-such-division/reinstate", init: json("POST", {}) }),
        expect: expect(404),
      }],
    },
    {
      ...common,
      operation: "PATCH:/api/v1/business_units/{businessUnitId}",
      request: (f) => ({ path: `/api/v1/business_units/${encode(f.administration.requestLists.businessUnit)}`, init: json("PATCH", { label: "Fixture Matrix Unit" }) }),
      expect: expect(200),
      variants: [{
        label: "a body with neither label nor position",
        request: (f) => ({ path: `/api/v1/business_units/${encode(f.administration.requestLists.businessUnit)}`, init: json("PATCH", {}) }),
        expect: expect(400),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/business_units/{businessUnitId}/retire",
      request: (f) => ({ path: `/api/v1/business_units/${encode(f.administration.requestLists.businessUnit)}/retire`, init: json("POST", {}) }),
      expect: expect(200),
      variants: [{
        label: "a business unit that does not exist",
        request: () => ({ path: "/api/v1/business_units/no-such-unit/retire", init: json("POST", {}) }),
        expect: expect(404),
      }],
    },
    {
      ...common,
      operation: "POST:/api/v1/business_units/{businessUnitId}/reinstate",
      request: (f) => ({ path: `/api/v1/business_units/${encode(f.administration.requestLists.businessUnit)}/reinstate`, init: json("POST", {}) }),
      expect: expect(200),
      variants: [{
        label: "a body that is not empty",
        request: (f) => ({ path: `/api/v1/business_units/${encode(f.administration.requestLists.businessUnit)}/reinstate`, init: json("POST", { isActive: true }) }),
        expect: expect(400),
      }],
    },
  ];
}

const RISK_IMPORT_PROOF = "risk-import.integration.test.ts › a human Security Analyst imports, and so does a second human Security Analyst on the same assessment: preview, commit, template and error report (D-25; F-W7)";

/*
 * Phase 18 (18-09; D-23, D-25; F-W7; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Import of an
 * Assessment's Risks and Mitigation Controls"): the four import operations, human Security Analyst only. Each row states
 * all seven callers: the human analyst's success (Bob's and the second human analyst's) is proven by the mounted import,
 * so it is cited, not issued; every other person, the service identity and an identity no IdamBox User resolves are 403;
 * no token is the keycloak family's 401.
 */
function riskImportRows(): MatrixRow[] {
  const importPath = (f: MatrixFixtures, step: string) => `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risk_imports/risks/${step}`;
  const expect: MatrixExpectation = { ...humanAnalystOnly(200), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] };
  const common = {
    family: "risks" as const,
    expect,
    persistence: curationPersistence,
    provenBy: { analyst: [RISK_IMPORT_PROOF] },
    mustNotDisclose: (f: MatrixFixtures, actor: MatrixActor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  };
  // 18-09 Task 2: the grant is decided before the body is read, so a request the handler refuses (a multipart body
  // without a file, a template without its format) is 403 to every caller but the human analyst, whose handler answers
  // it 400 with nothing written.
  const refused: MatrixExpectation = { ...humanAnalystOnly(400), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] };
  const noFile = (step: string) => [{ label: "a multipart body without a file", request: (f: MatrixFixtures) => ({ path: importPath(f, step), init: emptyMultipart() }), expect: refused }];
  return [
    { ...common, operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview", request: (f) => ({ path: importPath(f, "preview"), init: emptyMultipart() }), variants: noFile("preview") },
    { ...common, operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit", request: (f) => ({ path: importPath(f, "commit"), init: emptyMultipart() }), variants: noFile("commit") },
    {
      ...common,
      operation: "GET:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template",
      request: (f) => ({ path: `${importPath(f, "template")}?format=csv` }),
      variants: [{ label: "a template without its format", request: (f: MatrixFixtures) => ({ path: importPath(f, "template") }), expect: refused }],
    },
    { ...common, operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report", request: (f) => ({ path: importPath(f, "error_report"), init: emptyMultipart() }), variants: noFile("error_report") },
  ];
}
const CURATION_WITHDRAW_PROOF = "risk-curation.integration.test.ts › a human Security Analyst withdraws a Risk with a reason that keeps its number, fields, control implementations and AI provenance, and records one withdrawn row (D-05, D-06, D-09)";
const CURATION_WITHDRAW_DENIAL_PROOF = "risk-curation.integration.test.ts › the request's Requestor, an unrelated Requestor and the service agent are refused the withdrawal with 403 and nothing changes (D-43)";
const CURATION_REINSTATE_PROOF = "risk-curation.integration.test.ts › reinstatement with a reason clears the three facts, records a reinstated row and keeps both rows in the history (D-10)";
const CURATION_REINSTATE_DENIAL_PROOF = "risk-curation.integration.test.ts › the request's Requestor, an unrelated Requestor and the service agent are refused the reinstatement with 403 and nothing changes (D-43)";
const REGISTER_EXPORT_PROOF = "exports.integration.test.ts › risk-register: Bob's filtered Risk register exports as a workbook at its reserved URL, a formula-like statement as text, with one log line";
const REGISTER_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › risk-register: a Requestor, the service agent (even when its role is granted the export), an analyst without the underlying read and a caller with no identity are 403, and no token is 401";
const QUEUE_EXPORT_PROOF = "exports.integration.test.ts › requests: Bob's review queue exports whole as a workbook equal to the list's three pages in order, with one log line";
const QUEUE_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › requests: Jane, the service agent (even when its role is granted the export), Jane mis-granted the export, Bob without the queue read and no identity are 403 in the exports' words, and no token is 401";
const MY_REQUESTS_EXPORT_PROOF = "exports.integration.test.ts › my-requests: Jane, the Secondary Requestor and Bob each export their own records only, in the list's order, with one log line each";
const MY_REQUESTS_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › my-requests: the service agent is refused although its birthright holds the export, in the exports' automation wording; no identity is 403, no token 401 and a page 400";
const QUESTIONNAIRES_EXPORT_PROOF = "exports.integration.test.ts › questionnaires: Bob's questionnaire review list exports whole as a workbook equal to the list's three pages in order, with no question, answer or description, and one log line";
const QUESTIONNAIRES_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › questionnaires: Jane, the service agent (even when its role is granted the export), Jane mis-granted the export, Bob without the review list read and no identity are 403 in the exports' words, and no token is 401";
const MY_QUESTIONNAIRES_EXPORT_PROOF = "exports.integration.test.ts › my-questionnaires: Jane, the Secondary Requestor and Bob each export their own records only, in the list's order, with one log line each";
const MY_QUESTIONNAIRES_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › my-questionnaires: the service agent is refused although its birthright holds the export, in the exports' automation wording; no identity is 403, no token 401 and a page size 400";
const ALERTS_EXPORT_PROOF = "exports.integration.test.ts › alerts: Bob's alert list exports whole as a CSV equal to the list's pages in order, the overdue treatment as the list derives it and no withdrawn Risk, with one log line";
const ALERTS_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › alerts: Jane, the service agent (even when its role is granted the export), Jane mis-granted the export, Bob without the alert read and no identity are 403 in the exports' words, and no token is 401";
const QUESTIONNAIRE_AND_ALERT_EXPORT_QUERY_PROOF = "exports.integration.test.ts › questionnaires, my-questionnaires and alerts: a page or pageSize, an unknown column or an unknown format is 400 with no reason and one export.refused line";
const REPORT_EXPORT_PROOF = "exports.integration.test.ts › reports: Bob's risk exposure report exports as a workbook of its tables in page order, each equal to the report's figures, with As at and one log line";
// 19-10: the released assessment's export and the two assessment lists' exports.
const RELEASED_EXPORT_PROOF = "exports.integration.test.ts › released-assessment: Jane exports her released assessment as Summary, Risks and Mitigation controls equal to her released reads, with no withdrawn Risk, the AI notice and one log line";
const RELEASED_EXPORT_SAME_TABLES_PROOF = "exports.integration.test.ts › released-assessment: Bob's export of Jane's released assessment holds the same tables as Jane's, sheet by sheet and cell by cell, its Mitigation controls only the active Risks' implementations";
const RELEASED_EXPORT_TABLE_PROOF = "exports.integration.test.ts › released-assessment: each record table exports alone as a CSV; CSV without a table, XLSX with one, the Summary table, columns, an unknown key or format are 400 with one export.refused line";
const RELEASED_EXPORT_NOT_FOUND_PROOF = "exports.integration.test.ts › released-assessment: another Requestor at Jane's released assessment and Jane at her own unreleased one get the missing record's 404, with no file and no export event";
const RELEASED_EXPORT_NOT_RELEASED_PROOF = "exports.integration.test.ts › released-assessment: Bob's export of an unreleased assessment is 409 ASSESSMENT_NOT_RELEASED with one export.refused line";
const RELEASED_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › released-assessment: the service agent (even when its role is granted the export) and no identity are 403 in the exports' automation words, and no token is 401";
const RISK_ASSESSMENTS_EXPORT_PROOF = "exports.integration.test.ts › risk-assessments: Bob's Risk assessments list exports whole as a workbook equal to the list's pages in order, Released for approved and the Risk figures without the withdrawn Risk, with one log line";
const RISK_ASSESSMENTS_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › risk-assessments: Jane, the service agent (even when its role is granted the export), Jane mis-granted the export, Bob without the list read and no identity are 403 in the exports' words, and no token is 401";
const MY_RISK_ASSESSMENTS_EXPORT_PROOF = "exports.integration.test.ts › my-risk-assessments: Jane, the Secondary Requestor and Bob each export their own released assessments only, in the list's order, with one log line each";
const MY_RISK_ASSESSMENTS_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › my-risk-assessments: the service agent is refused although its birthright holds the export, in the exports' automation wording; no identity is 403, no token 401, and a page is 400 at both list exports";
const REPORT_EXPORT_DENIAL_PROOF = "exports.integration.test.ts › reports: Jane, the service agent (even when its role is granted the export), Jane mis-granted the export, Bob without the report read and no identity are 403 in the exports' words, and no token is 401";
const REPORT_EXPORT_BODY_PROOF = "exports.integration.test.ts › reports: no columns parameter: a columns key, an unknown key, a body that is not an object, a CSV without its table, an XLSX with one, an unknown table or format, a 17-key or non-text query and an unknown zone are 400 with no reason and one export.refused line";
const CURATION_HISTORY_PROOF = "risk-curation.integration.test.ts › a human Security Analyst reads a Risk's history newest first with its pagination and recordedFrom, a withdrawn Risk's included (D-21)";
const CURATION_HISTORY_DENIAL_PROOF = "risk-curation.integration.test.ts › the request's Requestor, an unrelated Requestor and the service agent are refused the history read with 403 (D-43)";
const RISK_NO_DELETE_PROOF = "risk-no-delete.unit.test.ts › no Strapi source deletes a Risk or a Risk history row, and no DELETE route serves /v1/risks (D-16)";
/* Phase 17 (17-05): the mounted proof of risk owner nomination, and what a refused nomination must leave equal. */
const NOMINATION_PROOF = "risk-owner-nomination.integration.test.ts › one call names Jane owner of every risk, a repeat changes nothing, one risk takes another owner, and Undo restores the previous owners (D-17, D-19)";
const NOMINATION_DENIAL_PROOF = "risk-owner-nomination.integration.test.ts › Jane, a risk owner and the service identity are refused 403 by grant and nothing changes (D-64)";

function nominationPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.getAssessment(f.curation.assessment),
    async () => (await f.harness.getRisk(f.curation.risk))?.riskOwner ?? null,
    () => f.harness.riskHistoryRowsFixture(f.curation.risk),
  ]);
}

/* Phase 17.1 (17.1-06): the mounted proofs of the executive approver batch, and what a refused one must leave equal. */
const EXECUTIVE_APPROVER_BATCH_PROOF = "executive-approvers.integration.test.ts › one batch names the executive approver of two High risks and a Critical one: one history row each with the batch id, the review withdrawn once; a repeat changes nothing and the Undo clears them (D-15, D-19)";
/* Phase 17.1 code review BA-01: the per-risk naming paths refuse the service identity the field, as the batch refuses it. */
const EXECUTIVE_APPROVER_FIELD_DENIAL_PROOF = "executive-approvers.integration.test.ts › the service identity is refused the risk update and the risk create by grant, naming an executive approver or not, and nothing changes (BA-01; D-15, D-59; Phase 22 D-09)";
const EXECUTIVE_APPROVER_BATCH_DENIAL_PROOF = "executive-approvers.integration.test.ts › a second human analyst on the request may name executive approvers; Jane, Maya, the risk owner, the executive approver and the service identity are refused 403 by grant and nothing changes (D-02, D-59, D-68)";

function executiveApproverPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.getAssessment(f.curation.assessment),
    () => f.harness.withBackendFixture(async (backend) => {
      const risk = await (backend.documents as unknown as (uid: string) => { findOne: (query: Record<string, unknown>) => Promise<Record<string, unknown> | null> })(
        "api::csrm-risk.csrm-risk").findOne({ documentId: f.curation.risk, populate: { executiveApprover: { fields: ["documentId"] } } });
      return (risk?.executiveApprover as { documentId?: unknown } | null | undefined)?.documentId ?? null;
    }),
    () => f.harness.riskHistoryRowsFixture(f.curation.risk),
  ]);
}

/* Phase 17 (17-09): the mounted proofs of opening and closing a response round, and what a refused one must leave equal. */
const ROUND_OPEN_PROOF = "response-rounds.integration.test.ts › Bob, the assigned analyst, releases a ready assessment for response: round 1 opens, every participant is asked, the gate is written and the risk owner reads it (D-09, D-11)";
const ROUND_OPEN_DENIAL_PROOF = "response-rounds.integration.test.ts › release for response is refused, with nothing written, while not ready, to another analyst, on an unassigned request, for a long message and to everyone without the grant (D-09, D-10, D-64; SC1)";
const ROUND_CLOSE_PROOF = "response-rounds.integration.test.ts › Bob closes round 1: the round records who and when, an unsubmitted response is not-submitted with its draft kept, and editing resumes (D-12)";

/* The assessment with its gate, and every response round and response of it: what a refused round operation must leave equal. */
function roundPersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findOne: (query: Record<string, unknown>) => Promise<unknown>; findMany: (query: Record<string, unknown>) => Promise<unknown[]> };
  const read = (uid: string, query: Record<string, unknown>, many: boolean) => f.harness.withBackendFixture(async (backend) => {
    const documents = (backend as unknown as { documents: (uid: string) => Documents }).documents(uid);
    return many ? documents.findMany(query) : documents.findOne(query);
  });
  const ofAssessment = { filters: { assessment: { documentId: { $eq: f.curation.assessment } } }, sort: ["id:asc"] };
  return f.harness.snapshot([
    () => read("api::csrm-assessment.csrm-assessment", { documentId: f.curation.assessment, populate: { sharedWithParticipantsBy: true } }, false),
    () => read("api::csrm-assessment-round.csrm-assessment-round", ofAssessment, true),
    () => read("api::csrm-round-response.csrm-round-response", ofAssessment, true),
  ]);
}

/*
 * Phase 17 (17-13): the mounted proofs of the response decisions, on their own closed-round fixtures, and what a refused
 * decision must leave equal on the shared fixture: the assessment, every response item of it, the Risk's owner and its
 * control implementations.
 */
const DECISION_PROOF = "response-decisions.integration.test.ts › Bob adds Jane's Planned proposed control to the risk as a mitigation control: a Planned, Not Assessed implementation with the proposal's owner and due date, a history row from the item, and one accepted-edit transition (D-38, D-19, D-42)";
const DECISION_DENIAL_PROOF = "response-decisions.integration.test.ts › decisions are refused while round 2 is open, to a named owner, after release, and to Jane, the risk owner and the service identity, each writing nothing (D-38, D-43)";

function decisionPersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findMany: (query: Record<string, unknown>) => Promise<unknown[]> };
  const read = (uid: string, query: Record<string, unknown>) => f.harness.withBackendFixture(async (backend) =>
    (backend as unknown as { documents: (uid: string) => Documents }).documents(uid).findMany(query));
  return f.harness.snapshot([
    () => f.harness.getAssessment(f.curation.assessment),
    () => read("api::csrm-response-item.csrm-response-item", { filters: { assessment: { documentId: { $eq: f.curation.assessment } } }, sort: ["id:asc"] }),
    async () => (await f.harness.getRisk(f.curation.risk))?.riskOwner ?? null,
    () => read("api::csrm-control-implementation.csrm-control-implementation", { filters: { risk: { documentId: { $eq: f.curation.risk } } }, sort: ["id:asc"] }),
  ]);
}

/*
 * Phase 17.1 (17.1-05): the mounted proofs of "Mark reviewed" and its Undo, and what a refused review act must leave
 * equal on the shared fixture: the assessment with every review and peer fact and its review log, and its request.
 */
const REVIEW_MARK_PROOF = "assessment-review.integration.test.ts › the assigned analyst marks a ready assessment reviewed: the review facts and one reviewed entry with the review fingerprints, and no status changes (D-05, D-08)";
const REVIEW_UNDO_PROOF = "assessment-review.integration.test.ts › the reviewer's Undo with the stored reviewedAt withdraws the review and appends undone; an older or repeated Undo is REVIEW_NOT_CURRENT (D-05; G-4)";
const PEER_ASK_PROOF = "assessment-review.integration.test.ts › the assigned analyst asks a named eligible colleague after a current review on a Critical assessment: the ask is stored and the colleague told once; a stale view, an ineligible colleague and an assessment needing no approval are refused with nothing written (D-11 to D-13, D-54)";
const PEER_APPROVAL_PROOF = "assessment-review.integration.test.ts › only the named colleague approves the current review: the approval is stored, the assignee told and the colleague's ask read; the assignee, the requesting analyst, anyone not named and a stale review are refused with nothing written (D-14, D-54, D-55; ruling 1)";
const PEER_READ_PROOF = "assessment-review.integration.test.ts › the eligible-colleague read lists active human Security Analysts only, never the assignee, the reviewer, the requesting analyst, a named risk owner or executive approver of the assessment, an inactive user or the service identity, as documentId and displayName (D-13; SC2)";
const REVIEW_DENIAL_PROOF = "assessment-review.integration.test.ts › Mark reviewed and its Undo are refused, with nothing written, to another analyst, on an unassigned request, to the requesting analyst and to everyone without the grant (D-56, D-57; SC2)";

function reviewPersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findOne: (query: Record<string, unknown>) => Promise<unknown> };
  const id = { fields: ["documentId"] };
  return f.harness.snapshot([
    () => f.harness.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => Documents }).documents("api::csrm-assessment.csrm-assessment").findOne({
      documentId: f.curation.assessment,
      populate: { reviewedBy: id, reviewWithdrawnBy: id, peerApprover: id, peerApprovedBy: id, assessmentRequest: { populate: { assignedAnalyst: id } } },
    })),
  ]);
}

/*
 * Phase 17 (17-11): the mounted proofs of the responses, and what a refused response operation must leave equal on the
 * participant fixture (round 1 open; Jane submitted with Nothing to add; the risk owner holds a draft saved at minute 4).
 */
const RESPONSE_SAVE_PROOF = "responses.integration.test.ts › in round 1 the risk owner saves a half-filled control, is told what is missing, completes it and submits once: one frozen item (D-31, D-33, D-35)";
const RESPONSE_REFUSAL_PROOF = "responses.integration.test.ts › a reader who takes no part gets 404, a human Security Analyst who takes no part 403 NOT_A_PARTICIPANT, the service identity 403 in the responses' sentence, and an analyst named owner responds on their own Risk (D-24, D-32, D-37)";
const ROUNDS_READ_PROOF = "responses.integration.test.ts › the rounds read shows analysts and participants every round with its submitted responses, attributed, items in order with owner names and no decision yet, and never a draft (D-36)";
/* The risk owner's draft on the participant fixture was saved at minute 4 (seedParticipantFixtures). */
const PARTICIPANT_OWNER_SAVED_AT = "2026-11-06T01:04:00.000Z";

/*
 * Phase 17.1 (17.1-07): the mounted proofs of "Submit final assessment", and what a refused acceptance round operation
 * must leave equal on the shared fixture: the assessment with its gate, its acceptance rounds, the Risk's decision
 * state and every decision row of the assessment.
 */
const ACCEPTANCE_SUBMIT_PROOF = "acceptance-rounds.integration.test.ts › Bob, the assigned analyst, submits a ready assessment with a message: round 1 opens, every risk awaits its owner, the gate is written and each decider is told once (D-19, D-21, D-22, D-33, D-54)";
const ACCEPTANCE_SUBMIT_DENIAL_PROOF = "acceptance-rounds.integration.test.ts › submission is refused, with nothing written, without a current review, with only the peer approval missing, to another analyst, to the requesting analyst, on an unassigned request, for a long message and while round 1 is open (D-19, D-21, D-22; ASSESS-24 criteria 1 and 5)";

const ACCEPTANCE_RECALL_PROOF = "acceptance-rounds.integration.test.ts › Bob recalls round 1 with a reason: the round is recalled with its reason, by and when, no decision or state changes, each participant is told and their requests are read (D-25, D-55; SC3)";
const ACCEPTANCE_RECALL_DENIAL_PROOF = "acceptance-rounds.integration.test.ts › recall is refused, with nothing written, for an empty or a 501-character reason, for a round that is not the open one, to another analyst and to everyone without the grant; a new assignee after reassignment recalls (D-24, D-25)";

const ACCEPTANCE_READ_PROOF = "acceptance-rounds.integration.test.ts › analysts, Jane and the risk owner read every acceptance round newest first with the recall reason and every decision row, a participant without the withdrawn risk's, nobody a fingerprint or snapshot; Maya is 404 and the service identity 403 (D-22, D-47, D-59)";

function acceptancePersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findOne: (query: Record<string, unknown>) => Promise<unknown>; findMany: (query: Record<string, unknown>) => Promise<unknown[]> };
  const read = (uid: string) => f.harness.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => Documents }).documents(uid));
  const ofAssessment = { filters: { assessment: { documentId: { $eq: f.curation.assessment } } }, sort: ["id:asc"] };
  return f.harness.snapshot([
    async () => (await read("api::csrm-assessment.csrm-assessment")).findOne({ documentId: f.curation.assessment, populate: { sharedWithParticipantsBy: true } }),
    async () => (await read("api::csrm-assessment-round.csrm-assessment-round")).findMany(ofAssessment),
    async () => (await read("api::csrm-risk.csrm-risk")).findOne({ documentId: f.curation.risk, fields: ["acceptanceState"] }),
    async () => (await read("api::csrm-risk-decision.csrm-risk-decision")).findMany(ofAssessment),
  ]);
}

const RISK_DECISION_PROOF = "risk-decisions.integration.test.ts › with round 1 open, the risk owner accepts their Moderate risk and treats their other one: each is one row with its authority, review date, fingerprint and snapshot, the state is decided, the analyst is told and a repeat is unchanged (D-27, D-28, D-32 to D-36, D-54)";

/* Everything a refused decision on the acceptance fixture could change: the risk's state, the rows and the round. */
function riskDecisionPersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findOne: (query: Record<string, unknown>) => Promise<unknown>; findMany: (query: Record<string, unknown>) => Promise<unknown[]> };
  const read = (uid: string) => f.harness.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => Documents }).documents(uid));
  const ofAssessment = { filters: { assessment: { documentId: { $eq: f.acceptance.assessment } } }, sort: ["id:asc"] };
  return f.harness.snapshot([
    async () => (await read("api::csrm-risk.csrm-risk")).findOne({ documentId: f.acceptance.risk, fields: ["acceptanceState"] }),
    async () => (await read("api::csrm-assessment-round.csrm-assessment-round")).findMany(ofAssessment),
    async () => (await read("api::csrm-risk-decision.csrm-risk-decision")).findMany(ofAssessment),
  ]);
}

/* Phase 17.2 (17.2-04): the mounted contest point proofs the contest rows cite. */
const CONTEST_RAISE_PROOF = "contest-points.integration.test.ts › a risk owner raises a contest point on their risk's treatment plan and on the overall rating in an open round, numbered and snapshotted (D-04, D-06; SC1)";
const CONTEST_RAISE_DENIAL_PROOF = "contest-points.integration.test.ts › raising refuses a non-participant analyst 403 NOT_A_PARTICIPANT, the service identity 403 and an unrelated Requestor 404, each with persistence deep-equal (D-06, D-19)";

const CONTEST_LIST_PROOF = "contest-points.integration.test.ts › participants and human analysts list the points open first with the counts by status, and the closed filters narrow it (D-05, D-16; COLLAB-04 criterion 3)";
const CONTEST_READ_PROOF = "contest-points.integration.test.ts › one point reads with its thread oldest first, its snapshot, its comparison and the viewer's acts from the write decisions (D-05, D-14, D-16; SC5)";
const CONTEST_OUTSIDERS_PROOF = "contest-points.integration.test.ts › Maya and a former participant get 404 and the service identity 403 on the list, a point and a reply, at every stage, with persistence deep-equal (D-19; SC5)";
const CONTEST_REPLY_PROOF = "contest-points.integration.test.ts › participants and human analysts reply in their parts, round open or not; a stale sequence, a closed point, an overlong body and the 101st reply are refused (D-07, D-19)";

const CONTEST_ANSWER_PROOF = "contest-points.integration.test.ts › the assigned analyst answers kept while the round is open: the point reads answered, the review stands and no risk history is written (D-08; ASSESS-26 criterion 2; SC2)";
const CONTEST_ANSWER_DENIAL_PROOF = "contest-points.integration.test.ts › answering refuses a participant, the requesting analyst, a named owner or approver, the service identity, Maya and a malformed body, each with persistence deep-equal (D-08, D-19)";

const CONTEST_UNDO_PROOF = "contest-points.integration.test.ts › the raise's Undo withdraws an open point within two minutes and is refused at 121 seconds on the service's clock (D-06, D-09)";
const CONTEST_CLOSING_PROOF = "contest-points.integration.test.ts › only the raiser resolves an answered point and undoes it once; another participant, an analyst, an open point and a closed thread are refused (D-05, D-09, D-19; SC5)";
const CONTEST_RELEASED_PROOF = "contest-points.integration.test.ts › after release and close every contest write is 409 ASSESSMENT_NOT_MUTABLE for whoever may make it, the analyst who takes no part is still 403 NOT_A_PARTICIPANT, and the reads stay (D-05, D-19; ruling 17)";

const HISTORY_PROOF = "assessment-history.integration.test.ts › Jane reads both rounds newest first: round 2's opening and the void on R-002 with its comparison, then round 1's story oldest first, both points with the reply and the answers, the return with its message and part, and the changed answer after it, each with who, part and when (D-15; ASSESS-26 criterion 4; SC4)";

const SEND_BACK_PROOF = "send-back.integration.test.ts › the risk owner with an open point sends round 1 back with a message: the round is returned by them in their part, no decision or state changes, the review reads reviewed-before-recall until the first accepted edit withdraws it, and every reader sees the returned round (D-11, D-13; ASSESS-26 criterion 1; SC1)";
const SEND_BACK_DENIAL_PROOF = "send-back.integration.test.ts › sending back refuses the Requestor who owns and approves no risk 403 SEND_BACK_NOT_PERMITTED, the analyst 403 NOT_A_PARTICIPANT, the service identity 403 and Maya 404, each with persistence deep-equal (D-11, D-19; SC5)";

/* Everything a refused contest act on the acceptance fixture could change: its points and their entries, and its rounds. */
function contestPersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findMany: (query: Record<string, unknown>) => Promise<unknown[]> };
  const read = (uid: string, query: Record<string, unknown>) => f.harness.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => Documents })
    .documents(uid).findMany(query));
  return f.harness.snapshot([
    () => read("api::csrm-contest-point.csrm-contest-point", { filters: { assessment: { documentId: { $eq: f.acceptance.assessment } } }, sort: ["id:asc"] }),
    () => read("api::csrm-contest-point.csrm-contest-entry", { filters: { point: { assessment: { documentId: { $eq: f.acceptance.assessment } } } }, sort: ["id:asc"] }),
    () => read("api::csrm-assessment-round.csrm-assessment-round", { filters: { assessment: { documentId: { $eq: f.acceptance.assessment } } }, sort: ["id:asc"] }),
  ]);
}

function responsePersistence(f: MatrixFixtures): Promise<unknown[]> {
  type Documents = { findMany: (query: Record<string, unknown>) => Promise<unknown[]> };
  const read = (uid: string) => f.harness.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => Documents })
    .documents(uid).findMany({ filters: { assessment: { documentId: { $eq: f.participant.assessment } } }, sort: ["id:asc"] }));
  return f.harness.snapshot([
    () => f.harness.getAssessment(f.participant.assessment),
    () => read("api::csrm-round-response.csrm-round-response"),
    () => read("api::csrm-response-item.csrm-response-item"),
  ]);
}

function curationPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.getAssessment(f.curation.assessment),
    () => f.harness.getRisk(f.curation.risk),
    () => f.harness.riskWithdrawalFactsFixture(f.curation.risk),
    () => f.harness.riskHistoryRowsFixture(f.curation.risk),
  ]);
}

/*
 * Phase 20 (20-06; D-13, D-21; F-W3): the treatment acts on the tracking fixture's released Treat risk. Jane (owner) is
 * its treatment owner, the risk owner persona its risk owner and Bob any human Security Analyst; Maya (other) takes no
 * part and gets the missing record's 404; the service identity is refused by both refusal sets; no token is the keycloak
 * family's 401. The allowed successes are proven by the mounted acts, so they are cited, not issued.
 */
const TREATMENT_PROGRESS_PROOF = "treatment-acts.integration.test.ts › Jane, the treatment owner, sets her released treatment In Progress: 200, a progress-set row after the baseline, the released read unchanged (D-08, D-19)";
const TREATMENT_REFUSALS_PROOF = "treatment-acts.integration.test.ts › Maya and a missing risk get the same 404; the service identity 403; a stale base 409 TREATMENT_CHANGED with current; the executive approver 403 TREATMENT_ACT_NOT_PERMITTED (D-21)";
const TREATMENT_NOTES_PROOF = "treatment-acts.integration.test.ts › notes: Jane, the risk owner and Bob each add one; bounds, an accepted risk, an unreleased risk, a participant without a part and the executive approver are refused (D-11, D-21)";
const TREATMENT_COMPLETION_PROOF = "treatment-acts.integration.test.ts › completion needs an evidence statement, records who and when, and completing again is 409 TREATMENT_COMPLETE (D-10)";
const TREATMENT_UNDO_PROOF = "treatment-acts.integration.test.ts › the completer undoes within 120 seconds with no reason; later, or by anyone else, Undo is 409 COMPLETION_UNDO_UNAVAILABLE (D-10)";
const TREATMENT_REOPEN_PROOF = "treatment-acts.integration.test.ts › the risk owner reopens with a reason; no reason is 400, a treatment not complete 409 TREATMENT_NOT_COMPLETE, a closed risk 409 RISK_CLOSED (D-10)";
const TREATMENT_CHANGE_PROOF = "treatment-acts.integration.test.ts › change bounds: a past or far date, a missing or long reason are 400; an ineligible owner 409 OWNER_NOT_ELIGIBLE; an eligible owner and a plan change land (D-12)";
const TREATMENT_FIELD_REFUSAL_PROOF = "treatment-acts.integration.test.ts › Jane, the treatment owner, is refused every change with 403 TREATMENT_FIELD_NOT_PERMITTED, even with an invalid body, and holds no risk update; Bob changes it (D-12, D-13)";
// BX-01 / BA-02 (Phase 20 code review): the risk owner's and the analyst's own successes, each act sent as that person.
const TREATMENT_RISK_OWNER_WORK_PROOF = "treatment-acts.integration.test.ts › the risk owner sets progress and completes the treatment, each recorded in the risk owner's part (D-10, D-13)";
const TREATMENT_ANALYST_WORK_PROOF = "treatment-acts.integration.test.ts › Bob, a Security Analyst, sets progress, completes and reopens the treatment with a reason, each recorded as the Security Analyst (D-10, D-13)";

function trackingPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.getRisk(f.tracking.risk),
    () => f.harness.riskHistoryRowsFixture(f.tracking.risk),
  ]);
}

/* Phase 20 (20-07; D-18, D-21; F-W3): the treatment evidence routes, on the tracking fixture's risk and Jane's file. */
const EVIDENCE_UPLOAD_PROOF = "treatment-evidence.integration.test.ts › Jane, the risk owner and Bob each upload evidence through Phase 14's pipeline, recorded as evidence-added after the baseline (D-18, D-19)";
const EVIDENCE_DOWNLOAD_PROOF = "treatment-evidence.integration.test.ts › the risk's people and Bob download a clean file with its digest checked and Phase 14's headers; Maya and a file on another risk get 404 (D-18, D-21)";
const EVIDENCE_REMOVAL_PROOF = "treatment-evidence.integration.test.ts › Jane removes her own file and restores it, Bob removes anyone's, the risk owner may not remove Jane's, and closure ends both (D-18)";

function evidencePersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.withBackendFixture(async (backend) => (backend.documents("api::csrm-treatment-evidence.csrm-treatment-evidence" as never) as unknown as { findMany: (q: unknown) => Promise<unknown[]> })
      .findMany({ filters: { risk: { documentId: { $eq: f.tracking.risk } } }, sort: ["id:asc"] })),
    () => f.harness.riskHistoryRowsFixture(f.tracking.risk),
  ]);
}

function evidenceUploadForm(): FormData {
  const form = new FormData();
  form.append("file", new Blob([Buffer.from("Matrix evidence.\n", "utf8")], { type: "text/plain" }), "matrix-evidence.txt");
  return form;
}

/** The four treatment evidence rows (20-07), over the seven callers. */
function treatmentEvidenceRows(): MatrixRow[] {
  const keycloakNoToken = MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"];
  const readers = { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, noToken: keycloakNoToken, admin: 404 };
  const evidence = (f: MatrixFixtures, suffix = "") => `/api/v1/risks/${encode(f.tracking.risk)}/evidence${suffix}`;
  return [
    {
      operation: "GET:/api/v1/risks/{riskId}/evidence",
      family: "risks",
      request: (f) => ({ path: evidence(f) }),
      expect: readers,
      exercisesAllowed: true,
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/evidence",
      family: "risks",
      request: (f) => ({ path: evidence(f), init: { method: "POST", body: evidenceUploadForm() } }),
      expect: { ...readers, owner: 201, riskOwner: 201, analyst: 201 },
      persistence: evidencePersistence,
      provenBy: { owner: [EVIDENCE_UPLOAD_PROOF], riskOwner: [EVIDENCE_UPLOAD_PROOF], analyst: [EVIDENCE_UPLOAD_PROOF] },
    },
    {
      operation: "GET:/api/v1/risks/{riskId}/evidence/{evidenceId}/content",
      family: "risks",
      request: (f) => ({ path: evidence(f, `/${encode(f.tracking.evidence)}/content`) }),
      expect: readers,
      persistence: evidencePersistence,
      provenBy: { owner: [EVIDENCE_DOWNLOAD_PROOF], riskOwner: [EVIDENCE_DOWNLOAD_PROOF], analyst: [EVIDENCE_DOWNLOAD_PROOF] },
    },
    {
      operation: "PUT:/api/v1/risks/{riskId}/evidence/{evidenceId}/removal",
      family: "risks",
      request: (f) => ({ path: evidence(f, `/${encode(f.tracking.evidence)}/removal`), init: json("PUT", { data: { removed: true } }) }),
      // Jane removes her own file; the risk owner may not remove it (D-18).
      expect: { ...readers, riskOwner: 403 },
      persistence: evidencePersistence,
      provenBy: { owner: [EVIDENCE_REMOVAL_PROOF], analyst: [EVIDENCE_REMOVAL_PROOF] },
    },
  ];
}

/* Phase 20 (20-08; D-14 to D-17; F-W3): the analyst acts and the decision review. */
const ANALYST_ACTS_PROOF = "analyst-acts.integration.test.ts › Bob closes a released risk with a reason and reopens it, and a reopened overdue treatment reads Overdue again (D-15)";
const RESIDUAL_REVIEW_PROOF = "analyst-acts.integration.test.ts › Bob records a residual review through the one rating rule, and a rating below Critical ends the exception (D-14)";
const CONTROL_DELIVERY_PROOF = "analyst-acts.integration.test.ts › Bob records a Planned control's delivery as Implemented; another move is 409 CONTROL_DELIVERY_NOT_ALLOWED (D-16)";
const DECISION_REVIEW_PROOF = "decision-review.integration.test.ts › the risk owner confirms a due acceptance and the review moves by the appetite's interval; not confirming records not-confirmed (D-17)";

function acceptPersistence(f: MatrixFixtures): Promise<unknown[]> {
  return f.harness.snapshot([
    () => f.harness.getRisk(f.tracking.acceptRisk),
    () => f.harness.riskHistoryRowsFixture(f.tracking.acceptRisk),
  ]);
}

/** The five analyst act and decision review rows (20-08), over the seven callers. */
function postReleaseRows(): MatrixRow[] {
  const keycloakNoToken = MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"];
  const risk = (f: MatrixFixtures, suffix: string) => `/api/v1/risks/${encode(f.tracking.risk)}${suffix}`;
  const analystOnly = { ...humanAnalystOnly(200), noToken: keycloakNoToken };
  return [
    {
      operation: "POST:/api/v1/risks/{riskId}/close",
      family: "risks",
      request: (f) => ({ path: risk(f, "/close"), init: json("POST", { reason: "Matrix closure.", base: { closureDate: null } }) }),
      expect: analystOnly,
      persistence: trackingPersistence,
      provenBy: { analyst: [ANALYST_ACTS_PROOF] },
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/reopen",
      family: "risks",
      request: (f) => ({ path: risk(f, "/reopen"), init: json("POST", { reason: "Matrix reopening.", base: { closureDate: "2026-11-01" } }) }),
      expect: analystOnly,
      persistence: trackingPersistence,
      provenBy: { analyst: [ANALYST_ACTS_PROOF] },
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/residual_reviews",
      family: "risks",
      request: (f) => ({ path: risk(f, "/residual_reviews"), init: json("POST", { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRatingRationale: "Matrix review.", base: { residualLikelihood: null, highestResidualConsequence: null, residualRating: null } }) }),
      expect: analystOnly,
      persistence: trackingPersistence,
      provenBy: { analyst: [RESIDUAL_REVIEW_PROOF] },
    },
    {
      operation: "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
      family: "risks",
      request: (f) => ({ path: risk(f, `/control_implementations/${encode(f.tracking.controlImplementation)}/delivery`), init: json("PUT", { controlStatus: "Implemented", base: { controlStatus: "Planned", implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null } }) }),
      expect: analystOnly,
      persistence: trackingPersistence,
      provenBy: { analyst: [CONTROL_DELIVERY_PROOF] },
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/decision_reviews",
      family: "risks",
      request: (f) => ({ path: `/api/v1/risks/${encode(f.tracking.acceptRisk)}/decision_reviews`, init: json("POST", { outcome: "confirmed", rationale: "Matrix review.", base: { reviewDate: null } }) }),
      // The risk owner reviews the Moderate acceptance; Jane and Bob are readers who are not its reviewer.
      expect: { owner: 403, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, noToken: keycloakNoToken, admin: 404 },
      persistence: acceptPersistence,
      provenBy: { riskOwner: [DECISION_REVIEW_PROOF] },
    },
  ];
}

/** The five owner read rows (20-09): each caller reads only the risks they hold a part on; the matrix issues every read. */
function ownerReadRows(): MatrixRow[] {
  const keycloakNoToken = MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"];
  const lists = { owner: 200, other: 200, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, noToken: keycloakNoToken, admin: 200 };
  // Bob holds no part on the tracking risk, so he is refused it as a reader without a part; Maya cannot read it at all.
  const one = { owner: 200, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, noToken: keycloakNoToken, admin: 404 };
  // The list names each risk by its documentId and its number; a file names it by its number alone (T-20-23).
  const notJanes = (f: MatrixFixtures, actor: MatrixActor) => (actor === "other" || actor === "admin" ? [f.tracking.risk, f.tracking.acceptRisk, ...f.tracking.riskNumbers] : []);
  return [
    { operation: "GET:/api/v1/my_risks", family: "risks", request: () => ({ path: "/api/v1/my_risks" }), expect: lists, exercisesAllowed: true, mustNotDisclose: notJanes },
    { operation: "GET:/api/v1/my_risks/summary", family: "risks", request: () => ({ path: "/api/v1/my_risks/summary" }), expect: lists, exercisesAllowed: true },
    { operation: "GET:/api/v1/my_risks/export", family: "risks", request: () => ({ path: "/api/v1/my_risks/export?format=csv" }), expect: lists, exercisesAllowed: true, mustNotDisclose: notJanes },
    { operation: "GET:/api/v1/my_risks/{riskId}", family: "risks", request: (f) => ({ path: `/api/v1/my_risks/${encode(f.tracking.risk)}` }), expect: one, exercisesAllowed: true },
    { operation: "GET:/api/v1/my_risks/{riskId}/history", family: "risks", request: (f) => ({ path: `/api/v1/my_risks/${encode(f.tracking.risk)}/history` }), expect: one, exercisesAllowed: true },
  ];
}

/**
 * The Used in reads and the request field suggestions (20-12; D-22, D-24): the usage reads are human analyst only by
 * grant, the suggestions every person's, each with their own scoped values; the matrix issues every read.
 */
function referenceUsageRows(): MatrixRow[] {
  const noToken = MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"];
  const usage = { ...humanAnalystOrAdmin(200), noToken };
  return [
    { operation: "GET:/api/v1/information_systems/{informationSystemId}/usage", family: "administration", request: (f) => ({ path: `/api/v1/information_systems/${encode(f.administration.informationSystems.unchanged)}/usage` }), expect: usage, exercisesAllowed: true },
    { operation: "GET:/api/v1/information_assets/{informationAssetId}/usage", family: "administration", request: (f) => ({ path: `/api/v1/information_assets/${encode(f.administration.informationAssets.unchanged)}/usage` }), expect: usage, exercisesAllowed: true },
    { operation: "GET:/api/v1/controls/{controlId}/usage", family: "administration", request: (f) => ({ path: `/api/v1/controls/${encode(f.administration.controls.unchanged)}/usage` }), expect: usage, exercisesAllowed: true },
    { operation: "GET:/api/v1/risk_types/{riskTypeId}/usage", family: "administration", request: (f) => ({ path: `/api/v1/risk_types/${encode(f.administration.riskTypes.unchanged)}/usage` }), expect: usage, exercisesAllowed: true },
    { operation: "GET:/api/v1/request_field_suggestions", family: "assessment-requests", request: () => ({ path: "/api/v1/request_field_suggestions?field=division&q=a" }), expect: { ...humanAnalystOnly(200), noToken }, exercisesAllowed: true },
  ];
}

/** The five treatment act rows (20-06), over the seven callers. */
function treatmentActRows(): MatrixRow[] {
  const keycloakNoToken = MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"];
  const worker = { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, noToken: keycloakNoToken, admin: 404 };
  const path = (f: MatrixFixtures, suffix: string) => `/api/v1/risks/${encode(f.tracking.risk)}/treatment${suffix}`;
  return [
    {
      operation: "PUT:/api/v1/risks/{riskId}/treatment/progress",
      family: "risks",
      request: (f) => ({ path: path(f, "/progress"), init: json("PUT", { progress: "In Progress", base: { progress: "Not Started" } }) }),
      expect: worker,
      persistence: trackingPersistence,
      provenBy: { owner: [TREATMENT_PROGRESS_PROOF], riskOwner: [TREATMENT_RISK_OWNER_WORK_PROOF], analyst: [TREATMENT_ANALYST_WORK_PROOF] },
      seeAlso: [TREATMENT_REFUSALS_PROOF],
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/treatment/notes",
      family: "risks",
      request: (f) => ({ path: path(f, "/notes"), init: json("POST", { text: "A matrix note." }) }),
      expect: { ...worker, owner: 201, riskOwner: 201, analyst: 201 },
      persistence: trackingPersistence,
      provenBy: { owner: [TREATMENT_NOTES_PROOF], riskOwner: [TREATMENT_NOTES_PROOF], analyst: [TREATMENT_NOTES_PROOF] },
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/treatment/completion",
      family: "risks",
      request: (f) => ({ path: path(f, "/completion"), init: json("POST", { evidenceStatement: "Matrix evidence.", base: { progress: "Not Started" } }) }),
      expect: worker,
      persistence: trackingPersistence,
      provenBy: { owner: [TREATMENT_COMPLETION_PROOF], riskOwner: [TREATMENT_RISK_OWNER_WORK_PROOF], analyst: [TREATMENT_ANALYST_WORK_PROOF] },
    },
    {
      operation: "POST:/api/v1/risks/{riskId}/treatment/reopening",
      family: "risks",
      request: (f) => ({ path: path(f, "/reopening"), init: json("POST", { reason: "Matrix reopening.", base: { completedAt: "2026-11-01T00:00:00.000Z" } }) }),
      expect: worker,
      persistence: trackingPersistence,
      provenBy: { owner: [TREATMENT_UNDO_PROOF], riskOwner: [TREATMENT_REOPEN_PROOF], analyst: [TREATMENT_ANALYST_WORK_PROOF] },
    },
    {
      operation: "PATCH:/api/v1/risks/{riskId}/treatment",
      family: "risks",
      request: (f) => ({ path: path(f, ""), init: json("PATCH", { field: "treatmentPlan", value: "A matrix plan.", reason: "Matrix change.", base: { value: null } }) }),
      // The treatment owner is refused the change act whatever the body (D-12).
      expect: { ...worker, owner: 403 },
      persistence: trackingPersistence,
      provenBy: { riskOwner: [TREATMENT_CHANGE_PROOF], analyst: [TREATMENT_FIELD_REFUSAL_PROOF] },
      seeAlso: [TREATMENT_FIELD_REFUSAL_PROOF],
    },
  ];
}

const SCIM_SOURCE_ONLY_PROOF = "iam-scim-routes.integration.test.ts › CSRM API tokens, human credentials and forged source headers alone cannot authenticate SCIM";
const SCIM_SOURCE_SCOPE_PROOF = "iam-scim-security.integration.test.ts › human/dev/API/forged-source combinations cannot authenticate or widen valid source scope";

/**
 * SCIM 2.0 operations authenticate only an Identity Source's bearer token (ADR 0005). Every CSRM caller, with or
 * without the CSRM bearer credential and whatever identity it asserts, is refused at the SCIM boundary with 401 before any
 * CSRM policy runs, and no SCIM write is attempted.
 */
function scimRows(): MatrixRow[] {
  const refused: MatrixExpectation = { owner: 401, other: 401, riskOwner: 401, analyst: 401, serviceAgent: 401, noIdentity: 401, noToken: 401, admin: 401 };
  const body = (method: string): RequestInit => ({ method, headers: { "content-type": "application/scim+json" }, body: "{}" });
  const operations: ReadonlyArray<[string, string, RequestInit | undefined]> = [
    ["GET", "/scim/v2/ServiceProviderConfig", undefined],
    ["GET", "/scim/v2/ResourceTypes", undefined],
    ["GET", "/scim/v2/ResourceTypes/{id}", undefined],
    ["GET", "/scim/v2/Schemas", undefined],
    ["GET", "/scim/v2/Schemas/{id}", undefined],
    ["GET", "/scim/v2/Users", undefined],
    ["POST", "/scim/v2/Users", body("POST")],
    ["GET", "/scim/v2/Users/{id}", undefined],
    ["PUT", "/scim/v2/Users/{id}", body("PUT")],
    ["PATCH", "/scim/v2/Users/{id}", body("PATCH")],
    ["DELETE", "/scim/v2/Users/{id}", { method: "DELETE" }],
    ["GET", "/scim/v2/Groups", undefined],
    ["POST", "/scim/v2/Groups", body("POST")],
    ["PUT", "/scim/v2/Groups", body("PUT")],
    ["PATCH", "/scim/v2/Groups", body("PATCH")],
    ["DELETE", "/scim/v2/Groups", { method: "DELETE" }],
    ["GET", "/scim/v2/Groups/{id}", undefined],
    ["POST", "/scim/v2/Groups/{id}", body("POST")],
    ["PUT", "/scim/v2/Groups/{id}", body("PUT")],
    ["PATCH", "/scim/v2/Groups/{id}", body("PATCH")],
    ["DELETE", "/scim/v2/Groups/{id}", { method: "DELETE" }],
  ];
  return operations.map(([method, url, init]) => ({
    operation: `${method}:${url}`,
    family: "identity-provisioning",
    request: (f) => ({ path: url.replace("{id}", encode(f.users.owner)), ...(init ? { init } : {}) }),
    expect: refused,
    seeAlso: [SCIM_SOURCE_ONLY_PROOF, SCIM_SOURCE_SCOPE_PROOF],
  }));
}

/** The rows every served operation and every plugin route must be found in, family by family. */
export const matrixRows: readonly MatrixRow[] = [
  // ---------------------------------------------------------------- assessment requests
  {
    operation: "GET:/api/csrm-assessment-requests",
    family: "assessment-requests",
    request: () => ({ path: "/api/csrm-assessment-requests" }),
    // The My list: owner-scoped for every actor, the analysts included (D-17).
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: ["authorization.integration.test.ts › mounted GET routes enforce owner scope and explicit analyst collection scope"],
    mustNotDisclose: (f, actor) => (actor === "owner"
      ? [f.requests.otherRequestor, "Other request"]
      : actor === "other"
        ? [f.requests.owner, "Owner request"]
        : [f.requests.owner, f.requests.otherRequestor, "Owner request", "Other request"]),
  },
  {
    operation: "POST:/api/csrm-assessment-requests",
    family: "assessment-requests",
    request: (_f, actor) => ({
      path: "/api/csrm-assessment-requests",
      init: json("POST", { data: { requestNumber: `MATRIX-${actor.toUpperCase()}-001`, title: `Matrix request ${actor}`, requestStatus: "draft" } }),
    }),
    // Every identity creates as a Requestor, its birthright, so every created request is the caller's own (T-08-A1).
    expect: everyIdentity(200),
    persistence: (f) => f.harness.snapshot([
      () => f.harness.countRequestsForUser(f.users.owner),
      () => f.harness.countRequestsForUser(f.users.otherRequestor),
      () => f.harness.countRequestsForUser(f.users.analyst),
      () => f.harness.countRequestsForUser(f.users.serviceAnalystAgent),
      () => f.harness.countRequestsForUser(f.users.riskOwner),
    ]),
    provenBy: {
      riskOwner: [RISK_OWNER_BIRTHRIGHT_PROOF],
      owner: [REQUEST_CREATE_PROOF],
      other: [REQUEST_WRITES_PROOF],
      analyst: [REQUEST_WRITES_PROOF, REQUEST_CREATE_OWNER_BOUND_PROOF, OWN_REQUEST_LISTED_PROOF],
      serviceAgent: [REQUEST_WRITES_PROOF, REQUEST_CREATE_OWNER_BOUND_PROOF, OWN_REQUEST_LISTED_PROOF],
      admin: [ADMIN_BIRTHRIGHT_PROOF],
    },
  },
  {
    operation: "GET:/api/csrm-assessment-requests/{id}",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/csrm-assessment-requests/${encode(f.requests.owner)}` }),
    expect: OWNER_REQUEST_AGENT_DENIED_403,
    exercisesAllowed: true,
    mustNotDisclose: (f, actor) => (requestOutsider(actor) ? [f.requests.owner, "Owner request"] : []),
    variants: [{
      label: PARTICIPANT_REQUEST_LABEL,
      request: (f) => ({ path: `/api/csrm-assessment-requests/${encode(f.participant.request)}` }),
      expect: OWNER_REQUEST_AGENT_DENIED_403,
      exercisesAllowed: true,
      mustNotDisclose: participantRequestSecrets,
    }],
  },
  {
    operation: "PUT:/api/csrm-assessment-requests/{id}",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/csrm-assessment-requests/${encode(f.requests.owner)}`, init: json("PUT", { data: { title: "Cross requestor update" } }) }),
    // The analysts reach any request, but write only the published update body and never its owner (T-08-A2).
    expect: OWNER_REQUEST_AGENT_DENIED_403,
    persistence: (f) => f.harness.snapshot([() => f.harness.getRequest(f.requests.owner)]),
    provenBy: {
      owner: [REQUEST_UPDATE_PROOF],
      analyst: [REQUEST_UPDATE_PROOF, REQUEST_UPDATE_KEEPS_OWNER_PROOF, REQUEST_UPDATE_PUBLISHED_BODY_PROOF],
    },
    mustNotDisclose: (f, actor) => (requestOutsider(actor) ? [f.requests.owner, "Owner request"] : []),
  },
  {
    operation: "DELETE:/api/csrm-assessment-requests/{id}",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/csrm-assessment-requests/${encode(f.requests.owner)}`, init: { method: "DELETE" } }),
    // The birthright holds no delete grant: an owning Requestor is refused before the human analyst removes the
    // record. Phase 12 D-33 withdrew the service agent's delete grant.
    expect: humanAnalystOnly(204),
    persistence: (f) => f.harness.snapshot([() => f.harness.getRequest(f.requests.owner)]),
    provenBy: { analyst: [REQUEST_DELETE_PROOF] },
    mustNotDisclose: (f, actor) => (actor === "other" || actor === "serviceAgent" || actor === "noIdentity" || actor === "noToken" || actor === "admin" ? [f.requests.owner, "Owner request"] : []),
  },
  {
    operation: "GET:/api/v1/assessment_requests",
    family: "assessment-requests",
    request: () => ({ path: "/api/v1/assessment_requests?pagination[page]=1&pagination[pageSize]=10" }),
    // The analyst review queue carries the wider grant and is deliberately not a My list.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["assessment-workflow.integration.test.ts › mounted analyst review queue denies ungranted actors and rejects query expansion safely"],
  },
  {
    operation: "POST:/api/v1/assessment_requests/{requestId}/revert_to_draft",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/revert_to_draft`, init: json("POST", { reason: "Matrix revert" }) }),
    // Granted to the Requestor birthright and the human analyst: the service agent holds neither the explicit grant nor the record.
    expect: { owner: 200, other: 403, riskOwner: 403, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 403 },
    persistence: (f) => f.harness.snapshot([() => f.harness.getRequest(f.workflow.requests.submitted)]),
    provenBy: { owner: [REQUEST_REVERT_PROOF], analyst: [REQUEST_REVERT_PROOF] },
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.workflow.requests.submitted, "Submitted request"]),
  },
  {
    operation: "PUT:/api/v1/assessment_requests/{requestId}/assignee",
    family: "assessment-requests",
    request: (f) => ({
      path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/assignee`,
      init: json("PUT", { data: { analyst: f.users.analyst, expectedAnalyst: null } }),
    }),
    // Phase 13 (G-1, D-30): granted to the human Security Analyst alone and human-only, so the Requestor who raised
    // the request, the other Requestor and the service agent are refused before anything is read or written.
    expect: humanAnalystOnly(200),
    persistence: (f) => f.harness.snapshot([
      () => f.harness.getRequest(f.workflow.requests.submitted),
      () => f.harness.getRequestAssignment(f.workflow.requests.submitted),
    ]),
    provenBy: { analyst: [REQUEST_ASSIGNMENT_PROOF] },
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.workflow.requests.submitted, "Submitted request"]),
  },
  {
    operation: "GET:/api/v1/assessment_requests/{requestId}/assignable_analysts",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/assignable_analysts` }),
    // Phase 13 (D-06, D-07): who may hold the request, read by the human Security Analyst alone; the Requestor who
    // raised it, the other Requestor and the service agent are refused before any person is read.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: [REQUEST_ASSIGNABLE_ANALYSTS_PROOF],
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.workflow.requests.submitted, "Submitted request", "Bob Doe", "Second Analyst"]),
  },
  {
    operation: "GET:/api/v1/assessment_requests/{requestId}/notes",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/notes` }),
    // Phase 13 (D-23): canUseRequestNotes decides in the controller; a caller who may not use the notes learns only 404.
    expect: REQUEST_NOTES_READERS,
    exercisesAllowed: true,
    seeAlso: [REQUEST_NOTES_EXCHANGE_PROOF, REQUEST_NOTES_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.workflow.requests.submitted, "Submitted request"]),
    variants: [{
      label: PARTICIPANT_REQUEST_LABEL,
      request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.participant.request)}/notes` }),
      expect: REQUEST_NOTES_READERS,
      exercisesAllowed: true,
      mustNotDisclose: participantRequestSecrets,
    }],
  },
  {
    operation: "POST:/api/v1/assessment_requests/{requestId}/notes",
    family: "assessment-requests",
    request: (f, actor) => ({
      path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/notes`,
      init: json("POST", { data: { body: `Matrix note from ${actor}` } }),
    }),
    // Phase 13 (D-21, D-23): a note is append-only, so the matrix never adds one; the mounted exchange proves both writers.
    expect: REQUEST_NOTES_READERS,
    persistence: requestNotesPersistence,
    provenBy: { owner: [REQUEST_NOTES_EXCHANGE_PROOF], analyst: [REQUEST_NOTES_EXCHANGE_PROOF] },
    seeAlso: [REQUEST_NOTES_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.workflow.requests.submitted, "Submitted request"]),
  },
  {
    operation: "POST:/api/v1/assessment_requests/{requestId}/notes/read",
    family: "assessment-requests",
    request: (f) => ({
      path: `/api/v1/assessment_requests/${encode(f.notes.request)}/notes/read`,
      init: json("POST", { data: { throughNoteId: f.notes.note } }),
    }),
    // Phase 13 (D-24): the read state is personal and advances only through this call; the mounted exchange proves both readers.
    // WR-203: the note is real, so the 404 for the other Requestor and the service agent is the reader rule's alone.
    expect: REQUEST_NOTES_READERS,
    persistence: seededNotePersistence,
    provenBy: { owner: [REQUEST_NOTES_EXCHANGE_PROOF], analyst: [REQUEST_NOTES_EXCHANGE_PROOF] },
    seeAlso: [REQUEST_NOTES_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.notes.request, f.notes.note, "Matrix notes request"]),
  },
  {
    operation: "PUT:/api/v1/assessment_requests/{requestId}/notes/{noteId}/ai_input",
    family: "assessment-requests",
    request: (f) => ({
      path: `/api/v1/assessment_requests/${encode(f.notes.request)}/notes/${encode(f.notes.note)}/ai_input`,
      init: json("PUT", { data: { changesAiInputs: true } }),
    }),
    // Phase 13 (D-26, D-30): granted to the human Security Analyst alone and human-only, so the Requestor who raised the
    // request, the other Requestor and the service agent are refused before anything is read or written.
    expect: humanAnalystOnly(200),
    persistence: seededNotePersistence,
    provenBy: { analyst: [REQUEST_NOTE_AI_INPUT_PROOF] },
    seeAlso: [REQUEST_NOTE_AI_INPUT_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.notes.request, f.notes.note, "Matrix notes request"]),
  },
  {
    operation: "GET:/api/v1/assessment_requests/{requestId}/attachments",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.attachments.draft)}/attachments` }),
    // Phase 14 (D-18): canUseRequestNotes decides in the controller; a caller who may not read the files learns only 404.
    expect: REQUEST_NOTES_READERS,
    exercisesAllowed: true,
    seeAlso: [REQUEST_ATTACHMENT_LIST_PROOF, REQUEST_ATTACHMENT_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.attachments.draft, "Matrix attachments draft"]),
    variants: [{
      label: PARTICIPANT_REQUEST_LABEL,
      request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.participant.request)}/attachments` }),
      expect: REQUEST_NOTES_READERS,
      exercisesAllowed: true,
      mustNotDisclose: participantRequestSecrets,
    }],
  },
  {
    operation: "POST:/api/v1/assessment_requests/{requestId}/attachments",
    family: "assessment-requests",
    request: (f, actor) => ({ path: `/api/v1/assessment_requests/${encode(f.attachments.draft)}/attachments`, init: attachmentUpload(actor) }),
    // Phase 14 (D-16, D-18): Jane adds to her draft (proven mounted); a Security Analyst does not work on a draft (409
    // REQUEST_NOT_SUBMITTED, nothing written); the other Requestor and the service agent learn only 404.
    expect: { owner: 201, other: 404, riskOwner: 404, analyst: 409, serviceAgent: 404, noIdentity: 403, admin: 404 },
    persistence: requestAttachmentsPersistence,
    provenBy: { owner: [REQUEST_ATTACHMENT_UPLOAD_PROOF] },
    seeAlso: [REQUEST_ATTACHMENT_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.attachments.draft, "Matrix attachments draft"]),
  },
  {
    operation: "GET:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/content",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.attachments.draft)}/attachments/${encode(f.attachments.attachment)}/content` }),
    // Phase 14 (D-18, D-23): the file's readers download it; the other Requestor and the service agent learn only 404,
    // and none of them receives a byte of the stored file.
    expect: REQUEST_NOTES_READERS,
    exercisesAllowed: true,
    seeAlso: [REQUEST_ATTACHMENT_DOWNLOAD_PROOF, REQUEST_ATTACHMENT_DOWNLOAD_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.attachments.draft, f.attachments.attachment, "Matrix attachments draft", "Seeded attachment 1 on"]),
  },
  {
    operation: "PUT:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/removal",
    family: "assessment-requests",
    request: (f) => ({
      path: `/api/v1/assessment_requests/${encode(f.attachments.draft)}/attachments/${encode(f.attachments.attachment)}/removal`,
      init: json("PUT", { data: { removed: true } }),
    }),
    // Phase 14 (D-16, D-18 to D-20): Jane removes her own draft's file (proven mounted, so the download row keeps its file);
    // a Security Analyst does not work on a draft (409 REQUEST_NOT_SUBMITTED, nothing written); the other Requestor and the
    // service agent learn only 404.
    expect: { owner: 200, other: 404, riskOwner: 404, analyst: 409, serviceAgent: 404, noIdentity: 403, admin: 404 },
    persistence: requestAttachmentsPersistence,
    provenBy: { owner: [REQUEST_ATTACHMENT_REMOVAL_PROOF] },
    seeAlso: [REQUEST_ATTACHMENT_REMOVAL_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.attachments.draft, f.attachments.attachment, "Matrix attachments draft", "Seeded attachment 1 on"]),
  },
  {
    operation: "PUT:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_input",
    family: "assessment-requests",
    request: (f) => ({
      path: `/api/v1/assessment_requests/${encode(f.attachments.draft)}/attachments/${encode(f.attachments.attachment)}/ai_input`,
      init: json("PUT", { data: { included: true } }),
    }),
    // Phase 14 (D-30, D-38): granted to the human Security Analyst alone and human-only, so the Requestor who raised the
    // request, the other Requestor and the service agent are refused before anything is read or written. The analyst's
    // 200 is proven mounted on a submitted request (this row's draft would answer 409 REQUEST_NOT_SUBMITTED).
    expect: humanAnalystOnly(200),
    persistence: requestAttachmentsPersistence,
    provenBy: { analyst: [REQUEST_ATTACHMENT_AI_INPUT_PROOF] },
    seeAlso: [REQUEST_ATTACHMENT_AI_INPUT_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.attachments.draft, f.attachments.attachment, "Matrix attachments draft", "Seeded attachment 1 on"]),
  },
  {
    operation: "GET:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_text",
    family: "assessment-requests",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.attachments.draft)}/attachments/${encode(f.attachments.attachment)}/ai_text` }),
    // Phase 14 (D-31, D-38): the stored text an included file sends, for the human Security Analyst alone; everyone else
    // is refused before the file is read. The analyst's 200 is proven mounted on an included file.
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [REQUEST_ATTACHMENT_AI_INPUT_PROOF] },
    seeAlso: [REQUEST_ATTACHMENT_AI_INPUT_REFUSAL_PROOF],
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.attachments.draft, f.attachments.attachment, "Matrix attachments draft", "Seeded attachment 1 on"]),
  },
  {
    operation: "GET:/api/v1/my_requests/status_summary",
    family: "assessment-requests",
    request: () => ({ path: "/api/v1/my_requests/status_summary" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: ["request-status-summary.integration.test.ts › mounted request status summary counts only the caller's own requests, for every actor"],
    ownedRecordTotal: ownedByRequestorsOnly,
  },
  {
    // Phase 22 (22-10; D-19, D-02): the request form's lists, read through the Requestor birthright by every identity,
    // the Admin and the service identity included, as its own requests are; it discloses only the lists every active
    // user reads.
    operation: "GET:/api/v1/assessment_requests/form_metadata",
    family: "assessment-requests",
    request: () => ({ path: "/api/v1/assessment_requests/form_metadata" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
  },
  {
    operation: "GET:/api/v1/my_requests",
    family: "assessment-requests",
    request: () => ({ path: "/api/v1/my_requests?pageSize=50" }),
    // The caller's own requests with who holds each one: owner-scoped for every actor, the analysts included (D-03).
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: ["my-requests.integration.test.ts › every actor lists only the requests it raised, an analyst from the Requestor's side (D-03, T-11-05, T-11-27)"],
    ownedRecordTotal: ownedByRequestorsOnly,
    mustNotDisclose: (f, actor) => {
      const owner = [f.requests.owner, ...Object.values(f.workflow.requests), "Owner request", "Submitted request"];
      const other = [f.requests.otherRequestor, "Other request"];
      if (actor === "owner") return other;
      if (actor === "other") return owner;
      return [...owner, ...other];
    },
  },
  // ---------------------------------------------------------------- questionnaires
  {
    operation: "GET:/api/v1/my_questionnaires",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/my_questionnaires" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-workflow.integration.test.ts › mounted questionnaire reads enforce owner and explicit analyst scope"],
    mustNotDisclose: (f, actor) => {
      const { ownerDraft, ownerSubmitted, otherDraft } = f.questionnaires.questionnaires;
      if (actor === "owner") return [otherDraft, "Other Requestor questionnaire", "Other Requestor secret draft"];
      if (actor === "other") return [ownerDraft, ownerSubmitted, "Owner draft questionnaire", "Owner submitted questionnaire"];
      return [ownerDraft, ownerSubmitted, otherDraft];
    },
  },
  {
    operation: "GET:/api/v1/my_questionnaires/status_summary",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/my_questionnaires/status_summary" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-workflow.integration.test.ts › mounted questionnaire status filtering keeps authorized rows and totals on one computed-state path"],
    ownedRecordTotal: ownedByRequestorsOnly,
  },
  {
    operation: "GET:/api/v1/questionnaires",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaires" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-workflow.integration.test.ts › mounted questionnaire reads enforce owner and explicit analyst scope"],
  },
  {
    // 19-08 (D-02, D-13, D-16): the questionnaire review list's export, human analyst only; the service agent, which holds
    // no list read since Phase 22 D-09, is refused by grant as well as by both refusal sets. The analyst's file, equal to the list's pages, is
    // proven by the export file.
    operation: "GET:/api/v1/questionnaires/export",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaires/export?format=csv" }),
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [QUESTIONNAIRES_EXPORT_PROOF] },
    seeAlso: [QUESTIONNAIRES_EXPORT_DENIAL_PROOF, QUESTIONNAIRE_AND_ALERT_EXPORT_QUERY_PROOF],
  },
  {
    // 19-08 (D-02, D-04, D-13, D-16): the caller's own questionnaires as a file, through the Requestor birthright,
    // owner-scoped for every person; the service agent holds the grant through its birthright and is refused by
    // SERVICE_IDENTITY_REFUSED_OPERATIONS. Each person's file, holding only their own questionnaires, is proven by the
    // export file.
    operation: "GET:/api/v1/my_questionnaires/export",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/my_questionnaires/export?format=csv" }),
    expect: { owner: 200, other: 200, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 200 },
    provenBy: { owner: [MY_QUESTIONNAIRES_EXPORT_PROOF], other: [MY_QUESTIONNAIRES_EXPORT_PROOF], riskOwner: [RISK_OWNER_BIRTHRIGHT_PROOF], analyst: [MY_QUESTIONNAIRES_EXPORT_PROOF], admin: [ADMIN_BIRTHRIGHT_PROOF] },
    seeAlso: [MY_QUESTIONNAIRES_EXPORT_DENIAL_PROOF, QUESTIONNAIRE_AND_ALERT_EXPORT_QUERY_PROOF],
  },
  {
    operation: "GET:/api/v1/questionnaires/review_summary",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaires/review_summary" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
  },
  {
    operation: "GET:/api/v1/questionnaires/{questionnaireId}",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerDraft)}` }),
    expect: OWNER_READ_OTHER_DENIED_403,
    exercisesAllowed: true,
    mustNotDisclose: (f, actor) => (requestOutsider(actor)
      ? [f.questionnaires.questionnaires.ownerDraft, "Owner draft questionnaire", "Jane secret draft"]
      : []),
    variants: [{
      label: PARTICIPANT_REQUEST_LABEL,
      request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.participantQuestionnaire.questionnaire)}` }),
      expect: OWNER_READ_OTHER_DENIED_403,
      exercisesAllowed: true,
      mustNotDisclose: participantQuestionnaireSecrets,
    }],
  },
  {
    operation: "GET:/api/v1/questionnaires/{questionnaireId}/questions",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerDraft)}/questions` }),
    expect: OWNER_READ_OTHER_DENIED_403,
    exercisesAllowed: true,
    mustNotDisclose: (f, actor) => (requestOutsider(actor)
      ? [f.questionnaires.questionnaires.ownerDraft, f.questionnaires.questions.ownerDraft, "Jane secret draft", "Owner draft question"]
      : []),
    variants: [{
      label: PARTICIPANT_REQUEST_LABEL,
      request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.participantQuestionnaire.questionnaire)}/questions` }),
      expect: OWNER_READ_OTHER_DENIED_403,
      exercisesAllowed: true,
      mustNotDisclose: participantQuestionnaireSecrets,
    }],
  },
  {
    operation: "PATCH:/api/v1/questionnaires/{questionnaireId}/answers",
    family: "questionnaires",
    request: (f) => ({
      path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerDraft)}/answers`,
      init: json("PATCH", { answers: [{ questionKey: "owner-draft", value: "forged by the matrix" }] }),
    }),
    // Granted to the Requestor birthright only: the analysts hold no explicit grant and own no questionnaire.
    expect: { owner: 200, other: 403, riskOwner: 403, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 403 },
    persistence: (f) => f.harness.snapshot([
      () => f.harness.getQuestionnaire(f.questionnaires.questionnaires.ownerDraft),
      () => f.harness.getQuestion(f.questionnaires.questions.ownerDraft),
    ]),
    provenBy: { owner: [QUESTIONNAIRE_MUTATION_PROOF] },
    mustNotDisclose: (f, actor) => (notOwner(actor) ? [f.questionnaires.questionnaires.ownerDraft, "Jane secret draft"] : []),
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/submit",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerDraft)}/submit`, init: { method: "POST" } }),
    expect: { owner: 200, other: 403, riskOwner: 403, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 403 },
    persistence: (f) => f.harness.snapshot([
      () => f.harness.getQuestionnaire(f.questionnaires.questionnaires.ownerDraft),
      () => f.harness.getQuestion(f.questionnaires.questions.ownerDraft),
    ]),
    provenBy: { owner: [QUESTIONNAIRE_MUTATION_PROOF] },
    mustNotDisclose: (f, actor) => (notOwner(actor) ? [f.questionnaires.questionnaires.ownerDraft, "Jane secret draft"] : []),
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/revert_to_draft",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerSubmitted)}/revert_to_draft`, init: json("POST", { reason: "Matrix revert" }) }),
    expect: { owner: 200, other: 403, riskOwner: 403, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 403 },
    persistence: (f) => f.harness.snapshot([
      () => f.harness.getQuestionnaire(f.questionnaires.questionnaires.ownerSubmitted),
      () => f.harness.getQuestion(f.questionnaires.questions.ownerSubmitted),
    ]),
    provenBy: { owner: [QUESTIONNAIRE_REVERT_PROOF], analyst: [QUESTIONNAIRE_REVERT_PROOF] },
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "analyst" ? [] : [f.questionnaires.questionnaires.ownerSubmitted, "Owner submitted questionnaire"]),
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/release",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.governance.questionnaires.unreleased)}/release`, init: { method: "POST" } }),
    expect: humanAnalystOnly(200),
    persistence: (f) => f.harness.snapshot([() => f.harness.getQuestionnaire(f.governance.questionnaires.unreleased)]),
    provenBy: { analyst: ["questionnaire-governance.integration.test.ts › mounted questionnaire release gates the Requestor and is human-analyst only"] },
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.governance.questionnaires.unreleased, "Governance unreleased questionnaire"] : []),
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/return_to_review",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.governance.questionnaires.released)}/return_to_review`, init: json("POST", { reason: "Matrix return to review" }) }),
    expect: humanAnalystOnly(200),
    persistence: (f) => f.harness.snapshot([() => f.harness.getQuestionnaire(f.governance.questionnaires.released)]),
    provenBy: { analyst: ["questionnaire-governance.integration.test.ts › mounted return to review is analyst-only, audited, and restores submitted answers as drafts"] },
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.governance.questionnaires.released, "Governance released questionnaire"] : []),
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/questions",
    family: "questionnaires",
    request: (f) => ({
      path: `/api/v1/questionnaires/${encode(f.governance.questionnaires.editable)}/questions`,
      init: json("POST", { questionText: "Matrix question", answerType: "Text", questionKey: "matrix-question", section: { key: "context", title: "Context", order: 1 }, order: 9, required: false }),
    }),
    expect: humanAnalystOnly(201),
    persistence: (f) => f.harness.snapshot([
      () => f.harness.getQuestionnaire(f.governance.questionnaires.editable),
      () => f.harness.getQuestion(f.governance.questions.editable),
    ]),
    provenBy: { analyst: [QUESTION_MUTATION_PROOF] },
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.governance.questionnaires.editable, "Governance editable questionnaire"] : []),
  },
  {
    operation: "PATCH:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
    family: "questionnaires",
    request: (f) => ({
      path: `/api/v1/questionnaires/${encode(f.governance.questionnaires.editable)}/questions/${encode(f.governance.questions.editable)}`,
      init: json("PATCH", { questionText: "Matrix edit" }),
    }),
    expect: humanAnalystOnly(200),
    persistence: (f) => f.harness.snapshot([() => f.harness.getQuestion(f.governance.questions.editable)]),
    provenBy: { analyst: [QUESTION_MUTATION_PROOF] },
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.governance.questions.editable, "Governance question EDITABLE"] : []),
  },
  {
    operation: "DELETE:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
    family: "questionnaires",
    request: (f) => ({
      path: `/api/v1/questionnaires/${encode(f.governance.questionnaires.editable)}/questions/${encode(f.governance.questions.editable)}`,
      init: { method: "DELETE" },
    }),
    expect: humanAnalystOnly(200),
    persistence: (f) => f.harness.snapshot([() => f.harness.getQuestion(f.governance.questions.editable)]),
    provenBy: { analyst: [QUESTION_MUTATION_PROOF] },
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.governance.questions.editable, "Governance question EDITABLE"] : []),
  },
  {
    operation: "POST:/api/v1/assessment_requests/{requestId}/generate_questionnaire",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/generate_questionnaire`, init: { method: "POST" } }),
    expect: humanAnalystOnly(202),
    persistence: (f) => f.harness.snapshot([() => f.harness.getRequest(f.workflow.requests.submitted)]),
    provenBy: { analyst: ["questionnaire-generation.integration.test.ts › mounted questionnaire generation keeps completed relations populated and job reads actor-scoped"] },
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.workflow.requests.submitted, "Submitted request"] : []),
  },
  {
    operation: "POST:/api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/start_questionnaire_without_ai`, init: json("POST", {}) }),
    // Phase 22 (22-14; G-20; D-02, D-22): the assigned human Security Analyst alone, and only while generation is refused
    // or unavailable. Generation is allowed for this shared request, so the analyst's start is refused with
    // MANUAL_START_NOT_AVAILABLE (or REQUEST_UNASSIGNED before the assignee row), writing nothing; every other caller is
    // refused before the request is read.
    expect: humanAnalystOnly(409),
    persistence: (f) => f.harness.snapshot([() => f.harness.getRequest(f.workflow.requests.submitted)]),
    seeAlso: ["manual-start.integration.test.ts › Bob, the assignee, starts a questionnaire without AI after the Admin's ceiling refuses generation: an empty questionnaire with the internal started-without-ai entry, no run, no stage row and the request still submitted (G-20; D-22, D-23; P22-E1 item 6)"],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.workflow.requests.submitted, "Submitted request"] : []),
  },
  {
    operation: "GET:/api/v1/questionnaire_generation_jobs/{jobId}",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaire_generation_jobs/matrix-unknown-job" }),
    // The human analyst alone reaches the job read, which answers an unknown job with 404 and no enumeration. D-18:
    // any human Security Analyst on the request reads a job someone else started (the second analyst's mounted 200).
    expect: humanAnalystOnly(404),
    seeAlso: ["questionnaire-generation.integration.test.ts › mounted analysts share a request's running job and any analyst follows it by id (D-18)"],
  },
  {
    operation: "POST:/api/v1/questionnaire_generation_jobs/{jobId}/retry",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaire_generation_jobs/matrix-unknown-job/retry", init: { method: "POST" } }),
    expect: humanAnalystOnly(404),
    seeAlso: ["questionnaire-generation.integration.test.ts › mounted second analyst retries Bob's failed questionnaire generation and the retry is theirs (D-18)"],
  },
  {
    operation: "GET:/api/v1/assessment_requests/{requestId}/generation_jobs",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.workflow.requests.submitted)}/generation_jobs` }),
    // D-25, D-47: every human analyst reads a request's current generation jobs; nobody else does.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-generation.integration.test.ts › mounted request generation read answers no jobs, an unknown request and every refused caller"],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.workflow.requests.submitted, "Submitted request"] : []),
    variants: [{
      label: PARTICIPANT_REQUEST_LABEL,
      request: (f) => ({ path: `/api/v1/assessment_requests/${encode(f.participant.request)}/generation_jobs` }),
      expect: humanAnalystOnly(200),
      exercisesAllowed: true,
      mustNotDisclose: participantRequestSecrets,
    }],
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/generate_assessment",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerSubmitted)}/generate_assessment`, init: { method: "POST" } }),
    // Phase 12 D-32: every AI run names an accountable human, so the service agent is refused before any write.
    expect: humanAnalystOnly(202),
    persistence: (f) => f.harness.snapshot([() => f.harness.getQuestionnaire(f.questionnaires.questionnaires.ownerSubmitted)]),
    provenBy: {
      analyst: ["authorization.integration.test.ts › mounted route requires a token before IdamBox authorization", DRAFT_GENERATION_PROOF],
    },
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "other" || actor === "serviceAgent" || actor === "noIdentity" || actor === "noToken" || actor === "admin"
      ? [f.questionnaires.questionnaires.ownerSubmitted, "Owner submitted questionnaire"]
      : []),
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaires.questionnaires.ownerSubmitted)}/start_assessment_without_ai`, init: json("POST", {}) }),
    // Phase 22 (22-14; G-20; D-02, D-22): the assigned human Security Analyst alone, and only while draft generation is
    // refused or unavailable. The shared questionnaire's draft is allowed (or already queued), so the analyst's start is
    // refused with a 409, writing nothing; every other caller is refused before the questionnaire is read.
    expect: humanAnalystOnly(409),
    persistence: (f) => f.harness.snapshot([() => f.harness.getQuestionnaire(f.questionnaires.questionnaires.ownerSubmitted)]),
    seeAlso: ["manual-start.integration.test.ts › Bob, the assignee, starts an assessment draft without AI after the latest draft run failed: an empty draft with the manual start member, the request risk-assessment-drafted, no new run and no stage row (G-20; D-22, D-23; ruling 21)"],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.questionnaires.questionnaires.ownerSubmitted, "Owner submitted questionnaire"] : []),
  },
  // ---------------------------------------------------------------- assessments and draft jobs
  {
    operation: "GET:/api/v1/risk_assessments",
    family: "assessments",
    request: () => ({ path: "/api/v1/risk_assessments" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["assessment-workflow.integration.test.ts › mounted analyst assessment list accepts closed within its scope while the owner list stays released-only"],
  },
  {
    operation: "GET:/api/v1/risk_assessments/status_summary",
    family: "assessments",
    request: () => ({ path: "/api/v1/risk_assessments/status_summary" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.complete)}` }),
    // An unauthorised assessment read is 404 by design: the other Requestor learns nothing of the record's existence.
    // The legacy released record (no gate): its Requestor reads it, and a risk owner named on none of it does not (D-23).
    // Phase 22 D-09 (22-16): the service agent holds only the birthright, so it reads as Maya does.
    expect: { owner: 200, other: 404, riskOwner: 404, analyst: 200, serviceAgent: 404, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: ["assessment-workflow.integration.test.ts › mounted Requestor reads require owner scope and the complete release aggregate", PARTICIPANT_DETAIL_PROOF],
    variants: [{
      label: "participant assessment released for response",
      request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}` }),
      expect: PARTICIPANT_READERS,
      exercisesAllowed: true,
    }],
    mustNotDisclose: (f, actor) => (requestOutsider(actor)
      ? [f.assessments.releaseFacts.complete, "ASM-2026-FULL07", "Assessment release fixture FULL07"]
      : []),
  },
  {
    // 19-10 (D-14 to D-16, D-21): the released assessment as a file, granted to role.security_analyst and role.requestor
    // and decided by the one record-read check: its Requestor and any analyst export it, and another Requestor gets the
    // missing record's 404, as at the released read. The service agent holds the grant through its birthright and is
    // refused by SERVICE_IDENTITY_REFUSED_OPERATIONS. Each file is proven by the export file.
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/export",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.complete)}/export?format=xlsx` }),
    expect: { owner: 200, other: 404, riskOwner: 404, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 404 },
    provenBy: { owner: [RELEASED_EXPORT_PROOF, RELEASED_EXPORT_TABLE_PROOF], analyst: [RELEASED_EXPORT_SAME_TABLES_PROOF, RELEASED_EXPORT_TABLE_PROOF] },
    seeAlso: [RELEASED_EXPORT_NOT_FOUND_PROOF, RELEASED_EXPORT_NOT_RELEASED_PROOF, RELEASED_EXPORT_DENIAL_PROOF, PARTICIPANT_EXPORT_PROOF],
    // Phase 17 (17-08; D-29, D-75; T-17-21): the export follows the participant read. Before release every reader of the
    // shared assessment (Jane, the risk owner, the analyst) is refused for what it is, 409 ASSESSMENT_NOT_RELEASED;
    // Maya takes no part and gets the missing record's 404. Once released, each participant's file is proven mounted.
    variants: [{
      label: "participant assessment released for response",
      request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/export?format=xlsx` }),
      expect: { owner: 409, other: 404, riskOwner: 409, analyst: 409, serviceAgent: 403, noIdentity: 403, admin: 404 },
    }],
    mustNotDisclose: (f, actor) => (outsider(actor)
      ? [f.assessments.releaseFacts.complete, "ASM-2026-FULL07", "Assessment release fixture FULL07"]
      : []),
  },
  {
    // 19-10 (D-04, D-05, D-13): the analyst Risk assessments list as a file, human analyst only, with the list read; the
    // service agent is refused by both refusal sets. The analyst's file, equal to the list's pages, is proven by the export file.
    operation: "GET:/api/v1/risk_assessments/export",
    family: "assessments",
    request: () => ({ path: "/api/v1/risk_assessments/export?format=csv" }),
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [RISK_ASSESSMENTS_EXPORT_PROOF] },
    seeAlso: [RISK_ASSESSMENTS_EXPORT_DENIAL_PROOF],
  },
  {
    // 19-10 (D-04, D-13, D-14): My risk assessments as a file, through the Requestor birthright, for every person; the
    // service agent holds the grant through its birthright and is refused by SERVICE_IDENTITY_REFUSED_OPERATIONS. Phase 17
    // (17-08; D-28, D-75): each person's file holds exactly their list's rows, every participation they may read now, the
    // risk owner's included; each file is proven by the export file.
    operation: "GET:/api/v1/my_risk_assessments/export",
    family: "assessments",
    request: () => ({ path: "/api/v1/my_risk_assessments/export?format=csv" }),
    expect: { owner: 200, other: 200, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 200 },
    provenBy: { owner: [MY_RISK_ASSESSMENTS_EXPORT_PROOF], other: [MY_RISK_ASSESSMENTS_EXPORT_PROOF], riskOwner: [RISK_OWNER_BIRTHRIGHT_PROOF, RISK_OWNER_MY_EXPORT_PROOF], analyst: [MY_RISK_ASSESSMENTS_EXPORT_PROOF], admin: [ADMIN_BIRTHRIGHT_PROOF] },
    seeAlso: [MY_RISK_ASSESSMENTS_EXPORT_DENIAL_PROOF],
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/risks",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.complete)}/risks` }),
    // Phase 22 D-09 (22-16): the service agent holds only the birthright, so it reads as Maya does.
    expect: { owner: 200, other: 404, riskOwner: 404, analyst: 200, serviceAgent: 404, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [PARTICIPANT_LIST_PROOF],
    variants: [{
      label: "participant assessment released for response",
      request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/risks` }),
      expect: PARTICIPANT_READERS,
      exercisesAllowed: true,
    }],
    mustNotDisclose: (f, actor) => (requestOutsider(actor) ? [f.assessments.releaseFacts.complete, f.assessments.aggregate.risk, "Mounted aggregate risk"] : []),
  },
  {
    operation: "PATCH:/api/v1/risk_assessments/{assessmentId}",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.unreleased)}`, init: json("PATCH", { summary: "Matrix edit" }) }),
    expect: humanAnalystOnly(200),
    persistence: (f) => f.harness.snapshot([() => f.harness.getAssessment(f.assessments.releaseFacts.unreleased)]),
    provenBy: {
      analyst: ["assessment-workflow.integration.test.ts › mounted analyst assessment metadata routes are bounded and transition the first accepted edit once"],
    },
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.assessments.releaseFacts.unreleased, "Assessment release fixture NONE00"]),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/release",
    family: "assessments",
    // Phase 17.1 (17.1-10): release and close, with its body naming the acceptance round and its newest decision.
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.unreleased)}/release`, init: json("POST", { roundNumber: 1, lastDecisionId: "matrix-decision" }) }),
    // The seven callers: the birthright holds no release grant, so Jane, the other Requestor (Maya) and the risk owner
    // are refused by the policy (403, never a 404 here); the service agent by grant since Phase 22 D-09 (403); a caller
    // with no identity or no token is 403; and the assigned analyst is refused by release and close's own rules (409:
    // the fixture has no open acceptance round, so nothing is decided).
    expect: { owner: 403, other: 403, riskOwner: 403, analyst: 409, serviceAgent: 403, noIdentity: 403, admin: 403 },
    persistence: (f) => f.harness.snapshot([
      () => f.harness.getAssessment(f.assessments.releaseFacts.unreleased),
      () => f.harness.getRequest(f.assessments.requests.complete),
    ]),
    seeAlso: ["release-and-close.integration.test.ts › every caller but the assignee is refused: the second analyst 403 NOT_ASSIGNED_ANALYST, the requesting analyst 403 OWN_REQUEST, an unassigned request 409 REQUEST_UNASSIGNED, and Jane, the risk owner and the service identity 403 by grant, each with persistence deep-equal (D-42; T-17.1-37)"],
    mustNotDisclose: (f, actor) => (actor === "analyst" ? [] : [f.assessments.releaseFacts.unreleased, "Assessment release fixture NONE00"]),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risks",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.unreleased)}/risks`, init: json("POST", { riskStatement: "Matrix risk" }) }),
    expect: humanAnalystOnly(201),
    persistence: (f) => f.harness.snapshot([() => f.harness.countRisksForAssessment(f.assessments.releaseFacts.unreleased)]),
    provenBy: {
      analyst: ["assessment-workflow.integration.test.ts › mounted contextual Risk routes cover the frozen writable surface and bounded references"],
    },
    // Phase 17.1 code review BA-01 (D-15, D-59): naming the executive approver on create is human-only too. The service
    // identity's field refusal (403) answers first; the analyst's unrated Risk needs no approver (409, rolled back).
    variants: [{
      label: "naming the executive approver",
      request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.assessments.releaseFacts.unreleased)}/risks`, init: json("POST", { riskStatement: "Matrix risk", executiveApprover: f.users.owner }) }),
      expect: humanAnalystOnly(409),
      seeAlso: [EXECUTIVE_APPROVER_FIELD_DENIAL_PROOF],
    }],
  },
  {
    operation: "GET:/api/v1/assessment_draft_jobs/{jobId}",
    family: "assessments",
    request: () => ({ path: "/api/v1/assessment_draft_jobs/matrix-unknown-job" }),
    // The human analyst alone reaches the job read (D-32), which answers an unknown job with 404 and no enumeration;
    // D-18: any human Security Analyst on the request reads and retries a job someone else started.
    expect: humanAnalystOnly(404),
    seeAlso: ["assessment-workflow.integration.test.ts › mounted provider failures are safe, observable, and retryable without enumeration", "assessment-workflow.integration.test.ts › mounted second analyst follows and retries Bob's failed draft job and the retry is theirs (D-18)"],
  },
  {
    operation: "POST:/api/v1/assessment_draft_jobs/{jobId}/retry",
    family: "assessments",
    request: () => ({ path: "/api/v1/assessment_draft_jobs/matrix-unknown-job/retry", init: { method: "POST" } }),
    expect: humanAnalystOnly(404),
    seeAlso: ["assessment-workflow.integration.test.ts › mounted provider failures are safe, observable, and retryable without enumeration", "assessment-workflow.integration.test.ts › mounted second analyst follows and retries Bob's failed draft job and the retry is theirs (D-18)"],
  },
  {
    operation: "GET:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaireAi.questionnaire)}/ai_proposals` }),
    // Phase 15 D-03 item 4, D-31: the proposals read is the human analyst's alone.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-ai-proposals.integration.test.ts › the proposals read is refused to the Requestor, the Secondary Requestor and the service agent, and OWN_REQUEST to an analyst on a request they raised (D-31, D-32)"],
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaireAi.questionnaire)}/ai_proposals`, init: json("POST", {}) }),
    // Phase 15 D-10, D-31: a proposal start queues a job for the human analyst alone; a refused caller queues nothing.
    expect: humanAnalystOnly(202),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-ai-proposals.integration.test.ts › every questionnaire AI route refuses the Requestor, the Secondary Requestor and the service agent with 403 and nothing changes, and answers OWN_REQUEST to an analyst on a request they raised (D-31, D-32)"],
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}/rewrite",
    family: "questionnaires",
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaireAi.questionnaire)}/questions/${encode(f.questionnaireAi.optionalQuestion)}/rewrite`, init: json("POST", {}) }),
    expect: humanAnalystOnly(202),
    exercisesAllowed: true,
    seeAlso: ["questionnaire-ai-proposals.integration.test.ts › every questionnaire AI route refuses the Requestor, the Secondary Requestor and the service agent with 403 and nothing changes, and answers OWN_REQUEST to an analyst on a request they raised (D-31, D-32)"],
  },
  {
    operation: "GET:/api/v1/questionnaire_proposal_jobs/{jobId}",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaire_proposal_jobs/matrix-unknown-job" }),
    // An unknown job is 404 to the human analyst with no enumeration; everyone else stops at the grant.
    expect: humanAnalystOnly(404),
    seeAlso: ["questionnaire-ai-proposals.integration.test.ts › over HTTP Bob starts proposals (202), follows the job to its run, gets the same job while it runs, rewrites an unanswered question, and is refused an answered or removed target, an open body and a long instruction (D-03, D-10, D-11, D-16)"],
  },
  {
    operation: "POST:/api/v1/questionnaire_proposal_jobs/{jobId}/retry",
    family: "questionnaires",
    request: () => ({ path: "/api/v1/questionnaire_proposal_jobs/matrix-unknown-job/retry", init: { method: "POST" } }),
    expect: humanAnalystOnly(404),
    seeAlso: ["questionnaire-ai-proposals.integration.test.ts › over HTTP a too-large job's read serves failureAttachments in the published GenerationJobFailureAttachment shape, and the second analyst retries a failed job as their own run (S-3; Phase 13 D-18)"],
  },
  {
    operation: "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposal_decisions",
    family: "questionnaires",
    // An empty batch: the human analyst reaches the service and is told the body is invalid; nothing can change.
    request: (f) => ({ path: `/api/v1/questionnaires/${encode(f.questionnaireAi.questionnaire)}/ai_proposal_decisions`, init: json("POST", { decisions: [] }) }),
    expect: humanAnalystOnly(400),
    seeAlso: ["questionnaire-ai-proposals.integration.test.ts › over HTTP Bob's decisions answer 200 with the counts, a batch naming another questionnaire's run is 404 deep-equal, and confirming on a released questionnaire is QUESTIONNAIRE_RELEASED (D-21)"],
  },
  {
    operation: "GET:/api/v1/ai_runs/{runId}",
    family: "assessments",
    request: () => ({ path: "/api/v1/ai_runs/matrix-unknown-run" }),
    // D-25, D-32: the human analyst alone reads what an AI run used; an unknown run is 404 with no enumeration.
    expect: humanAnalystOnly(404),
    seeAlso: ["ai-run.integration.test.ts › mounted analyst run read serves the run facts and context summary and nothing of the proposal"],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/ai_proposal_decisions",
    family: "assessments",
    /*
     * IN-204: a one-item batch the operation would carry out. A refused caller's confirms the proposed issue statement,
     * so a missing guard would write and the persistence snapshot would show it. The analyst's repeats the confirmation
     * already recorded, an exact repeat that changes nothing (D-24), so the matrix issues it.
     */
    request: (f, actor) => ({
      path: `/api/v1/risk_assessments/${encode(f.aiDecision.assessment)}/ai_proposal_decisions`,
      init: json("POST", { decisions: [{ target: { kind: "risk", riskId: f.aiDecision.risk }, action: "accept", fields: [actor === "analyst" ? "riskStatement" : "issueStatement"] }] }),
    }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    persistence: (f) => f.harness.snapshot([() => f.harness.getAssessment(f.aiDecision.assessment), () => f.harness.getRisk(f.aiDecision.risk), () => f.harness.getAiRun(f.aiDecision.run)]),
    seeAlso: ["ai-proposal-decisions.integration.test.ts › mounted proposal decisions refuse other actors without writes"],
  },
  {
    // Phase 17 (17-08; D-28, D-75): every assessment the caller takes part in and may read now. Jane lists her legacy
    // release and the shared participant assessment; the risk owner lists the shared one and neither legacy release,
    // which name them nowhere; Maya lists her own release and never the shared one; the analysts take part in none.
    operation: "GET:/api/v1/my_risk_assessments",
    family: "assessments",
    request: () => ({ path: "/api/v1/my_risk_assessments" }),
    expect: { owner: 200, other: 200, riskOwner: 200, analyst: 200, serviceAgent: 200, noIdentity: 403, admin: 200 },
    exercisesAllowed: true,
    seeAlso: ["assessment-workflow.integration.test.ts › mounted Requestor reads require owner scope and the complete release aggregate", MY_LIST_PARTICIPATION_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner"
      ? [f.assessments.releaseFacts.crossOwnerComplete, "ASM-2026-OTHER8"]
      : actor === "other"
        ? [f.assessments.releaseFacts.complete, "ASM-2026-FULL07", f.participant.assessment, "ASM-2026-PART01"]
        : actor === "riskOwner"
          ? [f.assessments.releaseFacts.complete, f.assessments.releaseFacts.crossOwnerComplete, "ASM-2026-FULL07", "ASM-2026-OTHER8"]
          : [f.assessments.releaseFacts.complete, f.assessments.releaseFacts.crossOwnerComplete, "ASM-2026-FULL07", "ASM-2026-OTHER8", f.participant.assessment, "ASM-2026-PART01"]),
  },
  {
    // Phase 17 (17-08; D-28): the caller's released participations by rating. The shared assessment is not released, but
    // Phase 20's tracking fixture (20-06) releases a request whose risks the risk owner owns, so their total is above 0.
    operation: "GET:/api/v1/my_risk_assessments/rating_summary",
    family: "assessments",
    request: () => ({ path: "/api/v1/my_risk_assessments/rating_summary" }),
    expect: { owner: 200, other: 200, riskOwner: 200, analyst: 200, serviceAgent: 200, noIdentity: 403, admin: 200 },
    exercisesAllowed: true,
    ownedRecordTotal: (actor) => (actor === "riskOwner" ? "some" : ownedByRequestorsOnly(actor)),
  },
  {
    operation: "GET:/api/v1/risks/{riskId}/control_implementations",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risks/${encode(f.assessments.aggregate.risk)}/control_implementations` }),
    // Phase 22 D-09 (22-16): the service agent holds only the birthright, so it reads as Maya does.
    expect: { owner: 200, other: 404, riskOwner: 404, analyst: 200, serviceAgent: 404, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [PARTICIPANT_LIST_PROOF],
    variants: [{
      label: "participant assessment released for response",
      request: (f) => ({ path: `/api/v1/risks/${encode(f.participant.risks.owner)}/control_implementations` }),
      expect: PARTICIPANT_READERS,
      exercisesAllowed: true,
    }, {
      // Phase 16 D-08: a participant never learns a withdrawn Risk exists; the human analyst still reads its history.
      label: "participant assessment withdrawn risk",
      request: (f) => ({ path: `/api/v1/risks/${encode(f.participant.risks.withdrawn)}/control_implementations` }),
      expect: { owner: 404, other: 404, riskOwner: 404, analyst: 200, serviceAgent: 404, noIdentity: 403, admin: 404 },
      exercisesAllowed: true,
    }],
    mustNotDisclose: (f, actor) => (requestOutsider(actor) ? [f.assessments.aggregate.controlImplementation, "Mounted aggregate evidence"] : []),
  },
  // ---------------------------------------------------------------- Risks, the Risk Register and the pickers
  {
    operation: "GET:/api/v1/risks",
    family: "risks",
    request: () => ({ path: "/api/v1/risks" }),
    // The Risk Register requires the human analyst's own grant: the service agent holds no grant since Phase 22 D-09 (22-16).
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["risk-register.integration.test.ts › mounted Risk Register requires the exact analyst grant before query validation or record work"],
  },
  {
    operation: "GET:/api/v1/risks/{riskId}",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risks/${encode(f.assessments.aggregate.risk)}` }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["risk-register.integration.test.ts › mounted Risk detail requires the exact analyst grant before query or record lookup"],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.assessments.aggregate.risk, "Mounted aggregate risk"] : []),
  },
  {
    operation: "PATCH:/api/v1/risks/{riskId}",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risks/${encode(f.assessments.aggregate.risk)}`, init: json("PATCH", { riskStatement: "Matrix edit" }) }),
    // The seeded Risk belongs to a released assessment, so the granted actors are refused by release immutability (409).
    expect: humanAnalystOnly(409),
    persistence: (f) => f.harness.snapshot([() => f.harness.getRisk(f.assessments.aggregate.risk)]),
    seeAlso: ["assessment-workflow.integration.test.ts › mounted contextual Risk routes cover the frozen writable surface and bounded references"],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "other" || actor === "noIdentity" || actor === "noToken" || actor === "admin" ? [f.assessments.aggregate.risk, "Mounted aggregate risk"] : []),
    // Phase 17.1 code review BA-01 (D-15, D-59): naming the executive approver is human-only on this route as on the
    // batch. The service identity's field refusal (403) answers before the lock; the analyst keeps release immutability.
    variants: [{
      label: "naming the executive approver",
      request: (f) => ({ path: `/api/v1/risks/${encode(f.assessments.aggregate.risk)}`, init: json("PATCH", { executiveApprover: f.users.owner }) }),
      expect: humanAnalystOnly(409),
      seeAlso: [EXECUTIVE_APPROVER_FIELD_DENIAL_PROOF],
    }],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_withdrawals",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risk_withdrawals`, init: json("POST", { riskIds: [f.curation.risk], reason: "Matrix withdrawal" }) }),
    // Phase 16 (D-43): human analyst-only; the analyst's success would withdraw the shared Risk, so it is cited.
    expect: humanAnalystOnly(200),
    persistence: curationPersistence,
    provenBy: { analyst: [CURATION_WITHDRAW_PROOF] },
    seeAlso: [CURATION_WITHDRAW_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_reinstatements",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risk_reinstatements`, init: json("POST", { riskIds: [f.curation.risk], undo: true }) }),
    // Phase 16 (D-43): human analyst-only; a reinstatement needs a withdrawn Risk the shared fixture does not hold, so it is cited.
    expect: humanAnalystOnly(200),
    persistence: curationPersistence,
    provenBy: { analyst: [CURATION_REINSTATE_PROOF] },
    seeAlso: [CURATION_REINSTATE_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_changes",
    family: "risks",
    // Phase 18 (D-13, D-25; F-W7): human analyst-only. The probe is a valid save that changes nothing; the analyst's
    // success, the second human analyst's included, is proven by the mounted save, so it is cited, not issued.
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risk_changes`, init: json("POST", { updates: [], creates: [], controls: [] }) }),
    // All seven callers, stated: the human analyst saves; every other person, the service identity and an identity no
    // IdamBox User resolves are 403; no token is the keycloak family's 401 (risk-changes.integration proves each).
    expect: { ...humanAnalystOnly(200), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] },
    persistence: curationPersistence,
    provenBy: { analyst: [RISK_CHANGES_SAVE_PROOF] },
    seeAlso: [RISK_CHANGES_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
    // The grant is decided before the body is read: a body that is not a change set is refused 403 to every caller
    // but the human analyst, whose handler answers it 400.
    variants: [{
      label: "a body that is not a change set",
      request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risk_changes`, init: json("POST", []) }),
      expect: { ...humanAnalystOnly(400), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] },
    }],
  },
  ...riskImportRows(),
  ...treatmentActRows(),
  ...treatmentEvidenceRows(),
  ...postReleaseRows(),
  ...ownerReadRows(),
  ...referenceUsageRows(),
  {
    // Phase 18 (18-09; D-24, D-25; F-W7): the risk table's current view as a file, human analyst only, with the analyst
    // assessment read as its underlying read; the service agent is refused by both refusal sets. Every other person and
    // an unresolved identity are 403, no token the keycloak family's 401. The analyst's file (Bob's and the second human
    // analyst's) is proven by the export file, so it is cited, not issued.
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risks/export",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risks/export`, init: json("POST", { format: "csv", columns: ["riskNumber"], sort: [], filters: [], show: "active" }) }),
    expect: { ...humanAnalystOnly(200), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] },
    provenBy: { analyst: [RISK_TABLE_EXPORT_PROOF] },
    seeAlso: [RISK_TABLE_EXPORT_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
    // The grant is decided before the body is read: a body with an unknown key is 403 to every caller but the human
    // analyst, whose handler refuses it 400 and writes no file.
    variants: [{
      label: "a body with an unknown key",
      request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risks/export`, init: json("POST", { format: "csv", columns: ["riskNumber"], sort: [], filters: [], show: "active", rows: "all" }) }),
      expect: { ...humanAnalystOnly(400), noToken: MISSING_TOKEN_STATUS_BY_FAMILY["idambox-keycloak"] },
    }],
  },
  {
    operation: "PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/risk_owners`, init: json("PUT", { owners: [{ riskId: f.curation.risk, ownerId: f.users.owner }] }) }),
    // Phase 17 (D-17, D-64): human analyst-only; the analyst's success would name the shared Risk's owner, so it is cited.
    expect: humanAnalystOnly(200),
    persistence: nominationPersistence,
    provenBy: { analyst: [NOMINATION_PROOF] },
    seeAlso: [NOMINATION_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "PUT:/api/v1/risk_assessments/{assessmentId}/executive_approvers",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/executive_approvers`, init: json("PUT", { items: [{ riskId: f.curation.risk, approverId: f.users.owner }] }) }),
    // Phase 17.1 (D-15, D-59, D-68; 17.1-06): human analyst-only; the analyst's success would name the shared Risk's
    // executive approver (and needs a High one), so it is cited.
    expect: humanAnalystOnly(200),
    persistence: executiveApproverPersistence,
    provenBy: { analyst: [EXECUTIVE_APPROVER_BATCH_PROOF] },
    seeAlso: [EXECUTIVE_APPROVER_BATCH_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/acceptance_rounds`, init: json("POST", {}) }),
    // Phase 17.1 (D-19 to D-22, D-59, D-68; 17.1-07): human analyst-only, and then the assignee's on a ready assessment;
    // the analyst's success would lock the shared fixture, so it is cited.
    expect: humanAnalystOnly(201),
    persistence: acceptancePersistence,
    provenBy: { analyst: [ACCEPTANCE_SUBMIT_PROOF] },
    seeAlso: [ACCEPTANCE_SUBMIT_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/acceptance_rounds/1/recall`, init: json("POST", { reason: "Matrix recall" }) }),
    // Phase 17.1 (D-25, D-59, D-68; 17.1-07): human analyst-only, and then the assignee's; a recall needs an open
    // acceptance round the shared fixture does not hold, so it is cited.
    expect: humanAnalystOnly(200),
    persistence: acceptancePersistence,
    provenBy: { analyst: [ACCEPTANCE_RECALL_PROOF] },
    seeAlso: [ACCEPTANCE_RECALL_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/response_rounds`, init: json("POST", {}) }),
    // Phase 17 (D-09, D-64): human analyst-only, and then the assignee's; Bob's success would share the shared fixture, so it is cited.
    expect: humanAnalystOnly(201),
    persistence: roundPersistence,
    provenBy: { analyst: [ROUND_OPEN_PROOF] },
    seeAlso: [ROUND_OPEN_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/response_rounds/1/close`, init: json("POST", {}) }),
    // Phase 17 (D-12, D-64): human analyst-only, and then the assignee's; a close needs an open round the shared fixture does not hold, so it is cited.
    expect: humanAnalystOnly(200),
    persistence: roundPersistence,
    provenBy: { analyst: [ROUND_CLOSE_PROOF] },
    seeAlso: [ROUND_OPEN_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/response_decisions",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/response_decisions`, init: json("POST", {
      decisions: [{ itemId: "matrix-response-item", action: "reject", reason: "Matrix decision" }],
    }) }),
    // Phase 17 (D-38, D-64; 17-13): human analyst-only; a decision needs a closed round with a submitted response, which
    // the shared fixture does not hold, so Bob's success is cited.
    expect: humanAnalystOnly(200),
    persistence: decisionPersistence,
    provenBy: { analyst: [DECISION_PROOF] },
    seeAlso: [DECISION_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/review",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/review`, init: json("POST", {}) }),
    // Phase 17.1 (D-05, D-59; 17.1-05): human analyst-only, and then the assigned analyst's; a review would spend the
    // shared fixture, so the analyst's success is cited. The Requestors', the risk owner's and the service agent's
    // refusals are issued.
    expect: humanAnalystOnly(200),
    persistence: reviewPersistence,
    provenBy: { analyst: [REVIEW_MARK_PROOF] },
    seeAlso: [REVIEW_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/review/undo",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/review/undo`, init: json("POST", { reviewedAt: "2026-11-07T09:00:00.000Z" }) }),
    // Phase 17.1 (D-05, D-59; G-4; 17.1-05): human analyst-only, and then the reviewer's, bound to the review's
    // reviewedAt; an Undo needs a review the shared fixture does not hold, so the analyst's success is cited.
    expect: humanAnalystOnly(200),
    persistence: reviewPersistence,
    provenBy: { analyst: [REVIEW_UNDO_PROOF] },
    seeAlso: [REVIEW_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/peer_approvers",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/peer_approvers` }),
    // Phase 17.1 (D-13, D-59; 17.1-05): human analyst-only; a read, so every answer is issued, the analyst's included.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: [PEER_READ_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.users.secondAnalyst] : []),
  },
  {
    operation: "PUT:/api/v1/risk_assessments/{assessmentId}/peer_approver",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/peer_approver`, init: json("PUT", { approverId: f.users.secondAnalyst, expectedApproverId: null }) }),
    // Phase 17.1 (D-12, D-59; 17.1-05): human analyst-only, and then the assigned analyst's after a current review; an
    // ask needs a reviewed Critical assessment the shared fixture does not hold, so the analyst's success is cited.
    expect: humanAnalystOnly(200),
    persistence: reviewPersistence,
    provenBy: { analyst: [PEER_ASK_PROOF] },
    seeAlso: [PEER_READ_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/peer_approval",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.curation.assessment)}/peer_approval`, init: json("POST", { reviewedAt: "2026-11-07T09:00:00.000Z" }) }),
    // Phase 17.1 (D-14, D-59; 17.1-05): human analyst-only, and then the named colleague's alone (403 NOT_PEER_APPROVER
    // to anyone else, the pilot's ruling 1); an approval needs an ask the shared fixture does not hold, so it is cited.
    expect: humanAnalystOnly(200),
    persistence: reviewPersistence,
    provenBy: { analyst: [PEER_APPROVAL_PROOF] },
    seeAlso: [REVIEW_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/response_rounds",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/response_rounds` }),
    // Phase 17 (D-36; 17-11): the participants and every human Security Analyst read the rounds; another Requestor gets
    // the missing record's 404 and the service identity the responses' refusal. A read, so every answer is issued.
    expect: { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [ROUNDS_READ_PROOF, RESPONSE_REFUSAL_PROOF],
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/acceptance_rounds` }),
    // Phase 17.1 (D-22, D-47 as amended, D-59; 17.1-07): the participants and every human Security Analyst read the
    // acceptance rounds; another Requestor gets the missing record's 404 and the service identity the risk acceptance
    // refusal. A read, so every answer is issued.
    expect: { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [ACCEPTANCE_READ_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_decisions",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/risk_decisions`, init: json("POST", {
      items: [{ riskId: f.acceptance.risk, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Matrix decision: within appetite." }],
    }) }),
    // Phase 17.1 (D-31, D-59, D-68; 17.1-08): only the person named on the risk decides it. The risk owner records their
    // decision on the fixture's open round; Jane, the Requestor, is a participant not named on that risk (403
    // DECISION_NOT_PERMITTED); Bob, the assigned analyst named on nothing, is 403 NOT_A_PARTICIPANT though the birthright
    // admits him to the route; another Requestor gets the missing record's 404 and the service identity the risk
    // acceptance refusal.
    expect: { owner: 403, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    persistence: riskDecisionPersistence,
    seeAlso: [RISK_DECISION_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points`, init: json("POST", {
      roundNumber: 1, target: { kind: "risk-field", riskId: f.acceptance.risk, field: "treatmentPlan" }, reason: "Matrix contest point: who implements the plan?",
    }) }),
    // Phase 17.2 (D-04, D-06, D-19, D-22; 17.2-04): every current participant raises on the fixture's open round, Jane
    // the Requestor included, though she owns no risk; Bob, the assigned analyst taking no part, is 403
    // NOT_A_PARTICIPANT though the birthright admits him to the route; another Requestor gets the missing record's 404
    // and the service identity the contest points' refusal. Each success adds one point to the fixture's round.
    expect: { owner: 201, other: 404, riskOwner: 201, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    persistence: contestPersistence,
    seeAlso: [CONTEST_RAISE_PROOF, CONTEST_RAISE_DENIAL_PROOF],
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/contest_points",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points` }),
    // Phase 17.2 (D-05, D-16, D-19, D-22; 17.2-04): the participants and every human Security Analyst list the points;
    // another Requestor gets the missing record's 404 and the service identity the contest points' refusal. A read, so
    // every answer is issued.
    expect: { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [CONTEST_LIST_PROOF, CONTEST_OUTSIDERS_PROOF],
    mustNotDisclose: (f, actor) => (actor === "other" || actor === "serviceAgent" || actor === "noIdentity" || actor === "noToken" || actor === "admin" ? ["Matrix contest point"] : []),
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points/${f.acceptance.point}` }),
    // Phase 17.2 (D-05, D-14, D-16, D-19, D-22; 17.2-04): the risk owner's point, read with its thread by the
    // participants and every human Security Analyst; another Requestor gets the missing record's 404 and the service
    // identity the contest points' refusal. A read, so every answer is issued.
    expect: { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [CONTEST_READ_PROOF, CONTEST_OUTSIDERS_PROOF],
    mustNotDisclose: (f, actor) => (actor === "other" || actor === "serviceAgent" || actor === "noIdentity" || actor === "noToken" || actor === "admin" ? ["Matrix contest point"] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points/${f.acceptance.point}/replies`, init: json("POST", {
      body: "Matrix reply on the risk owner's point.", expectedSequence: 0,
    }) }),
    // Phase 17.2 (D-07, D-19, D-22; 17.2-04): the participants and every human Security Analyst reply; a reply would
    // spend the point's sequence another caller's request names, so their successes are cited. Another Requestor gets
    // the missing record's 404 and the service identity the contest points' refusal.
    expect: { owner: 201, other: 404, riskOwner: 201, analyst: 201, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: contestPersistence,
    provenBy: { owner: [CONTEST_REPLY_PROOF], riskOwner: [CONTEST_REPLY_PROOF], analyst: [CONTEST_REPLY_PROOF] },
    seeAlso: [CONTEST_OUTSIDERS_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points/${f.acceptance.point}/answers`, init: json("POST", {
      outcome: "kept", body: "Matrix answer: the plan is kept as assessed.", expectedSequence: 0,
    }) }),
    // Phase 17.2 (D-08, D-19, D-20, D-22; 17.2-04): human analyst-only (function.contest_points.answer_api); every
    // participant holds no grant (403), Maya likewise, before any record is read. The analyst's success would answer the
    // shared point, so it is cited.
    expect: humanAnalystOnly(201),
    persistence: contestPersistence,
    provenBy: { analyst: [CONTEST_ANSWER_PROOF] },
    seeAlso: [CONTEST_ANSWER_DENIAL_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points/${f.acceptance.point}/resolve`, init: json("POST", { expectedSequence: 0 }) }),
    // Phase 17.2 (D-09, D-19, D-22; 17.2-04): only the raiser resolves, and only an answered point: the risk owner's
    // point is open, so the risk owner is 409 CONTEST_POINT_NOT_ANSWERED; Jane, a participant who did not raise it, 403
    // CONTEST_POINT_NOT_RAISER; Bob, taking no part, 403 NOT_A_PARTICIPANT; another Requestor the missing record's 404
    // and the service identity the contest points' refusal. Every answer is a refusal, so every one is issued.
    expect: { owner: 403, other: 404, riskOwner: 409, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: contestPersistence,
    seeAlso: [CONTEST_CLOSING_PROOF, CONTEST_RELEASED_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points/${f.acceptance.point}/withdraw`, init: json("POST", { expectedSequence: 0 }) }),
    // Phase 17.2 (D-06, D-09, D-19, D-22; 17.2-04): only the raiser withdraws; the risk owner's success would close the
    // shared point, so it is cited. Jane is 403 CONTEST_POINT_NOT_RAISER, Bob 403 NOT_A_PARTICIPANT, another Requestor
    // 404 and the service identity the contest points' refusal.
    expect: { owner: 403, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: contestPersistence,
    provenBy: { riskOwner: [CONTEST_CLOSING_PROOF] },
    seeAlso: [CONTEST_UNDO_PROOF, CONTEST_RELEASED_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/contest_points/${f.acceptance.point}/undo`, init: json("POST", { expectedSequence: 1 }) }),
    // Phase 17.2 (D-09, D-19, D-22; 17.2-04): only the raiser undoes their own last resolution or withdrawal; the risk
    // owner's point has no entry to undo, so the risk owner is 409 UNDO_NOT_AVAILABLE; Jane 403 CONTEST_POINT_NOT_RAISER,
    // Bob 403 NOT_A_PARTICIPANT, another Requestor 404 and the service identity the contest points' refusal.
    expect: { owner: 403, other: 404, riskOwner: 409, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: contestPersistence,
    seeAlso: [CONTEST_CLOSING_PROOF, CONTEST_UNDO_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/acceptance_rounds/1/return`, init: json("POST", {
      message: "Matrix send back: the plan owner must change.",
    }) }),
    // Phase 17.2 (D-11, D-19, D-20, D-22; 17.2-05): only a current risk owner or executive approver with an open point of
    // their own in the round sends it back; the risk owner's success would close the fixture's shared round, so it is
    // cited. Jane, the Requestor who owns and approves no risk, is 403 SEND_BACK_NOT_PERMITTED; Bob, the assigned
    // analyst taking no part, 403 NOT_A_PARTICIPANT though the birthright admits him to the route; another Requestor
    // the missing record's 404 and the service identity the contest points' refusal.
    expect: { owner: 403, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: contestPersistence,
    provenBy: { riskOwner: [SEND_BACK_PROOF] },
    seeAlso: [SEND_BACK_DENIAL_PROOF],
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/history",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.acceptance.assessment)}/history` }),
    // Phase 17.2 (D-15, D-19, D-20, D-22; 17.2-08): the participants (Jane the Requestor and the risk owner) and every
    // human Security Analyst read the history of the fixture's open round; another Requestor gets the missing record's
    // 404 and the service identity the history's own refusal. A read, so every answer is issued.
    expect: { owner: 200, other: 404, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [HISTORY_PROOF],
    mustNotDisclose: (f, actor) => (actor === "other" || actor === "serviceAgent" || actor === "noIdentity" || actor === "noToken" || actor === "admin" ? ["Matrix contest point"] : []),
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/my_response",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/my_response` }),
    // Phase 17 (D-31, D-37; 17-11): each participant reads their own response; Bob takes no part in the fixture, so he
    // is refused for what he is, 403 NOT_A_PARTICIPANT, though the Requestor birthright admits him to the route.
    expect: { owner: 200, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    seeAlso: [RESPONSE_SAVE_PROOF, RESPONSE_REFUSAL_PROOF],
  },
  {
    operation: "PUT:/api/v1/risk_assessments/{assessmentId}/my_response",
    family: "assessments",
    // The risk owner's current savedAt and an empty draft: their save succeeds; Jane has submitted, so hers is refused.
    // TE-09: this row proves each actor's status only, not the reason. Jane's 409 is RESPONSE_ALREADY_SUBMITTED only
    // because the submitted check runs before the savedAt compare (round-responses.ts); were it missing, her stale
    // savedAt would still give a 409 (RESPONSE_CHANGED). Bob's 403 does not tell NOT_A_PARTICIPANT from a missing grant.
    // The reasons are proven in responses.integration.test.ts: RESPONSE_SAVE_PROOF (RESPONSE_ALREADY_SUBMITTED,
    // RESPONSE_CHANGED) and RESPONSE_REFUSAL_PROOF (NOT_A_PARTICIPANT). The risk owner's 200 changes the shared
    // participant fixture (a new savedAt), which the submit row below relies on.
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/my_response`, init: json("PUT", {
      expectedSavedAt: PARTICIPANT_OWNER_SAVED_AT, draft: { schemaVersion: 1, nothingToAdd: false, risks: [] },
    }) }),
    expect: { owner: 409, other: 404, riskOwner: 200, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    exercisesAllowed: true,
    persistence: responsePersistence,
    seeAlso: [RESPONSE_SAVE_PROOF, RESPONSE_REFUSAL_PROOF],
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit",
    family: "assessments",
    // Jane has submitted (409 RESPONSE_ALREADY_SUBMITTED); the risk owner's draft is empty without Nothing to add, or has
    // moved on since minute 4, so theirs is a 409 too and nothing is written. A submission is proven mounted.
    // TE-09: status only, and it depends on row order: the risk owner's 409 holds for either reason (RESPONSE_INCOMPLETE,
    // or RESPONSE_CHANGED once the save row above has moved savedAt on), so it shows nothing about which applies; Jane's
    // and Bob's are as the save row says. The reasons are proven in responses.integration.test.ts (RESPONSE_SAVE_PROOF,
    // RESPONSE_REFUSAL_PROOF).
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.participant.assessment)}/my_response/submit`, init: json("POST", { expectedSavedAt: PARTICIPANT_OWNER_SAVED_AT }) }),
    expect: { owner: 409, other: 404, riskOwner: 409, analyst: 403, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: responsePersistence,
    seeAlso: [RESPONSE_SAVE_PROOF, RESPONSE_REFUSAL_PROOF],
  },
  {
    operation: "GET:/api/v1/risks/{riskId}/history",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risks/${encode(f.curation.risk)}/history` }),
    // Phase 16 (D-21, D-43): the history read is human analyst-only in this phase; a read, so every answer is issued.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: [CURATION_HISTORY_PROOF, CURATION_HISTORY_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.curation.risk] : []),
  },
  {
    // Phase 19 (D-02, D-13, D-16): the register export, keyed by its catalogue URL as the served inventory records it
    // (GET:/api/v1/risks/export?format={format} with the query stripped). Human analyst only; the service agent is
    // refused by both refusal sets. The analyst's file is proven, read back, by the export file.
    operation: "GET:/api/v1/risks/export",
    family: "risks",
    request: () => ({ path: "/api/v1/risks/export?format=csv" }),
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [REGISTER_EXPORT_PROOF] },
    seeAlso: [REGISTER_EXPORT_DENIAL_PROOF],
  },
  {
    // Phase 21 (21-12; D-02, D-03 item 4, D-15, D-25): the register's heat map, human analyst only, with the register list
    // as its underlying read; the service agent is refused by both refusal sets, in the register's own sentence.
    operation: "GET:/api/v1/risk_heat_map",
    family: "risks",
    request: () => ({ path: "/api/v1/risk_heat_map?stage=released&state=open" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["risk-heat-map.integration.test.ts › only the human Security Analyst holding the register read reads the heat map; every other identity is refused before any count (D-02, D-25)"],
  },
  {
    // 19-07 (D-02, D-13, D-16): the review queue's export, human analyst only; the service agent is refused by both
    // refusal sets. The analyst's file, equal to the list's pages, is proven by the export file.
    operation: "GET:/api/v1/assessment_requests/export",
    family: "assessment-requests",
    request: () => ({ path: "/api/v1/assessment_requests/export?format=csv&filters[queue]=all" }),
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [QUEUE_EXPORT_PROOF] },
    seeAlso: [QUEUE_EXPORT_DENIAL_PROOF],
  },
  {
    // 19-07 (D-02, D-04, D-13, D-16): the caller's own requests as a file, through the Requestor birthright, owner-scoped
    // for every person; the service agent holds the grant through its birthright and is refused by
    // SERVICE_IDENTITY_REFUSED_OPERATIONS. Each person's file, holding only their own requests, is proven by the export file.
    operation: "GET:/api/v1/my_requests/export",
    family: "assessment-requests",
    request: () => ({ path: "/api/v1/my_requests/export?format=csv" }),
    expect: { owner: 200, other: 200, riskOwner: 200, analyst: 200, serviceAgent: 403, noIdentity: 403, admin: 200 },
    provenBy: { owner: [MY_REQUESTS_EXPORT_PROOF], other: [MY_REQUESTS_EXPORT_PROOF], riskOwner: [RISK_OWNER_BIRTHRIGHT_PROOF], analyst: [MY_REQUESTS_EXPORT_PROOF], admin: [ADMIN_BIRTHRIGHT_PROOF] },
    seeAlso: [MY_REQUESTS_EXPORT_DENIAL_PROOF],
  },
  /*
   * Phase 16 (16-09; D-26, D-41, D-43): the risk AI proposal operations, human Security Analyst only. A start, a rewrite
   * and a retry would queue a job and record a run on the shared fixture, so the analyst's success is cited; the two
   * reads are issued for every caller.
   */
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/risk_suggestions",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.riskAiProposals.assessment)}/risk_suggestions`, init: json("POST", { instruction: "Matrix suggestion" }) }),
    expect: humanAnalystOnly(202),
    persistence: riskAiPersistence,
    provenBy: { analyst: [RISK_AI_SUGGEST_PROOF] },
    seeAlso: [RISK_AI_START_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.riskAiProposals.risk, f.riskAiProposals.failedJob] : []),
  },
  {
    operation: "POST:/api/v1/risks/{riskId}/rewrite",
    family: "risks",
    request: (f) => ({ path: `/api/v1/risks/${encode(f.riskAiProposals.risk)}/rewrite`, init: json("POST", { focus: ["statement"] }) }),
    expect: humanAnalystOnly(202),
    persistence: riskAiPersistence,
    provenBy: { analyst: [RISK_AI_REWRITE_PROOF] },
    seeAlso: [RISK_AI_REWRITE_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.riskAiProposals.assessment, f.riskAiProposals.failedJob] : []),
  },
  {
    operation: "GET:/api/v1/risk_proposal_jobs/{jobId}",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_proposal_jobs/${encode(f.riskAiProposals.failedJob)}` }),
    // A read of the fixture's failed job, so every answer is issued; nobody else learns its assessment.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: [RISK_AI_RETRY_PROOF, RISK_AI_REWRITE_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.riskAiProposals.assessment] : []),
  },
  {
    operation: "POST:/api/v1/risk_proposal_jobs/{jobId}/retry",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_proposal_jobs/${encode(f.riskAiProposals.failedJob)}/retry`, init: { method: "POST" } }),
    // The fixture's job failed, so the analyst's retry would start a second attempt and a run: cited, not issued.
    expect: humanAnalystOnly(202),
    persistence: riskAiPersistence,
    provenBy: { analyst: [RISK_AI_RETRY_PROOF] },
    seeAlso: [RISK_AI_REWRITE_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.riskAiProposals.assessment] : []),
  },
  {
    operation: "POST:/api/v1/risk_assessments/{assessmentId}/residual_reassessments",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.riskAiProposals.assessment)}/residual_reassessments`, init: json("POST", { riskIds: [f.riskAiProposals.risk] }) }),
    // Phase 17 (D-46, D-64; 17-14): human analyst-only. A start would queue a job and record a run on the shared
    // fixture, so Bob's success is cited; the risk owner's, the Requestors' and the service agent's refusals are issued.
    expect: humanAnalystOnly(202),
    persistence: riskAiPersistence,
    provenBy: { analyst: [RESIDUAL_REASSESSMENT_PROOF] },
    seeAlso: [RESIDUAL_REASSESSMENT_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.riskAiProposals.risk, f.riskAiProposals.failedJob] : []),
  },
  {
    operation: "GET:/api/v1/risk_assessments/{assessmentId}/ai_proposals",
    family: "assessments",
    request: (f) => ({ path: `/api/v1/risk_assessments/${encode(f.riskAiProposals.assessment)}/ai_proposals` }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: [RISK_AI_READ_PROOF, RISK_AI_START_DENIAL_PROOF],
    mustNotDisclose: (f, actor) => (notHumanAnalyst(actor) ? [f.riskAiProposals.risk, f.riskAiProposals.failedJob] : []),
  },
  /*
   * Phase 16 (D-16): no route deletes a Risk. Neither the CSRM path nor the generic content-type path is mounted for
   * DELETE, so every caller gets the unmounted-path answer and the Risk, its facts and its history stay equal.
   */
  {
    operation: "DELETE:/api/v1/risks/{riskId}",
    family: "risks",
    unmounted: true,
    request: (f) => ({ path: `/api/v1/risks/${encode(f.curation.risk)}`, init: { method: "DELETE" } }),
    expect: unmountedRoute(405),
    persistence: curationPersistence,
    seeAlso: [RISK_NO_DELETE_PROOF],
  },
  {
    operation: "DELETE:/api/csrm-risks/{id}",
    family: "risks",
    unmounted: true,
    request: (f) => ({ path: `/api/csrm-risks/${encode(f.curation.risk)}`, init: { method: "DELETE" } }),
    expect: unmountedRoute(405),
    persistence: curationPersistence,
    seeAlso: [RISK_NO_DELETE_PROOF],
  },
  {
    operation: "GET:/api/v1/risk_types",
    family: "risks",
    request: () => ({ path: "/api/v1/risk_types" }),
    // The bare path is the assessment picker, granted to both analyst roles.
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    variants: [{
      label: "canonical Administration list query",
      request: () => ({ path: `/api/v1/risk_types${CANONICAL_ADMINISTRATION_QUERY}` }),
      expect: humanAnalystOrAdmin(200),
      exercisesAllowed: true,
      seeAlso: [PICKER_PROOF],
    }],
  },
  {
    operation: "GET:/api/v1/controls",
    family: "risks",
    request: () => ({ path: "/api/v1/controls" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    variants: [{
      label: "canonical Administration list query",
      request: () => ({ path: `/api/v1/controls${CANONICAL_ADMINISTRATION_QUERY}` }),
      expect: humanAnalystOrAdmin(200),
      exercisesAllowed: true,
      seeAlso: [PICKER_PROOF],
    }],
  },
  {
    operation: "GET:/api/v1/users",
    family: "risks",
    request: () => ({ path: "/api/v1/users?search=Jane" }),
    // Phase 17 (D-53): every person searches; the service identity is refused whatever it holds.
    expect: everyPerson(200),
    exercisesAllowed: true,
    seeAlso: ["assessment-workflow.integration.test.ts › mounted active user search stays bounded and assessment detail never accepts selected-owner query expansion"],
  },
  // ---------------------------------------------------------------- control implementations
  {
    operation: "POST:/api/v1/risks/{riskId}/control_implementations",
    family: "control-implementations",
    request: (f) => ({ path: `/api/v1/risks/${encode(f.assessments.aggregate.risk)}/control_implementations`, init: json("POST", { control: f.assessments.aggregate.control, controlStatus: "Planned" }) }),
    // The seeded Risk belongs to a released assessment: release immutability refuses the granted actors (409).
    expect: humanAnalystOnly(409),
    persistence: (f) => f.harness.snapshot([() => f.harness.countControlImplementationsForRisk(f.assessments.aggregate.risk)]),
    seeAlso: ["assessment-workflow.integration.test.ts › mounted contextual ControlImplementation routes cover every frozen writable field and exact Risk parent"],
  },
  {
    operation: "PATCH:/api/v1/control_implementations/{implementationId}",
    family: "control-implementations",
    request: (f) => ({ path: `/api/v1/control_implementations/${encode(f.assessments.aggregate.controlImplementation)}`, init: json("PATCH", { controlStatus: "Implemented" }) }),
    expect: humanAnalystOnly(409),
    persistence: (f) => f.harness.snapshot([() => f.harness.getControlImplementation(f.assessments.aggregate.controlImplementation)]),
    seeAlso: ["assessment-workflow.integration.test.ts › mounted contextual ControlImplementation routes cover every frozen writable field and exact Risk parent"],
    mustNotDisclose: (f, actor) => (actor === "owner" || actor === "other" || actor === "noIdentity" || actor === "noToken" || actor === "admin" ? [f.assessments.aggregate.controlImplementation, "Mounted aggregate evidence"] : []),
  },
  {
    operation: "DELETE:/api/v1/control_implementations/{implementationId}",
    family: "control-implementations",
    request: (f) => ({ path: `/api/v1/control_implementations/${encode(f.assessments.aggregate.controlImplementation)}`, init: { method: "DELETE" } }),
    expect: humanAnalystOnly(409),
    persistence: (f) => f.harness.snapshot([() => f.harness.getControlImplementation(f.assessments.aggregate.controlImplementation)]),
    seeAlso: ["assessment-workflow.integration.test.ts › direct ControlImplementation descendants reject every partial and complete release fact"],
  },
  // ---------------------------------------------------------------- Administration and the Requestor selectors
  {
    operation: "GET:/api/v1/information_systems",
    family: "administration",
    // A bare path or a `q` search is the Requestor selector, a birthright read; an ordered query is the Administration list.
    request: () => ({ path: "/api/v1/information_systems?q=Administration&page=1&pageSize=10" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: [SELECTOR_PROOF, "administration.integration.test.ts › ADMIN-03 the Requestor selector searches without reaching Administration query scope"],
    variants: [{
      label: "canonical Administration list query",
      request: () => ({ path: `/api/v1/information_systems${CANONICAL_ADMINISTRATION_QUERY}` }),
      expect: humanAnalystOrAdmin(200),
      exercisesAllowed: true,
    }],
  },
  {
    operation: "GET:/api/v1/information_assets",
    family: "administration",
    request: () => ({ path: "/api/v1/information_assets?q=Administration&page=1&pageSize=10" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: [SELECTOR_PROOF, "administration.integration.test.ts › ADMIN-03 the Requestor selector searches without reaching Administration query scope"],
    variants: [{
      label: "canonical Administration list query",
      request: () => ({ path: `/api/v1/information_assets${CANONICAL_ADMINISTRATION_QUERY}` }),
      expect: humanAnalystOrAdmin(200),
      exercisesAllowed: true,
    }],
  },
  ...administrationRows(),
  {
    operation: "POST:/api/v1/information_systems/selected",
    family: "reference-data",
    request: (f) => ({ path: "/api/v1/information_systems/selected", init: json("POST", { selectedIds: [f.administration.informationSystems.unchanged] }) }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: [SELECTOR_PROOF],
  },
  {
    operation: "POST:/api/v1/information_assets/selected",
    family: "reference-data",
    request: (f) => ({ path: "/api/v1/information_assets/selected", init: json("POST", { selectedIds: [f.administration.informationAssets.unchanged] }) }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    seeAlso: [SELECTOR_PROOF],
  },
  // ---------------------------------------------------------------- notifications (each person their own; never the service identity)
  {
    // Phase 19.1 (D-03, D-36; G-1): every person reads their own unread count; the service identity holds the operation
    // through the Requestor birthright and is refused by the service-identity refusal set.
    operation: "GET:/api/v1/notifications/summary",
    family: "notifications",
    request: () => ({ path: "/api/v1/notifications/summary" }),
    expect: everyPerson(200),
    exercisesAllowed: true,
    seeAlso: [NOTIFICATION_SUMMARY_PROOF],
  },
  {
    // Phase 19.1 (D-03, D-36): every person lists their own notifications only; Jane's fixture notification and its
    // request never reach anyone else's list.
    operation: "GET:/api/v1/notifications",
    family: "notifications",
    request: () => ({ path: "/api/v1/notifications?view=all&page=1&pageSize=50" }),
    expect: everyPerson(200),
    exercisesAllowed: true,
    seeAlso: [NOTIFICATION_LIST_PROOF, NOTIFICATION_ISOLATION_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" ? [] : [f.notifications.owner, f.notes.request, "Matrix notes request"]),
  },
  {
    // Phase 19.1 (D-03, D-15): marking Jane's notification. Hers to mark; another person's id is 404 for the whole call
    // (the other Requestor and the human analyst alike), and the service identity is refused before any read.
    operation: "POST:/api/v1/notifications/read",
    family: "notifications",
    request: (f) => ({ path: "/api/v1/notifications/read", init: json("POST", { data: { ids: [f.notifications.owner], read: true } }) }),
    expect: { owner: 200, other: 404, riskOwner: 404, analyst: 404, serviceAgent: 403, noIdentity: 403, admin: 404 },
    persistence: notificationReadPersistence,
    provenBy: { owner: [NOTIFICATION_MARK_PROOF] },
    seeAlso: [NOTIFICATION_ISOLATION_PROOF],
    mustNotDisclose: (f, actor) => (actor === "owner" ? [] : [f.notes.request, "Matrix notes request"]),
  },
  // ---------------------------------------------------------------- saved views (human analyst only, changed by their owner)
  ...savedViewRows(),
  // ---------------------------------------------------------------- configuration settings (the Admin's alone)
  ...configurationSettingRows(),
  // ---------------------------------------------------------------- Risk Type retirement (the Admin's alone)
  ...riskTypeRetirementRows(),
  // ---------------------------------------------------------------- request lists (the Admin's alone)
  ...requestListRows(),
  // ---------------------------------------------------------------- the access review (the Admin's alone)
  ...accessReviewRows(),
  // ---------------------------------------------------------------- shared-view governance (the Admin's alone)
  ...sharedViewGovernanceRows(),
  // ---------------------------------------------------------------- current user (every identity, own access only)
  {
    operation: "GET:/api/v1/me/access",
    family: "current-user",
    request: () => ({ path: "/api/v1/me/access" }),
    expect: everyIdentity(200),
    exercisesAllowed: true,
    // Each caller reads only its own access, never another person's name (docs/adr/0004).
    mustNotDisclose: (_f, actor) => (actor === "analyst" ? ["Jane Doe"] : actor === "owner" || actor === "other" ? ["Bob Doe"] : []),
    seeAlso: ["keycloak-identity.integration.test.ts › a verified Security Analyst token resolves Bob with the analyst grants, human-only operations included"],
  },
  // ---------------------------------------------------------------- analyst insights (human analyst only)
  {
    operation: "GET:/api/v1/dashboard/summary",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/dashboard/summary" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["analyst-dashboard.integration.test.ts › the summary refuses every identity other than the human analyst, and any query, without leaking a figure"],
  },
  {
    operation: "GET:/api/v1/alerts",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/alerts" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["analyst-alerts.integration.test.ts › both alert operations refuse every identity other than the human analyst"],
  },
  {
    operation: "GET:/api/v1/alerts/summary",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/alerts/summary" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["analyst-alerts.integration.test.ts › both alert operations refuse every identity other than the human analyst"],
  },
  {
    // 19-08 (D-02, D-13, D-16; G-16): the alert list's export, human analyst only, with the alert read and the insight
    // scope's underlying reads; the service agent is refused by both refusal sets. The analyst's file, equal to the
    // list's pages, is proven by the export file.
    operation: "GET:/api/v1/alerts/export",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/alerts/export?format=csv" }),
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [ALERTS_EXPORT_PROOF] },
    seeAlso: [ALERTS_EXPORT_DENIAL_PROOF, QUESTIONNAIRE_AND_ALERT_EXPORT_QUERY_PROOF],
  },
  {
    operation: "GET:/api/v1/reports",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/reports" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["analyst-reports.integration.test.ts › both report operations refuse every identity other than the human analyst, before any key or query is read"],
  },
  {
    operation: "GET:/api/v1/reports/{reportKey}",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/reports/risk-exposure" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["analyst-reports.integration.test.ts › both report operations refuse every identity other than the human analyst, before any key or query is read"],
  },
  {
    // 19-09 (D-02, D-13, D-16, D-22): the reserved report export, human analyst only, with the report read and the
    // insight scope's underlying reads; the service agent is refused by both refusal sets. The analyst's workbook,
    // equal to the report read's figures, is proven by the export file.
    operation: "POST:/api/v1/reports/{reportKey}/export",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/reports/risk-exposure/export", init: json("POST", { format: "xlsx" }) }),
    expect: humanAnalystOnly(200),
    provenBy: { analyst: [REPORT_EXPORT_PROOF] },
    seeAlso: [REPORT_EXPORT_DENIAL_PROOF, REPORT_EXPORT_BODY_PROOF],
  },
  {
    // Phase 21 (21-09; D-02, D-03 item 2, D-25, D-26): the records behind a report figure, human analyst only, with the
    // insight scope's underlying reads; the service agent is refused by both refusal sets.
    operation: "GET:/api/v1/reports/{reportKey}/records",
    family: "analyst-insights",
    request: () => ({ path: "/api/v1/reports/cycle-times/records?stage=intake" }),
    expect: humanAnalystOnly(200),
    exercisesAllowed: true,
    seeAlso: ["report-records.integration.test.ts › every identity other than the human analyst is refused the records read, without a figure or a row (D-02, D-25)"],
  },
  // ---------------------------------------------------------------- SCIM 2.0 (Identity Source bearer only)
  ...scimRows(),
  // ---------------------------------------------------------------- plugin routes (the residual surface, observed)
  ...otherPluginRows(),
  ...usersPermissionsAuthRows(),
  ...usersPermissionsUserRows(),
  ...usersPermissionsRoleRows(),
];
