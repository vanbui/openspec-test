import assert from "node:assert/strict";
import test from "node:test";

import {
  CONFIGURATION_SETTING_KEYS,
  SCALE_PRODUCTS,
  SETTING_BOUNDS,
  SETTING_PROBLEM_CODES,
  bandForScore,
  defaultSettingValue,
  isConfigurationSettingKey,
  parseSettingValue,
  settingFieldChanges,
  type ConfigurationSettingKey,
  type RiskAppetiteSettingValue,
  type RiskScaleSettingValue,
  type SettingProblem,
} from "../src/csrm/configuration/configuration-settings";
import {
  DEFAULT_ROUND_CRITERIA,
  RoundCriteriaError,
  buildRoundCriteria,
  criteriaDiffer,
  parseRoundCriteria,
} from "../src/csrm/configuration/round-criteria";
import { DATA_CLASSIFICATIONS } from "../src/csrm/ai/data-policy";
import { ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE } from "../src/csrm/files/attachment-policy";
import { DEFAULT_REVIEW_POLICY, REVIEW_POLICY_THRESHOLDS } from "../src/csrm/review-policy";
import {
  CONSEQUENCES,
  DEFAULT_RISK_APPETITE,
  LIKELIHOODS,
  RISK_RATINGS,
  RISK_SCALE_DESCRIPTIONS,
  consequenceScore,
  deriveRating,
  likelihoodScore,
} from "../src/csrm/risk-scale";

/*
 * Phase 22 (D-10, D-11, D-13 to D-17; ruling 7): the five setting envelopes, their closed parsers and code defaults, and
 * the round criteria snapshot, proven as pure modules before any schema exists (22-02).
 */

type Json = Record<string, unknown>;

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A setting's default value as plain JSON, for editing a case. */
const draft = (key: ConfigurationSettingKey): Json => copy(defaultSettingValue(key)) as unknown as Json;

function problemsOf(key: ConfigurationSettingKey, input: unknown): SettingProblem[] {
  const result = parseSettingValue(key, input);
  assert.equal(result.ok, false, `${key} should be refused: ${JSON.stringify(input)}`);
  return result.ok ? [] : result.problems;
}

function accepted(key: ConfigurationSettingKey, input: unknown, message?: string): unknown {
  const result = parseSettingValue(key, input);
  assert.equal(result.ok, true, `${message ?? key} should parse: ${result.ok ? "" : JSON.stringify(result.problems)}`);
  return result.ok ? result.value : null;
}

const sorted = (problems: readonly SettingProblem[]) =>
  [...problems].sort((left, right) => `${left.path} ${left.code}`.localeCompare(`${right.path} ${right.code}`));

const appetiteBands = (value: Json) => value.bands as Record<string, Json>;
const scaleWithBands = (lowMax: unknown, moderateMax: unknown, highMax: unknown): Json => ({ ...draft("risk-scale"), bands: { lowMax, moderateMax, highMax } });

// Every problem code a case below observes; the last test requires the whole vocabulary.
const observedCodes = new Set<string>();
function expectProblems(key: ConfigurationSettingKey, input: unknown, expected: SettingProblem[], message: string): void {
  const problems = problemsOf(key, input);
  assert.deepEqual(sorted(problems), sorted(expected), message);
  for (const problem of problems) observedCodes.add(problem.code);
}

test("the five keys, the bounds and the fourteen scale products are fixed", () => {
  assert.deepEqual([...CONFIGURATION_SETTING_KEYS], ["risk-scale", "risk-appetite", "review-policy", "ai-data-policy", "record-retention"]);
  for (const key of CONFIGURATION_SETTING_KEYS) assert.equal(isConfigurationSettingKey(key), true, key);
  assert.equal(isConfigurationSettingKey("risk-scales"), false);
  assert.equal(isConfigurationSettingKey(null), false);
  assert.deepEqual(SETTING_BOUNDS, { descriptionMaxLength: 300, reviewIntervalMonths: { min: 1, max: 24 }, retentionYears: { min: 1, max: 99 } });
  assert.deepEqual([...SCALE_PRODUCTS], [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 25]);
  const products = new Set<number>();
  for (const likelihood of LIKELIHOODS) for (const consequence of CONSEQUENCES) products.add(likelihoodScore(likelihood) * consequenceScore(consequence));
  assert.deepEqual([...products].sort((left, right) => left - right), [...SCALE_PRODUCTS]);
  assert.deepEqual([...SETTING_PROBLEM_CODES], [
    "required", "too-long", "not-allowed", "not-increasing", "band-empty",
    "authority-weakens", "treatment-dropped", "interval-lengthens", "out-of-range", "not-integer",
  ]);
});

test("the appetite default is decision 8 with treatment expected on High and Critical, and stores no derived flag", () => {
  const appetite = defaultSettingValue("risk-appetite");
  assert.equal(appetite.schemaVersion, 1);
  assert.deepEqual(appetite.bands.Low, { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 });
  assert.deepEqual(appetite.bands.Moderate, { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 });
  assert.deepEqual(appetite.bands.High, { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 6 });
  assert.deepEqual(appetite.bands.Critical, { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 3 });
  assert.deepEqual(Object.keys(appetite), ["schemaVersion", "bands"]);
  assert.deepEqual(Object.keys(appetite.bands), [...RISK_RATINGS]);
  for (const rating of RISK_RATINGS) {
    assert.equal("exception" in appetite.bands[rating], false, `${rating} stores no exception flag`);
    assert.equal("executiveApproverRequired" in appetite.bands[rating], false, `${rating} stores no executive approver flag`);
  }
});

test("ruling 7's premise: the built flags of every rating derive from the authority the setting stores", () => {
  const appetite = defaultSettingValue("risk-appetite");
  for (const rating of RISK_RATINGS) {
    const built = DEFAULT_RISK_APPETITE[rating];
    const stored = appetite.bands[rating];
    assert.equal(stored.authority, built.authority, `${rating} authority`);
    assert.equal(stored.reviewIntervalMonths, built.reviewIntervalMonths, `${rating} review interval`);
    // 22-06's riskAppetite() derives both flags this way; the built table must agree for every rating.
    assert.equal(built.exception, stored.authority === "executive-exception", `${rating} exception = authority === "executive-exception"`);
    assert.equal(built.executiveApproverRequired, stored.authority !== "risk-owner", `${rating} executiveApproverRequired = authority !== "risk-owner"`);
  }
});

test("every default equals its built configuration point and parses as itself", () => {
  const scale = defaultSettingValue("risk-scale");
  assert.deepEqual(scale.bands, { lowMax: 4, moderateMax: 9, highMax: 16 });
  assert.deepEqual(scale.likelihoodDescriptions, { ...RISK_SCALE_DESCRIPTIONS.likelihood });
  assert.deepEqual(Object.keys(scale.likelihoodDescriptions), [...LIKELIHOODS]);
  assert.deepEqual(Object.keys(scale.consequenceDescriptions), [...CONSEQUENCES]);
  for (const consequence of CONSEQUENCES) assert.deepEqual(scale.consequenceDescriptions[consequence], { ...RISK_SCALE_DESCRIPTIONS.consequence[consequence] }, consequence);
  assert.deepEqual(defaultSettingValue("review-policy"), { schemaVersion: 1, peerApproval: DEFAULT_REVIEW_POLICY.peerApproval });
  assert.equal(defaultSettingValue("review-policy").peerApproval, "critical");
  assert.deepEqual(defaultSettingValue("ai-data-policy"), { schemaVersion: 1, ceiling: null, unclassifiedDefault: "Internal" });
  assert.deepEqual(defaultSettingValue("record-retention"), { schemaVersion: 1, years: ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE });
  assert.equal(defaultSettingValue("record-retention").years, 7);
  for (const key of CONFIGURATION_SETTING_KEYS) {
    assert.deepEqual(accepted(key, copy(defaultSettingValue(key))), defaultSettingValue(key), `${key} default round-trips`);
    assert.deepEqual(settingFieldChanges(key, defaultSettingValue(key), defaultSettingValue(key)), [], `${key} unchanged lists nothing`);
  }
  // A caller's edit of one default never reaches the next read.
  const mutated = defaultSettingValue("risk-appetite") as unknown as Json;
  appetiteBands(mutated).High.reviewIntervalMonths = 1;
  assert.equal(defaultSettingValue("risk-appetite").bands.High.reviewIntervalMonths, 6);
});

test("an appetite change parses and lists exactly its changed field", () => {
  const before = defaultSettingValue("risk-appetite");
  const input = draft("risk-appetite");
  appetiteBands(input).High.reviewIntervalMonths = 3;
  const after = accepted("risk-appetite", input) as typeof before;
  assert.equal(after.bands.High.reviewIntervalMonths, 3);
  assert.deepEqual(settingFieldChanges("risk-appetite", before, after), [{ field: "bands.High.reviewIntervalMonths", before: 6, after: 3 }]);
});

test("the appetite's refusals name each path and problem", () => {
  const lengthens = draft("risk-appetite");
  appetiteBands(lengthens).High.reviewIntervalMonths = 13;
  expectProblems("risk-appetite", lengthens, [{ path: "bands.High.reviewIntervalMonths", code: "interval-lengthens" }], "High 13 months after Moderate 12");

  const weakens = draft("risk-appetite");
  appetiteBands(weakens).Moderate.authority = "executive-exception";
  expectProblems("risk-appetite", weakens, [{ path: "bands.High.authority", code: "authority-weakens" }], "Moderate executive exception before High");

  const dropped = draft("risk-appetite");
  appetiteBands(dropped).Moderate.treatmentExpected = true;
  appetiteBands(dropped).High.treatmentExpected = false;
  expectProblems("risk-appetite", dropped, [{ path: "bands.High.treatmentExpected", code: "treatment-dropped" }], "Moderate expects treatment, High does not");

  for (const months of [0, 25, -3]) {
    const outOfRange = draft("risk-appetite");
    appetiteBands(outOfRange).Critical.reviewIntervalMonths = months;
    expectProblems("risk-appetite", outOfRange, [{ path: "bands.Critical.reviewIntervalMonths", code: "out-of-range" }], `${months} months`);
  }
  for (const months of [2.5, "3", Number.NaN]) {
    const notInteger = draft("risk-appetite");
    appetiteBands(notInteger).Critical.reviewIntervalMonths = months;
    expectProblems("risk-appetite", notInteger, [{ path: "bands.Critical.reviewIntervalMonths", code: "not-integer" }], `${String(months)} months`);
  }

  const storedFlag = draft("risk-appetite");
  appetiteBands(storedFlag).Critical.exception = true;
  expectProblems("risk-appetite", storedFlag, [{ path: "bands.Critical.exception", code: "not-allowed" }], "a stored exception flag");
  const storedApprover = draft("risk-appetite");
  appetiteBands(storedApprover).High.executiveApproverRequired = false;
  expectProblems("risk-appetite", storedApprover, [{ path: "bands.High.executiveApproverRequired", code: "not-allowed" }], "a stored executive approver flag");

  const unknownAuthority = draft("risk-appetite");
  appetiteBands(unknownAuthority).Low.authority = "anyone";
  expectProblems("risk-appetite", unknownAuthority, [{ path: "bands.Low.authority", code: "not-allowed" }], "an unknown authority");
  const notBoolean = draft("risk-appetite");
  appetiteBands(notBoolean).Low.treatmentExpected = "no";
  expectProblems("risk-appetite", notBoolean, [{ path: "bands.Low.treatmentExpected", code: "not-allowed" }], "a non-boolean treatment flag");
  const nullMonths = draft("risk-appetite");
  appetiteBands(nullMonths).Low.reviewIntervalMonths = null;
  expectProblems("risk-appetite", nullMonths, [{ path: "bands.Low.reviewIntervalMonths", code: "required" }], "a null interval");
  const missing = draft("risk-appetite");
  delete appetiteBands(missing).Moderate.authority;
  delete appetiteBands(missing).Critical;
  expectProblems("risk-appetite", missing, [
    { path: "bands.Moderate.authority", code: "required" },
    { path: "bands.Critical", code: "required" },
  ], "a missing authority and a missing band");
  const extraRating = draft("risk-appetite");
  appetiteBands(extraRating).Extreme = { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 1 };
  expectProblems("risk-appetite", extraRating, [{ path: "bands.Extreme", code: "not-allowed" }], "an unknown rating");

  const two = draft("risk-appetite");
  appetiteBands(two).High.reviewIntervalMonths = 0;
  appetiteBands(two).Critical.authority = "risk-owner";
  expectProblems("risk-appetite", two, [
    { path: "bands.High.reviewIntervalMonths", code: "out-of-range" },
    { path: "bands.Critical.authority", code: "authority-weakens" },
  ], "two problems are both reported");
});

test("the scale's bands are generated over the fourteen products: increasing, each band holding a product", () => {
  let checked = 0;
  for (const lowMax of SCALE_PRODUCTS) {
    for (const moderateMax of SCALE_PRODUCTS) {
      for (const highMax of SCALE_PRODUCTS) {
        const name = `bands ${lowMax}, ${moderateMax}, ${highMax}`;
        const expected: SettingProblem[] = [];
        if (moderateMax <= lowMax) expected.push({ path: "bands.moderateMax", code: "not-increasing" });
        if (highMax <= moderateMax) expected.push({ path: "bands.highMax", code: "not-increasing" });
        else if (highMax === 25) expected.push({ path: "bands.highMax", code: "band-empty" });
        const input = scaleWithBands(lowMax, moderateMax, highMax);
        if (expected.length === 0) {
          const value = accepted("risk-scale", input, name) as { bands: { lowMax: number; moderateMax: number; highMax: number } };
          assert.deepEqual(value.bands, { lowMax, moderateMax, highMax }, name);
          // Each band holds at least one product.
          for (const rating of RISK_RATINGS) assert.ok(SCALE_PRODUCTS.some((product) => bandForScore(product, value.bands) === rating), `${name}: ${rating} holds a product`);
        } else {
          expectProblems("risk-scale", input, expected, name);
        }
        checked += 1;
      }
    }
  }
  assert.equal(checked, 14 * 14 * 14);
  for (let candidate = -1; candidate <= 26; candidate += 1) {
    if ((SCALE_PRODUCTS as readonly number[]).includes(candidate)) continue;
    expectProblems("risk-scale", scaleWithBands(1, 2, candidate), [{ path: "bands.highMax", code: "not-allowed" }], `highMax ${candidate} is no product`);
    expectProblems("risk-scale", scaleWithBands(candidate, 20, 20.5), [
      { path: "bands.lowMax", code: "not-allowed" },
      { path: "bands.highMax", code: "not-allowed" },
    ], `lowMax ${candidate} and highMax 20.5 are no products`);
  }
  expectProblems("risk-scale", scaleWithBands(4, 4, 16), [{ path: "bands.moderateMax", code: "not-increasing" }], "bands 4, 4, 16");
  expectProblems("risk-scale", scaleWithBands(4, 9, 25), [{ path: "bands.highMax", code: "band-empty" }], "bands 4, 9, 25: Critical holds no product");
  expectProblems("risk-scale", scaleWithBands(7, 9, 16), [{ path: "bands.lowMax", code: "not-allowed" }], "bands 7, 9, 16: 7 is no product");
  expectProblems("risk-scale", scaleWithBands("4", 9, null), [
    { path: "bands.lowMax", code: "not-allowed" },
    { path: "bands.highMax", code: "required" },
  ], "a text band and a missing band");
  expectProblems("risk-scale", { ...draft("risk-scale"), bands: { lowMax: 4, moderateMax: 9, highMax: 16, criticalMax: 25 } }, [{ path: "bands.criticalMax", code: "not-allowed" }], "an unknown band key");
  accepted("risk-scale", scaleWithBands(4, 9, 16), "bands 4, 9, 16");
});

test("bandForScore follows the bands and, at the defaults, the built deriveRating", () => {
  assert.equal(bandForScore(10, { lowMax: 9, moderateMax: 12, highMax: 16 }), "Moderate");
  assert.equal(bandForScore(13, { lowMax: 9, moderateMax: 12, highMax: 16 }), "High");
  assert.equal(bandForScore(20, { lowMax: 9, moderateMax: 12, highMax: 16 }), "Critical");
  assert.equal(bandForScore(9, { lowMax: 9, moderateMax: 12, highMax: 16 }), "Low");
  const defaults = defaultSettingValue("risk-scale").bands;
  for (const likelihood of LIKELIHOODS) {
    for (const consequence of CONSEQUENCES) {
      const product = likelihoodScore(likelihood) * consequenceScore(consequence);
      assert.equal(bandForScore(product, defaults), deriveRating(likelihood, consequence), `${likelihood} x ${consequence} = ${product}`);
    }
  }
});

test("the scale's descriptions are each required, 1 to 300 characters after trimming, and closed", () => {
  const empty = draft("risk-scale");
  (empty.consequenceDescriptions as Record<string, Json>).Minor.financial = "   ";
  expectProblems("risk-scale", empty, [{ path: "consequenceDescriptions.Minor.financial", code: "required" }], "an empty consequence description");
  const long = draft("risk-scale");
  (long.likelihoodDescriptions as Json).Rare = "x".repeat(301);
  expectProblems("risk-scale", long, [{ path: "likelihoodDescriptions.Rare", code: "too-long" }], "301 characters");
  const exact = draft("risk-scale");
  (exact.likelihoodDescriptions as Json)["Almost certain"] = ` ${"y".repeat(300)} `;
  const parsed = accepted("risk-scale", exact, "300 characters after trimming") as { likelihoodDescriptions: Record<string, string> };
  assert.equal(parsed.likelihoodDescriptions["Almost certain"], "y".repeat(300));
  const missing = draft("risk-scale");
  delete (missing.consequenceDescriptions as Record<string, Json>).Severe.safety;
  delete (missing.likelihoodDescriptions as Json).Likely;
  expectProblems("risk-scale", missing, [
    { path: "likelihoodDescriptions.Likely", code: "required" },
    { path: "consequenceDescriptions.Severe.safety", code: "required" },
  ], "missing descriptions");
  const extra = draft("risk-scale");
  (extra.consequenceDescriptions as Record<string, Json>).Major.environment = "Harm to the environment.";
  (extra.likelihoodDescriptions as Json).Never = "Does not occur.";
  expectProblems("risk-scale", extra, [
    { path: "likelihoodDescriptions.Never", code: "not-allowed" },
    { path: "consequenceDescriptions.Major.environment", code: "not-allowed" },
  ], "unknown description keys");
  const notText = draft("risk-scale");
  (notText.consequenceDescriptions as Record<string, Json>).Moderate.privacy = 7;
  expectProblems("risk-scale", notText, [{ path: "consequenceDescriptions.Moderate.privacy", code: "required" }], "a non-text description");
  const changed = draft("risk-scale");
  (changed.consequenceDescriptions as Record<string, Json>).Minor.financial = "A new text.";
  (changed.bands as Json).moderateMax = 10;
  const after = accepted("risk-scale", changed) as RiskScaleSettingValue;
  assert.deepEqual(settingFieldChanges("risk-scale", defaultSettingValue("risk-scale"), after), [
    { field: "bands.moderateMax", before: 9, after: 10 },
    { field: "consequenceDescriptions.Minor.financial", before: RISK_SCALE_DESCRIPTIONS.consequence.Minor.financial, after: "A new text." },
  ]);
});

test("review policy, AI data policy and record retention are closed", () => {
  for (const threshold of REVIEW_POLICY_THRESHOLDS) accepted("review-policy", { schemaVersion: 1, peerApproval: threshold }, threshold);
  accepted("review-policy", { schemaVersion: 1, peerApproval: "off" }, "off");
  expectProblems("review-policy", { schemaVersion: 1, peerApproval: "never" }, [{ path: "peerApproval", code: "not-allowed" }], "never");
  expectProblems("review-policy", { schemaVersion: 1 }, [{ path: "peerApproval", code: "required" }], "no threshold");

  for (const ceiling of [null, ...DATA_CLASSIFICATIONS]) {
    for (const unclassifiedDefault of ["Internal", "Restricted", "Critical Infrastructure Sensitive"]) {
      accepted("ai-data-policy", { schemaVersion: 1, ceiling, unclassifiedDefault }, `${String(ceiling)}/${unclassifiedDefault}`);
    }
  }
  expectProblems("ai-data-policy", { schemaVersion: 1, ceiling: "Restricted", unclassifiedDefault: "Public" }, [{ path: "unclassifiedDefault", code: "not-allowed" }], "Public is never the unclassified default");
  expectProblems("ai-data-policy", { schemaVersion: 1, ceiling: "Secret", unclassifiedDefault: "Internal" }, [{ path: "ceiling", code: "not-allowed" }], "an unknown ceiling");
  expectProblems("ai-data-policy", { schemaVersion: 1, unclassifiedDefault: "Internal" }, [{ path: "ceiling", code: "required" }], "no ceiling key");

  accepted("record-retention", { schemaVersion: 1, years: 7 }, "7 years");
  accepted("record-retention", { schemaVersion: 1, years: 1 }, "1 year");
  accepted("record-retention", { schemaVersion: 1, years: 99 }, "99 years");
  expectProblems("record-retention", { schemaVersion: 1, years: 0 }, [{ path: "years", code: "out-of-range" }], "0 years");
  expectProblems("record-retention", { schemaVersion: 1, years: 100 }, [{ path: "years", code: "out-of-range" }], "100 years");
  expectProblems("record-retention", { schemaVersion: 1, years: 7.5 }, [{ path: "years", code: "not-integer" }], "7.5 years");
  assert.deepEqual(settingFieldChanges("record-retention", { schemaVersion: 1, years: 7 }, { schemaVersion: 1, years: 10 }), [{ field: "years", before: 7, after: 10 }]);
  assert.deepEqual(settingFieldChanges("ai-data-policy", defaultSettingValue("ai-data-policy"), { schemaVersion: 1, ceiling: "Restricted", unclassifiedDefault: "Restricted" }), [
    { field: "ceiling", before: null, after: "Restricted" },
    { field: "unclassifiedDefault", before: "Internal", after: "Restricted" },
  ]);
});

test("every envelope refuses an unknown top-level key, another schema version and a non-object", () => {
  for (const key of CONFIGURATION_SETTING_KEYS) {
    expectProblems(key, { ...draft(key), extra: true }, [{ path: "extra", code: "not-allowed" }], `${key}: an unknown key`);
    expectProblems(key, { ...draft(key), schemaVersion: 2 }, [{ path: "schemaVersion", code: "not-allowed" }], `${key}: schemaVersion 2`);
    const noVersion = draft(key);
    delete noVersion.schemaVersion;
    expectProblems(key, noVersion, [{ path: "schemaVersion", code: "required" }], `${key}: no schemaVersion`);
    for (const input of [null, undefined, "value", 7, [draft(key)]]) {
      expectProblems(key, input, [{ path: "", code: "required" }], `${key}: ${JSON.stringify(input) ?? "undefined"}`);
    }
  }
  assert.throws(() => parseSettingValue("risk-scales" as ConfigurationSettingKey, {}), RangeError);
  assert.throws(() => defaultSettingValue("risk-scales" as ConfigurationSettingKey), RangeError);
});

test("the round criteria snapshot parses closed, fails closed and compares values only", () => {
  assert.deepEqual(DEFAULT_ROUND_CRITERIA, {
    schemaVersion: 1,
    takenAt: "1970-01-01T00:00:00.000Z",
    scale: { version: 0, bands: defaultSettingValue("risk-scale").bands },
    appetite: { version: 0, bands: defaultSettingValue("risk-appetite").bands },
    reviewPolicy: { version: 0, peerApproval: "critical" },
  });
  assert.deepEqual(parseRoundCriteria(copy(DEFAULT_ROUND_CRITERIA)), DEFAULT_ROUND_CRITERIA);

  const appetite = draft("risk-appetite");
  appetiteBands(appetite).High.reviewIntervalMonths = 3;
  const appetiteValue = accepted("risk-appetite", appetite) as RiskAppetiteSettingValue;
  const built = buildRoundCriteria({
    scale: { version: 2, value: defaultSettingValue("risk-scale") },
    appetite: { version: 5, value: appetiteValue },
    reviewPolicy: { version: 1, value: { schemaVersion: 1, peerApproval: "high" } },
    takenAt: "2026-12-06T10:15:00.000Z",
  });
  assert.deepEqual(built, {
    schemaVersion: 1,
    takenAt: "2026-12-06T10:15:00.000Z",
    scale: { version: 2, bands: { lowMax: 4, moderateMax: 9, highMax: 16 } },
    appetite: { version: 5, bands: appetiteValue.bands },
    reviewPolicy: { version: 1, peerApproval: "high" },
  });
  assert.equal("likelihoodDescriptions" in built.scale, false, "the snapshot omits the descriptions");
  assert.deepEqual(parseRoundCriteria(JSON.parse(JSON.stringify(built))), built);

  const refused: Array<[string, unknown]> = [
    ["an extra key", { ...copy(built), extra: 1 }],
    ["schemaVersion 2", { ...copy(built), schemaVersion: 2 }],
    ["no takenAt", { ...copy(built), takenAt: undefined }],
    ["a takenAt that is no instant", { ...copy(built), takenAt: "yesterday" }],
    ["a negative version", { ...copy(built), scale: { ...copy(built.scale), version: -1 } }],
    ["a fractional version", { ...copy(built), appetite: { ...copy(built.appetite), version: 1.5 } }],
    ["an extra key in the scale", { ...copy(built), scale: { ...copy(built.scale), likelihoodDescriptions: {} } }],
    ["an invalid band", { ...copy(built), scale: { version: 2, bands: { lowMax: 4, moderateMax: 9, highMax: 25 } } }],
    ["an invalid appetite", { ...copy(built), appetite: { version: 5, bands: { ...copy(built.appetite.bands), Critical: { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 3 } } } }],
    ["a stored derived flag", { ...copy(built), appetite: { version: 5, bands: { ...copy(built.appetite.bands), Low: { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12, exception: false } } } }],
    ["an unknown peer approval", { ...copy(built), reviewPolicy: { version: 1, peerApproval: "never" } }],
    ["null", null],
    ["text", "{}"],
  ];
  for (const [name, input] of refused) assert.throws(() => parseRoundCriteria(input), RoundCriteriaError, name);

  const sameValuesWithVersion3 = {
    ...copy(DEFAULT_ROUND_CRITERIA),
    takenAt: "2026-12-06T10:15:00.000Z",
    scale: { ...copy(DEFAULT_ROUND_CRITERIA.scale), version: 3 },
    appetite: { ...copy(DEFAULT_ROUND_CRITERIA.appetite), version: 3 },
    reviewPolicy: { ...copy(DEFAULT_ROUND_CRITERIA.reviewPolicy), version: 3 },
  };
  assert.equal(criteriaDiffer(DEFAULT_ROUND_CRITERIA, sameValuesWithVersion3), false);
  const highAtThree = copy(sameValuesWithVersion3);
  highAtThree.appetite.bands.High.reviewIntervalMonths = 3;
  assert.equal(criteriaDiffer(DEFAULT_ROUND_CRITERIA, highAtThree), true);
  const otherBands = copy(sameValuesWithVersion3);
  otherBands.scale.bands.moderateMax = 10;
  assert.equal(criteriaDiffer(DEFAULT_ROUND_CRITERIA, otherBands), true);
  const otherPolicy = copy(sameValuesWithVersion3);
  otherPolicy.reviewPolicy.peerApproval = "all";
  assert.equal(criteriaDiffer(DEFAULT_ROUND_CRITERIA, otherPolicy), true);
});

test("every problem code of 22-01's list is observed at least once", () => {
  assert.deepEqual([...observedCodes].sort(), [...SETTING_PROBLEM_CODES].sort());
});
