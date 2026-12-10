import type { Core } from "@strapi/strapi";

import { CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS } from "../operations";

/*
 * Phase 22 (22-13; D-20, D-02; ruling 6): shared-view governance, in its own router outside the route files lms's 02-07
 * counts, so its settings count stays as it was. Every route names the shared idambox-keycloak strategy, the application
 * guard and the Admin scope (ADMIN_ONLY_OPERATIONS): Strapi refuses every caller but the Admin, the service identity
 * included, on the resolved IdamBox User before any view is read, never on the auth mode.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdminScope: true } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/shared_views",
      handler: "api::csrm-saved-view.shared-view-governance.list",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS.listSharedViews) },
    },
    {
      method: "PATCH",
      path: "/v1/shared_views/:viewId",
      handler: "api::csrm-saved-view.shared-view-governance.rename",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS.renameSharedView) },
    },
    {
      method: "POST",
      path: "/v1/shared_views/:viewId/unshare",
      handler: "api::csrm-saved-view.shared-view-governance.unshare",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS.unshareSharedView) },
    },
    {
      method: "POST",
      path: "/v1/shared_views/:viewId/restore_sharing",
      handler: "api::csrm-saved-view.shared-view-governance.restoreSharing",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS.restoreSharedViewSharing) },
    },
    {
      method: "POST",
      path: "/v1/shared_views/:viewId/transfer",
      handler: "api::csrm-saved-view.shared-view-governance.transfer",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS.transferSharedView) },
    },
  ],
};

export default config;
