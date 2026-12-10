export const CSRM_QUESTIONNAIRE_OPERATIONS = {
  listMine: "GET:/api/v1/my_questionnaires",
  // Phase 19 (D-04, D-13): the caller's own questionnaires exported whole, for every person through the birthright.
  exportMine: "GET:/api/v1/my_questionnaires/export",
  statusSummary: "GET:/api/v1/my_questionnaires/status_summary",
  listAll: "GET:/api/v1/questionnaires",
  // Phase 19 (D-04, D-13): the analyst review list exported whole, human Security Analyst only.
  exportAll: "GET:/api/v1/questionnaires/export",
  reviewSummary: "GET:/api/v1/questionnaires/review_summary",
  findOne: "GET:/api/v1/questionnaires/{questionnaireId}",
  listQuestions: "GET:/api/v1/questionnaires/{questionnaireId}/questions",
  generateAssessment: "POST:/api/v1/questionnaires/{questionnaireId}/generate_assessment",
  revertToDraft: "POST:/api/v1/questionnaires/{questionnaireId}/revert_to_draft",
  release: "POST:/api/v1/questionnaires/{questionnaireId}/release",
  returnToReview: "POST:/api/v1/questionnaires/{questionnaireId}/return_to_review",
  addQuestion: "POST:/api/v1/questionnaires/{questionnaireId}/questions",
  editQuestion: "PATCH:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
  deleteQuestion: "DELETE:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}",
  generate: "POST:/api/v1/assessment_requests/{requestId}/generate_questionnaire",
  getGenerationJob: "GET:/api/v1/questionnaire_generation_jobs/{jobId}",
  retryGenerationJob: "POST:/api/v1/questionnaire_generation_jobs/{jobId}/retry",
  getRequestGenerationJobs: "GET:/api/v1/assessment_requests/{requestId}/generation_jobs",
  // Phase 15 (D-03): the questionnaire AI operations, each human analyst-only.
  startAiProposals: "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
  listAiProposals: "GET:/api/v1/questionnaires/{questionnaireId}/ai_proposals",
  startQuestionRewrite: "POST:/api/v1/questionnaires/{questionnaireId}/questions/{questionId}/rewrite",
  getProposalJob: "GET:/api/v1/questionnaire_proposal_jobs/{jobId}",
  retryProposalJob: "POST:/api/v1/questionnaire_proposal_jobs/{jobId}/retry",
  decideAiProposals: "POST:/api/v1/questionnaires/{questionnaireId}/ai_proposal_decisions",
} as const;

/*
 * Phase 22 (22-14; G-20; D-22, D-03 group 8; ruling 6; docs/contract-gaps/phase-22-manual-start.md): starting a
 * questionnaire or an assessment draft without AI when generation is refused or unavailable, served by
 * routes/manual-start.ts and held by `function.generation.manual_start_api` (role.security_analyst only). Each is a
 * literal in MANUAL_START_OPERATIONS (policies/csrm-authorization.ts), refused to the service identity, and only the
 * request's assigned analyst may start (13 D-10).
 */
export const CSRM_MANUAL_START_OPERATIONS = Object.freeze({
  startQuestionnaireWithoutAi: "POST:/api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai",
  startAssessmentWithoutAi: "POST:/api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai",
} as const);
