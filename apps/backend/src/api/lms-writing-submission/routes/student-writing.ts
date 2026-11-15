import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "POST", path: "/v1/lms/writing_submissions", handler: "student-writing.createWritingSubmission",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/writing_submissions" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/writing_submissions" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/writing_submissions/:submissionId", handler: "student-writing.updateWritingSubmission",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/writing_submissions/{submissionId}" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/writing_submissions/{submissionId}" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/writing_submissions/:submissionId/submit", handler: "student-writing.submitWritingSubmission",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/submit" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/submit" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/writing_submissions", handler: "student-writing.listWritingSubmissions",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_submissions" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_submissions" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/writing_submissions/:submissionId", handler: "student-writing.getWritingSubmission",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_submissions/{submissionId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_submissions/{submissionId}" } },
        ],
      },
    },
  ],
};
export default router;
