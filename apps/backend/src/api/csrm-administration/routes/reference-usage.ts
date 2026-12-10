import type { Core } from "@strapi/strapi";

import { CSRM_REFERENCE_USAGE_OPERATIONS } from "../operations";

/*
 * Phase 20 (D-22, D-24; form 8; ruling 6): the reference records' Used in reads and the request field suggestions, in
 * their own router outside the route files lms's 02-07 counts, so its settings count stays as it was. Every route names
 * the shared idambox-keycloak strategy; the policy and each read's record rule decide.
 */
/* The usage reads take the Administration read scope (Phase 22, 22-04: the human Security Analyst or the Admin); the suggestions take none. */
const policies = (operation: string, administration: boolean) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: administration ? { operation, requireAdministrationReadScope: true } : { operation } },
];

const route = (path: string, handler: string, operation: string, administration = true) => ({
  method: "GET" as const,
  path,
  handler: `api::csrm-administration.csrm-administration.${handler}`,
  config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(operation, administration) },
});

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    route("/v1/information_systems/:informationSystemId/usage", "getInformationSystemUsage", CSRM_REFERENCE_USAGE_OPERATIONS.getInformationSystemUsage),
    route("/v1/information_assets/:informationAssetId/usage", "getInformationAssetUsage", CSRM_REFERENCE_USAGE_OPERATIONS.getInformationAssetUsage),
    route("/v1/controls/:controlId/usage", "getControlUsage", CSRM_REFERENCE_USAGE_OPERATIONS.getControlUsage),
    route("/v1/risk_types/:riskTypeId/usage", "getRiskTypeUsage", CSRM_REFERENCE_USAGE_OPERATIONS.getRiskTypeUsage),
    route("/v1/request_field_suggestions", "listRequestFieldSuggestions", CSRM_REFERENCE_USAGE_OPERATIONS.listRequestFieldSuggestions, false),
  ],
};

export default config;
