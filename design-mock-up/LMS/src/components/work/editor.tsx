'use client';

import * as React from 'react';
import { AlarmClock, Check, PanelRight, TriangleAlert, X } from 'lucide-react';
import { Meter } from '@/components/kit/lms';
import { FocusBar, useShellMode } from '@/components/shell/mode';
import { Button } from '@/components/ui/button';
import { Dialog, Sheet } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { saveDraft, submitWriting } from '@/lib/actions';
import { mutate } from '@/lib/store';
import { wordCount } from '@/lib/scoring';
import { dayKey, fmtDateTime, fmtShort, fmtTime, TODAY_KEY } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Homework, Submission } from '@/lib/types';
import { Brief } from './focus-brief';
import styles from './focus-stage.module.css';

const LIMIT = 100_000;

export function savedText(iso: string) {
  return dayKey(iso) === TODAY_KEY ? `Saved ${fmtTime(iso)}` : `Saved ${fmtShort(iso)}, ${fmtTime(iso)}`;
}

function useMedia(query: string) {
  return React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/*
  Writing homework, in a room of its own: a slim bar (way out, save state,
  word count, Submit), the page as a manuscript (one calm serif column about
  70 characters wide), and "Task and marking" in a panel that opens beside
  the page from 1280px and as a sheet below that.

  No toolbar and no Save button. Changes save a second after typing stops
  (and at least every five seconds while typing), and once more when the
  page is hidden or left. The save state is a live region that only speaks
  when a save lands.
*/
export function WritingEditor({
  hw,
  sub,
  studentId,
  meta,
  overdue = false,
}: {
  hw: Homework;
  sub?: Submission;
  studentId: string;
  /** Under the title in the bar: "Narrative · due Wed 9 Dec, 6:00 pm" */
  meta?: React.ReactNode;
  overdue?: boolean;
}) {
  useShellMode('focus');

  const toast = useToast();
  const [text, setText] = React.useState(sub?.text ?? '');
  const [pending, setPending] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const latest = React.useRef<string | null>(null);
  const firstChange = React.useRef<number | null>(null);
  const timer = React.useRef<number | undefined>(undefined);
  const area = React.useRef<HTMLTextAreaElement>(null);

  // Task and marking: docked beside the page on wide screens, a sheet otherwise
  const wide = useMedia('(min-width: 1280px)');
  const [dockOpen, setDockOpen] = React.useState(true);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const panelOpen = wide ? dockOpen : sheetOpen;
  // A sheet left open does not come back when the window narrows again
  React.useEffect(() => {
    if (wide) setSheetOpen(false);
  }, [wide]);
  const panelToggle = React.useRef<HTMLButtonElement>(null);

  const flush = React.useCallback(() => {
    window.clearTimeout(timer.current);
    const value = latest.current;
    if (value == null) return;
    latest.current = null;
    firstChange.current = null;
    mutate((d) => {
      saveDraft(d, hw.id, studentId, value);
    });
    setPending(false);
  }, [hw.id, studentId]);

  const onChange = (value: string) => {
    setText(value);
    // Opening a homework never creates a draft: only typing does
    if (!sub && value === '' && latest.current == null) return;
    latest.current = value;
    setPending(true);
    const now = Date.now();
    if (firstChange.current == null) firstChange.current = now;
    window.clearTimeout(timer.current);
    const waited = now - firstChange.current;
    timer.current = window.setTimeout(flush, waited >= 5000 ? 0 : Math.min(1000, 5000 - waited));
  };

  React.useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [flush]);

  // The page grows with the writing. Browsers without field-sizing get the height set for them
  React.useLayoutEffect(() => {
    const el = area.current;
    if (!el || (typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content'))) return;
    const fit = () => {
      const y = window.scrollY;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
      window.scrollTo(0, y);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [text, panelOpen]);

  const words = wordCount(text);
  const range = hw.words;
  const tooLong = text.length > LIMIT;
  const empty = text.trim() === '';
  const under = range && words < range[0];

  const submit = () => {
    flush();
    mutate((d) => {
      submitWriting(d, hw.id, studentId, text);
    });
    setConfirm(false);
    toast({ tone: 'success', title: 'Writing submitted', body: 'Your tutor will read it. Feedback appears here and in Results.' });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  const saved = !pending && sub ? savedText(sub.savedAt) : '';
  const saveState = (
    <p className="flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-xs text-muted" aria-hidden="true">
      {saved ? <Check className="size-3.5 text-success-fg" /> : null}
      {pending ? 'Saving…' : saved || 'Saves as you type'}
    </p>
  );

  const closeDock = () => {
    setDockOpen(false);
    panelToggle.current?.focus();
  };

  return (
    // overflow-x-clip: the panel slides in from past the right edge without a scrollbar flashing
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <FocusBar
        leave={{ label: 'Back to To do', href: '/todo' }}
        title={hw.title}
        meta={meta}
        // The way out is a 44px target on phones
        className="max-sm:[&>:first-child]:size-11 max-sm:[&>:first-child]:justify-center max-sm:[&>:first-child]:px-0"
      >
        <div className="flex items-center gap-4 pr-2 max-lg:hidden">
          {saveState}
          <WordGauge words={words} range={range} />
        </div>
        <Button
          ref={panelToggle}
          size="sm"
          aria-expanded={panelOpen}
          aria-controls={wide && dockOpen ? 'brief-panel' : undefined}
          onClick={() => (wide ? setDockOpen((o) => !o) : setSheetOpen(true))}
          className={cn('max-sm:size-11 max-sm:px-0', wide && dockOpen && 'border-accent/40 bg-accent-soft text-ink')}
        >
          <PanelRight aria-hidden="true" />
          <span className="max-sm:sr-only">Task and marking</span>
        </Button>
        <Button size="sm" variant="primary" disabled={empty || tooLong} aria-describedby={empty ? 'essay-empty' : undefined} onClick={() => setConfirm(true)}>
          Submit<span className="sr-only"> writing</span>
        </Button>
      </FocusBar>
      <span role="status" className="sr-only">
        {saved}
      </span>
      <span id="essay-empty" hidden>
        Write something to submit
      </span>

      <div className="flex min-w-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="sr-only">{hw.title}</h1>
          <div className="mx-auto flex w-full max-w-[56rem] flex-1 flex-col sm:px-6 sm:pb-10 sm:pt-8 lg:pt-10">
            {overdue ? (
              <p className="flex items-start gap-2 border-b border-warning-line bg-warning-bg px-4 py-2.5 text-sm text-warning-fg sm:mb-4 sm:rounded-xl sm:border">
                <AlarmClock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>This was due {fmtDateTime(hw.due)}. You can still hand it in.</span>
              </p>
            ) : null}
            {text.length >= LIMIT * 0.9 ? (
              <p
                role={tooLong ? 'alert' : undefined}
                className={cn(
                  'flex items-start gap-2 border-b px-4 py-2.5 text-sm sm:mb-4 sm:rounded-xl sm:border',
                  tooLong ? 'border-danger-line bg-danger-bg font-medium text-danger-fg' : 'border-line bg-inset text-ink-2',
                )}
              >
                {tooLong ? <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : null}
                <span>
                  {tooLong
                    ? 'Your writing is too long to save. Keep it to 100,000 characters or fewer.'
                    : `${text.length.toLocaleString('en-AU')} of 100,000 characters`}
                </span>
              </p>
            ) : null}

            {/* The manuscript: the sheet is the student's words and nothing else */}
            <div
              onMouseDown={(e) => {
                // A click on the margin of the sheet puts the cursor in the writing
                if (e.target !== e.currentTarget) return;
                e.preventDefault();
                area.current?.focus();
              }}
              className="flex flex-1 cursor-text flex-col bg-card px-5 pb-16 pt-7 transition-[border-color] duration-150 ease-[var(--ease-out)] sm:has-[textarea:focus-visible]:border-accent sm:rounded-2xl sm:border sm:border-line sm:px-10 sm:pb-20 sm:pt-12 lg:px-14 lg:pt-14"
            >
              <textarea
                ref={area}
                id="essay"
                value={text}
                onChange={(e) => onChange(e.target.value)}
                aria-label="Your writing"
                aria-describedby="essay-hint essay-count"
                aria-invalid={tooLong || undefined}
                placeholder="Start your writing here."
                spellCheck
                className="mx-auto block min-h-[50dvh] w-full max-w-[70ch] flex-1 resize-none bg-transparent font-serif text-[1.125rem] leading-[1.85] text-ink caret-accent outline-none field-sizing-content placeholder:text-muted sm:text-[1.1875rem]"
              />
            </div>
            <p id="essay-hint" className="sr-only">
              Your writing saves by itself as you type.
            </p>
            <p id="essay-count" className="sr-only">
              {words.toLocaleString('en-AU')} {words === 1 ? 'word' : 'words'}
              {range ? `, suggested length ${range[0]} to ${range[1]}` : ''}
            </p>
          </div>

          {/* Narrow screens: the bar has no room for the save state and the count, so they sit at the bottom */}
          <div className="no-print bar-glass sticky bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line px-4 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 sm:px-6 lg:hidden">
            {saveState}
            <WordGauge words={words} range={range} compact />
          </div>
        </div>

        {wide && dockOpen ? (
          <aside
            id="brief-panel"
            aria-labelledby="brief-panel-title"
            className={cn(styles.panelIn, 'no-print scroll-quiet sticky top-14 h-[calc(100dvh-3.5rem)] w-[27rem] shrink-0 self-start overflow-y-auto border-l border-line bg-paper')}
          >
            <div className="bar-glass sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line py-2.5 pl-6 pr-3">
              <h2 id="brief-panel-title" className="font-serif text-lg font-medium tracking-tight text-ink">
                Task and marking
              </h2>
              <button
                type="button"
                onClick={closeDock}
                aria-label="Close task and marking"
                className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-hover hover:text-ink active:scale-95"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="px-6 pb-10 pt-5">
              <Brief hw={hw} overdue={overdue} />
            </div>
          </aside>
        ) : null}
      </div>

      <Sheet open={!wide && sheetOpen} onOpenChange={setSheetOpen} title="Task and marking" width="md">
        <Brief hw={hw} overdue={overdue} />
      </Sheet>

      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        size="sm"
        title="Submit your writing?"
        description="Your tutor will read it and send feedback. You can’t change it after you submit."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep writing
            </Button>
            <Button variant="primary" onClick={submit}>
              Submit writing
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          <span className="tabular font-mono text-ink">{words.toLocaleString('en-AU')}</span> {words === 1 ? 'word' : 'words'}
          {range ? ` · suggested ${range[0]}–${range[1]}` : ''}
        </p>
        {under ? (
          <p className="mt-2 text-sm text-ink-2">That’s under the suggested length. You can still submit, or keep writing.</p>
        ) : null}
      </Dialog>
    </div>
  );
}

/* The word count against the suggested length: a number, a word for the state, and a thin meter */
function WordGauge({ words, range, compact = false }: { words: number; range?: [number, number]; compact?: boolean }) {
  const under = range && words < range[0];
  const over = range && words > range[1];
  const inRange = range && !under && !over;
  const n = words.toLocaleString('en-AU');
  // The narrow bottom bar has no room for the unit; it stays for screen readers
  const unit = <span className={compact ? 'sr-only' : undefined}>words</span>;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <p className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-muted">
        {inRange ? <Check className="size-3.5 shrink-0 text-success-fg" aria-hidden="true" /> : null}
        {over ? <TriangleAlert className="size-3.5 shrink-0 text-warning-fg" aria-hidden="true" /> : null}
        <span className="truncate">
          <span className="tabular font-mono text-sm text-ink">{n}</span>
          {!range ? (
            <> {words === 1 ? 'word' : 'words'}</>
          ) : inRange ? (
            <>
              {' '}
              {unit} · <span className="font-medium text-success-fg">in range</span>
            </>
          ) : over ? (
            <>
              {' '}
              {unit} · <span className="font-medium text-warning-fg">over {range[1]}</span>
            </>
          ) : (
            <>
              {' '}
              of {range[0]}–{range[1]} {unit}
            </>
          )}
        </span>
      </p>
      {range ? (
        <Meter
          value={Math.min(words, range[1])}
          max={range[1]}
          label={`${words} of ${range[1]} words`}
          tone={inRange ? 'success' : over ? 'warning' : 'accent'}
          className={cn('shrink-0', compact ? 'w-12' : 'w-20')}
        />
      ) : null}
    </div>
  );
}
