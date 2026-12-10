import { REVIEW_POLICY_THRESHOLDS, type ReviewPolicy, type ReviewPolicyThreshold } from "../review-policy";
import { RISK_RATINGS, riskAppetiteFrom, type RiskAppetite, type RiskBands } from "../risk-scale";
import { storedSetting } from "./configuration-store";
import {
  defaultSettingValue,
  readAppetiteBands,
  readScaleBands,
  type RiskAppetiteBands,
  type RiskAppetiteSettingValue,
  type RiskScaleBands,
  type RiskScaleSettingValue,
  type ReviewPolicySettingValue,
  type SettingProblem,
} from "./configuration-settings";

/*
 * Phase 22 (D-11; 22-RESEARCH §3; ruling 10): the criteria an acceptance round was opened under, written once by
 * "Submit final assessment" and read for every in-round act. The scale's descriptions are omitted (they change no
 * evaluation); the AI data policy and the retention are not round criteria. A version of 0 means the code default.
 * Pure: no Strapi import. 22-07 adds `currentCriteria` (the configuration in force, read from 22-05's store) and
 * `criteriaFor` (a round's own criteria), and the evaluators each in-round reader passes explicitly.
 */

export const ROUND_CRITERIA_SCHEMA_VERSION = 1;

export type RoundCriteriaV1 = {
  schemaVersion: 1;
  takenAt: string;
  scale: { version: number; bands: RiskScaleBands };
  appetite: { version: number; bands: RiskAppetiteBands };
  reviewPolicy: { version: number; peerApproval: ReviewPolicyThreshold };
};

/** A snapshot that is not exactly a RoundCriteriaV1: the governance act fails closed. */
export class RoundCriteriaError extends Error {
  readonly problems: SettingProblem[];

  constructor(problems: SettingProblem[], message = "The round's criteria snapshot is malformed.") {
    super(message);
    this.name = "RoundCriteriaError";
    this.problems = problems;
  }
}

const TOP_KEYS = Object.freeze(["schemaVersion", "takenAt", "scale", "appetite", "reviewPolicy"] as const);

type Plain = Record<string, unknown>;

function isPlainObject(value: unknown): value is Plain {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function closedKeys(record: Plain, allowed: readonly string[], path: string, problems: SettingProblem[]): void {
  for (const key of Object.keys(record)) if (!allowed.includes(key)) problems.push({ path: path === "" ? key : `${path}.${key}`, code: "not-allowed" });
  for (const key of allowed) if (record[key] === undefined) problems.push({ path: path === "" ? key : `${path}.${key}`, code: "required" });
}

/** A server instant as `Date.prototype.toISOString` writes it. */
function isInstant(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === value;
}

function readVersion(record: Plain, path: string, problems: SettingProblem[]): number | null {
  const version = record.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    problems.push({ path: `${path}.version`, code: version === undefined ? "required" : "not-allowed" });
    return null;
  }
  return version;
}

/**
 * The one reading of a stored snapshot: the typed value, or RoundCriteriaError for anything else (unknown keys, a
 * wrong version, an instant that is not one, an invalid band or appetite by the setting parsers' rules).
 */
export function parseRoundCriteria(json: unknown): RoundCriteriaV1 {
  const problems: SettingProblem[] = [];
  if (!isPlainObject(json)) throw new RoundCriteriaError([{ path: "", code: "required" }]);
  closedKeys(json, TOP_KEYS, "", problems);
  if (json.schemaVersion !== undefined && json.schemaVersion !== ROUND_CRITERIA_SCHEMA_VERSION) problems.push({ path: "schemaVersion", code: "not-allowed" });
  if (json.takenAt !== undefined && !isInstant(json.takenAt)) problems.push({ path: "takenAt", code: "not-allowed" });

  let scale: RoundCriteriaV1["scale"] | null = null;
  if (isPlainObject(json.scale)) {
    closedKeys(json.scale, ["version", "bands"], "scale", problems);
    const version = readVersion(json.scale, "scale", problems);
    const bands = readScaleBands(json.scale.bands, "scale.bands", problems);
    if (version !== null && bands !== null) scale = { version, bands };
  } else if (json.scale !== undefined) problems.push({ path: "scale", code: "not-allowed" });

  let appetite: RoundCriteriaV1["appetite"] | null = null;
  if (isPlainObject(json.appetite)) {
    closedKeys(json.appetite, ["version", "bands"], "appetite", problems);
    const version = readVersion(json.appetite, "appetite", problems);
    const bands = readAppetiteBands(json.appetite.bands, "appetite.bands", problems);
    if (version !== null && bands !== null) appetite = { version, bands };
  } else if (json.appetite !== undefined) problems.push({ path: "appetite", code: "not-allowed" });

  let reviewPolicy: RoundCriteriaV1["reviewPolicy"] | null = null;
  if (isPlainObject(json.reviewPolicy)) {
    closedKeys(json.reviewPolicy, ["version", "peerApproval"], "reviewPolicy", problems);
    const version = readVersion(json.reviewPolicy, "reviewPolicy", problems);
    const peerApproval = json.reviewPolicy.peerApproval;
    const known = (REVIEW_POLICY_THRESHOLDS as readonly unknown[]).includes(peerApproval);
    if (!known && peerApproval !== undefined) problems.push({ path: "reviewPolicy.peerApproval", code: "not-allowed" });
    if (version !== null && known) reviewPolicy = { version, peerApproval: peerApproval as ReviewPolicyThreshold };
  } else if (json.reviewPolicy !== undefined) problems.push({ path: "reviewPolicy", code: "not-allowed" });

  if (problems.length > 0 || scale === null || appetite === null || reviewPolicy === null || !isInstant(json.takenAt)) {
    throw new RoundCriteriaError(problems);
  }
  return { schemaVersion: 1, takenAt: json.takenAt, scale, appetite, reviewPolicy };
}

export type VersionedSetting<T> = { version: number; value: T };

/** A snapshot from the configuration read once at submission; validated by the parser, so a bad input throws. */
export function buildRoundCriteria(input: {
  scale: VersionedSetting<RiskScaleSettingValue>;
  appetite: VersionedSetting<RiskAppetiteSettingValue>;
  reviewPolicy: VersionedSetting<ReviewPolicySettingValue>;
  takenAt: string;
}): RoundCriteriaV1 {
  return parseRoundCriteria({
    schemaVersion: ROUND_CRITERIA_SCHEMA_VERSION,
    takenAt: input.takenAt,
    scale: { version: input.scale.version, bands: input.scale.value.bands },
    appetite: { version: input.appetite.version, bands: input.appetite.value.bands },
    reviewPolicy: { version: input.reviewPolicy.version, peerApproval: input.reviewPolicy.value.peerApproval },
  });
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const member of Object.values(value as Plain)) deepFreeze(member);
    Object.freeze(value);
  }
  return value;
}

/** The criteria of a round opened before Phase 22: the code defaults, every version 0 (decision 8, decision 17). */
export const DEFAULT_ROUND_CRITERIA: RoundCriteriaV1 = deepFreeze(buildRoundCriteria({
  scale: { version: 0, value: defaultSettingValue("risk-scale") },
  appetite: { version: 0, value: defaultSettingValue("risk-appetite") },
  reviewPolicy: { version: 0, value: defaultSettingValue("review-policy") },
  takenAt: "1970-01-01T00:00:00.000Z",
}));

/** Whether two snapshots evaluate differently: the bands, the appetite or the peer approval threshold (versions and takenAt ignored). */
export function criteriaDiffer(a: RoundCriteriaV1, b: RoundCriteriaV1): boolean {
  if (a.scale.bands.lowMax !== b.scale.bands.lowMax || a.scale.bands.moderateMax !== b.scale.bands.moderateMax || a.scale.bands.highMax !== b.scale.bands.highMax) return true;
  for (const rating of RISK_RATINGS) {
    const left = a.appetite.bands[rating];
    const right = b.appetite.bands[rating];
    if (left.authority !== right.authority || left.treatmentExpected !== right.treatmentExpected || left.reviewIntervalMonths !== right.reviewIntervalMonths) return true;
  }
  return a.reviewPolicy.peerApproval !== b.reviewPolicy.peerApproval;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * 22-07 (D-01 item 6, D-11; ruling 10; 22-RESEARCH §3): the resolver and the evaluators
 * ------------------------------------------------------------------------------------------------------------------- */

/** The safe message of an act on a round whose criteria cannot be read: the act fails closed (500) and names nothing more. */
export const ROUND_CRITERIA_UNREADABLE = "CSRM acceptance round criteria are unreadable.";

/**
 * The configuration in force now, as a snapshot: the Admin's committed bands, appetite and review policy (22-05's store)
 * or each key's code default, each with its setting version (0 for the default). "Submit final assessment" reads it once
 * at the start of its transaction and records it on the round; between rounds a reader that compares (the round
 * summary's `criteriaDifferFromCurrent`) reads it too. The getters (`riskBands`, `riskAppetite`, `reviewPolicy`) read
 * the same store entries, so this is the configuration they return.
 */
export function currentCriteria(now: Date): RoundCriteriaV1 {
  const scale = storedSetting("risk-scale");
  const appetite = storedSetting("risk-appetite");
  const policy = storedSetting("review-policy");
  return buildRoundCriteria({
    scale: { version: scale?.version ?? 0, value: scale?.value ?? defaultSettingValue("risk-scale") },
    appetite: { version: appetite?.version ?? 0, value: appetite?.value ?? defaultSettingValue("risk-appetite") },
    reviewPolicy: { version: policy?.version ?? 0, value: policy?.value ?? defaultSettingValue("review-policy") },
    takenAt: now.toISOString(),
  });
}

/** What the resolver reads of an acceptance round: its stored `criteria`, as read (null for a round before Phase 22). */
export type RoundWithCriteria = Readonly<{ criteria?: unknown }>;

/**
 * The criteria an acceptance round evaluates under (ruling 10): its own snapshot; `DEFAULT_ROUND_CRITERIA` for a round
 * written before Phase 22, which holds none (the code defaults were the only configuration then); a snapshot that does
 * not parse throws RoundCriteriaError with the safe message, so the act fails closed and the error boundary logs it once.
 * A response round has no criteria and no caller asks for them. A round whose `criteria` was never read (undefined, not
 * null) is a reader's defect, refused rather than read as a pre-Phase 22 round.
 */
export function criteriaFor(round: RoundWithCriteria): RoundCriteriaV1 {
  if (round.criteria === undefined) throw new Error("CSRM acceptance round criteria were not read.");
  if (round.criteria === null) return DEFAULT_ROUND_CRITERIA;
  try {
    return parseRoundCriteria(round.criteria);
  } catch (error) {
    if (error instanceof RoundCriteriaError) throw new RoundCriteriaError(error.problems, ROUND_CRITERIA_UNREADABLE);
    throw error;
  }
}

/** Each snapshot evaluated once: the same parsed criteria always give the same frozen appetite, bands and policy. */
const evaluated = new WeakMap<RoundCriteriaV1, { appetite: RiskAppetite; bands: RiskBands; policy: ReviewPolicy }>();

function evaluate(criteria: RoundCriteriaV1): { appetite: RiskAppetite; bands: RiskBands; policy: ReviewPolicy } {
  let read = evaluated.get(criteria);
  if (read === undefined) {
    read = {
      // The one derivation of `exception` and the executive approver from the authority (risk-scale.ts, ruling 7).
      appetite: riskAppetiteFrom(criteria.appetite.bands),
      bands: Object.freeze({ ...criteria.scale.bands }),
      policy: Object.freeze({ peerApproval: criteria.reviewPolicy.peerApproval }),
    };
    evaluated.set(criteria, read);
  }
  return read;
}

/** The appetite a snapshot holds, derived as the getter derives the stored one. */
export function criteriaAppetite(criteria: RoundCriteriaV1): RiskAppetite {
  return evaluate(criteria).appetite;
}

/** The rating bands a snapshot holds. */
export function criteriaBands(criteria: RoundCriteriaV1): RiskBands {
  return evaluate(criteria).bands;
}

/** The review policy a snapshot holds (an audit fact within the round: release and close does not re-check peer approval). */
export function criteriaReviewPolicy(criteria: RoundCriteriaV1): ReviewPolicy {
  return evaluate(criteria).policy;
}

/** Whether a round's criteria now evaluate differently from the configuration in force (versions and takenAt ignored). */
export function criteriaDifferFromCurrent(criteria: RoundCriteriaV1, now: Date): boolean {
  return criteriaDiffer(criteria, currentCriteria(now));
}
