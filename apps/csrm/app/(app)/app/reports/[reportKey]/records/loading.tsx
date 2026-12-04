import { ReportDrillDownSkeleton } from '@/features/reports/report-drill-down-skeleton';

/*
 * The records route's own boundary (21-UI-SPEC §12; F-B23). It cannot read the address, so it draws the drill-down's
 * header shape and its skeleton from a server module; the page then renders the real header over the same skeleton.
 */
export default function ReportRecordsLoading() {
  return <ReportDrillDownSkeleton />;
}
