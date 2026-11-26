/*
 * The web's mirror of Strapi's value conversion (`apps/backend/src/csrm/spreadsheets/value-convert.ts`, 19-03 with 18-02's
 * seven kinds; D-19, D-22; 19 D-29). A pasted cell converts by the same rules and with the same issue codes and messages
 * as an imported one: trimmed once, `#CLEAR` empties an optional field on an update and is blank on a create, the
 * neutraliser's mark is stripped first, dates read `d/m/yyyy`, `dd/mm/yyyy`, `yyyy-mm-dd` or an Excel serial, scale levels
 * read a label in any case or a score 1 to 5, ratings a label in any case, and people, linked records and controls are
 * looked up and never guessed between several (pilot amendment 16's linked-record lines). The scale is the served one
 * (D-20): the web holds no scale of its own. `risk-value-convert.test.ts` proves every `conversions` case of the shared
 * fixture (`apps/backend/tests/fixtures/risk-table-parity.json`) converts identically.
 *
 * Each pasted column's kind comes from the risk import's own spec, `riskImportColumns("assessment-risks")` (18-08), matched
 * to the grid column by its field, so a paste and an import read one served vocabulary (T-18-75); the grid's Mitigation
 * controls column takes control numbers, as `assessment-mitigation-controls`' `Control number` does, added as planned
 * controls. Strapi re-validates every cell on save. Pure and zod-free (08-13); it loads with the paste preview, on demand.
 */

import { riskImportColumns, type RiskImportColumnSpec } from '@/features/exports/export-vocabulary';
import { stripNeutraliserMark } from '@/lib/spreadsheets/neutralise';
import type { ServedScale } from './risk-scale-domain';

export const CLEAR_TOKEN = '#CLEAR';

export type PasteValueKind = 'text' | 'flag' | 'enum' | 'date' | 'likelihood' | 'consequence' | 'rating' | 'person' | 'record' | 'controls';

/** One pasted column as the converters read it (Strapi's ImportValueColumn). */
export type PasteColumnSpec = {
  readonly field: string;
  readonly label: string;
  readonly kind: PasteValueKind;
  readonly required: boolean;
  readonly maxLength: number;
  readonly values?: readonly string[];
  readonly recordKind?: string;
};

export type PasteIssueCode =
  | 'CLEAR_REQUIRED' | 'INVALID_BOOLEAN' | 'INVALID_ENUM' | 'VALUE_TOO_LONG' | 'DATE_INVALID' | 'SCALE_VALUE_INVALID'
  | 'PERSON_NOT_FOUND' | 'PERSON_AMBIGUOUS' | 'RECORD_NOT_FOUND' | 'CONTROL_NOT_FOUND';

export type ConvertedPasteCell =
  | { readonly kind: 'value'; readonly value: string | boolean | readonly string[] }
  | { readonly kind: 'blank' }
  | { readonly kind: 'clear' }
  | { readonly kind: 'issue'; readonly code: PasteIssueCode; readonly message: string };

export type LookupResult =
  | { readonly kind: 'match'; readonly id: string; readonly label: string }
  | { readonly kind: 'none' }
  | { readonly kind: 'many' };

/** The lookups the person, record and controls kinds read, resolved by the table before conversion. */
export type PasteLookups = {
  readonly person?: (name: string) => LookupResult;
  readonly record?: (kind: string, name: string) => LookupResult;
  readonly control?: (number: string) => LookupResult;
};

export type PasteConvertContext = {
  readonly mode: 'create' | 'update';
  readonly lookups?: PasteLookups;
  /** Absent is a paste: it decides only where a person is sent to choose between several records. */
  readonly source?: 'paste' | 'import';
  /** The served scale (D-20); without it a level or a rating keeps its text, as a typed cell does. */
  readonly scale?: ServedScale | null;
};

const LOCALE = 'en-AU';
const TRUE_WORDS = new Set(['yes', 'y', 'true']);
const FALSE_WORDS = new Set(['no', 'n', 'false']);

const issue = (code: PasteIssueCode, message: string): ConvertedPasteCell => ({ kind: 'issue', code, message });

const DATE_MESSAGE = 'Enter a date as dd/mm/yyyy, for example 30/11/2026.';
const SCALE_MESSAGE = 'Choose a level from the scale.';
const DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const SERIAL = /^\d{1,7}$/;
const SCORE = /^[1-5]$/;
const EXCEL_SERIAL_MAX = 2_958_465;
const DAY_MS = 86_400_000;

function calendarDate(year: number, month: number, day: number): string | null {
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
  return day <= days ? `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null;
}

/** An Excel serial's calendar date: serial 1 is 1900-01-01, and serial 60 is Excel's fictitious 29 February 1900. */
function excelSerialDate(serial: number): string | null {
  if (serial < 1 || serial > EXCEL_SERIAL_MAX || serial === 60) return null;
  const epoch = serial < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  return new Date(epoch + serial * DAY_MS).toISOString().slice(0, 10);
}

function convertDate(text: string): ConvertedPasteCell {
  const dayFirst = DAY_FIRST.exec(text);
  const iso = dayFirst ? null : ISO_DATE.exec(text);
  const date = dayFirst
    ? calendarDate(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]))
    : iso
      ? calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
      : SERIAL.test(text) ? excelSerialDate(Number(text)) : null;
  return date === null ? issue('DATE_INVALID', DATE_MESSAGE) : { kind: 'value', value: date };
}

function convertText(text: string, column: PasteColumnSpec): ConvertedPasteCell {
  if (text.length > column.maxLength) return issue('VALUE_TOO_LONG', `${column.label} must be at most ${column.maxLength} characters.`);
  return { kind: 'value', value: text };
}

function convertLevel(text: string, kind: 'likelihood' | 'consequence' | 'rating', scale: ServedScale): ConvertedPasteCell {
  const folded = text.toLowerCase();
  if (kind === 'rating') {
    const band = scale.bands.find((entry) => entry.rating.toLowerCase() === folded);
    return band ? { kind: 'value', value: band.rating } : issue('SCALE_VALUE_INVALID', SCALE_MESSAGE);
  }
  const levels = kind === 'likelihood' ? scale.likelihoods : scale.consequences;
  const level = SCORE.test(text) ? levels.find((entry) => entry.score === Number(text)) : levels.find((entry) => entry.label.toLowerCase() === folded);
  return level ? { kind: 'value', value: level.label } : issue('SCALE_VALUE_INVALID', SCALE_MESSAGE);
}

function lookupOf<K extends keyof PasteLookups>(context: PasteConvertContext, name: K, kind: PasteValueKind): NonNullable<PasteLookups[K]> {
  const lookup = context.lookups?.[name];
  if (typeof lookup !== 'function') throw new Error(`The ${kind} converter needs the ${name} lookup.`);
  return lookup as NonNullable<PasteLookups[K]>;
}

/* Pilot amendment 16 (ruling E-3): a linked record is named by what its column links, never as "record". */
const recordNoun = (recordKind: string): string => recordKind.replace(/-/g, ' ').toLowerCase();

const CONTROL_SEPARATOR = /;|\r\n|\r|\n/;
const CONTROL_TITLE = ' · ';

function convertKind(text: string, column: PasteColumnSpec, context: PasteConvertContext): ConvertedPasteCell {
  switch (column.kind) {
    case 'text': return convertText(text, column);
    case 'flag': {
      const word = text.toLocaleLowerCase(LOCALE);
      if (TRUE_WORDS.has(word)) return { kind: 'value', value: true };
      if (FALSE_WORDS.has(word)) return { kind: 'value', value: false };
      return issue('INVALID_BOOLEAN', `${column.label} must be Yes or No. Y, N, TRUE and FALSE also work.`);
    }
    case 'enum': {
      const values = column.values ?? [];
      const wanted = text.toLocaleLowerCase(LOCALE);
      const canonical = values.find((candidate) => candidate.toLocaleLowerCase(LOCALE) === wanted);
      if (canonical === undefined) return issue('INVALID_ENUM', `${column.label} must be one of: ${values.join(', ')}.`);
      return convertText(canonical, column);
    }
    case 'date': return convertDate(text);
    case 'likelihood':
    case 'consequence':
    case 'rating':
      return context.scale ? convertLevel(text, column.kind, context.scale) : { kind: 'value', value: text };
    case 'person': {
      const found = lookupOf(context, 'person', column.kind)(text);
      if (found.kind === 'match') return { kind: 'value', value: found.id };
      if (found.kind === 'many') return issue('PERSON_AMBIGUOUS', `More than one person is called “${text}”. Choose in the cell after pasting.`);
      return issue('PERSON_NOT_FOUND', `No one eligible is called “${text}”.`);
    }
    case 'record': {
      const lookup = lookupOf(context, 'record', column.kind);
      if (typeof column.recordKind !== 'string' || column.recordKind === '') throw new Error(`The record converter needs the column's record kind (${column.field}).`);
      const found = lookup(column.recordKind, text);
      if (found.kind === 'match') return { kind: 'value', value: found.id };
      const noun = recordNoun(column.recordKind);
      if (found.kind === 'many') {
        const choose = context.source === 'import' ? 'Choose in the risk table after the import.' : 'Choose in the cell after pasting.';
        return issue('RECORD_NOT_FOUND', `More than one ${noun} is called “${text}”. ${choose}`);
      }
      return issue('RECORD_NOT_FOUND', `No ${noun} is called “${text}”.`);
    }
    case 'controls': {
      const lookup = lookupOf(context, 'control', column.kind);
      const ids: string[] = [];
      for (const number of controlNumbers(text)) {
        const found = lookup(number);
        if (found.kind !== 'match') return issue('CONTROL_NOT_FOUND', `${number} isn’t a control in the library.`);
        if (!ids.includes(found.id)) ids.push(found.id);
      }
      return ids.length === 0 ? { kind: 'blank' } : { kind: 'value', value: ids };
    }
  }
}

/** The control numbers a controls cell names: split on `;` and line breaks, each before ` · ` when a title follows. */
export function controlNumbers(text: string): string[] {
  return text.split(CONTROL_SEPARATOR).flatMap((token) => {
    const trimmed = token.trim();
    if (trimmed === '') return [];
    const titleAt = trimmed.indexOf(CONTROL_TITLE);
    return [(titleAt < 0 ? trimmed : trimmed.slice(0, titleAt)).trim()];
  });
}

/** The text a lookup reads for a cell: trimmed, the neutraliser's mark stripped, or null when it needs no lookup. */
export function lookupText(raw: string | number | boolean | null): string | null {
  if (raw === null || typeof raw === 'boolean') return null;
  const trimmed = (typeof raw === 'number' ? String(raw) : raw).trim();
  if (trimmed === '' || trimmed.toLocaleUpperCase(LOCALE) === CLEAR_TOKEN) return null;
  return stripNeutraliserMark(trimmed);
}

/** One pasted cell of one column, as Strapi's convertCell reads an imported one. */
export function convertPastedCell(raw: string | number | boolean | null, column: PasteColumnSpec, context: PasteConvertContext): ConvertedPasteCell {
  if (raw === null) return { kind: 'blank' };
  if (typeof raw === 'boolean' && column.kind === 'flag') return { kind: 'value', value: raw };
  const typed = typeof raw === 'boolean' ? (raw ? 'TRUE' : 'FALSE') : typeof raw === 'number' ? String(raw) : raw;
  const trimmed = typed.trim();
  if (trimmed === '') return { kind: 'blank' };
  if (trimmed.toLocaleUpperCase(LOCALE) === CLEAR_TOKEN) {
    if (column.required) return issue('CLEAR_REQUIRED', `${column.label} is required, so #CLEAR can’t empty it.`);
    return context.mode === 'update' ? { kind: 'clear' } : { kind: 'blank' };
  }
  return convertKind(stripNeutraliserMark(trimmed), column, context);
}

/* ---- Each grid column's pasted kind, from the risk import's spec (18-08) ---- */

/*
 * The bulk save's own bounds (X1's `Use {n} characters or fewer.`), so a pasted cell is refused before it is sent: the long
 * text fields at 65,535 characters, as `risk_changes` bounds them (18-REVIEW BB-02, R2; record 3's Bounds), the two
 * category fields at their stored 255, and an override reason at 500.
 */
const SAVE_TEXT_MAX_LENGTH = 65_535;
const CATEGORY_MAX_LENGTH = 255;
const CATEGORY_FIELDS: ReadonlySet<string> = new Set(['riskCategory', 'riskSubCategory']);
const OVERRIDE_REASON_MAX_LENGTH = 500;

function textMaxLength(field: string): number {
  if (field.endsWith('OverrideReason')) return OVERRIDE_REASON_MAX_LENGTH;
  return CATEGORY_FIELDS.has(field) ? CATEGORY_MAX_LENGTH : SAVE_TEXT_MAX_LENGTH;
}

const asSpec = (column: RiskImportColumnSpec, label: string): PasteColumnSpec => ({
  field: column.field,
  label,
  kind: column.kind === 'boolean' ? 'flag' : column.kind,
  required: column.required,
  maxLength: column.kind === 'text' ? textMaxLength(column.field) : column.maxLength,
  ...(column.values ? { values: column.values } : {}),
  ...(column.recordKind ? { recordKind: column.recordKind } : {}),
});

/**
 * The pasted kind of a grid column by its field, read from `riskImportColumns("assessment-risks")`, or, for the
 * Mitigation controls column, `assessment-mitigation-controls`' control number, read as controls; null for a field the
 * risk import does not write.
 */
export function pasteColumnSpec(field: string, label: string): PasteColumnSpec | null {
  if (field === 'mitigationControls') {
    const control = riskImportColumns('assessment-mitigation-controls').columns.find((column) => column.field === 'controlNumber');
    return control ? { field, label, kind: 'controls', required: false, maxLength: SAVE_TEXT_MAX_LENGTH } : null;
  }
  if (field === 'riskNumber') return null;
  const column = riskImportColumns('assessment-risks').columns.find((candidate) => candidate.field === field);
  return column ? asSpec(column, label) : null;
}

/** The names a header row may call a field by: the risk import's label and aliases. */
export function pasteColumnNames(field: string): readonly string[] {
  const column = riskImportColumns('assessment-risks').columns.find((candidate) => candidate.field === field);
  return column ? [column.label, ...(column.aliases ?? [])] : [];
}
