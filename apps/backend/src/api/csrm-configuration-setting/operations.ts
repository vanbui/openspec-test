/*
 * Phase 22 (22-05; D-02, D-03 group 1, D-10; docs/contract-gaps/phase-22-configuration-and-change-log.md "Operations,
 * Functions, Reasons and Bounds"): the three configuration settings operations, held by
 * `function.configuration.settings_api` (role.admin only). They are the only way to reach CsrmConfigurationSetting, which
 * has no core router; each is a literal in ADMIN_ONLY_OPERATIONS, so the service identity is refused whatever it holds.
 */
export const CSRM_CONFIGURATION_SETTING_OPERATIONS = Object.freeze({
  listConfigurationSettings: "GET:/api/v1/configuration_settings",
  getConfigurationSetting: "GET:/api/v1/configuration_settings/{settingKey}",
  updateConfigurationSetting: "PUT:/api/v1/configuration_settings/{settingKey}",
} as const);
