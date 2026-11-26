'use client';

import { MessageSquareCheck, MessageSquareOff, MessageSquareQuote, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { ContestStatusBadge } from '@/components/csrm/contest-status-badge';
import { RecordLink } from '@/components/csrm/record-link';
import { useViewerTimeZone } from '@/components/csrm/local-time';
import { useIsPhone } from '@/components/csrm/use-is-phone';
import { ThreadClosedLine, ThreadComposer, ThreadEntry, ThreadList } from '@/components/csrm/thread';
import { useUnloadWarning } from '@/components/csrm/use-unload-warning';
import { contestRefusal } from '@/lib/api/refusal-copy';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldComparison } from '@/features/ai-assistance/field-comparison';
import { rowsFromSnapshot, rowsFromSnapshotComparison } from '@/features/ai-assistance/snapshot-comparison-rows';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { formatInstant } from '@/lib/time/format-instant';

import { AnswerForm, RaiserActs } from './answer-form';
import { loadContestPointAction, replyToContestPointAction, type ContestActionResult } from './contest-actions';
import {
  REPLY_POSTED, answerAttribution, answerLabel, contestDraftKey, contestTargetAnchor, contestEntryLine, contestReplyError, pointHash, raisedByLine, readSessionDraft as readDraft, replyAttribution, undoneKindOf, writeSessionDraft as writeDraft,
  type InstantOptions, type PanelActor,
} from './contest-domain';
import type { ContestEntry, ContestPointDetail } from './contest-schema';

/*
 * Phase 17.2 (17.2-11; D-05, D-07, D-10, D-14; X-49; 17.2-UI-SPEC §5): one contest point in a side sheet from 768px and a
 * full-screen sheet below, addressable as `#point-{k}`. It reads the point through loadContestPointAction within the
 * page's assessment; Strapi answers a point the viewer may not read with 404, so nothing of another assessment renders.
 * Contest texts are plain text, wrapping anywhere, never HTML, Markdown or auto-linked (17.2-05 decision 4).
 */

export type ContestPointSheetProps = {
  actor: PanelActor;
  assessmentId: string;
  pointNumber: number;
  onClose: () => void;
  /** More footer content; the raiser's acts render there from the served viewerActs (17.2-12). */
  footer?: ReactNode;
  /** 17.2-12 (§5.4): the open acceptance round, which the answer's round-open line names; null when none is open. */
  openRoundNumber?: number | null;
  /** 17.2-12 (§3.1): opens the raise form as a follow-up of this answered point; absent where the viewer may not raise. */
  onFollowUp?: ((point: ContestPointDetail, answer: string | null) => void) | null;
  /** The signed-in person's opaque draft key: the unsent reply is kept per point (13 §9.3). */
  draftOwnerKey?: string | null;
  /** The assessment is released: every point's thread is closed. */
  released?: boolean;
  /**
   * WC-01 (pilot amendment 8, R6): after `Resolve` or `Withdraw` the owner closes the sheet, returns focus to the point's
   * row or the panel's h2, and then calls `raiseToast`. Without it (the sheet alone) focus moves to the title first.
   */
  onActClosed?: ((raiseToast: () => void) => void) | null;
  /** WC-13: the sheet's target link was followed; the owner closes the sheet and lands on the target's place (its id). */
  onTarget?: ((anchorId: string) => void) | null;
  /** WC-06: an act landed (a reply, an answer, a resolve, a withdrawal or an undo), so the page reads its points again. */
  onActed?: (() => void) | null;
  /** The analyst who raised the request, whose replies are added as its Requestor (13 §8.3). */
  requestingAnalyst?: boolean;
};

const PARTICIPANT_HINT = 'Everyone taking part and the Security Analysts can read replies. A reply can’t be changed once posted.';
const REQUESTING_ANALYST_HINT = 'You raised this request, so your reply is added as its Requestor. A reply can’t be changed or removed once added.';
const RESTORED = 'Restored from earlier in this session.';

/** §5.3's closed line: released first, then a resolved or withdrawn point; null while the thread is open. */
function closedLine(status: ContestPointDetail['status'], released: boolean): string | null {
  if (released) return 'The assessment is released, so contest points are closed. They stay here as part of the record.';
  if (status === 'resolved' || status === 'withdrawn') return `This point is ${status}, so its thread is closed. It stays here as part of the record.`;
  return null;
}

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; point: ContestPointDetail };

const SKELETON_AFTER_MS = 300;

/** One entry of the thread (§5.3): a reply, an answer well, or a one-line closing or undo entry; null for an undo whose act is not loaded. */
function ThreadItem({ entries, entry, options, pending = false }: { entries: readonly ContestEntry[]; entry: ContestEntry; options: InstantOptions; pending?: boolean }) {
  /* A pending answer (§5.4's Apply) reads as a well at the pending opacity, without an attribution yet. */
  if (entry.kind === 'reply') {
    const { caption, name } = replyAttribution(entry, options);
    return <ThreadEntry body={entry.body} meta={caption} name={name} pending={pending} />;
  }
  if (entry.kind === 'answer' && entry.answerOutcome) {
    const replaced = entry.replacedAt ? formatInstant(entry.replacedAt, { zone: options.zone, style: 'date-time' }) : null;
    const label = answerLabel(entry.answerOutcome);
    return (
      <ThreadEntry
        body={entry.body}
        meta={answerAttribution(entry, options)}
        name={<span className="inline-flex items-center gap-2"><MessageSquareQuote aria-hidden="true" className="size-4 shrink-0" />{label}</span>}
        pending={pending}
        tone="well"
        wellLabel={label}
      >
        {replaced ? <p className="text-xs text-foreground-secondary" suppressHydrationWarning>{`Replaced by a later answer ${replaced}`}</p> : null}
      </ThreadEntry>
    );
  }
  const line = contestEntryLine(entry, { ...options, undoneKind: entry.kind === 'undo' ? undoneKindOf(entries, entry) : null });
  /* WC-13 (§5.3): each one-line entry carries its §1 icon at 12px (Undo2 for an undo), hidden from assistive technology. */
  const Icon = entry.kind === 'resolved' ? MessageSquareCheck : entry.kind === 'withdrawn' ? MessageSquareOff : Undo2;
  return line ? <li className="flex items-start gap-1.5 border-t border-border py-3 text-xs text-foreground-secondary first:border-t-0" suppressHydrationWarning><Icon aria-hidden="true" className="mt-0.5 size-3 shrink-0" />{line}</li> : null;
}

/*
 * §5.2 and §5.6 (D-10, D-14; X-50): the server's comparison under `When raised ({date})` and `Now` through Phase 15's
 * FieldComparison; for a target that left the assessment, its snapshot alone and the §5.6 line, with no withdrawal facts.
 */
function PointComparison({ options, point }: { options: InstantOptions; point: ContestPointDetail }) {
  const date = formatInstant(point.raisedAt, { zone: options.zone, style: 'date' }) ?? '';
  const columns = { before: `When raised (${date})`, after: 'Now' };
  const caption = `Contest point ${point.number}`;
  if (point.leftAssessment) {
    const kind = point.target.kind === 'control-implementation' ? 'control' : 'risk';
    return (
      <section className="grid gap-2">
        {point.snapshot ? <FieldComparison beforeOnly caption={caption} columns={columns} density="comfortable" rows={rowsFromSnapshot(point.snapshot)} /> : null}
        <p className="text-sm text-foreground-secondary">{`This ${kind} is no longer part of the assessment. The Security Analyst’s answer says what happened.`}</p>
      </section>
    );
  }
  if (!point.comparison) return null;
  if (point.comparison.nothingChanged) return <p className="text-sm text-foreground-secondary">Nothing has changed here since the point was raised.</p>;
  return <FieldComparison caption={caption} columns={columns} density="comfortable" rows={rowsFromSnapshotComparison(point.comparison)} />;
}

export function ContestPointSheet({ actor, assessmentId, draftOwnerKey = null, footer, onActClosed = null, onActed = null, onClose, onTarget = null, onFollowUp = null, openRoundNumber = null, pointNumber, released = false, requestingAnalyst = false }: ContestPointSheetProps) {
  const zone = useViewerTimeZone();
  const options: InstantOptions = { zone };
  const title = useRef<HTMLHeadingElement>(null);
  /* WC-10 (§5): below 768px the full-screen sheet has a title row with Close at the touch-target height. */
  const isPhone = useIsPhone();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => setSlow(true), SKELETON_AFTER_MS);
    loadContestPointAction({ assessmentId, pointNumber }).then(
      (result) => {
        if (current) setLoad(result.ok ? { state: 'ready', point: result.data } : { state: 'error' });
      },
      () => {
        if (current) setLoad({ state: 'error' });
      },
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [assessmentId, attempt, pointNumber]);

  const [changed, setChanged] = useState<ContestPointDetail | null>(null);
  const point = changed ?? (load.state === 'ready' ? load.point : null);
  /* §5.4 and §5.5: an act shows at once: the badge's status, and the answer in flight as a pending well. */
  const [status, setStatus] = useState<ContestPointDetail['status'] | null>(null);
  const [pendingAnswer, setPendingAnswer] = useState<ContestEntry | null>(null);
  const shownStatus = status ?? point?.status ?? 'open';
  /* The loaded entries: the served page, earlier pages, then each posted reply. */
  const [entries, setEntries] = useState<ContestEntry[]>([]);
  const [earlierCount, setEarlierCount] = useState(0);
  const [loadedPoint, setLoadedPoint] = useState<ContestPointDetail | null>(null);
  if (point && point !== loadedPoint) {
    setLoadedPoint(point);
    setEntries(point.thread.entries);
    setEarlierCount(point.thread.earlierCount);
  }

  /* §5.3 with 13 §9.1 and §9.3: one reply in flight, shown at once, rolled back on a refusal; the text is never lost. */
  const draftKey = draftOwnerKey ? contestDraftKey({ personId: draftOwnerKey, assessmentId, scope: { kind: 'reply', pointNumber } }) : null;
  const [text, setText] = useState('');
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingEntry, setPendingEntry] = useState<ContestEntry | null>(null);
  /* WC-08 (pilot amendment 8, R7): the sheet's one polite status, mounted with the sheet, so its text is announced. */
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    const kept = readDraft(draftKey);
    if (kept) {
      setText(kept);
      setRestored(true);
    }
  }, [draftKey]);
  useUnloadWarning(text.trim().length > 0 || pendingEntry !== null);

  function edit(value: string) {
    setText(value);
    if (!value) setRestored(false);
    writeDraft(draftKey, value);
  }

  async function postReply(body: string) {
    if (pendingEntry) return;
    const invalid = contestReplyError(body);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setAnnouncement('');
    const lastSequence = entries.reduce((last, candidate) => Math.max(last, candidate.sequence), 0);
    setPendingEntry({ sequence: Number.MAX_SAFE_INTEGER, kind: 'reply', authorName: null, authorParts: [], body: body.trim(), answerOutcome: null, viaUndo: false, postedAt: new Date().toISOString(), replacedAt: null });
    setText('');
    let result: ContestActionResult<ContestEntry>;
    try {
      result = await replyToContestPointAction({ assessmentId, pointNumber, body, expectedSequence: lastSequence });
    } catch {
      /* A network failure or a timeout reaching the action: W2's retryable sentence. */
      const { kind, message } = contestRefusal(undefined, undefined, { act: 'reply', pointNumber });
      result = { ok: false, refusal: { kind, message } };
    }
    setPendingEntry(null);
    if (result.ok) {
      const posted = result.data;
      setEntries((current) => [...current, posted]);
      setAnnouncement(REPLY_POSTED);
      onActed?.();
      setRestored(false);
      writeDraft(draftKey, '');
      return;
    }
    setText(body);
    writeDraft(draftKey, body);
    setError(result.refusal.message);
  }

  /** §5.3 (13 §8.2): the entries before the oldest loaded one. */
  async function showEarlier() {
    const oldest = entries[0];
    if (!oldest) return;
    const result = await loadContestPointAction({ assessmentId, pointNumber, entriesBefore: oldest.sequence }).catch(() => null);
    if (!result?.ok) return;
    setEntries((current) => [...result.data.thread.entries.filter((candidate) => candidate.sequence < oldest.sequence), ...current]);
    setEarlierCount(result.data.thread.earlierCount);
  }

  const closed = point ? closedLine(shownStatus, released) : null;
  const anchor = point && !point.leftAssessment && point.target.label ? contestTargetAnchor(point.target, actor) : null;
  const shown = [...entries, ...(pendingAnswer ? [pendingAnswer] : []), ...(pendingEntry ? [pendingEntry] : [])];
  const lastSequence = entries.reduce((last, candidate) => Math.max(last, candidate.sequence), 0);
  const latestAnswerBody = [...entries].reverse().find((candidate) => candidate.kind === 'answer')?.body ?? null;
  const raiserActs = point && !released && (point.viewerActs.resolve.allowed || point.viewerActs.withdraw.allowed) ? (
    <RaiserActs
      assessmentId={assessmentId}
      expectedSequence={lastSequence}
      onActed={onActed}
      onChanged={(next) => { setChanged(next); setStatus(null); }}
      onFollowUp={onFollowUp && openRoundNumber !== null ? () => onFollowUp(point, latestAnswerBody) : null}
      onClosed={(raiseToast) => {
        if (onActClosed) onActClosed(raiseToast);
        else {
          title.current?.focus();
          raiseToast();
        }
      }}
      onStatus={setStatus}
      point={point}
      status={shownStatus}
    />
  ) : null;

  return (
    <Sheet onOpenChange={(open) => { if (!open) onClose(); }} open>
      <SheetContent
        aria-describedby={undefined}
        className="w-full gap-0 overflow-y-auto max-md:inset-0 max-md:h-dvh max-md:max-w-none md:max-w-xl"
        data-contest-point-sheet={actor}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
        showCloseButton={!isPhone}
        side="right"
      >
        <div className={isPhone ? 'grid gap-2 border-b border-border p-4' : 'grid gap-2 border-b border-border p-4 pe-12'}>
          <div className="flex items-center justify-between gap-3">
            <SheetTitle className="text-heading-sm text-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={title} tabIndex={-1}>{`Contest point ${pointNumber}`}</SheetTitle>
            {isPhone ? <SheetClose asChild><Button className="min-h-11 shrink-0" type="button" variant="outline">Close</Button></SheetClose> : null}
          </div>
          {point ? (
            <div className="flex flex-wrap items-center gap-2">
              <ContestStatusBadge family="contestPoint" value={shownStatus} />
              <p className="text-xs text-foreground-secondary tabular-nums" suppressHydrationWarning>{raisedByLine(point, options)}</p>
            </div>
          ) : null}
        </div>
        <div className="grid gap-4 p-4">
          {load.state === 'loading' && slow ? (
            <div aria-label={`Loading Point ${pointNumber}`} className="grid gap-3" role="status"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-16 w-full" /><Skeleton className="h-24 w-full" /></div>
          ) : null}
          {load.state === 'error' ? (
            <div className="grid gap-2" role="alert">
              <p className="text-sm text-foreground tabular-nums">{`We couldn’t load Point ${pointNumber}`}</p>
              <Button className="w-fit max-md:min-h-11" onClick={() => { setLoad({ state: 'loading' }); setAttempt((value) => value + 1); }} size="sm" type="button" variant="outline">Try again</Button>
            </div>
          ) : null}
          {point ? (
            <>
              <section className="grid gap-1">
                <p className="micro-label text-foreground-secondary">Contested</p>
                {/* WC-13 (§5.1): a RecordLink to the target's place on the page while it is part of the assessment (§5.6). */}
                {anchor ? (
                  <p className="text-sm [overflow-wrap:anywhere]">
                    <RecordLink
                      href={`#${encodeURIComponent(anchor)}`}
                      onClick={(event) => {
                        if (!onTarget) return;
                        event.preventDefault();
                        onTarget(anchor);
                      }}
                    >
                      <bdi>{point.target.label ?? 'Not recorded'}</bdi>
                    </RecordLink>
                  </p>
                ) : <p className="text-sm text-foreground [overflow-wrap:anywhere]"><bdi>{point.target.label ?? 'Not recorded'}</bdi></p>}
                {point.leftAssessment ? <Badge className="w-fit" variant="outline">No longer part of this assessment</Badge> : null}
              </section>
              <PointComparison options={options} point={point} />
              <section className="grid gap-1">
                <p className="micro-label text-foreground-secondary">Reason</p>
                <p className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{/* WC-11: the reason is isolated inside its typographic quotes. */}“<bdi>{point.reason}</bdi>”</p>
              </section>
              {point.followsUpNumber !== null ? (
                <p className="text-sm"><a className="record-link tabular-nums" href={pointHash(point.followsUpNumber)}>{`Follows up Point ${point.followsUpNumber}`}</a></p>
              ) : null}
              <section className="grid gap-3">
                {shown.length > 0 ? (
                  <ThreadList
                    earlierCount={earlierCount}
                    entries={shown}
                    label={`Thread on Point ${pointNumber}`}
                    onShowEarlier={() => void showEarlier()}
                    renderEntry={(entry) => <ThreadItem entries={entries} entry={entry} key={entry === pendingEntry ? 'pending' : entry === pendingAnswer ? 'pending-answer' : entry.sequence} options={options} pending={entry === pendingEntry || entry === pendingAnswer} />}
                  />
                ) : <p className="text-sm text-foreground-secondary">No replies yet</p>}
                {/* §5.4: the analyst's answer, an h3 above the reply composer, while the point takes an answer. */}
                {closed ? null : (
                  <AnswerForm
                    assessmentId={assessmentId}
                    draftOwnerKey={draftOwnerKey}
                    lastSequence={lastSequence}
                    onPending={setPendingAnswer}
                    onPosted={(posted) => { setEntries((current) => [...current, posted]); setStatus('answered'); onActed?.(); }}
                    point={point}
                    roundNumber={openRoundNumber}
                    shownStatus={shownStatus}
                  />
                )}
                {closed ? <ThreadClosedLine>{closed}</ThreadClosedLine> : point.viewerActs.reply.allowed ? (
                  <ThreadComposer
                    actionLabel="Post reply"
                    afterHint={restored ? <p className="text-xs text-foreground-secondary">{RESTORED}</p> : null}
                    error={error}
                    hint={requestingAnalyst ? REQUESTING_ANALYST_HINT : PARTICIPANT_HINT}
                    id={`contest-reply-${pointNumber}`}
                    label="Reply"
                    onChange={edit}
                    onSubmit={(value) => void postReply(value)}
                    pending={pendingEntry !== null}
                    value={text}
                  />
                ) : null}
              </section>
            </>
          ) : null}
        </div>
        <p aria-live="polite" className="sr-only" role="status">{announcement}</p>
        {footer || raiserActs ? <div className="sticky bottom-0 grid gap-3 border-t border-border bg-surface p-4">{raiserActs}{footer}</div> : null}
      </SheetContent>
    </Sheet>
  );
}
