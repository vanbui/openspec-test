'use client';

import * as React from 'react';
import { AlarmClock, ArrowLeft, ArrowRight, BookOpen, ChevronDown, Flag, Info, ListChecks, Timer, X } from 'lucide-react';
import { PassagePanel, QuestionView } from '@/components/kit/lms';
import { FocusBar, useShellMode } from '@/components/shell/mode';
import { Button } from '@/components/ui/button';
import { Dialog, Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';
import { fmtClock } from '@/lib/format';
import type { Passage, Question } from '@/lib/types';
import { warnAtFor, warnText } from './clock';
import styles from './focus-stage.module.css';

/*
  The test player, shared by a student's test and the public exam link.
  It owns only the clock and where the student is; answers and flags live
  with the caller (the store for a student, the page for an exam link), so
  every change is saved the moment it happens and there is no Save button.

  It is a room of its own: a slim bar (way out, progress, timer, submit),
  one question on stage (beside its passage when it has one), and the
  numbered strip docked to the bottom of the screen.
*/

export type SubmitOrigin = 'EXPLICIT' | 'TIMER_EXPIRED';

export type PlayerProps = {
  title: string;
  /** "Year 8 English" or "For Riley Jones" */
  context?: string;
  questions: Question[];
  passages: Passage[];
  durationSec?: number;
  startElapsed: number;
  answers: Record<string, number[]>;
  flagged: string[];
  onAnswer: (questionId: string, chosen: number[], elapsed: number) => void;
  onFlag: (questionId: string) => void;
  /** Called every few seconds and when the page is hidden or left */
  onPersist: (elapsed: number) => void;
  onSubmit: (origin: SubmitOrigin, elapsed: number) => void;
  /** The way out. It asks first, because the timer keeps running */
  leave: { label: string; body: string; onLeave: () => void };
  /** Inside the app the frame steps back; a public link has no frame to begin with */
  frame: 'shell' | 'public';
  idPrefix: string;
};

const LETTERS = 'ABCDE';

/** Elapsed seconds while the player is open, re-rendering once a second */
function useElapsed(start: number, active: boolean, persist: (e: number) => void) {
  const [elapsed, setElapsed] = React.useState(Math.floor(start));
  const ref = React.useRef(start);
  const persistRef = React.useRef(persist);
  React.useEffect(() => {
    persistRef.current = persist;
  }, [persist]);

  React.useEffect(() => {
    if (!active) return;
    const t0 = performance.now();
    const base = ref.current;
    let last = base;
    const id = window.setInterval(() => {
      const e = base + (performance.now() - t0) / 1000;
      ref.current = e;
      setElapsed(Math.floor(e));
      if (e - last >= 5) {
        last = e;
        persistRef.current(e);
      }
    }, 250);
    const save = () => persistRef.current(ref.current);
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [active]);

  return [elapsed, ref] as const;
}

const isTypingTarget = (el: HTMLElement | null) => {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  return !['radio', 'checkbox', 'button', 'submit', 'reset', 'range'].includes((el as HTMLInputElement).type);
};

export function TestPlayer({
  title,
  context,
  questions,
  passages,
  durationSec,
  startElapsed,
  answers,
  flagged,
  onAnswer,
  onFlag,
  onPersist,
  onSubmit,
  leave,
  frame,
  idPrefix,
}: PlayerProps) {
  useShellMode(frame === 'shell' ? 'focus' : null);

  const total = questions.length;
  const [cur, setCur] = React.useState(() => {
    const first = questions.findIndex((q) => !(answers[q.id]?.length));
    return first < 0 ? 0 : first;
  });
  const [dir, setDir] = React.useState<'next' | 'prev' | null>(null);
  const [done, setDone] = React.useState(false);
  const doneRef = React.useRef(false);
  const [elapsed, elapsedRef] = useElapsed(startElapsed, !done, (e) => {
    if (!doneRef.current) onPersist(e);
  });
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [leaveOpen, setLeaveOpen] = React.useState(false);
  const [showPassage, setShowPassage] = React.useState(true);
  const [warnSeen, setWarnSeen] = React.useState(false);
  const [announce, setAnnounce] = React.useState('');
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const paneRef = React.useRef<HTMLDivElement>(null);

  // Starting or resuming replaces the page: land on the question, not on <body>
  React.useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // A new question starts at its top
  React.useEffect(() => {
    paneRef.current?.scrollTo({ top: 0 });
  }, [cur]);

  const remaining = durationSec ? Math.max(0, durationSec - elapsed) : null;
  const warnAt = durationSec ? warnAtFor(durationSec) : 0;
  const warn = remaining != null && remaining <= warnAt;

  const finish = React.useCallback(
    (origin: SubmitOrigin) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setDone(true);
      setSubmitOpen(false);
      setLeaveOpen(false);
      onSubmit(origin, durationSec && origin === 'TIMER_EXPIRED' ? durationSec : elapsedRef.current);
    },
    [onSubmit, durationSec, elapsedRef],
  );

  // Time up: answers lock and the attempt submits itself
  React.useEffect(() => {
    if (remaining === 0) finish('TIMER_EXPIRED');
  }, [remaining, finish]);

  const q = questions[cur];
  const passage = q?.passageId ? passages.find((p) => p.id === q.passageId) : undefined;
  const chosen = q ? (answers[q.id] ?? []) : [];
  const isFlagged = q ? flagged.includes(q.id) : false;
  const answered = questions.filter((x) => answers[x.id]?.length).length;
  const unanswered = questions.map((x, i) => ({ x, i })).filter(({ x }) => !answers[x.id]?.length);
  const flaggedList = questions.map((x, i) => ({ x, i })).filter(({ x }) => flagged.includes(x.id));

  const go = (i: number, focus = false) => {
    if (i < 0 || i >= total || i === cur) return;
    setDir(i > cur ? 'next' : 'prev');
    setCur(i);
    setAnnounce(`Question ${i + 1} of ${total}`);
    if (focus) window.setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 0);
  };

  /* After a dialog closes it hands focus back to its opener; land on the question after that */
  const goAfterOverlay = (i: number) => {
    setSubmitOpen(false);
    setDir(i > cur ? 'next' : i < cur ? 'prev' : null);
    setCur(i);
    window.setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 320);
  };

  const choose = (i: number) => {
    if (!q || doneRef.current || i < 0 || i >= q.options.length) return;
    if (q.mode !== 'MULTIPLE') return onAnswer(q.id, [i], elapsedRef.current);
    const next = chosen.includes(i) ? chosen.filter((x) => x !== i) : [...chosen, i].sort((a, b) => a - b);
    onAnswer(q.id, next, elapsedRef.current);
  };

  /*
    Keys: left and right move, A to E (or 1 to 9) choose, F flags. Never with
    Ctrl, Cmd or Alt, never while typing, never under an open dialog.

    A radio reached with Tab keeps its own arrow keys (they move between the
    options, as the browser does it). A radio that only has focus because it
    was clicked does not: there, left and right would quietly change the
    answer just given, so they move between questions like everywhere else
    (up and down still move between the options).
  */
  const byPointer = React.useRef(false);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab') byPointer.current = false;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (!q || doneRef.current) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (isTypingTarget(el)) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (e.shiftKey) return;
      if (el instanceof HTMLInputElement && el.type === 'radio' && !byPointer.current) return;
      e.preventDefault();
      go(cur + (e.key === 'ArrowRight' ? 1 : -1), true);
      return;
    }
    if (e.key.length !== 1) return;
    const k = e.key.toLowerCase();
    if (k === 'f') {
      e.preventDefault();
      onFlag(q.id);
      setAnnounce(isFlagged ? `Question ${cur + 1}, flag removed` : `Question ${cur + 1} flagged for review`);
      return;
    }
    const idx = k >= 'a' && k <= 'e' ? k.charCodeAt(0) - 97 : k >= '1' && k <= '9' ? Number(k) - 1 : -1;
    if (idx < 0 || idx >= q.options.length) return;
    e.preventDefault();
    choose(idx);
  };
  const onKeyRef = React.useRef(onKey);
  React.useEffect(() => {
    onKeyRef.current = onKey;
  });
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyRef.current(e);
    const onPointer = () => {
      byPointer.current = true;
    };
    window.addEventListener('keydown', handler);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', handler);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, []);

  if (!q) return null;

  const lastLetter = LETTERS[Math.min(q.options.length, LETTERS.length) - 1];
  const passageId = `${idPrefix}-passage`;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-paper">
      <h1 className="sr-only">{title}</h1>
      <FocusBar
        leave={{ label: leave.label, onClick: () => setLeaveOpen(true) }}
        title={title}
        meta={
          <>
            <span className="tabular">
              {answered} of {total}
            </span>
            <span className="max-sm:sr-only"> answered</span>
            {flaggedList.length ? (
              <>
                {' · '}
                <span className="text-warning-fg">
                  <Flag className="mr-1 inline size-3 -translate-y-px fill-current sm:hidden" aria-hidden="true" />
                  {flaggedList.length}
                  <span className="max-sm:sr-only"> flagged</span>
                </span>
              </>
            ) : null}
            {context ? <span className="max-lg:hidden"> · {context}</span> : null}
          </>
        }
        // The way out is a 44px target on phones
        className="max-sm:[&>:first-child]:size-11 max-sm:[&>:first-child]:justify-center max-sm:[&>:first-child]:px-0"
      >
        <TimerPill remaining={remaining} warn={warn} />
        <Button size="sm" variant="primary" onClick={() => setSubmitOpen(true)} disabled={done}>
          Submit<span className="sr-only"> test</span>
        </Button>
      </FocusBar>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {warn && !done && !warnSeen ? (
        <div role="alert" className="flex shrink-0 items-start gap-2.5 border-b border-warning-line bg-warning-bg py-2 pl-4 pr-2 text-sm sm:pl-5">
          <AlarmClock className="mt-1.5 size-4 shrink-0 text-warning-fg" aria-hidden="true" />
          <p className="min-w-0 flex-1 py-1 text-ink">
            <span className="font-medium text-warning-fg">{warnText(warnAt)}.</span> Check anything you flagged, then submit. When the timer
            reaches zero your answers are sent as they are.
          </p>
          <button
            type="button"
            onClick={() => setWarnSeen(true)}
            aria-label="Hide this reminder"
            className="grid size-8 shrink-0 place-items-center rounded-full text-warning-fg transition-[background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-hover active:scale-95 max-md:size-11"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {done ? (
        <p role="status" className="shrink-0 border-b border-info-line bg-info-bg px-4 py-2.5 text-sm text-info-fg sm:px-5">
          {remaining === 0 ? 'Time is up. Sending your answers…' : 'Sending your answers…'}
        </p>
      ) : null}

      {/* Stage: the passage (when there is one) and the question, each scrolling on its own */}
      <div className={cn('flex min-h-0 flex-1 flex-col', passage && 'lg:grid lg:grid-cols-2')}>
        {passage ? (
          <div className="flex min-h-0 shrink-0 flex-col border-b border-line bg-card lg:border-b-0 lg:border-r">
            <button
              type="button"
              onClick={() => setShowPassage((s) => !s)}
              aria-expanded={showPassage}
              aria-controls={passageId}
              className="flex min-h-11 w-full shrink-0 items-center gap-2 px-4 text-left text-sm font-medium text-ink transition-colors duration-150 hover:text-accent sm:px-8 lg:hidden"
            >
              <BookOpen className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{showPassage ? 'Hide the passage' : `Show the passage: ${passage.title}`}</span>
              <ChevronDown
                className={cn('size-4 shrink-0 text-muted transition-[rotate] duration-[250ms] ease-[var(--ease-out)]', showPassage && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            <div
              id={passageId}
              role="group"
              aria-label="Passage"
              tabIndex={0}
              className={cn(
                'scroll-quiet min-h-0 overflow-y-auto -outline-offset-2 max-lg:max-h-[38dvh] max-lg:border-t max-lg:border-line lg:flex-1',
                !showPassage && 'max-lg:hidden',
              )}
            >
              <PassagePanel
                passage={passage}
                className="mx-auto max-w-[40rem] rounded-none border-0 bg-transparent px-4 py-5 sm:px-8 lg:px-10 lg:py-10 [&>div]:text-[1.125rem] [&>div]:leading-[1.75] [&>h3]:text-2xl"
              />
            </div>
          </div>
        ) : null}

        <div ref={paneRef} className="scroll-quiet min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <section
            aria-labelledby={`${idPrefix}-qh`}
            className={cn(
              'mx-auto w-full px-4 pb-6 sm:px-8',
              passage ? 'max-w-[40rem] pt-5 lg:px-10 lg:pt-10' : 'max-w-[46rem] pt-6 md:pt-[clamp(1.5rem,9dvh,5.5rem)]',
            )}
          >
            <div className="mb-5 flex min-h-9 items-center justify-between gap-3">
              <h2 id={`${idPrefix}-qh`} ref={headingRef} tabIndex={-1} className="min-w-0 font-mono text-xs uppercase tracking-[0.08em] text-muted focus:outline-none">
                Question {cur + 1} of {total}
                <span aria-hidden="true" className="text-faint">
                  {' '}
                  ·{' '}
                </span>
                {q.points} {q.points === 1 ? 'point' : 'points'}
              </h2>
              <Button
                size="sm"
                variant="outline"
                aria-pressed={isFlagged}
                aria-keyshortcuts="F"
                disabled={done}
                onClick={() => onFlag(q.id)}
                className={cn(isFlagged && 'border-warning-line bg-warning-bg text-warning-fg hover:border-warning-fg hover:text-warning-fg')}
              >
                <Flag aria-hidden="true" className={cn(isFlagged && 'fill-current')} />
                {isFlagged ? (
                  'Flagged'
                ) : (
                  <span>
                    Flag<span className="max-sm:sr-only"> for review</span>
                  </span>
                )}
                <Kbd className={cn('ml-0.5', isFlagged && 'border-warning-fg/40 text-warning-fg')}>F</Kbd>
              </Button>
            </div>

            <div key={q.id} className={cn(styles.generous, dir === 'next' && styles.fromNext, dir === 'prev' && styles.fromPrev)}>
              <QuestionView
                q={q}
                chosen={chosen}
                disabled={done}
                onChange={(next) => onAnswer(q.id, next, elapsedRef.current)}
                idPrefix={idPrefix}
              />
            </div>

            <div className="mt-3 flex min-h-9 items-center justify-between gap-3">
              {!done ? (
                // Kept in the layout (hidden, not removed) so choosing an answer doesn't shift anything
                <Button
                  variant="quiet"
                  size="sm"
                  className={cn('-ml-3', !chosen.length && 'invisible')}
                  onClick={() => onAnswer(q.id, [], elapsedRef.current)}
                >
                  Clear answer
                </Button>
              ) : (
                <span />
              )}
              <p aria-hidden="true" className="hidden items-center gap-1.5 text-xs text-muted lg:flex">
                <Kbd>A</Kbd>
                <span>to</span>
                <Kbd>{lastLetter}</Kbd>
                <span>{q.mode === 'MULTIPLE' ? 'tick' : 'choose'}</span>
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Dock: Previous, every question by number, Next */}
      <nav aria-label="Questions" className="no-print shrink-0 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-[90rem] items-center gap-1.5 py-1 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:gap-3 sm:px-5 sm:py-1.5">
          {/* The two ends are the same width, so the strip sits in the middle and stays put on the last question */}
          <div className="flex shrink-0 justify-start sm:w-44">
            <Button onClick={() => go(cur - 1)} disabled={cur === 0} aria-keyshortcuts="ArrowLeft" className="max-sm:size-11 max-sm:px-0">
              <ArrowLeft aria-hidden="true" />
              <span className="max-sm:sr-only">
                Previous<span className="sr-only"> question</span>
              </span>
              <Kbd>←</Kbd>
            </Button>
          </div>

          <QuestionStrip
            questions={questions}
            passages={passages}
            cur={cur}
            answers={answers}
            flagged={flagged}
            onPick={(i) => go(i, true)}
          />

          <div className="flex shrink-0 justify-end sm:w-44">
            {cur < total - 1 ? (
              <Button variant="primary" onClick={() => go(cur + 1)} aria-keyshortcuts="ArrowRight" className="max-sm:size-11 max-sm:px-0">
                <span className="max-sm:sr-only">
                  Next<span className="sr-only"> question</span>
                </span>
                <ArrowRight aria-hidden="true" />
                <Kbd className="border-accent-ink/40 bg-transparent text-accent-ink">→</Kbd>
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setSubmitOpen(true)} disabled={done} className="max-sm:size-11 max-sm:px-0">
                <ListChecks aria-hidden="true" className="sm:hidden" />
                <span className="max-sm:sr-only">Review and submit</span>
              </Button>
            )}
          </div>
        </div>
      </nav>

      <Dialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title="Leave the test?"
        description={leave.body}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setLeaveOpen(false)}>
              Keep answering
            </Button>
            <Button
              onClick={() => {
                setLeaveOpen(false);
                leave.onLeave();
              }}
            >
              Leave the test
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          <span className="tabular font-mono text-ink">{answered}</span> of {total} answered
          {remaining != null ? (
            <>
              {' · '}
              <span className="tabular font-mono text-ink">{fmtClock(remaining)}</span> left
            </>
          ) : null}
          .
        </p>
      </Dialog>

      <Dialog
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        title="Submit this test?"
        description="You can’t change your answers after you submit."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSubmitOpen(false)}>
              Keep answering
            </Button>
            <Button variant="primary" onClick={() => finish('EXPLICIT')}>
              Submit test
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          <span className="tabular font-mono text-ink">{answered}</span> of {total} answered
          {unanswered.length ? `, ${unanswered.length} not answered` : ''}
          {flaggedList.length ? `, ${flaggedList.length} flagged` : ''}.
        </p>
        {unanswered.length ? <JumpList label="Not answered" items={unanswered.map((u) => u.i)} onPick={goAfterOverlay} /> : null}
        {flaggedList.length ? <JumpList label="Flagged for review" items={flaggedList.map((u) => u.i)} onPick={goAfterOverlay} /> : null}
        {!unanswered.length && !flaggedList.length ? (
          <p className="mt-2 text-sm text-ink-2">Every question has an answer and nothing is flagged.</p>
        ) : null}
        {remaining != null ? (
          <p className="mt-4 text-xs text-muted">
            <span className="tabular font-mono">{fmtClock(remaining)}</span> left on the timer.
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}

/* A small key cap, on wide screens only (where there is likely a keyboard) */
function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      aria-hidden="true"
      className={cn(
        'hidden h-5 min-w-5 place-items-center rounded-md border border-line-strong bg-paper px-1 font-mono text-[0.6875rem] font-normal leading-none text-muted lg:inline-grid',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

function TimerPill({ remaining, warn }: { remaining: number | null; warn: boolean }) {
  if (remaining == null) {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 text-xs text-muted">
        <Timer className="size-3.5" aria-hidden="true" />
        No <span className="max-sm:sr-only">time</span> limit
      </span>
    );
  }
  return (
    <span
      role="timer"
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-mono text-sm transition-[background-color,border-color,color] duration-[250ms] ease-[var(--ease-out)] max-sm:px-2.5',
        warn ? 'border-warning-line bg-warning-bg font-medium text-warning-fg' : 'border-line-strong bg-card text-ink',
      )}
    >
      {warn ? <AlarmClock className="size-3.5" aria-hidden="true" /> : <Timer className="size-3.5 max-sm:hidden" aria-hidden="true" />}
      <span className="sr-only">Time left: </span>
      <span className="tabular">{fmtClock(remaining)}</span>
      <span className="sr-only">{warn ? ' (running out)' : ''}</span>
    </span>
  );
}

/*
  Every question by number, in one row that scrolls sideways when it has to.
  Answered has a fill and an underline, flagged a flag in the corner, the
  current one a ring: shape as well as colour, and each button says its state.
*/
function QuestionStrip({
  questions,
  passages,
  cur,
  answers,
  flagged,
  onPick,
}: {
  questions: Question[];
  passages: Passage[];
  cur: number;
  answers: Record<string, number[]>;
  flagged: string[];
  onPick: (i: number) => void;
}) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const [more, setMore] = React.useState<'none' | 'start' | 'end' | 'both'>('none');

  // Consecutive questions on the same passage form one group
  const groups: { passage?: Passage; items: { q: Question; i: number }[] }[] = [];
  questions.forEach((q, i) => {
    const last = groups[groups.length - 1];
    if (last && (last.passage?.id ?? null) === (q.passageId ?? null)) last.items.push({ q, i });
    else groups.push({ passage: q.passageId ? passages.find((p) => p.id === q.passageId) : undefined, items: [{ q, i }] });
  });
  const labelled = groups.some((g) => g.passage);

  // The edges fade where there is more to scroll to
  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const start = el.scrollLeft > 4;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore(start && end ? 'both' : start ? 'start' : end ? 'end' : 'none');
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      ro.disconnect();
    };
  }, [questions.length]);

  // Keep the current question in view, centred when the strip scrolls
  React.useEffect(() => {
    const el = scroller.current;
    const btn = el?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!el || !btn || el.scrollWidth <= el.clientWidth) return;
    const a = el.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const left = el.scrollLeft + (b.left - a.left) - (el.clientWidth - b.width) / 2;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' });
  }, [cur]);

  return (
    <div ref={scroller} data-more={more} className={cn(styles.strip, 'min-w-0 flex-1 overflow-x-auto')}>
      <div className="mx-auto flex w-max items-center gap-3 px-2 py-2">
        {groups.map((g, gi) => (
          <React.Fragment key={gi}>
            {gi > 0 ? <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line-strong" /> : null}
            <ol aria-label={labelled ? (g.passage ? `Questions on ${g.passage.title}` : 'Other questions') : 'Question list'} className="flex items-center gap-1.5">
              {g.items.map(({ q, i }) => {
                const answered = (answers[q.id]?.length ?? 0) > 0;
                const fl = flagged.includes(q.id);
                const current = i === cur;
                return (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => onPick(i)}
                      aria-current={current ? 'step' : undefined}
                      aria-label={`Question ${i + 1}, ${answered ? 'answered' : 'not answered'}${fl ? ', flagged' : ''}`}
                      className={cn(
                        'tabular relative grid size-10 place-items-center rounded-lg border font-mono text-xs transition-[border-color,background-color,scale] duration-150 ease-[var(--ease-out)] active:scale-95 max-md:size-11 pointer-coarse:size-11',
                        answered ? 'border-accent/40 bg-accent-soft text-ink' : 'border-line-strong bg-card text-muted hover:border-field',
                        current && 'font-semibold text-ink shadow-[0_0_0_2px_var(--paper),0_0_0_4px_var(--ink)]',
                      )}
                    >
                      {i + 1}
                      {answered ? <span aria-hidden="true" className="absolute bottom-1.5 h-0.5 w-3 rounded-full bg-accent" /> : null}
                      {fl ? (
                        <span
                          aria-hidden="true"
                          className={cn(
                            styles.flagIn,
                            'absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full border border-warning-line bg-warning-bg',
                          )}
                        >
                          <Flag className="size-2.5 fill-current text-warning-fg" />
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </React.Fragment>
        ))}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Key to the question numbers"
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-hover hover:text-ink active:scale-95 max-md:size-11 pointer-coarse:size-11"
            >
              <Info className="size-4" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="center" ariaLabel="Key" className="w-64 p-4">
            <Legend />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <>
      <p className="mb-2.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Key</p>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-ink-2">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="relative grid size-4 place-items-center rounded border border-accent/40 bg-accent-soft">
            <span className="absolute bottom-0.5 h-px w-2 bg-accent" />
          </span>
          Answered
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-4 rounded border border-line-strong bg-card" />
          Not answered
        </li>
        <li className="flex items-center gap-1.5">
          <Flag aria-hidden="true" className="size-3.5 fill-current text-warning-fg" />
          Flagged
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-4 rounded bg-card shadow-[0_0_0_1px_var(--card),0_0_0_2.5px_var(--ink)]" />
          Current
        </li>
      </ul>
      <div className="mt-3.5 hidden border-t border-line pt-3 lg:block">
        <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Keys</p>
        <ul className="flex flex-col gap-1.5 text-xs text-ink-2">
          <li className="flex items-center gap-1.5">
            <Kbd>←</Kbd>
            <Kbd>→</Kbd>
            <span>
              <span className="sr-only">Left and right arrows: </span>Previous and next question
            </span>
          </li>
          <li className="flex items-center gap-1.5">
            <Kbd>A</Kbd>
            <Kbd>D</Kbd>
            <span>
              <span className="sr-only">A to D: </span>Choose an option (or <span className="font-mono">1</span> to <span className="font-mono">4</span>)
            </span>
          </li>
          <li className="flex items-center gap-1.5">
            <Kbd>F</Kbd>
            <span>
              <span className="sr-only">F: </span>Flag for review
            </span>
          </li>
        </ul>
      </div>
    </>
  );
}

function JumpList({ label, items, onPick }: { label: string; items: number[]; onPick: (i: number) => void }) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium text-ink">{label}</p>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((i) => (
          <li key={i}>
            <Button size="sm" onClick={() => onPick(i)}>
              Question {i + 1}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
