import { RequiredMedia } from '@/features/media/required-media';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { ReleasedFeedbackView } from '@/features/writing/released-feedback-view';
import { createSubmissionService } from '@/features/writing/submission-service';
import { getHomeworkPage } from '@/features/writing/writing-service';
import { HomeworkDetailView } from '@/features/writing/writing-view';
import { WritingEditor } from '@/features/writing/writing-editor';
import { PageHeader } from '@/components/page/page-header';

export default async function SubmissionPage({ params }: { params: Promise<{ submissionId: string }> }) {
  const { submissionId } = await params;
  const model = await createSubmissionService({ baseUrl: process.env.LMS_API_BASE_URL }).load(submissionId);
  if (!model) return <section className="grid gap-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/homework', label: 'Homework' }]} current="Your submission" />} title="Writing submission" />
    <p>This writing is not available to you. Reload to check your access.</p></section>;
  const result = await getHomeworkPage(model.writing.homeworkId);
  async function retry() { 'use server'; return <SubmissionPage params={Promise.resolve({ submissionId })} />; }
  if (result.status === 'available' && model.writing.submissionStatus === 'SUBMITTED') return <RequiredMedia key={model.scope} ids={result.data.promptImage ? [result.data.promptImage.documentId ?? "missing"] : []}><div className="grid min-w-0 gap-8">
    <HomeworkDetailView result={result} retry={retry} scope={model.scope} onSubmissionPage />
    <ReleasedFeedbackView writing={model.writing} feedback={model.feedback} />
  </div></RequiredMedia>;
  return <RequiredMedia key={model.scope} ids={result.status === 'available' && result.data.promptImage ? [result.data.promptImage.documentId ?? "missing"] : []}><div className="grid min-w-0 gap-8 lg:grid-cols-2">
    <HomeworkDetailView result={result} retry={retry} scope={model.scope} onSubmissionPage />
    {result.status === 'available' && result.data.promptText?.trim() && (!result.data.promptImage || !!result.data.promptImage.documentId)
      && <WritingEditor key={`${model.scope}:${submissionId}`} homeworkId={model.writing.homeworkId} scope={model.scope} initial={model.writing} />}
  </div></RequiredMedia>;
}
