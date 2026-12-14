import { RequiredMedia } from '@/features/media/required-media';
import { notFound, redirect } from 'next/navigation';
import { getOwnWriting, writingIdentity } from '@/features/writing/submission-service';
import { WritingEditor } from '@/features/writing/writing-editor';
import { getHomeworkPage } from '@/features/writing/writing-service';
import { HomeworkDetailView, OwnWritingUnavailable, promptReady } from '@/features/writing/writing-view';
import { ReleasedFeedbackView } from '@/features/writing/released-feedback-view';

/** R5: the one canonical writing page; the prompt, the open rubric and the current writing action together. */
async function Content({ homeworkId }: { homeworkId: string }) {
  async function retry() {
    'use server';
    return <Content homeworkId={homeworkId} />;
  }
  const result = await getHomeworkPage(homeworkId);
  // QA-06: refused and missing read the same, as a 404, decided before anything streams.
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const identity = result.status === 'available' ? await writingIdentity() : undefined;
  if (!identity || result.status !== 'available') return <HomeworkDetailView result={result} retry={retry} />;
  const homework = result.data;
  // Visiting never creates a draft: no submission is an empty editor; an own draft resumes its acknowledged revision.
  const own = await getOwnWriting(homework);
  if (own.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(`/homework/${homeworkId}`)}`);
  const ready = promptReady(homework);
  const work = own.status === 'unavailable' ? <OwnWritingUnavailable retry={retry} />
    : !ready ? undefined
      : own.status === 'available' && own.writing.submissionStatus === 'SUBMITTED' ? undefined
        : <WritingEditor key={own.status === 'available' ? `${identity.scope}:${own.writing.documentId}` : identity.scope} homeworkId={homeworkId}
          scope={identity.scope} initial={own.status === 'available' ? own.writing : undefined} />;
  const submitted = own.status === 'available' && own.writing.submissionStatus === 'SUBMITTED' ? own : undefined;
  return <RequiredMedia key={identity.scope} ids={homework.promptImage ? [homework.promptImage.documentId ?? 'missing'] : []}>
    <HomeworkDetailView result={result} retry={retry} scope={identity.scope} own={own} work={work}
      submitted={submitted && <ReleasedFeedbackView writing={submitted.writing} feedback={submitted.feedback} />} />
  </RequiredMedia>;
}
export default async function HomeworkDetailPage({ params }: { params: Promise<{ homeworkId: string }> }) {
  return <Content homeworkId={(await params).homeworkId} />;
}
