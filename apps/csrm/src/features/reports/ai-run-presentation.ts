/*
 * Phase 21 (21-14; D-22; 21-UI-SPEC §5.3): a run operation in words, shared by the runs list (report-records-presentation.ts)
 * and the AI assistance page (report-presentation.ts), so both name an operation as the export does. Plain and dependency-free.
 */

/** A run operation in words: its stored key in sentence case (`assessment-draft` reads `Assessment draft`), as the export writes it. */
export function aiRunOperationLabel(operation: string): string {
  return `${operation.charAt(0).toUpperCase()}${operation.slice(1).replace(/-/g, ' ')}`;
}
