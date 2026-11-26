import {
  CONTEST_TARGET_KINDS,
  CONTROL_IMPLEMENTATION_TARGET_COVERS,
  contestTargetCovers,
  contestTargetLabel,
  coveredKeys,
  type ContestTarget,
  type ContestTargetKind,
} from "./contest-targets";

/*
 * Phase 17.2 (D-04, D-14; research §2 and Pitfall 1; docs/contract-gaps/phase-17.2-contest-points.md "Targets and
 * Snapshots"): a contest point's `targetSnapshot`, envelope v1. It is cut from the raiser's participant projection
 * output, never from rows: the cutter reads only the vocabulary's covered keys of the projected objects, so it never
 * holds more than the projection disclosed, whatever else a widened populate leaves on them. Values: text exactly as
 * projected, dates as `YYYY-MM-DD`, ratings and enumerations as stored strings, people, systems, assets and the control
 * as `{ documentId, label }` (Phase 16's history convention), stored whole. The closed parser fails safe to null, as
 * 06.8's envelopes do. The module is pure and imports nothing from Strapi.
 */

export const CONTEST_SNAPSHOT_SCHEMA_VERSION = 1;
/**
 * The participant field set a new snapshot is cut from (snapshot-comparison.ts's FIELD_SETS[2], Phase 18 ruling 7).
 * A stored snapshot keeps its own version; version 1 stays readable.
 */
export const CONTEST_FIELD_SET_VERSION = 2;

/* The field-set versions a stored snapshot may hold (snapshot-comparison.ts's FIELD_SETS keys). */
const KNOWN_FIELD_SET_VERSIONS: ReadonlySet<unknown> = new Set([1, 2]);

/** A person, system, asset or control as recorded: its id and the label shown. A normalised decision snapshot may lack the label. */
export type ContestSnapshotReference = Readonly<{ documentId: string; label: string | null }>;
export type ContestSnapshotValue = string | number | boolean | null | ContestSnapshotReference;
export type ContestSnapshotField = Readonly<{ key: string; value: ContestSnapshotValue }>;

export type ContestSnapshotControlImplementation = Readonly<{
  id: string;
  controlNumber: string | null;
  controlName: string | null;
  fields: readonly ContestSnapshotField[];
}>;

export type ContestSnapshotTarget = Readonly<{
  kind: ContestTargetKind;
  field: string | null;
  label: string;
  assessmentId: string;
  riskId: string | null;
  riskNumber: string | null;
  controlImplementationId: string | null;
  controlNumber: string | null;
  controlName: string | null;
}>;

export type ContestSnapshot = Readonly<{
  schemaVersion: typeof CONTEST_SNAPSHOT_SCHEMA_VERSION;
  fieldSetVersion: number;
  target: ContestSnapshotTarget;
  fields: readonly ContestSnapshotField[];
  controlImplementations?: readonly ContestSnapshotControlImplementation[];
}>;

type RecordValue = Readonly<Record<string, unknown>>;

/**
 * The raiser's participant projection, as the participant reads serve it: the assessment detail
 * (`projectParticipantAssessmentDetail`), the active risks (`projectParticipantRiskWithDecision`, so a withdrawn risk is
 * absent and a risk being prepared is masked) and each risk's control implementations
 * (`projectControlImplementationSummary`) by risk documentId.
 */
export type ParticipantContestProjection = Readonly<{
  assessment: RecordValue;
  risks: readonly RecordValue[];
  controlImplementationsByRisk: Readonly<Record<string, readonly RecordValue[]>>;
}>;

/** `not-readable` is 404 at the service; `no-executive-approver` is 400. */
export type CutContestSnapshot = { ok: true; snapshot: ContestSnapshot } | { ok: false; reason: "not-readable" | "no-executive-approver" };

/* The covered keys served as `date` columns, written as `YYYY-MM-DD`. */
const DATE_KEYS: ReadonlySet<string> = new Set(["nextReviewDate", "targetDate", "treatmentResolveDate", "implementationDueDate", "implementedDate", "reviewDate"]);

const CALENDAR_DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:$|T)/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/* A projected relation (ActiveUserSummary, a named system or asset) as `{ documentId, label }`, or null. */
function referenceOf(value: unknown): ContestSnapshotReference | null {
  if (!isRecord(value)) return null;
  const documentId = nonEmptyString(value.documentId);
  const label = nonEmptyString(value.displayName) ?? nonEmptyString(value.name) ?? nonEmptyString(value.label);
  return documentId === null || label === null ? null : { documentId, label };
}

function snapshotValue(key: string, value: unknown): ContestSnapshotValue {
  if (value === undefined || value === null) return null;
  if (DATE_KEYS.has(key)) {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
    if (typeof value === "string") {
      const match = CALENDAR_DATE_PREFIX.exec(value);
      return match ? match[1] : value;
    }
    return null;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  return referenceOf(value);
}

/*
 * One covered key of a projected risk. The resolve date a participant reads is the recommendation's suggested one
 * (projectRiskRecommendation), unless the risk item itself serves it.
 */
function riskValue(risk: RecordValue, key: string): unknown {
  if (key === "treatmentResolveDate" && !(key in risk)) {
    return isRecord(risk.recommendation) ? risk.recommendation.suggestedResolveDate : null;
  }
  return risk[key];
}

function riskFields(risk: RecordValue, keys: readonly string[]): ContestSnapshotField[] {
  return keys.map((key) => ({ key, value: snapshotValue(key, riskValue(risk, key)) }));
}

/* The control a projected implementation names, from its projected summary (number and name). */
function controlOf(implementation: RecordValue): { documentId: string; controlNumber: string; controlName: string } | null {
  const summary = implementation.controlSummary;
  if (!isRecord(summary)) return null;
  const documentId = nonEmptyString(summary.documentId);
  const controlNumber = nonEmptyString(summary.controlNumber);
  const controlName = nonEmptyString(summary.name);
  return documentId === null || controlNumber === null || controlName === null ? null : { documentId, controlNumber, controlName };
}

function implementationFields(implementation: RecordValue): ContestSnapshotField[] {
  const control = controlOf(implementation);
  return CONTROL_IMPLEMENTATION_TARGET_COVERS.map((key) => ({
    key,
    value: key === "control"
      ? (control === null ? null : { documentId: control.documentId, label: control.controlName })
      : snapshotValue(key, implementation[key]),
  }));
}

function snapshotImplementation(implementation: RecordValue): ContestSnapshotControlImplementation | null {
  const id = nonEmptyString(implementation.documentId);
  if (id === null) return null;
  const control = controlOf(implementation);
  return { id, controlNumber: control?.controlNumber ?? null, controlName: control?.controlName ?? null, fields: implementationFields(implementation) };
}

function baseTarget(target: ContestTarget, assessmentId: string): ContestSnapshotTarget {
  return {
    kind: target.kind,
    field: target.kind === "assessment-field" || target.kind === "risk-field" ? target.field : null,
    label: "",
    assessmentId,
    riskId: target.kind === "assessment-field" ? null : target.riskId,
    riskNumber: null,
    controlImplementationId: target.kind === "control-implementation" ? target.controlImplementationId : null,
    controlNumber: null,
    controlName: null,
  };
}

function envelope(target: ContestSnapshotTarget, fields: ContestSnapshotField[], controlImplementations?: ContestSnapshotControlImplementation[]): CutContestSnapshot {
  const snapshot: ContestSnapshot = controlImplementations === undefined
    ? { schemaVersion: CONTEST_SNAPSHOT_SCHEMA_VERSION, fieldSetVersion: CONTEST_FIELD_SET_VERSION, target, fields }
    : { schemaVersion: CONTEST_SNAPSHOT_SCHEMA_VERSION, fieldSetVersion: CONTEST_FIELD_SET_VERSION, target, fields, controlImplementations };
  return { ok: true, snapshot };
}

/**
 * The target's slice of the raiser's participant projection. A risk the projection does not serve (withdrawn, of
 * another assessment or unknown) or masks as being prepared, and a control implementation the risk's read does not
 * serve or cannot name, are `not-readable`; the executive approver on a risk without one is `no-executive-approver`.
 */
export function cutContestSnapshot(input: { target: ContestTarget; projection: ParticipantContestProjection }): CutContestSnapshot {
  const { target, projection } = input;
  const assessmentId = nonEmptyString(projection.assessment.documentId);
  if (assessmentId === null) return { ok: false, reason: "not-readable" };
  const base = baseTarget(target, assessmentId);
  if (target.kind === "assessment-field") {
    const fields = contestTargetCovers("assessment-field", target.field).map((key) => ({ key, value: snapshotValue(key, projection.assessment[key]) }));
    return envelope({ ...base, label: contestTargetLabel(target, {}) }, fields);
  }
  const risk = projection.risks.find((candidate) => candidate.documentId === target.riskId);
  if (risk === undefined || risk.beingPrepared !== false) return { ok: false, reason: "not-readable" };
  const riskNumber = nonEmptyString(risk.riskNumber);
  if (riskNumber === null) return { ok: false, reason: "not-readable" };
  const implementations = (projection.controlImplementationsByRisk[target.riskId] ?? []).filter(isRecord);
  if (target.kind === "risk-field") {
    if (target.field === "executiveApprover" && referenceOf(risk.executiveApprover) === null) return { ok: false, reason: "no-executive-approver" };
    return envelope({ ...base, riskNumber, label: contestTargetLabel(target, { riskNumber }) }, riskFields(risk, contestTargetCovers("risk-field", target.field)));
  }
  if (target.kind === "risk") {
    const listed = implementations.map(snapshotImplementation).filter((entry): entry is ContestSnapshotControlImplementation => entry !== null);
    return envelope({ ...base, riskNumber, label: contestTargetLabel(target, { riskNumber }) }, riskFields(risk, coveredKeys("risk")), listed);
  }
  const implementation = implementations.find((candidate) => candidate.documentId === target.controlImplementationId);
  const control = implementation === undefined ? null : controlOf(implementation);
  if (implementation === undefined || control === null) return { ok: false, reason: "not-readable" };
  return envelope({
    ...base,
    riskNumber,
    controlNumber: control.controlNumber,
    controlName: control.controlName,
    label: contestTargetLabel(target, { riskNumber, controlName: control.controlName }),
  }, implementationFields(implementation));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The closed parser
 * ------------------------------------------------------------------------------------------------------------------- */

const ENVELOPE_KEYS: ReadonlySet<string> = new Set(["schemaVersion", "fieldSetVersion", "target", "fields", "controlImplementations"]);
const TARGET_KEYS = ["kind", "field", "label", "assessmentId", "riskId", "riskNumber", "controlImplementationId", "controlNumber", "controlName"] as const;
const IMPLEMENTATION_KEYS: ReadonlySet<string> = new Set(["id", "controlNumber", "controlName", "fields"]);

function onlyKeys(value: Record<string, unknown>, keys: ReadonlySet<string>): boolean {
  return Object.keys(value).every((key) => keys.has(key));
}

function stringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function parseValue(value: unknown): { ok: true; value: ContestSnapshotValue } | { ok: false } {
  if (value === null || typeof value === "string" || typeof value === "boolean") return { ok: true, value };
  if (typeof value === "number") return Number.isFinite(value) ? { ok: true, value } : { ok: false };
  if (!isRecord(value) || !onlyKeys(value, new Set(["documentId", "label"]))) return { ok: false };
  if (nonEmptyString(value.documentId) === null || !stringOrNull(value.label)) return { ok: false };
  return { ok: true, value: { documentId: value.documentId as string, label: value.label } };
}

function parseFields(value: unknown): ContestSnapshotField[] | null {
  if (!Array.isArray(value)) return null;
  const fields: ContestSnapshotField[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || !onlyKeys(entry, new Set(["key", "value"])) || nonEmptyString(entry.key) === null) return null;
    const parsed = parseValue(entry.value);
    if (!parsed.ok) return null;
    fields.push({ key: entry.key as string, value: parsed.value });
  }
  return fields;
}

function parseTarget(value: unknown): ContestSnapshotTarget | null {
  if (!isRecord(value) || !onlyKeys(value, new Set(TARGET_KEYS))) return null;
  if (typeof value.kind !== "string" || !(CONTEST_TARGET_KINDS as readonly string[]).includes(value.kind)) return null;
  if (nonEmptyString(value.label) === null || nonEmptyString(value.assessmentId) === null) return null;
  for (const key of ["field", "riskId", "riskNumber", "controlImplementationId", "controlNumber", "controlName"] as const) {
    if (!stringOrNull(value[key])) return null;
  }
  return {
    kind: value.kind as ContestTargetKind,
    field: value.field as string | null,
    label: value.label as string,
    assessmentId: value.assessmentId as string,
    riskId: value.riskId as string | null,
    riskNumber: value.riskNumber as string | null,
    controlImplementationId: value.controlImplementationId as string | null,
    controlNumber: value.controlNumber as string | null,
    controlName: value.controlName as string | null,
  };
}

function parseImplementations(value: unknown): ContestSnapshotControlImplementation[] | null {
  if (!Array.isArray(value)) return null;
  const implementations: ContestSnapshotControlImplementation[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || !onlyKeys(entry, IMPLEMENTATION_KEYS) || nonEmptyString(entry.id) === null) return null;
    if (!stringOrNull(entry.controlNumber) || !stringOrNull(entry.controlName)) return null;
    const fields = parseFields(entry.fields);
    if (fields === null) return null;
    implementations.push({ id: entry.id as string, controlNumber: entry.controlNumber, controlName: entry.controlName, fields });
  }
  return implementations;
}

/** A stored snapshot read closed: the envelope, or null for any unknown version, kind or shape. Never throws. */
export function parseContestSnapshot(value: unknown): ContestSnapshot | null {
  if (!isRecord(value) || !onlyKeys(value, ENVELOPE_KEYS)) return null;
  // Phase 18 (ruling 7): any field set FIELD_SETS holds, kept as stored, never rewritten to the current one.
  if (value.schemaVersion !== CONTEST_SNAPSHOT_SCHEMA_VERSION || !KNOWN_FIELD_SET_VERSIONS.has(value.fieldSetVersion)) return null;
  const fieldSetVersion = value.fieldSetVersion as number;
  const target = parseTarget(value.target);
  const fields = parseFields(value.fields);
  if (target === null || fields === null) return null;
  if (value.controlImplementations === undefined) {
    return { schemaVersion: CONTEST_SNAPSHOT_SCHEMA_VERSION, fieldSetVersion, target, fields };
  }
  const controlImplementations = parseImplementations(value.controlImplementations);
  if (controlImplementations === null) return null;
  return { schemaVersion: CONTEST_SNAPSHOT_SCHEMA_VERSION, fieldSetVersion, target, fields, controlImplementations };
}
