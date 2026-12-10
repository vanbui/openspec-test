import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/reenrol", handler: "admin.reenrolEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reenrol" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reenrol" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/transfer", handler: "admin.transferEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/withdraw", handler: "admin.withdrawEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/trial_outcome", handler: "admin.completeTrial",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/trial", handler: "admin.bookTrial",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/place", handler: "admin.placeEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/admin/enrolments", handler: "admin.listEnrolments",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/enrolments" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/enrolments" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/admin/enrolments/:enrolmentId", handler: "admin.getEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/enrolments/{enrolmentId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/enrolments/{enrolmentId}" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/approve", handler: "admin.approveEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/reject", handler: "admin.rejectEnrolment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/family_contact", handler: "admin.recordFamilyContact",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/password_setup", handler: "admin.resendPasswordSetup",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup" } },
        ],
      },
    }
  ],
};
export default router;
