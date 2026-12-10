import type { Core } from "@strapi/strapi";

import { CSRM_CONFIGURATION_SETTING_OPERATIONS } from "../operations";

/*
 * Phase 22 (22-05; D-02, D-10; ruling 6): the configuration settings operations, in their own standalone router (the
 * saved-view form). CsrmConfigurationSetting has no core router, so nothing else reaches the type. Every route names the
 * Keycloak strategy, the application guard and the Admin scope (function.configuration.settings_api and
 * ADMIN_ONLY_OPERATIONS): Strapi refuses every caller but the Admin before a key or a body is read.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdminScope: true } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/configuration_settings",
      handler: "api::csrm-configuration-setting.configuration-settings.list",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONFIGURATION_SETTING_OPERATIONS.listConfigurationSettings) },
    },
    {
      method: "GET",
      path: "/v1/configuration_settings/:settingKey",
      handler: "api::csrm-configuration-setting.configuration-settings.get",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONFIGURATION_SETTING_OPERATIONS.getConfigurationSetting) },
    },
    {
      method: "PUT",
      path: "/v1/configuration_settings/:settingKey",
      handler: "api::csrm-configuration-setting.configuration-settings.update",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONFIGURATION_SETTING_OPERATIONS.updateConfigurationSetting) },
    },
  ],
};

export default config;
