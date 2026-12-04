import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/online_tests/:testId", handler: "attempts.getOnlineTest",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests/{testId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests/{testId}" } },
        ],
      },
    },

    {
      method: "GET", path: "/v1/lms/online_tests/:testId/score_stats", handler: "attempts.getTestScoreStats",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests/{testId}/score_stats" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests/{testId}/score_stats" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/online_tests/:testId/insights", handler: "attempts.getTestInsights",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests/{testId}/insights" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests/{testId}/insights" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/online_tests/:testId/kp_cohort", handler: "attempts.getTestKpCohort",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests/{testId}/kp_cohort" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests/{testId}/kp_cohort" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/online_tests/:testId/result", handler: "attempts.getOnlineTestResult",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests/{testId}/result" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests/{testId}/result" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/online_tests/:testId/preview", handler: "attempts.previewOnlineTest",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests/{testId}/preview" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests/{testId}/preview" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/online_tests/:testId/attempts/:attemptId/submit", handler: "attempts.submitOnlineTestAttempt",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/online_tests/:testId/attempts/:attemptId", handler: "attempts.saveOnlineTestAttempt",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/online_tests", handler: "attempts.listOnlineTests",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/online_tests" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/online_tests" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/online_tests/:testId/attempts", handler: "attempts.startOnlineTestAttempt",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/online_tests/{testId}/attempts" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/online_tests/{testId}/attempts" } },
        ],
      },
    },
  ],
};
export default router;
