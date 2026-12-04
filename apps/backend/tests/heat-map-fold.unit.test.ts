import assert from "node:assert/strict";
import test from "node:test";

import { HEAT_MAP_SIDES, NOT_ON_SCALE, foldHeatMap, scalePosition } from "../src/csrm/insights/heat-map-fold";
import type { HeatMapRow } from "../src/csrm/insights/heat-map-fold";
import { CONSEQUENCES, LIKELIHOODS, deriveRating } from "../src/csrm/risk-scale";

/**
 * X-69's case list (F-W2): the stored values the one on-the-scale rule is proven over. The register's `not-on-scale`
 * position filter (21-12) reuses this list and must read each value the same way.
 */
const X69_CASES: ReadonlyArray<[unknown, string]> = [
  [null, NOT_ON_SCALE],
  ["", NOT_ON_SCALE],
  ["   ", NOT_ON_SCALE],
  ["Likely", "Likely"],
  [" likely ", "Likely"],
  ["LIKELY", "Likely"],
  ["Probable", NOT_ON_SCALE],
];

function risk(overrides: Partial<HeatMapRow> = {}): HeatMapRow {
  return {
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    residualLikelihood: "Unlikely",
    highestResidualConsequence: "Minor",
    withdrawnAt: null,
    ...overrides,
  };
}

const cell = (side: ReturnType<typeof foldHeatMap>["inherent"], likelihood: string, consequence: string) => {
  const found = side.cells.find((entry) => entry.likelihood === likelihood && entry.consequence === consequence);
  if (!found) throw new Error(`${likelihood} × ${consequence} is missing`);
  return found;
};

test("X-69's one rule: a position is on the scale only when it reads on-scale (F-W2)", () => {
  assert.equal(NOT_ON_SCALE, "not-on-scale");
  assert.deepEqual(X69_CASES.map(([stored]) => scalePosition("likelihood", stored)), [NOT_ON_SCALE, NOT_ON_SCALE, NOT_ON_SCALE, "Likely", "Likely", "Likely", NOT_ON_SCALE]);
  for (const [stored, position] of X69_CASES) assert.equal(scalePosition("likelihood", stored), position, JSON.stringify(stored));
  assert.equal(scalePosition("likelihood", undefined), NOT_ON_SCALE);
  assert.equal(scalePosition("consequence", " major "), "Major");
  assert.equal(scalePosition("consequence", "Catastrophic"), NOT_ON_SCALE);
  assert.equal(scalePosition("consequence", null), NOT_ON_SCALE);
  assert.equal(scalePosition("consequence", "Likely"), NOT_ON_SCALE, "a label of the other axis is off this one");
  for (const label of LIKELIHOODS) assert.equal(scalePosition("likelihood", label), label);
  for (const label of CONSEQUENCES) assert.equal(scalePosition("consequence", label), label);
});

test("each side is a 5 × 5 grid with every cell present and its band from deriveRating", () => {
  const heatMap = foldHeatMap([]);
  assert.deepEqual([...HEAT_MAP_SIDES], ["inherent", "residual"]);
  assert.ok(Object.isFrozen(HEAT_MAP_SIDES));
  for (const side of HEAT_MAP_SIDES) {
    assert.equal(heatMap[side].cells.length, 25);
    assert.deepEqual(
      heatMap[side].cells.map(({ likelihood, consequence }) => `${likelihood} × ${consequence}`),
      LIKELIHOODS.flatMap((likelihood) => CONSEQUENCES.map((consequence) => `${likelihood} × ${consequence}`)),
    );
    for (const entry of heatMap[side].cells) {
      assert.equal(entry.band, deriveRating(entry.likelihood, entry.consequence));
      assert.equal(entry.count, 0);
    }
    assert.deepEqual(heatMap[side].offScale, { likelihood: 0, consequence: 0, total: 0 });
  }
});

test("a risk counts in its cell on each side; a withdrawn risk never counts", () => {
  const heatMap = foldHeatMap([
    risk(),
    risk({ inherentLikelihood: " likely ", highestInherentConsequence: "MAJOR" }),
    risk({ withdrawnAt: "2026-11-01T09:00:00.000Z", inherentLikelihood: null }),
    risk({ withdrawnAt: new Date("2026-11-01T09:00:00.000Z") }),
  ]);
  const likelyMajor = cell(heatMap.inherent, "Likely", "Major");
  assert.equal(likelyMajor.count, 2, "a case-variant on-scale value counts in its cell");
  assert.equal(likelyMajor.band, deriveRating("Likely", "Major"));
  assert.equal(likelyMajor.band, "High");
  assert.equal(cell(heatMap.residual, "Unlikely", "Minor").count, 2);
  assert.equal(heatMap.inherent.cells.reduce((sum, entry) => sum + entry.count, 0), 2);
  assert.deepEqual(heatMap.inherent.offScale, { likelihood: 0, consequence: 0, total: 0 }, "a withdrawn risk is not off the scale either");
});

test("a missing position and an off-scale position count in the axis's offScale exactly alike", () => {
  const missing = foldHeatMap([risk({ inherentLikelihood: null })]);
  const blank = foldHeatMap([risk({ inherentLikelihood: "   " })]);
  const offScale = foldHeatMap([risk({ inherentLikelihood: "Probable" })]);
  for (const heatMap of [missing, blank, offScale]) {
    assert.deepEqual(heatMap.inherent.offScale, { likelihood: 1, consequence: 0, total: 1 });
    assert.equal(heatMap.inherent.cells.reduce((sum, entry) => sum + entry.count, 0), 0);
    assert.equal(cell(heatMap.residual, "Unlikely", "Minor").count, 1, "the other side is read on its own");
  }
  assert.deepEqual(missing, offScale);
  const consequence = foldHeatMap([risk({ highestResidualConsequence: undefined }), risk({ highestResidualConsequence: "Catastrophic" })]);
  assert.deepEqual(consequence.residual.offScale, { likelihood: 0, consequence: 2, total: 2 });
});

test("a risk not on the scale on both axes adds one to total", () => {
  const heatMap = foldHeatMap([
    risk({ residualLikelihood: null, highestResidualConsequence: "Unknown" }),
    risk({ residualLikelihood: "Probable" }),
    risk(),
  ]);
  assert.deepEqual(heatMap.residual.offScale, { likelihood: 2, consequence: 1, total: 2 });
  assert.equal(cell(heatMap.residual, "Unlikely", "Minor").count, 1);
  assert.equal(cell(heatMap.inherent, "Likely", "Major").count, 3);
});
