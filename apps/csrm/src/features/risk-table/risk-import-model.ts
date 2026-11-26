import type { RiskImportColumnSpec } from '@/features/exports/export-vocabulary';
import { riskImportRefusal } from '@/lib/api/risk-table-refusal-copy';
import type { RiskImportPreview, RiskImportPreviewRow, RiskImportTable } from './risk-table-schema';

/*
 * The risk import's rules and sentences (18-UI-SPEC §9.1; D-23; 19-UI-SPEC §5.3 to §5.7), kept out of the flow's JSX: the
 * `Table` choice with its hints, the Guidance's columns, each Review row's details, the confirm sentence and the Results
 * tiles. A pure module with no directive, no zod and no React; the vocabulary is read by type only, so the page builds
 * the Guidance's columns on the server and the import route's first load carries none of the export vocabulary.
 */

export type RiskImportTableKey = RiskImportTable;

/** §9.1's `Table` radio group: each table's label, the noun its sentences use, and its hint. */
export const importTableOptions = [
  { value: 'risks', label: 'Risks', singular: 'Risk', plural: 'risks', hint: 'Matched by risk number. A blank risk number creates a risk.' },
  { value: 'mitigation_controls', label: 'Mitigation controls', singular: 'Mitigation control', plural: 'mitigation controls', hint: 'Matched by risk number and control number. Rows add or update controls and never remove one.' },
] as const satisfies readonly { value: RiskImportTableKey; label: string; singular: string; plural: string; hint: string }[];

/** One row of the Guidance's column table (19 §5.3): the label, its other accepted headers, whether required, its format. */
export type ImportGuidanceColumn = { readonly field: string; readonly label: string; readonly also: string; readonly required: string; readonly format: string };

/** A table's import columns, in contract order, as the Guidance table shows them; the API name is accepted too. */
export function guidanceColumnsOf(columns: readonly RiskImportColumnSpec[]): ImportGuidanceColumn[] {
  return columns.map((column) => ({
    field: column.field,
    label: column.label,
    also: [column.field, ...(column.aliases ?? [])].join(', '),
    required: column.required ? 'Required' : 'Optional',
    format: column.format,
  }));
}

/** A value as a Review row names it: a blank one as the table does, Yes or No for a flag. */
function shownValue(value: string | boolean | null): string {
  if (value === null || value === '') return 'Not set';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value;
}

/** A rejected row's issue: X3's line for a risk number that names no active risk (§12), else Strapi's own message. */
function issueLine(issue: RiskImportPreviewRow['issues'][number], row: RiskImportPreviewRow, assessmentNumber: string): string {
  if (issue.code === 'RISK_NOT_ACTIVE' && row.riskNumber) return riskImportRefusal({ case: 'not-an-active-risk', value: row.riskNumber, assessmentNumber }).body;
  return `${issue.column ? `${issue.column}: ` : ''}${issue.message}`;
}

/**
 * §9.1 Review rows: each change as `{field}: {old} → {new}`, else the row's issues (§12 X3), else its plain line. A person,
 * a linked record or a date reads by the names Strapi serves beside the ids (18-REVIEW BI-02, R3), never by an id.
 */
export function importRowDetails(row: RiskImportPreviewRow, assessmentNumber: string): string[] {
  if (row.changes.length > 0) {
    return row.changes.map((change) => {
      const before = change.oldText !== undefined ? change.oldText : change.old;
      const after = change.newText !== undefined ? change.newText : change.new;
      return `${change.label}: ${shownValue(before)} → ${shownValue(after)}`;
    });
  }
  if (row.issues.length > 0) return row.issues.map((issue) => issueLine(issue, row, assessmentNumber));
  return [row.state === 'create' ? 'No existing match found.' : 'No changes.'];
}

/** 19 §5.5 item 1: the ignored-columns alert's body, the headers as typed, in file order. */
export function ignoredColumnsLine(table: RiskImportTableKey, headers: readonly string[]): string {
  const singular = table === 'risks' ? 'risk' : 'mitigation control';
  return `These columns aren’t part of the ${singular} import: ${headers.map((header) => `“${header}”`).join(', ')}. Their values won’t be imported.`;
}

/** §9.1: the confirm step's line while a review stands. */
const IMPORT_WITHDRAWS_REVIEW = 'Imported rows save together and withdraw any current review.';

const rows = (count: number) => (count === 1 ? 'row' : 'rows');

/**
 * 19 §5.7's confirm summary with `risks` or `mitigation controls`, its zero parts left out, then §9.1's line while a
 * review stands: an import that changes something withdraws it (17.1 D-07).
 */
export function importConfirmSentence(table: RiskImportTableKey, summary: RiskImportPreview['summary'], reviewStands = false): string {
  const plural = table === 'risks' ? 'risks' : 'mitigation controls';
  const writes = `This import will create ${summary.create} and update ${summary.update} ${plural}.`;
  const reasons = ([[summary.rejected, 'rejected'], [summary.unchanged, 'unchanged']] as const).filter(([count]) => count > 0).map(([count, word]) => `${count} ${word}`);
  const skipped = summary.rejected + summary.unchanged;
  const sentence = skipped === 0 ? writes : `${writes} ${skipped} ${rows(skipped)} will be skipped: ${reasons.join(', ')}.`;
  return reviewStands ? [sentence, IMPORT_WITHDRAWS_REVIEW].join(' ') : sentence;
}

/** 19 §5.7's Results tiles that a risk import has, keyed by the commit's counts. */
export const IMPORT_RESULT_TILES = [
  ['created', 'Created'],
  ['updated', 'Updated'],
  ['unchanged', 'Unchanged'],
  ['rejected', 'Rejected'],
] as const;
