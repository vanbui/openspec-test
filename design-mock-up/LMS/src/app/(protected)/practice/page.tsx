'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Coffee, RotateCcw, Shuffle } from 'lucide-react';
import { Dot, EmptyState, Page, PageHeader, Section } from '@/components/kit/page';
import { classColor } from '@/components/kit/lms';
import { RoleOnly } from '@/components/kit/gates';
import { DeckStack } from '@/components/learn/practice-deck';
import { EVERY_SUBJECT, SESSION_MAX, dueEverywhere, dueIn, questionById, studentSubjects } from '@/components/learn/practice-data';
import { Button } from '@/components/ui/button';
import { Tag } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { classesOfStudent, isDue } from '@/lib/domain';
import { plural, relDays } from '@/lib/format';
import type { DB, Person, SubjectLevel } from '@/lib/types';

/*
  Practice landing: the one thing to do first (review what is due), then
  each subject as a deck to pick up.
*/

export default function PracticePage() {
  usePageTitle('Practice');
  return (
    <RoleOnly roles={['student']} enrolled>
      <Practice />
    </RoleOnly>
  );
}

const micro = 'font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted';

function Practice() {
  const db = useDB();
  const { me } = useSession();
  const subjects = studentSubjects(db, me.id);

  return (
    <Page>
      <PageHeader title="Practice" />
      {!subjects.length ? (
        <EmptyState icon={BookOpen} title="No subjects yet" body="Practice opens for the subjects of your classes." />
      ) : (
        <div className="flex flex-col gap-10 lg:gap-12">
          <DueNow db={db} me={me} subjects={subjects} />
          <Section
            index="01"
            title="Your decks"
            actions={
              <Link href="/progress/mastery" className="link inline-flex items-center gap-1 text-sm">
                See the topic map
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <ul className="grid gap-4 md:grid-cols-2 min-[87.5rem]:grid-cols-3">
              {subjects.map((s) => (
                <li key={s.id} className="min-w-0">
                  <SubjectDeck db={db} me={me} sl={s} />
                </li>
              ))}
            </ul>
          </Section>
          <Section index="02" title="How it works">
            <ol className="grid gap-x-10 gap-y-3 text-sm text-ink-2 md:grid-cols-3">
              {[
                'Miss a question in a test and it lands in your deck.',
                'Get it right and it comes back in 7 days, then 14, then 30.',
                'Miss it again and it comes back the same day.',
              ].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span aria-hidden="true" className="tabular mt-0.5 font-mono text-[0.6875rem] text-muted">
                    {i + 1}
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      )}
    </Page>
  );
}

/* ---------- The lead: everything due, as one deck ---------- */

function DueNow({ db, me, subjects }: { db: DB; me: Person; subjects: (SubjectLevel & { past: boolean })[] }) {
  const due = dueEverywhere(db, me.id);
  const bySubject = subjects.map((s) => ({ s, n: dueIn(db, me.id, s.id).length })).filter((x) => x.n);

  if (!due.length) {
    const upcoming = db.practice
      .filter((p) => p.studentId === me.id && p.nextReviewAt && !isDue(p))
      .map((p) => p.nextReviewAt!)
      .sort()[0];
    return (
      <section aria-labelledby="due-title" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-dashed border-line-strong p-6 sm:p-8">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-card text-muted">
          <Coffee className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="due-title" className="font-serif text-2xl font-medium tracking-tight text-ink">
            Nothing due right now
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">{upcoming ? `The next card comes back ${relDays(upcoming)}.` : 'Pick up a deck to get started.'}</p>
        </div>
      </section>
    );
  }

  const first = questionById(db, due[0].questionId);
  const firstSubject = first ? subjects.find((s) => s.id === first.subjectLevelId) : undefined;
  const firstTopic = first ? db.topics.find((t) => t.id === first.topicIds[0]) : undefined;
  // One subject with cards due is that subject's own deck; more than one is the deck of everything
  const href = `/practice/${bySubject.length === 1 ? bySubject[0].s.id : EVERY_SUBJECT}?review=due`;
  const layer = 'absolute inset-0 rounded-2xl border border-line-strong bg-card transition-[rotate,translate] duration-[250ms] ease-[var(--ease-out)]';

  return (
    <section aria-labelledby="due-title" className="group rounded-2xl border border-line bg-card">
      <div className="grid gap-x-8 gap-y-8 p-6 sm:p-8 md:grid-cols-2 md:items-center xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] xl:gap-x-12 xl:p-10">
        <div className="min-w-0">
          <p className={micro}>Due now</p>
          <h2 id="due-title" className="mt-2 font-serif text-[2.5rem] font-medium leading-none tracking-tight text-ink xl:text-[3.25rem]">
            <span className="tabular">{due.length}</span> {due.length === 1 ? 'question' : 'questions'}
          </h2>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
            {bySubject.map(({ s, n }, i) => (
              <React.Fragment key={s.id}>
                {i ? <Dot /> : null}
                <span>
                  {s.subject} <span className="tabular font-mono text-[0.8125rem] text-ink">{n}</span>
                </span>
              </React.Fragment>
            ))}
            {due.length > SESSION_MAX ? (
              <>
                <Dot />
                <span>{SESSION_MAX} cards at a time</span>
              </>
            ) : null}
          </p>
          <Button asChild variant="primary" size="lg" className="mt-6 h-11 px-6 max-sm:w-full">
            <Link href={href}>
              <RotateCcw aria-hidden="true" />
              Review {Math.min(due.length, SESSION_MAX)} due
            </Link>
          </Button>
        </div>

        {/* The deck itself, first card up */}
        {first ? (
          <div className="relative mb-3 mr-3 min-w-0 md:mb-0">
            {due.length >= 3 ? (
              <span aria-hidden="true" className={cn(layer, 'translate-x-3 translate-y-2 rotate-[3deg] group-hover:translate-x-4 group-hover:rotate-[4.5deg]')} />
            ) : null}
            {due.length >= 2 ? (
              <span aria-hidden="true" className={cn(layer, 'translate-x-1.5 translate-y-1 rotate-[1.5deg] group-hover:translate-x-2 group-hover:rotate-[2.25deg]')} />
            ) : null}
            <div className="relative rounded-2xl border border-line-strong bg-card p-5 transition-[rotate] duration-[250ms] ease-[var(--ease-out)] group-hover:-rotate-[0.5deg] sm:p-6">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted">
                <span>Up first</span>
                {firstSubject ? (
                  <>
                    <Dot />
                    <span>{firstSubject.subject}</span>
                  </>
                ) : null}
                {firstTopic ? <span className="rounded-full border border-line-strong px-2 py-0.5 font-sans text-[0.6875rem] text-ink-2">{firstTopic.title}</span> : null}
              </p>
              <p className="mt-3 line-clamp-3 text-[1.0625rem] font-medium leading-snug text-ink">{first.body}</p>
              <p aria-hidden="true" className="mt-5 flex gap-1.5">
                {first.options.slice(0, 4).map((_, i) => (
                  <span key={i} className="h-2 flex-1 rounded-full bg-inset" />
                ))}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ---------- One subject as a deck ---------- */

function SubjectDeck({ db, me, sl }: { db: DB; me: Person; sl: SubjectLevel & { past: boolean } }) {
  const due = dueIn(db, me.id, sl.id);
  const dueIds = new Set(due.map((p) => p.questionId));
  const questions = db.questions.filter((q) => q.subjectLevelId === sl.id);
  const topics = db.topics
    .filter((t) => t.subjectLevelId === sl.id)
    .map((t) => {
      const qs = questions.filter((q) => q.topicIds.includes(t.id));
      return { t, has: qs.length > 0, due: qs.filter((q) => dueIds.has(q.id)).length };
    })
    .filter((x) => x.has);
  const hue = classesOfStudent(db, me.id).find((c) => c.subjectLevelId === sl.id)?.hue;
  const headingId = `deck-${sl.id}`;

  return (
    <article aria-labelledby={headingId} className="group flex h-full flex-col rounded-2xl border border-line bg-card p-5 sm:p-6">
      <div className="flex items-start gap-6">
        <DeckStack cards={due.length} tint={hue != null ? classColor(hue) : undefined} className="h-[5.5rem] w-16">
          <span className="m-auto text-center">
            <span className={cn('tabular block font-mono text-2xl font-medium leading-none', due.length ? 'text-ink' : 'text-muted')}>{due.length}</span>
            <span className={cn('mt-1 block font-mono text-[0.625rem] uppercase tracking-[0.08em]', due.length ? 'text-ink-2' : 'text-muted')}>due</span>
          </span>
        </DeckStack>
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="font-serif text-xl font-medium leading-tight tracking-tight text-ink">
            {sl.subject}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted">
            <span>{sl.level}</span>
            <Dot />
            <span className="tabular">{plural(questions.length, 'card')}</span>
            {sl.past ? <Tag>Past term</Tag> : null}
          </p>
          <p className="sr-only">{due.length ? `${plural(due.length, 'question')} due now` : 'Nothing due'}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {due.length ? (
          <Button asChild variant="primary" className="flex-1 px-3.5 max-sm:h-11">
            <Link href={`/practice/${sl.id}?review=due`}>
              <RotateCcw aria-hidden="true" />
              Review {due.length} due
              <span className="sr-only"> in {sl.subject}</span>
            </Link>
          </Button>
        ) : null}
        {questions.length ? (
          <Button asChild variant="outline" className={cn('px-3.5 max-sm:h-11 max-sm:flex-1', due.length > 0 && 'flex-1')}>
            <Link href={`/practice/${sl.id}?review=all`}>
              <Shuffle aria-hidden="true" />
              Mixed practice
              <span className="sr-only"> in {sl.subject}</span>
            </Link>
          </Button>
        ) : (
          <p className="text-sm text-muted">No practice questions yet</p>
        )}
      </div>

      {topics.length ? (
        <div className="mt-auto pt-6">
          <p className={cn(micro, 'border-t border-line pt-4')}>Or one topic</p>
          <ul aria-label={`${sl.subject} topics`} className="mt-2.5 flex flex-wrap gap-1.5 pointer-coarse:gap-y-3">
            {topics.map(({ t, due: n }) => (
              <li key={t.id}>
                <Link
                  href={`/practice/${sl.id}?topic=${t.id}`}
                  className='relative inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[0.8125rem] text-ink-2 transition-[border-color,color,scale] duration-150 ease-[var(--ease-out)] hover:border-accent hover:text-accent active:scale-95 pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0 pointer-coarse:after:content-[""]'
                >
                  {t.title}
                  {n ? (
                    <span className="tabular rounded-full bg-warning-bg px-1.5 font-mono text-[0.6875rem] leading-4 text-warning-fg">
                      {n}
                      <span className="sr-only"> due</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
