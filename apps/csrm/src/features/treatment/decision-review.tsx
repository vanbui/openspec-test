'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';

import { AlertUrgencyBadge } from '@/components/csrm/alert-urgency-badge';
import { ConfirmDialog } from '@/components/csrm/confirm-dialog';
import { LocalInstant } from '@/components/csrm/local-time';
import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { PresentedStatusBadge } from '@/components/csrm/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { ACCEPTANCE_NO_LONGER_STANDS_RATIONALE_FIELD, ACCEPTANCE_STANDS_RATIONALE_FIELD, treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import { reviewDecisionAction } from './treatment-actions';
import { addCalendarMonths, formatTreatmentDate, lastConfirmationOf, reviewAuthorityLine, reviewOpen, reviewPartWords, type DecisionReviewFacts, type EarlierDecisionReview, type ReviewPart } from './treatment-domain';
import { decisionReviewPresentation, partLabel } from './treatment-status-presentation';

/*
 * Phase 20 (20-17; D-17; G-14; X-64; 20-UI-SPEC §5, §15 Y3): the decision review of a released, open risk with a standing
 * Accept or an exception. Everyone who reads the risk sees the status line and the served authority line; only its
 * reviewer, while the review is open and the server allows it, sees the form, and each outcome is confirmed in a dialog
 * first. Analysts and other readers never see the form or a disabled one. Strapi decides who may review.
 */
const RATIONALE_LIMIT = 2000;

/* 22-UI-SPEC pilot amendment 3: an earlier review's outcome word; a confirmed exception was renewed. */
function earlierReviewOutcome(review: Pick<EarlierDecisionReview, 'outcome' | 'exception'>): 'Confirmed' | 'Renewed' | 'Not confirmed' {
  if (review.outcome === 'not-confirmed') return 'Not confirmed';
  return review.exception ? 'Renewed' : 'Confirmed';
}

/*
 * 22-22 (ruling 12; 22-UI-SPEC pilot amendment 3; follow-up item 7): `Earlier reviews ({k})`, an outline small toggle
 * that lists the served earlier reviews newest first, each its outcome word, then who, in which part and when, then the
 * rationale as prose. Closed by default; absent when there are none. The last confirmation stays on the status line,
 * and Strapi serves it apart from these.
 */
function EarlierReviews({ count, reviews }: { count: number; reviews: readonly EarlierDecisionReview[] }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (count < 1) return null;
  return (
    <div className="grid gap-3">
      <div>
        <Button aria-controls={listId} aria-expanded={expanded} onClick={() => setExpanded((open) => !open)} size="sm" type="button" variant="outline">
          {`Earlier reviews (${count.toLocaleString('en-AU')})`}
        </Button>
      </div>
      {expanded ? (
        <ol className="grid gap-4" id={listId}>
          {reviews.map((review, index) => (
            <li className="grid min-w-0 gap-1" key={`${review.reviewedAt}-${index}`}>
              <span className="text-sm font-medium text-foreground">{earlierReviewOutcome(review)}</span>
              <span className="text-xs text-foreground-secondary">
                {review.reviewer?.displayName?.trim() || 'Name not available'} · {reviewPartWords(review.part)} · <LocalInstant style="date" value={review.reviewedAt} />
              </span>
              {review.rationale?.trim() ? <p className="whitespace-pre-wrap break-words text-sm text-foreground">{review.rationale}</p> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

export function DecisionReview({ canReview, exception, people, rating, review, reviewerName, reviewerPart, riskId, riskNumber, today, viewerParts }: {
  riskId: string;
  riskNumber: string;
  rating: string;
  review: DecisionReviewFacts;
  /** The served reviewer's part, or null when Strapi serves nobody who can review (22-26). */
  reviewerPart: ReviewPart | null;
  reviewerName: string | null;
  viewerParts: readonly string[];
  exception: boolean;
  /** The server's review-decision act for this viewer. */
  canReview: boolean;
  today: string;
  /** The risk's people's ids, so the last confirmation names the part its person holds (WT-13); absent, no part. */
  people?: Readonly<{ riskOwner?: string | null; executiveApprover?: string | null }>;
}) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<'confirmed' | 'not-confirmed'>('confirmed');
  const [rationale, setRationale] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [confirming, setConfirming] = useState(false);
  const ids = { field: useId(), error: useId(), title: useId() };
  /* WT-08 (WCAG 2.4.3): the confirmation opens from the form's action, not a trigger, so that action takes focus back. */
  const submitRef = useRef<HTMLButtonElement>(null);
  useLeaveGuard(rationale.trim().length > 0);
  const open = reviewOpen(review);
  // D-13 (WT-02): Strapi's review-decision act decides who reviews; the page never second-guesses it from a part.
  const showForm = canReview && open;
  const nextReview = review.intervalMonths ? addCalendarMonths(today, review.intervalMonths) : null;
  const title = exception ? 'Renew exception' : 'Review acceptance';

  function check(): string | null {
    const trimmed = rationale.trim();
    if (trimmed.length === 0 || trimmed.length > RATIONALE_LIMIT) return outcome === 'confirmed' ? ACCEPTANCE_STANDS_RATIONALE_FIELD : ACCEPTANCE_NO_LONGER_STANDS_RATIONALE_FIELD;
    return null;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = check();
    setFieldError(error);
    if (!error) setConfirming(true);
  }

  async function confirm() {
    setRefusal(null);
    let result: Awaited<ReturnType<typeof reviewDecisionAction>>;
    try {
      result = await reviewDecisionAction({ riskId, outcome, rationale, base: { reviewDate: review.date } });
    } catch {
      /* WT-07 (§15 Y1): a send that fails on the way reads the retryable sentence, and the rationale is kept. */
      setConfirming(false);
      setRefusal(treatmentRefusal({}));
      return;
    }
    setConfirming(false);
    if (!result.ok) {
      /* WT-14 (§15 Y3): DECISION_NOT_PERMITTED names the reviewer and their part. */
      setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, {
        riskNumber,
        ...(review.opensOn ? { reviewOpensOn: formatTreatmentDate(review.opensOn) } : {}),
        name: reviewerName?.trim() || null,
        part: reviewerPart ? reviewPartWords(reviewerPart) : null,
      }));
      return;
    }
    const next = result.nextReviewDate ? formatTreatmentDate(result.nextReviewDate) : null;
    if (outcome === 'not-confirmed') successToast(`${riskNumber} no longer counts as accepted. The Security Analyst has been told.`);
    else if (exception) successToast(next ? `Exception on ${riskNumber} renewed. Next review by ${next}.` : `Exception on ${riskNumber} renewed.`);
    else successToast(next ? `Acceptance of ${riskNumber} confirmed. Next review by ${next}.` : `Acceptance of ${riskNumber} confirmed.`);
    setRationale('');
    router.refresh();
  }

  const confirmed = lastConfirmationOf(review, people);
  const badge = review.state === 'not-confirmed' || review.state === 'reviewer-missing'
    ? <PresentedStatusBadge presentation={decisionReviewPresentation[review.state]} />
    : review.state === 'overdue' ? <AlertUrgencyBadge urgency="overdue" />
    : review.state === 'due-soon' || review.state === 'due' ? <AlertUrgencyBadge urgency="due-soon" /> : null;

  const dialog = outcome === 'not-confirmed'
    ? { title: `Stop accepting ${riskNumber}?`, body: 'It no longer counts as accepted, and the assigned Security Analyst is told so they can reassess it. Your name, the time and your reason are recorded.', action: 'Don’t confirm acceptance' }
    : exception
      ? { title: `Renew the exception for ${riskNumber}?`, body: `The time-limited exception continues, and its next review is due by ${nextReview ? formatTreatmentDate(nextReview) : ''}. Your name, the time and your rationale are recorded.`, action: 'Renew exception' }
      : { title: `Confirm the acceptance of ${riskNumber}?`, body: `It stays accepted, and its next review is due by ${nextReview ? formatTreatmentDate(nextReview) : ''}. Your name, the time and your rationale are recorded, and the Security Analyst can read them.`, action: 'Confirm acceptance' };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2" data-slot="decision-review-status">
        {badge}
        {review.date ? <span className="text-xs text-foreground-secondary">Review by {formatTreatmentDate(review.date)}</span> : null}
        {confirmed ? (
          <span className="text-xs text-foreground-secondary">
            Last confirmed by {[confirmed.name, partLabel(confirmed.part)].filter(Boolean).join(' · ')} · <LocalInstant style="date" value={confirmed.at} />
          </span>
        ) : null}
      </div>
      <p className="text-sm text-foreground">{reviewAuthorityLine({ rating, reviewerPart, reviewerName, viewerParts, review, exception })}</p>
      <EarlierReviews count={review.earlierReviewCount ?? 0} reviews={review.earlierReviews ?? []} />
      {refusal ? <Alert role="alert" variant="destructive"><AlertDescription>{refusal.body}</AlertDescription></Alert> : null}
      {showForm ? (
        <form aria-labelledby={ids.title} className="grid gap-4 rounded-lg border border-border bg-surface p-4" noValidate onSubmit={submit}>
          <h3 className="text-heading-sm font-display" id={ids.title}>{title}</h3>
          <SegmentedControl
            label="Outcome"
            onValueChange={(next) => { setOutcome(next); setFieldError(null); }}
            options={[{ value: 'confirmed', label: 'Confirm' }, { value: 'not-confirmed', label: 'Don’t confirm' }]}
            value={outcome}
          />
          <div className="grid gap-1.5">
            <Label htmlFor={ids.field}>{outcome === 'confirmed' ? 'Why the acceptance still stands' : 'Why it no longer stands'}</Label>
            <Textarea aria-describedby={fieldError ? ids.error : undefined} aria-invalid={fieldError ? true : undefined} id={ids.field} onChange={(event) => setRationale(event.target.value)} rows={4} value={rationale} />
            {fieldError ? <p className="text-sm text-destructive" id={ids.error}>{fieldError}</p> : null}
          </div>
          <div><Button ref={submitRef} type="submit">{title}</Button></div>
        </form>
      ) : null}
      <ConfirmDialog
        cancelLabel="Keep reviewing"
        confirmLabel={dialog.action}
        confirmVariant="default"
        description={dialog.body}
        onCloseAutoFocus={(event) => {
          if (!submitRef.current) return;
          event.preventDefault();
          submitRef.current.focus();
        }}
        onConfirm={confirm}
        onOpenChange={setConfirming}
        open={confirming}
        pendingLabel={dialog.action}
        title={dialog.title}
      />
    </div>
  );
}
