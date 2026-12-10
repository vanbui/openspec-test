import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    { method: "GET", path: "/v1/lms/exam/files/:fileId", handler: "exam.file",
      config: { auth: false, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } }, "global::lms-exam-token",
      ] } },
    { method: "GET", path: "/v1/lms/exam/session", handler: "exam.session",
      config: { auth: false, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } }, "global::lms-exam-token",
      ] } },
    { method: "POST", path: "/v1/lms/exam/attempt", handler: "exam.start",
      config: { auth: false, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } }, "global::lms-exam-token",
      ] } },
    { method: "PUT", path: "/v1/lms/exam/attempt", handler: "exam.save",
      config: { auth: false, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } }, "global::lms-exam-token",
      ] } },
    { method: "POST", path: "/v1/lms/exam/attempt/submit", handler: "exam.submit",
      config: { auth: false, policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } }, "global::lms-exam-token",
      ] } },
  ],
};
export default router;
