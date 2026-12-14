import { PageHeader } from '@/components/csrm/page-header';
import { DataTableSkeleton } from '@/components/csrm/data-table-skeleton';
import { SHARED_VIEWS_DESCRIPTION, SHARED_VIEWS_HEADING } from '@/features/shared-views/shared-views-domain';

/* 22-UI-SPEC §13: the shared views table skeleton in the final layout, cards below 768px. */
const COLUMNS = [{ header: 'View' }, { header: 'Owner' }, { header: 'Shared' }, { header: 'Last changed' }, { header: 'Actions', headerHidden: true }];

export default function SharedViewsLoading() {
  return (
    <>
      <PageHeader description={SHARED_VIEWS_DESCRIPTION} title={SHARED_VIEWS_HEADING} />
      <DataTableSkeleton columns={COLUMNS} density="default" label="Loading shared views" pageSize={10} />
    </>
  );
}
