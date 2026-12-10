/*
 * Phase 22 (D-19; 22-UI-SPEC §7 and orchestrator amendment 1; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md):
 * the division and business unit lists' rules in one pure module. Labels compare case-insensitively with collapsed
 * whitespace (`toLowerCase()`, never a locale's, as the scale's reading does); a request's `division` and
 * `businessUnit` stay JDL strings, so an unchanged stored value is always accepted and a new one must name an active
 * entry; retiring a division retires the units active under it, and reinstating it restores only those. No Strapi import.
 */

export const LIST_LABEL_MAX_LENGTH = 100;

export type ListEntry = { id: string; label: string; position: number; isActive: boolean };
/** A business unit: `retiredWithDivision` marks a unit its division's retirement retired. */
export type BusinessUnitEntry = ListEntry & { retiredWithDivision: boolean };
export type DivisionEntry = ListEntry & { businessUnits: BusinessUnitEntry[] };

export type RequestListReason = "DIVISION_NOT_ON_LIST" | "BUSINESS_UNIT_NOT_ON_LIST";
export type RequestListValues = { division: string | null; businessUnit: string | null };
export type RequestListCheck =
  | { ok: true; values: RequestListValues }
  | { ok: false; reason: RequestListReason; field: "division" | "businessUnit" };

function collapse(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** A label as stored: trimmed with inner whitespace collapsed; null when empty, longer than 100 characters or not text. */
export function normaliseListLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const label = collapse(raw);
  return label === "" || label.length > LIST_LABEL_MAX_LENGTH ? null : label;
}

/** The comparison key of a label (or a recorded request value of any length): collapsed and lower-cased. */
export function listLabelKey(label: string): string {
  return collapse(label).toLowerCase();
}

/** The entry already holding the label (active or retired), other than `exceptId`; the caller passes one scope. */
export function findLabelClash<E extends { id: string; label: string }>(entries: readonly E[], label: string, exceptId?: string): E | null {
  const key = listLabelKey(label);
  return entries.find((entry) => entry.id !== exceptId && listLabelKey(entry.label) === key) ?? null;
}

type Incoming = { kind: "absent" } | { kind: "cleared" } | { kind: "value"; text: string } | { kind: "invalid" };

function incoming(record: Readonly<Record<string, unknown>>, key: string): Incoming {
  if (!Object.prototype.hasOwnProperty.call(record, key) || record[key] === undefined) return { kind: "absent" };
  const value = record[key];
  if (value === null) return { kind: "cleared" };
  if (typeof value !== "string") return { kind: "invalid" };
  return value.trim() === "" ? { kind: "cleared" } : { kind: "value", text: value };
}

function storedText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function sameKey(left: string | null, right: string): boolean {
  return left !== null && listLabelKey(left) === listLabelKey(right);
}

function activeDivision(divisions: readonly DivisionEntry[], label: string): DivisionEntry | null {
  const key = listLabelKey(label);
  return divisions.find((division) => division.isActive && listLabelKey(division.label) === key) ?? null;
}

function activeUnit(division: DivisionEntry | null, label: string): BusinessUnitEntry | null {
  if (division === null) return null;
  const key = listLabelKey(label);
  return division.businessUnits.find((unit) => unit.isActive && listLabelKey(unit.label) === key) ?? null;
}

/**
 * The request field rule (D-19). Each field the body carries is, in order: absent (the stored value stays), null or
 * blank (cleared), equal by `listLabelKey` to the stored value (accepted unchanged, as recorded), or new: a new
 * division must be an active division, and a new business unit an active unit of the request's division, each
 * returned as the list's label. A changed division re-checks the business unit the request carries, so a unit never
 * stays under a division it is not listed in.
 */
export function checkRequestListValues(input: {
  stored: Readonly<{ division?: string | null; businessUnit?: string | null }>;
  next: Readonly<{ division?: string | null; businessUnit?: string | null }>;
  divisions: readonly DivisionEntry[];
}): RequestListCheck {
  const storedDivision = storedText(input.stored.division);
  const storedUnit = storedText(input.stored.businessUnit);
  const next = input.next as Readonly<Record<string, unknown>>;

  const divisionIn = incoming(next, "division");
  let division: string | null;
  let divisionChanged = false;
  if (divisionIn.kind === "absent") division = storedDivision;
  else if (divisionIn.kind === "invalid") return { ok: false, reason: "DIVISION_NOT_ON_LIST", field: "division" };
  else if (divisionIn.kind === "cleared") {
    division = null;
    divisionChanged = storedDivision !== null;
  } else if (sameKey(storedDivision, divisionIn.text)) division = storedDivision;
  else {
    const entry = activeDivision(input.divisions, divisionIn.text);
    if (entry === null) return { ok: false, reason: "DIVISION_NOT_ON_LIST", field: "division" };
    division = entry.label;
    divisionChanged = true;
  }

  const unitIn = incoming(next, "businessUnit");
  const refuseUnit: RequestListCheck = { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" };
  let candidate: string | null;
  if (unitIn.kind === "invalid") return refuseUnit;
  if (unitIn.kind === "cleared") return { ok: true, values: { division, businessUnit: null } };
  if (unitIn.kind === "absent") {
    if (!divisionChanged || storedUnit === null) return { ok: true, values: { division, businessUnit: storedUnit } };
    candidate = storedUnit;
  } else {
    if (!divisionChanged && sameKey(storedUnit, unitIn.text)) return { ok: true, values: { division, businessUnit: storedUnit } };
    candidate = unitIn.text;
  }
  const unit = activeUnit(division === null ? null : activeDivision(input.divisions, division), candidate);
  return unit === null ? refuseUnit : { ok: true, values: { division, businessUnit: unit.label } };
}

/** The units a division's retirement retires with it (each then marked `retiredWithDivision: true`): its active ones. */
export function retireDivisionCascade(units: readonly BusinessUnitEntry[]): string[] {
  return units.filter((unit) => unit.isActive).map((unit) => unit.id);
}

/** The units a division's reinstatement reinstates: only those retired with it, never those retired separately before. */
export function reinstateDivisionCascade(units: readonly BusinessUnitEntry[]): string[] {
  return units.filter((unit) => unit.retiredWithDivision).map((unit) => unit.id);
}

/**
 * The active entries' order after moving one to a position (clamped to the end), renumbered 0..n-1. Null when the
 * entry is not active in the list or the position is not a non-negative integer.
 */
export function movePosition(entries: readonly ListEntry[], id: string, position: number): Array<{ id: string; position: number }> | null {
  if (!Number.isInteger(position) || position < 0) return null;
  const active = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.isActive)
    .sort((left, right) => left.entry.position - right.entry.position || left.index - right.index)
    .map(({ entry }) => entry.id);
  const from = active.indexOf(id);
  if (from < 0) return null;
  active.splice(from, 1);
  active.splice(Math.min(position, active.length), 0, id);
  return active.map((entryId, index) => ({ id: entryId, position: index }));
}
