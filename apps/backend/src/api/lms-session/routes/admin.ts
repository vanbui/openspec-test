import type { Core } from "@strapi/strapi";
const router: Core.RouterConfig = {
  type: "content-api",
  routes: [{
    method: "GET", path: "/v1/lms/admin/sessions", handler: "admin.listSessions",
    config: {
      auth: { strategies: ["idambox-keycloak"] },
      policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/sessions" } },
        { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/sessions" } },
      ],
    },
  },
  { method: "POST", path: "/v1/lms/admin/classes/:classId/sessions/generate", handler: "admin.generateSessions", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/classes/{classId}/sessions/generate" } },
      { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/classes/{classId}/sessions/generate" } },
    ],
  } },
  { method: "POST", path: "/v1/lms/admin/sessions/:sessionId/cancel", handler: "admin.cancelSession", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/cancel" } },
      { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/cancel" } },
    ],
  } },
  { method: "POST", path: "/v1/lms/admin/sessions/:sessionId/move", handler: "admin.moveSession", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/move" } },
      { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/move" } },
    ],
  } },
  { method: "POST", path: "/v1/lms/admin/sessions/:sessionId/make_up", handler: "admin.bookMakeUp", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/make_up" } },
      { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/make_up" } },
    ],
  } },
  { method: "GET", path: "/v1/lms/admin/sessions/:sessionId/roll", handler: "admin.getSessionRoll", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/sessions/{sessionId}/roll" } },
      { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/sessions/{sessionId}/roll" } },
    ],
  } },
  { method: "PUT", path: "/v1/lms/admin/sessions/:sessionId/roll", handler: "admin.correctSessionRoll", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/admin/sessions/{sessionId}/roll" } },
      { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/admin/sessions/{sessionId}/roll" } },
    ],
  } },
  ],
};
export default router;
