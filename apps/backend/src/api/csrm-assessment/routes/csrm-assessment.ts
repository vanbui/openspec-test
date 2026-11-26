import type { Core } from "@strapi/strapi";

import { CSRM_ACCEPTANCE_OPERATIONS, CSRM_ASSESSMENT_DRAFT_OPERATIONS, CSRM_ASSESSMENT_OPERATIONS, CSRM_RESPONSE_OPERATIONS } from "../operations";
import { CSRM_CONTROL_IMPLEMENTATION_OPERATIONS } from "../../csrm-control-implementation/operations";
import { CSRM_RISK_OPERATIONS } from "../../csrm-risk/operations";

/** The released reads the released export discloses beside the detail read (D-21; BE2-01). */
const RELEASED_EXPORT_ADDITIONAL_READS: readonly string[] = Object.freeze([
  CSRM_RISK_OPERATIONS.list,
  CSRM_CONTROL_IMPLEMENTATION_OPERATIONS.list,
]);

const policies = (operation: string, requireAssessmentOwnerCollectionScope = false, underlyingRead?: string, additionalUnderlyingReads?: readonly string[]) => [
  "global::csrm-app-enabled",
  {
    name: "global::csrm-authorization",
    config: {
      operation,
      ...(requireAssessmentOwnerCollectionScope ? { requireAssessmentOwnerCollectionScope: true } : {}),
      // Phase 19 (D-13): an export also requires the read whose records it discloses.
      ...(underlyingRead ? { underlyingRead } : {}),
      ...(additionalUnderlyingReads ? { additionalUnderlyingReads } : {}),
    },
  },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/my_risk_assessments/rating_summary",
      handler: "api::csrm-assessment.csrm-assessment.myRatingSummary",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("GET:/api/v1/my_risk_assessments/rating_summary", true) },
    },
    {
      // Phase 19 (D-04, D-13): before /v1/my_risk_assessments, in its owner scope, with the list read it discloses.
      method: "GET",
      path: "/v1/my_risk_assessments/export",
      handler: "api::csrm-assessment.csrm-assessment.exportMyAssessments",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.exportMine, true, "GET:/api/v1/my_risk_assessments") },
    },
    {
      method: "GET",
      path: "/v1/my_risk_assessments",
      handler: "api::csrm-assessment.csrm-assessment.listMyReleasedAssessments",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("GET:/api/v1/my_risk_assessments", true) },
    },
    {
      method: "GET",
      path: "/v1/risk_assessments/status_summary",
      handler: "api::csrm-assessment.csrm-assessment.statusSummary",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.statusSummary) },
    },
    {
      // Phase 19 (D-04, D-13): before /v1/risk_assessments/:assessmentId, with the list read it discloses.
      method: "GET",
      path: "/v1/risk_assessments/export",
      handler: "api::csrm-assessment.csrm-assessment.exportAssessments",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.exportList, false, CSRM_ASSESSMENT_OPERATIONS.list) },
    },
    {
      method: "GET",
      path: "/v1/risk_assessments",
      handler: "api::csrm-assessment.csrm-assessment.listAssessments",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.list) },
    },
    {
      method: "PATCH",
      path: "/v1/risk_assessments/:assessmentId",
      handler: "api::csrm-assessment.csrm-assessment.updateAssessment",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.update) },
    },
    {
      // Phase 17 (D-17, D-64): risk owner nomination, human Security Analyst only, on the shared bearer.
      method: "PUT",
      path: "/v1/risk_assessments/:assessmentId/risk_owners",
      handler: "api::csrm-assessment.csrm-assessment.nominateRiskOwners",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.nominateRiskOwners) },
    },
    {
      // Phase 17 (D-36): the rounds read, for human Security Analysts and participants, on the shared bearer. Opening a
      // round (POST, the same path) is in routes/response-rounds.ts.
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/response_rounds",
      handler: "api::csrm-assessment.csrm-assessment.listResponseRounds",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.listResponseRounds) },
    },
    {
      // Phase 17 (D-31, D-35, D-37): the caller's own response, through the Requestor birthright, on the shared bearer;
      // the submission before the bare path.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/my_response/submit",
      handler: "api::csrm-assessment.csrm-assessment.submitMyResponse",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.submitMyResponse) },
    },
    {
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/my_response",
      handler: "api::csrm-assessment.csrm-assessment.getMyResponse",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.getMyResponse) },
    },
    {
      method: "PUT",
      path: "/v1/risk_assessments/:assessmentId/my_response",
      handler: "api::csrm-assessment.csrm-assessment.saveMyResponse",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.saveMyResponse) },
    },
    {
      // Phase 17 (D-38, D-39, D-64): the decisions on the submitted responses, human Security Analyst only, on the shared
      // bearer.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/response_decisions",
      handler: "api::csrm-assessment.csrm-assessment.decideResponseItems",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.decideResponseItems) },
    },
    {
      // Phase 17.1 (D-05, D-59): "Mark reviewed" and its Undo, human Security Analyst only and then the assigned
      // analyst's, on the shared bearer; the Undo before the bare path.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/review/undo",
      handler: "api::csrm-assessment.csrm-assessment.undoReview",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.undoReview) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/review",
      handler: "api::csrm-assessment.csrm-assessment.markReviewed",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.markReviewed) },
    },
    {
      // Phase 17.1 (D-11 to D-14, D-59): peer approval, human Security Analyst only, on the shared bearer: the
      // eligible-colleague read, asking (the assigned analyst's) and approving (the named colleague's).
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/peer_approvers",
      handler: "api::csrm-assessment.csrm-assessment.listPeerApprovers",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.listPeerApprovers) },
    },
    {
      method: "PUT",
      path: "/v1/risk_assessments/:assessmentId/peer_approver",
      handler: "api::csrm-assessment.csrm-assessment.setPeerApprover",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.setPeerApprover) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/peer_approval",
      handler: "api::csrm-assessment.csrm-assessment.approveAsPeer",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.approveAsPeer) },
    },
    {
      // Phase 17.1 (D-15, D-59; 17.1-06): executive approver naming, human Security Analyst only, on the shared bearer.
      method: "PUT",
      path: "/v1/risk_assessments/:assessmentId/executive_approvers",
      handler: "api::csrm-assessment.csrm-assessment.setExecutiveApprovers",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.setExecutiveApprovers) },
    },
    {
      // Phase 17.1 (D-25, D-59; 17.1-07): "Recall round {n}", human Security Analyst only, on the shared bearer.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/acceptance_rounds/:roundNumber/recall",
      handler: "api::csrm-assessment.csrm-assessment.recallAcceptanceRound",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.recallAcceptanceRound) },
    },
    {
      // Phase 17.2 (D-11, D-20; 17.2-05): "Send back", a risk owner's or executive approver's, through the birthright, on the shared bearer.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/acceptance_rounds/:roundNumber/return",
      handler: "api::csrm-assessment.csrm-assessment.returnAcceptanceRound",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.returnAcceptanceRound) },
    },
    {
      // Phase 17.2 (D-15, D-19, D-20; 17.2-08): the assessment history, for participants and analysts, on the shared bearer.
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/history",
      handler: "api::csrm-assessment.csrm-assessment.getHistory",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.getAssessmentHistory) },
    },
    {
      // Phase 17.1 (D-26 to D-36, D-59; 17.1-08): "Record decisions", the named deciders', through the birthright, on the shared bearer.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/risk_decisions",
      handler: "api::csrm-assessment.csrm-assessment.recordRiskDecisions",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.recordRiskDecisions) },
    },
    {
      // Phase 17.1 (D-22, D-47, D-59; 17.1-07): the acceptance read, for analysts and participants, on the shared bearer.
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/acceptance_rounds",
      handler: "api::csrm-assessment.csrm-assessment.listAcceptanceRounds",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.listAcceptanceRounds) },
    },
    {
      // Phase 17.1 (D-19 to D-22, D-59; 17.1-07): "Submit final assessment", human Security Analyst only, on the shared bearer.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/acceptance_rounds",
      handler: "api::csrm-assessment.csrm-assessment.submitFinalAssessment",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCEPTANCE_OPERATIONS.submitFinalAssessment) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/ai_proposal_decisions",
      handler: "api::csrm-assessment.csrm-assessment.decideAiProposals",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.decideAiProposals) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/release",
      handler: "api::csrm-assessment.csrm-assessment.releaseAssessment",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("POST:/api/v1/risk_assessments/{assessmentId}/release") },
    },
    {
      // Phase 19 (D-14, D-21): before /v1/risk_assessments/:assessmentId, with the three released reads it discloses: the
      // detail, the released risks read and each Risk's control implementations read (BE2-01).
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/export",
      handler: "api::csrm-assessment.csrm-assessment.exportReleasedAssessment",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.exportReleased, false, CSRM_ASSESSMENT_OPERATIONS.findOne, RELEASED_EXPORT_ADDITIONAL_READS) },
    },
    {
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId",
      handler: "api::csrm-assessment.csrm-assessment.getAssessment",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_OPERATIONS.findOne) },
    },
    {
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/risks",
      handler: "api::csrm-assessment.csrm-assessment.listAssessmentRisks",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("GET:/api/v1/risk_assessments/{assessmentId}/risks") },
    },
    {
      method: "GET",
      path: "/v1/risks/:riskId/control_implementations",
      handler: "api::csrm-assessment.csrm-assessment.listRiskControlImplementations",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("GET:/api/v1/risks/{riskId}/control_implementations") },
    },
    {
      method: "POST",
      path: "/v1/assessment_draft_jobs/:jobId/retry",
      handler: "api::csrm-assessment.csrm-assessment.retryDraftJob",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_DRAFT_OPERATIONS.retryJob) },
    },
    {
      method: "GET",
      path: "/v1/assessment_draft_jobs/:jobId",
      handler: "api::csrm-assessment.csrm-assessment.getDraftJob",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ASSESSMENT_DRAFT_OPERATIONS.getJob) },
    },
  ],
};

export default config;
