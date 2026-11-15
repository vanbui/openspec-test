import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/announcements", handler: "announcements.listAnnouncements",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/announcements" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/announcements" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/announcements/:announcementId", handler: "announcements.getAnnouncement",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/announcements/{announcementId}" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/announcements/{announcementId}" } },
        ],
      },
    },
  ],
};
export default router;
