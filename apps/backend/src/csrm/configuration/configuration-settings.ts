import { DATA_CLASSIFICATIONS, type DataClassification } from "../ai/data-policy";
import { ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE } from "../files/attachment-policy";
import { DEFAULT_REVIEW_POLICY, REVIEW_POLICY_THRESHOLDS, type ReviewPolicyThreshold } from "../review-policy";
import {
  CONSEQUENCES,
  DEFAULT_RISK_APPETITE,
  LIKELIHOODS,
  RISK_RATINGS,
  RISK_SCALE_DESCRIPTIONS,
  consequenceScore,
  likelihoodScore,
  type AcceptanceAuthority,
  type Consequence,
  type Likelihood,
  type RiskRating,
} from "../risk-scale";

/*
 * Phase 22 (D-10, D-13 to D-17; ruling 7; docs/contract-gaps/phase-22-configuration-and-change-log.md "Setting
 * envelopes"): the five Admin settings, each one closed envelope `{ schemaVersion: 1, … }` with one parser and one code
 * default taken from the built configuration points. Every write, read and snapshot calls these functions and never
 * restates a rule. Pure: no Strapi import.
 */

export const CONFIGURATION_SETTING_KEYS = Object.freeze(["risk-scale", "risk-appetite", "review-policy", "ai-data-policy", "record-retention"] as const);
export type ConfigurationSettingKey = (typeof CONFIGURATION_SETTING_KEYS)[number];

export function isConfigurationSettingKey(value: unknown): value is ConfigurationSettingKey {
  return typeof value === "string" && (CONFIGURATION_SETTING_KEYS as readonly string[]).includes(value);
}

export const SETTING_BOUNDS = Object.freeze({
  descriptionMaxLength: 300,
  reviewIntervalMonths: Object.freeze({ min: 1, max: 24 }),
  retentionYears: Object.freeze({ min: 1, max: 99 }),
});

/** The fourteen distinct products of a likelihood score and a consequence score (1 to 5 each), ascending. */
export const SCALE_PRODUCTS: readonly number[] = Object.freeze(
  [...new Set(LIKELIHOODS.flatMap((likelihood) => CONSEQUENCES.map((consequence) => likelihoodScore(likelihood) * consequenceScore(consequence))))]
    .sort((left, right) => left - right),
);

export const SETTING_PROBLEM_CODES = Object.freeze([
  "required",
  "too-long",
  "not-allowed",
  "not-increasing",
  "band-empty",
  "authority-weakens",
  "treatment-dropped",
  "interval-lengthens",
  "out-of-range",
  "not-integer",
] as const);
export type SettingProblemCode = (typeof SETTING_PROBLEM_CODES)[number];

/** One refusal: the leaf's dotted path inside the value (`""` for the value itself) and its code. */
export type SettingProblem = { path: string; code: SettingProblemCode };

export type RiskScaleBands = { lowMax: number; moderateMax: number; highMax: number };
export type ConsequenceDescriptionSet = {
  financial: string;
  operational: string;
  regulatoryLegal: string;
  reputational: string;
  privacy: string;
  safety: string;
};

export type RiskScaleSettingValue = {
  schemaVersion: 1;
  bands: RiskScaleBands;
  likelihoodDescriptions: Record<Likelihood, string>;
  consequenceDescriptions: Record<Consequence, ConsequenceDescriptionSet>;
};

/**
 * One rating's appetite as stored (ruling 7, option a). The built `RiskAppetiteEntry`'s `exception` and
 * `executiveApproverRequired` are never stored: 22-06's `riskAppetite()` derives them from `authority`
 * (`exception = authority === "executive-exception"`, `executiveApproverRequired = authority !== "risk-owner"`).
 * This module exports no derivation helper, so `risk-scale.ts` never imports from here (no import cycle).
 */
export type RiskAppetiteBand = { authority: AcceptanceAuthority; treatmentExpected: boolean; reviewIntervalMonths: number };
export type RiskAppetiteBands = Record<RiskRating, RiskAppetiteBand>;
export type RiskAppetiteSettingValue = { schemaVersion: 1; bands: RiskAppetiteBands };

export type ReviewPolicySettingValue = { schemaVersion: 1; peerApproval: ReviewPolicyThreshold };

export const UNCLASSIFIED_DEFAULTS = Object.freeze(["Internal", "Restricted", "Critical Infrastructure Sensitive"] as const);
export type UnclassifiedDefault = (typeof UNCLASSIFIED_DEFAULTS)[number];
/** `ceiling: null` is the default: with no stored row the ceiling bootstraps from the deployment value (22-06). */
export type AiDataPolicySettingValue = { schemaVersion: 1; ceiling: DataClassification | null; unclassifiedDefault: UnclassifiedDefault };

export type RecordRetentionSettingValue = { schemaVersion: 1; years: number };

export type SettingValueByKey = {
  "risk-scale": RiskScaleSettingValue;
  "risk-appetite": RiskAppetiteSettingValue;
  "review-policy": ReviewPolicySettingValue;
  "ai-data-policy": AiDataPolicySettingValue;
  "record-retention": RecordRetentionSettingValue;
};
export type SettingValue = SettingValueByKey[ConfigurationSettingKey];

export type SettingParseResult<K extends ConfigurationSettingKey> =
  | { ok: true; value: SettingValueByKey[K] }
  | { ok: false; problems: SettingProblem[] };

export type SettingFieldChange = { field: string; before: string | number | boolean | null; after: string | number | boolean | null };

/** Authority from weakest to strongest; from Low to Critical it never weakens. */
export const ACCEPTANCE_AUTHORITY_ORDER: readonly AcceptanceAuthority[] = Object.freeze([
  "risk-owner",
  "risk-owner-with-executive-approval",
  "executive-exception",
] as const);

const CONSEQUENCE_AREAS = Object.freeze(["financial", "operational", "regulatoryLegal", "reputational", "privacy", "safety"] as const);
const SCALE_BAND_KEYS = Object.freeze(["lowMax", "moderateMax", "highMax"] as const);
const APPETITE_BAND_KEYS = Object.freeze(["authority", "treatmentExpected", "reviewIntervalMonths"] as const);
const HIGHEST_PRODUCT = 25;

type Problems = SettingProblem[];
type Plain = Record<string, unknown>;

function isPlainObject(value: unknown): value is Plain {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Plain, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function joinPath(parent: string, key: string): string {
  return parent === "" ? key : `${parent}.${key}`;
}

/** Each key outside the allowed list is `not-allowed` at its path. */
function refuseUnknownKeys(record: Plain, allowed: readonly string[], path: string, problems: Problems): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) problems.push({ path: joinPath(path, key), code: "not-allowed" });
  }
}

function isMissing(value: unknown): boolean {
  return value === undefined || value === null;
}

/** An object member: `required` when absent or not an object; its unknown keys refused. */
function readObject(record: Plain, key: string, allowed: readonly string[], path: string, problems: Problems): Plain | null {
  const value = record[key];
  const at = joinPath(path, key);
  if (!isPlainObject(value)) {
    problems.push({ path: at, code: isMissing(value) ? "required" : "not-allowed" });
    return null;
  }
  refuseUnknownKeys(value, allowed, at, problems);
  return value;
}

/** A description: text of 1 to 300 characters after trimming. */
function readDescription(record: Plain, key: string, path: string, problems: Problems): string | null {
  const value = record[key];
  const at = joinPath(path, key);
  if (typeof value !== "string" || value.trim() === "") {
    problems.push({ path: at, code: "required" });
    return null;
  }
  const text = value.trim();
  if (text.length > SETTING_BOUNDS.descriptionMaxLength) {
    problems.push({ path: at, code: "too-long" });
    return null;
  }
  return text;
}

/** An integer within its bounds: `required` when absent, `not-integer`, then `out-of-range`. */
function readInteger(record: Plain, key: string, bounds: Readonly<{ min: number; max: number }>, path: string, problems: Problems): number | null {
  const value = record[key];
  const at = joinPath(path, key);
  if (isMissing(value)) {
    problems.push({ path: at, code: "required" });
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value)) {
    problems.push({ path: at, code: "not-integer" });
    return null;
  }
  if (value < bounds.min || value > bounds.max) {
    problems.push({ path: at, code: "out-of-range" });
    return null;
  }
  return value;
}

/** A member that must be one of a closed set. */
function readMember<T extends string | null>(record: Plain, key: string, allowed: readonly T[], path: string, problems: Problems, nullable = false): T | undefined {
  const at = joinPath(path, key);
  if (!hasOwn(record, key) || record[key] === undefined || (record[key] === null && !nullable)) {
    problems.push({ path: at, code: "required" });
    return undefined;
  }
  const value = record[key];
  if (!(allowed as readonly unknown[]).includes(value)) {
    problems.push({ path: at, code: "not-allowed" });
    return undefined;
  }
  return value as T;
}

/** The envelope: an object holding exactly `schemaVersion: 1` and the key's members. */
function readEnvelope(input: unknown, members: readonly string[], problems: Problems): Plain | null {
  if (!isPlainObject(input)) {
    problems.push({ path: "", code: "required" });
    return null;
  }
  refuseUnknownKeys(input, ["schemaVersion", ...members], "", problems);
  if (isMissing(input.schemaVersion)) problems.push({ path: "schemaVersion", code: "required" });
  else if (input.schemaVersion !== 1) problems.push({ path: "schemaVersion", code: "not-allowed" });
  return input;
}

/**
 * The scale's bands, each one of the fourteen products, strictly increasing, with Critical holding a product
 * (`highMax < 25`). Exported for the round criteria snapshot, which stores the bands without the descriptions.
 */
export function readScaleBands(input: unknown, path: string, problems: Problems): RiskScaleBands | null {
  if (!isPlainObject(input)) {
    problems.push({ path, code: isMissing(input) ? "required" : "not-allowed" });
    return null;
  }
  refuseUnknownKeys(input, SCALE_BAND_KEYS, path, problems);
  const read = (key: (typeof SCALE_BAND_KEYS)[number]): number | null => {
    const value = input[key];
    const at = joinPath(path, key);
    if (isMissing(value)) {
      problems.push({ path: at, code: "required" });
      return null;
    }
    if (typeof value !== "number" || !SCALE_PRODUCTS.includes(value)) {
      problems.push({ path: at, code: "not-allowed" });
      return null;
    }
    return value;
  };
  const lowMax = read("lowMax");
  const moderateMax = read("moderateMax");
  const highMax = read("highMax");
  if (lowMax !== null && moderateMax !== null && moderateMax <= lowMax) problems.push({ path: joinPath(path, "moderateMax"), code: "not-increasing" });
  if (highMax !== null && moderateMax !== null && highMax <= moderateMax) problems.push({ path: joinPath(path, "highMax"), code: "not-increasing" });
  else if (highMax !== null && highMax >= HIGHEST_PRODUCT) problems.push({ path: joinPath(path, "highMax"), code: "band-empty" });
  if (lowMax === null || moderateMax === null || highMax === null) return null;
  return { lowMax, moderateMax, highMax };
}

/**
 * The appetite's four bands, Low to Critical: the authority never weakens, treatment once expected stays expected, and
 * the review interval (1 to 24 months) never lengthens. Each comparison is with the band below, where both are valid.
 * Exported for the round criteria snapshot.
 */
export function readAppetiteBands(input: unknown, path: string, problems: Problems): RiskAppetiteBands | null {
  if (!isPlainObject(input)) {
    problems.push({ path, code: isMissing(input) ? "required" : "not-allowed" });
    return null;
  }
  refuseUnknownKeys(input, RISK_RATINGS, path, problems);
  const bands: Partial<Record<RiskRating, Partial<RiskAppetiteBand>>> = {};
  let complete = true;
  let previous: Partial<RiskAppetiteBand> | null = null;
  for (const rating of RISK_RATINGS) {
    const entry = readObject(input, rating, APPETITE_BAND_KEYS, path, problems);
    const at = joinPath(path, rating);
    if (entry === null) {
      complete = false;
      previous = null;
      continue;
    }
    const authority = readMember(entry, "authority", ACCEPTANCE_AUTHORITY_ORDER, at, problems);
    let treatmentExpected: boolean | undefined;
    if (isMissing(entry.treatmentExpected)) problems.push({ path: joinPath(at, "treatmentExpected"), code: "required" });
    else if (typeof entry.treatmentExpected !== "boolean") problems.push({ path: joinPath(at, "treatmentExpected"), code: "not-allowed" });
    else treatmentExpected = entry.treatmentExpected;
    const reviewIntervalMonths = readInteger(entry, "reviewIntervalMonths", SETTING_BOUNDS.reviewIntervalMonths, at, problems) ?? undefined;
    if (previous !== null) {
      if (authority !== undefined && previous.authority !== undefined
        && ACCEPTANCE_AUTHORITY_ORDER.indexOf(authority) < ACCEPTANCE_AUTHORITY_ORDER.indexOf(previous.authority)) {
        problems.push({ path: joinPath(at, "authority"), code: "authority-weakens" });
      }
      if (treatmentExpected === false && previous.treatmentExpected === true) problems.push({ path: joinPath(at, "treatmentExpected"), code: "treatment-dropped" });
      if (reviewIntervalMonths !== undefined && previous.reviewIntervalMonths !== undefined && reviewIntervalMonths > previous.reviewIntervalMonths) {
        problems.push({ path: joinPath(at, "reviewIntervalMonths"), code: "interval-lengthens" });
      }
    }
    if (authority === undefined || treatmentExpected === undefined || reviewIntervalMonths === undefined) complete = false;
    const band = { authority, treatmentExpected, reviewIntervalMonths };
    bands[rating] = band;
    previous = band;
  }
  if (!complete) return null;
  const result = {} as RiskAppetiteBands;
  for (const rating of RISK_RATINGS) {
    const band = bands[rating] as RiskAppetiteBand;
    result[rating] = { authority: band.authority, treatmentExpected: band.treatmentExpected, reviewIntervalMonths: band.reviewIntervalMonths };
  }
  return result;
}

function parseRiskScale(input: unknown, problems: Problems): RiskScaleSettingValue | null {
  const envelope = readEnvelope(input, ["bands", "likelihoodDescriptions", "consequenceDescriptions"], problems);
  if (envelope === null) return null;
  const bands = readScaleBands(envelope.bands, "bands", problems);
  const likelihoodDescriptions = {} as Record<Likelihood, string>;
  const likelihoods = readObject(envelope, "likelihoodDescriptions", LIKELIHOODS, "", problems);
  if (likelihoods !== null) {
    for (const likelihood of LIKELIHOODS) {
      const text = readDescription(likelihoods, likelihood, "likelihoodDescriptions", problems);
      if (text !== null) likelihoodDescriptions[likelihood] = text;
    }
  }
  const consequenceDescriptions = {} as Record<Consequence, ConsequenceDescriptionSet>;
  const consequences = readObject(envelope, "consequenceDescriptions", CONSEQUENCES, "", problems);
  if (consequences !== null) {
    for (const consequence of CONSEQUENCES) {
      const areas = readObject(consequences, consequence, CONSEQUENCE_AREAS, "consequenceDescriptions", problems);
      if (areas === null) continue;
      const set = {} as ConsequenceDescriptionSet;
      for (const area of CONSEQUENCE_AREAS) {
        const text = readDescription(areas, area, joinPath("consequenceDescriptions", consequence), problems);
        if (text !== null) set[area] = text;
      }
      consequenceDescriptions[consequence] = set;
    }
  }
  if (problems.length > 0 || bands === null) return null;
  return { schemaVersion: 1, bands, likelihoodDescriptions, consequenceDescriptions };
}

function parseRiskAppetite(input: unknown, problems: Problems): RiskAppetiteSettingValue | null {
  const envelope = readEnvelope(input, ["bands"], problems);
  if (envelope === null) return null;
  const bands = readAppetiteBands(envelope.bands, "bands", problems);
  if (problems.length > 0 || bands === null) return null;
  return { schemaVersion: 1, bands };
}

function parseReviewPolicy(input: unknown, problems: Problems): ReviewPolicySettingValue | null {
  const envelope = readEnvelope(input, ["peerApproval"], problems);
  if (envelope === null) return null;
  const peerApproval = readMember(envelope, "peerApproval", REVIEW_POLICY_THRESHOLDS, "", problems);
  if (problems.length > 0 || peerApproval === undefined) return null;
  return { schemaVersion: 1, peerApproval };
}

function parseAiDataPolicy(input: unknown, problems: Problems): AiDataPolicySettingValue | null {
  const envelope = readEnvelope(input, ["ceiling", "unclassifiedDefault"], problems);
  if (envelope === null) return null;
  const ceiling = readMember<DataClassification | null>(envelope, "ceiling", [...DATA_CLASSIFICATIONS, null], "", problems, true);
  const unclassifiedDefault = readMember(envelope, "unclassifiedDefault", UNCLASSIFIED_DEFAULTS, "", problems);
  if (problems.length > 0 || ceiling === undefined || unclassifiedDefault === undefined) return null;
  return { schemaVersion: 1, ceiling, unclassifiedDefault };
}

function parseRecordRetention(input: unknown, problems: Problems): RecordRetentionSettingValue | null {
  const envelope = readEnvelope(input, ["years"], problems);
  if (envelope === null) return null;
  const years = readInteger(envelope, "years", SETTING_BOUNDS.retentionYears, "", problems);
  if (problems.length > 0 || years === null) return null;
  return { schemaVersion: 1, years };
}

const PARSERS: { [K in ConfigurationSettingKey]: (input: unknown, problems: Problems) => SettingValueByKey[K] | null } = {
  "risk-scale": parseRiskScale,
  "risk-appetite": parseRiskAppetite,
  "review-policy": parseReviewPolicy,
  "ai-data-policy": parseAiDataPolicy,
  "record-retention": parseRecordRetention,
};

function requireKey(key: unknown): asserts key is ConfigurationSettingKey {
  if (!isConfigurationSettingKey(key)) throw new RangeError("The configuration setting key is unknown.");
}

/**
 * The one reading of a setting value: the typed value (descriptions trimmed), or every problem with its path. A value
 * is closed: an unknown key and a `schemaVersion` other than 1 are `not-allowed`. An unknown setting key throws.
 */
export function parseSettingValue<K extends ConfigurationSettingKey>(key: K, input: unknown): SettingParseResult<K> {
  requireKey(key);
  const problems: Problems = [];
  const value = (PARSERS[key] as (input: unknown, problems: Problems) => SettingValueByKey[K] | null)(input, problems);
  if (value === null || problems.length > 0) return { ok: false, problems };
  return { ok: true, value };
}

function defaultRiskScale(): RiskScaleSettingValue {
  const likelihoodDescriptions = {} as Record<Likelihood, string>;
  for (const likelihood of LIKELIHOODS) likelihoodDescriptions[likelihood] = RISK_SCALE_DESCRIPTIONS.likelihood[likelihood];
  const consequenceDescriptions = {} as Record<Consequence, ConsequenceDescriptionSet>;
  for (const consequence of CONSEQUENCES) {
    const built = RISK_SCALE_DESCRIPTIONS.consequence[consequence];
    const set = {} as ConsequenceDescriptionSet;
    for (const area of CONSEQUENCE_AREAS) set[area] = built[area];
    consequenceDescriptions[consequence] = set;
  }
  // deriveRating's bounds (decision 8): Low to 4, Moderate to 9, High to 16, Critical above.
  return { schemaVersion: 1, bands: { lowMax: 4, moderateMax: 9, highMax: 16 }, likelihoodDescriptions, consequenceDescriptions };
}

/** Decision 8's treatment expectation per rating (D-14): none for Low and Moderate, expected for High and Critical. */
const DEFAULT_TREATMENT_EXPECTED: Readonly<Record<RiskRating, boolean>> = Object.freeze({ Low: false, Moderate: false, High: true, Critical: true });

function defaultRiskAppetite(): RiskAppetiteSettingValue {
  const bands = {} as RiskAppetiteBands;
  for (const rating of RISK_RATINGS) {
    const built = DEFAULT_RISK_APPETITE[rating];
    bands[rating] = { authority: built.authority, treatmentExpected: DEFAULT_TREATMENT_EXPECTED[rating], reviewIntervalMonths: built.reviewIntervalMonths };
  }
  return { schemaVersion: 1, bands };
}

const DEFAULTS: { [K in ConfigurationSettingKey]: () => SettingValueByKey[K] } = {
  "risk-scale": defaultRiskScale,
  "risk-appetite": defaultRiskAppetite,
  "review-policy": () => ({ schemaVersion: 1, peerApproval: DEFAULT_REVIEW_POLICY.peerApproval }),
  "ai-data-policy": () => ({ schemaVersion: 1, ceiling: null, unclassifiedDefault: "Internal" }),
  "record-retention": () => ({ schemaVersion: 1, years: ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE }),
};

/** A key's code default (version 0 when read without a stored row), a fresh object on every call. */
export function defaultSettingValue<K extends ConfigurationSettingKey>(key: K): SettingValueByKey[K] {
  requireKey(key);
  return (DEFAULTS[key] as () => SettingValueByKey[K])();
}

type Leaf = string | number | boolean | null;

/** Each leaf of a value with its dotted path, in the order of the key's default (the envelope order). */
function leaves(template: unknown, value: unknown, path: string, out: Map<string, Leaf>): void {
  if (isPlainObject(template)) {
    const record = isPlainObject(value) ? value : {};
    for (const key of Object.keys(template)) leaves(template[key], record[key], joinPath(path, key), out);
    return;
  }
  out.set(path, value === undefined ? null : (value as Leaf));
}

/**
 * The changed leaves of a setting, in envelope order (for example `bands.High.reviewIntervalMonths` 6 → 3); nothing
 * when the values are equal. Both values are parsed values of the key.
 */
export function settingFieldChanges<K extends ConfigurationSettingKey>(key: K, before: SettingValueByKey[K], after: SettingValueByKey[K]): SettingFieldChange[] {
  const template = defaultSettingValue(key);
  const beforeLeaves = new Map<string, Leaf>();
  const afterLeaves = new Map<string, Leaf>();
  leaves(template, before, "", beforeLeaves);
  leaves(template, after, "", afterLeaves);
  const changes: SettingFieldChange[] = [];
  for (const [field, previous] of beforeLeaves) {
    const next = afterLeaves.get(field) ?? null;
    if (!Object.is(previous, next)) changes.push({ field, before: previous, after: next });
  }
  return changes;
}

/** The rating band a likelihood score times consequence score falls in under the scale's bands. */
export function bandForScore(score: number, bands: Readonly<RiskScaleBands>): RiskRating {
  if (score <= bands.lowMax) return "Low";
  if (score <= bands.moderateMax) return "Moderate";
  if (score <= bands.highMax) return "High";
  return "Critical";
}
