/*
 * The import flow's shared words (Phase 19 D-25, D-32; 19-UI-SPEC §5.3, §5.4, §5.8), verbatim from the contract: the
 * Guidance's `How values are read` list, the file field's hint and the error report's line and toast. Plain TypeScript
 * with no directive, no zod and no import, so both import flows (the Administration import and the risk import, 18-19)
 * show them without either flow's rules; import-flow-rules.ts re-exports them for the Administration flow.
 */

/** §5.3: the `How values are read` list. */
export const VALUE_RULES: readonly string[] = [
  'Headers match whatever their capitals and spacing, by the column name or the name in the template.',
  'Yes/No columns accept Yes, No, Y, N, TRUE or FALSE.',
  'A blank cell leaves an existing value unchanged. To empty an optional value, type #CLEAR.',
  'Columns that aren’t listed here are ignored, and you’ll see which.',
  'If you edit in Excel, use the Excel template or an Excel export: Excel removes leading zeros (0042) and changes date-like text when it opens a CSV.',
];

/** §5.4: the X-19 file field's hint. */
export const IMPORT_FILE_HINT = 'A CSV (UTF-8) or Excel workbook (.xlsx), up to 5 MB and 5,000 rows.';

const rows = (count: number) => (count === 1 ? 'row' : 'rows');

/** §5.8 the line beside the button, and the saved report's toast body. */
export const ERROR_REPORT_LINE = 'The rows that weren’t imported, exactly as in your file, with an Issues column. Correct them and import the file again.';
export const reportToastBody = (count: number) => `${count.toLocaleString('en-AU')} ${rows(count)} to correct.`;
