import type { Core } from "@strapi/strapi";

import { CSRM_ACCESS_REVIEW_OPERATIONS } from "../operations";

/*
 * Phase 22 (22-12; D-02, D-07, D-12; ruling 6): the access review reads, in their own router outside the route files lms's
 * 02-07 counts, so its settings count stays as it was. Every route names the shared idambox-keycloak strategy, the
 * application guard and the Admin scope (ADMIN_ONLY_OPERATIONS): Strapi refuses every caller but the Admin, the service
 * identity included, on the resolved IdamBox User before anything is read, never on the auth mode. Each export comes
 * before any parametrised sibling and names its list as `underlyingRead`.
 */
type Policy = string | { name: string; config: { operation: string; requireAdminScope: true; underlyingRead?: string } };

const policies = (operation: string, underlyingRead?: string): Policy[] => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdminScope: true, ...(underlyingRead === undefined ? {} : { underlyingRead }) } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/role_holders/export",
      handler: "api::csrm-configuration-change.access-review.exportRoleHolders",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: policies(CSRM_ACCESS_REVIEW_OPERATIONS.exportRoleHolders, CSRM_ACCESS_REVIEW_OPERATIONS.listRoleHolders),
      },
    },
    {
      method: "GET",
      path: "/v1/role_holders",
      handler: "api::csrm-configuration-change.access-review.listRoleHolders",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCESS_REVIEW_OPERATIONS.listRoleHolders) },
    },
    {
      method: "GET",
      path: "/v1/configuration_changes/export",
      handler: "api::csrm-configuration-change.access-review.exportChanges",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: policies(CSRM_ACCESS_REVIEW_OPERATIONS.exportConfigurationChanges, CSRM_ACCESS_REVIEW_OPERATIONS.listConfigurationChanges),
      },
    },
    {
      method: "GET",
      path: "/v1/configuration_changes",
      handler: "api::csrm-configuration-change.access-review.listChanges",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_ACCESS_REVIEW_OPERATIONS.listConfigurationChanges) },
    },
  ],
};

export default config;
