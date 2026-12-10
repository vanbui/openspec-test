import { LeadershipViewSkeleton } from '@/features/reports/leadership-view-skeleton';
import { ReportIndexSkeleton } from '@/features/reports/report-index';
import { ReportsPageHeader } from '@/features/reports/reports-page-header';

/*
 * The index's own boundary (UI-SPEC §1.5). It lives in the index route group, so it wraps the index
 * alone: a report opened from anywhere never flashes the index skeleton. Phase 21 (21-17; 21-UI-SPEC §12; 17.2 rulings
 * 22 and 26): the leadership view's tile, trend, matrix and table skeletons come first, from a server module that
 * imports no client module, and the header carries no action while the page loads.
 */
export default function ReportsLoading() {
  return (
    <>
      <ReportsPageHeader />
      <ReportIndexSkeleton leadership={<LeadershipViewSkeleton />} />
    </>
  );
}
