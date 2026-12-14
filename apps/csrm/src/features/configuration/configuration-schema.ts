import { z } from 'zod';

import { configurationChangeItemSchema } from '../access-review/access-review-schema';
import {
  AI_POLICY_SOURCES,
  AUTHORITIES,
  CLASSIFICATIONS,
  CONSEQUENCE_LEVELS,
  IMPACT_AREAS,
  LIKELIHOOD_LEVELS,
  PEER_APPROVALS,
  PROBLEM_CODES,
  RISK_RATINGS,
  SCALE_PRODUCTS,
  SETTING_KEYS,
  UNCLASSIFIED_DEFAULTS,
  type SettingDetail,
  type SettingKey,
  type SettingProblem,
  type SettingSummary,
  type SettingValue,
} from './configuration-domain';

/*
 * Phase 22 (22-20; D-10): closed parsers for the configuration reads and write, GET /v1/configuration_settings,
 * GET /v1/configuration_settings/{settingKey} and PUT /v1/configuration_settings/{settingKey}, each bound exactly as the
 * contract declares it (ConfigurationSettingListResponse, ConfigurationSettingDetailResponse), so
 * contract-response-parity.test.ts proves them. A setting's `recentChanges` are parsed by 22-19's
 * configurationChangeItemSchema, never a second change parser, so a departed Admin's change and an unreadable one parse as
 * Strapi serves them (P22-E1 item 2). Each value is its key's closed envelope; the rules across fields (bands increasing,
 * the appetite never weakening) are Strapi's alone, as the server's parser decides them.
 */

const description = z.string().min(1).max(300);
const product = z.literal([...SCALE_PRODUCTS]);

const impactDescriptions = z.object(Object.fromEntries(IMPACT_AREAS.map((area) => [area, description])) as Record<(typeof IMPACT_AREAS)[number], typeof description>).strict();

export const riskScaleValueSchema = z.object({
  schemaVersion: z.literal(1),
  bands: z.object({ lowMax: product, moderateMax: product, highMax: product }).strict(),
  likelihoodDescriptions: z.object(Object.fromEntries(LIKELIHOOD_LEVELS.map((level) => [level, description])) as Record<(typeof LIKELIHOOD_LEVELS)[number], typeof description>).strict(),
  consequenceDescriptions: z.object(Object.fromEntries(CONSEQUENCE_LEVELS.map((level) => [level, impactDescriptions])) as Record<(typeof CONSEQUENCE_LEVELS)[number], typeof impactDescriptions>).strict(),
}).strict();

const appetiteBand = z.object({
  authority: z.enum(AUTHORITIES),
  treatmentExpected: z.boolean(),
  reviewIntervalMonths: z.number().int().min(1).max(24),
}).strict();

export const riskAppetiteValueSchema = z.object({
  schemaVersion: z.literal(1),
  bands: z.object(Object.fromEntries(RISK_RATINGS.map((rating) => [rating, appetiteBand])) as Record<(typeof RISK_RATINGS)[number], typeof appetiteBand>).strict(),
}).strict();

export const reviewPolicyValueSchema = z.object({ schemaVersion: z.literal(1), peerApproval: z.enum(PEER_APPROVALS) }).strict();

export const aiDataPolicyValueSchema = z.object({
  schemaVersion: z.literal(1),
  ceiling: z.enum(CLASSIFICATIONS).nullable(),
  unclassifiedDefault: z.enum(UNCLASSIFIED_DEFAULTS),
}).strict();

export const recordRetentionValueSchema = z.object({ schemaVersion: z.literal(1), years: z.number().int().min(1).max(99) }).strict();

/** Each key's one envelope. */
export const settingValueSchemas = {
  'risk-scale': riskScaleValueSchema,
  'risk-appetite': riskAppetiteValueSchema,
  'review-policy': reviewPolicyValueSchema,
  'ai-data-policy': aiDataPolicyValueSchema,
  'record-retention': recordRetentionValueSchema,
} as const satisfies Record<SettingKey, z.ZodType>;

const settingValueSchema = z.union([riskScaleValueSchema, riskAppetiteValueSchema, reviewPolicyValueSchema, aiDataPolicyValueSchema, recordRetentionValueSchema]);

const person = z.object({ documentId: z.string().min(1).max(255), displayName: z.string().max(255) }).strict();

const settingShape = {
  key: z.enum(SETTING_KEYS),
  value: settingValueSchema,
  version: z.number().int().min(0),
  changedAt: z.string().nullable(),
  changedBy: person.nullable(),
  source: z.enum(AI_POLICY_SOURCES).optional(),
  // 22 review F HI-01, F MD-01: the AI data policy's ceiling in force and Strapi's runtime fact (ai-data-policy only).
  ceilingInForce: z.enum(CLASSIFICATIONS).nullable().optional(),
  developmentRuntime: z.boolean().optional(),
};

/** A value must be the envelope of its own key. */
function valueOfItsKey(setting: { key: SettingKey; value: unknown }, context: z.RefinementCtx): void {
  if (!settingValueSchemas[setting.key].safeParse(setting.value).success) context.addIssue({ code: 'custom', path: ['value'], message: 'The value is not its key’s envelope.' });
}

export const configurationSettingSchema = z.object(settingShape).strict().superRefine(valueOfItsKey);

export const configurationSettingDetailSchema = z.object({
  ...settingShape,
  recentChanges: z.array(configurationChangeItemSchema).max(5),
}).strict().superRefine(valueOfItsKey);

export const configurationSettingListResponseSchema = z.object({
  // The contract serves all five; like RiskScale's bands, only the upper bound is checked, as the parity payload holds one.
  data: z.array(configurationSettingSchema).max(5),
}).strict();

export const configurationSettingDetailResponseSchema = z.object({ data: configurationSettingDetailSchema }).strict();

/** The Server Action's input: the whole new value of its key, the version read and the reason (D-10). */
export const settingUpdateInputSchema = z.object({
  key: z.enum(SETTING_KEYS),
  value: z.unknown(),
  expectedVersion: z.number().int().min(0),
  reason: z.string(),
}).strict();

/** The problems a CONFIGURATION_INVALID refusal names (ConfigurationProblem). */
export const settingProblemsSchema = z.array(z.object({ path: z.string().max(200), code: z.enum(PROBLEM_CODES) }).strict()).min(1).max(100);

export type ConfigurationSettingList = z.infer<typeof configurationSettingListResponseSchema>;
export type ConfigurationSettingDetailResponse = z.infer<typeof configurationSettingDetailResponseSchema>;

/* The parsed shapes are the domain module's types, which the client modules read without this module. */
export const asSettingSummary = (setting: z.infer<typeof configurationSettingSchema>): SettingSummary => setting as SettingSummary;
export const asSettingDetail = (setting: z.infer<typeof configurationSettingDetailSchema>): SettingDetail => setting as SettingDetail;
export const asSettingValue = (value: z.infer<typeof settingValueSchema>): SettingValue => value;
export const asSettingProblems = (problems: z.infer<typeof settingProblemsSchema>): SettingProblem[] => problems;
