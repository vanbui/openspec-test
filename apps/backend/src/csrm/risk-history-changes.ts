/*
 * The Risk history change envelope (Phase 16 D-18, D-19; the approved record "Risk History").
 *
 * One history row records one change to a Risk or to one of its control implementations. Its `changes` JSON is the
 * closed, versioned envelope v1 built and parsed here:
 *
 *   { schemaVersion: 1, fields: [{ field, from, to }] (at most 40), control?: { documentId, controlNumber, name } }
 *
 * Phase 20 (D-19; the Phase 16 record's Phase 20 amendment): a post-release row's envelope also names the part its
 * person acted in, `actorPart`, and a `release-baseline` row stores its own closed envelope instead,
 *
 *   { schemaVersion: 1, baseline: { risk: { [field]: value }, controlImplementations: [{ documentId, …delivery facts }] } }
 *
 * built by `buildReleaseBaselineChanges` and read only by `parseReleaseBaseline`.
 *
 * - `riskChanges` and `controlImplementationChanges` list only the fields whose value differs after the update
 *   path's own normalisation (strings trimmed, an empty string as null, a relation compared by documentId and
 *   recorded as `{ documentId, label }` with the label it had at the time, a date as `YYYY-MM-DD`), so a value sent
 *   unchanged is not a change. Text is recorded whole: the history is the audit trail.
 * - `parseRiskHistoryChanges` is the read-side parser: closed, frozen, and it never throws. A malformed envelope is
 *   null and the read serves the row with `changes: null` rather than failing (the 06.8 posture).
 *
 * Gates read the current facts on the Risk (its `withdrawnAt`, its values) and never this history, which is
 * narrative only (D-18). The module is pure: it imports nothing from Strapi.
 */

export const RISK_HISTORY_KINDS = Object.freeze([
  "created",
  "updated",
  "withdrawn",
  "reinstated",
  "control-implementation-added",
  "control-implementation-updated",
  "control-implementation-removed",
  /*
   * Phase 20 (D-19; the Phase 16 record's Phase 20 amendment, "post-release history"): the changes made to a released
   * risk. `release-baseline` records, once per risk, how it stood at release, before its first post-release change.
   */
  "release-baseline",
  "progress-set",
  "progress-noted",
  "treatment-completed",
  "treatment-reopened",
  "treatment-changed",
  "status-derived",
  "evidence-added",
  "evidence-removed",
  "evidence-restored",
  "residual-reviewed",
  "risk-closed",
  "risk-reopened",
  "decision-reviewed",
] as const);

export type RiskHistoryKind = (typeof RISK_HISTORY_KINDS)[number];

/*
 * Phase 20 (D-19): the kinds a change to a released risk writes, the fourteen above and the existing
 * `control-implementation-updated` for a control's delivery. Only the fourteen are post-release alone.
 */
export const POST_RELEASE_KINDS = Object.freeze([
  "release-baseline",
  "progress-set",
  "progress-noted",
  "treatment-completed",
  "treatment-reopened",
  "treatment-changed",
  "status-derived",
  "evidence-added",
  "evidence-removed",
  "evidence-restored",
  "residual-reviewed",
  "risk-closed",
  "risk-reopened",
  "decision-reviewed",
  "control-implementation-updated",
] as const satisfies readonly RiskHistoryKind[]);

/** Phase 20 (D-19): the part the person acted in on a post-release row, recorded in its change envelope. */
export const ACTOR_PARTS = Object.freeze(["treatment-owner", "risk-owner", "executive-approver", "control-owner", "security-analyst"] as const);

export type ActorPart = (typeof ACTOR_PARTS)[number];

/*
 * Where a change comes from (D-19): the analyst, an AI run whose proposal the analyst accepted, and (Phase 17, the
 * Phase 16 record's Phase 17 amendment) the owner nomination batch, with its batch id, and an accepted response item,
 * with the item, and (Phase 17.1, the Phase 16 record's Phase 17.1 amendment) the decision release and close writes into
 * the risk's fields, with no AI run, proposal item or batch id and the releasing analyst as actor, and (Phase 18, the
 * Phase 16 record's Phase 18 amendment "table and import sources") a risk table save and an import commit, each one act
 * whose every row carries its batch id, and the Security Analyst Agent's own edits (ruling 9), fixed when the edit is
 * written from the resolved caller, never inferred later. The writer (`recordRiskHistory`) holds each source's own facts.
 * Phase 20 (D-19; the Phase 16 record's Phase 20 amendment) adds `post-release`, a person's act on a released risk, and
 * `scheduled-run`, the reminder run's own status changes, the one source whose row names no person.
 */
export const RISK_HISTORY_SOURCES = Object.freeze(["analyst", "ai-run", "nomination", "response", "decision", "table", "import", "analyst-agent", "post-release", "scheduled-run"] as const);

/**
 * Phase 18 (ruling 8; the Phase 16 record's Phase 18 amendment): the closed value the history read serves in place of a
 * stored `kind` or `sourceKind` the contract does not hold, so the read never fails and never hides a row. Never written.
 */
export const RISK_HISTORY_UNRECOGNISED = "unrecognised";

export type RiskHistorySource = (typeof RISK_HISTORY_SOURCES)[number];

export const RISK_HISTORY_CHANGES_SCHEMA_VERSION = 1 as const;

/** The most field changes one history row records. */
export const RISK_HISTORY_MAX_FIELDS = 40;

const FIELD_NAME_MAX_LENGTH = 64;
const DOCUMENT_ID_MAX_LENGTH = 255;

/** The Risk fields an analyst update writes, in the update path's order (`RISK_WRITABLE_FIELDS`). */
export const RISK_HISTORY_FIELDS = Object.freeze([
  "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact", "riskType", "riskOwner",
  // Phase 17.1 (D-15, D-19): naming a risk's executive approver is a recorded field change, a labelled relation.
  "executiveApprover",
  "informationSystemImpacted", "informationAssetImpacted", "dataClassification", "inherentLikelihood", "highestInherentConsequence",
  "inherentRating", "inherentRatingRationale", "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale",
  "controlEffectiveness", "riskVelocity", "identifiedDate", "targetDate", "closureDate", "isExempted", "exemptionReviewDate",
  "escalationDetails", "comments", "riskCommunicationDate", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate",
  "treatmentStatus",
  // Phase 18 (the Phase 16 amendment, "The override reasons in change lists"): a reason's change, its clearing by a
  // changed input included, is recorded in the write's own row like any field.
  "inherentRatingOverrideReason", "residualRatingOverrideReason",
] as const);

/** The Risk relations a history row records with the label each has at the time of the change (D-19). */
export const RISK_HISTORY_RELATIONS_POPULATE = Object.freeze({
  riskType: true,
  riskOwner: true,
  executiveApprover: true,
  informationSystemImpacted: true,
  informationAssetImpacted: true,
  treatmentOwner: true,
} as const);

/** The control implementation fields an analyst writes (`CONTROL_IMPLEMENTATION_WRITABLE_FIELDS`), in order. */
export const CONTROL_IMPLEMENTATION_HISTORY_FIELDS = Object.freeze([
  "control", "controlOwner", "controlStatus", "effectivenessRating", "evidence", "implementationDueDate", "implementedDate", "reviewDate",
] as const);

const RELATION_FIELDS: ReadonlySet<string> = new Set([
  "riskType", "riskOwner", "executiveApprover", "informationSystemImpacted", "informationAssetImpacted", "treatmentOwner", "control",
  "controlOwner",
]);

const DATE_FIELDS: ReadonlySet<string> = new Set([
  "identifiedDate", "targetDate", "closureDate", "riskCommunicationDate", "treatmentResolveDate",
  "implementationDueDate", "implementedDate", "reviewDate",
]);

const LABEL_KEYS = ["displayName", "name", "title", "label"] as const;

export type HistoryRelationValue = { readonly documentId: string; readonly label: string | null };

export type HistoryValue = string | number | boolean | null | HistoryRelationValue;

export type RiskHistoryFieldChange = { readonly field: string; readonly from: HistoryValue; readonly to: HistoryValue };

export type RiskHistoryControl = { readonly documentId: string; readonly controlNumber: string; readonly name: string };

export type RiskHistoryChangesV1 = {
  readonly schemaVersion: 1;
  readonly fields: readonly RiskHistoryFieldChange[];
  readonly control?: RiskHistoryControl;
  /** Phase 20 (D-19): the acting person's part, on a post-release row only. */
  readonly actorPart?: ActorPart;
};

export type HistoryChangeOptions = {
  /** The label a related record had at the time of the change; the related record's own name is the fallback. */
  relationLabel?: (field: string, documentId: string) => string | null | undefined;
};

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function ownLabel(value: unknown): string | null {
  if (!isRecord(value)) return null;
  for (const key of LABEL_KEYS) {
    const label = value[key];
    if (typeof label === "string" && label.trim().length > 0) return label.trim();
  }
  return null;
}

function relationValue(field: string, value: unknown, options?: HistoryChangeOptions): HistoryRelationValue | null {
  const documentId = typeof value === "string"
    ? value.trim()
    : isRecord(value) && typeof value.documentId === "string" ? value.documentId.trim() : "";
  if (documentId.length === 0) return null;
  const supplied = options?.relationLabel?.(field, documentId);
  const label = typeof supplied === "string" && supplied.trim().length > 0 ? supplied.trim() : ownLabel(value);
  return { documentId, label };
}

function dateValue(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
}

/**
 * One field's value as the history records it: a string trimmed (an empty one as null), a relation as
 * `{ documentId, label }`, a date as `YYYY-MM-DD`, a boolean or finite number as stored, anything else as null.
 */
export function normaliseHistoryValue(field: string, value: unknown, options?: HistoryChangeOptions): HistoryValue {
  if (value === null || value === undefined) return null;
  if (RELATION_FIELDS.has(field) || (isRecord(value) && "documentId" in value)) return relationValue(field, value, options);
  if (DATE_FIELDS.has(field)) return dateValue(value);
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return null;
}

function sameHistoryValue(left: HistoryValue, right: HistoryValue): boolean {
  if (isRecord(left) || isRecord(right)) {
    return isRecord(left) && isRecord(right) && left.documentId === right.documentId;
  }
  return left === right;
}

function fieldOf(record: unknown, field: string): unknown {
  return isRecord(record) ? record[field] : undefined;
}

/** The changes between `before` and `after` over `fields`, in `fields` order; unchanged fields are left out. */
export function riskChanges(
  before: unknown,
  after: unknown,
  fields: readonly string[],
  options?: HistoryChangeOptions,
): RiskHistoryFieldChange[] {
  const changes: RiskHistoryFieldChange[] = [];
  for (const field of fields) {
    const from = normaliseHistoryValue(field, fieldOf(before, field), options);
    const to = normaliseHistoryValue(field, fieldOf(after, field), options);
    if (!sameHistoryValue(from, to)) changes.push({ field, from, to });
  }
  return changes;
}

/**
 * The changes of one control implementation: `before` null for an addition (each value with `from: null`), `after`
 * null for a removal (each value it held with `to: null`, so the record survives the removal), both given for an
 * update.
 */
export function controlImplementationChanges(
  before: unknown,
  after: unknown,
  options?: HistoryChangeOptions,
): RiskHistoryFieldChange[] {
  return riskChanges(before ?? null, after ?? null, CONTROL_IMPLEMENTATION_HISTORY_FIELDS, options);
}

function parseHistoryValue(value: unknown): HistoryValue | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("documentId") || !keys.includes("label")) return undefined;
  const { documentId, label } = value;
  if (typeof documentId !== "string" || documentId.length < 1 || documentId.length > DOCUMENT_ID_MAX_LENGTH) return undefined;
  if (label !== null && typeof label !== "string") return undefined;
  return Object.freeze({ documentId, label });
}

function parseFieldChange(value: unknown): RiskHistoryFieldChange | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  if (keys.length !== 3 || !keys.includes("field") || !keys.includes("from") || !keys.includes("to")) return undefined;
  const { field } = value;
  if (typeof field !== "string" || field.length < 1 || field.length > FIELD_NAME_MAX_LENGTH) return undefined;
  const from = parseHistoryValue(value.from);
  const to = parseHistoryValue(value.to);
  if (from === undefined || to === undefined) return undefined;
  return Object.freeze({ field, from, to });
}

function parseControl(value: unknown): RiskHistoryControl | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  if (keys.length !== 3 || !keys.includes("documentId") || !keys.includes("controlNumber") || !keys.includes("name")) return undefined;
  const { documentId, controlNumber, name } = value;
  if (typeof documentId !== "string" || documentId.length < 1 || documentId.length > DOCUMENT_ID_MAX_LENGTH) return undefined;
  if (typeof controlNumber !== "string" || controlNumber.length < 1) return undefined;
  if (typeof name !== "string") return undefined;
  return Object.freeze({ documentId, controlNumber, name });
}

function isActorPart(value: unknown): value is ActorPart {
  return typeof value === "string" && (ACTOR_PARTS as readonly string[]).includes(value);
}

function parseEnvelope(value: unknown): RiskHistoryChangesV1 | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (!keys.every((key) => key === "schemaVersion" || key === "fields" || key === "control" || key === "actorPart")) return null;
  if (value.schemaVersion !== RISK_HISTORY_CHANGES_SCHEMA_VERSION) return null;
  const rawFields = value.fields;
  if (!Array.isArray(rawFields) || rawFields.length > RISK_HISTORY_MAX_FIELDS) return null;
  const fields: RiskHistoryFieldChange[] = [];
  const seen = new Set<string>();
  for (const raw of rawFields) {
    const change = parseFieldChange(raw);
    if (!change || seen.has(change.field)) return null;
    seen.add(change.field);
    fields.push(change);
  }
  const envelope: { schemaVersion: 1; fields: readonly RiskHistoryFieldChange[]; control?: RiskHistoryControl; actorPart?: ActorPart } = {
    schemaVersion: RISK_HISTORY_CHANGES_SCHEMA_VERSION,
    fields: Object.freeze(fields),
  };
  if (keys.includes("control")) {
    const control = parseControl(value.control);
    if (!control) return null;
    envelope.control = control;
  }
  // Phase 20 (D-19): a post-release row's part, one of the closed parts.
  if (keys.includes("actorPart")) {
    if (!isActorPart(value.actorPart)) return null;
    envelope.actorPart = value.actorPart;
  }
  return Object.freeze(envelope);
}

/**
 * The frozen change envelope v1, or null for anything else. It never throws. A `release-baseline` row's envelope is
 * not a field list, so it is null here too: `parseReleaseBaseline` reads it.
 */
export function parseRiskHistoryChanges(value: unknown): RiskHistoryChangesV1 | null {
  try {
    return parseEnvelope(value);
  } catch {
    return null;
  }
}

/**
 * Builds the change envelope v1 a history row stores. It throws on more than `RISK_HISTORY_MAX_FIELDS` fields, a
 * repeated field, any malformed change or control, or (Phase 20) a part that is not one of `ACTOR_PARTS`: a writer bug,
 * never a client input. The writer requires the part on a `post-release` row and refuses it on every other source.
 */
export function buildRiskHistoryChanges(input: {
  fields: readonly RiskHistoryFieldChange[];
  control?: RiskHistoryControl;
  actorPart?: ActorPart;
}): RiskHistoryChangesV1 {
  const candidate: RecordValue = { schemaVersion: RISK_HISTORY_CHANGES_SCHEMA_VERSION, fields: input.fields };
  if (input.control !== undefined) candidate.control = input.control;
  if (input.actorPart !== undefined) candidate.actorPart = input.actorPart;
  const envelope = parseEnvelope(candidate);
  if (!envelope) throw new Error("The Risk history change envelope is invalid.");
  return envelope;
}

/* ---- The release baseline (Phase 20 D-06, D-19; research §R9) ---- */

/**
 * A control implementation's delivery facts the baseline records (the record's envelope), in order. A post-release
 * control delivery changes only these (D-16).
 */
export const RELEASE_BASELINE_CONTROL_FIELDS = Object.freeze(["controlStatus", "implementedDate", "effectivenessRating", "evidence", "reviewDate"] as const);

export type ReleaseBaselineControl = Readonly<{ documentId: string } & Record<(typeof RELEASE_BASELINE_CONTROL_FIELDS)[number], HistoryValue>>;

export type ReleaseBaselineV1 = {
  readonly schemaVersion: 1;
  readonly baseline: {
    /** The risk's tracked fields as they stood at release, by field; a relation as `{ documentId, label }`. */
    readonly risk: Readonly<Record<string, HistoryValue>>;
    readonly controlImplementations: readonly ReleaseBaselineControl[];
  };
};

/** The most risk fields and control implementations one baseline records: bounds against a malformed row, not limits. */
const BASELINE_MAX_RISK_FIELDS = 80;
const BASELINE_MAX_CONTROLS = 500;

function parseBaselineRisk(value: unknown): Readonly<Record<string, HistoryValue>> | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  if (keys.length > BASELINE_MAX_RISK_FIELDS) return undefined;
  const risk: Record<string, HistoryValue> = {};
  for (const key of keys) {
    if (key.length < 1 || key.length > FIELD_NAME_MAX_LENGTH) return undefined;
    const parsed = parseHistoryValue(value[key]);
    if (parsed === undefined) return undefined;
    risk[key] = parsed;
  }
  return Object.freeze(risk);
}

function parseBaselineControl(value: unknown): ReleaseBaselineControl | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  const expected = ["documentId", ...RELEASE_BASELINE_CONTROL_FIELDS];
  if (keys.length !== expected.length || !expected.every((key) => keys.includes(key))) return undefined;
  const { documentId } = value;
  if (typeof documentId !== "string" || documentId.length < 1 || documentId.length > DOCUMENT_ID_MAX_LENGTH) return undefined;
  const control: Record<string, HistoryValue> = { documentId };
  for (const field of RELEASE_BASELINE_CONTROL_FIELDS) {
    const parsed = parseHistoryValue(value[field]);
    if (parsed === undefined) return undefined;
    control[field] = parsed;
  }
  return Object.freeze(control) as ReleaseBaselineControl;
}

function parseBaselineEnvelope(value: unknown): ReleaseBaselineV1 | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("schemaVersion") || !keys.includes("baseline")) return null;
  if (value.schemaVersion !== RISK_HISTORY_CHANGES_SCHEMA_VERSION) return null;
  const { baseline } = value;
  if (!isRecord(baseline)) return null;
  const baselineKeys = Object.keys(baseline);
  if (baselineKeys.length !== 2 || !baselineKeys.includes("risk") || !baselineKeys.includes("controlImplementations")) return null;
  const risk = parseBaselineRisk(baseline.risk);
  if (!risk) return null;
  const rawControls = baseline.controlImplementations;
  if (!Array.isArray(rawControls) || rawControls.length > BASELINE_MAX_CONTROLS) return null;
  const controls: ReleaseBaselineControl[] = [];
  const seen = new Set<string>();
  for (const raw of rawControls) {
    const control = parseBaselineControl(raw);
    if (!control || seen.has(control.documentId)) return null;
    seen.add(control.documentId);
    controls.push(control);
  }
  return Object.freeze({
    schemaVersion: RISK_HISTORY_CHANGES_SCHEMA_VERSION,
    baseline: Object.freeze({ risk, controlImplementations: Object.freeze(controls) }),
  });
}

/**
 * A `release-baseline` row's envelope, `{ schemaVersion: 1, baseline: { risk, controlImplementations } }`, frozen, or
 * null on any deviation: not an object, another version, a missing or unknown key at any level, an unreadable value, or
 * a control implementation without its documentId (the 06.8 posture). It never throws.
 */
export function parseReleaseBaseline(value: unknown): ReleaseBaselineV1 | null {
  try {
    return parseBaselineEnvelope(value);
  } catch {
    return null;
  }
}

/**
 * Builds the baseline a risk's first post-release change records: each of `fields` (the tracked field list, data the
 * caller supplies, 20-05's `RELEASE_TRACKED_RISK_FIELDS`) as the history normalises it, every one present (null when
 * unset), and each control implementation's delivery facts by its documentId. It throws on a malformed result: a writer
 * bug, never a client input.
 */
export function buildReleaseBaselineChanges(input: {
  risk: unknown;
  controlImplementations: readonly unknown[];
  fields: readonly string[];
}, options?: HistoryChangeOptions): ReleaseBaselineV1 {
  const risk: Record<string, HistoryValue> = {};
  for (const field of input.fields) risk[field] = normaliseHistoryValue(field, fieldOf(input.risk, field), options);
  const controlImplementations = input.controlImplementations.map((implementation) => {
    const control: Record<string, HistoryValue> = { documentId: isRecord(implementation) && typeof implementation.documentId === "string" ? implementation.documentId : "" };
    for (const field of RELEASE_BASELINE_CONTROL_FIELDS) control[field] = normaliseHistoryValue(field, fieldOf(implementation, field), options);
    return control;
  });
  const envelope = parseBaselineEnvelope({ schemaVersion: RISK_HISTORY_CHANGES_SCHEMA_VERSION, baseline: { risk, controlImplementations } });
  if (!envelope) throw new Error("The Risk history release baseline is invalid.");
  return envelope;
}
