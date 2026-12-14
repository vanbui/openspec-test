'use client';
import { useRef, useState } from 'react';
import { Info } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  feedbackActions,
  feedbackMessage,
  type FeedbackState,
} from './feedback-state';
import type { MarkingCriterion } from './marking-schema';
import {
  adoptionReplaces,
  rubricLines,
  type AdoptionTarget,
  type ReviewedDraft,
} from './marking-state';
import { LiveMessage } from '@/features/shell/states';

const LABEL: Record<
  AdoptionTarget,
  { field: string; adopt: string; heading: string }
> = {
  feedback: {
    field: 'feedback',
    adopt: 'Adopt feedback into editor',
    heading: 'Suggested feedback',
  },
  correction: {
    field: 'correction',
    adopt: 'Adopt correction into editor',
    heading: 'Suggested correction',
  },
  rubric: {
    field: 'rubric selections',
    adopt: 'Adopt rubric selections',
    heading: 'Suggested rubric selections',
  },
};

export type FeedbackControlsProps = {
  state: FeedbackState;
  /** Fresh Tutor capability and an editable, unreleased submission. */
  allowed: boolean;
  /** A request, retry or status check is in flight; no second one may start. */
  busy: boolean;
  paused: boolean;
  draft: ReviewedDraft;
  criteria: MarkingCriterion[] | undefined;
  /** Shown while a newer request is unresolved and older suggestions exist only internally. */
  replacing: boolean;
  undo?: AdoptionTarget;
  /** UI20-13: no guardian consent for AI-assisted marking; the request is replaced by a note. */
  consentMissing?: boolean;
  onRequest: () => void;
  onRetry: (jobId: string) => void;
  onCheck: () => void;
  onPause: () => void;
  onResume: () => void;
  onAdopt: (target: AdoptionTarget) => void;
  onUndo: () => void;
};

/** The advisory section: never part of the essay or the saved marking, and never saves, publishes or releases. */
export function FeedbackControls(props: FeedbackControlsProps) {
  const { state, allowed, busy, paused, draft, criteria } = props;
  const opener = useRef<HTMLButtonElement | null>(null);
  const adopted = useRef(false);
  const [confirm, setConfirm] = useState<AdoptionTarget>();
  const actions = feedbackActions(state);
  const suggestions = actions.adopt ? state.suggestions : undefined;
  const polling = state.phase === 'pending' || state.phase === 'processing';
  const adopt = (target: AdoptionTarget) => {
    adopted.current = false;
    opener.current =
      document.activeElement instanceof HTMLButtonElement
        ? document.activeElement
        : null;
    if (adoptionReplaces(draft, target)) setConfirm(target);
    else props.onAdopt(target);
  };
  const current = (target: AdoptionTarget) =>
    target === 'rubric'
      ? rubricLines(criteria, draft.tutorRubric).join('\n')
      : target === 'feedback'
        ? draft.tutorFeedback
        : draft.tutorCorrection;
  const suggested = (target: AdoptionTarget) =>
    !suggestions
      ? ''
      : target === 'rubric'
        ? rubricLines(criteria, suggestions.rubric).join('\n')
        : suggestions[target];
  return (
    <section
      aria-labelledby="ai-suggestions-heading"
      className="min-w-0 space-y-4 rounded-lg border border-border p-4 md:p-6"
    >
      <h2
        tabIndex={-1}
        id="ai-suggestions-heading"
        className="lms-section-title"
      >
        AI suggestions
      </h2>
      <p className="flex items-start gap-2 text-muted-foreground">
        <Info aria-hidden="true" className="mt-1 size-4 shrink-0" />
        <span>
          Suggestions are advisory. Review and adopt them before saving. Only
          publishing releases your marking.
        </span>
      </p>
      <LiveMessage aria-live="polite">
        {props.replacing && polling
          ? 'New suggestions are being prepared.'
          : feedbackMessage(state)}
      </LiveMessage>
      <div className="flex flex-wrap gap-2">
        {props.consentMissing && (
          <p className="flex items-start gap-2 rounded-lg border border-info-border bg-info-subtle p-3">
            <Info aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <span>AI suggestions are off for this learner: no guardian consent.</span>
          </p>
        )}
        {actions.request && !props.consentMissing && (
          <Button
            variant="outline"
            disabled={!allowed || busy}
            onClick={props.onRequest}
          >
            Request AI suggestions
          </Button>
        )}
        {actions.retry && (
          <Button
            variant="outline"
            disabled={!allowed || busy}
            onClick={() => props.onRetry(actions.retry!)}
          >
            Retry AI suggestions
          </Button>
        )}
        {actions.check && (
          <Button variant="outline" disabled={busy} onClick={props.onCheck}>
            {state.phase === 'status-error'
              ? 'Retry suggestion status'
              : 'Check suggestion status'}
          </Button>
        )}
        {polling &&
          (paused ? (
            <Button variant="outline" onClick={props.onResume}>
              Resume updates
            </Button>
          ) : (
            <Button variant="outline" onClick={props.onPause}>
              Pause updates
            </Button>
          ))}
      </div>
      {suggestions && (
        <div className="space-y-4">
          {(['feedback', 'correction', 'rubric'] as const).map((target) => (
            <section
              key={target}
              aria-label={LABEL[target].heading}
              className="min-w-0 space-y-2 rounded-lg border border-border p-4"
            >
              <h3 className="font-medium">{LABEL[target].heading}</h3>
              {target === 'rubric' ? (
                <ul className="list-disc pl-6">
                  {rubricLines(criteria, suggestions.rubric).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {suggestions[target]}
                </p>
              )}
              <Button
                variant="outline"
                disabled={!allowed}
                onClick={() => adopt(target)}
              >
                {LABEL[target].adopt}
              </Button>
            </section>
          ))}
        </div>
      )}
      {props.undo && (
        <div className="flex flex-wrap items-center gap-2">
          <p>Suggestion adopted — changes not saved.</p>
          <Button variant="outline" onClick={props.onUndo}>
            Undo adoption
          </Button>
        </div>
      )}
      <AlertDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open) setConfirm(undefined);
        }}
      >
        <AlertDialogContent
          className="max-h-[85dvh] overflow-y-auto"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!adopted.current) opener.current?.focus();
          }}
        >
          {confirm && (
            <>
              <AlertDialogTitle>
                Replace your {LABEL[confirm].field}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                This replaces the current editor content. It will not save or
                publish your marking.
              </AlertDialogDescription>
              <section
                aria-label="Replacement comparison"
                className="min-w-0 space-y-2 break-words"
              >
                <h3 className="font-medium">Current {LABEL[confirm].field}</h3>
                <p className="whitespace-pre-wrap">{current(confirm)}</p>
                <h3 className="font-medium">Suggestion</h3>
                <p className="whitespace-pre-wrap">{suggested(confirm)}</p>
              </section>
              <Button
                variant="outline"
                autoFocus
                onClick={() => setConfirm(undefined)}
              >
                Keep current {LABEL[confirm].field}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const target = confirm;
                  adopted.current = true;
                  setConfirm(undefined);
                  props.onAdopt(target);
                }}
              >
                Replace with suggestion
              </Button>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
