import type { ImportCell } from "./import-file";
import { stripNeutraliserMark } from "../../platform/spreadsheets/neutralise";
import { CONSEQUENCES, LIKELIHOODS, readScaleValue, type ScaleKind } from "../risk-scale";

/*
 * Value conversion for imports (19-03; D-28, D-29, docs/contract-gaps/phase-19-import-tolerance.md "Values"). One
 * cell becomes a value, a blank, a clear or an issue:
 *
 * - every cell is trimmed once; a workbook number in a text column is its text; a workbook boolean fills a flag;
 * - `#CLEAR`, in any case and as the whole trimmed cell, empties an optional field on an update, equals blank on a
 *   create, and is an issue on a required field;
 * - text loses the neutraliser's mark (its exact inverse, neutralise.ts), so an export, edit and import is lossless;
 * - flags accept Yes/No, Y/N and TRUE/FALSE in any case; enumerations match case-insensitively and return the
 *   canonical value; text longer than the column allows is an issue.
 *
 * VALUE_CONVERTERS is the interface Phase 18 extends with dates, scale labels, people and controls (D-29).
 *
 * Phase 18 (18-02; D-19, D-23; 19 D-29; F-W5) adds seven kinds for paste and the assessment's risk import, with the
 * same trimming, `#CLEAR` and mark stripping:
 *
 * - `date`: `d/m/yyyy`, `dd/mm/yyyy`, `yyyy-mm-dd`, or a whole number 1 to 2,958,465 as an Excel serial (19-RESEARCH
 *   Pitfall 5; Excel's fictitious 29 February 1900, serial 60, is no date), to its `YYYY-MM-DD` calendar date. An XLSX
 *   date cell reaches convertCell as its `YYYY-MM-DD` text (`xlsxImportCell`), so there is no case for a date object;
 * - `likelihood` and `consequence`: a scale label in any case, or a score 1 to 5, to the canonical label; `rating`: a
 *   rating label in any case. The labels are risk-scale.ts's, read by its readScaleValue;
 * - `person`, `record` and `controls`: looked up through the context's injected lookups, which the caller bounds and
 *   logs (G-17). A match gives its id; several matches are never guessed. `controls` splits on `;` and line breaks,
 *   reads each control number (before ` · ` when a title follows, as copy writes it) and gives the ids, each once.
 *   A new kind converted without the lookup it needs throws: that is the caller's defect, never a guess.
 *
 * Phase 19's caller (csv-import.ts) is unchanged: an unparameterised ImportValueColumn still means its three kinds, and
 * convertCell's first overload still returns a string or a boolean for them.
 */

export const CLEAR_TOKEN = "#CLEAR";

/** Phase 19's three kinds (19-03), which its administration imports use. */
export const PHASE19_VALUE_KINDS = Object.freeze(["text", "flag", "enum"] as const);
export type Phase19ValueKind = typeof PHASE19_VALUE_KINDS[number];
/** The kinds Phase 18 adds for paste and the assessment's risk import (D-19, D-23). */
export const PHASE18_VALUE_KINDS = Object.freeze(["date", "likelihood", "consequence", "rating", "person", "record", "controls"] as const);
export type Phase18ValueKind = typeof PHASE18_VALUE_KINDS[number];
export type ImportValueKind = Phase19ValueKind | Phase18ValueKind;
export type ImportMode = "create" | "update";

export interface ImportValueColumn<K extends ImportValueKind = Phase19ValueKind> {
  readonly field: string;
  readonly label: string;
  readonly kind: K;
  readonly required: boolean;
  readonly maxLength: number;
  /** The allowed values of an enumeration, in their canonical spelling. */
  readonly values?: readonly string[];
  /** For a `record` column: which records its lookup searches, in the caller's vocabulary (for example `risk-type`). */
  readonly recordKind?: string;
}

export type ImportValueIssueCode =
  | "CLEAR_REQUIRED"
  | "INVALID_BOOLEAN"
  | "INVALID_ENUM"
  | "VALUE_TOO_LONG"
  | "DATE_INVALID"
  | "SCALE_VALUE_INVALID"
  | "PERSON_NOT_FOUND"
  | "PERSON_AMBIGUOUS"
  | "RECORD_NOT_FOUND"
  | "CONTROL_NOT_FOUND";

/** A converted value: text or a flag for Phase 19's kinds and the single-value Phase 18 kinds; ids for `controls`. */
export type ConvertedValue = string | boolean | readonly string[];

export type ConvertedCell<V extends ConvertedValue = ConvertedValue> =
  | { readonly kind: "value"; readonly value: V }
  | { readonly kind: "blank" }
  | { readonly kind: "clear" }
  | { readonly kind: "issue"; readonly code: ImportValueIssueCode; readonly message: string };

/** One lookup's answer: one match (its id and label), none, or several (never guessed). */
export type LookupResult =
  | { readonly kind: "match"; readonly id: string; readonly label: string }
  | { readonly kind: "none" }
  | { readonly kind: "many" };

/** The lookups the person, record and controls kinds need, injected by the caller (pure: no Strapi here). */
export interface ConvertLookups {
  /** An eligible person by display name, through the hardened search (G-17). */
  readonly person?: (name: string) => LookupResult;
  /** A record of `kind` (the column's `recordKind`) by name. */
  readonly record?: (kind: string, name: string) => LookupResult;
  /** A library control by its control number. */
  readonly control?: (number: string) => LookupResult;
}

/** Where a cell comes from: a paste into the risk table, or an import (pilot amendment 16; ruling E-3). */
export type ConvertSource = "paste" | "import";

export interface ConvertContext {
  readonly mode: ImportMode;
  readonly lookups?: ConvertLookups;
  /** Absent is a paste: it decides only where a person is sent to choose between several records. */
  readonly source?: ConvertSource;
}

/** One kind's converter: from the trimmed, unmarked, non-blank text of a cell. */
export type ValueConverter = (text: string, column: ImportValueColumn<ImportValueKind>, context: ConvertContext) => ConvertedCell;

const LOCALE = "en-AU";
const TRUE_WORDS = new Set(["yes", "y", "true"]);
const FALSE_WORDS = new Set(["no", "n", "false"]);

function issue(code: ImportValueIssueCode, message: string): ConvertedCell {
  return { kind: "issue", code, message };
}

const convertText: ValueConverter = (text, column) => {
  if (text.length > column.maxLength) return issue("VALUE_TOO_LONG", `${column.label} must be at most ${column.maxLength} characters.`);
  return { kind: "value", value: text };
};

const convertFlag: ValueConverter = (text, column) => {
  const word = text.toLocaleLowerCase(LOCALE);
  if (TRUE_WORDS.has(word)) return { kind: "value", value: true };
  if (FALSE_WORDS.has(word)) return { kind: "value", value: false };
  return issue("INVALID_BOOLEAN", `${column.label} must be Yes or No. Y, N, TRUE and FALSE also work.`);
};

const convertEnum: ValueConverter = (text, column, context) => {
  const values = column.values ?? [];
  const wanted = text.toLocaleLowerCase(LOCALE);
  const canonical = values.find((candidate) => candidate.toLocaleLowerCase(LOCALE) === wanted);
  if (canonical === undefined) return issue("INVALID_ENUM", `${column.label} must be one of: ${values.join(", ")}.`);
  // The caller's own context (BE3-04): convertText reads only the length, which the canonical spelling already meets.
  return convertText(canonical, column, context);
};

const DATE_MESSAGE = "Enter a date as dd/mm/yyyy, for example 30/11/2026.";
const SCALE_MESSAGE = "Choose a level from the scale.";
const DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const SERIAL = /^\d{1,7}$/;
const EXCEL_SERIAL_MAX = 2_958_465;
const DAY_MS = 86_400_000;

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

function calendarDate(year: number, month: number, day: number): string | null {
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days ? `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}` : null;
}

/** An Excel serial's calendar date: serial 1 is 1900-01-01, and serial 60 is Excel's fictitious 29 February 1900. */
function excelSerialDate(serial: number): string | null {
  if (serial < 1 || serial > EXCEL_SERIAL_MAX || serial === 60) return null;
  const epoch = serial < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  return new Date(epoch + serial * DAY_MS).toISOString().slice(0, 10);
}

const convertDate: ValueConverter = (text) => {
  const dayFirst = DAY_FIRST.exec(text);
  const iso = dayFirst ? null : ISO_DATE.exec(text);
  const date = dayFirst
    ? calendarDate(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]))
    : iso
      ? calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
      : SERIAL.test(text)
        ? excelSerialDate(Number(text))
        : null;
  return date === null ? issue("DATE_INVALID", DATE_MESSAGE) : { kind: "value", value: date };
};

const SCORE = /^[1-5]$/;

function scaleConverter(kind: ScaleKind, scores: readonly string[] | null): ValueConverter {
  return (text) => {
    if (scores !== null && SCORE.test(text)) return { kind: "value", value: scores[Number(text) - 1] };
    const reading = readScaleValue(kind, text);
    return reading.state === "on-scale" ? { kind: "value", value: reading.label } : issue("SCALE_VALUE_INVALID", SCALE_MESSAGE);
  };
}

function lookupOf<K extends keyof ConvertLookups>(context: ConvertContext, name: K, kind: ImportValueKind): NonNullable<ConvertLookups[K]> {
  const lookup = context.lookups?.[name];
  if (typeof lookup !== "function") throw new Error(`The ${kind} converter needs the ${name} lookup.`);
  return lookup as NonNullable<ConvertLookups[K]>;
}

const convertPerson: ValueConverter = (text, column, context) => {
  const found = lookupOf(context, "person", column.kind)(text);
  if (found.kind === "match") return { kind: "value", value: found.id };
  if (found.kind === "many") return issue("PERSON_AMBIGUOUS", `More than one person is called “${text}”. Choose in the cell after pasting.`);
  return issue("PERSON_NOT_FOUND", `No one eligible is called “${text}”.`);
};

/*
 * 18-UI-SPEC pilot amendment 16 (ruling E-3): a linked record is named by what its column links, as people read it,
 * never as "record": the record kind in words, lower case and singular (`information-system` reads `information
 * system`), and several matches send the person to choose where they are working.
 */
function recordNoun(recordKind: string): string {
  return recordKind.replace(/-/g, " ").toLowerCase();
}

const convertRecord: ValueConverter = (text, column, context) => {
  const lookup = lookupOf(context, "record", column.kind);
  if (typeof column.recordKind !== "string" || column.recordKind === "") throw new Error(`The record converter needs the column's record kind (${column.field}).`);
  const found = lookup(column.recordKind, text);
  if (found.kind === "match") return { kind: "value", value: found.id };
  const noun = recordNoun(column.recordKind);
  if (found.kind === "many") {
    const choose = context.source === "import" ? "Choose in the risk table after the import." : "Choose in the cell after pasting.";
    return issue("RECORD_NOT_FOUND", `More than one ${noun} is called “${text}”. ${choose}`);
  }
  return issue("RECORD_NOT_FOUND", `No ${noun} is called “${text}”.`);
};

const CONTROL_SEPARATOR = /;|\r\n|\r|\n/;
const CONTROL_TITLE = " · ";

const convertControls: ValueConverter = (text, column, context) => {
  const lookup = lookupOf(context, "control", column.kind);
  const ids: string[] = [];
  for (const token of text.split(CONTROL_SEPARATOR)) {
    const trimmed = token.trim();
    if (trimmed === "") continue;
    const titleAt = trimmed.indexOf(CONTROL_TITLE);
    const number = (titleAt < 0 ? trimmed : trimmed.slice(0, titleAt)).trim();
    const found = lookup(number);
    if (found.kind !== "match") return issue("CONTROL_NOT_FOUND", `${number} isn’t a control in the library.`);
    if (!ids.includes(found.id)) ids.push(found.id);
  }
  return ids.length === 0 ? { kind: "blank" } : { kind: "value", value: ids };
};

/** The converters by column kind, frozen (D-29): Phase 19's three, then Phase 18's seven. */
export const VALUE_CONVERTERS: Readonly<Record<ImportValueKind, ValueConverter>> = Object.freeze({
  text: convertText,
  flag: convertFlag,
  enum: convertEnum,
  date: convertDate,
  likelihood: scaleConverter("likelihood", LIKELIHOODS),
  consequence: scaleConverter("consequence", CONSEQUENCES),
  rating: scaleConverter("rating", null),
  person: convertPerson,
  record: convertRecord,
  controls: convertControls,
});

/** One cell of one column, as the import reads it. Phase 19's kinds keep their narrow result. */
export function convertCell(raw: ImportCell, column: ImportValueColumn<Phase19ValueKind>, context: ConvertContext): ConvertedCell<string | boolean>;
export function convertCell(raw: ImportCell, column: ImportValueColumn<ImportValueKind>, context: ConvertContext): ConvertedCell;
export function convertCell(raw: ImportCell, column: ImportValueColumn<ImportValueKind>, context: ConvertContext): ConvertedCell {
  if (raw === null) return { kind: "blank" };
  if (typeof raw === "boolean" && column.kind === "flag") return { kind: "value", value: raw };
  const typed = typeof raw === "boolean" ? (raw ? "TRUE" : "FALSE") : typeof raw === "number" ? String(raw) : raw;
  const trimmed = typed.trim();
  if (trimmed === "") return { kind: "blank" };
  if (trimmed.toLocaleUpperCase(LOCALE) === CLEAR_TOKEN) {
    if (column.required) return issue("CLEAR_REQUIRED", `${column.label} is required, so #CLEAR can’t empty it.`);
    return context.mode === "update" ? { kind: "clear" } : { kind: "blank" };
  }
  return VALUE_CONVERTERS[column.kind](stripNeutraliserMark(trimmed), column, context);
}
