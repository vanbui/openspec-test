/*
 * The risk matrix's counts (Phase 21 D-15, D-16; X-69; F-W2, F-W17).
 *
 * Every stored likelihood and consequence is read through `scalePosition`, the one on-the-scale rule: a position is on
 * the scale only when Phase 18's reader (`readScaleValue`, through `scaleLabel`) reads it `on-scale`, trimming and
 * case-folding first, and only spaces are trimmed, as the register's SQL TRIM trims them (LW-04). An empty value (null, undefined, blank) and an off-scale value both read `not-on-scale`, so
 * "not on the scale" means missing or off the scale everywhere: here and in the register's `not-on-scale` position
 * filter, which reads positions the same way (21-12).
 *
 * Per side (inherent, residual), each of the 25 cells is present with its band from `deriveRating` and its count; a
 * position not on the scale counts in that axis's `offScale`, and a risk not on the scale on either axis counts once
 * in `total`. A withdrawn risk never counts. The labels come from `risk-scale.ts` (`LIKELIHOODS`, `CONSEQUENCES`),
 * never from a literal here.
 *
 * The module is pure: it imports no zod, no Strapi and no database client.
 */
import { isActiveRisk } from "../active-risk";
import { CONSEQUENCES, LIKELIHOODS, deriveRating, scaleLabel } from "../risk-scale";
import type { Consequence, Likelihood, RiskRating } from "../risk-scale";

export const HEAT_MAP_SIDES = Object.freeze(["inherent", "residual"] as const);
export type HeatMapSide = (typeof HEAT_MAP_SIDES)[number];

/** The position of a stored value that is missing or off the scale (X-69). */
export const NOT_ON_SCALE = "not-on-scale" as const;
export type NotOnScale = typeof NOT_ON_SCALE;

/** One risk's stored positions as the register's read returns them. */
export type HeatMapRow = {
  inherentLikelihood: unknown;
  highestInherentConsequence: unknown;
  residualLikelihood: unknown;
  highestResidualConsequence: unknown;
  withdrawnAt: unknown;
};
export type HeatMapCell = { likelihood: Likelihood; consequence: Consequence; band: RiskRating; count: number };
export type HeatMapOffScale = { likelihood: number; consequence: number; total: number };
export type HeatMapSideCounts = { cells: HeatMapCell[]; offScale: HeatMapOffScale };
export type HeatMapCounts = Record<HeatMapSide, HeatMapSideCounts>;

/** The one on-the-scale rule: the scale label when the stored value reads on the scale, else `not-on-scale`. */
export function scalePosition(kind: "likelihood", stored: unknown): Likelihood | NotOnScale;
export function scalePosition(kind: "consequence", stored: unknown): Consequence | NotOnScale;
export function scalePosition(kind: "likelihood" | "consequence", stored: unknown): Likelihood | Consequence | NotOnScale;
export function scalePosition(kind: "likelihood" | "consequence", stored: unknown): Likelihood | Consequence | NotOnScale {
  // Phase 21 code review LW-04 (D-26): the register's position filter trims spaces only (SQL TRIM), so a value with any
  // other whitespace at an edge (a tab, a line break, a no-break space) is off the scale here too, and each cell and each
  // not-on-scale figure equals its list.
  if (typeof stored === "string" && stored.replace(/^ +| +$/g, "") !== stored.trim()) return NOT_ON_SCALE;
  const label = kind === "likelihood" ? scaleLabel("likelihood", stored) : scaleLabel("consequence", stored);
  return label ?? NOT_ON_SCALE;
}

const SIDE_FIELDS: Readonly<Record<HeatMapSide, { likelihood: keyof HeatMapRow; consequence: keyof HeatMapRow }>> = Object.freeze({
  inherent: { likelihood: "inherentLikelihood", consequence: "highestInherentConsequence" },
  residual: { likelihood: "residualLikelihood", consequence: "highestResidualConsequence" },
});

const cellKey = (likelihood: string, consequence: string) => `${likelihood}\u0000${consequence}`;

function foldSide(rows: readonly HeatMapRow[], side: HeatMapSide): HeatMapSideCounts {
  const counts = new Map<string, number>();
  const offScale: HeatMapOffScale = { likelihood: 0, consequence: 0, total: 0 };
  const fields = SIDE_FIELDS[side];
  for (const row of rows) {
    const likelihood = scalePosition("likelihood", row[fields.likelihood]);
    const consequence = scalePosition("consequence", row[fields.consequence]);
    if (likelihood === NOT_ON_SCALE || consequence === NOT_ON_SCALE) {
      if (likelihood === NOT_ON_SCALE) offScale.likelihood += 1;
      if (consequence === NOT_ON_SCALE) offScale.consequence += 1;
      offScale.total += 1;
      continue;
    }
    const key = cellKey(likelihood, consequence);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const cells = LIKELIHOODS.flatMap((likelihood) => CONSEQUENCES.map((consequence) => ({
    likelihood,
    consequence,
    band: deriveRating(likelihood, consequence),
    count: counts.get(cellKey(likelihood, consequence)) ?? 0,
  })));
  return { cells, offScale };
}

/** The inherent and residual matrices of the active (not withdrawn) risks among `rows`. */
export function foldHeatMap(rows: readonly HeatMapRow[]): HeatMapCounts {
  const active = rows.filter((row) => isActiveRisk(row));
  return { inherent: foldSide(active, "inherent"), residual: foldSide(active, "residual") };
}
