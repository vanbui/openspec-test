import { AssessmentRequestListHeader, AssessmentRequestListSkeleton } from '@/features/assessments/assessment-list-skeleton';

export default function AssessmentRequestsLoading() {
  return <><AssessmentRequestListHeader /><AssessmentRequestListSkeleton /></>;
}
