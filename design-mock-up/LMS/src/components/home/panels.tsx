'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Inbox, Megaphone, Target } from 'lucide-react';
import { Card } from '@/components/kit/page';
import { ClassDot, kindLabel, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import type { announcementsFor, practiceDue, WorkItem } from '@/lib/domain';
import { ago, daysFromToday } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Class, DB, Person } from '@/lib/types';
import { returnedText } from './week';

/*
  The row under the runway: what came back, practice, news. Three panels of
  one build, so they sit level and none of them shouts.
*/

function Panel({
  id,
  title,
  href,
  linkLabel,
  children,
  className,
}: {
  id: string;
  title: string;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card as="section" aria-labelledby={id} className={cn('flex min-w-0 flex-col', className)}>
      <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
        <h2 id={id} className="font-serif text-xl font-medium tracking-tight text-ink">
          {title}
        </h2>
        <Link href={href} className="link inline-block shrink-0 text-xs max-md:-my-3.5 max-md:py-3.5">
          {linkLabel}
        </Link>
      </div>
      {children}
    </Card>
  );
}

function Quiet({ icon: Icon, children }: { icon: typeof Inbox; children: React.ReactNode }) {
  return (
    <p className="flex flex-1 items-center gap-2.5 border-t border-line px-5 py-5 text-sm text-muted">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

/* ---------- Came back ---------- */

export function CameBackPanel({ items, classes }: { items: WorkItem[]; classes: Class[] }) {
  const hue = (id: string) => classes.find((c) => c.id === id)?.hue;
  const shown = items.slice(0, 4);
  return (
    <Panel id="back-title" title="Came back" href="/results" linkLabel="All results">
      {shown.length ? (
        <ul className="flex-1">
          {shown.map((w) => (
            <li key={w.key} className="border-t border-line">
              <Link href={w.href} className="group flex min-h-11 items-center gap-4 px-5 py-3.5 transition-colors duration-150 hover:bg-hover">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink transition-colors duration-150 group-hover:text-accent">
                    {w.title}
                    <span className="sr-only">, {kindLabel[w.kind]}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    {hue(w.classId) != null ? <ClassDot hue={hue(w.classId)!} className="size-1.5" /> : null}
                    {w.className}
                  </span>
                  <span className="block text-xs text-muted">{returnedText(w)}</span>
                </span>
                {w.score ? <ScoreText {...w.score} size="lg" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Quiet icon={Inbox}>Nothing new this week.</Quiet>
      )}
      {items.length > shown.length ? (
        <p className="border-t border-line px-5 py-3 text-xs text-muted">And {items.length - shown.length} more in Results.</p>
      ) : null}
    </Panel>
  );
}

/* ---------- Practice ---------- */

export function PracticePanel({ db, due, studentId }: { db: DB; due: ReturnType<typeof practiceDue>; studentId: string }) {
  const first = due[0] ? db.questions.find((q) => q.id === due[0].questionId) : undefined;
  // What comes back next, so the count has a tomorrow
  const coming = db.practice
    .filter((p) => p.studentId === studentId && p.nextReviewAt && daysFromToday(p.nextReviewAt) > 0)
    .map((p) => daysFromToday(p.nextReviewAt!))
    .sort((a, b) => a - b);
  const nextIn = coming[0];
  const nextCount = coming.filter((n) => n === nextIn).length;
  const comingText =
    nextIn == null ? null : `${nextCount} more ${nextCount === 1 ? 'comes' : 'come'} back ${nextIn === 1 ? 'tomorrow' : `in ${nextIn} days`}`;
  return (
    <Panel id="practice-title" title="Practice" href="/practice" linkLabel="All topics">
      <div className="flex flex-1 flex-col border-t border-line px-5 pb-5 pt-4">
        <div className="flex-1">
          {due.length ? (
            <p className="flex items-baseline gap-2.5 text-sm text-ink-2">
              <span className="tabular font-serif text-5xl font-medium leading-none tracking-tight text-ink">{due.length}</span>
              <span>
                {due.length === 1 ? 'question' : 'questions'} due
                <span className="block text-xs text-muted">About {Math.max(2, due.length)} minutes</span>
              </span>
            </p>
          ) : (
            <p className="flex items-center gap-2.5 text-sm text-muted">
              <Target className="size-4 shrink-0" aria-hidden="true" />
              Nothing to review today.
            </p>
          )}
          {comingText ? <p className="mt-3 text-xs text-muted">{comingText}</p> : null}
        </div>
        <Button asChild variant={due.length ? 'primary' : 'outline'} className="mt-5 w-full max-md:h-11">
          <Link href={first ? `/practice/${first.subjectLevelId}?review=due` : '/practice'}>
            {due.length ? 'Start review' : 'Choose a topic'}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </Panel>
  );
}

/* ---------- News ---------- */

export function NewsList({ items, me }: { items: ReturnType<typeof announcementsFor>; me: Person }) {
  return (
    <ul>
      {items.map((a) => {
        const unread = !a.readBy.includes(me.id);
        return (
          <li key={a.id} className="border-b border-line last:border-0">
            <Link href={`/announcements/${a.id}`} className="group flex min-h-11 gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover">
              <span className={unread ? 'pulse-dot mt-1.5' : 'mt-1.5 size-1.5 shrink-0'} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm transition-colors duration-150 group-hover:text-accent', unread ? 'font-medium text-ink' : 'text-ink-2')}>
                  {a.title}
                  {unread ? <span className="sr-only"> (unread)</span> : null}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {a.author} · {ago(a.start)}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NewsPanel({ items, me }: { items: ReturnType<typeof announcementsFor>; me: Person }) {
  return (
    <Panel id="news-title" title="News" href="/announcements" linkLabel="All announcements" className="md:max-xl:col-span-2">
      {items.length ? (
        <div className="flex-1 border-t border-line [&_a]:px-5">
          <NewsList items={items.slice(0, 3)} me={me} />
        </div>
      ) : (
        <Quiet icon={Megaphone}>No news this week.</Quiet>
      )}
    </Panel>
  );
}
