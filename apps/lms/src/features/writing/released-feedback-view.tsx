import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { type OwnWriting } from './editor-state';
import type { ReleasedFeedback } from './released-feedback';
import { LiveMessage } from '@/features/shell/states';
import { DescriptionList } from '@/components/page/description-list';
import { LocalTime } from '@/components/page/local-time';

export function ReleasedFeedbackView({ writing, feedback }: { writing: OwnWriting; feedback: ReleasedFeedback }) {
  return <section className="grid min-w-0 content-start gap-8 lg:grid-cols-2" aria-label="Your submitted writing">
    <div className="grid min-w-0 content-start gap-4">
    <h2 className="lms-section-title">Writing submitted</h2><LiveMessage>Submitted</LiveMessage>
    {writing.submittedAt && <p><LocalTime value={writing.submittedAt} prefix="Submitted" /></p>}
    <p className="whitespace-pre-wrap wrap-anywhere rounded-md border border-border bg-card p-4 text-card-foreground">{writing.submissionText}</p>
    </div>
    <section className="grid min-w-0 content-start gap-4" aria-label="Writing feedback">
      <h2 className="lms-section-title">Feedback</h2>
      {feedback.status === 'unreleased' ? <p>Feedback is not available yet. Return here after your tutor releases it.</p> : <>
        <p><LocalTime value={feedback.releasedAt} prefix="Released" /></p>
        <p>{feedback.score == null ? 'Score not available' : `Score: ${feedback.score}`}</p>
        {feedback.feedback?.trim() ? <div><h3 className="font-medium">Tutor feedback</h3><p className="whitespace-pre-wrap wrap-anywhere">{feedback.feedback}</p></div> : <p>No feedback was included with this release.</p>}
        {feedback.correction?.trim() && <div><h3 className="font-medium">Reviewed correction</h3><p className="whitespace-pre-wrap wrap-anywhere">{feedback.correction}</p></div>}
        {feedback.rubric.length > 0 && <DescriptionList layout="inline" className="gap-2" items={feedback.rubric.map(item => ({ term: item.label, value: `${item.points} points` }))} />}
      </>}
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/homework/${writing.homeworkId}`} className="lms-inline-link">View homework</Link>
        <form action={`/submissions/${writing.documentId}`} method="get"><Button type="submit" variant="outline">Refresh feedback</Button></form>
      </div>
    </section>
  </section>;
}
