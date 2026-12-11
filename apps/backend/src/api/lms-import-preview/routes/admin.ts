import type { Core } from "@strapi/strapi";
const router: Core.RouterConfig = { type: "content-api", routes: [
{ method: "POST", path: "/v1/lms/admin/imports/:previewId/commit", handler: "admin.commitImport", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/imports/{previewId}/commit" } },
 { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/imports/{previewId}/commit" } } ] } },
{ method: "POST", path: "/v1/lms/admin/imports/preview", handler: "admin.previewImport", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/imports/preview" } },
 { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/imports/preview" } } ] } },
{ method: "GET", path: "/v1/lms/admin/imports/:previewId", handler: "admin.getImportPreview", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/imports/{previewId}" } },
 { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/imports/{previewId}" } } ] } }] };
export default router;
