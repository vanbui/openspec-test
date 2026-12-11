import writeXlsxFile from "write-excel-file/node";
import type { Cell, Sheet } from "write-excel-file/node";
import { EXPORT_HEADERS, type ExportKind, type ExportRow } from "./projection";
import { exportValues, literalText } from "./csv";

export const UTC_HEADER_NOTE = "All date/time values are UTC instants.";
export const UTC_INSTANT_FORMAT = 'yyyy-mm-dd hh:mm:ss.000 "UTC"';
const SHEET_NAMES = { roster: "Roster", gradebook: "Gradebook", results: "Results" } as const;
const INSTANT_COLUMNS = new Set(["dueAt", "submittedAt", "publishedAt"]);

/** Separate LMS adapter: CSRM's calendar-date writer and every default remain unchanged. */
export async function exportXlsx(kind: ExportKind, rows: readonly ExportRow[]): Promise<Buffer> {
  const headers = EXPORT_HEADERS[kind];
  const data: Cell[][] = exportValues(kind, rows).map(row => row.map((value, index): Cell => {
    if (typeof value === "number") return { value, type: Number };
    if (value && INSTANT_COLUMNS.has(headers[index])) {
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) throw new RangeError("Export instants must be valid.");
      return { value: date, type: Date, format: UTC_INSTANT_FORMAT };
    }
    return { value: literalText(value), type: String, format: "@" };
  }));
  const sheet: Sheet<Buffer> = { sheet: SHEET_NAMES[kind], stickyRowsCount: 2,
    columns: headers.map(key => ({ width: INSTANT_COLUMNS.has(key) ? 32 : 24 })),
    data: [[{ value: UTC_HEADER_NOTE, type: String, fontWeight: "bold" }],
      headers.map(value => ({ value, type: String, format: "@", fontWeight: "bold" })), ...data] };
  return writeXlsxFile([sheet]).toBuffer();
}
