import { Suspense } from 'react';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { getTutorPreview } from '@/features/tutor-tests/tutor-test-service';
import { PreviewView } from '@/features/tutor-tests/preview-view';
export const dynamic = 'force-dynamic';
async function Preview({ testId }: { testId: string }) {
  const outcome = await getTutorPreview(testId);
  return <PreviewView testId={testId} outcome={outcome} scope={outcome.scope} />;
}
export default async function Page({ params, searchParams }: { params: Promise<{ testId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { testId } = await params;
  if (!documentIdSchema.safeParse(testId).success || Object.keys(await searchParams).length) return <PreviewView testId="" outcome={{ status: 'not-found' }} />;
  return <Suspense fallback={<PreviewView testId={testId} outcome={{ status: 'loading' }} />}><Preview testId={testId} /></Suspense>;
}
