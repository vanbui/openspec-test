'use client';

import { ChevronDownIcon, ChevronUpIcon, CirclePauseIcon, Loader2Icon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { ParticipationStatusBadge } from '@/components/csrm/participation-status-badge';
import { SaveStatus } from '@/components/csrm/save-status';
import { statusLabel } from '@/components/csrm/status-badge';
import { ErrorState } from '@/components/states/states';
import { Checkbox } from '@/components/ui/checkbox';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { successToast } from '@/components/ui/success-toast';
import { cn } from '@/lib/utils';

import { closeResponseRoundAction } from './response-actions';
import { ResponseStageDialog } from './response-dialog';
import {
  assignedAnalystLine,
  awaitingDecisionFigure,
  draftSummary,
  errorSummaryTitle,
  issueFieldId,
  issueMessage,
  progressLine,
  RESPONSE_NOTHING_TO_ADD_ID,
  riskHasResponse,
  risksWithResponse,
  submitConfirmationBody,
  type MyResponseStatus,
  everyProposalDecidedLine,
  notSubmittedLine,
  outstandingNames,
  roundClosedToast,
  submittedFigure,
  type Participant,
  type ReleaseForResponseFacts,
  type ResponseRound,
  type ResponseRounds,
} from './response-domain';
import { useResponseDraft, type ResponseDraftState } from './use-response-autosave';

/*
 * The round panel (17-UI-SPEC §4; X-36; D-09, D-12): the first content after the page header and the provenance header
 * on the analyst page, once any round has opened. Its region is the target of `No response round open` and of the focus
 * a release for response moves, so the section and its heading take focus. The participant form (§6.3, 17-17) is below:
 * the participant page's, after its stage notice, and the analyst-participant's `Your response` panel (§5.3). Only the assigned analyst is offered Close round; every other analyst reads who closes it.
 * Closing confirms only when someone has not submitted (D-70), and Strapi decides every close (17-09).
 */

export const RESPONSE_ROUND_REGION_ID = 'response-round';
export const RESPONSE_ROUND_HEADING_ID = `${RESPONSE_ROUND_REGION_ID}-heading`;

export type RoundPanelProps = {
  mode: 'analyst';
  assessmentId: string;
  requestId: string;
  rounds: ResponseRounds;
  participants: readonly Participant[];
  release: ReleaseForResponseFacts;
  /** Where the first undecided proposal is (the served `Responses decided` destination), for §4.1's figure link. */
  undecidedHref?: string;
};

const count = (value: number) => value.toLocaleString('en-AU');
const pendingClass = 'transition-opacity duration-(--duration-base) ease-standard data-[pending=true]:opacity-60 data-[pending=true]:transition-none';

/** The round panel: the analyst form (§4.1), or the participant form (§6.3) where the page has a participant. */
export function RoundPanel(props: RoundPanelProps | ParticipantRoundPanelProps) {
  return props.mode === 'participant' ? <ParticipantRoundPanel {...props} /> : <AnalystRoundPanel {...props} />;
}

function AnalystRoundPanel({ assessmentId, participants, release, requestId, rounds, undecidedHref = '#identified-risks' }: RoundPanelProps) {
  const router = useRouter();
  const round = rounds.current ?? rounds.latest;
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  /* §4.2: after a close, focus moves to the panel's heading once the refreshed page shows the closed round. */
  const [focusClosed, setFocusClosed] = useState<number | null>(null);
  useEffect(() => {
    if (focusClosed === null || rounds.current !== null || rounds.latest?.number !== focusClosed) return;
    document.getElementById(RESPONSE_ROUND_HEADING_ID)?.focus();
    setFocusClosed(null);
  }, [focusClosed, rounds]);

  if (!round) return null;
  const open = rounds.current;
  const outstanding = open ? outstandingNames(participants) : [];
  const closeLabel = open ? `Close round ${count(open.number)}` : '';
  const assignedName = release.assignedAnalyst?.displayName ?? null;

  async function close() {
    if (!open || pending) return;
    setPending(true);
    setRefusal(null);
    const result = await closeResponseRoundAction({ assessmentId, requestId, roundNumber: open.number, assignedAnalystName: assignedName });
    setPending(false);
    if (!result.ok) {
      /* U2: in the dialog above its actions when it is open, else under Close round. */
      setRefusal(result.message);
      return;
    }
    setConfirming(false);
    successToast(roundClosedToast(open.number, result.data.undecidedCount));
    setFocusClosed(open.number);
    router.refresh();
  }

  return (
    <section aria-labelledby={RESPONSE_ROUND_HEADING_ID} className="scroll-mt-20 focus-visible:outline-none" id={RESPONSE_ROUND_REGION_ID} tabIndex={-1}>
      <Card>
        <CardHeader>
          <h2 className="text-heading-sm focus-visible:outline-none" id={RESPONSE_ROUND_HEADING_ID} tabIndex={-1}>
            {open ? `Round ${count(open.number)} is open for responses` : `Round ${count(round.number)} closed`}
          </h2>
        </CardHeader>
        <CardContent className="grid gap-3">
          {open ? (
            <>
              <p className="flex items-start gap-2 text-sm font-medium"><CirclePauseIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />Editing is paused until you close round {count(open.number)}.</p>
              <p className="text-xs text-muted-foreground">
                Released <LocalInstant style="date-time" value={open.openedAt} />{open.openedBy ? ` by ${open.openedBy.displayName}` : null}
              </p>
              {open.message ? (
                <div className="grid gap-1">
                  <p className="micro-label text-muted-foreground">Message to participants</p>
                  <blockquote className="whitespace-pre-wrap border-l-2 border-border pl-3 text-sm [overflow-wrap:anywhere]">{open.message}</blockquote>
                </div>
              ) : null}
              <a className="justify-self-start text-sm tabular-nums text-text-link underline underline-offset-4" href="#participants">{submittedFigure(open.submittedCount, open.askedCount)}</a>
              {release.viewerMayAct ? (
                <Button
                  aria-disabled={pending || undefined}
                  className={cn('justify-self-start max-md:min-h-11', pendingClass)}
                  data-pending={pending && !confirming ? true : undefined}
                  onClick={() => {
                    setRefusal(null);
                    if (outstanding.length > 0) setConfirming(true);
                    else void close();
                  }}
                  type="button"
                  variant="outline"
                >
                  {closeLabel}
                </Button>
              ) : assignedAnalystLine(assignedName, 'close') ? <p className="text-sm text-muted-foreground">{assignedAnalystLine(assignedName, 'close')}</p> : null}
              {refusal && !confirming ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
            </>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Closed <LocalInstant style="date-time" value={round.closedAt} />{round.closedBy ? ` by ${round.closedBy.displayName}` : null}
              </p>
              {rounds.undecidedCount > 0
                ? <a className="justify-self-start text-sm tabular-nums text-text-link underline underline-offset-4" href={undecidedHref}>{awaitingDecisionFigure(rounds.undecidedCount)}</a>
                : <p className="text-sm">{everyProposalDecidedLine(round.number)}</p>}
            </>
          )}
          {rounds.earlier.length > 0 ? <EarlierRounds rounds={rounds.earlier} /> : null}
        </CardContent>
      </Card>
      {open ? (
        <ResponseStageDialog
          actions={(
            <>
              <Button disabled={pending} onClick={() => setConfirming(false)} type="button" variant="outline">Keep round open</Button>
              <Button aria-disabled={pending || undefined} onClick={() => { void close(); }} type="button">
                {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />{closeLabel}</> : closeLabel}
              </Button>
            </>
          )}
          onOpenChange={(next) => { if (!pending) { setConfirming(next); if (!next) setRefusal(null); } }}
          open={confirming}
          size="confirm"
          title={`${closeLabel}?`}
        >
          <p className="text-sm">{notSubmittedLine(outstanding)}</p>
          {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
        </ResponseStageDialog>
      ) : null}
    </section>
  );
}

/* §4.1: `Earlier rounds ({k})`, an outline small toggle revealing one line per earlier round. */
function EarlierRounds({ rounds }: { rounds: readonly ResponseRound[] }) {
  const [shown, setShown] = useState(false);
  const listId = useId();
  return (
    <div className="grid gap-2">
      <Button aria-controls={listId} aria-expanded={shown} className="justify-self-start max-md:min-h-11" onClick={() => setShown((current) => !current)} size="sm" type="button" variant="outline">
        {shown ? <ChevronUpIcon aria-hidden="true" /> : <ChevronDownIcon aria-hidden="true" />}Earlier rounds ({count(rounds.length)})
      </Button>
      <ul className="grid gap-1 text-sm" hidden={!shown} id={listId}>
        {rounds.map((round) => (
          <li key={round.number}>
            <p className="tabular-nums">
              Round {count(round.number)} · <LocalInstant style="date" value={round.openedAt} /> to <LocalInstant style="date" value={round.closedAt} /> · {submittedFigure(round.submittedCount, round.askedCount)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---- The participant form (17-UI-SPEC §6.3, §6.4; X-36; D-31, D-34, D-35; 17-17) ---- */

/** The current or latest round as a participant reads it (ParticipantRoundSummary). */
export type ParticipantRound = {
  readonly number: number;
  readonly openedAt: string;
  readonly openedByName: string | null;
  readonly message: string | null;
  readonly closedAt: string | null;
  readonly yourResponseStatus: MyResponseStatus | null;
};

/** One line of §6.3's `Response rounds`: a round and the viewer's own response in it. */
export type ParticipantRoundLine = { readonly number: number; readonly openedAt: string; readonly closedAt: string | null; readonly status: MyResponseStatus };

export type ParticipantRoundPanelProps = {
  mode: 'participant';
  round: ParticipantRound | null;
  /** Every round, newest first, with the viewer's own status, for `Response rounds` once none is open. */
  roundLines: readonly ParticipantRoundLine[];
  /** The assessment's stage: a draft kept for another round is said so only while one may open. */
  stage: string;
  /** Each Risk's number, which the error summary's links name. */
  riskNumbers: Readonly<Record<string, string>>;
  /**
   * UL-07 (17-UI-SPEC Review amendment R1 item 5): the viewer's own response could not be read, so the panel reads
   * `We couldn’t load your response` with `Try again` (`retry`) in place of their response.
   */
  readFailed?: { readonly retry: () => void };
};

/** The participant's panel (§6.1 item 3, §5.3): `your-response`, its heading taking focus after a submission. */
export const YOUR_RESPONSE_REGION_ID = 'your-response';
const YOUR_RESPONSE_HEADING_ID = `${YOUR_RESPONSE_REGION_ID}-heading`;

/** Apple devices show ⌘; every other platform shows Ctrl (X-7). Both shortcuts work everywhere. */
function useShortcutModifier(): '⌘' | 'Ctrl' | null {
  const [modifier, setModifier] = useState<'⌘' | 'Ctrl' | null>(null);
  useEffect(() => { setModifier(/Mac|iPhone|iPad|iPod/i.test(navigator.userAgent) ? '⌘' : 'Ctrl'); }, []);
  return modifier;
}

/** Moves focus to the field an error summary link names: the field itself, or the first control inside it. */
export function focusResponseField(id: string): boolean {
  const target = document.getElementById(id);
  if (!target) return false;
  const field = target.matches('input, textarea, button, select') ? target : target.querySelector<HTMLElement>('input, textarea, button, select');
  (field ?? target).focus();
  return true;
}

function ParticipantRoundPanel({ readFailed, round, roundLines, riskNumbers, stage }: ParticipantRoundPanelProps) {
  const response = useResponseDraft();
  const heading = useRef<HTMLHeadingElement>(null);
  const submittedFocus = response?.submittedFocus ?? 0;
  /* §6.4: after a submission, focus moves to the panel's heading. */
  useEffect(() => { if (submittedFocus > 0) heading.current?.focus(); }, [submittedFocus]);
  if (!round) return null;

  const mine = response?.mine ?? null;
  const open = round.closedAt === null;
  const submitted = open && (mine?.status === 'submitted' || (!mine && round.yourResponseStatus === 'submitted'));
  const closedBeforeSubmitting = !open && stage === 'with-security-analyst' && round.yourResponseStatus !== null && round.yourResponseStatus !== 'submitted';
  const titled = (title: string, children: React.ReactNode) => (
    <section aria-labelledby={YOUR_RESPONSE_HEADING_ID} className="scroll-mt-20 focus-visible:outline-none" id={YOUR_RESPONSE_REGION_ID} tabIndex={-1}>
      <Card>
        <CardHeader>
          <h2 className="text-heading-sm focus-visible:outline-none" id={YOUR_RESPONSE_HEADING_ID} ref={heading} tabIndex={-1}>{title}</h2>
        </CardHeader>
        <CardContent className="grid gap-3">{children}</CardContent>
      </Card>
    </section>
  );
  const yourRound = `Round ${count(round.number)}: your response`;

  if (readFailed) return titled(yourRound, <ErrorState density="compact" headingLevel="h3" noun="your response" retry={readFailed.retry} />);
  if (open && response?.editable) return titled(yourRound, <OpenRoundForm response={response} riskNumbers={riskNumbers} round={round} />);
  if (submitted) {
    return titled(yourRound, (
      <>
        <ParticipationStatusBadge className="justify-self-start" family="response" value="submitted" />
        {mine?.submittedAt ? <p className="text-xs text-muted-foreground">Submitted <LocalInstant style="date-time" value={mine.submittedAt} /></p> : null}
        <p className="text-sm">You can’t change your response in this round. The Security Analyst decides each proposal after the round closes.</p>
      </>
    ));
  }
  if (open && response?.roundClosed) {
    /* §7.4: the round closed while the person was responding; the draft is kept for another round (U3). */
    return titled(yourRound, (
      <>
        <p className="text-sm">Round {count(round.number)} has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.</p>
        <Button className="justify-self-start max-md:min-h-11" onClick={response.refresh} size="sm" type="button" variant="outline">Refresh page</Button>
      </>
    ));
  }
  if (open) return titled(yourRound, <RoundFacts round={round} />);
  if (closedBeforeSubmitting) {
    return titled(yourRound, (
      <>
        <ParticipationStatusBadge className="justify-self-start" family="response" value="not-submitted" />
        <p className="text-sm">Round {count(round.number)} closed before you submitted. Your draft is kept and comes back if the Security Analyst opens another round.</p>
      </>
    ));
  }
  if (roundLines.length === 0) return null;
  return titled('Response rounds', (
    <ul className="grid gap-1 text-sm">
      {roundLines.map((line) => (
        <li className="tabular-nums" key={line.number}>
          Round {count(line.number)} · <LocalInstant style="date" value={line.openedAt} /> to <LocalInstant style="date" value={line.closedAt} /> · Your response: {statusLabel('response', line.status)}
        </li>
      ))}
    </ul>
  ));
}

/* §6.3: when the round was released and by whom, and the analyst's message, quoted. */
function RoundFacts({ round }: { round: ParticipantRound }) {
  return (
    <>
      <p className="text-xs text-muted-foreground">
        Released <LocalInstant style="date-time" value={round.openedAt} />{round.openedByName ? ` by ${round.openedByName}` : null}
      </p>
      {round.message ? (
        <div className="grid gap-1">
          <p className="micro-label text-muted-foreground">{round.openedByName ? `Message from ${round.openedByName}` : 'Message to participants'}</p>
          <blockquote className="whitespace-pre-wrap border-l-2 border-border pl-3 text-sm [overflow-wrap:anywhere]">{round.message}</blockquote>
        </div>
      ) : null}
    </>
  );
}

function OpenRoundForm({ response, riskNumbers, round }: { response: ResponseDraftState; riskNumbers: Readonly<Record<string, string>>; round: ParticipantRound }) {
  const modifier = useShortcutModifier();
  const summary = useRef<HTMLDivElement>(null);
  const summaryTitleId = useId();
  const nothingDescriptionId = useId();
  const { draft, issues, mine, permittedRiskIds } = response;
  /* §6.4: the error summary takes focus each time a submission finds the response incomplete. */
  useEffect(() => { if (response.summaryFocus > 0) summary.current?.focus(); }, [response.summaryFocus]);
  const holdsItem = draft.risks.some((risk) => permittedRiskIds.includes(risk.riskId) && riskHasResponse(risk));
  const submitLabel = 'Submit response';

  return (
    <>
      <RoundFacts round={round} />
      {mine.carriedFromRound ? <p className="text-xs text-muted-foreground">Your unsubmitted response from round {count(mine.carriedFromRound)} is carried into this round.</p> : null}
      <p className="text-sm tabular-nums">{progressLine(risksWithResponse(draft, permittedRiskIds), permittedRiskIds.length)}</p>
      <div className="flex flex-wrap items-start gap-3">
        <SaveStatus onRefresh={response.retryable || response.gone || response.held ? undefined : response.refresh} status={response.status} />
        {response.retryable ? <Button className="max-md:min-h-11" onClick={response.retry} size="sm" type="button" variant="outline">Try again</Button> : null}
        {/* U3's 404: the assessment is gone from this person, so the way on is their list. */}
        {response.gone ? <Link className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'max-md:min-h-11')} href="/app/assessments">Go to My risk assessments</Link> : null}
      </div>
      {holdsItem ? null : (
        <div className="flex items-start gap-2">
          <Checkbox
            aria-describedby={nothingDescriptionId}
            checked={draft.nothingToAdd}
            className="mt-0.5"
            id={RESPONSE_NOTHING_TO_ADD_ID}
            onCheckedChange={(state) => response.setNothingToAdd(state === true)}
          />
          <div className="grid gap-0.5">
            <label className="text-sm font-medium" htmlFor={RESPONSE_NOTHING_TO_ADD_ID}>Nothing to add</label>
            <p className="text-xs text-muted-foreground" id={nothingDescriptionId}>I’ve read the assessment and have no controls, owner changes or comments to propose.</p>
          </div>
        </div>
      )}
      {issues && issues.length > 0 ? (
        <div aria-labelledby={summaryTitleId} className="grid gap-2 rounded-md border border-destructive p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={summary} role="alert" tabIndex={-1}>
          <p className="text-sm font-medium text-destructive" id={summaryTitleId}>{errorSummaryTitle(issues.length)}</p>
          <ul className="grid gap-1 text-sm">
            {issues.map((issue) => {
              const message = issueMessage(issue, draft, response.today);
              const riskNumber = issue.riskId ? riskNumbers[issue.riskId] : undefined;
              const id = issueFieldId(issue);
              return (
                <li key={`${issue.riskId ?? 'response'}:${issue.key ?? ''}:${issue.field}`}>
                  <a className="text-text-link underline underline-offset-4" href={`#${id}`} onClick={(event) => {
                    event.preventDefault();
                    // UR-03: a field not on the page sits in its Risk's closed phone sheet, which opens and focuses it.
                    if (!focusResponseField(id) && issue.riskId) response.requestField(issue.riskId, id);
                  }}>
                    {riskNumber ? `${riskNumber}: ${message}` : message}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button className="max-md:min-h-11 max-md:w-full" onClick={response.requestSubmit} type="button">{submitLabel}</Button>
        {/* X-7: the keys after the action, from 768px only, once the platform is known. */}
        {modifier ? (
          <span aria-hidden="true" className="hidden md:inline-flex">
            <span className="shortcut-hint">
              <kbd className="shortcut-key micro-label">{modifier}</kbd>
              <kbd className="shortcut-key micro-label">Enter</kbd>
            </span>
          </span>
        ) : null}
      </div>
      <ResponseStageDialog
        actions={(
          <>
            <Button disabled={response.submitting} onClick={response.closeConfirmation} type="button" variant="outline">Keep editing</Button>
            <Button aria-disabled={response.submitting || undefined} onClick={() => { void response.submit(); }} type="button">
              {response.submitting ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Submitting…</> : submitLabel}
            </Button>
          </>
        )}
        onOpenChange={(next) => { if (!next) response.closeConfirmation(); }}
        open={response.confirming}
        size="confirm"
        title={`Submit your response to round ${count(round.number)}?`}
      >
        <p className="text-sm">{submitConfirmationBody(response.otherParticipantNames)}</p>
        <p className="text-sm font-medium">{draftSummary(draft, permittedRiskIds)}</p>
        {response.submitRefusal ? <p className="text-sm text-destructive" role="alert">{response.submitRefusal}</p> : null}
      </ResponseStageDialog>
    </>
  );
}
