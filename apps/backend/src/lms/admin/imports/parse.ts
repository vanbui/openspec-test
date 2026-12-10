import { TextDecoder } from "node:util";
import { parse } from "csv-parse/sync";
import { addImportError, DOCUMENT_ID, IMPORT_MAX_BYTES, IMPORT_MAX_CELL, IMPORT_MAX_ROWS, IMPORT_TEMPLATES,
  type ImportKind, type ImportRow, type ParsedImport } from "./templates";

export class ImportFileError extends Error {
  readonly status = 400;
  constructor(readonly code: string) { super(`Invalid import file: ${code}.`); this.name = "ImportFileError"; }
}
const refuse = (code: string): never => { throw new ImportFileError(code); };
const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;
const booleans = new Set(["AI_MARKING", "MEDIA", "COMMUNICATION"]);

/** Allocation guard only: csv-parse remains the syntax authority. Count decoded cell characters and
 * delimiters outside standard quoted fields before it can allocate an excessively wide record.
 */
function assertCsvAllocationBounds(source: string, maxColumns: number): void {
  let quoted = false, size = 0, columns = 1, records = 0;
  for (let index = 0; index < source.length; index++) {
    if (records > IMPORT_MAX_ROWS) return refuse("TOO_MANY_ROWS");
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') { size++; index++; }
      else if (quoted) quoted = false;
      else if (size === 0) quoted = true;
      else size++; // Malformed unquoted quote is refused later by csv-parse.
    } else if (!quoted && char === ",") {
      if (++columns > maxColumns) return refuse("CSV");
      size = 0;
    } else if (!quoted && (char === "\n" || (char === "\r" && source[index + 1] === "\n"))) {
      if (char === "\r") index++;
      records++; columns = 1; size = 0;
    } else size++;
    if (size > IMPORT_MAX_CELL) return refuse("CELL_TOO_LONG");
  }
}

/** Bounds apply before decode, while parsing records, and before normalizing cells. Never skip a record. */
export function parseImport(kind: ImportKind, bytes: Uint8Array): ParsedImport {
  if (!Object.prototype.hasOwnProperty.call(IMPORT_TEMPLATES, kind)) return refuse("KIND");
  if (bytes.byteLength > IMPORT_MAX_BYTES) return refuse("FILE_TOO_LARGE");
  let source: string;
  try { source = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return refuse("UTF8"); }
  const template = IMPORT_TEMPLATES[kind];
  const allowed: readonly string[] = [...template.required, ...template.optional];
  assertCsvAllocationBounds(source, allowed.length);
  let headers: string[] = [];
  let count = 0;
  let records: string[][];
  try {
    records = parse(source, {
      bom: true, delimiter: ",", record_delimiter: ["\r\n", "\n"],
      max_record_size: allowed.length * (IMPORT_MAX_CELL * 2 + 4),
      skip_empty_lines: false, relax_column_count: false,
      on_record(record: string[]) {
        count++;
        if (count > IMPORT_MAX_ROWS + 1) return refuse("TOO_MANY_ROWS");
        if (record.some(cell => cell.length > IMPORT_MAX_CELL)) return refuse("CELL_TOO_LONG");
        if (count === 1) {
          headers = record;
          if (new Set(headers).size !== headers.length || headers.some(header => !allowed.includes(header))
            || template.required.some(header => !headers.includes(header))) return refuse("HEADERS");
        }
        return record;
      },
    }) as string[][];
  } catch (error) {
    if (error instanceof ImportFileError) throw error;
    return refuse("CSV"); // Never expose csv-parse's source fragments or raw record in errors.
  }
  if (records.length < 2) return refuse("NO_DATA");
  const rows = records.slice(1).map((record, index): ImportRow => {
    const row: ImportRow = { rowNumber: index + 1, key: "", action: "CREATE", values: {}, errors: [] };
    headers.forEach((column, position) => {
      const raw = record[position];
      const multiline = kind === "CLASSES" && column === "description";
      if ((multiline ? /[\x00-\x09\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029]|\r(?!\n)/ : /[\x00-\x1f\x7f-\x9f\u2028\u2029]/).test(raw)) addImportError(row, column, "CONTROL_CHARACTER");
      let value = (multiline ? raw.replace(/\r\n/g, "\n") : raw).trim();
      if (/^[=+\-@]/.test(value)) addImportError(row, column, "FORMULA_PREFIX");
      if (column.toLowerCase().endsWith("email")) value = value.toLowerCase();
      if (!value) {
        if ((template.required as readonly string[]).includes(column)) addImportError(row, column, "REQUIRED");
        else return; // Absent optional values stay absent, including a child's own email.
      }
      row.values[column] = value;
      if (column.endsWith("Key") && value.length > 64) addImportError(row, column, "KEY_LENGTH");
      if (column.endsWith("Id") && !DOCUMENT_ID.test(value)) addImportError(row, column, "DOCUMENT_ID");
      if (column.endsWith("Ids")) {
        const ids = value ? value.split(";") : [];
        row.values[column] = ids;
        if (ids.some(id => !DOCUMENT_ID.test(id)) || new Set(ids).size !== ids.length) addImportError(row, column, "DOCUMENT_IDS");
        if (ids.length > (column === "subjectIds" ? 10 : 20)) addImportError(row, column, "TOO_MANY_IDS");
      }
      if (["dateOfBirth", "startDate", "endDate"].includes(column) && !date(value)) addImportError(row, column, "DATE");
      if (column === "yearLevel" && !/^Y(?:[1-9]|1[0-2])$/.test(value)) addImportError(row, column, "ENUM");
      if (column === "relationship" && !["PARENT", "GUARDIAN", "CARER"].includes(value)) addImportError(row, column, "ENUM");
      if (booleans.has(column)) {
        if (!["true", "false"].includes(value)) addImportError(row, column, "BOOLEAN");
        else row.values[column] = value === "true";
      }
      if (column.toLowerCase().endsWith("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) addImportError(row, column, "EMAIL");
    });
    row.key = String(row.values[kind === "STUDENTS" ? "studentKey" : kind === "CLASSES" ? "classKey" : "childKey"] ?? "");
    return row;
  });
  return { kind, rows };
}
