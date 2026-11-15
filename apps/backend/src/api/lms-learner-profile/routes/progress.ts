import type { Core } from "@strapi/strapi";

// Route metadata stays literal so the shared contract check can read each route's method, path, handler and policies.
const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/progress/mastery", handler: "progress.getMastery",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/progress/mastery" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/progress/mastery" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/progress/score_trend", handler: "progress.getScoreTrend",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/progress/score_trend" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/progress/score_trend" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/progress/subject_level_stats", handler: "progress.getSubjectLevelStats",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/progress/subject_level_stats" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/progress/subject_level_stats" } },
        ],
      },
    },
  ],
};
export default router;
