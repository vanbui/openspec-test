import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/writing_submissions/counts", handler: "tutor-writing.getWritingSubmissionCounts",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_submissions/counts" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_submissions/counts" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/writing_submissions/:submissionId/ai_feedback_jobs", handler: "tutor-writing.requestWritingFeedback",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/writing_submissions/:submissionId/ai_feedback_jobs/latest", handler: "tutor-writing.getLatestWritingFeedback",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/writing_submissions/:submissionId/reset", handler: "tutor-writing.resetWritingSubmission",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/reset" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/reset" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/writing_submissions/:submissionId/marking", handler: "tutor-writing.updateWritingMarking",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/writing_submissions/{submissionId}/marking" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/writing_submissions/{submissionId}/marking" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/writing_submissions/:submissionId/publish", handler: "tutor-writing.publishWritingMark",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/publish" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/publish" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/writing_submissions/:submissionId/amend", handler: "tutor-writing.amendWritingMark",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/amend" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/writing_submissions/{submissionId}/amend" } },
        ],
      },
    },
  ],
};
export default router;
