import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    { method: "POST", path: "/v1/lms/admin/people/:personId/tutor_role", handler: "admin.grantTutor",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/people/{personId}/tutor_role" } },
        { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/people/{personId}/tutor_role" } },
      ] } },
    { method: "POST", path: "/v1/lms/admin/people/:personId/tutor_role/revoke", handler: "admin.revokeTutor",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/people/{personId}/tutor_role/revoke" } },
        { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/people/{personId}/tutor_role/revoke" } },
      ] } },

    { method: "GET", path: "/v1/lms/admin/people/:personId/family", handler: "admin.getFamily",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/people/{personId}/family" } },
        { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/people/{personId}/family" } },
      ] } },
    { method: "POST", path: "/v1/lms/admin/people/:personId/guardians", handler: "admin.linkGuardian",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/people/{personId}/guardians" } },
        { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/people/{personId}/guardians" } },
      ] } },
    { method: "POST", path: "/v1/lms/admin/guardian_links/:linkId/revoke", handler: "admin.revokeGuardian",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/guardian_links/{linkId}/revoke" } },
        { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/guardian_links/{linkId}/revoke" } },
      ] } },
    { method: "POST", path: "/v1/lms/admin/people/:personId/consents", handler: "admin.recordConsent",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/people/{personId}/consents" } },
        { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/people/{personId}/consents" } },
      ] } },
    { method: "GET", path: "/v1/lms/admin/people/:personId/history", handler: "admin.getLearnerHistory",
    config: { auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/people/{personId}/history" } },
      { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/people/{personId}/history" } },
    ] } },
    {
      method: "GET", path: "/v1/lms/admin/people", handler: "admin.listPeople",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/people" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/people" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/admin/people/:personId", handler: "admin.getPerson",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/people/{personId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/people/{personId}" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/admin/people/:personId/learner_profile", handler: "admin.updateLearnerProfile",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/admin/people/{personId}/learner_profile" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/admin/people/{personId}/learner_profile" } },
        ],
      },
    },
  ],
};
export default router;
