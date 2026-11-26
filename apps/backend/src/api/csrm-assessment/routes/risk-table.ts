import type { Core } from "@strapi/strapi";

import { CSRM_ASSESSMENT_OPERATIONS, CSRM_RISK_TABLE_OPERATIONS } from "../operations";

/*
 * Phase 18 (D-02, D-13, D-23, D-25; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The Bulk Change
 * Operation" and "Import of an Assessment's Risks and Mitigation Controls"): the risk table's routes in their own router
 * beside the assessment routes (16-05's risk curation shape), so Strapi keeps the auth scope it fills in for each router's
 * routes. Every route names the Keycloak strategy and is human Security Analyst only: an API-only Function on
 * role.security_analyst and HUMAN_ANALYST_ONLY_OPERATIONS; the handler then requires the analyst assessment scope.
 */
const policies = (operation: string, underlyingRead?: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, ...(underlyingRead ? { underlyingRead } : {}) } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/risk_changes",
      handler: "api::csrm-assessment.risk-table.saveRiskChanges",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TABLE_OPERATIONS.saveRiskChanges) },
    },
    // 18-09 (D-23): the import's preview, commit, template and error report; `:table` is `risks` or `mitigation_controls`.
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/risk_imports/:table/preview",
      handler: "api::csrm-assessment.risk-table.previewRiskImport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TABLE_OPERATIONS.previewRiskImport) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/risk_imports/:table/commit",
      handler: "api::csrm-assessment.risk-table.commitRiskImport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TABLE_OPERATIONS.commitRiskImport) },
    },
    {
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/risk_imports/:table/template",
      handler: "api::csrm-assessment.risk-table.downloadRiskImportTemplate",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TABLE_OPERATIONS.downloadRiskImportTemplate) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/risk_imports/:table/error_report",
      handler: "api::csrm-assessment.risk-table.downloadRiskImportErrorReport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TABLE_OPERATIONS.downloadRiskImportErrorReport) },
    },
    // 18-09 (D-24, D-25; 19 D-13): the current view as a file. The export never widens its read: the caller must hold the
    // analyst assessment read through the same grant path (underlyingRead), and the service identity is refused whatever
    // it holds (SERVICE_IDENTITY_REFUSED_OPERATIONS).
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/risks/export",
      handler: "api::csrm-assessment.risk-table.exportRiskTable",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TABLE_OPERATIONS.exportRiskTable, CSRM_ASSESSMENT_OPERATIONS.findOne) },
    },
  ],
};

export default config;
