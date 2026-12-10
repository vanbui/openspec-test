import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [{ method: "GET", path: "/v1/lms/admin/audit_events", handler: "admin.listAuditEvents",
    config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/audit_events" } },
      { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/audit_events" } },
    ] } }],
};
export default router;
