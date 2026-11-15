import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET", path: "/v1/lms/public/campuses", handler: "public-selection.listPublicCampuses",
      config: { auth: false, policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }] },
    },
    {
      method: "GET", path: "/v1/lms/public/classes", handler: "public-selection.listPublicClasses",
      config: { auth: false, policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }] },
    },
  ],
};
export default router;
