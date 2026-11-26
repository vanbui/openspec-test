/*
 * The risk table's clipboard (18-UI-SPEC §3.6; D-18, D-19; X-55; 18-RESEARCH Answer 5). Copy writes a range in the two
 * flavours Excel and SharePoint read: tab-separated text and an Office HTML table, with display values only (names,
 * `30/11/2026` dates, labels, controls as `{number} · {title}`), never an id, a marker or a pending state. Every text
 * value passes Phase 19's neutraliser (lib/spreadsheets/neutralise.ts, Strapi's own module byte for byte) in both
 * flavours, and the HTML marks text cells `mso-number-format:'\@'` and dates with Office's `x:num` serial, so a copied
 * `=SUM(A1)` stays text and a date arrives as a date. Paste reads `text/plain` first (Excel's tab-separated text, with
 * quoted fields), and only without it `text/html`, through DOMParser's inert document and `textContent` alone: pasted
 * HTML never reaches the page. mapPaste places the cells by position from the active cell, by header when the first row
 * names the visible columns, or by risk number when a `Risk number` column is among them. Pure and zod-free (08-13);
 * it loads with the table's on-demand clipboard code, never in the grid's first load.
 */

import { sanitizeSpreadsheetCell } from '@/lib/spreadsheets/neutralise';

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** Office's serial of a calendar date, from the date's own parts, never a local Date (19-RESEARCH Pitfall 5). */
export function excelSerial(isoDate: string): number {
  const parts = ISO_DATE.exec(isoDate);
  if (!parts) return Number.NaN;
  const [, year, month, day] = parts;
  return (Date.UTC(Number(year), Number(month) - 1, Number(day)) - Date.UTC(1899, 11, 30)) / DAY_MS;
}

/** A copied cell: display text, a calendar date (`YYYY-MM-DD`), or nothing. */
export type ClipboardCell = { readonly text: string } | { readonly date: string } | null;

export type ClipboardRange = {
  /** The copied columns' headers, in order. */
  readonly headers: readonly string[];
  /** The copied rows, each one cell per header. */
  readonly rows: readonly (readonly ClipboardCell[])[];
  /** Whether whole columns were copied, so the header row leads (§3.6). */
  readonly includeHeader: boolean;
};

/** `30/11/2026` from `2026-11-30`. */
function dayFirst(isoDate: string): string {
  const parts = ISO_DATE.exec(isoDate);
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : '';
}

/** Excel's quoting: a field holding a tab, a line break or a quote is quoted, its quotes doubled. */
function tsvField(value: string): string {
  return /[\t\r\n"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const TEXT_STYLE = "mso-number-format:'\\@'";
const DATE_STYLE = "mso-number-format:'dd\\/mm\\/yyyy'";
const LINE_BREAK = '<br style="mso-data-placement:same-cell" />';

function htmlText(value: string): string {
  return escapeHtml(value).replace(/\r\n|\r|\n/g, LINE_BREAK);
}

function cellText(cell: ClipboardCell): string {
  if (cell === null) return '';
  return 'date' in cell ? dayFirst(cell.date) : sanitizeSpreadsheetCell(cell.text);
}

function htmlCell(cell: ClipboardCell): string {
  if (cell !== null && 'date' in cell) return `<td x:num="${excelSerial(cell.date)}" style="${DATE_STYLE}">${dayFirst(cell.date)}</td>`;
  return `<td style="${TEXT_STYLE}">${htmlText(cellText(cell))}</td>`;
}

/** The range as `text/plain` (tab-separated, CRLF row ends) and `text/html` (an Office table), both neutralised. */
export function writeClipboardRange(range: ClipboardRange): { text: string; html: string } {
  const lines = range.rows.map((row) => row.map((cell) => tsvField(cellText(cell))).join('\t'));
  if (range.includeHeader) lines.unshift(range.headers.map((header) => tsvField(sanitizeSpreadsheetCell(header))).join('\t'));
  const head = range.includeHeader ? `<tr>${range.headers.map((header) => `<th style="${TEXT_STYLE}">${htmlText(sanitizeSpreadsheetCell(header))}</th>`).join('')}</tr>` : '';
  const body = range.rows.map((row) => `<tr>${row.map(htmlCell).join('')}</tr>`).join('');
  return {
    text: lines.map((line) => `${line}\r\n`).join(''),
    html: `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><body><table>${head}${body}</table></body></html>`,
  };
}

/* ---- Reading a paste ---- */

/** Excel's tab-separated text: quoted fields may hold tabs, line breaks and doubled quotes. */
function readTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let index = 0;
  let quoted = false;
  let fieldStart = true;
  while (index < text.length) {
    const character = text[index]!;
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 2;
        continue;
      }
      if (character === '"') {
        quoted = false;
        index += 1;
        continue;
      }
      field += character;
      index += 1;
      continue;
    }
    if (character === '"' && fieldStart) {
      quoted = true;
      fieldStart = false;
      index += 1;
      continue;
    }
    if (character === '\t') {
      row.push(field);
      field = '';
      fieldStart = true;
      index += 1;
      continue;
    }
    if (character === '\r' || character === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStart = true;
      index += character === '\r' && text[index + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += character;
    fieldStart = false;
    index += 1;
  }
  if (!fieldStart || field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** An HTML table's cells, from DOMParser's inert document, read only through `textContent`. */
function readHtmlTable(html: string): string[][] {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(document.querySelectorAll('tr')).map((row) => Array.from(row.querySelectorAll('td, th')).map((cell) => cell.textContent ?? ''));
}

/** A rectangle of cells, padded to the widest row, or null when nothing in it holds text. */
function rectangle(rows: string[][]): string[][] | null {
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0 || !rows.some((row) => row.some((cell) => cell.trim() !== ''))) return null;
  return rows.map((row) => [...row, ...Array.from({ length: width - row.length }, () => '')]);
}

/**
 * The pasted cells: `text/plain` first, as Excel's tab-separated text, else `text/html` through DOMParser; null when the
 * clipboard holds no cells (X2: `The clipboard holds no cells to paste.`).
 */
export function readClipboardTable({ text, html }: { text?: string | null; html?: string | null }): string[][] | null {
  if (text && text !== '') return rectangle(readTsv(text));
  if (html && html !== '') return rectangle(readHtmlTable(html));
  return null;
}

/* ---- Placing a paste (D-19) ---- */

/** The comparison key of a header (Strapi's header-match.ts headerKey): case, spaces, underscores, hyphens and width ignored. */
export function headerKey(value: string): string {
  return value.trim().normalize('NFKC').toLocaleLowerCase('en-AU').replace(/[\s_-]+/gu, '');
}

/** A visible column as the paste reads it, in display order. */
export type PasteGridColumn = {
  readonly key: string;
  readonly header: string;
  /** The names a header row may call it by: its field and the risk import's label and aliases. */
  readonly names: readonly string[];
  /** The risk number column, which places rows rather than taking a value. */
  readonly identifier: boolean;
  /** Whether the column takes a pasted value on the row (a new row when rowId is null). */
  readonly writable: (rowId: string | null) => boolean;
};

/** A shown row, in display order. */
export type PasteGridRow = { readonly id: string; readonly riskNumber: string };

/** Where one pasted cell goes: a shown row, or the i-th new risk the paste adds (from 1). */
export type PasteTarget = { readonly rowId: string } | { readonly newIndex: number };

export type PastePlacement = { readonly target: PasteTarget; readonly columnKey: string; readonly raw: string };

export type PasteMappingMode = 'position' | 'headers' | 'riskNumber';

export type PasteMapping = {
  readonly mode: PasteMappingMode;
  /** The pasted range's rows (without a header row) and columns, as the title counts them. */
  readonly rows: number;
  readonly columns: number;
  readonly placements: readonly PastePlacement[];
  /** The headers of the read-only cells skipped, each once, in order, and how many cells. */
  readonly skippedHeaders: readonly string[];
  readonly skippedCells: number;
  /** Risk numbers the range names that no active served risk holds. */
  readonly unknownRiskNumbers: readonly string[];
  /** How many new risks the rows past the end (or rows with a blank risk number) add. */
  readonly newRows: number;
};

export type PasteRequest = {
  readonly table: readonly (readonly string[])[];
  readonly activeCell: { readonly rowId: string; readonly columnKey: string };
  readonly columns: readonly PasteGridColumn[];
  readonly rows: readonly PasteGridRow[];
  /**
   * Every active risk the read served, which a paste keyed by risk number resolves against (18-REVIEW WD-04): a risk the
   * view's filter, search or `changes=1` hides is still in the assessment. The shown rows when absent.
   */
  readonly numbered?: readonly PasteGridRow[];
  /** The selected cells, when the selection is more than the active cell: one pasted value fills those of its column (D-16). */
  readonly selected?: readonly { readonly rowId: string; readonly columnId: string }[];
};

/** Places a paste (D-19): by position, by header, or by risk number; read-only cells are skipped and listed. */
export function mapPaste({ table, activeCell, columns, rows, numbered = rows, selected = [] }: PasteRequest): PasteMapping {
  const placements: PastePlacement[] = [];
  const skipped: string[] = [];
  let skippedCells = 0;
  const unknown: string[] = [];
  let newRows = 0;
  const place = (target: PasteTarget, column: PasteGridColumn, raw: string) => {
    const rowId = 'rowId' in target ? target.rowId : null;
    if (column.identifier || !column.writable(rowId)) {
      skippedCells += 1;
      if (!skipped.includes(column.header)) skipped.push(column.header);
      return;
    }
    placements.push({ target, columnKey: column.key, raw });
  };
  const rowAt = rows.findIndex((row) => row.id === activeCell.rowId);
  const columnAt = Math.max(0, columns.findIndex((column) => column.key === activeCell.columnKey));
  const startRow = Math.max(0, rowAt);

  const byName = new Map<string, PasteGridColumn>();
  for (const column of columns) {
    for (const name of [column.header, column.key, ...column.names]) {
      const key = headerKey(name);
      if (key !== '' && !byName.has(key)) byName.set(key, column);
    }
  }
  const header = table[0] ?? [];
  const named = header.filter((cell) => cell.trim() !== '');
  const headed = table.length > 1 && named.length > 0 && named.every((cell) => byName.has(headerKey(cell)));

  if (headed) {
    const mapped = header.map((cell) => (cell.trim() === '' ? null : byName.get(headerKey(cell)) ?? null));
    const numberAt = mapped.findIndex((column) => column?.identifier === true);
    const data = table.slice(1);
    const byNumber = new Map(numbered.map((row) => [row.riskNumber.trim().toLocaleLowerCase('en-AU'), row.id]));
    data.forEach((cells, index) => {
      let target: PasteTarget;
      if (numberAt >= 0) {
        const number = (cells[numberAt] ?? '').trim();
        if (number === '') {
          newRows += 1;
          target = { newIndex: newRows };
        } else {
          const rowId = byNumber.get(number.toLocaleLowerCase('en-AU'));
          if (!rowId) {
            if (!unknown.includes(number)) unknown.push(number);
            return;
          }
          target = { rowId };
        }
      } else {
        const at = startRow + index;
        if (at < rows.length) target = { rowId: rows[at]!.id };
        else {
          newRows += 1;
          target = { newIndex: newRows };
        }
      }
      cells.forEach((raw, columnIndex) => {
        const column = mapped[columnIndex];
        if (column && !column.identifier) place(target, column, raw);
      });
    });
    return {
      mode: numberAt >= 0 ? 'riskNumber' : 'headers',
      rows: data.length,
      columns: header.length,
      placements,
      skippedHeaders: skipped,
      skippedCells,
      unknownRiskNumbers: unknown,
      newRows,
    };
  }

  const width = header.length;
  const single = table.length === 1 && width === 1;
  const fill = single ? selected.filter((cell) => cell.columnId === activeCell.columnKey) : [];
  if (fill.length > 1) {
    const column = columns.find((candidate) => candidate.key === activeCell.columnKey);
    if (column) for (const cell of fill) place({ rowId: cell.rowId }, column, header[0]!);
  } else {
    table.forEach((cells, index) => {
      const at = startRow + index;
      let target: PasteTarget;
      if (at < rows.length) target = { rowId: rows[at]!.id };
      else {
        newRows += 1;
        target = { newIndex: newRows };
      }
      cells.forEach((raw, offset) => {
        const column = columns[columnAt + offset];
        if (column) place(target, column, raw);
      });
    });
  }
  return { mode: 'position', rows: table.length, columns: width, placements, skippedHeaders: skipped, skippedCells, unknownRiskNumbers: unknown, newRows };
}
