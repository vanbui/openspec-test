'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlarmClock, ArrowRight, ChevronRight, Circle } from 'lucide-react';
import { Card, Dot, EmptyState, Facts, Page, PageHeader, Section } from '@/components/kit/page';
import { NextStep, RailBlock, RecordLayout } from '@/components/kit/record';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { BadgeOf, ClassDot, Meter, Prose, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import {
  classById,
  markingBadge,
  markingState,
  personById,
  submissionOf,
  writingScore,
  type Badge,
} from '@/lib/domain';
import { fmtDateTime, plural, TODAY } from '@/lib/format';
import { rubricMax } from '@/lib/scoring';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Homework, Person, Submission } from '@/lib/types';
import { lateText, relDue, relTime } from '@/components/teach/data';

export default function ClassHomeworkPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <HomeworkOverview />
    </RoleOnly>
  );
}

type RosterState = 'TO_MARK' | 'READY' | 'OVERDUE' | 'NOT_YET' | 'PUBLISHED';
const order: RosterState[] = ['TO_MARK', 'READY', 'OVERDUE', 'NOT_YET', 'PUBLISHED'];

const notSubmitted: Badge = { label: 'Not submitted', tone: 'warning', icon: AlarmClock };
const notYet: Badge = { label: 'Not submitted yet', tone: 'neutral', icon: Circle };

function HomeworkOverview() {
  const { id, hid } = useParams<{ id: string; hid: string }>();
  const db = useDB();
  const { me } = useSession();
  const c = classById(db, id);
  const hw = db.homework.find((h) => h.id === hid && h.classId === id);
  usePageTitle(hw ? hw.title : 'Homework');
  if (!c || !hw || !c.tutorIds.includes(me.id)) {
    return <RecordNotFound noun="homework" back="/classes" backLabel="Back to classes" />;
  }

  const pastDue = new Date(hw.due).getTime() < TODAY.getTime();
  const max = rubricMax(hw.criteria);
  const roster = c.studentIds
    .map((sid) => personById(db, sid))
    .filter((p): p is Person => !!p)
    .map((p) => {
      const raw = submissionOf(db, hw.id, p.id);
      // Drafts are the student's own: to a tutor they read as not submitted
      const sub = raw?.status === 'SUBMITTED' ? raw : undefined;
      const ms = sub ? markingState(sub) : null;
      const state: RosterState = ms ?? (pastDue ? 'OVERDUE' : 'NOT_YET');
      return { p, sub, state, score: sub ? writingScore(db, sub) : null };
    })
    .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.p.name.localeCompare(b.p.name));

  const total = roster.length;
  const submitted = roster.filter((r) => r.sub).length;
  const marked = roster.filter((r) => r.state === 'READY' || r.state === 'PUBLISHED').length;
  const published = roster.filter((r) => r.state === 'PUBLISHED').length;
  const overdue = roster.filter((r) => r.state === 'OVERDUE').length;
  const toMark = roster
    .filter((r) => r.state === 'TO_MARK')
    .sort((a, b) => (a.sub!.submittedAt ?? '').localeCompare(b.sub!.submittedAt ?? ''));
  const ready = roster.filter((r) => r.state === 'READY');
  const markingHref = `/marking?class=${c.id}&homework=${hw.id}`;

  const next = toMark[0] ?? ready[0];
  const nextStep = next ? (
    <NextStep
      title={toMark.length ? `${plural(toMark.length, 'essay')} to mark` : `${plural(ready.length, 'essay')} ready to publish`}
      body={toMark.length ? `Oldest first: ${toMark[0].p.name}.` : 'Marking is saved. Check it and publish.'}
    >
      <Button asChild variant="primary">
        <Link href={`/marking/${next.sub!.id}?class=${c.id}`}>
          {toMark.length ? 'Mark next' : 'Review next'}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </NextStep>
  ) : (
    <NextStep
      tone="quiet"
      title={submitted ? 'Everything submitted is published' : 'Nothing submitted yet'}
      body={
        overdue
          ? `${plural(overdue, 'student')} ${overdue === 1 ? 'has' : 'have'} not submitted and the due date has passed.`
          : submitted
            ? 'New submissions appear here as students hand them in.'
            : `Due ${fmtDateTime(hw.due)}.`
      }
    />
  );

  const progress = (
    <div className="flex flex-col gap-4">
      <ProgressLine label="Submitted" value={submitted} max={total} />
      <ProgressLine label="Marked" value={marked} max={submitted} of="submitted" />
      <ProgressLine label="Published" value={published} max={submitted} of="submitted" tone="success" />
      {overdue ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-warning-fg">
          <AlarmClock className="size-3.5" aria-hidden="true" />
          {overdue} not submitted after the due date
        </p>
      ) : null}
    </div>
  );

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Classes', href: '/classes' },
          { label: c.name, href: `/classes/${c.id}` },
          { label: hw.title },
        ]}
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            <ClassDot hue={c.hue} />
            {c.name} · Writing homework · {hw.writingType}
          </span>
        }
        title={hw.title}
        meta={
          <>
            <span>Opens {fmtDateTime(hw.opens)}</span>
            <Dot />
            <span className={pastDue ? undefined : 'font-medium text-ink-2'}>
              Due {fmtDateTime(hw.due)} ({relDue(hw.due)})
            </span>
            <Dot />
            <span>Closes {fmtDateTime(hw.closes)}</span>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={markingHref}>Open in marking</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/classes/${c.id}/gradebook?column=${hw.id}`}>In the gradebook</Link>
            </Button>
          </>
        }
      />

      <RecordLayout
        railTop={
          <div className="grid gap-4 md:grid-cols-2">
            {nextStep}
            <Card className="p-4">{progress}</Card>
          </div>
        }
        rail={
          <>
            {nextStep}
            <RailBlock title="Progress">{progress}</RailBlock>
            <RailBlock title="Facts">
              <Facts
                columns={1}
                items={[
                  { label: 'Rubric', value: `${plural(hw.criteria.length, 'criterion', 'criteria')}, ${max} points` },
                  { label: 'Length', value: hw.words ? `${hw.words[0]}–${hw.words[1]} words` : 'No guide' },
                  { label: 'Class', value: `${c.name}, ${plural(total, 'student')}` },
                ]}
              />
            </RailBlock>
          </>
        }
      >
        <Section index="01" title="Students" description="Needs you first: to mark, ready to publish, then anyone still to submit.">
          {roster.length ? (
            <Card>
              <ul>
                {roster.map((r) => (
                  <RosterRow key={r.p.id} p={r.p} sub={r.sub} state={r.state} score={r.score} hw={hw} classId={c.id} />
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState title="No students in this class yet" />
          )}
        </Section>

        <Section index="02" title="Task">
          <div className="flex flex-col gap-3">
            <details className="group rounded-2xl border border-line bg-card" open>
              <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 text-muted transition-[rotate] duration-150 group-open:rotate-90" aria-hidden="true" />
                Prompt
              </summary>
              <div className="border-t border-line px-5 py-4">
                <Prose text={hw.prompt} />
              </div>
            </details>
            <details className="group rounded-2xl border border-line bg-card">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 text-muted transition-[rotate] duration-150 group-open:rotate-90" aria-hidden="true" />
                Rubric
                <span className="ml-auto font-mono text-xs font-normal text-muted">{max} points</span>
              </summary>
              <ul className="border-t border-line">
                {hw.criteria.map((cr) => (
                  <li key={cr.id} className="border-b border-line px-5 py-4 last:border-0">
                    <p className="text-sm font-medium text-ink">{cr.name}</p>
                    <p className="text-xs text-muted">{cr.description}</p>
                    <ol className="mt-2.5 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))]">
                      {[...cr.tiers]
                        .sort((a, b) => a.points - b.points)
                        .map((t) => (
                          <li key={t.points} className="rounded-xl border border-line bg-paper px-3 py-2">
                            <span className="tabular font-mono text-sm font-medium text-ink">{t.points}</span>{' '}
                            <span className="text-[0.6875rem] text-muted">{t.points === 1 ? 'point' : 'points'}</span>
                            <span className="mt-0.5 block text-xs text-ink-2">{t.description}</span>
                          </li>
                        ))}
                    </ol>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </Section>
      </RecordLayout>
    </Page>
  );
}

function ProgressLine({
  label,
  value,
  max,
  of,
  tone = 'accent',
}: {
  label: string;
  value: number;
  max: number;
  of?: string;
  tone?: 'accent' | 'success';
}) {
  return (
    <div>
      <p className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="tabular font-mono text-xs text-muted">
          <span className="text-ink">{value}</span> of {max}
          {of ? ` ${of}` : ''}
        </span>
      </p>
      <Meter value={value} max={max} label={`${label}: ${value} of ${max}${of ? ` ${of}` : ''}`} tone={tone} />
    </div>
  );
}

function RosterRow({
  p,
  sub,
  state,
  score,
  hw,
  classId,
}: {
  p: Person;
  sub?: Submission;
  state: RosterState;
  score: { points: number; max: number } | null;
  hw: Homework;
  classId: string;
}) {
  const b: Badge =
    state === 'OVERDUE' ? notSubmitted : state === 'NOT_YET' ? notYet : markingBadge[state];
  const late = sub?.submittedAt ? lateText(sub.submittedAt, hw.due) : null;
  const href = sub ? `/marking/${sub.id}?class=${classId}` : `/students/${p.id}`;
  return (
    <li className="border-b border-line last:border-0">
      <Link href={href} className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5">
        <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-paper font-mono text-[0.6875rem] text-ink-2" aria-hidden="true">
          {p.initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink group-hover:text-accent">{p.name}</span>
          <span className="mt-0.5 block text-xs text-muted">
            {sub?.submittedAt ? (
              <>
                Submitted {relTime(sub.submittedAt)}
                {late ? <span className="font-medium text-warning-fg"> · {late}</span> : null}
              </>
            ) : (
              `Due ${relDue(hw.due)}`
            )}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
            <BadgeOf b={b} />
            {score ? <ScoreText points={score.points} max={score.max} size="sm" /> : null}
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-2 sm:flex">
          <BadgeOf b={b} />
          {score ? <ScoreText points={score.points} max={score.max} className="min-w-12 text-right" /> : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
      </Link>
    </li>
  );
}
