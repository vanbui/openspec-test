/*
 * Phase 20 (D-02, D-03 item 3; docs/contract-gaps/phase-20-treatment-tracking.md, "Operations, Functions, Reasons and
 * Bounds"): a released risk's treatment evidence, granted to role.requestor and role.security_analyst through
 * function.risk_register.treatment_evidence_api, never the agent; the record rules decide each reader and act.
 */
export const CSRM_TREATMENT_EVIDENCE_OPERATIONS = {
  list: "GET:/api/v1/risks/{riskId}/evidence",
  upload: "POST:/api/v1/risks/{riskId}/evidence",
  download: "GET:/api/v1/risks/{riskId}/evidence/{evidenceId}/content",
  setRemoval: "PUT:/api/v1/risks/{riskId}/evidence/{evidenceId}/removal",
} as const;
