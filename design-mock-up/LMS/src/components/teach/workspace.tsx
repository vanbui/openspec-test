'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlarmClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  CopyPlus,
  History,
  ListTodo,
  Loader,
  MoreHorizontal,
  PenLine,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { Breadcrumbs, Dot } from '@/components/kit/page';
import { BadgeOf, ClassDot, Prose, ScoreText } from '@/components/kit/lms';
import { RecordNotFound } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { Field, Segmented, Textarea } from '@/components/ui/field';
import { Dialog, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Sheet, Tooltip } from '@/components/ui/overlay';
import { useShellMode } from '@/components/shell/mode';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import {
  classById,
  classesOfTutor,
  hasConsent,
  markingBadge,
  markingState,
  personById,
  submissionOf,
  writingScore,
} from '@/lib/domain';
import {
  amendMarking,
  completeAi,
  markAdopted,
  publishMarking,
  requestAi,
  resetMarking,
  saveMarking,
  setAiStatus,
} from '@/lib/actions';
import { fmtDateTime, fmtTime, plural } from '@/lib/format';
import { rubricMax, rubricScore, wordCount } from '@/lib/scoring';
import { mutate, useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Class, DB, Homework, Marking, Person, Submission } from '@/lib/types';
import { AiSheet, aiChip, type AiPart } from './ai-sheet';
import { suggestionFor } from './ai-suggest';
import { AutoTextarea } from './auto-textarea';
import { changeCount, diffWords } from './diff';
import { lateText, relTime } from './data';
import { MarkingQueue, notePublished, rememberQueueFocus, takeArrival, useMarkingQueue } from './marking-queue';
import styles from './marking-desk.module.css';
import { TierGrid } from './tier-grid';
import { useOverflow } from './use-overflow';
import { WordDiff } from './word-diff';

/*
  The marking desk. From 1280px it is three panes, like a mail client: the
  queue on the left, the essay in the middle, the marking on the right, each
  with its own scroll, and the app's side rail folded to icons. Below that the
  essay and marking sit side by side (stacked under 1024px) and the queue
  opens in a sheet. Everything autosaves; one primary action publishes.
  Published work is amended in place with a note. J and K move through the
  queue.
*/

type Draft = { feedback: string; correction: string; rubric: Record<string, number> };

const fromMarking = (m?: Marking): Draft => ({
  feedback: m?.feedback ?? '',
  correction: m?.correction ?? '',
  rubric: { ...(m?.rubric ?? {}) },
});

const sameRubric = (a: Record<string, number>, b: Record<string, number>) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

const sameDraft = (a: Draft, b: Draft) => a.feedback === b.feedback && a.correction === b.correction && sameRubric(a.rubric, b.rubric);

/** Matches Tailwind's xl breakpoint, where the queue pane joins the desk */
function useDeskWide() {
  return React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia('(min-width: 80rem)');
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia('(min-width: 80rem)').matches,
    () => false,
  );
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Keys typed here are text, not shortcuts */
function isTyping(el: HTMLElement | null) {
  if (!el) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['radio', 'checkbox', 'button', 'submit', 'reset', 'range'].includes(type);
  }
  return !!el.closest('[role="textbox"], [role="combobox"], [contenteditable="true"]');
}

export function MarkingWorkspace({ subId }: { subId: string }) {
  const db = useDB();
  const { me } = useSession();
  const params = useSearchParams();
  const scope = params.get('class') ?? '';
  const sub = db.submissions.find((s) => s.id === subId);
  const hw = sub ? db.homework.find((h) => h.id === sub.homeworkId) : undefined;
  const cls = hw ? classById(db, hw.classId) : undefined;
  const student = sub ? personById(db, sub.studentId) : undefined;
  usePageTitle(student && hw ? `${student.name}: ${hw.title}` : 'Marking');
  if (!sub || !hw || !cls || !student || sub.status !== 'SUBMITTED' || !cls.tutorIds.includes(me.id)) {
    return <RecordNotFound noun="submission" back="/marking" backLabel="Back to marking" />;
  }
  return <Workspace key={sub.id} db={db} me={me} sub={sub} hw={hw} cls={cls} student={student} scope={scope} />;
}

function reasonText(left: number, hasFeedback: boolean, verb = 'publish') {
  const crit = left === 1 ? '1 more criterion' : `${left} more criteria`;
  if (left && !hasFeedback) return `Choose a tier for ${crit} and write feedback to ${verb}.`;
  if (left) return `Choose a tier for ${crit} to ${verb}.`;
  if (!hasFeedback) return `Write feedback to ${verb}.`;
  return null;
}

function Workspace({
  db,
  me,
  sub,
  hw,
  cls,
  student,
  scope,
}: {
  db: DB;
  me: Person;
  sub: Submission;
  hw: Homework;
  cls: Class;
  student: Person;
  scope: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const first = student.firstName;
  const m = sub.marking;
  const published = !!m?.publishedAt;
  const state = markingState(sub)!;
  const q = scope ? `?class=${scope}` : '';

  /* ---------- Draft and autosave ---------- */

  const [draft, setDraft] = React.useState<Draft>(() => fromMarking(m));
  /** What each adopted AI part replaced, so adopting can be undone */
  const [undo, setUndo] = React.useState<Partial<Record<AiPart, Draft[AiPart]>>>({});
  const latest = React.useRef(draft);
  const timer = React.useRef<number | null>(null);
  const [saving, setSaving] = React.useState(false);
  const publishedRef = React.useRef(published);
  publishedRef.current = published;

  const writeNow = React.useCallback(() => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
    const d = latest.current;
    mutate((x) => saveMarking(x, sub.id, { feedback: d.feedback, correction: d.correction, rubric: { ...d.rubric } }));
    setSaving(false);
  }, [sub.id]);

  const update = (patch: Partial<Draft>, delay = 700) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    // Published work changes only through an amendment with a note
    if (publishedRef.current) return;
    setSaving(true);
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(writeNow, delay);
  };

  // Never lose a pending save: flush on leaving the page or closing the tab
  React.useEffect(() => {
    const flush = () => {
      if (timer.current != null) writeNow();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [writeNow]);

  const stored = fromMarking(m);
  const dirty = published && !sameDraft(draft, stored);

  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /* ---------- Score and readiness ---------- */

  const score = rubricScore(hw.criteria, draft.rubric);
  const max = rubricMax(hw.criteria);
  const left = hw.criteria.filter((c) => draft.rubric[c.id] == null).length;
  const hasFeedback = draft.feedback.trim().length > 0;
  const ready = left === 0 && hasFeedback;
  const words = wordCount(sub.text);
  const late = sub.submittedAt ? lateText(sub.submittedAt, hw.due) : null;

  /** Take the tutor to whatever still stops publishing */
  const showMissing = () => {
    const missing = hw.criteria.find((c) => draft.rubric[c.id] == null);
    if (missing) {
      const el = document.querySelector<HTMLInputElement>(`input[name="mk-${missing.id}"]`);
      el?.focus();
      el?.scrollIntoView({ block: 'center' });
      return;
    }
    const fb = document.getElementById('feedback-input');
    fb?.focus();
    fb?.scrollIntoView({ block: 'center' });
  };

  /* ---------- The queue beside the desk ---------- */

  const wide = useDeskWide();
  useShellMode(wide ? 'compact' : null);
  const queue = useMarkingQueue(db, me.id, sub.id, scope);
  const classes = classesOfTutor(db, me.id);
  const [queueOpen, setQueueOpen] = React.useState(false);
  const hrefOf = (id: string) => `/marking/${id}${q}`;
  const prevId = queue.prev?.sub.id ?? null;
  const nextId = queue.next?.sub.id ?? null;

  /** The class filter is part of the address, so links and Back keep it */
  const setScope = (classId: string) => {
    window.history.replaceState(null, '', `/marking/${sub.id}${classId ? `?class=${classId}` : ''}`);
  };

  /** Stepping back for a moment before Publish and next moves on */
  const [leaving, setLeaving] = React.useState(false);
  const leavingRef = React.useRef(false);

  const open = React.useCallback(
    (id: string) => {
      if (leavingRef.current) return;
      router.push(`/marking/${id}${scope ? `?class=${scope}` : ''}`, { scroll: !wide });
    },
    [router, scope, wide],
  );

  /** The next row down that still needs this view's work, else the oldest left to mark */
  const nextAfterPublish = () => {
    const want = queue.view === 'READY' ? 'READY' : 'TO_MARK';
    if (queue.pos >= 0) {
      const order = [...queue.rows.slice(queue.pos + 1), ...queue.rows.slice(0, queue.pos)];
      const hit = order.find((x) => x.state === want);
      if (hit) return hit.sub.id;
    }
    const remaining = queue.inScope.filter((x) => x.state === 'TO_MARK' && x.sub.id !== sub.id);
    return (remaining.find((x) => (x.sub.submittedAt ?? '') > (sub.submittedAt ?? '')) ?? remaining[0])?.sub.id ?? null;
  };

  /* ---------- Publish, amend, reset ---------- */

  const publish = (andNext: boolean) => {
    if (!ready) return showMissing();
    if (leavingRef.current) return;
    const commit = () => {
      if (timer.current != null) window.clearTimeout(timer.current);
      timer.current = null;
      const d = latest.current;
      mutate((x) => {
        saveMarking(x, sub.id, { feedback: d.feedback, correction: d.correction, rubric: { ...d.rubric } });
        publishMarking(x, sub.id, me.id);
      });
      setSaving(false);
      toast({ tone: 'success', title: `Published for ${first}`, body: `${first} can now see your feedback and ${score} / ${max}.` });
    };
    if (!andNext) return commit();

    const next = nextAfterPublish();
    const move = () => {
      if (next) {
        notePublished(sub.id);
        rememberQueueFocus();
      }
      commit();
      if (!next) toast({ tone: 'info', title: 'Nothing left to mark', body: scope ? 'Every submission in this class is marked.' : 'Every submission is marked.' });
      router.push(next ? `/marking/${next}${q}` : `/marking${q}`, { scroll: !wide || !next });
    };
    if (reducedMotion()) return move();
    // The panes step back, then the row turns to Published as the next one arrives
    leavingRef.current = true;
    setLeaving(true);
    window.setTimeout(move, 150);
  };

  const [amendOpen, setAmendOpen] = React.useState(false);
  const [note, setNote] = React.useState('');
  const [noteError, setNoteError] = React.useState<string | null>(null);

  const saveAmendment = () => {
    const n = note.trim();
    if (!n) {
      setNoteError('Write a note to say what changed.');
      return;
    }
    const d = latest.current;
    mutate((x) => amendMarking(x, sub.id, me.id, n, { feedback: d.feedback, correction: d.correction, rubric: { ...d.rubric } }));
    setAmendOpen(false);
    setNote('');
    setNoteError(null);
    toast({ tone: 'success', title: 'Amendment saved', body: `${first} sees version ${(m?.version ?? 1) + 1} with your note.` });
  };

  const [resetOpen, setResetOpen] = React.useState(false);
  const reset = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
    mutate((x) => resetMarking(x, sub.id));
    const empty = fromMarking(undefined);
    latest.current = empty;
    setDraft(empty);
    setSaving(false);
    setUndo({});
    setResetOpen(false);
    toast({
      tone: 'info',
      title: 'Marking reset',
      body: published ? `${first} no longer sees feedback or a score.` : 'The rubric, feedback, correction and AI suggestions are cleared.',
    });
  };

  /* ---------- AI suggestions ---------- */

  const consent = hasConsent(db, student.id, 'AI_MARKING');
  const ai = sub.ai;
  const aiStatus = ai?.status ?? 'none';
  const [aiOpen, setAiOpen] = React.useState(false);
  const source = React.useRef({ hw, text: sub.text, first });
  source.current = { hw, text: sub.text, first };

  // The mock runs the job: queued, then in progress, then ready (about 2.5 s)
  React.useEffect(() => {
    if (!consent) return;
    if (aiStatus === 'queued') {
      const t = window.setTimeout(() => mutate((x) => setAiStatus(x, sub.id, 'processing')), 900);
      return () => window.clearTimeout(t);
    }
    if (aiStatus === 'processing') {
      const t = window.setTimeout(() => {
        const s = source.current;
        mutate((x) => completeAi(x, sub.id, suggestionFor(s.hw, s.text, s.first)));
      }, 1600);
      return () => window.clearTimeout(t);
    }
  }, [aiStatus, consent, sub.id]);

  const prevStatus = React.useRef(aiStatus);
  React.useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = aiStatus;
    if (aiStatus === 'ready' && (was === 'queued' || was === 'processing') && !aiOpen) {
      toast({ tone: 'info', title: 'AI suggestions ready', body: `Open AI suggestions to review them for ${first}.` });
    }
  }, [aiStatus, aiOpen, first, toast]);

  const adopt = (part: AiPart) => {
    if (!ai || ai.status !== 'ready') return;
    const value = part === 'rubric' ? { ...(ai.rubric ?? {}) } : (ai[part] ?? '');
    const before = part === 'rubric' ? { ...latest.current.rubric } : latest.current[part];
    setUndo((u) => ({ ...u, [part]: before }));
    update({ [part]: value } as Partial<Draft>, 0);
    mutate((x) => markAdopted(x, sub.id, part, true));
  };

  const undoAdopt = (part: AiPart) => {
    const before = undo[part];
    if (before === undefined) return;
    update({ [part]: before } as Partial<Draft>, 0);
    mutate((x) => markAdopted(x, sub.id, part, false));
    setUndo((u) => {
      const n = { ...u };
      delete n[part];
      return n;
    });
  };

  /* ---------- Correction view ---------- */

  const [view, setView] = React.useState<'edit' | 'diff'>('edit');
  const changes = React.useMemo(
    () => (draft.correction.trim() ? changeCount(diffWords(sub.text, draft.correction)) : 0),
    [sub.text, draft.correction],
  );
  const startFromEssay = () => {
    const before = latest.current.correction;
    update({ correction: sub.text }, 0);
    setView('edit');
    if (before.trim()) {
      toast({
        tone: 'info',
        title: 'Correction reset to the essay',
        action: { label: 'Undo', onClick: () => update({ correction: before }, 0) },
      });
    }
    window.requestAnimationFrame(() => document.getElementById('correction-input')?.focus());
  };

  /* ---------- Earlier work in this class ---------- */

  const earlier = db.homework
    .filter((h) => h.classId === cls.id && h.id !== hw.id)
    .map((h) => ({ h, s: submissionOf(db, h.id, student.id) }))
    .filter((x): x is { h: Homework; s: Submission } => !!x.s?.marking?.publishedAt)
    .map((x) => ({ ...x, sc: writingScore(db, x.s)! }));

  /* ---------- Status line ---------- */

  let StatusIcon = CircleDashed;
  let statusText = 'Marking saves as you go.';
  if (published) {
    if (dirty) {
      StatusIcon = TriangleAlert;
      statusText = 'Changes not saved: save them as an amendment.';
    } else {
      StatusIcon = CheckCircle2;
      statusText = `Published ${fmtDateTime(m!.publishedAt)}`;
    }
  } else if (saving) {
    StatusIcon = Loader;
    statusText = 'Saving…';
  } else if (m?.savedAt) {
    StatusIcon = Check;
    statusText = `Saved ${fmtTime(m.savedAt)}`;
  }

  const reason = published
    ? dirty
      ? reasonText(left, hasFeedback, 'save the amendment')
      : 'Change the rubric, feedback or correction to amend this mark.'
    : reasonText(left, hasFeedback);

  const [essayRef, essayScroll] = useOverflow<HTMLElement>('y');
  const chip = aiChip(ai, consent);

  /* ---------- J and K move through the queue ---------- */

  // After the desk moves on by itself, focus lands on the new student's name
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (takeArrival()) headingRef.current?.focus({ preventScroll: true });
  }, []);

  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== 'j' && key !== 'k') return;
      if (isTyping(e.target as HTMLElement | null)) return;
      // Not while a dialog, sheet, menu or list is open over the desk
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      const to = key === 'j' ? nextId : prevId;
      e.preventDefault();
      if (!to) return;
      if (dirtyRef.current) {
        toast({ tone: 'info', title: 'Changes not saved', body: 'Save the amendment or discard your changes before moving on.' });
        return;
      }
      rememberQueueFocus();
      open(to);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [nextId, prevId, open, toast]);

  const queuePane = (variant: 'pane' | 'sheet') => (
    <MarkingQueue
      variant={variant}
      db={db}
      queue={queue}
      currentId={sub.id}
      classes={classes}
      scope={scope}
      onScope={setScope}
      hrefOf={hrefOf}
      onGo={open}
      onNavigate={variant === 'sheet' ? () => setQueueOpen(false) : undefined}
    />
  );

  return (
    <div className="mx-auto w-full max-w-[90rem] px-4 pb-24 pt-5 sm:px-6 lg:px-10 lg:pt-8 xl:grid xl:h-[calc(100dvh-3.5rem)] xl:max-w-none xl:grid-cols-[17rem_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:p-0">
      {wide ? (
        <aside aria-label="Queue" className="min-h-0 min-w-0 border-r border-line">
          {queuePane('pane')}
        </aside>
      ) : null}

      <div className={cn('min-w-0 xl:col-start-2 xl:flex xl:min-h-0 xl:flex-col', styles.enter, leaving && styles.leave)}>
        <header className="mb-6 lg:mb-8 xl:mb-0 xl:shrink-0 xl:border-b xl:border-line xl:px-6 xl:pb-4 xl:pt-5">
          <div className="xl:hidden">
            <Breadcrumbs items={[{ label: 'Marking', href: `/marking${q}` }, { label: hw.title }]} />
          </div>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <p className="mb-1.5 font-mono text-xs text-muted xl:mb-1">
                <span className="inline-flex items-center gap-1.5">
                  <ClassDot hue={cls.hue} />
                  {cls.name} · {hw.writingType}
                </span>
              </p>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="font-serif text-[1.75rem] font-medium leading-tight tracking-tight text-ink focus:outline-none sm:text-[2rem] xl:text-[1.625rem]"
              >
                {student.name}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-2 xl:hidden">
                Writing homework:{' '}
                <Link href={`/classes/${cls.id}/homework/${hw.id}`} className="link">
                  {hw.title}
                </Link>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-[0.8125rem] text-muted xl:mt-2">
                <Link href={`/classes/${cls.id}/homework/${hw.id}`} className="link max-xl:hidden">
                  {hw.title}
                </Link>
                <BadgeOf b={markingBadge[state]} />
                <span>
                  Submitted {fmtDateTime(sub.submittedAt)} <span className="text-faint">({relTime(sub.submittedAt!)})</span>
                </span>
                {late ? (
                  <span className="inline-flex items-center gap-1 font-medium text-warning-fg">
                    <AlarmClock className="size-3.5" aria-hidden="true" />
                    {late}
                  </span>
                ) : null}
                <Dot />
                <span className="tabular">
                  {words} words{hw.words ? `, aim for ${hw.words[0]}–${hw.words[1]}` : ''}
                </span>
                {published && m ? (
                  <>
                    <Dot />
                    <span>
                      Version {m.version}
                      {m.amendedAt ? `, updated ${fmtDateTime(m.amendedAt)}` : ''}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
            <div className="no-print flex w-full flex-wrap items-center gap-2 xl:w-auto xl:shrink-0 xl:justify-end">
              {!wide ? (
                <>
                  <Button size="sm" aria-haspopup="dialog" onClick={() => setQueueOpen(true)} className="max-md:flex-1">
                    <ListTodo aria-hidden="true" />
                    Queue <span className="tabular">({queue.counts.TO_MARK})</span>
                    <span className="sr-only"> to mark</span>
                  </Button>
                  <nav aria-label="Previous and next" className="flex items-center gap-1">
                    <StepLink id={prevId} href={prevId ? hrefOf(prevId) : ''} dir="prev" name={queue.prev?.student.name} />
                    {queue.pos >= 0 ? (
                      <span className="tabular whitespace-nowrap px-1 font-mono text-xs text-muted">
                        {queue.pos + 1} of {queue.rows.length}
                        <span className="sr-only"> in this view</span>
                      </span>
                    ) : null}
                    <StepLink id={nextId} href={nextId ? hrefOf(nextId) : ''} dir="next" name={queue.next?.student.name} />
                  </nav>
                </>
              ) : null}
              <Button size="sm" onClick={() => setAiOpen(true)} className="max-md:flex-1">
                <Sparkles aria-hidden="true" />
                AI suggestions
                {chip ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 font-mono text-[0.6875rem] leading-4',
                      chip === 'Ready' ? 'bg-accent text-accent-ink' : 'bg-inset text-muted',
                    )}
                  >
                    {chip}
                  </span>
                ) : null}
              </Button>
              <Menu>
                <MenuTrigger asChild>
                  <Button size="icon-sm" aria-label="More actions">
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </MenuTrigger>
                <MenuContent>
                  <MenuItem asChild>
                    <Link href={`/students/${student.id}`}>
                      <UserRound aria-hidden="true" />
                      View {first}’s page
                    </Link>
                  </MenuItem>
                  <MenuItem asChild>
                    <Link href={`/classes/${cls.id}/homework/${hw.id}`}>
                      <ClipboardList aria-hidden="true" />
                      Homework overview
                    </Link>
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem danger disabled={!m && aiStatus === 'none'} onSelect={() => setResetOpen(true)}>
                    <RotateCcw aria-hidden="true" />
                    Reset marking…
                  </MenuItem>
                </MenuContent>
              </Menu>
            </div>
          </div>
        </header>

        <nav aria-label="Jump to" className="-mt-2 mb-5 flex flex-wrap gap-x-4 gap-y-1 text-sm lg:hidden">
          <a href="#essay" className="link">
            Essay
          </a>
          <a href="#rubric" className="link">
            Rubric
          </a>
          <a href="#feedback" className="link">
            Feedback
          </a>
          <a href="#correction" className="link">
            Correction
          </a>
        </nav>

        <div className="grid items-start gap-8 lg:grid-cols-2 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,min(46%,46rem))_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:items-stretch xl:gap-0">
          {/* Essay: its own scroll from 1024px, a full-height sheet of paper on the desk */}
          <section
            id="essay"
            ref={essayRef}
            aria-labelledby="essay-title"
            tabIndex={essayScroll.overflows ? 0 : undefined}
            className="scroll-quiet min-w-0 scroll-mt-20 rounded-2xl border border-line bg-card lg:sticky lg:top-[4.75rem] lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto xl:static xl:max-h-none xl:min-h-0 xl:rounded-none xl:border-y-0 xl:border-l-0"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line bg-card px-5 py-3 lg:sticky lg:top-0 lg:z-10 xl:px-6">
              <h2 id="essay-title" className="font-serif text-lg font-medium tracking-tight text-ink">
                Essay
              </h2>
              <span className="tabular font-mono text-xs text-muted">{words} words</span>
            </div>
            <details className="group border-b border-line px-5 py-3 xl:px-6">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-2 transition-colors duration-150 hover:text-ink [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 transition-[rotate] duration-150 group-open:rotate-90" aria-hidden="true" />
                Writing prompt
              </summary>
              <Prose text={hw.prompt} className="mt-3 text-sm" />
            </details>
            <div className="space-y-4 px-5 py-5 font-serif text-[1.0625rem] leading-[1.75] text-ink [overflow-wrap:anywhere] xl:px-6">
              {sub.text.split(/\n{2,}/).map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  {p}
                </p>
              ))}
            </div>
            {earlier.length ? (
              <div className="border-t border-line px-5 py-4 xl:px-6">
                <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Earlier work in this class</h3>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {earlier.map(({ h, s, sc }) => (
                    <li key={h.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link href={`/marking/${s.id}`} className="link min-w-0 truncate">
                        {h.title}
                      </Link>
                      <ScoreText points={sc.points} max={sc.max} size="sm" />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

        {/* Marking: scrolls on its own from 1280px, with the publish bar pinned to its foot */}
        <div
          id="marking"
          className="scroll-quiet flex min-w-0 flex-col gap-8 xl:min-h-0 xl:overflow-y-auto xl:px-5 xl:pt-5 xl:[&>:not([data-bar])]:w-full xl:[&>:not([data-bar])]:max-w-[52rem]"
        >
          {published && m ? <PublishedPanel m={m} hw={hw} first={first} /> : null}

          {consent && aiStatus === 'ready' && !(ai?.adopted?.length) && !published ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/35 bg-accent-soft px-4 py-3">
              <p className="flex items-center gap-2 text-sm text-ink">
                <Sparkles className="size-4 text-accent" aria-hidden="true" />
                AI suggestions are ready for this essay.
              </p>
              <Button size="sm" onClick={() => setAiOpen(true)}>
                Review suggestions
              </Button>
            </div>
          ) : null}

          <section id="rubric" aria-labelledby="rubric-title" className="scroll-mt-20">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <h2 id="rubric-title" className="font-serif text-xl font-medium tracking-tight text-ink">
                Rubric
              </h2>
              <p className="flex items-baseline gap-2.5 text-xs text-muted" aria-live="polite">
                <ScoreText points={score} max={max} size="lg" />
                <span>{left ? `${left} still to mark` : 'Every criterion marked'}</span>
              </p>
            </div>
            <TierGrid
              criteria={hw.criteria}
              value={draft.rubric}
              idPrefix="mk"
              onChange={(cid, pts) => update({ rubric: { ...latest.current.rubric, [cid]: pts } }, 250)}
              suggested={consent && aiStatus === 'ready' ? ai?.rubric : undefined}
            />
          </section>

          <section id="feedback" aria-labelledby="feedback-title" className="scroll-mt-20">
            <h2 id="feedback-title" className="font-serif text-xl font-medium tracking-tight text-ink">
              Feedback for {first}
            </h2>
            <p id="feedback-hint" className="mb-3 mt-1 text-sm text-muted">
              What went well, then what to do next. {first} sees it when you publish.
            </p>
            <AutoTextarea
              id="feedback-input"
              aria-labelledby="feedback-title"
              aria-describedby="feedback-hint"
              value={draft.feedback}
              onChange={(e) => update({ feedback: e.target.value })}
              rows={6}
              className="text-[0.9375rem]"
            />
          </section>

          <section id="correction" aria-labelledby="correction-title" className="scroll-mt-20">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="correction-title" className="font-serif text-xl font-medium tracking-tight text-ink">
                Corrected writing
              </h2>
              <Segmented
                size="sm"
                ariaLabel="Correction view"
                value={view}
                onValueChange={setView}
                options={[
                  { value: 'edit', label: 'Edit' },
                  { value: 'diff', label: 'Show changes', count: draft.correction.trim() ? changes : undefined },
                ]}
              />
            </div>
            <div className="mb-3 mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p id="correction-hint" className="text-sm text-muted">
                Optional. {first} sees it beside the essay with the changes marked.
              </p>
              {view === 'edit' ? (
                <Button size="sm" variant="ghost" onClick={startFromEssay}>
                  <CopyPlus aria-hidden="true" />
                  {draft.correction.trim() ? 'Reset to the essay' : 'Start from the essay'}
                </Button>
              ) : null}
            </div>
            {view === 'edit' ? (
              <AutoTextarea
                id="correction-input"
                aria-labelledby="correction-title"
                aria-describedby="correction-hint"
                value={draft.correction}
                onChange={(e) => update({ correction: e.target.value })}
                rows={6}
                placeholder="Start from the essay, then fix it in place."
                className="font-serif text-[1.0625rem] leading-[1.75]"
              />
            ) : (
              <div className="rounded-2xl border border-line bg-card px-5 py-4">
                <WordDiff from={sub.text} to={draft.correction} empty="No correction yet. Switch to Edit and start from the essay." />
              </div>
            )}
          </section>

          {/* Action bar: sticky at the bottom of the marking column */}
          <div
            data-bar
            className="bar-glass sticky bottom-[var(--bottom-inset)] z-20 -mx-4 border-t border-line px-4 py-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:mb-2 lg:rounded-2xl lg:border lg:px-4 xl:-mx-5 xl:mb-0 xl:mt-auto xl:rounded-none xl:border-x-0 xl:border-b-0 xl:px-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p aria-live="polite" className={cn('flex items-center gap-1.5 text-xs', dirty ? 'font-medium text-warning-fg' : 'text-muted')}>
                <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
                {statusText}
              </p>
              <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                {published ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!dirty}
                      onClick={() => {
                        latest.current = stored;
                        setDraft(stored);
                      }}
                    >
                      Discard changes
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      aria-disabled={!dirty || !ready}
                      aria-describedby={reason ? 'action-reason' : undefined}
                      className="aria-disabled:opacity-50 aria-disabled:active:scale-100"
                      onClick={() => {
                        if (!dirty) return;
                        if (!ready) return showMissing();
                        setNoteError(null);
                        setAmendOpen(true);
                      }}
                    >
                      <PenLine aria-hidden="true" />
                      Save amendment
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      size="sm"
                      aria-disabled={!ready}
                      aria-describedby={reason ? 'action-reason' : undefined}
                      className="aria-disabled:opacity-50 aria-disabled:active:scale-100"
                      onClick={() => publish(true)}
                    >
                      Publish and next
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      aria-disabled={!ready}
                      aria-describedby={reason ? 'action-reason' : undefined}
                      className="aria-disabled:opacity-50 aria-disabled:active:scale-100"
                      onClick={() => publish(false)}
                    >
                      <CheckCircle2 aria-hidden="true" />
                      Publish
                    </Button>
                  </>
                )}
              </div>
            </div>
            {reason ? (
              <p id="action-reason" className="mt-1.5 text-xs text-ink-2">
                {reason}
              </p>
            ) : null}
          </div>
        </div>
      </div>
      </div>

      {!wide ? (
        <Sheet
          open={queueOpen}
          onOpenChange={setQueueOpen}
          side="left"
          width="sm"
          title="Queue"
          description={`${plural(queue.counts.TO_MARK, 'submission')} to mark${scope ? ` in ${classes.find((c) => c.id === scope)?.name ?? 'this class'}` : ''}`}
        >
          {queuePane('sheet')}
        </Sheet>
      ) : null}

      <AiSheet
        open={aiOpen}
        onOpenChange={setAiOpen}
        ai={ai}
        consent={consent}
        firstName={first}
        hw={hw}
        essay={sub.text}
        current={draft}
        canUndo={(p) => undo[p] !== undefined}
        onRequest={() => mutate((x) => requestAi(x, sub.id))}
        onCancel={() => mutate((x) => setAiStatus(x, sub.id, 'cancelled'))}
        onAdopt={adopt}
        onUndo={undoAdopt}
      />

      {published && m ? (
        <Dialog
          open={amendOpen}
          onOpenChange={setAmendOpen}
          title="Save amendment"
          description={`${first} sees the updated mark with your note, as version ${m.version + 1}.`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setAmendOpen(false)}>
                Keep editing
              </Button>
              <Button variant="primary" onClick={saveAmendment}>
                Save amendment
              </Button>
            </>
          }
        >
          <AmendSummary hw={hw} before={stored} after={draft} />
          <Field
            label={`Note to ${first}`}
            hint="Required. Say what changed and why."
            error={noteError}
            className="mt-4"
          >
            {(p) => (
              <Textarea
                {...p}
                value={note}
                maxLength={500}
                rows={3}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (noteError && e.target.value.trim()) setNoteError(null);
                }}
              />
            )}
          </Field>
          <p className="tabular mt-1.5 text-right font-mono text-[0.6875rem] text-muted">{note.length} of 500</p>
        </Dialog>
      ) : null}

      <Dialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset marking?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Keep marking
            </Button>
            <Button variant="danger" onClick={reset}>
              Reset marking
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          This clears the rubric, feedback, correction and AI suggestions for {first}’s work.
          {published ? ` It also takes back the published mark: ${first} will no longer see feedback or a score.` : ''} You can’t undo
          this.
        </p>
      </Dialog>
    </div>
  );
}

/** Previous or next in the queue, for widths where the queue is behind its button */
function StepLink({ id, href, dir, name }: { id: string | null; href: string; dir: 'prev' | 'next'; name?: string }) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  const word = dir === 'prev' ? 'Previous' : 'Next';
  if (!id) {
    return (
      <Button size="icon-sm" disabled aria-label={word}>
        <Icon aria-hidden="true" />
      </Button>
    );
  }
  return (
    <Tooltip content={`${word}: ${name ?? 'student'}`}>
      <Button asChild size="icon-sm">
        <Link href={href} aria-label={`${word}: ${name ?? 'student'}`}>
          <Icon aria-hidden="true" />
        </Link>
      </Button>
    </Tooltip>
  );
}

function PublishedPanel({ m, hw, first }: { m: Marking; hw: Homework; first: string }) {
  const max = rubricMax(hw.criteria);
  return (
    <section aria-label="Published mark" className="rounded-2xl border border-success-line bg-success-bg/60 px-4 py-3.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink">
        <CheckCircle2 className="size-4 text-success-fg" aria-hidden="true" />
        <span className="font-medium">Published {fmtDateTime(m.publishedAt)}</span>
        <Dot />
        <span>
          Version {m.version}
          {m.amendedAt ? `, updated ${fmtDateTime(m.amendedAt)}` : ''}
        </span>
      </p>
      {m.amendNote ? (
        <p className="mt-1.5 text-sm text-ink-2">
          Note to {first}: “{m.amendNote}”
        </p>
      ) : null}
      <p className="mt-1.5 text-xs text-muted">Edit below to amend. {first} sees the change once you save it with a note.</p>
      {m.history.length ? (
        <details className="group mt-2.5">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
            <History className="size-3.5" aria-hidden="true" />
            Version history ({m.history.length})
            <ChevronRight className="size-3.5 transition-[rotate] duration-150 group-open:rotate-90" aria-hidden="true" />
          </summary>
          <ol className="mt-2 flex flex-col gap-2 border-l border-success-line pl-3">
            {[...m.history].reverse().map((v) => (
              <li key={v.version} className="text-xs text-ink-2">
                <span className="flex flex-wrap items-center gap-x-2">
                  <span className="font-medium text-ink">Version {v.version}</span>
                  <span>{fmtDateTime(v.at)}</span>
                  <ScoreText points={v.score} max={max} size="sm" />
                </span>
                {v.note ? <span className="mt-0.5 block text-muted">“{v.note}”</span> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}

function AmendSummary({ hw, before, after }: { hw: Homework; before: Draft; after: Draft }) {
  const max = rubricMax(hw.criteria);
  const a = rubricScore(hw.criteria, before.rubric);
  const b = rubricScore(hw.criteria, after.rubric);
  const lines: string[] = [];
  if (a !== b) lines.push(`Score: ${a} / ${max} → ${b} / ${max}`);
  for (const c of hw.criteria) {
    if (before.rubric[c.id] !== after.rubric[c.id]) lines.push(`${c.name}: ${before.rubric[c.id] ?? '–'} → ${after.rubric[c.id] ?? '–'} points`);
  }
  if (before.feedback !== after.feedback) lines.push('Feedback edited');
  if (before.correction !== after.correction) lines.push('Correction edited');
  return (
    <div>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">What changes</p>
      <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-sm text-ink">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}
