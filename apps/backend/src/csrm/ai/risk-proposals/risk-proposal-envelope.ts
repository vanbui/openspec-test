/*
 * The risk proposal envelope v1 and the Risk decision payloads (Phase 16 D-39 to D-41; the approved Phase 16
 * amendment to docs/contract-gaps/phase-12-ai-run-record-and-provenance.md, "Risk proposal envelope v1" and
 * "Decisions and item states").
 *
 * The three Risk operations, `risk-suggestions`, `risk-rewrite` and Phase 17's `residual-reassessment` (the Phase 17
 * amendment of the same record, "The envelope's residual branch"), store this envelope once in the run's `proposal`.
 * Their decisions are Phase 15's decision event v2, folded by the one item core (`../proposal-items`): this module
 * supplies only the Risk item keys and payload parsers. No item state is stored; an item's state is always the fold
 * (Orchestrator Confirmation "One proposal model, Phase 15's").
 *
 * Every parser is closed and fail-safe: anything malformed is null, and nothing here throws on a read path. A reader
 * chooses this parser by the run's `operation`, never by `schemaVersion`.
 */
import { parseAssessmentRiskDraft, type AssessmentRiskDraftProposal } from "../../../api/csrm-assessment/services/assessment-draft-provider";
import { isRiskAiFieldFact, RISK_STATEMENT_FIELDS, type AiFieldFact } from "../../../api/csrm-assessment/services/ai-provenance";
import type { AssessmentContextAllowedSets } from "../assessment-context";
import { parseDecisionEventsV2, type DecisionEventV2, type DecisionPayloadParsers } from "../proposal-items";
import { deriveRating, isConsequence, isLikelihood, isRiskRating } from "../../risk-scale";
import { isRiskUnitKey, RISK_UNIT_DEFINITIONS, type RiskUnitKey } from "./field-units";

export const RISK_PROPOSAL_SCHEMA_VERSION = 1;
export const RISK_PROPOSAL_OPERATIONS = Object.freeze(["risk-suggestions", "risk-rewrite", "residual-reassessment"] as const);
export type RiskProposalOperation = (typeof RISK_PROPOSAL_OPERATIONS)[number];
export const RISK_PROPOSAL_OUTCOMES = Object.freeze(["items", "no-change"] as const);
export type RiskProposalOutcome = (typeof RISK_PROPOSAL_OUTCOMES)[number];

/** The fourteen approved adjustment codes: Phase 16's thirteen, then Phase 17's `residual-above-inherent-dropped`. */
export const RISK_PROPOSAL_ADJUSTMENT_CODES = Object.freeze([
  "near-duplicate-active",
  "near-duplicate-withdrawn",
  "near-duplicate-rejected",
  "near-duplicate-proposed",
  "invalid-item",
  "over-limit",
  "accept-not-permitted",
  "accept-with-planned-control",
  "sources-dropped",
  "suggestions-dropped",
  "suggestions-capped",
  "outside-focus",
  "no-change",
  "residual-above-inherent-dropped",
] as const);
export type RiskProposalAdjustmentCode = (typeof RISK_PROPOSAL_ADJUSTMENT_CODES)[number];

/** Suggestions kept per run (`s-1` to `s-8`). */
export const RISK_SUGGESTIONS_MAX = 8;

/** Phase 17 D-46 (the amendment's bound): the Risks one residual reassessment run holds, each a target of the run. */
export const RESIDUAL_RISKS_PER_RUN_MAX = 50;
/** The cited Planned control implementations a residual rationale unit lists (`plannedControlsCounted`). */
export const PLANNED_CONTROLS_COUNTED_MAX = 100;
/** A planned control's label: its control number and name, as 17-13's `controlLabel` writes them. */
const PLANNED_CONTROL_LABEL_MAX = 600;
/** The control implementations a residual rationale cites (`citedControls`; 17-16's execution amendment). */
export const CITED_CONTROLS_MAX = 100;
/** A control implementation's own status vocabulary (the JDL's `CsrmControlStatus`, the content type's enumeration). */
export const CONTROL_IMPLEMENTATION_STATUSES = ["Existing", "Planned", "Implemented", "Retired"] as const;
export type ControlImplementationStatus = (typeof CONTROL_IMPLEMENTATION_STATUSES)[number];
/** The two units a residual reassessment proposes per Risk (D-49): the scores with their derived rating, and the rationale. */
export const RESIDUAL_UNIT_KEYS = Object.freeze(["u-residual-rating", "u-residual-rating-rationale"] as const);
export type ResidualUnitKey = (typeof RESIDUAL_UNIT_KEYS)[number];

export const RISK_PROPOSAL_BOUNDS = Object.freeze({
  adjustments: 60,
  adjustmentDetail: 500,
  documentId: 255,
  sources: 100,
  sourceKey: 255,
  uncited: 5,
  uncitedClaim: 300,
  runId: 255,
});

const SIMILAR_RECORD_KINDS = Object.freeze(["active", "withdrawn"] as const);
const SIMILAR_ITEM_KINDS = Object.freeze(["rejected", "open"] as const);

export type RiskSimilarity =
  | { kind: (typeof SIMILAR_RECORD_KINDS)[number]; riskDocumentId: string; score: number }
  | { kind: (typeof SIMILAR_ITEM_KINDS)[number]; runId: string; itemKey: string; score: number };

export type RiskSuggestionItem = {
  key: string;
  kind: "risk";
  proposed: AssessmentRiskDraftProposal;
  similarTo: RiskSimilarity | null;
};

/** A unit field's value as the Risk update path stores it: a trimmed non-empty string (a relation as its documentId) or null. */
export type RiskUnitValue = string | null;
export type RiskUnitValues = Readonly<Record<string, RiskUnitValue>>;

/** A cited Planned control implementation a residual rationale counts as in place (Phase 17 D-49, G-14). */
export type PlannedControlCounted = { controlImplementationId: string; label: string };

/**
 * A control implementation a residual rationale cites, resolved by the server from the run's own short keys against the
 * Risk's control implementations, with its stored status or null (17-16's execution amendment, approved 2026-11-07).
 */
export type CitedControl = { controlImplementationId: string; label: string; status: ControlImplementationStatus | null };

/**
 * One unit item. `key` is the unit's key (`u-{unit}`) on a rewrite run, and on a residual reassessment run the unit's
 * key with its Risk's place in the run (`residualItemKey`), since one such run holds several Risks; `unitKeyOf` reads
 * the unit back. `plannedControlsCounted` and `citedControls` are set only on a residual run's rationale unit.
 */
export type RiskChangeUnitItem = {
  key: string;
  kind: "change";
  riskDocumentId: string;
  fields: readonly string[];
  base: RiskUnitValues;
  proposed: RiskUnitValues;
  sources?: readonly string[];
  uncited?: readonly string[];
  aiAccept?: true;
  plannedControlsCounted?: readonly PlannedControlCounted[];
  citedControls?: readonly CitedControl[];
};

export type RiskProposalItem = RiskSuggestionItem | RiskChangeUnitItem;

export type RiskProposalAdjustment = { code: RiskProposalAdjustmentCode; wireIndex?: number; count?: number; detail: string };

export type RiskProposalV1 = {
  schemaVersion: 1;
  operation: RiskProposalOperation;
  outcome: RiskProposalOutcome;
  items: readonly RiskProposalItem[];
  adjustments: readonly RiskProposalAdjustment[];
};

/**
 * The adapter's gate: with these, every record a suggestion names must be one the context offered (Phase 12's
 * context-aware draft risk parser), every unit source must be a context source, and every unit must target
 * `riskDocumentId` when it is given. A residual reassessment's gate gives `riskDocumentIds`, the run's target Risks,
 * and no context (its units cite no context source).
 */
export type RiskProposalAllowedSets = { context?: AssessmentContextAllowedSets; riskDocumentId?: string; riskDocumentIds?: readonly string[] };

/*
 * Phase 22 review (22-REVIEW-BACKEND HI-01): which ratings a parse holds a proposal to. `in-force`, when a proposal is
 * stored: each rating is the one the bands in force derive from its likelihood and consequence, and a suggested Accept
 * is one the appetite in force allows. `as-stored`, when a stored proposal is read: those were checked when it was
 * stored, so each rating need only be a rating; the Admin's later change of the bands or the appetite must not make a
 * stored run unreadable. A decision derives and checks them again under the configuration in force (field-units.ts).
 */
export type RiskProposalRatingCheck = "in-force" | "as-stored";
export type RiskProposalParseOptions = { ratings?: RiskProposalRatingCheck };

/** The `before` snapshot on the accept of a unit: the values and per-field facts an Undo restores. */
export type RiskDecisionBefore = { riskDocumentId: string; values: RiskUnitValues; fieldFacts: Readonly<Record<string, AiFieldFact | null>> };
/** The `applied` fact: the values a confirmed or restored unit wrote, or the Risk an added suggestion created. */
export type RiskDecisionApplied = { riskDocumentId: string; values?: RiskUnitValues };
export type RiskDecisionEvent = DecisionEventV2<RiskDecisionBefore, RiskDecisionApplied>;

type RecordValue = Record<string, unknown>;

class MalformedRiskProposal extends Error {}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: unknown, allowed: readonly string[], required: readonly string[] = allowed): RecordValue {
  if (!isRecord(value)) throw new MalformedRiskProposal();
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw new MalformedRiskProposal();
  if (required.some((key) => value[key] === undefined)) throw new MalformedRiskProposal();
  return value;
}

function boundedString(value: unknown, maximum: number): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maximum) throw new MalformedRiskProposal();
  return value.trim();
}

function boundedArray(value: unknown, maximum: number): unknown[] {
  if (!Array.isArray(value) || value.length > maximum) throw new MalformedRiskProposal();
  return value;
}

function closed<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new MalformedRiskProposal();
  return value as T;
}

function positiveOrZeroInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new MalformedRiskProposal();
  return value;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const entry of Object.values(value)) deepFreeze(entry);
    Object.freeze(value);
  }
  return value;
}

/** `s-1` to `s-8`, a suggestion item's key. */
export function isRiskSuggestionKey(value: unknown): value is string {
  return typeof value === "string" && /^s-[1-8]$/.test(value);
}

/*
 * Phase 17 (D-49, D-50): a residual reassessment run holds up to 50 Risks, and the fold and the decision target name an
 * item by its key alone, so each residual item key is the unit's key followed by its Risk's place in the run, in the
 * order the run first names each Risk, as two letters: `-aa` the first Risk, `-ab` the second, to `-bx` the fiftieth.
 * Letters keep the key inside the published decision target's `u-[a-z-]{3,40}`, and no suffix of two letters can be
 * read as `-rationale`, so the two units never collide.
 */
function residualSuffix(position: number): string {
  return `${String.fromCharCode(97 + Math.floor(position / 26))}${String.fromCharCode(97 + (position % 26))}`;
}

/** The item key of a residual unit for the Risk at `position` (0-based) of its run. */
export function residualItemKey(unit: ResidualUnitKey, position: number): string {
  if (!Number.isSafeInteger(position) || position < 0 || position >= RESIDUAL_RISKS_PER_RUN_MAX) throw new RangeError("CSRM residual item position is out of range.");
  return `${unit}-${residualSuffix(position)}`;
}

/** A residual item key's unit and Risk position, or null for anything else. */
export function parseResidualItemKey(value: unknown): { unit: ResidualUnitKey; position: number } | null {
  if (typeof value !== "string") return null;
  const match = /^(u-residual-rating(?:-rationale)?)-([a-z])([a-z])$/.exec(value);
  if (!match) return null;
  const position = (match[2].charCodeAt(0) - 97) * 26 + (match[3].charCodeAt(0) - 97);
  return position < RESIDUAL_RISKS_PER_RUN_MAX ? { unit: match[1] as ResidualUnitKey, position } : null;
}

/** The unit an item key names: the key itself for a suggestion or a rewrite unit, a residual item key's unit, or null. */
export function unitKeyOf(key: unknown): RiskUnitKey | null {
  if (isRiskUnitKey(key)) return key;
  return parseResidualItemKey(key)?.unit ?? null;
}

/** A Risk proposal item key: a suggestion key, a unit key of `RISK_UNIT_DEFINITIONS` or a residual item key. */
export function isRiskProposalItemKey(value: unknown): boolean {
  return isRiskSuggestionKey(value) || isRiskUnitKey(value) || parseResidualItemKey(value) !== null;
}

function unitValue(value: unknown): RiskUnitValue {
  if (value === null) return null;
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) throw new MalformedRiskProposal();
  return value;
}

/* Values holding exactly `fields`, each normalised as the Risk update path stores it. */
function parseUnitValues(value: unknown, fields: readonly string[]): RiskUnitValues {
  const values = exactKeys(value, fields, []);
  if (fields.some((field) => !(field in values))) throw new MalformedRiskProposal();
  return Object.freeze(Object.fromEntries(fields.map((field) => [field, unitValue(values[field])])));
}

/* The unit whose fields are exactly the keys of `value`, for payloads that do not name their item. */
function unitFieldsOf(value: unknown): readonly string[] {
  if (!isRecord(value)) throw new MalformedRiskProposal();
  const keys = Object.keys(value);
  const definition = Object.values(RISK_UNIT_DEFINITIONS).find((candidate) => candidate.fields.length === keys.length && candidate.fields.every((field) => keys.includes(field)));
  if (!definition) throw new MalformedRiskProposal();
  return definition.fields;
}

function parseSimilarity(value: unknown): RiskSimilarity | null {
  if (value === null) return null;
  if (!isRecord(value)) throw new MalformedRiskProposal();
  const score = value.score;
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1) throw new MalformedRiskProposal();
  if ((SIMILAR_RECORD_KINDS as readonly unknown[]).includes(value.kind)) {
    const similarity = exactKeys(value, ["kind", "riskDocumentId", "score"]);
    return Object.freeze({
      kind: closed(similarity.kind, SIMILAR_RECORD_KINDS),
      riskDocumentId: boundedString(similarity.riskDocumentId, RISK_PROPOSAL_BOUNDS.documentId),
      score,
    });
  }
  const similarity = exactKeys(value, ["kind", "runId", "itemKey", "score"]);
  if (!isRiskSuggestionKey(similarity.itemKey)) throw new MalformedRiskProposal();
  return Object.freeze({
    kind: closed(similarity.kind, SIMILAR_ITEM_KINDS),
    runId: boundedString(similarity.runId, RISK_PROPOSAL_BOUNDS.runId),
    itemKey: similarity.itemKey,
    score,
  });
}

function parseSuggestion(value: unknown, index: number, allowed: RiskProposalAllowedSets | undefined, ratings: RiskProposalRatingCheck): RiskSuggestionItem {
  const item = exactKeys(value, ["key", "kind", "proposed", "similarTo"]);
  // Keyed s-1 to s-8 in the order CSRM kept them; each holds one Risk in Phase 12's draft risk v2 shape.
  if (item.kind !== "risk" || !isRiskSuggestionKey(item.key) || item.key !== `s-${index + 1}`) throw new MalformedRiskProposal();
  let proposed: AssessmentRiskDraftProposal;
  try {
    proposed = parseAssessmentRiskDraft(item.proposed, allowed?.context ?? null, index, { ratingsInForce: ratings === "in-force" });
  } catch {
    throw new MalformedRiskProposal();
  }
  return Object.freeze({ key: item.key, kind: "risk", proposed: deepFreeze(structuredClone(proposed)), similarTo: parseSimilarity(item.similarTo) });
}

/*
 * Read when a unit is parsed, not when this module loads: the run record (ai-run-record.ts) reads this module and
 * ai-provenance.ts reads the run record, so a module-level copy could be taken before RISK_STATEMENT_FIELDS is defined.
 */
const isStatementField = (field: string): boolean => (RISK_STATEMENT_FIELDS as readonly string[]).includes(field);

/*
 * A rating unit's proposed values hold a likelihood, a consequence and a rating: the one the bands in force derive from
 * them when the proposal is stored (`in-force`), any rating when a stored proposal is read (`as-stored`).
 */
function assertDerivedRating(proposed: RiskUnitValues, likelihood: string, consequence: string, rating: string, ratings: RiskProposalRatingCheck): void {
  const likelihoodValue = proposed[likelihood];
  const consequenceValue = proposed[consequence];
  if (!isLikelihood(likelihoodValue) || !isConsequence(consequenceValue) || !isRiskRating(proposed[rating])) throw new MalformedRiskProposal();
  if (ratings === "in-force" && proposed[rating] !== deriveRating(likelihoodValue, consequenceValue)) throw new MalformedRiskProposal();
}

function parsePlannedControls(value: unknown): readonly PlannedControlCounted[] {
  return Object.freeze(boundedArray(value, PLANNED_CONTROLS_COUNTED_MAX).map((entry) => {
    const planned = exactKeys(entry, ["controlImplementationId", "label"]);
    const controlImplementationId = boundedString(planned.controlImplementationId, RISK_PROPOSAL_BOUNDS.documentId);
    const label = boundedString(planned.label, PLANNED_CONTROL_LABEL_MAX);
    if (controlImplementationId !== planned.controlImplementationId || label !== planned.label) throw new MalformedRiskProposal();
    return Object.freeze({ controlImplementationId, label });
  }));
}

function parseCitedControls(value: unknown): readonly CitedControl[] {
  return Object.freeze(boundedArray(value, CITED_CONTROLS_MAX).map((entry) => {
    const cited = exactKeys(entry, ["controlImplementationId", "label", "status"]);
    const controlImplementationId = boundedString(cited.controlImplementationId, RISK_PROPOSAL_BOUNDS.documentId);
    const label = boundedString(cited.label, PLANNED_CONTROL_LABEL_MAX);
    if (controlImplementationId !== cited.controlImplementationId || label !== cited.label) throw new MalformedRiskProposal();
    const status = cited.status;
    if (status !== null && !(CONTROL_IMPLEMENTATION_STATUSES as readonly unknown[]).includes(status)) throw new MalformedRiskProposal();
    return Object.freeze({ controlImplementationId, label, status: status as ControlImplementationStatus | null });
  }));
}

/*
 * One unit item. A rewrite unit is keyed by its unit; a residual unit (`residual`) by its residual item key, carries no
 * context source, and only its rationale unit may list `plannedControlsCounted` (the Phase 17 amendment) and
 * `citedControls` (17-16's execution amendment; optional, so a unit stored before it still parses at schemaVersion 1).
 */
function parseUnit(value: unknown, allowed: RiskProposalAllowedSets | undefined, ratings: RiskProposalRatingCheck, residual = false): RiskChangeUnitItem {
  const item = exactKeys(value, ["key", "kind", "riskDocumentId", "fields", "base", "proposed", "sources", "uncited", "aiAccept", "plannedControlsCounted", "citedControls"], ["key", "kind", "riskDocumentId", "fields", "base", "proposed"]);
  const unitKey = residual ? parseResidualItemKey(item.key)?.unit ?? null : isRiskUnitKey(item.key) ? item.key : null;
  if (item.kind !== "change" || unitKey === null) throw new MalformedRiskProposal();
  const key = item.key as string;
  const definition = RISK_UNIT_DEFINITIONS[unitKey];
  const fields = boundedArray(item.fields, definition.fields.length);
  if (fields.length !== definition.fields.length || fields.some((field, index) => field !== definition.fields[index])) throw new MalformedRiskProposal();
  const riskDocumentId = boundedString(item.riskDocumentId, RISK_PROPOSAL_BOUNDS.documentId);
  if (allowed?.riskDocumentId !== undefined && riskDocumentId !== allowed.riskDocumentId) throw new MalformedRiskProposal();
  if (allowed?.riskDocumentIds !== undefined && !allowed.riskDocumentIds.includes(riskDocumentId)) throw new MalformedRiskProposal();
  const base = parseUnitValues(item.base, definition.fields);
  const proposed = parseUnitValues(item.proposed, definition.fields);
  if (unitKey === "u-inherent-rating") assertDerivedRating(proposed, "inherentLikelihood", "highestInherentConsequence", "inherentRating", ratings);
  if (unitKey === "u-residual-rating") assertDerivedRating(proposed, "residualLikelihood", "highestResidualConsequence", "residualRating", ratings);
  // A change to Accept travels with its plan as `u-treatment`, flagged `aiAccept`; the action alone only ever proposes Treat.
  if (unitKey === "u-treatment" && (proposed.treatmentAction !== "Accept" || item.aiAccept !== true)) throw new MalformedRiskProposal();
  if (unitKey === "u-treatment-action" && proposed.treatmentAction !== "Treat") throw new MalformedRiskProposal();
  if (unitKey !== "u-treatment" && item.aiAccept !== undefined) throw new MalformedRiskProposal();
  // Phase 17: the planned controls a residual rationale counts, on that unit of that operation and nowhere else.
  if (item.plannedControlsCounted !== undefined && !(residual && unitKey === "u-residual-rating-rationale")) throw new MalformedRiskProposal();
  const plannedControlsCounted = item.plannedControlsCounted === undefined ? undefined : parsePlannedControls(item.plannedControlsCounted);
  if (item.citedControls !== undefined && !(residual && unitKey === "u-residual-rating-rationale")) throw new MalformedRiskProposal();
  const citedControls = item.citedControls === undefined ? undefined : parseCitedControls(item.citedControls);
  let sources: readonly string[] | undefined;
  if (item.sources !== undefined) {
    // A residual unit cites mitigation controls, never a context source.
    if (residual || !definition.fields.some(isStatementField)) throw new MalformedRiskProposal();
    const context = allowed?.context;
    sources = Object.freeze(boundedArray(item.sources, RISK_PROPOSAL_BOUNDS.sources).map((source) => {
      const ref = boundedString(source, RISK_PROPOSAL_BOUNDS.sourceKey);
      if (ref !== source || (allowed && (!context || !context.sourceKeys.includes(ref)))) throw new MalformedRiskProposal();
      return ref;
    }));
  }
  const uncited = item.uncited === undefined
    ? undefined
    : Object.freeze(boundedArray(item.uncited, RISK_PROPOSAL_BOUNDS.uncited).map((claim) => {
      if (typeof claim !== "string" || claim.length === 0 || claim.length > RISK_PROPOSAL_BOUNDS.uncitedClaim) throw new MalformedRiskProposal();
      return claim;
    }));
  return Object.freeze({
    key,
    kind: "change" as const,
    riskDocumentId,
    fields: Object.freeze([...definition.fields]),
    base,
    proposed,
    ...(sources === undefined ? {} : { sources }),
    ...(uncited === undefined ? {} : { uncited }),
    ...(unitKey === "u-treatment" ? { aiAccept: true as const } : {}),
    ...(plannedControlsCounted === undefined ? {} : { plannedControlsCounted }),
    ...(citedControls === undefined ? {} : { citedControls }),
  });
}

function parseAdjustment(value: unknown): RiskProposalAdjustment {
  const adjustment = exactKeys(value, ["code", "wireIndex", "count", "detail"], ["code", "detail"]);
  const count = adjustment.count === undefined ? undefined : positiveOrZeroInteger(adjustment.count);
  if (count === 0) throw new MalformedRiskProposal();
  const wireIndex = adjustment.wireIndex === undefined ? undefined : positiveOrZeroInteger(adjustment.wireIndex);
  return Object.freeze({
    code: closed(adjustment.code, RISK_PROPOSAL_ADJUSTMENT_CODES),
    ...(wireIndex === undefined ? {} : { wireIndex }),
    ...(count === undefined ? {} : { count }),
    detail: boundedString(adjustment.detail, RISK_PROPOSAL_BOUNDS.adjustmentDetail),
  });
}

/*
 * Phase 17 (the amendment's residual branch): unit items only, `u-residual-rating` and `u-residual-rating-rationale`,
 * each at most once per Risk, on at most 50 Risks. Each key's Risk position is the place the run first names its Risk,
 * so one Risk keeps one suffix and two Risks never share one.
 */
function parseResidualUnits(value: unknown, allowed: RiskProposalAllowedSets | undefined, ratings: RiskProposalRatingCheck): RiskChangeUnitItem[] {
  const units = boundedArray(value, RESIDUAL_RISKS_PER_RUN_MAX * RESIDUAL_UNIT_KEYS.length).map((item) => parseUnit(item, allowed, ratings, true));
  const positions = new Map<string, number>();
  const seen = new Set<string>();
  for (const unit of units) {
    if (!positions.has(unit.riskDocumentId)) positions.set(unit.riskDocumentId, positions.size);
    const parsed = parseResidualItemKey(unit.key);
    if (!parsed || parsed.position !== positions.get(unit.riskDocumentId) || seen.has(unit.key)) throw new MalformedRiskProposal();
    seen.add(unit.key);
  }
  if (positions.size > RESIDUAL_RISKS_PER_RUN_MAX) throw new MalformedRiskProposal();
  return units;
}

function parseEnvelope(value: unknown, allowed: RiskProposalAllowedSets | undefined, ratings: RiskProposalRatingCheck): RiskProposalV1 {
  const envelope = exactKeys(value, ["schemaVersion", "operation", "outcome", "items", "adjustments"]);
  if (envelope.schemaVersion !== RISK_PROPOSAL_SCHEMA_VERSION) throw new MalformedRiskProposal();
  const operation = closed(envelope.operation, RISK_PROPOSAL_OPERATIONS);
  const outcome = closed(envelope.outcome, RISK_PROPOSAL_OUTCOMES);
  let items: RiskProposalItem[];
  if (operation === "risk-suggestions") {
    items = boundedArray(envelope.items, RISK_SUGGESTIONS_MAX).map((item, index) => parseSuggestion(item, index, allowed, ratings));
  } else if (operation === "residual-reassessment") {
    items = parseResidualUnits(envelope.items, allowed, ratings);
  } else {
    const units = boundedArray(envelope.items, Object.keys(RISK_UNIT_DEFINITIONS).length).map((item) => parseUnit(item, allowed, ratings));
    // One Risk per rewrite, and no field in two units, so a run never makes its own units stale.
    if (new Set(units.map((unit) => unit.riskDocumentId)).size > 1) throw new MalformedRiskProposal();
    const fields = units.flatMap((unit) => unit.fields);
    if (new Set(fields).size !== fields.length) throw new MalformedRiskProposal();
    items = units;
  }
  if ((outcome === "no-change") !== (items.length === 0)) throw new MalformedRiskProposal();
  const adjustments = boundedArray(envelope.adjustments, RISK_PROPOSAL_BOUNDS.adjustments).map(parseAdjustment);
  return Object.freeze({
    schemaVersion: RISK_PROPOSAL_SCHEMA_VERSION as 1,
    operation,
    outcome,
    items: Object.freeze(items),
    adjustments: Object.freeze(adjustments),
  });
}

/**
 * A stored risk proposal envelope v1, parsed closed: a frozen copy, or null on anything malformed. With `allowed`
 * (the adapter's gate), every record, source and target must be one the context offered. Ratings are held to the
 * configuration in force with `allowed` or `ratings: "in-force"` (a proposal being stored), and read as stored
 * otherwise (22-REVIEW-BACKEND HI-01). Never throws.
 */
export function parseRiskProposal(value: unknown, allowed?: RiskProposalAllowedSets, options: RiskProposalParseOptions = {}): RiskProposalV1 | null {
  try {
    return parseEnvelope(value, allowed, options.ratings ?? (allowed === undefined ? "as-stored" : "in-force"));
  } catch {
    return null;
  }
}

function parseBefore(value: unknown): RiskDecisionBefore {
  const before = exactKeys(value, ["riskDocumentId", "values", "fieldFacts"]);
  const fields = unitFieldsOf(before.values);
  const values = parseUnitValues(before.values, fields);
  const facts = exactKeys(before.fieldFacts, fields, []);
  if (fields.some((field) => !(field in facts))) throw new MalformedRiskProposal();
  const fieldFacts = Object.fromEntries(fields.map((field) => {
    const fact = facts[field];
    if (fact !== null && !isRiskAiFieldFact(field, fact)) throw new MalformedRiskProposal();
    return [field, fact === null ? null : deepFreeze(structuredClone(fact))];
  }));
  return Object.freeze({
    riskDocumentId: boundedString(before.riskDocumentId, RISK_PROPOSAL_BOUNDS.documentId),
    values,
    fieldFacts: Object.freeze(fieldFacts),
  });
}

function parseApplied(value: unknown): RiskDecisionApplied {
  const applied = exactKeys(value, ["riskDocumentId", "values"], ["riskDocumentId"]);
  const riskDocumentId = boundedString(applied.riskDocumentId, RISK_PROPOSAL_BOUNDS.documentId);
  if (applied.values === undefined) return Object.freeze({ riskDocumentId });
  return Object.freeze({ riskDocumentId, values: parseUnitValues(applied.values, unitFieldsOf(applied.values)) });
}

function nullOnMalformed<T>(parse: (value: unknown) => T): (value: unknown) => T | null {
  return (value) => {
    try {
      return parse(value);
    } catch {
      return null;
    }
  };
}

/**
 * The Risk payload parsers for the generic decision event v2: Risk item keys, no edits (Phase 16 offers no "Edit, then
 * confirm"; UI-D18), the `before` snapshot and the `applied` fact.
 */
export const riskDecisionPayloads: DecisionPayloadParsers<RiskDecisionBefore, RiskDecisionApplied> = Object.freeze({
  editFields: Object.freeze([]) as readonly string[],
  before: nullOnMalformed(parseBefore),
  applied: nullOnMalformed(parseApplied),
  itemKey: isRiskProposalItemKey,
  causes: Object.freeze(["newer-rewrite", "risk-withdrawn", "assessment-not-editable"] as const),
});

/** A risk proposal run's stored `decisions` (v2 only), or null when the run is damaged. Never throws. */
export function parseRiskDecisionEvents(value: unknown): readonly RiskDecisionEvent[] | null {
  return parseDecisionEventsV2(value, riskDecisionPayloads);
}
