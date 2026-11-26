/*
 * The paste preview's model (18-UI-SPEC §3.6, §12 X2; D-19, D-22; X-55): what a placed paste changes, cell by cell, once
 * its people, linked records and controls are looked up. Each placed cell converts with the web's mirror of Strapi's
 * converters (risk-value-convert.ts); a value equal to the cell's current one is no change; an issue keeps its row with
 * family X's reason in place of its new value; a pasted rating that departs from the rating its stage derives asks for
 * a reason (1 to 500 characters) and is an error until it has one. Applying puts the valid changes into the change set
 * as one step; a paste past the save's bounds (1,000,000 bytes, 1,000 risks) is refused before any table shows. Pure and
 * zod-free (08-13); it loads with the preview, on demand.
 */

import { riskCellReasonCopy, riskTablePasteCopy } from '@/lib/api/risk-table-refusal-copy';
import type { PasteMapping, PasteTarget } from './risk-table-clipboard';
import { formatTableDate } from './risk-table-columns';
import {
  addNewRow,
  addPlannedControl,
  applyCellEdits,
  exceedsRequestLimit,
  type CellEdit,
  type CellValue,
  type ChangeSet,
  type StoredRow,
} from './risk-table-domain';
import { deriveFromServedScale, OVERRIDE_REASON_MAX_LENGTH, RATING_STAGE_FIELDS, stageFieldOf, type RatingStage, type ServedScale } from './risk-scale-domain';
import { controlNumbers, convertPastedCell, lookupText, type LookupResult, type PasteColumnSpec, type PasteLookups } from './risk-value-convert';

/** A visible column the paste can write, with its pasted kind (risk-value-convert.ts's pasteColumnSpec). */
export type PreviewColumn = { readonly key: string; readonly header: string; readonly spec: PasteColumnSpec };

/** A shown row as the preview reads it: its number, and each field's current display and value. */
export type PreviewRow = {
  readonly riskNumber: string;
  readonly display: (columnKey: string) => string | null;
  /** The field's value now: the unsaved edit's, else the stored one. */
  readonly value: (field: string) => CellValue;
  /** The control numbers already on the risk (case ignored), and the library controls the change set adds, by id. */
  readonly controlNumbers: readonly string[];
  readonly controlIds: readonly string[];
};

/** One row of the preview's table: a changed cell, or a cell that needs attention. */
export type PreviewCell = {
  readonly id: string;
  readonly target: PasteTarget;
  readonly field: string;
  /** `{risk number} · {column}`, or `New risk {i} · {column}`. */
  readonly cell: string;
  readonly current: string;
  /** The new value as the cell will show it, or null for an error. */
  readonly next: string | null;
  /** The pasted text, when the value was converted from it (`Pasted as “{raw}”`). */
  readonly pastedAs: string | null;
  /** Family X's reason, when the cell needs attention. */
  readonly error: string | null;
  /** A rating that departs from its stage's derived rating: the stage and the derived rating it overrides. */
  readonly override: { readonly stage: RatingStage; readonly derived: string; readonly key: string } | null;
  /** The edits applying this cell makes (the value, and an override's reason), or controls to add. */
  readonly edits: readonly { readonly field: string; readonly value: CellValue; readonly label: string | null }[];
  readonly controls: readonly { readonly controlId: string; readonly label: string }[];
};

export type PastePreview = {
  readonly cells: readonly PreviewCell[];
  readonly changes: number;
  readonly errors: number;
  /** The risks the paste changes or adds. */
  readonly risks: number;
  readonly newRows: number;
};

export type PasteRefusal = { readonly refusal: string };

/** What the lookups have to resolve: each distinct name per kind, as typed. */
export type PasteLookupNeeds = { readonly people: readonly string[]; readonly records: Readonly<Record<string, readonly string[]>>; readonly controls: readonly string[] };

const keyOf = (text: string): string => text.trim().toLocaleLowerCase('en-AU');

/** The names a mapping's cells need looked up, each once, as first typed. */
export function pasteLookupNeeds(mapping: PasteMapping, columns: ReadonlyMap<string, PreviewColumn>): PasteLookupNeeds {
  const people = new Map<string, string>();
  const records = new Map<string, Map<string, string>>();
  const controls = new Map<string, string>();
  for (const placement of mapping.placements) {
    const spec = columns.get(placement.columnKey)?.spec;
    const text = lookupText(placement.raw);
    if (!spec || text === null) continue;
    if (spec.kind === 'person') {
      if (!people.has(keyOf(text))) people.set(keyOf(text), text);
    } else if (spec.kind === 'record' && spec.recordKind) {
      const names = records.get(spec.recordKind) ?? new Map<string, string>();
      if (!names.has(keyOf(text))) names.set(keyOf(text), text);
      records.set(spec.recordKind, names);
    } else if (spec.kind === 'controls') {
      for (const number of controlNumbers(text)) if (!controls.has(keyOf(number))) controls.set(keyOf(number), number);
    }
  }
  return {
    people: [...people.values()],
    records: Object.fromEntries([...records].map(([kind, names]) => [kind, [...names.values()]])),
    controls: [...controls.values()],
  };
}

/** The resolved lookups, keyed as the needs named them (case and surrounding spaces ignored). */
export type ResolvedLookups = {
  readonly people: ReadonlyMap<string, LookupResult>;
  readonly records: ReadonlyMap<string, ReadonlyMap<string, LookupResult>>;
  readonly controls: ReadonlyMap<string, LookupResult>;
};

const NONE: LookupResult = { kind: 'none' };

export function pasteLookups(resolved: ResolvedLookups): PasteLookups {
  return {
    person: (name) => resolved.people.get(keyOf(name)) ?? NONE,
    record: (kind, name) => resolved.records.get(kind)?.get(keyOf(name)) ?? NONE,
    control: (number) => resolved.controls.get(keyOf(number)) ?? NONE,
  };
}

/** An exact match among a search's answers by name (case ignored): one is a match, several are never guessed between. */
export function exactMatch(name: string, found: readonly { readonly id: string; readonly label: string; readonly key?: string }[]): LookupResult {
  const wanted = keyOf(name);
  const matches = found.filter((entry) => keyOf(entry.key ?? entry.label) === wanted);
  if (matches.length === 0) return NONE;
  return matches.length === 1 ? { kind: 'match', id: matches[0]!.id, label: matches[0]!.label } : { kind: 'many' };
}

const targetKey = (target: PasteTarget): string => ('rowId' in target ? `row:${target.rowId}` : `new:${target.newIndex}`);

const textOf = (value: CellValue): string | null => (value === null || value.trim() === '' ? null : value.trim());

/** Family X's reason for a converter's issue (§12 X1, X2, pilot amendment 16). */
function issueReason(code: string, message: string, raw: string, column: PreviewColumn): string {
  const value = lookupText(raw) ?? raw.trim();
  switch (code) {
    case 'PERSON_NOT_FOUND': return riskTablePasteCopy({ case: 'no-person', value }).body;
    case 'PERSON_AMBIGUOUS': return riskTablePasteCopy({ case: 'several-people', value }).body;
    case 'INVALID_ENUM': return riskCellReasonCopy('VALUE_NOT_ALLOWED', { field: column.spec.field, label: column.header }).body;
    case 'VALUE_TOO_LONG': return riskCellReasonCopy('VALUE_TOO_LONG', { field: column.spec.field, label: column.header }).body;
    case 'DATE_INVALID': return riskCellReasonCopy('DATE_INVALID', { field: column.spec.field, label: column.header }).body;
    case 'SCALE_VALUE_INVALID': return riskCellReasonCopy('SCALE_VALUE_INVALID', { field: column.spec.field, label: column.header }).body;
    default: return message;
  }
}

/** Builds the preview of a placed paste from its resolved lookups and the reasons typed for its overrides. */
export function buildPastePreview({ mapping, columns, rows, scale, lookups, reasons = {} }: {
  mapping: PasteMapping;
  columns: ReadonlyMap<string, PreviewColumn>;
  rows: ReadonlyMap<string, PreviewRow>;
  scale: ServedScale | null;
  lookups: PasteLookups;
  /** The reasons typed in the preview for its overrides, by the override's key. */
  reasons?: Readonly<Record<string, string>>;
}): PastePreview {
  const cells: PreviewCell[] = [];
  /* The values the paste gives each target, by field, for a stage's derived rating. */
  const pasted = new Map<string, Map<string, CellValue>>();
  const pending: { cell: Omit<PreviewCell, 'override' | 'error'> & { error: string | null }; value: CellValue; target: PasteTarget; column: PreviewColumn }[] = [];

  for (const unknown of mapping.unknownRiskNumbers) {
    cells.push({
      id: `unknown:${unknown}`,
      target: { newIndex: 0 },
      field: 'riskNumber',
      cell: `${unknown} · Risk number`,
      current: '',
      next: null,
      pastedAs: null,
      error: riskTablePasteCopy({ case: 'unknown-risk', value: unknown }).body,
      override: null,
      edits: [],
      controls: [],
    });
  }

  for (const placement of mapping.placements) {
    const column = columns.get(placement.columnKey);
    if (!column) continue;
    const row = 'rowId' in placement.target ? rows.get(placement.target.rowId) : undefined;
    if ('rowId' in placement.target && !row) continue;
    const number = row ? row.riskNumber : `New risk ${'newIndex' in placement.target ? placement.target.newIndex : 0}`;
    const id = `${targetKey(placement.target)}|${column.key}`;
    const base = { id, target: placement.target, field: column.spec.field, cell: `${number} · ${column.header}`, current: row?.display(column.key) ?? 'Not set' };
    const converted = convertPastedCell(placement.raw, column.spec, { mode: row ? 'update' : 'create', lookups, scale });
    if (converted.kind === 'blank') continue;
    if (converted.kind === 'issue') {
      cells.push({ ...base, next: null, pastedAs: null, error: issueReason(converted.code, converted.message, placement.raw, column), override: null, edits: [], controls: [] });
      continue;
    }
    const raw = placement.raw.trim();
    if (column.spec.kind === 'controls') {
      const added: { controlId: string; label: string }[] = [];
      for (const number of controlNumbers(lookupText(raw) ?? '')) {
        const found = lookups.control?.(number);
        if (found?.kind !== 'match' || added.some((entry) => entry.controlId === found.id)) continue;
        if ((row?.controlNumbers ?? []).includes(keyOf(number)) || (row?.controlIds ?? []).includes(found.id)) continue;
        added.push({ controlId: found.id, label: found.label });
      }
      if (added.length === 0) continue;
      cells.push({ ...base, next: added.map((entry) => entry.label).join('; '), pastedAs: null, error: null, override: null, edits: [], controls: added });
      continue;
    }
    const value: CellValue = converted.kind === 'clear' ? null : typeof converted.value === 'boolean' ? String(converted.value) : (converted.value as string);
    if (row && textOf(row.value(column.spec.field)) === textOf(value)) continue;
    const label = labelOf(column, value, lookups, raw);
    const byField = pasted.get(targetKey(placement.target)) ?? new Map<string, CellValue>();
    byField.set(column.spec.field, value);
    pasted.set(targetKey(placement.target), byField);
    pending.push({
      cell: { ...base, next: label ?? 'Not set', pastedAs: label !== null && label !== raw ? raw : null, error: null, edits: [{ field: column.spec.field, value, label }], controls: [] },
      value,
      target: placement.target,
      column,
    });
  }

  for (const entry of pending) {
    const at = stageFieldOf(entry.column.spec.field);
    if (!scale || !at || at.kind !== 'rating' || entry.value === null) {
      cells.push({ ...entry.cell, override: null });
      continue;
    }
    const fields = RATING_STAGE_FIELDS[at.stage];
    const values = pasted.get(targetKey(entry.target));
    const row = 'rowId' in entry.target ? rows.get(entry.target.rowId) : undefined;
    const valueOf = (field: string): CellValue => (values?.has(field) ? values.get(field) ?? null : row?.value(field) ?? null);
    const derived = deriveFromServedScale(scale, valueOf(fields.likelihood), valueOf(fields.consequence))?.rating ?? null;
    if (derived === null) {
      cells.push({ ...entry.cell, next: null, pastedAs: null, error: riskCellReasonCopy('RATING_SCALE_VALUES_REQUIRED', { field: fields.rating, label: entry.column.header }).body, override: null, edits: [] });
      continue;
    }
    if (derived === entry.value) {
      cells.push({ ...entry.cell, override: null });
      continue;
    }
    const key = `${entry.cell.id}|reason`;
    const pastedReason = textOf(values?.get(fields.overrideReason) ?? null);
    const typed = reasons[key]?.trim() ?? '';
    const reason = pastedReason ?? (typed === '' ? null : typed);
    const override = { stage: at.stage, derived, key };
    if (reason === null) {
      cells.push({ ...entry.cell, error: riskCellReasonCopy('RATING_OVERRIDE_REASON_REQUIRED', { field: fields.rating, label: entry.column.header, derived }).body, override });
      continue;
    }
    if (reason.length > OVERRIDE_REASON_MAX_LENGTH) {
      cells.push({ ...entry.cell, error: riskCellReasonCopy('VALUE_TOO_LONG', { field: fields.overrideReason, label: entry.column.header }).body, override });
      continue;
    }
    const edits = pastedReason === null ? [...entry.cell.edits, { field: fields.overrideReason, value: reason, label: reason }] : entry.cell.edits;
    cells.push({ ...entry.cell, edits, override });
  }

  const errors = cells.filter((cell) => cell.error !== null).length;
  const targets = new Set(cells.filter((cell) => !cell.id.startsWith('unknown:')).map((cell) => targetKey(cell.target)));
  const newRows = new Set(cells.filter((cell) => cell.error === null && 'newIndex' in cell.target).map((cell) => targetKey(cell.target))).size;
  return { cells, changes: cells.length, errors, risks: targets.size, newRows };
}

function labelOf(column: PreviewColumn, value: CellValue, lookups: PasteLookups, raw: string): string | null {
  if (value === null) return null;
  const text = lookupText(raw) ?? raw;
  switch (column.spec.kind) {
    case 'date': return formatTableDate(value);
    case 'person': {
      const found = lookups.person?.(text);
      return found?.kind === 'match' ? found.label : value;
    }
    case 'record': {
      const found = column.spec.recordKind ? lookups.record?.(column.spec.recordKind, text) : undefined;
      return found?.kind === 'match' ? found.label : value;
    }
    default: return value;
  }
}

/** The change set with the preview's valid changes in it: one step, the new risks added in order. */
export function applyPastePreview(set: ChangeSet, preview: PastePreview, rows: ReadonlyMap<string, PreviewRow>): { set: ChangeSet; first: { rowId: string; field: string } | null } {
  const valid = preview.cells.filter((cell) => cell.error === null && !cell.id.startsWith('unknown:'));
  let next = set;
  const edits: CellEdit[] = [];
  const newKeys = new Map<number, string>();
  const newFields = new Map<number, Record<string, CellValue>>();
  for (const cell of valid) {
    if ('newIndex' in cell.target) {
      const fields = newFields.get(cell.target.newIndex) ?? {};
      for (const edit of cell.edits) fields[edit.field] = edit.value;
      newFields.set(cell.target.newIndex, fields);
    }
  }
  for (const index of [...new Set(valid.flatMap((cell) => ('newIndex' in cell.target ? [cell.target.newIndex] : [])))].sort((a, b) => a - b)) {
    const added = addNewRow(next, newFields.get(index) ?? {});
    next = added.set;
    newKeys.set(index, added.key);
  }
  let first: { rowId: string; field: string } | null = null;
  for (const cell of valid) {
    const rowId = 'rowId' in cell.target ? cell.target.rowId : newKeys.get(cell.target.newIndex)!;
    first ??= { rowId, field: cell.field };
    if ('rowId' in cell.target) {
      const row = rows.get(cell.target.rowId);
      for (const edit of cell.edits) edits.push({ rowId, field: edit.field, value: edit.value, current: row?.value(edit.field) ?? null, label: edit.label });
    }
    for (const control of cell.controls) next = addPlannedControl(next, { rowId, controlId: control.controlId, label: control.label });
  }
  return { set: applyCellEdits(next, edits), first };
}

/** The most risks an assessment holds (ASSESSMENT_RISK_LIMIT). */
export const ASSESSMENT_RISK_CAP = 1_000;

/**
 * The bounds a paste must keep before its table shows (research Answer 3; §12 X2): the risks it would make, and the
 * save's bytes with every one of its changes in the change set.
 */
export function pasteRefusal({ set, preview, rows, storedRows, riskCount }: { set: ChangeSet; preview: PastePreview; rows: ReadonlyMap<string, PreviewRow>; storedRows: readonly StoredRow[]; riskCount: number }): PasteRefusal | null {
  const total = riskCount + set.newRows.length + preview.newRows;
  if (total > ASSESSMENT_RISK_CAP) return { refusal: riskTablePasteCopy({ case: 'too-many-risks', total }).body };
  if (exceedsRequestLimit(applyPastePreview(set, preview, rows).set, storedRows)) return { refusal: PASTE_BYTES_REFUSAL };
  return null;
}

/** The byte bound's refusal in the preview (research Answer 3; record 3's Bounds, approved at G-6). */
export const PASTE_BYTES_REFUSAL = 'Save your changes first, then paste the rest.';

/** The cap a placed paste would pass before any lookup runs: the rows it adds. */
export function pasteRowCapRefusal(mapping: PasteMapping, set: ChangeSet, riskCount: number): PasteRefusal | null {
  const total = riskCount + set.newRows.length + mapping.newRows;
  return total > ASSESSMENT_RISK_CAP ? { refusal: riskTablePasteCopy({ case: 'too-many-risks', total }).body } : null;
}
