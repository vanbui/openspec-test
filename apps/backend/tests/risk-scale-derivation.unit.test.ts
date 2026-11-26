import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  OVERRIDE_REASON_MAX_LENGTH,
  RATING_FIELDS,
  RATING_STAGES,
  ratingsFollowScale,
  readScaleValue,
  resolveRatingWrite,
  type RatingStage,
} from "../src/csrm/risk-scale";

/*
 * Phase 18 (D-20 to D-22; docs/contract-gaps/phase-18-risk-scales-and-rating-override.md): the one reading of a stored
 * scale value, and the one rule every write path applies to a stage's likelihood, consequence, rating and override
 * reason. The cases live in the parity fixture's `derivations`, which the web's mirror (18-12) reproduces exactly; the
 * 25 cells there are 12-02's hand-written grid, never recomputed from the module under test.
 */

type Derivation = {
  name: string;
  stage: RatingStage;
  current: Record<string, unknown>;
  incoming: Record<string, unknown>;
  expected: { ok: true; write: Record<string, unknown>; overrideCleared: string | null } | { ok: false; field: string; reason: string };
};

const FIXTURE = path.resolve(__dirname, "../../../tests/fixtures/risk-table-parity.json");
const fixture = JSON.parse(readFileSync(FIXTURE, "utf8")) as { schemaVersion: number; derivations: Derivation[] };

test("the parity fixture holds all 25 cells and the override rules", () => {
  assert.equal(fixture.schemaVersion, 1);
  assert.ok(fixture.derivations.length >= 35, `only ${fixture.derivations.length} derivations`);
  const cells = fixture.derivations.filter((entry) => entry.name.startsWith("cell "));
  assert.equal(cells.length, 25);
  assert.equal(new Set(fixture.derivations.map((entry) => entry.name)).size, fixture.derivations.length, "DUPLICATE_CASE_NAME");
});

for (const entry of fixture.derivations) {
  test(`resolveRatingWrite: ${entry.name}`, () => {
    const result = resolveRatingWrite({ stage: entry.stage, current: entry.current, incoming: entry.incoming });
    assert.deepEqual(result, entry.expected);
  });
}

test("the stages and their fields are pinned", () => {
  assert.deepEqual(RATING_STAGES, ["inherent", "residual"]);
  assert.deepEqual(RATING_FIELDS, {
    inherent: {
      likelihood: "inherentLikelihood",
      consequence: "highestInherentConsequence",
      rating: "inherentRating",
      overrideReason: "inherentRatingOverrideReason",
    },
    residual: {
      likelihood: "residualLikelihood",
      consequence: "highestResidualConsequence",
      rating: "residualRating",
      overrideReason: "residualRatingOverrideReason",
    },
  });
  assert.equal(OVERRIDE_REASON_MAX_LENGTH, 500);
  assert.ok(Object.isFrozen(RATING_FIELDS));
  assert.ok(Object.isFrozen(RATING_FIELDS.inherent));
});

test("readScaleValue reads a stored value on the scale after trimming and case-folding", () => {
  assert.deepEqual(readScaleValue("likelihood", " likely "), { state: "on-scale", label: "Likely", score: 4 });
  assert.deepEqual(readScaleValue("likelihood", "ALMOST CERTAIN"), { state: "on-scale", label: "Almost certain", score: 5 });
  assert.deepEqual(readScaleValue("consequence", "Severe"), { state: "on-scale", label: "Severe", score: 5 });
  assert.deepEqual(readScaleValue("consequence", "insignificant"), { state: "on-scale", label: "Insignificant", score: 1 });
  assert.deepEqual(readScaleValue("rating", "critical"), { state: "on-scale", label: "Critical", score: 4 });
  assert.deepEqual(readScaleValue("rating", "Low"), { state: "on-scale", label: "Low", score: 1 });
  assert.deepEqual(readScaleValue("rating", "Moderate"), { state: "on-scale", label: "Moderate", score: 2 });
});

test("readScaleValue reads anything else verbatim as not on the scale, and nothing as empty", () => {
  assert.deepEqual(readScaleValue("consequence", "Low"), { state: "off-scale", raw: "Low" });
  assert.deepEqual(readScaleValue("likelihood", " Medium "), { state: "off-scale", raw: " Medium " });
  assert.deepEqual(readScaleValue("likelihood", "4"), { state: "off-scale", raw: "4" });
  assert.deepEqual(readScaleValue("rating", "Extreme"), { state: "off-scale", raw: "Extreme" });
  assert.deepEqual(readScaleValue("rating", 3), { state: "off-scale", raw: "3" });
  for (const empty of [null, undefined, "", "   "]) {
    assert.deepEqual(readScaleValue("likelihood", empty), { state: "empty" }, JSON.stringify(empty));
  }
});

test("ratingsFollowScale: a stage on the scale with the derived rating or a recorded override follows it", () => {
  const result = ratingsFollowScale({
    inherentLikelihood: "Possible",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    residualLikelihood: "possible",
    highestResidualConsequence: "Minor",
    residualRating: "High",
    residualRatingOverrideReason: "Board advice",
  });
  assert.deepEqual(result, {
    follows: true,
    stages: [
      { stage: "inherent", offScale: [], overriddenWithoutReason: false, derivable: true, derived: "High" },
      { stage: "residual", offScale: [], overriddenWithoutReason: false, derivable: true, derived: "Moderate" },
    ],
  });
});

test("ratingsFollowScale: an off-scale value or an unexplained departure is outstanding", () => {
  const result = ratingsFollowScale({
    inherentLikelihood: "Medium",
    highestInherentConsequence: "Major",
    inherentRating: "Extreme",
    residualLikelihood: "Rare",
    highestResidualConsequence: "Minor",
    residualRating: "Critical",
    residualRatingOverrideReason: "   ",
  });
  assert.deepEqual(result, {
    follows: false,
    stages: [
      { stage: "inherent", offScale: ["inherentLikelihood", "inherentRating"], overriddenWithoutReason: false, derivable: false, derived: null },
      { stage: "residual", offScale: [], overriddenWithoutReason: true, derivable: true, derived: "Low" },
    ],
  });
});

test("ratingsFollowScale: empty stages are not outstanding here (17.1's own readiness keys ask for the values)", () => {
  assert.deepEqual(ratingsFollowScale({}), {
    follows: true,
    stages: [
      { stage: "inherent", offScale: [], overriddenWithoutReason: false, derivable: false, derived: null },
      { stage: "residual", offScale: [], overriddenWithoutReason: false, derivable: false, derived: null },
    ],
  });
});

test("the scale module stays pure", () => {
  const source = readFileSync(path.resolve(__dirname, "../../../src/csrm/risk-scale.ts"), "utf8");
  assert.doesNotMatch(source, /from\s+["']@strapi/);
  assert.doesNotMatch(source, /from\s+["'][^"']*\/api\//);
});
