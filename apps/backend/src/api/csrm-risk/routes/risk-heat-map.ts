import type { Core } from "@strapi/strapi";

import { CSRM_RISK_OPERATIONS } from "../operations";

/*
 * Phase 21 (21-12; D-02, D-03 item 4, D-15; ruling 5; form 8): the Risk register's heat map, in a router of its own beside
 * the Risk routes, outside the route files lms's 02-07 counts, so lms's settings stay as they are. Its path is a sibling
 * of /v1/risks that no /v1/risks/:riskId route can capture. It names the shared idambox-keycloak strategy and the
 * register's own policy form (routes/csrm-risk.ts riskRegisterPolicies): the register's collection scope, with the
 * register list as its underlying read.
 */
const riskRegisterPolicies = (operation: string, underlyingRead: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAnalystRiskRegisterScope: true, underlyingRead } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/risk_heat_map",
      handler: "api::csrm-risk.csrm-risk.heatMap",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: riskRegisterPolicies(CSRM_RISK_OPERATIONS.heatMap, CSRM_RISK_OPERATIONS.listRegister) },
    },
  ],
};

export default config;
