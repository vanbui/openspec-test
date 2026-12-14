import { storedSettingValue } from "../configuration/configuration-store";

export const DATA_CLASSIFICATIONS = ["Public", "Internal", "Restricted", "Critical Infrastructure Sensitive"] as const;
export type DataClassification = typeof DATA_CLASSIFICATIONS[number];
export type ClassificationSource = "assets" | "default";
export type AiPolicyReason = "AI_POLICY_NOT_CONFIGURED" | "AI_CLASSIFICATION_ABOVE_CEILING" | null;
export type AiPolicyDecision = {
  status: "allowed" | "refused";
  reason: AiPolicyReason;
  requestClassification: DataClassification;
  classificationSource: ClassificationSource;
  ceiling: DataClassification | null;
};

export class AiDataPolicyConfigurationError extends Error {
  constructor() {
    super("Invalid AI data classification ceiling.");
    this.name = "AiDataPolicyConfigurationError";
  }
}

export function isDataClassification(value: unknown): value is DataClassification {
  return typeof value === "string" && DATA_CLASSIFICATIONS.includes(value as DataClassification);
}

export function isDevelopmentRuntime(env: { NODE_ENV?: string; CSRM_ENVIRONMENT?: string } = process.env): boolean {
  return env.NODE_ENV === "development" && env.CSRM_ENVIRONMENT === "development";
}

/** The classification an unclassified request takes until the Admin records another (12 D-27; never Public). */
export const BUILT_UNCLASSIFIED_DEFAULT: DataClassification = "Internal";

/** Phase 22 (D-16): the Admin's recorded default for an unclassified request (22-05's store), else Internal. */
function unclassifiedDefaultInForce(): DataClassification {
  return storedSettingValue("ai-data-policy")?.unclassifiedDefault ?? BUILT_UNCLASSIFIED_DEFAULT;
}

/**
 * A request's classification: the highest of its assets' classifications, else `unclassifiedDefault` (by default the
 * Admin's recorded default, else Internal) with source `default`.
 */
export function requestClassification(
  assets: readonly { dataClassification?: unknown }[],
  unclassifiedDefault: DataClassification = unclassifiedDefaultInForce(),
): { level: DataClassification; source: ClassificationSource } {
  let level: DataClassification | null = null;
  for (const asset of assets) {
    const classification = asset.dataClassification;
    if (isDataClassification(classification) && (level === null || DATA_CLASSIFICATIONS.indexOf(classification) > DATA_CLASSIFICATIONS.indexOf(level))) level = classification;
  }
  return level === null ? { level: unclassifiedDefault, source: "default" } : { level, source: "assets" };
}

export function parseClassificationCeiling(value: unknown): DataClassification | null {
  if (value === undefined || value === "") return null;
  if (isDataClassification(value)) return value;
  throw new AiDataPolicyConfigurationError();
}

export function evaluateAiDataPolicy(input: {
  assets: readonly { dataClassification?: unknown }[];
  ceiling: DataClassification | null;
  developmentRuntime: boolean;
  unclassifiedDefault?: DataClassification;
}): AiPolicyDecision {
  const classification = input.unclassifiedDefault === undefined ? requestClassification(input.assets) : requestClassification(input.assets, input.unclassifiedDefault);
  const reason: AiPolicyReason = input.ceiling === null && !input.developmentRuntime
    ? "AI_POLICY_NOT_CONFIGURED"
    : input.ceiling !== null && DATA_CLASSIFICATIONS.indexOf(classification.level) > DATA_CLASSIFICATIONS.indexOf(input.ceiling)
      ? "AI_CLASSIFICATION_ABOVE_CEILING"
      : null;
  return { status: reason === null ? "allowed" : "refused", reason, requestClassification: classification.level, classificationSource: classification.source, ceiling: input.ceiling };
}

/** Where the AI data policy in force comes from (D-16): the Admin's recorded setting, the deployment, or neither. */
export type AiPolicySource = "setting" | "deployment" | "none";

export type AiDataPolicyConfiguration = {
  ceiling: DataClassification | null;
  developmentRuntime: boolean;
  unclassifiedDefault: DataClassification;
  source: AiPolicySource;
};

/** The deployment's ceiling (CSRM_AI_DATA_CLASSIFICATION_CEILING through `config/ai`), parsed as 12 D-27 defines it. */
export function deploymentClassificationCeiling(strapi: { config: { get: (key: string) => unknown } }): DataClassification | null {
  const config = strapi.config.get("ai") as { dataClassificationCeiling?: unknown } | undefined;
  return parseClassificationCeiling(config?.dataClassificationCeiling);
}

/**
 * The AI data policy in force, the one decision every enqueue, run, hub read and inclusion check spreads into
 * evaluateAiDataPolicy (Phase 22 D-16; G-B10). Once the Admin records an `ai-data-policy` it governs whole (its ceiling,
 * `null` included, and its unclassified default; `source: "setting"`) and the deployment variable is ignored. Until
 * then CSRM_AI_DATA_CLASSIFICATION_CEILING bootstraps the ceiling exactly as 12 D-27 defines it (unset in development
 * means no ceiling; elsewhere nothing is approved; an unreadable value throws), and the unclassified default is Internal.
 */
export function readAiDataPolicyConfiguration(strapi: { config: { get: (key: string) => unknown } }, env: { NODE_ENV?: string; CSRM_ENVIRONMENT?: string } = process.env): AiDataPolicyConfiguration {
  const developmentRuntime = isDevelopmentRuntime(env);
  const stored = storedSettingValue("ai-data-policy");
  if (stored !== undefined) return { ceiling: stored.ceiling, developmentRuntime, unclassifiedDefault: stored.unclassifiedDefault, source: "setting" };
  const ceiling = deploymentClassificationCeiling(strapi);
  return { ceiling, developmentRuntime, unclassifiedDefault: BUILT_UNCLASSIFIED_DEFAULT, source: ceiling === null ? "none" : "deployment" };
}

/**
 * The boot's one line naming the source (D-16) when the Admin has recorded a ceiling and the deployment sets another:
 * the Admin's applies and the variable is ignored. Null when no policy is recorded, no deployment value is set, or the
 * two agree. A recorded `null` ceiling reads as `none`: no ceiling, which refuses every run in production and admits
 * every classification in development (`isDevelopmentRuntime`).
 */
export function aiPolicySourceNotice(stored: DataClassification | null | undefined, deploymentCeiling: DataClassification | null): string | null {
  if (stored === undefined || deploymentCeiling === null || stored === deploymentCeiling) return null;
  return `CSRM AI data policy: the Admin's recorded ceiling ${stored ?? "none"} applies; CSRM_AI_DATA_CLASSIFICATION_CEILING (${deploymentCeiling}) is ignored.`;
}

/*
 * Phase 22 (ruling 16; BE2-13): the bound on concurrent CSRM AI provider calls in one process, beside the policy reader.
 * The code constant applies unless CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS holds a whole number from 1 to 16; any other
 * set value is ignored with one warning at boot. `provider-call-limit.ts` applies it around CSRM's provider calls.
 */
export const AI_PROVIDER_CALL_LIMIT = 4;
const PROVIDER_CALL_LIMIT_RANGE = Object.freeze({ min: 1, max: 16 });

type ProviderCallLimitEnv = { CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS?: string };

function readProviderCallLimit(env: ProviderCallLimitEnv): number | null {
  const raw = env.CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS?.trim() ?? "";
  if (!/^[0-9]+$/.test(raw)) return null;
  const value = Number(raw);
  return value >= PROVIDER_CALL_LIMIT_RANGE.min && value <= PROVIDER_CALL_LIMIT_RANGE.max ? value : null;
}

/** How many CSRM AI provider calls may run at once: the override when it is a whole number from 1 to 16, else the constant. */
export function aiProviderCallLimit(env: ProviderCallLimitEnv = process.env): number {
  return readProviderCallLimit(env) ?? AI_PROVIDER_CALL_LIMIT;
}

/** The boot's one warning when CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS is set to a value the bound ignores; null otherwise. */
export function aiProviderCallLimitNotice(env: ProviderCallLimitEnv = process.env): string | null {
  const raw = env.CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS;
  if (raw === undefined || raw.trim() === "" || readProviderCallLimit(env) !== null) return null;
  return `CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS is not a whole number from ${PROVIDER_CALL_LIMIT_RANGE.min} to ${PROVIDER_CALL_LIMIT_RANGE.max} and is ignored; CSRM runs at most ${AI_PROVIDER_CALL_LIMIT} AI provider calls at once.`;
}

export function aiPolicyRefusalMessage(decision: AiPolicyDecision): string | null {
  if (decision.reason === "AI_POLICY_NOT_CONFIGURED") return "The AI provider has not been approved for any information classification.";
  if (decision.reason === "AI_CLASSIFICATION_ABOVE_CEILING") return `This request's information is classified ${decision.requestClassification}, above the ${decision.ceiling} limit the AI provider is approved for.`;
  return null;
}
