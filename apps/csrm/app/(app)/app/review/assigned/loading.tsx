import { AssessmentRequestListSkeleton, AssignedRequestListHeader } from '@/features/assessments/assessment-list-skeleton';

export default function AssignedRequestsLoading() {
  return <><AssignedRequestListHeader /><AssessmentRequestListSkeleton view="assigned" /></>;
}
