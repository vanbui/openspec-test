import type { Core } from "@strapi/strapi";

import { CSRM_TREATMENT_EVIDENCE_OPERATIONS } from "../operations";

/*
 * Phase 20 (D-03 item 3; form 8; ruling 6): the treatment evidence routes, in their own router outside the 20 route files
 * lms's 02-07 counts (the core router keeps `only: []`). Every route names the shared idambox-keycloak strategy; the
 * policy requires function.risk_register.treatment_evidence_api and the service decides the record rules.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/risks/:riskId/evidence",
      handler: "api::csrm-treatment-evidence.treatment-evidence.list",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_TREATMENT_EVIDENCE_OPERATIONS.list) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/evidence",
      handler: "api::csrm-treatment-evidence.treatment-evidence.upload",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_TREATMENT_EVIDENCE_OPERATIONS.upload) },
    },
    {
      method: "GET",
      path: "/v1/risks/:riskId/evidence/:evidenceId/content",
      handler: "api::csrm-treatment-evidence.treatment-evidence.download",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_TREATMENT_EVIDENCE_OPERATIONS.download) },
    },
    {
      method: "PUT",
      path: "/v1/risks/:riskId/evidence/:evidenceId/removal",
      handler: "api::csrm-treatment-evidence.treatment-evidence.setRemoval",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_TREATMENT_EVIDENCE_OPERATIONS.setRemoval) },
    },
  ],
};

export default config;
