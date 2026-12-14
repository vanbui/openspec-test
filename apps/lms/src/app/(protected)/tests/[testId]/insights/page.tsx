import { notFound } from 'next/navigation';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { createTutorInsightsService, tutorInsightsIdentity } from '@/features/tutor-tests/tutor-test-service';
import { InsightsView } from '@/features/tutor-tests/insights-view';
import { getTestInsights } from '@/features/tutor/tutor-service';
import { TestInsightsSections } from '@/features/tutor/test-insights';
import { UnavailableSection } from '@/features/shell/states';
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
  // QA-06: insights for a test outside the Tutor's classes answer 404 like a missing test. The view still loads its
  // sections itself; this blocking read decides the page's status before anything streams.
  if (!valid || !actor) notFound();
  const admission = await createTutorInsightsService({ baseUrl: process.env.LMS_API_BASE_URL }).score(testId, scope);
  if (admission.status === 'refused' || admission.status === 'not-found') notFound();
  // TUT-13: the named insights read; its outage leaves the earlier sections in place with an honest notice.
  // The score read above already admitted the page; a Tutor whose access predates the named read keeps the earlier
  // sections only (no named sections, no notice).
  const named = await getTestInsights(testId);
  return <InsightsView testId={testId} scope={scope} loadScore={loadScore} loadCohort={loadCohort}
    title={named.status === 'available' ? named.data.test.title : undefined} className={named.status === 'available' ? named.data.test.class.name : undefined}
    named={named.status === 'available' ? <TestInsightsSections data={named.data} /> : named.status === 'refused' || named.status === 'not-found' ? undefined : <UnavailableSection headingLevel={2} announce="status" message="We couldn't load the test summary. Refresh the page to try again." />} />;
}
