import type { Core } from "@strapi/strapi";
const router: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "POST", path: "/v1/lms/admin/placement_assignments/:assignmentId/revoke", handler: "admin.revokePlacement",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/placement_complete", handler: "admin.completePlacement",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/placement_assignments/:assignmentId/exam_link", handler: "admin.sendExamLink",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link" } },
        ],
      },
    },
    {
      method: "POST", path: "/v1/lms/admin/enrolments/:enrolmentId/placement_assignments", handler: "admin.assignPlacement",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments" } },
          { name: "global::lms-record-scope", config: { operation: "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/admin/placement_tests", handler: "admin.listPlacementTests",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/placement_tests" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/placement_tests" } },
        ],
      },
    },
    {
      method: "GET", path: "/v1/lms/admin/placement_assignments", handler: "admin.listPlacementAssignments",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "lms" } },
          { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/admin/placement_assignments" } },
          { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/admin/placement_assignments" } },
        ],
      },
    }
  ],
};
export default router;
