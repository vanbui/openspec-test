import { AssessmentRecordSkeleton } from '@/features/risk-table/risk-table-skeleton';

/*
 * The record's own boundary (18-17; F-B21): it fronts the Overview, Risks, Import, the report and the history, so it shows
 * the record-neutral frame from a server module, and each route's own boundary and skeleton take over below it.
 */
export default function AssessmentReviewLoading() {
  return <AssessmentRecordSkeleton />;
}
