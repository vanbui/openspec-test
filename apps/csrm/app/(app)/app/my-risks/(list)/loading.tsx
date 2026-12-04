import { DataTableSkeleton } from '@/components/csrm/data-table-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { pageDescriptions } from '@/config/navigation/page-descriptions';
import { pageHeadings } from '@/config/navigation/page-headings';
import { MY_RISKS_COLUMN_HEADERS } from '@/features/my-risks/my-risks-domain';

/*
 * Phase 20 (20-18; 20-UI-SPEC §2.4; F-W16): My risks and treatments while it loads, from server modules only (no page
 * header component and no 'use client' feature module): the heading, the toolbar and the list's rows as the DataTable's own
 * loading state, cards below 768px.
 */
const COLUMNS = MY_RISKS_COLUMN_HEADERS.map((header) => ({ header }));

export default function MyRisksLoading() {
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="text-heading-lg font-display">{pageHeadings.myRisks}</h1>
          <p>{pageDescriptions.myRisks}</p>
        </div>
      </div>
      <div className="space-y-4">
        <div aria-hidden="true" className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <div className="grid flex-1 gap-1.5"><Skeleton className="h-4 w-24" /><Skeleton className="h-9 w-full" /></div>
          <Skeleton className="h-9 w-64" />
        </div>
        <DataTableSkeleton columns={COLUMNS} density="default" label="Loading your risks" pageSize={10} />
      </div>
    </>
  );
}
