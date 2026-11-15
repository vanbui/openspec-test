import type { Core } from "@strapi/strapi";

const router: Core.RouterConfig = {
  type: "content-api",
  routes: [{
    method: "GET", path: "/v1/lms/class_recordings/:recordingId", handler: "playback.getClassRecording",
    config: {
      auth: { strategies: ["idambox-keycloak"] },
      policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/class_recordings/{recordingId}" } },
        { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/class_recordings/{recordingId}" } },
      ],
    },
  }, {
    method: "GET", path: "/v1/lms/homework_videos/:videoId", handler: "playback.getHomeworkVideo",
    config: {
      auth: { strategies: ["idambox-keycloak"] },
      policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/homework_videos/{videoId}" } },
        { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/homework_videos/{videoId}" } },
      ],
    },
  }],
};
export default router;
