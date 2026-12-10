import type { Core } from "@strapi/strapi";
const router: Core.RouterConfig = { type: "content-api", routes: [
{ method: "PUT", path: "/v1/lms/admin/classes/:classId/tutors", handler: "admin.setClassTutors", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/admin/classes/{classId}/tutors" } },
 { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/admin/classes/{classId}/tutors" } } ] } },
{ method: "POST", path: "/v1/lms/admin/classes", handler: "admin.createClass", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/classes" } },
 { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/classes" } } ] } },{ method: "PUT", path: "/v1/lms/admin/classes/:classId", handler: "admin.updateClass", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/admin/classes/{classId}" } },
 { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/admin/classes/{classId}" } } ] } },{ method: "GET", path: "/v1/lms/admin/classes", handler: "admin.listClasses", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/classes" } },
 { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/classes" } } ] } },
{ method: "GET", path: "/v1/lms/admin/classes/:classId", handler: "admin.getClass", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/classes/{classId}" } },
 { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/classes/{classId}" } } ] } },
{ method: "GET", path: "/v1/lms/admin/classes/:classId/roster", handler: "admin.getRoster", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/classes/{classId}/roster" } },
 { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/classes/{classId}/roster" } } ] } },
{ method: "GET", path: "/v1/lms/admin/references", handler: "admin.getReferences", config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
 { name: "global::idambox-app-enabled", config: { application: "lms" } },
 { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/references" } },
 { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/references" } } ] } }] };
export default router;
