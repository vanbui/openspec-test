import type { ContestPointStatus } from "./contest-point-status";

/*
 * Phase 17.2 (D-12; 17.1 D-19 and D-41; docs/contract-gaps/phase-17.2-contest-points.md "Sending Back and Readiness"):
 * the one readiness predicate, "no contest point of the assessment is open". Submission readiness
 * (`contestPointsAnswered`), Mark reviewed (the same projection) and release-and-close readiness
 * (`noContestPointOpen`) all read it; 17.2-06 calls it from acceptance/readiness.ts. An answered point that was not
 * resolved never blocks, and the points of a recalled or returned round count like any other, because the predicate
 * reads only the status. The module is pure and imports nothing from Strapi.
 */

export type ContestPointReadinessFacts = Readonly<{
  number: number;
  status: ContestPointStatus;
  /** The round that raised the point. Never read: an open point of any round, a returned one's included, blocks. */
  roundNumber?: number | null;
}>;

/** Whether any point of the assessment is open, whichever round raised it. */
export function hasOpenContestPoint(points: readonly ContestPointReadinessFacts[]): boolean {
  return points.some((point) => point.status === "open");
}

export type OpenContestPointItem = { number: number; targetLabel: string };

/**
 * The outstanding item's `contestPoints`: each open point by number, ascending, with its target label as stored in
 * its snapshot (`labels`, by point number). Every point stores its label, so a missing one is a caller error.
 */
export function openContestPointItems(points: readonly ContestPointReadinessFacts[], labels: Readonly<Record<number, string>>): OpenContestPointItem[] {
  return points
    .filter((point) => point.status === "open")
    .map((point) => {
      const targetLabel = labels[point.number];
      if (typeof targetLabel !== "string" || targetLabel.length === 0) throw new RangeError(`Contest point ${point.number} has no target label.`);
      return { number: point.number, targetLabel };
    })
    .sort((left, right) => left.number - right.number);
}
