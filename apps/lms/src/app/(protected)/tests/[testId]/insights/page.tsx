import { documentIdSchema } from '@/features/classes/classes-schema';
import { createTutorInsightsService, tutorInsightsIdentity } from '@/features/tutor-tests/tutor-test-service';
import { InsightsView } from '@/features/tutor-tests/insights-view';
export const dynamic = 'force-dynamic';
export default async function Page({ params, searchParams }: { params: Promise<{ testId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { testId } = await params;
  const valid = documentIdSchema.safeParse(testId).success && !Object.keys(await searchParams).length;
  const actor = valid ? await tutorInsightsIdentity() : undefined;
  const scope = actor?.scope ?? '';
  async function loadScore() {
    'use server';
    return createTutorInsightsService({ baseUrl: process.env.LMS_API_BASE_URL }).score(testId, scope);
  }
  async function loadCohort() {
    'use server';
    return createTutorInsightsService({ baseUrl: process.env.LMS_API_BASE_URL }).cohort(testId, scope);
  }
  return <InsightsView testId={valid ? testId : ''} scope={scope} denied={actor ? undefined : 'refused'} loadScore={loadScore} loadCohort={loadCohort} />;
}
