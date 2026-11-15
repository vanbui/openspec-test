import type { Core } from "@strapi/strapi";

import { CSRM_QUESTIONNAIRE_OPERATIONS } from "../operations";

/*
 * "collection" is a My list and is owner-scoped for every actor, analysts
 * included. "review-collection" is the analyst review surface and stays wide,
 * which is the whole reason it is a separate route from /v1/my_questionnaires.
 */
const policies = (
  operation: string,
  scope: "collection" | "review-collection" | "resource",
  /*
   * Set on every Requestor-reachable questionnaire resource route. A generated
   * questionnaire is analyst-only until an explicit Analyst release (D-05), and
   * that gate is enforced here in the authorization layer rather than by the
   * links the browser happens to render.
   */
  requireRelease = false,
) => [
  "global::csrm-app-enabled",
  {
    name: "global::csrm-authorization",
    config: {
      operation,
      ...(scope === "resource"
        ? { requireQuestionnaireOwnership: true }
        : { requireQuestionnaireCollectionScope: true }),
      ...(scope === "review-collection" ? { allowAnalystQuestionnaireReviewScope: true } : {}),
      ...(requireRelease ? { requireQuestionnaireReleasedForRequestor: true } : {}),
    },
  },
];

const generationPolicies = (operation: string, requestScope = false) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, ...(requestScope ? { requireRequestOwnership: true } : {}) } },
];

/*
 * Phase 19 (D-04, D-13, D-16): a list's export is token-only, as every export is, and takes its list's policy config
 * plus the list read it discloses, which the caller must hold through the path that admitted the export.
 */
const exportRouteConfig = (operation: string, scope: "collection" | "review-collection", underlyingRead: string) => ({
  auth: { strategies: ["idambox-keycloak"] },
  policies: [
    "global::csrm-app-enabled",
    {
      name: "global::csrm-authorization",
      config: {
        operation,
        requireQuestionnaireCollectionScope: true,
        ...(scope === "review-collection" ? { allowAnalystQuestionnaireReviewScope: true } : {}),
        underlyingRead,
      },
    },
  ],
});

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      // Before every /v1/questionnaires/:questionnaireId route, so "export" is never read as a questionnaire id.
      method: "GET",
      path: "/v1/questionnaires/export",
      handler: "api::csrm-questionnaire.csrm-questionnaire.exportQuestionnaires",
      config: exportRouteConfig(CSRM_QUESTIONNAIRE_OPERATIONS.exportAll, "review-collection", CSRM_QUESTIONNAIRE_OPERATIONS.listAll),
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/questions",
      handler: "api::csrm-questionnaire.csrm-questionnaire.addQuestion",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.addQuestion, "resource") },
    },
    {
      method: "PATCH",
      path: "/v1/questionnaires/:questionnaireId/questions/:questionId",
      handler: "api::csrm-questionnaire.csrm-questionnaire.editQuestion",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.editQuestion, "resource") },
    },
    {
      method: "DELETE",
      path: "/v1/questionnaires/:questionnaireId/questions/:questionId",
      handler: "api::csrm-questionnaire.csrm-questionnaire.deleteQuestion",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.deleteQuestion, "resource") },
    },
    {
      method: "POST",
      path: "/v1/assessment_requests/:requestId/generate_questionnaire",
      handler: "api::csrm-questionnaire.csrm-questionnaire.generateQuestionnaire",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: generationPolicies(CSRM_QUESTIONNAIRE_OPERATIONS.generate, true) },
    },
    {
      method: "GET",
      path: "/v1/questionnaire_generation_jobs/:jobId",
      handler: "api::csrm-questionnaire.csrm-questionnaire.getGenerationJob",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: generationPolicies(CSRM_QUESTIONNAIRE_OPERATIONS.getGenerationJob) },
    },
    {
      method: "POST",
      path: "/v1/questionnaire_generation_jobs/:jobId/retry",
      handler: "api::csrm-questionnaire.csrm-questionnaire.retryGenerationJob",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: generationPolicies(CSRM_QUESTIONNAIRE_OPERATIONS.retryGenerationJob) },
    },
    {
      // D-25: any human analyst reads a request's current generation jobs; the request must exist.
      method: "GET",
      path: "/v1/assessment_requests/:requestId/generation_jobs",
      handler: "api::csrm-questionnaire.csrm-questionnaire.getRequestGenerationJobs",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: generationPolicies(CSRM_QUESTIONNAIRE_OPERATIONS.getRequestGenerationJobs, true) },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/ai_proposals",
      handler: "api::csrm-questionnaire.csrm-questionnaire.startAiProposals",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.startAiProposals, "resource") },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/questions/:questionId/rewrite",
      handler: "api::csrm-questionnaire.csrm-questionnaire.startQuestionRewrite",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.startQuestionRewrite, "resource") },
    },
    {
      method: "GET",
      path: "/v1/questionnaire_proposal_jobs/:jobId",
      handler: "api::csrm-questionnaire.csrm-questionnaire.getProposalJob",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: generationPolicies(CSRM_QUESTIONNAIRE_OPERATIONS.getProposalJob) },
    },
    {
      method: "POST",
      path: "/v1/questionnaire_proposal_jobs/:jobId/retry",
      handler: "api::csrm-questionnaire.csrm-questionnaire.retryProposalJob",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: generationPolicies(CSRM_QUESTIONNAIRE_OPERATIONS.retryProposalJob) },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/ai_proposal_decisions",
      handler: "api::csrm-questionnaire.csrm-questionnaire.decideAiProposals",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.decideAiProposals, "resource") },
    },
    {
      method: "GET",
      path: "/v1/questionnaires/:questionnaireId/ai_proposals",
      handler: "api::csrm-questionnaire.csrm-questionnaire.listAiProposals",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.listAiProposals, "resource") },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/release",
      handler: "api::csrm-questionnaire.csrm-questionnaire.release",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.release, "resource") },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/return_to_review",
      handler: "api::csrm-questionnaire.csrm-questionnaire.returnToReview",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.returnToReview, "resource") },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/revert_to_draft",
      handler: "api::csrm-questionnaire.csrm-questionnaire.revertToDraft",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.revertToDraft, "resource", true) },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/generate_assessment",
      handler: "api::csrm-questionnaire.csrm-questionnaire.generateAssessment",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.generateAssessment, "resource") },
    },
    {
      // Before /v1/my_questionnaires/status_summary, beside the list it exports.
      method: "GET",
      path: "/v1/my_questionnaires/export",
      handler: "api::csrm-questionnaire.csrm-questionnaire.exportMyQuestionnaires",
      config: exportRouteConfig(CSRM_QUESTIONNAIRE_OPERATIONS.exportMine, "collection", CSRM_QUESTIONNAIRE_OPERATIONS.listMine),
    },
    {
      method: "GET",
      path: "/v1/my_questionnaires/status_summary",
      handler: "api::csrm-questionnaire.csrm-questionnaire.statusSummary",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.statusSummary, "collection") },
    },
    {
      method: "GET",
      path: "/v1/my_questionnaires",
      handler: "api::csrm-questionnaire.csrm-questionnaire.listMine",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.listMine, "collection") },
    },
    {
      method: "GET",
      path: "/v1/questionnaires/review_summary",
      handler: "api::csrm-questionnaire.csrm-questionnaire.reviewSummary",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.reviewSummary, "review-collection") },
    },
    {
      method: "GET",
      path: "/v1/questionnaires",
      handler: "api::csrm-questionnaire.csrm-questionnaire.listAll",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.listAll, "review-collection") },
    },
    {
      method: "PATCH",
      path: "/v1/questionnaires/:questionnaireId/answers",
      handler: "api::csrm-questionnaire.csrm-questionnaire.findWorkflowOne",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("PATCH:/api/v1/questionnaires/{questionnaireId}/answers", "resource", true) },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/submit",
      handler: "api::csrm-questionnaire.csrm-questionnaire.findWorkflowOne",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies("POST:/api/v1/questionnaires/{questionnaireId}/submit", "resource", true) },
    },
    {
      method: "GET",
      path: "/v1/questionnaires/:questionnaireId/questions",
      handler: "api::csrm-questionnaire.csrm-questionnaire.listQuestions",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.listQuestions, "resource", true) },
    },
    {
      method: "GET",
      path: "/v1/questionnaires/:questionnaireId",
      handler: "api::csrm-questionnaire.csrm-questionnaire.findWorkflowOne",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_QUESTIONNAIRE_OPERATIONS.findOne, "resource", true) },
    },
  ],
};

export default config;
