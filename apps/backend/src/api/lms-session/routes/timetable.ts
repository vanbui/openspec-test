import type { Core } from "@strapi/strapi";

// lms-phase-19-timetable-attendance items 3 to 6: each operation behind its own FunctionAPI and record scope.
const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/sessions", handler: "timetable.listSessions",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/sessions" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/sessions" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/sessions/:sessionId/roll", handler: "timetable.getSessionRoll",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/sessions/{sessionId}/roll" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/sessions/{sessionId}/roll" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/sessions/:sessionId/roll", handler: "timetable.recordSessionRoll",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/sessions/{sessionId}/roll" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/sessions/{sessionId}/roll" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/attendance", handler: "timetable.listOwnAttendance",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/attendance" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/attendance" } },
        ],
      },
    },
  ],
};
export default router;
