import { Button } from '@/components/ui/button';
import { type OwnWriting } from './editor-state';
import type { ReleasedFeedback } from './released-feedback';
import { outOf } from './rubric-presentation';
import { LiveMessage } from '@/features/shell/states';
import { DescriptionList } from '@/components/page/description-list';
import { LocalTime } from '@/components/page/local-time';

/** R5: the submitted writing, read-only, then published feedback only, in the canonical homework context. */
export function ReleasedFeedbackView({ writing, feedback }: { writing: OwnWriting; feedback: ReleasedFeedback }) {
  return <section className="grid min-w-0 content-start gap-8" aria-label="Your submitted writing">
    <div className="grid min-w-0 content-start gap-4">
    <h2 className="lms-section-title">Writing submitted</h2><LiveMessage>Submitted</LiveMessage>
    {writing.submittedAt && <p><LocalTime value={writing.submittedAt} prefix="Submitted" /></p>}
    <p className="whitespace-pre-wrap wrap-anywhere rounded-md border border-border bg-card p-4 text-card-foreground">{writing.submissionText}</p>
    </div>
    <section id="feedback" className="grid min-w-0 scroll-mt-24 content-start gap-4" aria-label="Writing feedback">
      <h2 className="lms-section-title">Feedback</h2>
      {feedback.status === 'unreleased' ? <p>Feedback is not available yet. Your Tutor is checking your writing.</p> : <>
        <p><LocalTime value={feedback.releasedAt} prefix="Feedback ready" /></p>
        {feedback.amendment && <div className="grid gap-1 rounded-md border border-info-border bg-info-subtle p-4 text-foreground" role="note">
          <p className="font-medium"><LocalTime value={feedback.amendment.at} prefix="Updated by your Tutor on" /></p>
          {feedback.amendment.note && <p className="whitespace-pre-wrap wrap-anywhere">{feedback.amendment.note}</p>}
        </div>}
        <p>{outOf(feedback.score, feedback.maximum) ? `Score: ${outOf(feedback.score, feedback.maximum)}` : 'Score unavailable'}</p>
        {feedback.feedback?.trim() ? <div><h3 className="font-medium">Tutor feedback</h3><p className="whitespace-pre-wrap wrap-anywhere">{feedback.feedback}</p></div> : <p>Your Tutor has not added a comment.</p>}
        {feedback.correction?.trim() && <div><h3 className="font-medium">Reviewed correction</h3><p className="whitespace-pre-wrap wrap-anywhere">{feedback.correction}</p></div>}
        {feedback.rubric.length > 0 && <DescriptionList layout="inline" className="gap-2" items={feedback.rubric.map(item => ({ term: item.label,
          value: `${outOf(item.points, item.maximum) ?? 'Score unavailable'} · ${item.description ?? 'Description unavailable'}` }))} />}
      </>}
      <div className="flex flex-wrap items-center gap-3">
        <form action={`/homework/${writing.homeworkId}`} method="get"><Button type="submit" variant="outline">Refresh feedback</Button></form>
      </div>
    </section>
  </section>;
}
