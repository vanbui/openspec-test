import { ServerListSkeleton } from '@/features/assessments/assessment-list-skeleton';

/*
 * Questionnaires for review while it loads, as a server module (18-PLAN-CHECK ruling 14; 17.2's ruling 22's form). The
 * loading boundary used to render the 'use client' QuestionnaireReviewList in its loading state, which made the boundary
 * a client entry of its own for that module and its imports. Here the skeleton renders on the server, under the list's
 * four columns and its loading name, and sends no client code. QuestionnaireReviewList keeps its own loading state.
 */
export function QuestionnaireReviewListSkeleton() {
  return (
    <ServerListSkeleton
      ariaLabel="Questionnaires for review"
      headers={['Questionnaire ID', 'Title', 'Assessment request', 'Status']}
      loadingLabel="Loading questionnaire reviews"
    />
  );
}
