export const CSRM_RISK_OPERATIONS = {
  listRegister: "GET:/api/v1/risks",
  getDetail: "GET:/api/v1/risks/{riskId}",
  list: "GET:/api/v1/risk_assessments/{assessmentId}/risks",
  create: "POST:/api/v1/risk_assessments/{assessmentId}/risks",
  update: "PATCH:/api/v1/risks/{riskId}",
  listRiskTypes: "GET:/api/v1/risk_types?picker=assessment",
  listControls: "GET:/api/v1/controls?picker=assessment",
  searchActiveUsers: "GET:/api/v1/users?search={query}",
  /* Phase 16 (D-03 items 1 to 3, D-43): risk curation, human Security Analyst only. */
  withdrawRisks: "POST:/api/v1/risk_assessments/{assessmentId}/risk_withdrawals",
  reinstateRisks: "POST:/api/v1/risk_assessments/{assessmentId}/risk_reinstatements",
  getRiskHistory: "GET:/api/v1/risks/{riskId}/history",
  /*
   * Phase 19 (D-03 group 1, D-13): the Risk register export, at the catalogue URL verbatim (its query included), human
   * Security Analyst only, with the register read as its underlying read.
   */
  exportRegister: "GET:/api/v1/risks/export?format={format}",
  /*
   * Phase 21 (21-12; D-03 item 4, D-15; ruling 5): the register's heat map, human Security Analyst only, with the register
   * read as its underlying read, served from routes/risk-heat-map.ts.
   */
  heatMap: "GET:/api/v1/risk_heat_map",
} as const;

/*
 * Phase 20 (D-02, D-03 item 2; docs/contract-gaps/phase-20-treatment-tracking.md, "Operations, Functions, Reasons and
 * Bounds"): the treatment acts on a released risk, granted to role.requestor and role.security_analyst through
 * function.risk_register.treatment_api, never the agent; record rules (risk-people.ts) decide who may take each act.
 */
export const CSRM_RISK_TRACKING_OPERATIONS = {
  setTreatmentProgress: "PUT:/api/v1/risks/{riskId}/treatment/progress",
  addProgressNote: "POST:/api/v1/risks/{riskId}/treatment/notes",
  completeTreatment: "POST:/api/v1/risks/{riskId}/treatment/completion",
  reopenTreatment: "POST:/api/v1/risks/{riskId}/treatment/reopening",
  changeTreatment: "PATCH:/api/v1/risks/{riskId}/treatment",
} as const;

/*
 * Phase 20 (D-14 to D-17; 20-08): the analyst acts on a released risk (function.risk_register.post_release_api,
 * role.security_analyst only, human analyst only) and the decision review (function.risk_register.decision_review_api,
 * role.requestor and role.security_analyst; the record rules choose the reviewer).
 */
export const CSRM_POST_RELEASE_OPERATIONS = {
  closeRisk: "POST:/api/v1/risks/{riskId}/close",
  reopenRisk: "POST:/api/v1/risks/{riskId}/reopen",
  recordResidualReview: "POST:/api/v1/risks/{riskId}/residual_reviews",
  recordControlDelivery: "PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery",
  reviewDecision: "POST:/api/v1/risks/{riskId}/decision_reviews",
} as const;

/*
 * Phase 20 (D-19 to D-21; 20-09): "My risks and treatments" and the owner risk reads, granted to role.requestor and
 * role.security_analyst through function.risk_register.my_risks_api; Strapi scopes every row to the viewer's parts.
 */
export const CSRM_MY_RISKS_OPERATIONS = {
  listMyRisks: "GET:/api/v1/my_risks",
  myRisksSummary: "GET:/api/v1/my_risks/summary",
  exportMyRisks: "GET:/api/v1/my_risks/export",
  getMyRisk: "GET:/api/v1/my_risks/{riskId}",
  getMyRiskHistory: "GET:/api/v1/my_risks/{riskId}/history",
} as const;
