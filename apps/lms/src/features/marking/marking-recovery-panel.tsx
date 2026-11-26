import { Field } from '@/components/form/field';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { LiveMessage } from '@/features/shell/states';
import type { TutorMarking } from './marking-schema';
import {
  rubricLines,
  sameMarkingContext,
  type ReviewedDraft,
} from './marking-state';
import { RubricSummary } from './marking-rubric';

type MarkingRecoveryPanelProps = {
  draft: ReviewedDraft;
  copyNotice: string;
  blocked: 'refused' | 'expired' | 'conflict' | 'uncertain' | undefined;
  busy: boolean;
  onCopy: () => void;
  onCompare: () => void;
};

type MarkingComparisonProps = Pick<
  MarkingRecoveryPanelProps,
  'draft' | 'blocked' | 'busy' | 'onCompare'
> & {
  base: TutorMarking;
  latest: TutorMarking | undefined;
  masked: boolean;
  recovering: boolean;
  checkPublication: boolean;
  onUseLatest: () => void;
  onReapply: () => void;
};

export function MarkingRecoveryPanel({
  draft,
  copyNotice,
  blocked,
  busy,
  onCopy,
  onCompare,
}: MarkingRecoveryPanelProps) {
  return (
    <section aria-label="Unsaved marking recovery" className="space-y-4">
      <h2 className="lms-section-title">Your unsaved marking</h2>
      <Field id="recovery-feedback" label="Feedback for Student">
        {(control) => (
          <Textarea {...control} readOnly value={draft.tutorFeedback} />
        )}
      </Field>
      <Field id="recovery-correction" label="Corrected writing for Student">
        {(control) => (
          <Textarea {...control} readOnly value={draft.tutorCorrection} />
        )}
      </Field>
      <RubricSummary lines={rubricLines(undefined, draft.tutorRubric)} />
      <Button variant="outline" onClick={onCopy}>
        Copy unsaved marking
      </Button>
      <LiveMessage>{copyNotice}</LiveMessage>
      {blocked === 'expired' && (
        <a
          href="/sign-in?returnTo=%2Fmarking"
          target="_blank"
          rel="noopener noreferrer"
          className="lms-inline-link"
        >
          Sign in again
        </a>
      )}
      <Button variant="outline" disabled={busy} onClick={onCompare}>
        Reauthorize and compare marking
      </Button>
    </section>
  );
}

export function MarkingComparison({
  base,
  draft,
  latest,
  masked,
  recovering,
  blocked,
  busy,
  checkPublication,
  onCompare,
  onUseLatest,
  onReapply,
}: MarkingComparisonProps) {
  return (
    <>
      {checkPublication && (
        <Button variant="outline" disabled={busy} onClick={onCompare}>
          Check publication status
        </Button>
      )}
      {blocked && !masked && !recovering && (
        <Button variant="outline" disabled={busy} onClick={onCompare}>
          Compare latest marking
        </Button>
      )}
      {latest && !masked && (
        <section
          aria-label="Latest marking comparison"
          className="space-y-4 rounded-lg border border-border p-4"
        >
          <h2 className="lms-section-title">Latest marking comparison</h2>
          <p>
            {latest.published || latest.releasedAt
              ? 'Published'
              : 'Not published'}
          </p>
          <h3>Your unsaved marking</h3>
          <p className="whitespace-pre-wrap">{draft.tutorFeedback}</p>
          <p className="whitespace-pre-wrap">{draft.tutorCorrection}</p>
          <RubricSummary
            lines={rubricLines(
              base.writingHomework.criteria,
              draft.tutorRubric,
            )}
          />
          <h3>Current server marking</h3>
          <p className="whitespace-pre-wrap">
            {latest.tutorFeedback ?? 'No feedback saved yet.'}
          </p>
          <p className="whitespace-pre-wrap">
            {latest.tutorCorrection ?? 'No correction saved yet.'}
          </p>
          <RubricSummary
            lines={rubricLines(
              base.writingHomework.criteria,
              latest.tutorRubric,
            )}
          />
          {!sameMarkingContext(base, latest) && (
            <p>
              The server marking is closed or its context changed. Your draft
              cannot be reapplied here.
            </p>
          )}
          <Button variant="outline" disabled={busy} onClick={onUseLatest}>
            Use latest marking
          </Button>
          <Button
            variant="outline"
            disabled={busy || !sameMarkingContext(base, latest)}
            onClick={onReapply}
          >
            Reapply my marking
          </Button>
        </section>
      )}
    </>
  );
}
