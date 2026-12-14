/** Writing scores as "n out of m" with the achieved tier's own description (STU-14, P15-P2-03). Presentation only. */
export type RubricCriterion = { documentId?: string; name?: string; tiers?: { points?: number; description?: string }[] };
export type RubricSelection = { criterionId: string; points: number };
export type RubricLine = { criterionId: string; label: string; points: number; maximum?: number; description?: string };

const wholePoints = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** The highest authored tier, including 0, or undefined when the tiers can't prove one (missing, invalid or repeated points). */
export function criterionMaximum(criterion: RubricCriterion | undefined): number | undefined {
  const points = criterion?.tiers?.map(tier => tier.points);
  if (!points?.length || !points.every(wholePoints) || new Set(points).size !== points.length) return undefined;
  return Math.max(...points);
}

/** The total available marks, or undefined when any criterion is invalid or the criteria repeat. */
export function rubricMaximum(criteria: RubricCriterion[] | undefined): number | undefined {
  if (!criteria?.length || criteria.some(criterion => !criterion.documentId)
    || new Set(criteria.map(criterion => criterion.documentId)).size !== criteria.length) return undefined;
  let total = 0;
  for (const criterion of criteria) {
    const maximum = criterionMaximum(criterion);
    if (maximum === undefined) return undefined;
    total += maximum;
  }
  return Number.isSafeInteger(total) ? total : undefined;
}

/** One line per selected criterion; a value the rubric can't prove is left undefined, never guessed. */
export function rubricLines(criteria: RubricCriterion[] | undefined, selections: readonly RubricSelection[] | null | undefined): RubricLine[] {
  return (selections ?? []).map((item, index) => {
    const position = criteria?.findIndex(criterion => criterion.documentId === item.criterionId) ?? -1;
    const criterion = position >= 0 ? criteria![position] : undefined;
    const maximum = criterionMaximum(criterion);
    const matches = criterion?.tiers?.filter(tier => tier.points === item.points) ?? [];
    const description = maximum !== undefined && matches.length === 1 ? matches[0].description?.trim() || undefined : undefined;
    return {
      criterionId: item.criterionId, label: criterion?.name?.trim() || `Criterion ${(position >= 0 ? position : index) + 1}`, points: item.points,
      ...(maximum !== undefined && wholePoints(item.points) && item.points <= maximum && matches.length === 1 ? { maximum } : {}),
      ...(description ? { description } : {}),
    };
  });
}

export const outOf = (points: number | null | undefined, maximum: number | undefined): string | undefined =>
  wholePoints(points) && maximum !== undefined && points <= maximum ? `${points} out of ${maximum}` : undefined;
