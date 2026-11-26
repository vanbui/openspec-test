'use client';

/*
 * The analyst's risk table on the Risks route (18-UI-SPEC §1.3; D-06, D-07). The columns carry display and edit functions,
 * which cannot cross from the server page to a client component, so they are built here from the served facts the page
 * passes: whether the assessment is released and the display names its reads serve. The mode is the server's own
 * (riskTableMode, 18-04); the grid presents it and Strapi re-authorises every write.
 */

import { useMemo } from 'react';

import { RiskTable, type RiskTableProps } from './risk-table';
import { riskTableColumns, type RiskTableFacts, type RiskTableLookups } from './risk-table-columns';

export type AnalystRiskTableProps = Omit<RiskTableProps, 'columns'> & {
  released: boolean;
  lookups: RiskTableLookups;
  /** The computed columns' facts the page reads beside the rows (18-12; §2.3). */
  facts?: RiskTableFacts;
};

export function AnalystRiskTable({ released, lookups, facts, ...table }: AnalystRiskTableProps) {
  const scale = table.riskScale ?? null;
  const columns = useMemo(() => riskTableColumns({ actor: 'analyst', released, lookups, facts, scale }), [released, lookups, facts, scale]);
  // The view's rows read the same names and facts the columns show (18-14), as Strapi's export reads them (18-09).
  const viewContext = useMemo(() => ({ lookups, ...(facts ? { facts } : {}) }), [lookups, facts]);
  return <RiskTable {...table} columns={columns} released={released} viewContext={viewContext} />;
}
