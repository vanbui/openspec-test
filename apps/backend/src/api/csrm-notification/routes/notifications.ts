import type { Core } from "@strapi/strapi";

import { CSRM_NOTIFICATION_OPERATIONS } from "../operations";

/**
 * Phase 19.1 (D-01 to D-03, D-36): the notification operations, in their own standalone router. CsrmNotification has
 * no core router, so nothing else reaches the type. Each route scopes the call to the resolved IdamBox User
 * (`requireNotificationScope`) and refuses the service identity (SERVICE_IDENTITY_REFUSED_OPERATIONS).
 */
const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/notifications",
      handler: "api::csrm-notification.notifications.list",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          "global::csrm-app-enabled",
          {
            name: "global::csrm-authorization",
            config: { operation: CSRM_NOTIFICATION_OPERATIONS.list, requireNotificationScope: true },
          },
        ],
      },
    },
    {
      method: "POST",
      path: "/v1/notifications/read",
      handler: "api::csrm-notification.notifications.mark",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          "global::csrm-app-enabled",
          {
            name: "global::csrm-authorization",
            config: { operation: CSRM_NOTIFICATION_OPERATIONS.mark, requireNotificationScope: true },
          },
        ],
      },
    },
    {
      method: "GET",
      path: "/v1/notifications/summary",
      handler: "api::csrm-notification.notifications.summary",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          "global::csrm-app-enabled",
          {
            name: "global::csrm-authorization",
            config: { operation: CSRM_NOTIFICATION_OPERATIONS.summary, requireNotificationScope: true },
          },
        ],
      },
    },
  ],
};

export default config;
