import { writeCsv } from "../../../platform/spreadsheets/csv-writer";
import { sanitizeSpreadsheetCell } from "../../../platform/spreadsheets/neutralise";
import { XLSX_CELL_MAX_LENGTH } from "../../../platform/spreadsheets/xlsx-writer";
import { refuse } from "../../enrolment/lifecycle";
import { EXPORT_HEADERS, type ExportKind, type ExportRow } from "./projection";
import { assertExportSize } from "./select";

/** LMS also marks any leading control prefix, even without a following formula sign. */
export function literalText(value: string): string {
  const safe = sanitizeSpreadsheetCell(value);
  const written = safe === value && /^[\p{Cc}\p{Cf}]/u.test(value) ? `'${value}` : safe;
  if (written.length > XLSX_CELL_MAX_LENGTH) return refuse(413, "EXPORT_CELL_TOO_LONG", "A spreadsheet cell is too long.");
  return written;
}
export function exportValues(kind: ExportKind, rows: readonly ExportRow[]) {
  assertExportSize(rows.length);
  return rows.map(row => EXPORT_HEADERS[kind].map(key => {
    const value = row[key] ?? "";
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw new RangeError("Export numbers must be finite.");
      return value;
    }
    // Validate both formats against the same written-cell bound before producing bytes.
    literalText(value);
    return value;
  }));
}
export function exportCsv(kind: ExportKind, rows: readonly ExportRow[]): Buffer {
  // The shared writer already neutralises formula signs. A second pass would add another mark.
  // Only add LMS's extra control-prefix mark here and let the shared writer do its normal pass.
  const controlText = (value: string) => /^[\p{Cc}\p{Cf}]/u.test(value) && sanitizeSpreadsheetCell(value) === value ? `'${value}` : value;
  return writeCsv({ header: EXPORT_HEADERS[kind], rows: exportValues(kind, rows).map(row => row.map(value =>
    typeof value === "number" ? { kind: "number", value } : { kind: "text", value: controlText(value) })) });
}
