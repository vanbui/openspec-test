import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [{
    method: "GET", path: "/v1/lms/files/:fileId", handler: "private-files.getFile",
    config: {
      auth: { strategies: ["idambox-keycloak"] },
      policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/files/{fileId}" } },
        { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/files/{fileId}" } },
      ],
    },
  }],
};
export default router;
