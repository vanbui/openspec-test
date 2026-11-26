import { PageHeader } from '@/components/csrm/page-header';
import { pageHeadings } from '@/config/navigation/page-headings';
import { QuestionnaireReviewListSkeleton } from '@/features/questionnaires/questionnaire-review-list-skeleton';

export default function QuestionnaireReviewsLoading() {
  return (
    <>
      <PageHeader title={pageHeadings.reviewQuestionnaires} description="Review questionnaire submission status and authorised submitted responses." />
      <QuestionnaireReviewListSkeleton />
    </>
  );
}
