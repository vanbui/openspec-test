import { isConfigurationSettingKey } from "../../../csrm/configuration/configuration-settings";
import {
  CONFIGURATION_SETTING_NOT_FOUND,
  ConfigurationSettingError,
  listConfigurationSettings,
  readConfigurationSetting,
  updateConfigurationSetting,
  type ConfigurationActor,
  type ConfigurationStrapi,
} from "../services/configuration-settings";

/*
 * Phase 22 (22-05; D-02, D-10; docs/contract-gaps/phase-22-configuration-and-change-log.md): the configuration settings
 * operations. The policy has checked function.configuration.settings_api against the resolved IdamBox User under the
 * Admin scope and refused every other caller, the service identity included, before this handler runs. The actor is that
 * user (`ctx.state.idamboxUser`), never a query or body value and never the auth mode; a caller the policy did not admit
 * under the Admin scope is refused again here. Every refusal is a safe message, with its closed reason and details.
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

const ACCESS_DENIED = "CSRM administration requires the Admin role.";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: number, message: string, reason?: string | null, extra: RecordValue = {}): unknown {
  const details = reason ? { reason, ...extra } : undefined;
  const responder = (status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : status === 409 ? ctx.conflict : undefined) as Responder | undefined;
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

/** The resolved IdamBox User, when the policy admitted them under the Admin scope; otherwise null. */
function actorOf(ctx: RecordValue): ConfigurationActor | null {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const identity = isRecord(state.idamboxUser) ? state.idamboxUser : null;
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  if (!identity || typeof identity.documentId !== "string" || identity.documentId.length === 0) return null;
  if (facts.administrationAccess !== "manage") return null;
  return { documentId: identity.documentId };
}

function strapiInstance(): ConfigurationStrapi {
  return globalThis.strapi as unknown as ConfigurationStrapi;
}

function settingKeyParam(ctx: RecordValue): unknown {
  return isRecord(ctx.params) ? ctx.params.settingKey : undefined;
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof ConfigurationSettingError) return safeError(ctx, error.status, error.message, error.reason, error.details);
  throw error;
}

const configurationSettingsController = {
  /** GET /api/v1/configuration_settings: the five settings, each at its committed value or its code default; never writes. */
  async list(ctx: RecordValue) {
    if (actorOf(ctx) === null) return safeError(ctx, 403, ACCESS_DENIED);
    return { data: listConfigurationSettings(strapiInstance()) };
  },

  /** GET /api/v1/configuration_settings/{settingKey}: one setting with its latest five changes; never writes. */
  async get(ctx: RecordValue) {
    if (actorOf(ctx) === null) return safeError(ctx, 403, ACCESS_DENIED);
    const key = settingKeyParam(ctx);
    if (!isConfigurationSettingKey(key)) return safeError(ctx, 404, CONFIGURATION_SETTING_NOT_FOUND);
    return { data: await readConfigurationSetting(strapiInstance(), key) };
  },

  /** PUT /api/v1/configuration_settings/{settingKey}: the Admin changes one setting with the version read and a reason. */
  async update(ctx: RecordValue) {
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    const key = settingKeyParam(ctx);
    if (!isConfigurationSettingKey(key)) return safeError(ctx, 404, CONFIGURATION_SETTING_NOT_FOUND);
    try {
      const body = isRecord(ctx.request) ? ctx.request.body : undefined;
      return { data: await updateConfigurationSetting(strapiInstance(), { key, body, actor }) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },
};

export default configurationSettingsController;
