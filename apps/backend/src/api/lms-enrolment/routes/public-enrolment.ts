import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [{
    method: "POST", path: "/v1/lms/enrolments", handler: "public-enrolment.createEnrolment",
    config: { auth: false, policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }] },
  }],
};
export default router;
