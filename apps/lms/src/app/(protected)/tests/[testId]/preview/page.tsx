import { notFound } from 'next/navigation';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { getTutorPreview } from '@/features/tutor-tests/tutor-test-service';
import { PreviewView } from '@/features/tutor-tests/preview-view';
export const dynamic = 'force-dynamic';
async function Preview({ testId }: { testId: string }) {
  const outcome = await getTutorPreview(testId);
  // QA-06: a test outside the Tutor's classes and a missing one are the same 404.
  if (outcome.status === 'refused' || outcome.status === 'not-found') notFound();
  return <PreviewView testId={testId} outcome={outcome} scope={outcome.scope} />;
}
export default async function Page({ params, searchParams }: { params: Promise<{ testId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { testId } = await params;
  if (!documentIdSchema.safeParse(testId).success || Object.keys(await searchParams).length) notFound();
  return <Preview testId={testId} />;
}
