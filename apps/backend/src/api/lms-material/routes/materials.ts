import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/materials", handler: "materials.listMaterials",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/materials" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/materials" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/materials/:materialId", handler: "materials.getMaterial",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/materials/{materialId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/materials/{materialId}" } },
        ],
      },
    },
  ],
};
export default router;
