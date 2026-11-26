/*
 * The risk table's rating rules on the served scale (18-UI-SPEC §4; D-20, D-21, D-22; X-57). The web derives, converts
 * and labels ratings only from the analyst detail's `riskScale`, so this module holds no scale label of its own. It
 * mirrors Strapi's `apps/backend/src/csrm/risk-scale.ts` (18-02: `readScaleValue`, `resolveRatingWrite` and
 * `ratingsFollowScale`), and `risk-scale-parity.test.ts` proves it against the shared fixture
 * `apps/backend/tests/fixtures/risk-table-parity.json`. Strapi re-validates every save. Pure and zod-free (08-13).
 */

/** The served scale as these rules read it (RiskScale: the levels' labels and scores, the bands, the descriptions). */
export type ServedScale = {
  readonly likelihoods: readonly { readonly label: string; readonly score: number; readonly description?: string }[];
  readonly consequences: readonly { readonly label: string; readonly score: number; readonly descriptions?: Readonly<Record<string, string>> }[];
  readonly bands: readonly { readonly rating: string; readonly minScore: number; readonly maxScore: number }[];
};

export type RatingStage = 'inherent' | 'residual';
export type ScaleKind = 'likelihood' | 'consequence' | 'rating';

export type RatingStageFields = { readonly likelihood: string; readonly consequence: string; readonly rating: string; readonly overrideReason: string };

/** Each stage's four stored fields, in Strapi's RATING_FIELDS. */
export const RATING_STAGE_FIELDS: Readonly<Record<RatingStage, RatingStageFields>> = Object.freeze({
  inherent: Object.freeze({ likelihood: 'inherentLikelihood', consequence: 'highestInherentConsequence', rating: 'inherentRating', overrideReason: 'inherentRatingOverrideReason' }),
  residual: Object.freeze({ likelihood: 'residualLikelihood', consequence: 'highestResidualConsequence', rating: 'residualRating', overrideReason: 'residualRatingOverrideReason' }),
});

export const RATING_STAGES: readonly RatingStage[] = Object.freeze(['inherent', 'residual']);

/** The stage and the kind of a stage's field, or null for a field outside the two stages. */
export function stageFieldOf(field: string): { stage: RatingStage; kind: ScaleKind | 'overrideReason' } | null {
  for (const stage of RATING_STAGES) {
    const fields = RATING_STAGE_FIELDS[stage];
    if (field === fields.likelihood) return { stage, kind: 'likelihood' };
    if (field === fields.consequence) return { stage, kind: 'consequence' };
    if (field === fields.rating) return { stage, kind: 'rating' };
    if (field === fields.overrideReason) return { stage, kind: 'overrideReason' };
  }
  return null;
}

/** An override reason's bound after trimming (Phase 16's reason rule, 1 to 500 characters). */
export const OVERRIDE_REASON_MAX_LENGTH = 500;

/** A kind's levels in the served order: the likelihoods, the consequences, or the bands' ratings (scored 1 to 4). */
function levelsOf(scale: ServedScale, kind: ScaleKind): readonly { label: string; score: number }[] {
  if (kind === 'likelihood') return scale.likelihoods;
  if (kind === 'consequence') return scale.consequences;
  return scale.bands.map((band, index) => ({ label: band.rating, score: index + 1 }));
}

export type ScaleReading =
  | { readonly state: 'empty' }
  | { readonly state: 'on-scale'; readonly label: string; readonly score: number }
  | { readonly state: 'off-scale'; readonly raw: string };

/**
 * A stored value read against the served scale (D-21; Strapi's readScaleValue): its label when it equals one after
 * trimming and case-folding, empty for nothing or blank text, and anything else verbatim as not on the scale.
 */
export function readServedScale(scale: ServedScale, kind: ScaleKind, stored: unknown): ScaleReading {
  if (stored === null || stored === undefined) return { state: 'empty' };
  const raw = typeof stored === 'string' ? stored : String(stored);
  const folded = raw.trim().toLowerCase();
  if (folded === '') return { state: 'empty' };
  const level = levelsOf(scale, kind).find((entry) => entry.label.toLowerCase() === folded);
  return level ? { state: 'on-scale', label: level.label, score: level.score } : { state: 'off-scale', raw };
}

export type Derivation = { readonly likelihood: string; readonly consequence: string; readonly score: number; readonly rating: string };

/**
 * The served matrix's rating for a likelihood and a consequence (D-20): the band holding the product of their scores, or
 * null when either is empty or off the scale (or no band holds the product).
 */
export function deriveFromServedScale(scale: ServedScale | null | undefined, likelihood: unknown, consequence: unknown): Derivation | null {
  if (!scale) return null;
  const l = readServedScale(scale, 'likelihood', likelihood);
  const c = readServedScale(scale, 'consequence', consequence);
  if (l.state !== 'on-scale' || c.state !== 'on-scale') return null;
  const score = l.score * c.score;
  const band = scale.bands.find((entry) => score >= entry.minScore && score <= entry.maxScore);
  return band ? { likelihood: l.label, consequence: c.label, score, rating: band.rating } : null;
}

/**
 * What a typed likelihood or consequence means (§4.2): a level's label in any case or its score 1 to 5 converts to the
 * label; anything else is SCALE_VALUE_INVALID (`Choose a level from the scale.`). Empty text clears the cell.
 */
export function convertTypedLevel(scale: ServedScale, kind: 'likelihood' | 'consequence', text: string): { ok: true; value: string | null } | { ok: false; reason: 'SCALE_VALUE_INVALID' } {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  const levels = levelsOf(scale, kind);
  const byScore = /^[1-5]$/.test(trimmed) ? levels.find((level) => level.score === Number(trimmed)) : undefined;
  const byLabel = levels.find((level) => level.label.toLowerCase() === trimmed.toLowerCase());
  const level = byScore ?? byLabel;
  return level ? { ok: true, value: level.label } : { ok: false, reason: 'SCALE_VALUE_INVALID' };
}

/** A typed rating: one of the bands' ratings in any case, converted to its label, or null when it names none. */
export function convertTypedRating(scale: ServedScale, text: string): string | null {
  const folded = text.trim().toLowerCase();
  return scale.bands.find((band) => band.rating.toLowerCase() === folded)?.rating ?? null;
}

export type RatingEditRefusal = 'SCALE_VALUE_INVALID' | 'RATING_SCALE_VALUES_REQUIRED' | 'RATING_OVERRIDE_REASON_REQUIRED' | 'VALUE_TOO_LONG';

export type RatingEditResolution =
  | { readonly ok: true; readonly write: Readonly<Record<string, string | null>>; readonly overrideCleared: string | null }
  | { readonly ok: false; readonly field: string; readonly reason: RatingEditRefusal };

type Stored = string | null | { readonly other: unknown };

function storedValue(value: unknown): Stored {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return { other: value };
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function sameStored(left: Stored, right: Stored): boolean {
  if (typeof left === 'object' && left !== null) return typeof right === 'object' && right !== null && Object.is(left.other, right.other);
  return left === right;
}

const hasOwn = (record: Readonly<Record<string, unknown>>, key: string): boolean => Object.prototype.hasOwnProperty.call(record, key);

function onScaleLabel(scale: ServedScale, kind: ScaleKind, value: unknown): string | null {
  const reading = readServedScale(scale, kind, value);
  return reading.state === 'on-scale' ? reading.label : null;
}

function incomingScaleValue(scale: ServedScale, kind: ScaleKind, value: unknown): { valid: true; value: string | null } | { valid: false } {
  if (value === null || value === undefined) return { valid: true, value: null };
  if (typeof value !== 'string') return { valid: false };
  if (value.trim() === '') return { valid: true, value: null };
  return levelsOf(scale, kind).some((level) => level.label === value) ? { valid: true, value } : { valid: false };
}

/**
 * The rating rule for one stage's edit (D-20, D-22), mirroring Strapi's resolveRatingWrite step by step on the served
 * scale, so the change set and the cells' errors read as the save will: an unchanged field is not carried; a value off
 * the scale is SCALE_VALUE_INVALID on its field; with an input empty or off the scale a rating needs both scale values;
 * otherwise the derived rating stands unless a rating departing from it carries a reason of 1 to 500 characters, and a
 * changed input drops the stored reason and reports it.
 */
export function resolveRatingEdit(scale: ServedScale, stage: RatingStage, current: Readonly<Record<string, unknown>>, incoming: Readonly<Record<string, unknown>>): RatingEditResolution {
  const fields = RATING_STAGE_FIELDS[stage];
  const carried = (field: string) => hasOwn(incoming, field) && !sameStored(storedValue(incoming[field]), storedValue(current[field]));
  const carriesLikelihood = carried(fields.likelihood);
  const carriesConsequence = carried(fields.consequence);
  const carriesRating = carried(fields.rating);
  const carriesReason = carried(fields.overrideReason);

  const likelihoodIn = carriesLikelihood ? incomingScaleValue(scale, 'likelihood', incoming[fields.likelihood]) : null;
  if (likelihoodIn && !likelihoodIn.valid) return { ok: false, field: fields.likelihood, reason: 'SCALE_VALUE_INVALID' };
  const consequenceIn = carriesConsequence ? incomingScaleValue(scale, 'consequence', incoming[fields.consequence]) : null;
  if (consequenceIn && !consequenceIn.valid) return { ok: false, field: fields.consequence, reason: 'SCALE_VALUE_INVALID' };
  const ratingIn = carriesRating ? incomingScaleValue(scale, 'rating', incoming[fields.rating]) : null;
  if (ratingIn && !ratingIn.valid) return { ok: false, field: fields.rating, reason: 'SCALE_VALUE_INVALID' };
  const reasonRaw = carriesReason ? incoming[fields.overrideReason] : undefined;
  if (carriesReason && reasonRaw !== null && reasonRaw !== undefined && typeof reasonRaw !== 'string') {
    return { ok: false, field: fields.overrideReason, reason: 'RATING_OVERRIDE_REASON_REQUIRED' };
  }
  if (!carriesLikelihood && !carriesConsequence && !carriesRating && !carriesReason) return { ok: true, write: {}, overrideCleared: null };

  const write: Record<string, string | null> = {};
  if (likelihoodIn?.valid) write[fields.likelihood] = likelihoodIn.value;
  if (consequenceIn?.valid) write[fields.consequence] = consequenceIn.value;
  const inputChanged = carriesLikelihood || carriesConsequence;
  const storedReason = storedValue(current[fields.overrideReason]);
  const currentReason = typeof storedReason === 'string' ? storedReason : null;
  const overrideCleared = inputChanged ? currentReason : null;
  const incomingRating = ratingIn?.valid ? ratingIn.value : null;

  const likelihood = onScaleLabel(scale, 'likelihood', likelihoodIn?.valid ? likelihoodIn.value : current[fields.likelihood]);
  const consequence = onScaleLabel(scale, 'consequence', consequenceIn?.valid ? consequenceIn.value : current[fields.consequence]);
  const derivation = likelihood === null || consequence === null ? null : deriveFromServedScale(scale, likelihood, consequence);
  if (derivation === null) {
    if (incomingRating !== null) return { ok: false, field: fields.rating, reason: 'RATING_SCALE_VALUES_REQUIRED' };
    write[fields.rating] = null;
    write[fields.overrideReason] = null;
    return { ok: true, write, overrideCleared };
  }

  const derived = derivation.rating;
  const incomingReason = carriesReason ? storedValue(reasonRaw) : null;
  const reasonText = typeof incomingReason === 'string' ? incomingReason : null;
  const reason = carriesReason ? reasonText : inputChanged ? null : currentReason;
  const resent = hasOwn(incoming, fields.rating) ? onScaleLabel(scale, 'rating', incoming[fields.rating]) : null;
  const resentRating = resent !== null && resent === incoming[fields.rating] ? resent : null;
  let rating: string;
  if (incomingRating !== null) rating = incomingRating;
  else if (inputChanged && reasonText !== null && resentRating !== null) rating = resentRating;
  else if (carriesRating || inputChanged || (carriesReason && reasonText === null)) rating = derived;
  else rating = onScaleLabel(scale, 'rating', current[fields.rating]) ?? derived;

  if (rating !== derived) {
    if (reason === null) return { ok: false, field: fields.rating, reason: 'RATING_OVERRIDE_REASON_REQUIRED' };
    if (reason.length > OVERRIDE_REASON_MAX_LENGTH) return { ok: false, field: fields.overrideReason, reason: 'VALUE_TOO_LONG' };
  }
  write[fields.rating] = rating;
  write[fields.overrideReason] = rating === derived ? null : reason;
  return { ok: true, write, overrideCleared };
}

/* ---- How ratings read (§4.3) ---- */

export type RatingReadingKind = 'derived' | 'overridden' | 'missing-input' | 'off-scale' | 'released';

export type RatingReading = {
  readonly kind: RatingReadingKind;
  /** The cell's value: the rating, the stored text verbatim, or null for `Set likelihood and consequence`. */
  readonly value: string | null;
  /** The cell line's sentence (§4.3). */
  readonly line: string;
  /** `Use {rating}`'s rating: the derived one, for a value off the scale when a derivation exists. */
  readonly use: string | null;
};

const MISSING_INPUT = 'Set likelihood and consequence';
const offScaleLine = (value: string) => `“${value}” isn’t on the scale. Choose a level.`;

/**
 * How a stage's rating reads in its cell and the cell line (§4.3): as released (no derivation shown), off the scale
 * (verbatim, with `Use {rating}` when a derivation exists), missing an input, derived (`Derived from {l} × {c} = {score}.`)
 * or overridden (`Overridden from {derived}: “{reason}”`). A departing rating with no reason reads overridden with
 * X1's reason sentence, as the save would refuse it.
 */
export function ratingReading(scale: ServedScale | null | undefined, values: { likelihood: unknown; consequence: unknown; rating: unknown; reason: unknown; released: boolean }): RatingReading {
  const ratingText = typeof values.rating === 'string' && values.rating.trim() !== '' ? values.rating : null;
  if (values.released) return { kind: 'released', value: ratingText, line: 'As released.', use: null };
  if (!scale) return { kind: 'missing-input', value: ratingText, line: MISSING_INPUT, use: null };
  const derivation = deriveFromServedScale(scale, values.likelihood, values.consequence);
  const rating = readServedScale(scale, 'rating', values.rating);
  if (rating.state === 'off-scale') return { kind: 'off-scale', value: rating.raw, line: offScaleLine(rating.raw), use: derivation?.rating ?? null };
  if (!derivation) return { kind: 'missing-input', value: rating.state === 'on-scale' ? rating.label : null, line: MISSING_INPUT, use: null };
  const derivedLine = `Derived from ${derivation.likelihood} × ${derivation.consequence} = ${derivation.score}.`;
  if (rating.state === 'empty' || rating.label === derivation.rating) return { kind: 'derived', value: derivation.rating, line: derivedLine, use: null };
  const reason = typeof values.reason === 'string' ? values.reason.trim() : '';
  const line = reason === ''
    ? `Give a reason for overriding the derived rating (${derivation.rating}).`
    : `Overridden from ${derivation.rating}: “${reason}”`;
  return { kind: 'overridden', value: rating.label, line, use: null };
}

/** How a likelihood or consequence cell reads: off the scale (verbatim, §4.3's line), or null when it reads plainly. */
export function levelReading(scale: ServedScale | null | undefined, kind: 'likelihood' | 'consequence', value: unknown): { value: string; line: string } | null {
  if (!scale) return null;
  const reading = readServedScale(scale, kind, value);
  return reading.state === 'off-scale' ? { value: reading.raw, line: offScaleLine(reading.raw) } : null;
}

/* ---- The readiness row's cell (F-W6; 18-06's `ratingsFollowScale`) ---- */

/**
 * The field of the first cell that keeps a risk from following the scale, or null when it follows it: the stages in
 * order (inherent, then residual), and in each the first of its likelihood, consequence and rating that is off the
 * scale, else its override reason when the stored rating departs from the derived one with no reason, as Strapi's
 * ratingsFollowScale reads them (`stages[].offScale`, `overriddenWithoutReason`). 18-17's readiness link opens Risks at
 * `?cell={risk number}.{field}`; it only chooses which cell takes focus, and Strapi's readiness stays the gate.
 */
export function firstScaleCell(scale: ServedScale, risk: Readonly<Record<string, unknown>>): string | null {
  for (const stage of RATING_STAGES) {
    const fields = RATING_STAGE_FIELDS[stage];
    for (const [kind, field] of [['likelihood', fields.likelihood], ['consequence', fields.consequence], ['rating', fields.rating]] as const) {
      if (readServedScale(scale, kind, risk[field]).state === 'off-scale') return field;
    }
    const derivation = deriveFromServedScale(scale, risk[fields.likelihood], risk[fields.consequence]);
    const rating = readServedScale(scale, 'rating', risk[fields.rating]);
    const reason = storedValue(risk[fields.overrideReason]);
    if (derivation && rating.state === 'on-scale' && rating.label !== derivation.rating && typeof reason !== 'string') return fields.overrideReason;
  }
  return null;
}
