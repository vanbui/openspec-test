import type { Core } from "@strapi/strapi";

import { CSRM_ADMINISTRATION_OPERATIONS } from "../operations";

/*
 * Phase 22 (22-09; D-18, D-03 group 3; ruling 6): retiring and reinstating a Risk Type, in their own router outside the
 * route files lms's 02-07 counts, so its settings count stays as it was. Each route names the shared idambox-keycloak
 * strategy and is the Admin's alone (function.administration.risk_types_manage_api .api.07 and .api.08); Strapi decides
 * on the resolved IdamBox User, never on the auth mode.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdminScope: true } },
];

const route = (path: string, handler: "retireRiskType" | "reinstateRiskType") => ({
  method: "POST" as const,
  path,
  handler: `api::csrm-administration.csrm-administration.${handler}`,
  config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ADMINISTRATION_OPERATIONS[handler]) },
});

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    route("/v1/risk_types/:riskTypeId/retire", "retireRiskType"),
    route("/v1/risk_types/:riskTypeId/reinstate", "reinstateRiskType"),
  ],
};

export default config;
