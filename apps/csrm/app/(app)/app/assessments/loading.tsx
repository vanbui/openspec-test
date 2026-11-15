import { PageHeader } from '@/components/csrm/page-header';
import { ReleasedAssessmentListSkeleton } from '@/features/assessments/released-assessment';
import { pageHeadings } from '@/config/navigation/page-headings';

export default function AssessmentsLoading() {
  return (
    <>
      <PageHeader title={pageHeadings.myRiskAssessments} description="Risk assessments you take part in, as the Requestor or a risk owner. Open one to read it, and respond while it’s released for response." />
      <ReleasedAssessmentListSkeleton />
    </>
  );
}
