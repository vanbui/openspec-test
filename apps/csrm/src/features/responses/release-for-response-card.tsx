'use client';

import { Loader2Icon, MessageSquareReplyIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import type { ReleaseReadinessRequirement } from '@/features/assessments/assessment-schema';
import { missingCaption, summarizeReleaseReadiness, type ReadinessLinks } from '@/features/assessments/release-readiness-summary';
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';

import { releaseForResponseAction } from './response-actions';
import { ResponseStageDialog } from './response-dialog';
import {
  assignedAnalystLine,
  messageHint,
  nextRoundNumber,
  nothingIsFinalLine,
  participantLine,
  readinessCountLine,
  RELEASE_MESSAGE_DRAFT,
  releasedForResponseToast,
  releaseMessageError,
  undecidedEarlierLine,
  type Participant,
  type ReleaseForResponseFacts,
  type ReleaseForResponseReadiness,
  type ResponseRound,
} from './response-domain';

/*
 * `Release for response` (17-UI-SPEC §3.1 and §3.2; D-09, D-10, D-13, D-70): the readiness card in the details and
 * readiness grid, before `Release readiness`, and its governance confirmation. The editor loads this whole module with
 * next/dynamic (D-72), so its first load carries only the loading skeleton. The served readiness decides what is
 * outstanding and Strapi checks every requirement again when the analyst releases; the card only presents it and offers
 * the act to the assigned analyst. Nothing here is final: the confirmation says so, and no Undo follows (X-14).
 */

export type ReleaseForResponseCardProps = {
  assessmentId: string;
  assessmentNumber: string;
  requestId: string;
  /** The session draft owner key; null keeps the message for this page only. */
  ownerKey: string | null;
  readiness: ReleaseForResponseReadiness;
  /** The latest round, which says when the last one closed and which round releasing again opens. */
  latestRound: ResponseRound | null;
  /** Who will read the assessment, named in the confirmation. */
  participants: readonly Pick<Participant, 'documentId' | 'displayName' | 'parts' | 'ownedRiskCount'>[];
  release: ReleaseForResponseFacts;
  /** Each active Risk's number by id, so a per-Risk requirement names its Risk. */
  riskNumbers: Readonly<Record<string, string>>;
  /** 18-17 (18-UI-SPEC §1.2): what a row needs to open Risks with its cell active, or the risk’s sheet. */
  readinessLinks: ReadinessLinks;
  /** The release succeeded: the editor moves focus to the round panel once the page shows it. */
  onReleased: (round: ResponseRound) => void;
};

/* 10 §14 anatomy, as the editor's Release readiness renders its rows. */
const linkClass = 'min-w-0 break-words text-text-link underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
const rowClass = 'grid min-w-0 gap-1 rounded-md border border-border p-3';

/** The served release-for-response rows in release readiness's shape, so the card reads as 10 §14's anatomy. */
function readinessRequirements(readiness: ReleaseForResponseReadiness, riskNumbers: Readonly<Record<string, string>>): ReleaseReadinessRequirement[] {
  return readiness.requirements.map((requirement) => requirement.riskId === undefined
    ? { scope: 'assessment', key: requirement.key, label: requirement.label, state: requirement.state, destination: requirement.destination }
    : { scope: 'risk', key: requirement.key, label: requirement.label, state: requirement.state, destination: requirement.destination, riskNumber: riskNumbers[requirement.riskId] ?? 'Risk' });
}

export function ReleaseForResponseCard({ assessmentId, assessmentNumber, latestRound, onReleased, ownerKey, participants, readiness, readinessLinks, release, requestId, riskNumbers }: ReleaseForResponseCardProps) {
  const summary = summarizeReleaseReadiness({ ready: readiness.ready, requirements: readinessRequirements(readiness, riskNumbers) }, readinessLinks);
  const roundNumber = nextRoundNumber({ latest: latestRound });
  const listId = useId();
  const lastClosed = latestRound?.closedAt ? latestRound : null;
  const offered = release.viewerMayAct && readiness.ready;
  const otherAnalyst = release.viewerMayAct ? null : assignedAnalystLine(release.assignedAnalyst?.displayName ?? null, 'release');

  return (
    <Card>
      <CardHeader>
        <h2 className="text-heading-sm">Release for response</h2>
        <CardDescription>The Requestor and the risk owners read the whole assessment and respond on their risks. Nothing is final. We check every requirement again when you release.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm font-medium tabular-nums" id={listId}>{readinessCountLine(summary)}</p>
        {summary.outstandingAssessment.length + summary.outstandingRisks.length > 0 ? (
          <ul aria-labelledby={listId} className="grid gap-2 text-sm">
            {summary.outstandingAssessment.map((item) => (
              <li className={rowClass} key={item.key}>{item.href ? <a className={linkClass} href={item.href}>{item.label}</a> : <span className="min-w-0 break-words">{item.label}</span>}</li>
            ))}
            {summary.outstandingRisks.map((row) => (
              <li className={rowClass} key={row.href}>
                <a className={linkClass} href={row.href}>{row.riskNumber}</a>
                <span className="break-words text-xs text-muted-foreground">{missingCaption(row.missing)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {lastClosed ? (
          <p className="text-xs text-muted-foreground">
            Round {lastClosed.number.toLocaleString('en-AU')} closed <LocalInstant style="date" value={lastClosed.closedAt} />. Releasing again opens round {roundNumber.toLocaleString('en-AU')}.
          </p>
        ) : null}
        {offered ? (
          <ReleaseForResponseConfirmation
            assessmentId={assessmentId}
            assessmentNumber={assessmentNumber}
            assignedAnalystName={release.assignedAnalyst?.displayName ?? null}
            onReleased={onReleased}
            ownerKey={ownerKey}
            participants={participants}
            requestId={requestId}
            roundNumber={roundNumber}
            undecidedFromEarlierRounds={readiness.undecidedFromEarlierRounds}
          />
        ) : null}
        {otherAnalyst ? <p className="text-sm text-muted-foreground">{otherAnalyst}</p> : null}
      </CardContent>
    </Card>
  );
}

function ReleaseForResponseConfirmation({ assessmentId, assessmentNumber, assignedAnalystName, onReleased, ownerKey, participants, requestId, roundNumber, undecidedFromEarlierRounds }: {
  assessmentId: string;
  assessmentNumber: string;
  assignedAnalystName: string | null;
  onReleased: (round: ResponseRound) => void;
  ownerKey: string | null;
  participants: ReleaseForResponseCardProps['participants'];
  requestId: string;
  roundNumber: number;
  undecidedFromEarlierRounds: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const released = useRef(false);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const messageId = useId();
  const hintId = `${messageId}-hint`;
  const errorId = `${messageId}-error`;
  const undecided = undecidedEarlierLine(undecidedFromEarlierRounds);

  /* §3.2 (D-70): the message is kept in the session store until the release succeeds; a page without a key keeps it here. */
  const keep = (value: string) => {
    if (ownerKey) writeSessionDraft(RELEASE_MESSAGE_DRAFT, ownerKey, assessmentId, value);
  };

  function openConfirmation() {
    const kept = ownerKey ? readSessionDraft(RELEASE_MESSAGE_DRAFT, ownerKey, assessmentId) : null;
    if (kept !== null) setMessage(kept);
    setMessageError(null);
    setRefusal(null);
    released.current = false;
    setOpen(true);
  }

  async function confirm() {
    if (pending) return;
    const error = releaseMessageError(message);
    setMessageError(error);
    /* UR-14 (contract 3.3.1): the message's error moves focus to the message, which the error describes. */
    if (error) {
      messageField.current?.focus();
      return;
    }
    setRefusal(null);
    setPending(true);
    const trimmed = message.trim();
    const result = await releaseForResponseAction({ assessmentId, requestId, ...(trimmed ? { message: trimmed } : {}), roundNumber, assignedAnalystName });
    setPending(false);
    if (!result.ok) {
      if (result.kind === 'field') {
        setMessageError(result.message);
        messageField.current?.focus();
      } else setRefusal(result.message);
      /* U2: a release the server found not ready refreshes the card's checklist behind the dialog. */
      if (result.reason === 'RELEASE_FOR_RESPONSE_NOT_READY') router.refresh();
      return;
    }
    released.current = true;
    if (ownerKey) clearSessionDraft(RELEASE_MESSAGE_DRAFT, ownerKey, assessmentId);
    setMessage('');
    setOpen(false);
    successToast(releasedForResponseToast(assessmentNumber, result.data.number));
    router.refresh();
    onReleased(result.data);
  }

  return (
    <>
      {/* UR-17 (contract 2.5.8): a 44px touch target below 768px, as every other Phase 17 action. */}
      <Button className="justify-self-start max-md:min-h-11" onClick={openConfirmation} type="button"><MessageSquareReplyIcon aria-hidden="true" />Release for response</Button>
      <ResponseStageDialog
        actions={(
          <>
            <Button disabled={pending} onClick={() => setOpen(false)} type="button" variant="outline">Keep editing</Button>
            <Button aria-disabled={pending || undefined} onClick={confirm} type="button">
              {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Releasing…</> : 'Release for response'}
            </Button>
          </>
        )}
        onCloseAutoFocus={(event) => {
          /* After a release the trigger is gone; the editor moves focus to the round panel instead. */
          if (released.current) event.preventDefault();
        }}
        onOpenChange={(next) => {
          if (!pending) setOpen(next);
        }}
        open={open}
        size="form"
        title={`Release ${assessmentNumber} for response?`}
      >
        <p className="text-sm">They will read the whole assessment and can respond on their risks:</p>
        <ul className="grid gap-1 text-sm">
          {participants.map((person) => <li className="[overflow-wrap:anywhere]" key={person.documentId}>{participantLine(person)}</li>)}
        </ul>
        <p className="text-sm">{nothingIsFinalLine(roundNumber)}</p>
        {undecided ? <p className="text-sm text-muted-foreground">{undecided}</p> : null}
        <div className="grid gap-2">
          <label className="text-sm font-medium" htmlFor={messageId}>Message to participants (optional)</label>
          <Textarea
            aria-describedby={messageError ? `${errorId} ${hintId}` : hintId}
            aria-invalid={messageError ? true : undefined}
            id={messageId}
            ref={messageField}
            onChange={(event) => {
              setMessage(event.target.value);
              keep(event.target.value);
              if (messageError) setMessageError(null);
            }}
            value={message}
          />
          {messageError ? <p className="text-sm text-destructive" id={errorId}>{messageError}</p> : null}
          <p className="text-xs text-muted-foreground" id={hintId}>{messageHint(roundNumber)}</p>
        </div>
        {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
      </ResponseStageDialog>
    </>
  );
}
