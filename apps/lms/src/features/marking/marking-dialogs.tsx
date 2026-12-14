import type { ComponentProps } from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { TutorMarking } from './marking-schema';
import { rubricLines, type MarkingTransition } from './marking-state';
import { RubricSummary } from './marking-rubric';
import { outOf, rubricMaximum } from '@/features/writing/rubric-presentation';

type MarkingDialogsProps = {
  destination: string | undefined;
  review: MarkingTransition | undefined;
  busy: boolean;
  editable: boolean;
  overLimit: boolean;
  base: TutorMarking;
  onDepartureOpenChange: (open: boolean) => void;
  onReviewOpenChange: (open: boolean) => void;
  onDepartureOpenAutoFocus: NonNullable<
    ComponentProps<typeof AlertDialogContent>['onOpenAutoFocus']
  >;
  onDepartureCloseAutoFocus: NonNullable<
    ComponentProps<typeof AlertDialogContent>['onCloseAutoFocus']
  >;
  onReviewOpenAutoFocus: NonNullable<
    ComponentProps<typeof AlertDialogContent>['onOpenAutoFocus']
  >;
  onReviewCloseAutoFocus: NonNullable<
    ComponentProps<typeof AlertDialogContent>['onCloseAutoFocus']
  >;
  onKeepEditing: () => void;
  onSaveAndLeave: () => void;
  onLeave: () => void;
  onKeepMarking: () => void;
  onConfirm: () => void;
  /** TUT-11: present only with a queue context; publishes, then opens the next item of that queue. */
  onConfirmNext?: () => void;
};

export function MarkingDialogs({
  destination,
  review,
  busy,
  editable,
  overLimit,
  base,
  onDepartureOpenChange,
  onDepartureOpenAutoFocus,
  onDepartureCloseAutoFocus,
  onKeepEditing,
  onSaveAndLeave,
  onLeave,
  onReviewOpenChange,
  onReviewOpenAutoFocus,
  onReviewCloseAutoFocus,
  onKeepMarking,
  onConfirm,
  onConfirmNext,
}: MarkingDialogsProps) {
  return (
    <>
      <AlertDialog open={!!destination} onOpenChange={onDepartureOpenChange}>
        <AlertDialogContent
          className="max-h-[85dvh] overflow-y-auto"
          onOpenAutoFocus={onDepartureOpenAutoFocus}
          onCloseAutoFocus={onDepartureCloseAutoFocus}
        >
          <AlertDialogTitle>Leave unsaved marking?</AlertDialogTitle>
          <AlertDialogDescription>
            Your latest feedback, correction and rubric selections have not been
            saved. Leaving without saving discards these local edits.
          </AlertDialogDescription>
          <Button
            id="keep-editing"
            variant="outline"
            autoFocus
            onClick={onKeepEditing}
          >
            Keep editing
          </Button>
          <Button
            disabled={busy || !editable || overLimit}
            onClick={onSaveAndLeave}
          >
            Save marking and leave
          </Button>
          <Button variant="outline" disabled={busy} onClick={onLeave}>
            Leave without saving
          </Button>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!review} onOpenChange={onReviewOpenChange}>
        <AlertDialogContent
          className="max-h-[85dvh] overflow-y-auto"
          onOpenAutoFocus={onReviewOpenAutoFocus}
          onCloseAutoFocus={onReviewCloseAutoFocus}
        >
          <AlertDialogTitle>
            {review === 'publish' ? 'Publish marking?' : 'Reset marking?'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {review === 'publish'
              ? 'Publishing makes this saved feedback, correction, rubric and score visible to the Student.'
              : "This clears feedback, correction, rubric, score, suggestions and publication. Running suggestions are cancelled. Your unsaved marking will be discarded after reset. The Student's essay remains submitted."}
          </AlertDialogDescription>
          {review === 'publish' && (
            <section
              aria-label="Saved marking to publish"
              className="min-w-0 break-words"
            >
              <h2>Feedback for Student</h2>
              <p className="whitespace-pre-wrap">
                {base.tutorFeedback || 'No feedback saved yet.'}
              </p>
              <h2>Corrected writing for Student</h2>
              <p className="whitespace-pre-wrap">
                {base.tutorCorrection || 'No correction saved yet.'}
              </p>
              <RubricSummary
                lines={rubricLines(
                  base.writingHomework.criteria,
                  base.tutorRubric,
                )}
              />
              <p>{outOf(base.finalScore, rubricMaximum(base.writingHomework.criteria)) ? `Saved score: ${outOf(base.finalScore, rubricMaximum(base.writingHomework.criteria))}` : 'Score unavailable'}</p>
            </section>
          )}
          <Button
            id="keep-marking"
            variant="outline"
            disabled={busy}
            onClick={onKeepMarking}
          >
            {review === 'publish' ? 'Keep reviewing' : 'Keep marking'}
          </Button>
          <Button
            variant={review === 'reset' ? 'outline' : 'default'}
            className={
              review === 'reset'
                ? 'border-destructive text-destructive'
                : undefined
            }
            disabled={busy}
            onClick={onConfirm}
          >
            {review === 'publish' ? 'Publish marking' : 'Reset marking'}
          </Button>
          {review === 'publish' && onConfirmNext ? (
            <Button variant="outline" disabled={busy} onClick={onConfirmNext}>
              Publish and next
            </Button>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
