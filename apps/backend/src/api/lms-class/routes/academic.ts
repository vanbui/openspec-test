import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/me/profile", handler: "academic.getProfile",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/me/profile" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/me/profile" } },
        ],
      },
    },
    {
      method: "PUT", path: "/v1/lms/me/profile", handler: "academic.updateProfile",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "PUT:/api/v1/lms/me/profile" } },
          { name: "global::lms-record-scope", config: { operation: "PUT:/api/v1/lms/me/profile" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/classes", handler: "academic.listClasses",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/classes" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/classes" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/classes/:classId", handler: "academic.getClass",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/classes/{classId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/classes/{classId}" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/modules", handler: "academic.listModules",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/modules" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/modules" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/modules/:moduleId", handler: "academic.getModule",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/modules/{moduleId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/modules/{moduleId}" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/me/membership", handler: "academic.getMembership",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/me/membership" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/me/membership" } },
        ],
      },
    },
  ],
};
export default router;
