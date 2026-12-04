import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "POST", path: "/v1/lms/practice/:subjectId/attempts", handler: "practice.createPracticeAttempt",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/practice/{subjectId}/attempts" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/practice/{subjectId}/attempts" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/question_sets/materialize", handler: "practice.materializeQuestionSet",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/question_sets/materialize" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/question_sets/materialize" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/question_sets", handler: "practice.listQuestionSets",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/question_sets" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/question_sets" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/practice/:subjectId/topics", handler: "practice.listPracticeTopics",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/practice/{subjectId}/topics" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/practice/{subjectId}/topics" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/practice/:subjectId", handler: "practice.getPractice",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/practice/{subjectId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/practice/{subjectId}" } },
        ],
      },
    },
  ],
};
export default router;
