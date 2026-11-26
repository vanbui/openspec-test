'use client';

import { ExportButton } from '@/components/csrm/export/export-button';
import { exportRiskTableAction } from './risk-table-actions';
import { riskTableExportHeading, riskTableExportScope, riskTableUnsavedExportNote } from './risk-table-export-copy';
import type { RiskTableViewState } from './risk-table-view';

/*
 * The Risks header's Export (18-UI-SPEC §9.2; D-24; X-30), loaded on the press of the table's placeholder (E-1, E-6:
 * the Risks route had 1,543 bytes left), then 19-06's ExportButton and dialog unchanged, opened at once. It sends the
 * current view (its columns in order, sort, filters, show, search and name) with the columns the analyst keeps checked;
 * the file holds saved records only, and while the change set is not empty the dialog says so. Rendering it is
 * presentation: Strapi authorises the export and applies the view to its own read (T-18-49).
 */

export type RiskTableExportProps = {
  assessment: { readonly documentId: string; readonly assessmentNumber: string };
  /** The view on screen: its working definition, search and show. */
  state: RiskTableViewState;
  /** The view's name, and whether the analyst changed it from that view. */
  viewName: string;
  modified: boolean;
  /** Every column the table offers, in the view's order, and the visible ones. */
  columns: readonly { readonly key: string; readonly label: string }[];
  visibleColumns: readonly string[];
  /** The view's filter chips, as `{column}: {value}`. */
  chips: readonly { readonly label: string; readonly value: string }[];
  /** The saved risks the view shows. */
  total: number;
  unsaved: number;
  /** True when the press that loaded this code should open the dialog now. */
  openOnMount: boolean;
};

export function RiskTableExportButton({ assessment, chips, columns, modified, openOnMount, state, total, unsaved, viewName, visibleColumns }: RiskTableExportProps) {
  const search = state.search.trim();
  const view = {
    sort: state.definition.sort,
    filters: state.definition.filters,
    show: state.show,
    ...(search ? { search } : {}),
    // The About sheet names a view saved as shown; a changed view reads as unsaved there.
    ...(modified ? {} : { viewName }),
  };
  return (
    <ExportButton
      action={exportRiskTableAction}
      chips={chips}
      heading={riskTableExportHeading(assessment.assessmentNumber)}
      multiplePages={false}
      {...(unsaved > 0 ? { note: riskTableUnsavedExportNote(unsaved) } : {})}
      openOnMount={openOnMount}
      pageColumns={columns}
      query={{ assessmentId: assessment.documentId, view }}
      records="risks"
      scope={riskTableExportScope({ total, viewName, modified })}
      {...(search ? { search } : {})}
      searchActive={Boolean(search)}
      total={total}
      view="assessment-risks"
      visibleColumns={visibleColumns}
    />
  );
}
