import { RequiredMedia } from '@/features/media/required-media';
import { Suspense } from 'react';
import { writingIdentity } from '@/features/writing/submission-service';
import { WritingEditor } from '@/features/writing/writing-editor';
import { getHomeworkPage } from '@/features/writing/writing-service';
import { HomeworkDetailView, WritingSkeleton } from '@/features/writing/writing-view';

async function Content({ homeworkId }: { homeworkId: string }) {
  async function retry() {
    'use server';
    return <Content homeworkId={homeworkId} />;
  }
  const result = await getHomeworkPage(homeworkId);
  const identity = result.status === 'available' ? await writingIdentity() : undefined;
  const editor = identity && result.status === 'available' && result.data.promptText?.trim() && (!result.data.promptImage || !!result.data.promptImage.documentId)
    && !result.data.submissions.length ? <WritingEditor key={identity.scope} homeworkId={homeworkId} scope={identity.scope} /> : undefined;
  if (!identity || result.status !== 'available') return <HomeworkDetailView result={result} retry={retry} />;
  return <RequiredMedia key={identity.scope} ids={result.data.promptImage ? [result.data.promptImage.documentId ?? "missing"] : []}><div className="grid min-w-0 gap-8 lg:grid-cols-2">
    <HomeworkDetailView result={result} retry={retry} scope={identity.scope} />
    {editor}
  </div></RequiredMedia>;
}
export default async function HomeworkDetailPage({ params }: { params: Promise<{ homeworkId: string }> }) {
  return <Suspense fallback={<WritingSkeleton />}><Content homeworkId={(await params).homeworkId} /></Suspense>;
}
