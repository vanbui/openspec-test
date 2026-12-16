'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Coffee, RotateCcw, Shuffle, Target } from 'lucide-react';
import { Card, Dot, EmptyState, Page, PageHeader } from '@/components/kit/page';
import { MasteryBadge, QuestionView } from '@/components/kit/lms';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { DeckEdges, DeckMarks, MarkKey, PassageFold } from '@/components/learn/practice-deck';
import deck from '@/components/learn/practice-deck.module.css';
import {
  EVERY_SUBJECT,
  buildQueue,
  comesBackGroups,
  comesBackText,
  dueEverywhere,
  dueIn,
  questionById,
  studentSubjects,
  type PracticeMode,
} from '@/components/learn/practice-data';
import { FocusBar, useShellMode } from '@/components/shell/mode';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { answerPractice } from '@/lib/actions';
import { mastery } from '@/lib/domain';
import { plural } from '@/lib/format';
import { outcomeOf } from '@/lib/scoring';
import { mutate, useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { DB, Person, Topic } from '@/lib/types';

/*
  A practice session is a deck of cards, worked through with the app frame
  out of the way: one card on the table, the rest stacked behind it, a mark
  in the bar for each card. A card answers on the spot, then leaves.

  /practice/[subjectId]?review=due|all, ?topic=<id>; subjectId "all" is a
  deck of everything due in every subject.
*/

export default function PracticeSessionPage() {
  return (
    <RoleOnly roles={['student']} enrolled>
      <React.Suspense fallback={null}>
        <PracticeRoute />
      </React.Suspense>
    </RoleOnly>
  );
}

/** What a deck is drawn from: one subject, or every subject at once */
type Scope = { id: string; name: string };

function PracticeRoute() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const sp = useSearchParams();
  const db = useDB();
  const { me } = useSession();
  const review = sp.get('review');
  const topicId = sp.get('topic');
  const subjects = studentSubjects(db, me.id);
  const everything = subjectId === EVERY_SUBJECT && subjects.length > 0;
  const sl = subjects.find((s) => s.id === subjectId);
  const topic = sl && topicId ? db.topics.find((t) => t.id === topicId && t.subjectLevelId === subjectId) : undefined;
  // Without ?review, start with what's due; decided once so answering can't switch the set mid-session
  const [fallback] = React.useState<PracticeMode>(() => (sl && dueIn(db, me.id, sl.id).length ? 'due' : 'all'));
  usePageTitle(everything ? 'Practice: everything due' : sl ? `Practice: ${topic ? topic.title : sl.name}` : 'Practice');
  if (!everything && (!sl || (topicId && !topic))) {
    return <RecordNotFound noun="practice set" back="/practice" backLabel="Back to practice" />;
  }
  const scope: Scope = everything || !sl ? { id: EVERY_SUBJECT, name: 'All subjects' } : { id: sl.id, name: sl.name };
  const mode: PracticeMode = everything ? 'due' : topic ? 'topic' : review === 'all' ? 'all' : review === 'due' ? 'due' : fallback;
  return <Restartable key={`${scope.id}-${mode}-${topic?.id ?? ''}`} db={db} me={me} scope={scope} mode={mode} topic={topic} />;
}

/** A new run of the same set (for example "Review due" again) starts a fresh session in place */
function Restartable(props: { db: DB; me: Person; scope: Scope; mode: PracticeMode; topic?: Topic }) {
  const [run, setRun] = React.useState(0);
  return <PracticeSession key={run} {...props} onRestart={() => setRun((r) => r + 1)} />;
}

type Result = { qid: string; correct: boolean; days: number };

const modeTitle = (mode: PracticeMode, topic?: Topic) => (mode === 'topic' && topic ? topic.title : mode === 'due' ? 'Review due questions' : 'Mixed practice');

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const LETTERS = 'ABCDEFGHIJ';

function PracticeSession({
  db,
  me,
  scope,
  mode,
  topic,
  onRestart,
}: {
  db: DB;
  me: Person;
  scope: Scope;
  mode: PracticeMode;
  topic?: Topic;
  onRestart: () => void;
}) {
  // The session's questions are fixed when it starts, so answering doesn't reshuffle them
  const [queue] = React.useState(() => buildQueue(db, me.id, scope.id, mode, topic?.id));
  const [i, setI] = React.useState(0);
  const [chosen, setChosen] = React.useState<number[]>([]);
  const [phase, setPhase] = React.useState<'answer' | 'reveal' | 'done'>('answer');
  const [results, setResults] = React.useState<Result[]>([]);
  const [hint, setHint] = React.useState('');
  // While a checked card is on its way out: put away (right) or to the back of the deck (not quite)
  const [leaving, setLeaving] = React.useState<'away' | 'back' | null>(null);
  const area = React.useRef<HTMLDivElement>(null);
  const questionTop = React.useRef<HTMLHeadingElement>(null);
  const nextBtn = React.useRef<HTMLButtonElement>(null);
  const primary = React.useRef<() => void>(() => {});
  const pick = React.useRef<(n: number) => boolean>(() => false);
  const timer = React.useRef<number | undefined>(undefined);

  // The frame steps back for as long as there is a deck on the table
  useShellMode(queue.length ? 'focus' : null);

  const q = queue[i] ? questionById(db, queue[i]) : undefined;
  const passage = q?.passageId ? db.passages.find((p) => p.id === q.passageId) : undefined;
  const result = phase === 'reveal' ? results[results.length - 1] : undefined;
  const idPrefix = `practice-${i}`;

  const check = () => {
    if (!q || leaving) return;
    if (!chosen.length) {
      setHint('Choose an answer first.');
      return;
    }
    const correct = outcomeOf(q, chosen) === 'RIGHT';
    let days = 0;
    mutate((d) => {
      days = answerPractice(d, me.id, q.id, correct);
    });
    setResults((r) => [...r, { qid: q.id, correct, days }]);
    setHint('');
    setPhase('reveal');
  };

  const advance = () => {
    setLeaving(null);
    if (i + 1 < queue.length) {
      setI(i + 1);
      setChosen([]);
      setPhase('answer');
    } else {
      setPhase('done');
    }
  };

  const next = () => {
    if (leaving) return;
    if (reducedMotion()) return advance();
    setLeaving(results[results.length - 1]?.correct ? 'away' : 'back');
    timer.current = window.setTimeout(advance, 220);
  };
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Choose option n from the keyboard (A is 0); the option takes focus so arrows and Space carry on from it */
  const choose = (n: number) => {
    if (!q || phase !== 'answer' || leaving || n >= q.options.length) return false;
    const multi = q.mode === 'MULTIPLE';
    setChosen((prev) => (multi ? (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort((a, b) => a - b)) : [n]));
    if (hint) setHint('');
    area.current?.querySelector<HTMLInputElement>(`input[name="${idPrefix}-${q.id}"][value="${n}"]`)?.focus();
    return true;
  };

  React.useEffect(() => {
    primary.current = phase === 'answer' ? check : phase === 'reveal' ? next : () => {};
    pick.current = choose;
  });

  // Focus follows the step: the Next button after checking, the card when it changes
  React.useEffect(() => {
    if (phase === 'reveal') nextBtn.current?.focus();
  }, [phase]);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (phase === 'answer') questionTop.current?.focus();
  }, [i, phase]);

  /*
    Enter checks the answer, then moves on (buttons and links keep their own
    Enter). A to J, or 1 to 9, choose an option. Never from a text field and
    never with Ctrl, Cmd or Alt held.
  */
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target instanceof HTMLElement ? e.target : document.body;
      if (t.closest('textarea, select, [role="menu"], [role="dialog"], [role="listbox"], [contenteditable="true"]')) return;
      if (t instanceof HTMLInputElement && t.type !== 'radio' && t.type !== 'checkbox') return;
      if (t !== document.body && !area.current?.contains(t)) return;
      if (e.key === 'Enter') {
        if (e.shiftKey || t.closest('button, a')) return;
        e.preventDefault();
        primary.current();
        return;
      }
      if (e.repeat || e.key.length !== 1) return;
      const k = e.key.toLowerCase();
      const n = k >= 'a' && k <= 'j' ? k.charCodeAt(0) - 97 : k >= '1' && k <= '9' ? Number(k) - 1 : -1;
      if (n >= 0 && pick.current(n)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const title = modeTitle(mode, topic);

  if (!queue.length) {
    return (
      <Page width="read">
        <PageHeader
          crumbs={[{ label: 'Practice', href: '/practice' }, { label: `${scope.name}: ${title}` }]}
          eyebrow={topic ? `${scope.name} · ${topic.code}` : scope.name}
          title={title}
        />
        {mode === 'due' ? (
          <EmptyState
            icon={Coffee}
            title={scope.id === EVERY_SUBJECT ? 'Nothing due' : `Nothing due in ${scope.name}`}
            body="You’re up to date. Questions come back here when they’re due for another look."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {scope.id !== EVERY_SUBJECT ? (
                  <Button asChild variant="primary">
                    <Link href={`/practice/${scope.id}?review=all`}>
                      <Shuffle aria-hidden="true" />
                      Mixed practice
                    </Link>
                  </Button>
                ) : null}
                <Button asChild variant="outline">
                  <Link href="/practice">Back to practice</Link>
                </Button>
              </div>
            }
          />
        ) : (
          <EmptyState
            icon={Target}
            title="No questions here yet"
            body={
              mode === 'topic'
                ? 'Practice questions for this topic haven’t been added yet. Try another topic.'
                : 'Practice questions for this subject haven’t been added yet.'
            }
            action={
              <Button asChild variant="outline">
                <Link href="/practice">Choose another topic</Link>
              </Button>
            }
          />
        )}
      </Page>
    );
  }

  const done = phase === 'done' || !q;
  const left = queue.length - i - 1;
  const lastLetter = q ? LETTERS[Math.min(q.options.length, LETTERS.length) - 1] : 'D';
  const qSubject = q && scope.id === EVERY_SUBJECT ? db.subjectLevels.find((s) => s.id === q.subjectLevelId) : undefined;

  return (
    <div ref={area}>
      <FocusBar
        leave={{ label: done ? 'Back to practice' : 'End practice', href: '/practice' }}
        title={title}
        meta={topic ? `${scope.name} · ${topic.code}` : scope.name}
      >
        <span aria-hidden="true" className="tabular font-mono text-xs text-ink-2 max-sm:hidden">
          {done ? queue.length : i + 1} / {queue.length}
        </span>
        <DeckMarks total={queue.length} results={results.map((r) => r.correct)} current={done ? undefined : i} className="max-w-[9.5rem] justify-end sm:max-w-none" />
      </FocusBar>

      <div className="mx-auto w-full overflow-x-clip px-4 pb-20 pt-6 sm:px-6 lg:px-10 lg:pt-[max(2.5rem,9vh)]">
        <h1 className="sr-only">
          {title}: {scope.name}
        </h1>

        {done ? (
          <Finished db={db} me={me} scope={scope} results={results} mode={mode} onRestart={onRestart} />
        ) : (
          <div className={cn('mx-auto grid gap-x-10 gap-y-5', passage ? 'max-w-[78rem] lg:grid-cols-2 lg:items-start' : 'max-w-[42rem]')}>
            {passage ? <PassageFold key={passage.id} passage={passage} /> : null}

            <div className="min-w-0">
              <div className="relative">
                <DeckEdges left={left} />
                <article
                  key={q.id}
                  aria-labelledby={`${idPrefix}-card`}
                  className={cn(
                    'relative overflow-hidden rounded-2xl border bg-card transition-[border-color] duration-150',
                    leaving === 'away' ? deck.cardAway : leaving === 'back' ? deck.cardBack : deck.cardIn,
                    result ? (result.correct ? 'border-success-line' : 'border-warning-line') : 'border-line-strong',
                  )}
                >
                  <header className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-5 pt-5 sm:px-7 sm:pt-6">
                    <h2 ref={questionTop} id={`${idPrefix}-card`} tabIndex={-1} className="tabular font-mono text-xs text-muted focus:outline-none">
                      Card {i + 1} of {queue.length}
                    </h2>
                    {qSubject ? (
                      <>
                        <Dot />
                        <span className="font-mono text-xs text-muted">{qSubject.name}</span>
                      </>
                    ) : null}
                    {q.topicIds.map((tid) => {
                      const tp = db.topics.find((t) => t.id === tid);
                      return tp ? (
                        <span key={tid} className="rounded-full border border-line-strong px-2 py-0.5 text-[0.6875rem] text-ink-2">
                          {tp.title}
                        </span>
                      ) : null;
                    })}
                  </header>

                  <div className="px-5 pb-5 pt-3 sm:px-7 sm:pb-6">
                    <QuestionView
                      q={q}
                      chosen={chosen}
                      onChange={(v) => {
                        setChosen(v);
                        if (hint) setHint('');
                      }}
                      reveal={phase === 'reveal'}
                      idPrefix={idPrefix}
                    />
                  </div>

                  {/* The foot of the card: how to answer, then the answer itself */}
                  <footer
                    className={cn(
                      'flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7',
                      result ? (result.correct ? 'border-success-line bg-success-bg' : 'border-warning-line bg-warning-bg') : 'border-line',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div role="status" aria-live="polite" className="empty:hidden">
                        {result ? (
                          <p className={cn(deck.answerIn, 'flex items-start gap-2.5 text-sm')}>
                            {result.correct ? (
                              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-fg" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="mt-0.5 size-4 shrink-0 text-warning-fg" aria-hidden="true" />
                            )}
                            <span>
                              <span className={cn('font-semibold', result.correct ? 'text-success-fg' : 'text-warning-fg')}>
                                {result.correct ? 'Right.' : 'Not quite.'}
                              </span>{' '}
                              <span className="text-ink">{comesBackText(result.correct, result.days)}.</span>
                            </span>
                          </p>
                        ) : hint ? (
                          <p className="text-sm font-medium text-warning-fg">{hint}</p>
                        ) : null}
                      </div>
                      {!result && !hint ? (
                        <p className="hidden text-xs text-muted sm:pointer-fine:block">
                          <Key>A</Key>
                          <span aria-hidden="true"> – </span>
                          <span className="sr-only"> to </span>
                          <Key>{lastLetter}</Key> choose <Dot className="mx-1" /> <Key>Enter</Key> checks
                        </p>
                      ) : null}
                    </div>
                    {phase === 'answer' ? (
                      <Button variant="primary" size="lg" onClick={check} className="max-sm:h-11 max-sm:w-full">
                        Check
                      </Button>
                    ) : (
                      <Button ref={nextBtn} variant="primary" size="lg" onClick={next} className="max-sm:h-11 max-sm:w-full">
                        {i + 1 < queue.length ? 'Next card' : 'Finish'}
                        <ArrowRight aria-hidden="true" />
                      </Button>
                    )}
                  </footer>
                </article>
              </div>
              <p className="tabular mt-8 text-center font-mono text-xs text-muted">
                {left ? `${plural(left, 'card')} left in the deck` : 'Last card'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line-strong bg-paper px-1.5 py-0.5 font-mono text-[0.6875rem] text-ink-2">{children}</kbd>;
}

/* ---------- The end of the deck ---------- */

function Finished({
  db,
  me,
  scope,
  results,
  mode,
  onRestart,
}: {
  db: DB;
  me: Person;
  scope: Scope;
  results: Result[];
  mode: PracticeMode;
  onRestart: () => void;
}) {
  const right = results.filter((r) => r.correct).length;
  const byTopic = new Map<string, { right: number; total: number }>();
  for (const r of results) {
    for (const tid of questionById(db, r.qid)?.topicIds ?? []) {
      const t = byTopic.get(tid) ?? { right: 0, total: 0 };
      t.total += 1;
      if (r.correct) t.right += 1;
      byTopic.set(tid, t);
    }
  }
  const bands = mastery(db, me.id);
  const everywhere = dueEverywhere(db, me.id).length;
  const stillDue = scope.id === EVERY_SUBJECT ? everywhere : dueIn(db, me.id, scope.id).length;
  const groups = comesBackGroups(results);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => headingRef.current?.focus(), []);
  const micro = 'font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted';

  return (
    <Card as="section" aria-labelledby="practice-done" className={cn(deck.cardIn, 'mx-auto max-w-[46rem] p-6 sm:p-9')}>
      <p className={micro}>Deck done</p>
      <h2 ref={headingRef} id="practice-done" tabIndex={-1} className="mt-2 font-serif text-[2rem] font-medium leading-tight tracking-tight text-ink focus:outline-none sm:text-[2.5rem]">
        <span className="tabular">{right}</span> of <span className="tabular">{results.length}</span> right
      </h2>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <DeckMarks total={results.length} results={results.map((r) => r.correct)} size="lg" />
        <MarkKey right={right > 0} wrong={right < results.length} />
      </div>

      <h3 className={cn(micro, 'mt-9')}>When they come back</h3>
      <ol className="mt-3">
        {groups.map((g, n) => (
          <li key={g.days} className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 pb-5 last:pb-0">
            {n < groups.length - 1 ? <span aria-hidden="true" className="absolute bottom-0 left-[0.5625rem] top-6 w-px bg-line-strong" /> : null}
            <span aria-hidden="true" className="mt-0.5 grid size-5 place-items-center">
              {g.days > 0 ? (
                <span className="size-2.5 rounded-full bg-success-fg" />
              ) : (
                <span className="size-2 rotate-45 rounded-[2px] bg-warning-fg" />
              )}
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-medium text-ink">{g.label}</span>
                <span className="tabular font-mono text-xs text-muted">
                  {g.date ? `${g.date} · ` : ''}
                  {plural(g.items.length, 'card')}
                </span>
              </p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {g.items.map((r, k) => (
                  <li key={`${r.qid}-${k}`} className="truncate text-sm text-ink-2">
                    {questionById(db, r.qid)?.body}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>

      <h3 className={cn(micro, 'mt-8')}>Topics you touched</h3>
      <ul className="mt-2 flex flex-col">
        {[...byTopic.entries()].map(([tid, s]) => {
          const m = bands.find((b) => b.topic.id === tid);
          return (
            <li key={tid} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line py-2.5 last:border-0">
              <span className="min-w-0">
                <span className="text-sm text-ink">{m?.topic.title ?? tid}</span>
                <span className="tabular ml-2 font-mono text-xs text-muted">
                  {s.right} of {s.total}
                </span>
              </span>
              {m ? <MasteryBadge band={m.band} /> : null}
            </li>
          );
        })}
      </ul>

      <div className="mt-8 flex flex-wrap gap-2 [&>*]:max-sm:h-11 [&>*]:max-sm:flex-1">
        <Button asChild variant="primary" size="lg">
          <Link href="/practice">Back to practice</Link>
        </Button>
        {stillDue ? (
          mode === 'due' ? (
            <Button variant="outline" size="lg" onClick={onRestart}>
              <RotateCcw aria-hidden="true" />
              Review {stillDue} due
            </Button>
          ) : (
            <Button asChild variant="outline" size="lg">
              <Link href={`/practice/${scope.id}?review=due`}>
                <RotateCcw aria-hidden="true" />
                Review {stillDue} due
              </Link>
            </Button>
          )
        ) : everywhere ? (
          <Button asChild variant="outline" size="lg">
            <Link href={`/practice/${EVERY_SUBJECT}?review=due`}>
              <RotateCcw aria-hidden="true" />
              Review {everywhere} due elsewhere
            </Link>
          </Button>
        ) : null}
        <Button asChild variant="ghost" size="lg">
          <Link href="/progress/mastery">See your topics</Link>
        </Button>
      </div>
    </Card>
  );
}
