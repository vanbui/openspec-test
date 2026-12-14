export const CSRM_ASSESSMENT_DRAFT_OPERATIONS = {
  getJob: "GET:/api/v1/assessment_draft_jobs/{jobId}",
  retryJob: "POST:/api/v1/assessment_draft_jobs/{jobId}/retry",
} as const;

export const CSRM_ASSESSMENT_OPERATIONS = {
  list: "GET:/api/v1/risk_assessments",
  statusSummary: "GET:/api/v1/risk_assessments/status_summary",
  findOne: "GET:/api/v1/risk_assessments/{assessmentId}",
  update: "PATCH:/api/v1/risk_assessments/{assessmentId}",
  decideAiProposals: "POST:/api/v1/risk_assessments/{assessmentId}/ai_proposal_decisions",
  /* Phase 16 (D-03 items 4 to 7, D-43): the human-analyst-only risk AI proposal operations (routes/risk-proposals.ts). */
  startRiskSuggestions: "POST:/api/v1/risk_assessments/{assessmentId}/risk_suggestions",
  startRiskRewrite: "POST:/api/v1/risks/{riskId}/rewrite",
  getRiskProposalJob: "GET:/api/v1/risk_proposal_jobs/{jobId}",
  retryRiskProposalJob: "POST:/api/v1/risk_proposal_jobs/{jobId}/retry",
  listRiskAiProposals: "GET:/api/v1/risk_assessments/{assessmentId}/ai_proposals",
  /* Phase 17 (D-46, D-47; plan 17-14): "Reassess residual risk", human Security Analyst only (routes/risk-proposals.ts). */
  startResidualReassessment: "POST:/api/v1/risk_assessments/{assessmentId}/residual_reassessments",
  /* Phase 19 (D-03 group 2, D-14, D-21): the released risk assessment's export, for every reader of the released record. */
  exportReleased: "GET:/api/v1/risk_assessments/{assessmentId}/export",
  /* Phase 19 (D-03 group 1, D-04, D-13): the two assessment lists' exports, human-analyst-only and own-records. */
  exportList: "GET:/api/v1/risk_assessments/export",
  exportMine: "GET:/api/v1/my_risk_assessments/export",
} as const;

/*
 * Phase 17 (D-03, D-17; docs/contract-gaps/phase-17-response-rounds.md "Operations, Functions, Reasons and Bounds"):
 * the response operations, human Security Analyst only unless stated. 17-05 adds owner nomination, 17-09 the rounds and
 * 17-11 the participants' responses and 17-13 the decisions; a later Phase 17 plan adds the residual reassessment here.
 */
export const CSRM_RESPONSE_OPERATIONS = {
  nominateRiskOwners: "PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners",
  /* 17-09 (D-09): "Release for response", opening round n (routes/response-rounds.ts). */
  openResponseRound: "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds",
  /* 17-09 (D-12): "Close round {n}" (routes/response-rounds.ts). */
  closeResponseRound: "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close",
  /* 17-11 (D-36): the rounds read, for analysts and participants (routes/csrm-assessment.ts). */
  listResponseRounds: "GET:/api/v1/risk_assessments/{assessmentId}/response_rounds",
  /* 17-11 (D-31 to D-35): the caller's own response, through the Requestor birthright (routes/csrm-assessment.ts). */
  getMyResponse: "GET:/api/v1/risk_assessments/{assessmentId}/my_response",
  saveMyResponse: "PUT:/api/v1/risk_assessments/{assessmentId}/my_response",
  submitMyResponse: "POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit",
  /* 17-13 (D-38, D-39): the analyst's decisions on the submitted responses, one batch (routes/csrm-assessment.ts). */
  decideResponseItems: "POST:/api/v1/risk_assessments/{assessmentId}/response_decisions",
} as const;

/*
 * Phase 17.1 (D-03, D-05, D-11 to D-14; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "Operations, Functions,
 * Reasons and Bounds"): the review and acceptance operations, which record 2's acceptance rounds and decisions share.
 * 17.1-05 adds the explicit review and its Undo (function.assessment_review.review_api) and peer approval
 * (function.assessment_review.peer_approval_api), human Security Analyst only; 17.1-06 executive approver naming
 * (function.risk_owners.executive_approvers_api), human Security Analyst only; 17.1-07 the acceptance rounds
 * (function.acceptance_rounds.manage_api, human Security Analyst only).
 */
export const CSRM_ACCEPTANCE_OPERATIONS = {
  /* 17.1-05 (D-05): "Mark reviewed", the assigned analyst's (routes/csrm-assessment.ts). */
  markReviewed: "POST:/api/v1/risk_assessments/{assessmentId}/review",
  /* 17.1-05 (D-05; G-4): its Undo, bound to the review's `reviewedAt` (routes/csrm-assessment.ts). */
  undoReview: "POST:/api/v1/risk_assessments/{assessmentId}/review/undo",
  /* 17.1-05 (D-13): the eligible-colleague read, at most 50 by display name (routes/csrm-assessment.ts). */
  listPeerApprovers: "GET:/api/v1/risk_assessments/{assessmentId}/peer_approvers",
  /* 17.1-05 (D-12): asking a named colleague, or nobody, a compare-and-set on expectedApproverId (routes/csrm-assessment.ts). */
  setPeerApprover: "PUT:/api/v1/risk_assessments/{assessmentId}/peer_approver",
  /* 17.1-05 (D-14): the named colleague's approval of the current review (routes/csrm-assessment.ts). */
  approveAsPeer: "POST:/api/v1/risk_assessments/{assessmentId}/peer_approval",
  /*
   * 17.1-06 (D-15; record 2): "Set one executive approver for every risk that needs one" (22-UI-SPEC amendment 9: the
   * risks the Admin's appetite gives one), 1 to 200 Risks in one batch (function.risk_owners.executive_approvers_api;
   * routes/csrm-assessment.ts).
   */
  setExecutiveApprovers: "PUT:/api/v1/risk_assessments/{assessmentId}/executive_approvers",
  /*
   * 17.1-07 (D-19 to D-22; record 2): "Submit final assessment", opening acceptance round n as the assigned analyst
   * (function.acceptance_rounds.manage_api; routes/csrm-assessment.ts).
   */
  submitFinalAssessment: "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
  /* 17.1-07 (D-25): "Recall round {n}", with a reason, as the assigned analyst (routes/csrm-assessment.ts). */
  recallAcceptanceRound: "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall",
  /*
   * 17.1-07 (D-22, D-47 as amended): the acceptance read, every round and decision row, for analysts and participants
   * (function.acceptance_rounds.read_api; routes/csrm-assessment.ts).
   */
  listAcceptanceRounds: "GET:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds",
  /*
   * 17.1-08 (D-26 to D-36): "Record decisions", each item by the person named on its risk, through the Requestor
   * birthright (function.risk_decisions.record_api; routes/csrm-assessment.ts).
   */
  recordRiskDecisions: "POST:/api/v1/risk_assessments/{assessmentId}/risk_decisions",
  /*
   * 17.2-05 (D-11; docs/contract-gaps/phase-17.2-contest-points.md "Sending Back and Readiness"): "Send back", a current
   * risk owner's or executive approver's with an open contest point of their own in the open round, through the
   * Requestor birthright (function.contest_points.raise_api; routes/csrm-assessment.ts).
   */
  returnAcceptanceRound: "POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return",
  /*
   * 17.2-08 (D-15; docs/contract-gaps/phase-17.2-contest-points.md "Comparisons and History"): the assessment history,
   * round by round, for participants and human Security Analysts (function.contest_points.read_api; routes/csrm-assessment.ts).
   */
  getAssessmentHistory: "GET:/api/v1/risk_assessments/{assessmentId}/history",
} as const;

/*
 * Phase 18 (D-13, D-25; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The Bulk Change Operation"): the risk
 * table's operations, each served by routes/risk-table.ts and granted through an API-only, human-only Function.
 */
export const CSRM_RISK_TABLE_OPERATIONS = {
  /* 18-07: every unsaved change of the table in one all-or-nothing call (function.risk_table.changes_api). */
  saveRiskChanges: "POST:/api/v1/risk_assessments/{assessmentId}/risk_changes",
  /* 18-09 (D-23): an assessment's risks or mitigation controls from a spreadsheet (function.risk_table.import_api). */
  previewRiskImport: "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview",
  commitRiskImport: "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit",
  downloadRiskImportTemplate: "GET:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template",
  downloadRiskImportErrorReport: "POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report",
  /* 18-09 (D-24): the table's current view as a CSV or XLSX file (function.risk_table.export_api). */
  exportRiskTable: "POST:/api/v1/risk_assessments/{assessmentId}/risks/export",
} as const;
