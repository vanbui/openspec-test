import {
  CONTEST_FIELD_SET_VERSION,
  CONTEST_SNAPSHOT_SCHEMA_VERSION,
  type ContestSnapshot,
  type ContestSnapshotControlImplementation,
  type ContestSnapshotField,
  type ContestSnapshotReference,
  type ContestSnapshotValue,
} from "./contest-snapshot";
import { coveredKeys } from "./contest-targets";

/*
 * Phase 17.2 (D-14; research §2 and A3; docs/contract-gaps/phase-17.2-contest-points.md "Comparisons and History"):
 * the one comparison of a stored snapshot with the participant-visible content now. It reads a contest point's
 * `targetSnapshot`, or a 17.1 decision snapshot normalised through FINGERPRINT_TO_FIELD_SET, against a snapshot of
 * the same target cut now from the participant projection, and returns per field `unchanged`, `changed` or
 * `not-recorded`, and per control implementation, matched by id, `added`, `removed`, `changed` or `unchanged`. People,
 * systems, assets and the control compare by documentId and keep both labels; dates compare as `YYYY-MM-DD`. A field
 * the current field set no longer holds is omitted, so a narrowed projection never re-discloses it. The web formats
 * the values and never diffs. The module is pure and imports nothing from Strapi.
 */

export type FieldSet = Readonly<{ assessment: readonly string[]; risk: readonly string[]; controlImplementation: readonly string[] }>;

/**
 * Each participant field-set version's keys. Version 1 is frozen as the vocabulary's covered keys at Phase 18's base;
 * version 2 (18-PLAN-CHECK ruling 7; F-B12) is frozen too, as version 1 with each rating target's override reason
 * (18-REVIEW BS-07), so a later change to the vocabulary needs a version of its own rather than moving this one. A
 * stored snapshot keeps the version it was cut at and compares under it.
 */
export const FIELD_SETS: Readonly<Record<number, FieldSet>> = Object.freeze({
  1: Object.freeze({
    assessment: Object.freeze([...coveredKeys("assessment")]),
    risk: Object.freeze([
      "issueStatement", "riskStatement", "riskCause", "potentialImpact", "informationSystemImpacted", "informationAssetImpacted",
      "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale",
      "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale",
      "riskOwner", "executiveApprover", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "targetDate",
    ]),
    controlImplementation: Object.freeze([...coveredKeys("control-implementation")]),
  }),
  2: Object.freeze({
    assessment: Object.freeze([...coveredKeys("assessment")]),
    risk: Object.freeze([
      "issueStatement", "riskStatement", "riskCause", "potentialImpact", "informationSystemImpacted", "informationAssetImpacted",
      "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale", "inherentRatingOverrideReason",
      "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale", "residualRatingOverrideReason",
      "riskOwner", "executiveApprover", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "targetDate",
    ]),
    controlImplementation: Object.freeze([...coveredKeys("control-implementation")]),
  }),
});

/**
 * 17.1's decision `fingerprintVersion` to the field set its snapshot was cut from. The fingerprint version is never
 * reused as the snapshot version, because it can change for a canonical-form reason with no field change.
 */
export const FINGERPRINT_TO_FIELD_SET: Readonly<Record<number, number>> = Object.freeze({ 1: 1, 2: 2 });

export type FieldComparisonState = "unchanged" | "changed" | "not-recorded";

export type FieldComparison = {
  key: string;
  state: FieldComparisonState;
  before: ContestSnapshotValue;
  after: ContestSnapshotValue;
};

export type ControlImplementationComparison = {
  id: string;
  controlNumber: string | null;
  controlName: string | null;
  state: "added" | "removed" | "changed" | "unchanged";
  fields: FieldComparison[];
};

export type SnapshotComparison = {
  fields: FieldComparison[];
  controlImplementations: ControlImplementationComparison[];
  /** Every field and control implementation unchanged; a not-recorded field is never claimed unchanged. */
  nothingChanged: boolean;
};

type RecordValue = Readonly<Record<string, unknown>>;

const CALENDAR_DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:$|T)/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isReference(value: ContestSnapshotValue): value is ContestSnapshotReference {
  return typeof value === "object" && value !== null;
}

/* The value a comparison reads: a reference by its documentId, a date by its calendar day, anything else as stored. */
function comparable(value: ContestSnapshotValue): string | number | boolean | null {
  if (isReference(value)) return `ref:${value.documentId}`;
  if (typeof value === "string") {
    const match = CALENDAR_DATE_PREFIX.exec(value);
    return match ? match[1] : value;
  }
  return value;
}

function sameValue(left: ContestSnapshotValue, right: ContestSnapshotValue): boolean {
  return comparable(left) === comparable(right);
}

function scopeKeys(set: FieldSet, kind: ContestSnapshot["target"]["kind"]): readonly string[] {
  if (kind === "assessment-field") return set.assessment;
  if (kind === "control-implementation") return set.controlImplementation;
  return set.risk;
}

/*
 * The fields of `now` the current set holds, in `now`'s order, each against `before`: a key `before` did not record is
 * `not-recorded`; a key `before` holds that the current set dropped is omitted.
 */
function compareFields(before: readonly ContestSnapshotField[], now: readonly ContestSnapshotField[], current: readonly string[]): FieldComparison[] {
  const held = new Set(current);
  const recorded = new Map(before.map((field) => [field.key, field.value]));
  return now.filter((field) => held.has(field.key)).map((field) => {
    if (!recorded.has(field.key)) return { key: field.key, state: "not-recorded" as const, before: null, after: field.value };
    const value = recorded.get(field.key) ?? null;
    return { key: field.key, state: sameValue(value, field.value) ? "unchanged" as const : "changed" as const, before: value, after: field.value };
  });
}

function onlyHeld(fields: readonly ContestSnapshotField[], current: readonly string[]): ContestSnapshotField[] {
  const held = new Set(current);
  return fields.filter((field) => held.has(field.key));
}

function compareImplementations(
  before: readonly ContestSnapshotControlImplementation[],
  now: readonly ContestSnapshotControlImplementation[],
  current: readonly string[],
): ControlImplementationComparison[] {
  const nowById = new Map(now.map((entry) => [entry.id, entry]));
  const beforeIds = new Set(before.map((entry) => entry.id));
  const out: ControlImplementationComparison[] = [];
  for (const recorded of before) {
    const present = nowById.get(recorded.id);
    if (present === undefined) {
      const fields = onlyHeld(recorded.fields, current).map((field) => ({ key: field.key, state: "changed" as const, before: field.value, after: null }));
      out.push({ id: recorded.id, controlNumber: recorded.controlNumber, controlName: recorded.controlName, state: "removed", fields });
      continue;
    }
    const fields = compareFields(recorded.fields, present.fields, current);
    out.push({
      id: recorded.id,
      controlNumber: present.controlNumber,
      controlName: present.controlName,
      state: fields.every((field) => field.state === "unchanged") ? "unchanged" : "changed",
      fields,
    });
  }
  for (const added of now) {
    if (beforeIds.has(added.id)) continue;
    const fields = onlyHeld(added.fields, current).map((field) => ({ key: field.key, state: "changed" as const, before: null, after: field.value }));
    out.push({ id: added.id, controlNumber: added.controlNumber, controlName: added.controlName, state: "added", fields });
  }
  return out;
}

/**
 * The stored `before` against `now`, a snapshot of the same target cut now, under the current field set
 * (`currentFieldSetVersion`, the current CONTEST_FIELD_SET_VERSION by default; `fieldSets` is FIELD_SETS unless a test
 * passes another table).
 */
export function compareSnapshot(input: {
  before: ContestSnapshot;
  now: ContestSnapshot;
  currentFieldSetVersion?: number;
  fieldSets?: Readonly<Record<number, FieldSet>>;
}): SnapshotComparison {
  const fieldSets = input.fieldSets ?? FIELD_SETS;
  const version = input.currentFieldSetVersion ?? CONTEST_FIELD_SET_VERSION;
  const set = fieldSets[version];
  if (set === undefined) throw new RangeError(`Field set version ${String(version)} is not known.`);
  const { before, now } = input;
  // Phase 18 (ruling 7): the stored snapshot compares under its own field set's keys on both sides, so a version-1
  // point or decision shows no row for a key its version never held; a key the current set dropped is still omitted.
  const own = Object.prototype.hasOwnProperty.call(fieldSets, before.fieldSetVersion) ? fieldSets[before.fieldSetVersion] : undefined;
  const within = (current: readonly string[], recorded: readonly string[] | undefined) => recorded === undefined ? current : current.filter((key) => recorded.includes(key));
  const fields = compareFields(before.fields, now.fields, within(scopeKeys(set, now.target.kind), own && scopeKeys(own, now.target.kind)));
  const controlImplementations = before.controlImplementations === undefined && now.controlImplementations === undefined
    ? []
    : compareImplementations(before.controlImplementations ?? [], now.controlImplementations ?? [], within(set.controlImplementation, own?.controlImplementation));
  const nothingChanged = fields.every((field) => field.state === "unchanged") && controlImplementations.every((entry) => entry.state === "unchanged");
  return { fields, controlImplementations, nothingChanged };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * A 17.1 decision snapshot, normalised
 * ------------------------------------------------------------------------------------------------------------------- */

/** One batched lookup's labels: people, systems and assets by documentId, and controls by documentId. */
export type DecisionSnapshotLabels = Readonly<{
  names: Readonly<Record<string, string>>;
  controls: Readonly<Record<string, Readonly<{ controlNumber: string; controlName: string }>>>;
}>;

/* The relation keys of a decision snapshot (documentId strings in its canonical form). */
const RISK_RELATION_KEYS: ReadonlySet<string> = new Set(["riskOwner", "executiveApprover", "treatmentOwner", "informationSystemImpacted", "informationAssetImpacted"]);

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function plainValue(value: unknown): ContestSnapshotValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") {
    const match = CALENDAR_DATE_PREFIX.exec(value);
    return match ? match[1] : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  return null;
}

function referenceValue(value: unknown, label: (documentId: string) => string | null): ContestSnapshotValue {
  const documentId = nonEmptyString(value);
  return documentId === null ? null : { documentId, label: label(documentId) };
}

/**
 * A 17.1 decision row's stored snapshot (decisionSnapshot's canonical form: relations as documentId strings, dates as
 * `YYYY-MM-DD`) as the contest envelope of its whole risk, through the field set its fingerprint version maps to, with
 * each relation's label from one batched lookup at read time. Null for an unknown fingerprint version or a snapshot
 * without its risk's identity.
 */
export function normaliseDecisionSnapshot(input: {
  snapshot: unknown;
  fingerprintVersion: number;
  assessmentId: string;
  labels: DecisionSnapshotLabels;
}): ContestSnapshot | null {
  const fieldSetVersion = FINGERPRINT_TO_FIELD_SET[input.fingerprintVersion];
  const set = fieldSetVersion === undefined ? undefined : FIELD_SETS[fieldSetVersion];
  const { snapshot, labels } = input;
  if (set === undefined || fieldSetVersion === undefined || !isRecord(snapshot)) return null;
  const riskId = nonEmptyString(snapshot.documentId);
  const riskNumber = nonEmptyString(snapshot.riskNumber);
  if (riskId === null || riskNumber === null) return null;
  const nameOf = (documentId: string): string | null => labels.names[documentId] ?? null;
  const fields = set.risk.map((key) => ({
    key,
    value: RISK_RELATION_KEYS.has(key) ? referenceValue(snapshot[key], nameOf) : plainValue(snapshot[key]),
  }));
  const listed = Array.isArray(snapshot.controlImplementations) ? snapshot.controlImplementations.filter(isRecord) : [];
  const controlImplementations: ContestSnapshotControlImplementation[] = [];
  for (const implementation of listed as RecordValue[]) {
    const id = nonEmptyString(implementation.documentId);
    if (id === null) continue;
    const controlId = nonEmptyString(implementation.control);
    const control = controlId === null ? undefined : labels.controls[controlId];
    controlImplementations.push({
      id,
      controlNumber: control?.controlNumber ?? null,
      controlName: control?.controlName ?? null,
      fields: set.controlImplementation.map((key) => ({
        key,
        value: key === "control"
          ? referenceValue(implementation.control, () => control?.controlName ?? null)
          : key === "controlOwner" ? referenceValue(implementation.controlOwner, nameOf) : plainValue(implementation[key]),
      })),
    });
  }
  return {
    schemaVersion: CONTEST_SNAPSHOT_SCHEMA_VERSION,
    fieldSetVersion,
    target: {
      kind: "risk", field: null, label: riskNumber, assessmentId: input.assessmentId, riskId, riskNumber,
      controlImplementationId: null, controlNumber: null, controlName: null,
    },
    fields,
    controlImplementations,
  };
}
