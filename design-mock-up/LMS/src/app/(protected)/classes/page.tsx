'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, ClipboardCheck, History, ListTodo, UserRound } from 'lucide-react';
import { Card, Dot, EmptyState, Page, PageHeader, Section } from '@/components/kit/page';
import { DotField } from '@/components/kit/dot-field';
import { JoinButton, placeText } from '@/components/kit/lms';
import { RoleOnly } from '@/components/kit/gates';
import { RollBadge } from '@/components/learn/shared';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import {
  classesOfStudent,
  classesOfTutor,
  isPast,
  liveOrNext,
  markingQueue,
  personById,
  rollState,
  sessionsOfClass,
  subjectLevelOf,
  workFor,
} from '@/lib/domain';
import { daysFromToday, fmtDate, fmtRange, fmtShort, fmtWeekdayShort, keyToIso, plural } from '@/lib/format';
import type { Class, DB, Person, Session } from '@/lib/types';
import { cn } from '@/lib/cn';

export default function ClassesPage() {
  usePageTitle('Classes');
  return (
    <RoleOnly roles={['student', 'tutor']}>
      <Classes />
    </RoleOnly>
  );
}

function Classes() {
  const db = useDB();
  const { me, isTutor } = useSession();
  return isTutor ? <TutorClasses db={db} me={me} /> : <StudentClasses db={db} me={me} />;
}

/** "Today, 9:00–10:30 am" · "Wed 9 Dec, 4:30–6:00 pm" */
function whenText(s: Session) {
  const n = daysFromToday(s.start);
  const day = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${fmtWeekdayShort(s.start)} ${fmtShort(s.start)}`;
  return `${day}, ${fmtRange(s.start, s.end)}`;
}

/* ---------- Student ---------- */

function StudentClasses({ db, me }: { db: DB; me: Person }) {
  const all = classesOfStudent(db, me.id);
  const current = all.filter((c) => !isPast(c));
  const past = all.filter((c) => isPast(c));
  const work = workFor(db, me.id);

  if (!all.length) {
    return (
      <Page>
        <PageHeader title="Classes" />
        <EmptyState
          icon={BookOpen}
          title="No classes yet"
          body="Your learning centre adds you to classes once your enrolment is approved. Each class will appear here with its times, tutor and work."
          texture={<DotField variant="quiet" />}
          className="py-16"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild variant="primary">
                <Link href="/profile">
                  <UserRound aria-hidden="true" />
                  Check your details
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard">Go home</Link>
              </Button>
            </div>
          }
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title="Classes"
        description="Your classes this term, with what’s on next and what’s waiting in each."
        meta={
          <>
            <span>{plural(current.length, 'current class', 'current classes')}</span>
            {past.length ? (
              <>
                <Dot />
                <span>{past.length} from a past term</span>
              </>
            ) : null}
          </>
        }
      />
      <div className="flex flex-col gap-10">
        {current.length ? (
          <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {current.map((c) => {
              const open = work.filter((w) => w.classId === c.id && w.open);
              return (
                <li key={c.id}>
                  <StudentClassCard db={db} c={c} open={open.length} overdue={open.filter((w) => w.overdue).length} />
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={BookOpen} title="No classes this term" body="Your past classes are listed below." />
        )}
        {past.length ? (
          <Section index="01" title="Past term" description="Finished classes stay here so you can look back at their work and recordings.">
            <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {past.map((c) => (
                <li key={c.id}>
                  <StudentClassCard db={db} c={c} open={0} overdue={0} />
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </Page>
  );
}

function CardShell({ c, children, live }: { c: Class; children: React.ReactNode; live?: boolean }) {
  return (
    <Card
      as="article"
      className={cn(
        'group relative flex h-full flex-col overflow-hidden transition-[border-color] duration-150 hover:border-accent',
        'has-[.card-link:focus-visible]:outline-2 has-[.card-link:focus-visible]:outline-offset-2 has-[.card-link:focus-visible]:outline-accent',
        live && 'border-success-line',
      )}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: `oklch(0.66 0.13 ${c.hue})` }} />
      {children}
    </Card>
  );
}

function CardTitle({ c }: { c: Class }) {
  return (
    <h2 className="font-serif text-xl font-medium leading-snug tracking-tight text-ink">
      <Link
        href={`/classes/${c.id}`}
        className="card-link transition-colors duration-150 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-hover:text-accent"
      >
        {c.name}
      </Link>
    </h2>
  );
}

function FactRows({ rows }: { rows: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-[0.8125rem]">
      {rows.map((r) => (
        <React.Fragment key={r.label}>
          <dt className="font-mono text-[0.6875rem] uppercase leading-5 tracking-[0.08em] text-muted">{r.label}</dt>
          <dd className="min-w-0 text-ink-2 [overflow-wrap:anywhere]">{r.value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

function StudentClassCard({ db, c, open, overdue }: { db: DB; c: Class; open: number; overdue: number }) {
  const past = isPast(c);
  const next = past ? null : liveOrNext(db, [c.id]);
  const tutors = c.tutorIds.map((id) => personById(db, id)?.name).filter(Boolean).join(', ');
  return (
    <CardShell c={c} live={next?.live}>
      <div className="flex flex-1 flex-col gap-4 py-5 pl-6 pr-5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <CardTitle c={c} />
            <p className="mt-0.5 text-xs text-muted">
              {subjectLevelOf(db, c).name} · {c.period}
            </p>
          </div>
          {past ? (
            <StatusBadge tone="neutral" icon={History}>
              Past term
            </StatusBadge>
          ) : next?.live ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-fg">
              <span className="pulse-dot" data-tone="success" aria-hidden="true" />
              On now
            </span>
          ) : null}
        </div>
        <FactRows
          rows={[
            { label: 'Schedule', value: c.schedule },
            { label: 'Place', value: placeText(c) },
            { label: 'Tutor', value: tutors || 'To be confirmed' },
            past
              ? { label: 'Ended', value: fmtDate(keyToIso(c.end)) }
              : { label: 'Next', value: next ? (next.live ? `Now, ${fmtRange(next.session.start, next.session.end)}` : whenText(next.session)) : 'No more sessions this term' },
          ]}
        />
      </div>
      {!past ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 pl-6 pr-5">
          <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-ink-2">
            <ListTodo className="size-4 text-muted" aria-hidden="true" />
            {open ? plural(open, 'thing', 'things') + ' to do' : 'Nothing to do'}
            {overdue ? (
              <StatusBadge tone="warning">
                {overdue} overdue
              </StatusBadge>
            ) : null}
          </p>
          {next?.live ? (
            <span className="relative z-10">
              <JoinButton c={c} size="sm" />
            </span>
          ) : null}
        </div>
      ) : null}
    </CardShell>
  );
}

/* ---------- Tutor ---------- */

function TutorClasses({ db, me }: { db: DB; me: Person }) {
  const all = classesOfTutor(db, me.id);
  const current = all.filter((c) => !isPast(c));
  const past = all.filter((c) => isPast(c));
  const queue = markingQueue(db, me.id);

  if (!all.length) {
    return (
      <Page>
        <PageHeader title="Classes" />
        <EmptyState
          icon={BookOpen}
          title="No classes assigned yet"
          body="Classes you teach appear here once the centre team assigns them to you."
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard">Go home</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  const students = new Set(current.flatMap((c) => c.studentIds)).size;
  return (
    <Page>
      <PageHeader
        title="Classes"
        description="The classes you teach, with the next session, the roll and what’s waiting to be marked."
        meta={
          <>
            <span>{plural(current.length, 'class', 'classes')} this term</span>
            <Dot />
            <span>{plural(students, 'student')}</span>
          </>
        }
      />
      <div className="flex flex-col gap-10">
        <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {current.map((c) => (
            <li key={c.id}>
              <TutorClassCard db={db} c={c} toMark={queue.filter((x) => x.hw.classId === c.id && x.state === 'TO_MARK').length} />
            </li>
          ))}
        </ul>
        {past.length ? (
          <Section index="01" title="Past term">
            <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {past.map((c) => (
                <li key={c.id}>
                  <TutorClassCard db={db} c={c} toMark={0} />
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </Page>
  );
}

function TutorClassCard({ db, c, toMark }: { db: DB; c: Class; toMark: number }) {
  const past = isPast(c);
  const next = past ? null : liveOrNext(db, [c.id]);
  const due = sessionsOfClass(db, c.id).filter((s) => rollState(db, s).kind === 'due');
  const rollTarget = next && rollState(db, next.session).kind === 'due' ? next.session : due[0];
  return (
    <CardShell c={c} live={next?.live}>
      <div className="flex flex-1 flex-col gap-4 py-5 pl-6 pr-5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <CardTitle c={c} />
            <p className="mt-0.5 text-xs text-muted">
              {subjectLevelOf(db, c).name} · {c.period}
            </p>
          </div>
          {past ? (
            <StatusBadge tone="neutral" icon={History}>
              Past term
            </StatusBadge>
          ) : next?.live ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-fg">
              <span className="pulse-dot" data-tone="success" aria-hidden="true" />
              On now
            </span>
          ) : null}
        </div>
        <FactRows
          rows={[
            { label: 'Schedule', value: `${c.schedule} · ${placeText(c)}` },
            { label: 'Students', value: <span className="tabular">{c.studentIds.length}</span> },
            {
              label: 'Next',
              value: next ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{next.live ? `Now, ${fmtRange(next.session.start, next.session.end)}` : whenText(next.session)}</span>
                  <RollBadge r={rollState(db, next.session)} />
                </span>
              ) : past ? (
                'Finished'
              ) : (
                'No more sessions this term'
              ),
            },
            {
              label: 'To mark',
              value: toMark ? <span className="font-medium text-ink">{plural(toMark, 'submission')}</span> : 'All marked',
            },
          ]}
        />
        {due.length > (rollTarget && next && rollTarget.id === next.session.id ? 1 : 0) ? (
          <p className="text-xs text-warning-fg">
            {plural(due.length, 'roll')} still open for this class
          </p>
        ) : null}
      </div>
      {!past ? (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-t border-line py-3 pl-6 pr-5">
          {rollTarget ? (
            <Button asChild variant="primary" size="sm">
              <Link href={`/timetable/sessions/${rollTarget.id}/roll`}>
                <ClipboardCheck aria-hidden="true" />
                Take the roll
                <span className="sr-only">, {c.name}</span>
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href={`/classes/${c.id}/gradebook`}>
              Gradebook<span className="sr-only">, {c.name}</span>
            </Link>
          </Button>
          {toMark ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/marking?class=${c.id}`}>
                Mark<span className="sr-only"> {c.name} submissions</span>
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </CardShell>
  );
}
