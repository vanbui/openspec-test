import { PageHeader } from '@/components/csrm/page-header';
import { ReleasedAssessmentListSkeleton } from '@/features/assessments/released-assessment-skeleton';
import { pageDescriptions } from '@/config/navigation/page-descriptions';
import { pageHeadings } from '@/config/navigation/page-headings';

export default function AssessmentsLoading() {
  return (
    <>
      <PageHeader title={pageHeadings.myRiskAssessments} description={pageDescriptions.myRiskAssessments} />
      <ReleasedAssessmentListSkeleton />
    </>
  );
}
