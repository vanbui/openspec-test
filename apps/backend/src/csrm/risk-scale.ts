import { addUtcMonths } from "./insights/utc-date";

// Decision 8 owns this vocabulary and derivation. Phase 18 applies it to risk
// mutations; Phase 22 supplies scales, bands and appetite through these functions.
export const LIKELIHOODS = ["Rare", "Unlikely", "Possible", "Likely", "Almost certain"] as const;
export const CONSEQUENCES = ["Insignificant", "Minor", "Moderate", "Major", "Severe"] as const;
export const RISK_RATINGS = ["Low", "Moderate", "High", "Critical"] as const;

export type Likelihood = typeof LIKELIHOODS[number];
export type Consequence = typeof CONSEQUENCES[number];
export type RiskRating = typeof RISK_RATINGS[number];

export function isLikelihood(value: unknown): value is Likelihood {
  return typeof value === "string" && LIKELIHOODS.includes(value as Likelihood);
}

export function isConsequence(value: unknown): value is Consequence {
  return typeof value === "string" && CONSEQUENCES.includes(value as Consequence);
}

export function isRiskRating(value: unknown): value is RiskRating {
  return typeof value === "string" && RISK_RATINGS.includes(value as RiskRating);
}

export function likelihoodScore(value: Likelihood): number {
  return LIKELIHOODS.indexOf(value) + 1;
}

export function consequenceScore(value: Consequence): number {
  return CONSEQUENCES.indexOf(value) + 1;
}

export function riskScore(likelihood: Likelihood, consequence: Consequence): number {
  return likelihoodScore(likelihood) * consequenceScore(consequence);
}

export function deriveRating(likelihood: Likelihood, consequence: Consequence): RiskRating {
  const score = riskScore(likelihood, consequence);
  if (score <= 4) return "Low";
  if (score <= 9) return "Moderate";
  if (score <= 16) return "High";
  return "Critical";
}

/** A consequence level's description in each of decision 8's six areas (the API keys of RiskScale). */
export type ConsequenceDescriptions = Readonly<{
  financial: string;
  operational: string;
  regulatoryLegal: string;
  reputational: string;
  privacy: string;
  safety: string;
}>;

/*
 * Phase 18 (D-20, D-27; docs/contract-gaps/phase-18-risk-scales-and-rating-override.md "Default Scale Descriptions"):
 * decision 8's default descriptions, copied verbatim from the approved record (35 texts). Phase 22 replaces their source
 * behind publishedRiskScale() (17.1 D-58); until then they are fixed.
 */
export const RISK_SCALE_DESCRIPTIONS = Object.freeze({
  likelihood: Object.freeze({
    "Rare": "May occur only in exceptional circumstances and is not expected in the next five years.",
    "Unlikely": "Could occur at some time but is not expected, perhaps once in three to five years.",
    "Possible": "Might occur at some time, perhaps once in one to three years.",
    "Likely": "Will probably occur in most circumstances, about once a year.",
    "Almost certain": "Is expected to occur in most circumstances, more than once a year, or is already occurring.",
  } as Record<Likelihood, string>),
  consequence: Object.freeze({
    "Insignificant": Object.freeze({
      financial: "A loss or cost absorbed within the business unit’s normal budget.",
      operational: "A brief disruption to a non-critical service, with no effect on customers or staff.",
      regulatoryLegal: "A minor breach of internal policy, with no obligation to report.",
      reputational: "No external interest; the matter is noticed only inside the organisation.",
      privacy: "No personal information is exposed, or an exposure is contained before anyone sees it.",
      safety: "No injury, or an injury needing first aid only.",
    }),
    "Minor": Object.freeze({
      financial: "A loss or cost the division can absorb by reprioritising its budget.",
      operational: "Disruption to a service for up to one business day, handled through normal procedures.",
      regulatoryLegal: "A breach of an obligation that must be recorded and corrected, with no action by a regulator.",
      reputational: "Limited local or social media attention that fades within days.",
      privacy: "Personal information about a few people is exposed internally, with no likely harm.",
      safety: "An injury needing medical treatment, with no time lost from work.",
    }),
    "Moderate": Object.freeze({
      financial: "A loss or cost that needs executive approval of unbudgeted funds.",
      operational: "Disruption to a critical service for up to a few days, or to several services, needing management to intervene.",
      regulatoryLegal: "A reportable breach that leads to a regulator’s inquiry or a formal warning.",
      reputational: "Sustained regional media attention, or a complaint from a key stakeholder.",
      privacy: "Personal information is exposed outside the organisation, with possible harm to the people involved.",
      safety: "An injury causing time lost from work, or harm to several people needing treatment.",
    }),
    "Major": Object.freeze({
      financial: "A loss or cost that affects the organisation’s annual result or needs the board’s approval.",
      operational: "Loss of a critical service for a week or more, or failure of a key business process.",
      regulatoryLegal: "An investigation or enforcement action by a regulator, significant penalties, or litigation.",
      reputational: "National media attention, the loss of key customers or partners, or a loss of public confidence.",
      privacy: "A notifiable data breach affecting many people, with likely serious harm.",
      safety: "Serious injury or permanent disability to one or more people.",
    }),
    "Severe": Object.freeze({
      financial: "A loss or cost that threatens the organisation’s financial viability.",
      operational: "Prolonged loss of critical services that threatens the organisation’s ability to operate.",
      regulatoryLegal: "Loss of a licence or authority to operate, criminal prosecution, or a major class action.",
      reputational: "Sustained national or international attention and lasting damage to trust in the organisation.",
      privacy: "A large-scale breach of sensitive personal information, with serious harm to many people.",
      safety: "One or more deaths, or life-threatening injuries.",
    }),
  } as Record<Consequence, ConsequenceDescriptions>),
});

/** The analyst detail's `riskScale` (the record's "The Published Scale"; spec RiskScale). */
export type PublishedRiskScale = Readonly<{
  schemaVersion: 1;
  likelihoods: ReadonlyArray<Readonly<{ label: Likelihood; score: number; description: string }>>;
  consequences: ReadonlyArray<Readonly<{ label: Consequence; score: number; descriptions: ConsequenceDescriptions }>>;
  bands: ReadonlyArray<Readonly<{ rating: RiskRating; minScore: number; maxScore: number }>>;
}>;

/** Each rating's band of likelihood score times consequence score (deriveRating's thresholds; nothing falls in 17 to 19). */
const RATING_BANDS: PublishedRiskScale["bands"] = Object.freeze([
  Object.freeze({ rating: "Low" as const, minScore: 1, maxScore: 4 }),
  Object.freeze({ rating: "Moderate" as const, minScore: 5, maxScore: 9 }),
  Object.freeze({ rating: "High" as const, minScore: 10, maxScore: 16 }),
  Object.freeze({ rating: "Critical" as const, minScore: 20, maxScore: 25 }),
]);

/**
 * Phase 18 (D-20, D-27): the scale in use, published on the analyst assessment detail so the web labels and derives only
 * from it. Phase 22 replaces the source behind this one function with the Admin's configuration (17.1 D-58).
 */
export function publishedRiskScale(): PublishedRiskScale {
  return {
    schemaVersion: 1,
    likelihoods: LIKELIHOODS.map((label) => ({ label, score: likelihoodScore(label), description: RISK_SCALE_DESCRIPTIONS.likelihood[label] })),
    consequences: CONSEQUENCES.map((label) => ({ label, score: consequenceScore(label), descriptions: RISK_SCALE_DESCRIPTIONS.consequence[label] })),
    bands: RATING_BANDS,
  };
}

export function compareRiskRatings(left: RiskRating, right: RiskRating): number {
  return RISK_RATINGS.indexOf(left) - RISK_RATINGS.indexOf(right);
}

export function highestRating(ratings: readonly RiskRating[]): RiskRating | null {
  return ratings.reduce<RiskRating | null>((highest, rating) => highest === null || compareRiskRatings(rating, highest) > 0 ? rating : highest, null);
}

export function acceptProposalAllowed(rating: RiskRating): boolean {
  return compareRiskRatings(rating, "Moderate") <= 0;
}

/*
 * Phase 18 (D-20 to D-22; docs/contract-gaps/phase-18-risk-scales-and-rating-override.md): the one reading of a stored
 * scale value and the one rule for a stage's rating write. Every reader (the risk table, submission readiness, the
 * exports, Phase 21's heat map) reads stored values through readScaleValue, and every write path (the risk create and
 * update, the bulk change, the import commit) passes resolveRatingWrite. The web's mirror reproduces both from the
 * parity fixture (tests/fixtures/risk-table-parity.json), so case-folding is `toLowerCase()`, never a locale's.
 */
export type ScaleKind = "likelihood" | "consequence" | "rating";

/** A stored value read against its scale: empty, on the scale (its canonical label and score), or verbatim off it. */
export type ScaleReading =
  | { readonly state: "empty" }
  | { readonly state: "on-scale"; readonly label: string; readonly score: number }
  | { readonly state: "off-scale"; readonly raw: string };

const SCALE_LABELS: Readonly<Record<ScaleKind, readonly string[]>> = Object.freeze({
  likelihood: LIKELIHOODS,
  consequence: CONSEQUENCES,
  rating: RISK_RATINGS,
});

/**
 * A stored likelihood, consequence or rating (D-21): its canonical label when it equals one after trimming and
 * case-folding, with its score (1 to 5; for a rating, its band's ordinal 1 to 4); null, undefined or blank text as
 * empty; anything else, verbatim, as not on the scale. No stored value is rewritten by reading it.
 */
export function readScaleValue(kind: ScaleKind, stored: unknown): ScaleReading {
  if (stored === null || stored === undefined) return { state: "empty" };
  const raw = typeof stored === "string" ? stored : String(stored);
  const folded = raw.trim().toLowerCase();
  if (folded === "") return { state: "empty" };
  const labels = SCALE_LABELS[kind];
  const index = labels.findIndex((label) => label.toLowerCase() === folded);
  return index < 0 ? { state: "off-scale", raw } : { state: "on-scale", label: labels[index], score: index + 1 };
}

/**
 * 18-REVIEW BS-02 (the record's "One reading function"): a stored likelihood, consequence or rating as its canonical
 * label when readScaleValue reads it on the scale, else null. Every rule that needs a rating fact (submission
 * readiness, the executive approver's need, peer approval) reads it here, so no reader has its own comparison.
 */
export function scaleLabel(kind: "likelihood", stored: unknown): Likelihood | null;
export function scaleLabel(kind: "consequence", stored: unknown): Consequence | null;
export function scaleLabel(kind: "rating", stored: unknown): RiskRating | null;
export function scaleLabel(kind: ScaleKind, stored: unknown): string | null {
  const reading = readScaleValue(kind, stored);
  return reading.state === "on-scale" ? reading.label : null;
}

export const RATING_STAGES = ["inherent", "residual"] as const;
export type RatingStage = typeof RATING_STAGES[number];

export type RatingStageFields = Readonly<{ likelihood: string; consequence: string; rating: string; overrideReason: string }>;

/** Each stage's four stored fields (D-01's two override reasons beside the existing ratings). */
export const RATING_FIELDS: Readonly<Record<RatingStage, RatingStageFields>> = Object.freeze({
  inherent: Object.freeze({
    likelihood: "inherentLikelihood",
    consequence: "highestInherentConsequence",
    rating: "inherentRating",
    overrideReason: "inherentRatingOverrideReason",
  }),
  residual: Object.freeze({
    likelihood: "residualLikelihood",
    consequence: "highestResidualConsequence",
    rating: "residualRating",
    overrideReason: "residualRatingOverrideReason",
  }),
});

/** An override reason's bound after trimming: Phase 16's reason rule (`parseReasonText`, 1 to 500 characters). */
export const OVERRIDE_REASON_MAX_LENGTH = 500;

export type RatingWriteRefusal =
  | "SCALE_VALUE_INVALID"
  | "RATING_SCALE_VALUES_REQUIRED"
  | "RATING_OVERRIDE_REASON_REQUIRED"
  | "VALUE_TOO_LONG";

export type RatingWriteResolution =
  | {
    readonly ok: true;
    /** The stage's fields to write, by stored field name; empty when the write leaves the stage alone. */
    readonly write: Readonly<Record<string, string | null>>;
    /** The stored reason this write drops because it changed an input, for the response and Undo. */
    readonly overrideCleared: string | null;
  }
  | { readonly ok: false; readonly field: string; readonly reason: RatingWriteRefusal };

export type RatingWriteInput = Readonly<{
  stage: RatingStage;
  /** The stored record (only the stage's four fields are read). */
  current: Readonly<Record<string, unknown>>;
  /** The write's fields (only the stage's four are read; a key the write does not carry is absent). */
  incoming: Readonly<Record<string, unknown>>;
}>;

type Stored = string | null | { readonly other: unknown };

/** A value as the rules compare it: text trimmed, blank text and nothing as null, any other type kept apart. */
function storedValue(value: unknown): Stored {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return { other: value };
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function sameStored(left: Stored, right: Stored): boolean {
  if (typeof left === "object" && left !== null) return typeof right === "object" && right !== null && Object.is(left.other, right.other);
  return left === right;
}

function hasOwn(record: Readonly<Record<string, unknown>>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function onScaleLabel(kind: ScaleKind, value: unknown): string | null {
  const reading = readScaleValue(kind, value);
  return reading.state === "on-scale" ? reading.label : null;
}

/** An incoming scale value is null (cleared) or exactly a canonical label; anything else is refused (D-20). */
function incomingScaleValue(kind: ScaleKind, value: unknown): { valid: true; value: string | null } | { valid: false } {
  if (value === null || value === undefined) return { valid: true, value: null };
  if (typeof value !== "string") return { valid: false };
  if (value.trim() === "") return { valid: true, value: null };
  return SCALE_LABELS[kind].includes(value) ? { valid: true, value } : { valid: false };
}

/**
 * The one rating rule (D-20, D-22; the record's "The Derived Rating and Its Override"), per stage, in this order:
 * (0) an incoming field equal to its stored value (trimmed, blank as null) is not carried, so a form that resends an
 * unchanged value, a legacy off-scale one included, never trips the rules; (1) an incoming likelihood, consequence or
 * rating that is not null and not exactly a canonical label is SCALE_VALUE_INVALID on that field; (2) a write that
 * carries none of the four fields writes nothing; (3) when the effective likelihood or consequence (incoming over
 * stored, stored values read by readScaleValue) is empty or off the scale, an incoming rating is
 * RATING_SCALE_VALUES_REQUIRED and otherwise the rating and reason are written null; (4) with both on the scale the
 * derived rating is deriveRating's band; a changed input drops the stored reason and reports it in overrideCleared;
 * the effective rating is the incoming rating when sent (with a changed input, a resent rating counts as sent only
 * beside a new reason), the derived one when the write changes an input, clears the rating or clears the reason, and
 * otherwise the stored rating (on the scale) so that recording a reason for a stored departure keeps it; (5) a rating that differs from the derived one needs a reason of 1 to 500 characters after
 * trimming (RATING_OVERRIDE_REASON_REQUIRED on the rating when empty, VALUE_TOO_LONG on the reason when longer), and
 * a rating equal to the derived one writes the reason null.
 */
/**
 * 18-REVIEW BS-01 (E-11): a write's fields with one stage's resolution overlaid. A stage key the write carries but the
 * rule left uncarried (rule 0: equal to the stored value after trimming, an empty string read as null) is stored
 * trimmed, so `"High "` resent over a stored `"High"` is stored as `"High"`, and every reader after the rule (the
 * executive approver's need, the history) reads the value the write stores, never the untrimmed text.
 */
export function overlayStageWrite(fields: Record<string, unknown>, stage: RatingStage, write: Readonly<Record<string, string | null>>): void {
  for (const key of Object.values(RATING_FIELDS[stage])) {
    if (hasOwn(write, key) || !hasOwn(fields, key)) continue;
    const value = storedValue(fields[key]);
    if (value === null || typeof value === "string") fields[key] = value;
  }
  Object.assign(fields, write);
}

export function resolveRatingWrite(input: RatingWriteInput): RatingWriteResolution {
  const fields = RATING_FIELDS[input.stage];
  const { current, incoming } = input;
  const carried = (field: string) => hasOwn(incoming, field) && !sameStored(storedValue(incoming[field]), storedValue(current[field]));
  const carriesLikelihood = carried(fields.likelihood);
  const carriesConsequence = carried(fields.consequence);
  const carriesRating = carried(fields.rating);
  const carriesReason = carried(fields.overrideReason);

  const likelihoodIn = carriesLikelihood ? incomingScaleValue("likelihood", incoming[fields.likelihood]) : null;
  if (likelihoodIn && !likelihoodIn.valid) return { ok: false, field: fields.likelihood, reason: "SCALE_VALUE_INVALID" };
  const consequenceIn = carriesConsequence ? incomingScaleValue("consequence", incoming[fields.consequence]) : null;
  if (consequenceIn && !consequenceIn.valid) return { ok: false, field: fields.consequence, reason: "SCALE_VALUE_INVALID" };
  const ratingIn = carriesRating ? incomingScaleValue("rating", incoming[fields.rating]) : null;
  if (ratingIn && !ratingIn.valid) return { ok: false, field: fields.rating, reason: "SCALE_VALUE_INVALID" };
  const reasonRaw = carriesReason ? incoming[fields.overrideReason] : undefined;
  if (carriesReason && reasonRaw !== null && reasonRaw !== undefined && typeof reasonRaw !== "string") {
    return { ok: false, field: fields.overrideReason, reason: "RATING_OVERRIDE_REASON_REQUIRED" };
  }

  if (!carriesLikelihood && !carriesConsequence && !carriesRating && !carriesReason) return { ok: true, write: {}, overrideCleared: null };

  const write: Record<string, string | null> = {};
  if (likelihoodIn?.valid) write[fields.likelihood] = likelihoodIn.value;
  if (consequenceIn?.valid) write[fields.consequence] = consequenceIn.value;
  const inputChanged = carriesLikelihood || carriesConsequence;
  const storedReason = storedValue(current[fields.overrideReason]);
  const currentReason = typeof storedReason === "string" ? storedReason : null;
  const overrideCleared = inputChanged ? currentReason : null;
  const incomingRating = ratingIn?.valid ? ratingIn.value : null;

  const likelihood = onScaleLabel("likelihood", likelihoodIn?.valid ? likelihoodIn.value : current[fields.likelihood]);
  const consequence = onScaleLabel("consequence", consequenceIn?.valid ? consequenceIn.value : current[fields.consequence]);
  if (likelihood === null || consequence === null) {
    if (incomingRating !== null) return { ok: false, field: fields.rating, reason: "RATING_SCALE_VALUES_REQUIRED" };
    write[fields.rating] = null;
    write[fields.overrideReason] = null;
    return { ok: true, write, overrideCleared };
  }

  const derived = deriveRating(likelihood as Likelihood, consequence as Consequence);
  const incomingReason = carriesReason ? storedValue(reasonRaw) : null;
  const reasonText = typeof incomingReason === "string" ? incomingReason : null;
  const reason = carriesReason ? reasonText : inputChanged ? null : currentReason;
  // A write that changes an input and sends a new reason keeps the rating it sends, even one equal to the stored
  // rating (rule 0 leaves that key uncarried), so "a rating and a new reason in the same write" stands (step 6).
  const resentRating = hasOwn(incoming, fields.rating) && isRiskRating(incoming[fields.rating]) ? incoming[fields.rating] as RiskRating : null;
  let rating: string;
  if (incomingRating !== null) rating = incomingRating;
  else if (inputChanged && reasonText !== null && resentRating !== null) rating = resentRating;
  else if (carriesRating || inputChanged || (carriesReason && reasonText === null)) rating = derived;
  else rating = onScaleLabel("rating", current[fields.rating]) ?? derived;

  if (rating !== derived) {
    if (reason === null) return { ok: false, field: fields.rating, reason: "RATING_OVERRIDE_REASON_REQUIRED" };
    if (reason.length > OVERRIDE_REASON_MAX_LENGTH) return { ok: false, field: fields.overrideReason, reason: "VALUE_TOO_LONG" };
  }
  write[fields.rating] = rating;
  write[fields.overrideReason] = rating === derived ? null : reason;
  return { ok: true, write, overrideCleared };
}

export type RatingStageScaleState = Readonly<{
  stage: RatingStage;
  /** The stage's stored fields not on the scale, in likelihood, consequence, rating order. */
  offScale: readonly string[];
  /** A stored rating on the scale that differs from the derived one with no override reason. */
  overriddenWithoutReason: boolean;
  /** Both inputs on the scale, so the matrix derives a rating. */
  derivable: boolean;
  derived: RiskRating | null;
}>;

/**
 * Whether a risk's stored ratings follow the scale (D-21; 17.1's submission readiness key `ratingsFollowScale`): no
 * stage holds a value off the scale, and no stage's stored rating departs from the derived one without a reason. An
 * empty value is not outstanding here; 17.1's own readiness keys ask for the values themselves.
 */
export function ratingsFollowScale(values: Readonly<Record<string, unknown>>): {
  follows: boolean;
  stages: RatingStageScaleState[];
} {
  const stages = RATING_STAGES.map((stage): RatingStageScaleState => {
    const fields = RATING_FIELDS[stage];
    const likelihood = readScaleValue("likelihood", values[fields.likelihood]);
    const consequence = readScaleValue("consequence", values[fields.consequence]);
    const rating = readScaleValue("rating", values[fields.rating]);
    const offScale = ([[fields.likelihood, likelihood], [fields.consequence, consequence], [fields.rating, rating]] as const)
      .filter(([, reading]) => reading.state === "off-scale")
      .map(([field]) => field);
    const derived = likelihood.state === "on-scale" && consequence.state === "on-scale"
      ? deriveRating(likelihood.label as Likelihood, consequence.label as Consequence)
      : null;
    const reason = storedValue(values[fields.overrideReason]);
    const overriddenWithoutReason = derived !== null && rating.state === "on-scale" && rating.label !== derived && typeof reason !== "string";
    return { stage, offScale, overriddenWithoutReason, derivable: derived !== null, derived };
  });
  return { follows: stages.every((stage) => stage.offScale.length === 0 && !stage.overriddenWithoutReason), stages };
}

/*
 * Phase 17.1 (D-26, D-36, D-58): decision 8's acceptance authority, review intervals and exception, in one
 * configuration point. Every rule reads them through riskAppetite(), and every function below takes the appetite as
 * its optional last argument, so Phase 22 replaces only the getter's body with the Admin's value and no caller
 * changes. The default ships in code; no environment variable reads it. acceptProposalAllowed above stays its own
 * rule: widening an owner's authority must never let the AI propose Accept for a higher rating.
 */
export type AcceptanceAuthority = "risk-owner" | "risk-owner-with-executive-approval" | "executive-exception";

export type RiskAppetiteEntry = Readonly<{
  authority: AcceptanceAuthority;
  reviewIntervalMonths: number;
  exception: boolean;
  executiveApproverRequired: boolean;
}>;

export type RiskAppetite = Readonly<Record<RiskRating, RiskAppetiteEntry>>;

/** Decision 8's table. A recorded decision keeps the authority, rating and review date it was made under. */
export const DEFAULT_RISK_APPETITE: RiskAppetite = Object.freeze({
  Low: Object.freeze({ authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false }),
  Moderate: Object.freeze({ authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false }),
  High: Object.freeze({ authority: "risk-owner-with-executive-approval", reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true }),
  Critical: Object.freeze({ authority: "executive-exception", reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true }),
});

/** The appetite in force. Phase 22 replaces this body with the Admin-maintained value. */
export function riskAppetite(): RiskAppetite {
  return DEFAULT_RISK_APPETITE;
}

function appetiteEntry(rating: RiskRating, appetite: RiskAppetite): RiskAppetiteEntry {
  const entry = isRiskRating(rating) ? appetite[rating] : undefined;
  if (!entry) throw new RangeError("The risk rating has no appetite entry.");
  return entry;
}

export function acceptanceAuthority(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): AcceptanceAuthority {
  return appetiteEntry(rating, appetite).authority;
}

export function reviewIntervalMonths(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): number {
  return appetiteEntry(rating, appetite).reviewIntervalMonths;
}

/** Whether a decision at this rating is a time-limited exception (`isExempted` at release; D-43). */
export function isException(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): boolean {
  return appetiteEntry(rating, appetite).exception;
}

/** Whether a risk at this rating needs a named executive approver (D-17). */
export function executiveApproverRequired(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): boolean {
  return appetiteEntry(rating, appetite).executiveApproverRequired;
}

/**
 * The review date of a completing act (D-36): the act's UTC calendar date plus the rating's interval, a missing month
 * end clamped to the month's last day (`addUtcMonths`), as `YYYY-MM-DD`. The caller passes `utcToday(now)` from the
 * clock reading that stamps the act.
 */
export function reviewDateFor(rating: RiskRating, today: string, appetite: RiskAppetite = riskAppetite()): string {
  return addUtcMonths(today, reviewIntervalMonths(rating, appetite));
}
