import type { Core } from "@strapi/strapi";

import { CSRM_REQUEST_LIST_OPERATIONS } from "../operations";

/*
 * Phase 22 (22-10; D-02, D-03 group 2, D-19; ruling 6): the division and business unit lists and the request form's
 * metadata, in their own router outside the route files lms's 02-07 counts, so its settings count stays as it was. Every
 * route names the shared idambox-keycloak strategy and the application guard; Strapi decides on the resolved IdamBox
 * User, never on the auth mode. The list operations are the Admin's alone (requireAdminScope; ADMIN_ONLY_OPERATIONS);
 * the form metadata is every active user's, through the Requestor birthright.
 */
type Handler =
  | "list"
  | "createDivision"
  | "updateDivision"
  | "retireDivision"
  | "reinstateDivision"
  | "createBusinessUnit"
  | "updateBusinessUnit"
  | "retireBusinessUnit"
  | "reinstateBusinessUnit"
  | "formMetadata";

type Policy = string | { name: string; config: { operation: string; requireAdminScope?: boolean } };

const adminPolicies = (operation: string): Policy[] => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdminScope: true } },
];

const formPolicies = (operation: string): Policy[] => ["global::csrm-app-enabled", { name: "global::csrm-authorization", config: { operation } }];

const route = (method: "GET" | "POST" | "PATCH", path: string, handler: Handler, policies: Policy[]) => ({
  method,
  path,
  handler: `api::csrm-division.request-lists.${handler}`,
  config: { auth: { strategies: ["idambox-keycloak"] }, policies },
});

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    route("GET", "/v1/divisions", "list", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.listDivisions)),
    route("POST", "/v1/divisions", "createDivision", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.createDivision)),
    route("PATCH", "/v1/divisions/:divisionId", "updateDivision", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.updateDivision)),
    route("POST", "/v1/divisions/:divisionId/retire", "retireDivision", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.retireDivision)),
    route("POST", "/v1/divisions/:divisionId/reinstate", "reinstateDivision", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.reinstateDivision)),
    route("POST", "/v1/divisions/:divisionId/business_units", "createBusinessUnit", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.createBusinessUnit)),
    route("PATCH", "/v1/business_units/:businessUnitId", "updateBusinessUnit", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.updateBusinessUnit)),
    route("POST", "/v1/business_units/:businessUnitId/retire", "retireBusinessUnit", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.retireBusinessUnit)),
    route("POST", "/v1/business_units/:businessUnitId/reinstate", "reinstateBusinessUnit", adminPolicies(CSRM_REQUEST_LIST_OPERATIONS.reinstateBusinessUnit)),
    route("GET", "/v1/assessment_requests/form_metadata", "formMetadata", formPolicies(CSRM_REQUEST_LIST_OPERATIONS.getRequestFormMetadata)),
  ],
};

export default config;
