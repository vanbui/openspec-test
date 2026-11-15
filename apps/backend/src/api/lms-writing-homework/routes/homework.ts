import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/writing_homeworks", handler: "homework.listWritingHomeworks",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_homeworks" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_homeworks" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/writing_homeworks/feed", handler: "homework.getWritingHomeworkFeed",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_homeworks/feed" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_homeworks/feed" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/writing_homeworks/:homeworkId", handler: "homework.getWritingHomework",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/writing_homeworks/{homeworkId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/writing_homeworks/{homeworkId}" } },
        ],
      },
    },
  ],
};
export default router;
