import type { Core } from "@strapi/strapi";

import { CSRM_MY_RISKS_OPERATIONS } from "../operations";

/*
 * Phase 20 (D-03 item 1; form 8; ruling 6): the owner reads, in their own router outside the 20 route files lms's 02-07
 * counts; the summary and the export come before the id route. Every route names the shared idambox-keycloak strategy.
 */
const policies = (operation: string, underlyingRead?: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, ...(underlyingRead === undefined ? {} : { underlyingRead }) } },
];

const route = (path: string, handler: string, operation: string, underlyingRead?: string) => ({
  method: "GET" as const,
  path,
  handler: `api::csrm-risk.my-risks.${handler}`,
  config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(operation, underlyingRead) },
});

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    route("/v1/my_risks", "list", CSRM_MY_RISKS_OPERATIONS.listMyRisks),
    route("/v1/my_risks/summary", "summary", CSRM_MY_RISKS_OPERATIONS.myRisksSummary),
    // Phase 20 security audit S2-U-1 (BE2-02's rule): the file holds the list's rows, so it needs the list read too.
    route("/v1/my_risks/export", "export", CSRM_MY_RISKS_OPERATIONS.exportMyRisks, CSRM_MY_RISKS_OPERATIONS.listMyRisks),
    route("/v1/my_risks/:riskId", "findOne", CSRM_MY_RISKS_OPERATIONS.getMyRisk),
    route("/v1/my_risks/:riskId/history", "history", CSRM_MY_RISKS_OPERATIONS.getMyRiskHistory),
  ],
};

export default config;
