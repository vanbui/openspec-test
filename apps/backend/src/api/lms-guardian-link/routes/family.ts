import type { Core } from "@strapi/strapi";

// lms-phase-20-families-consent items 7 to 9: each Parent operation behind its own FunctionAPI and record scope.
const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/me/children", handler: "family.listChildren",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/me/children" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/me/children" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/children/:studentId/sessions", handler: "family.listChildSessions",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/children/{studentId}/sessions" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/children/{studentId}/sessions" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/children/:studentId/work", handler: "family.getChildWork",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/children/{studentId}/work" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/children/{studentId}/work" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/children/:studentId/results", handler: "family.listChildResults",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/children/{studentId}/results" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/children/{studentId}/results" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/children/:studentId/attendance", handler: "family.listChildAttendance",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/children/{studentId}/attendance" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/children/{studentId}/attendance" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/children/:studentId/progress", handler: "family.getChildProgress",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/children/{studentId}/progress" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/children/{studentId}/progress" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/children/:studentId/consents", handler: "family.getChildConsents",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/children/{studentId}/consents" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/children/{studentId}/consents" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/children/:studentId/consents", handler: "family.recordChildConsents",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/children/{studentId}/consents" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/children/{studentId}/consents" } },
        ],
      },
    },
  ],
};
export default router;
