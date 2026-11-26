/*
 * The risk table's Export copy (18-UI-SPEC §9.2; D-24; X-30): the dialog's heading, the scope sentence that names the
 * view, and the note while unsaved changes exist, verbatim from the contract. One plain module with no directive, no
 * zod and no React, so the interface copy guard reads every word of the export in one place.
 */

const countFormat = new Intl.NumberFormat('en-AU');

/** The heading the button and the dialog read as `Export {heading}`: `Export {assessment number} risks`. */
export function riskTableExportHeading(assessmentNumber: string): string {
  return `${assessmentNumber} risks`;
}

/** §9.2's scope sentence: `{n} {risk|risks} in the view “{view name}”{, with your changes to it}`. */
export function riskTableExportScope({ total, viewName, modified }: { total: number; viewName: string; modified: boolean }): string {
  const risks = `${countFormat.format(total)} ${total === 1 ? 'risk' : 'risks'}`;
  return `${risks} in the view “${viewName}”${modified ? ', with your changes to it' : ''}`;
}

/** §9.2's note while the change set is not empty: unsaved changes are never exported. One change reads amendment 19's singular. */
export function riskTableUnsavedExportNote(unsaved: number): string {
  if (unsaved === 1) return 'Your unsaved change isn’t in the file. Save it first to include it.';
  return `Your ${countFormat.format(unsaved)} unsaved changes aren’t in the file. Save them first to include them.`;
}
