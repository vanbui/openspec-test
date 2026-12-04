import type { Core } from "@strapi/strapi";

// lms-phase-17-tutor-workspace items 1 and 2: Tutor-only reads, each behind its own FunctionAPI and record scope.
const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/classes/:classId/gradebook", handler: "tutor.getClassGradebook",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/classes/{classId}/gradebook" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/classes/{classId}/gradebook" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/tutor/students/:studentId", handler: "tutor.getTutoredStudent",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/tutor/students/{studentId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/tutor/students/{studentId}" } },
        ],
      },
    },
  ],
};
export default router;
