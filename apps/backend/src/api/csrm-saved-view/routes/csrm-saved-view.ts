import type { Core } from "@strapi/strapi";

import { CSRM_SAVED_VIEW_OPERATIONS } from "../operations";

/*
 * Phase 18 (D-09, D-25; docs/contract-gaps/phase-18-saved-views.md): the saved-view operations, in their own standalone
 * router. CsrmSavedView has no core router, so nothing else reaches the type. Every route names the Keycloak strategy and
 * is human Security Analyst only (function.saved_views.manage_api and HUMAN_ANALYST_ONLY_OPERATIONS); the handler then
 * scopes every read and write to the resolved IdamBox User, the views' owner.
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
      path: "/v1/saved_views",
      handler: "api::csrm-saved-view.csrm-saved-view.list",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SAVED_VIEW_OPERATIONS.listSavedViews) },
    },
    {
      method: "POST",
      path: "/v1/saved_views",
      handler: "api::csrm-saved-view.csrm-saved-view.create",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SAVED_VIEW_OPERATIONS.createSavedView) },
    },
    {
      method: "PATCH",
      path: "/v1/saved_views/:viewId",
      handler: "api::csrm-saved-view.csrm-saved-view.update",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SAVED_VIEW_OPERATIONS.updateSavedView) },
    },
    {
      method: "DELETE",
      path: "/v1/saved_views/:viewId",
      handler: "api::csrm-saved-view.csrm-saved-view.delete",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_SAVED_VIEW_OPERATIONS.deleteSavedView) },
    },
  ],
};

export default config;
