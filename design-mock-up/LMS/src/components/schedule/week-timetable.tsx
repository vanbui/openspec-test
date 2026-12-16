'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AttendanceBadge, ClassDot, JoinButton, SessionCard } from '@/components/kit/lms';
import { classById, classesOfTutor, isLive, rollState, sessionsFor } from '@/lib/domain';
import { addDays, dayKey, fmtDay, fmtRange, fmtTime, fmtWeekdayShort, keyToIso, plural, TODAY_KEY } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { DB, Session } from '@/lib/types';
import { RollBadge } from './roll-badge';
import { fmtWeekRange, rollWindow, THIS_WEEK, weekDays, weekLabel } from './time';

/*
  One week as seven days. When the content area is wide enough (a container
  query, so it follows the sidebar too) the days are columns, Monday to
  Sunday, with empty days kept narrow so the week keeps its shape. Below that
  the same list reads top to bottom, with empty days folded to one line.
  Tutors see the roll state on every session they teach; students can join
  the session that is on now; parents read only.
*/

export type TimetableMode = 'student' | 'tutor' | 'parent';

export function WeekTimetable({
  db,
  classIds,
  week,
  hrefFor,
  mode,
  personId,
}: {
  db: DB;
  classIds: string[];
  /** Monday key */
  week: string;
  hrefFor: (monday: string) => string;
  mode: TimetableMode;
  /** The tutor (tutor mode) or the student whose attendance to show */
  personId: string;
}) {
  const days = weekDays(week);
  const all = sessionsFor(db, classIds);
  const inWeek = all.filter((s) => days.includes(dayKey(s.start)));
  const movedOut = all.filter(
    (s) => s.movedFrom && days.includes(dayKey(s.movedFrom)) && dayKey(s.movedFrom) !== dayKey(s.start),
  );
  const tutored = new Set(mode === 'tutor' ? classesOfTutor(db, personId).map((c) => c.id) : []);
  const running = inWeek.filter((s) => s.status === 'SCHEDULED').length;
  const cancelled = inWeek.length - running;
  const changed = inWeek.filter((s) => s.status === 'SCHEDULED' && (s.movedFrom || s.kind === 'MAKE_UP')).length;
  const rollsDue = inWeek.filter((s) => tutored.has(s.classId) && rollState(db, s).kind === 'due').length;
  const headingId = React.useId();

  const summary = [
    running ? plural(running, 'session') : 'No sessions',
    cancelled ? `${cancelled} cancelled` : '',
    changed ? `${changed} moved or added` : '',
    rollsDue ? plural(rollsDue, 'roll') + ' to take' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const busy = (d: string) =>
    inWeek.some((s) => dayKey(s.start) === d) || movedOut.some((s) => dayKey(s.movedFrom!) === d);
  const columns = days.map((d) => (busy(d) ? 'minmax(0,4fr)' : 'minmax(3rem,1fr)')).join(' ');

  return (
    <section aria-labelledby={headingId} className="@container">
      <WeekBar week={week} hrefFor={hrefFor} headingId={headingId} summary={summary} />
      {!inWeek.length && !movedOut.length ? (
        <p className="mt-4 rounded-2xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">
          No sessions this week.
        </p>
      ) : null}
      <ol className="mt-5 flex flex-col @4xl:grid @4xl:items-stretch @4xl:gap-1.5" style={{ gridTemplateColumns: columns }}>
        {days.map((d) => (
          <Day
            key={d}
            day={d}
            sessions={inWeek.filter((s) => dayKey(s.start) === d)}
            movedOut={movedOut.filter((s) => dayKey(s.movedFrom!) === d)}
            db={db}
            mode={mode}
            personId={personId}
            tutored={tutored}
          />
        ))}
      </ol>
    </section>
  );
}

function WeekBar({
  week,
  hrefFor,
  headingId,
  summary,
}: {
  week: string;
  hrefFor: (monday: string) => string;
  headingId: string;
  summary: string;
}) {
  const isThis = week === THIS_WEEK;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0" aria-live="polite">
        <p className="font-mono text-xs text-muted">{weekLabel(week)}</p>
        <h2 id={headingId} className="mt-0.5 font-serif text-xl font-medium tracking-tight text-ink">
          {fmtWeekRange(week)}
        </h2>
        <p className="mt-1 text-xs text-muted">{summary}</p>
      </div>
      <nav aria-label="Choose a week" className="flex flex-wrap items-center gap-1.5">
        <Button asChild size="sm">
          <Link href={hrefFor(addDays(week, -7))} scroll={false}>
            <ChevronLeft aria-hidden="true" />
            <span className="max-sm:sr-only">Previous week</span>
          </Link>
        </Button>
        {!isThis ? (
          <Button asChild size="sm">
            <Link href={hrefFor(THIS_WEEK)} scroll={false}>
              This week
            </Link>
          </Button>
        ) : null}
        <Button asChild size="sm">
          <Link href={hrefFor(addDays(week, 7))} scroll={false}>
            <span className="max-sm:sr-only">Next week</span>
            <ChevronRight aria-hidden="true" />
          </Link>
        </Button>
      </nav>
    </div>
  );
}

function Day({
  day,
  sessions,
  movedOut,
  db,
  mode,
  personId,
  tutored,
}: {
  day: string;
  sessions: Session[];
  movedOut: Session[];
  db: DB;
  mode: TimetableMode;
  personId: string;
  tutored: Set<string>;
}) {
  const today = day === TODAY_KEY;
  const iso = keyToIso(day);
  const empty = !sessions.length && !movedOut.length;
  const dateNum = Number(day.slice(8));
  return (
    <li
      aria-current={today ? 'date' : undefined}
      className={cn(
        'min-w-0 border-t border-line py-3 @max-4xl:first:border-t-0 @max-4xl:first:pt-0',
        '@4xl:flex @4xl:flex-col @4xl:gap-1.5 @4xl:rounded-2xl @4xl:border @4xl:border-transparent @4xl:p-1.5',
        today && '@4xl:border-accent/30 @4xl:bg-accent-soft/60',
        empty && '@max-4xl:flex @max-4xl:items-center @max-4xl:justify-between @max-4xl:gap-3 @max-4xl:py-2.5',
      )}
    >
      <h3 className="min-w-0">
        <span className="sr-only">
          {fmtDay(iso)}
          {today ? ', today' : ''}
        </span>
        {/* List: the full day */}
        <span
          aria-hidden="true"
          className={cn('flex items-center gap-2 @4xl:hidden', empty ? 'text-sm text-muted' : 'text-sm font-medium text-ink')}
        >
          {fmtDay(iso)}
          {today ? (
            <span className="rounded-md bg-accent px-1.5 py-px font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-accent-ink">
              Today
            </span>
          ) : null}
        </span>
        {/* Grid: short day over the date, so even a narrow column fits */}
        <span aria-hidden="true" className="hidden px-1 pb-1 pt-0.5 @4xl:flex @4xl:flex-col @4xl:gap-0.5">
          <span className={cn('font-mono text-[0.6875rem] uppercase tracking-[0.08em]', today ? 'text-accent' : 'text-muted')}>
            {fmtWeekdayShort(iso)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className={cn('tabular font-serif text-lg font-medium leading-none', today ? 'text-accent' : 'text-ink')}>{dateNum}</span>
            {today ? <span className="pulse-dot" aria-hidden="true" /> : null}
          </span>
        </span>
      </h3>

      {empty ? (
        <p className="shrink-0 text-xs text-faint @4xl:min-h-24 @4xl:flex-1 @4xl:rounded-xl @4xl:border @4xl:border-dashed @4xl:border-line">
          <span className="@4xl:sr-only">No sessions</span>
        </p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2 @4xl:mt-0">
          {movedOut.map((s) => (
            <li key={`moved-${s.id}`}>
              <p className="rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink-2">
                  <ClassDot hue={classById(db, s.classId)!.hue} />
                  {classById(db, s.classId)!.name}
                </span>{' '}
                moved from {fmtTime(s.movedFrom!)} to {fmtDay(s.start)}, {fmtTime(s.start)}
              </p>
            </li>
          ))}
          {sessions.map((s) => (
            <li key={s.id}>
              <TimetableSession s={s} db={db} mode={mode} personId={personId} tutored={tutored} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function TimetableSession({
  s,
  db,
  mode,
  personId,
  tutored,
}: {
  s: Session;
  db: DB;
  mode: TimetableMode;
  personId: string;
  tutored: Set<string>;
}) {
  const c = classById(db, s.classId)!;
  const live = isLive(s);
  const att = mode !== 'tutor' ? db.attendance.find((a) => a.sessionId === s.id && a.studentId === personId) : undefined;
  let status: React.ReactNode = att ? <AttendanceBadge a={att} /> : null;
  let actions: React.ReactNode = null;

  if (mode === 'tutor' && tutored.has(s.classId)) {
    const r = rollState(db, s);
    const w = rollWindow(s);
    const href = `/timetable/sessions/${s.id}/roll`;
    status = <RollBadge r={r} />;
    actions = (
      <>
        {r.kind === 'due' ? (
          <Button asChild variant="primary" size="sm">
            <Link href={href}>
              <ClipboardCheck aria-hidden="true" />
              Take the roll
              <span className="sr-only">
                {' '}
                for {c.name}, {fmtDay(s.start)}
              </span>
            </Link>
          </Button>
        ) : r.kind === 'done' || r.kind === 'closed' ? (
          <Button asChild variant={w.phase === 'open' ? 'outline' : 'quiet'} size="sm">
            <Link href={href}>
              {w.phase === 'open' ? 'Edit roll' : 'View roll'}
              <span className="sr-only">
                {' '}
                for {c.name}, {fmtDay(s.start)}
              </span>
            </Link>
          </Button>
        ) : null}
        {live ? <JoinButton c={c} size="sm" variant="outline" /> : null}
      </>
    );
  } else if (mode === 'student' && live) {
    actions = <JoinButton c={c} size="sm" />;
  }

  return (
    <SessionCard
      s={s}
      c={c}
      live={live}
      headingLevel={4}
      status={status}
      actions={actions}
      className="@4xl:gap-2 @4xl:p-3"
    />
  );
}

/* Tutor: every roll still waiting, across weeks, oldest first */
export function RollsToTake({ db, tutorId }: { db: DB; tutorId: string }) {
  const due = sessionsFor(
    db,
    classesOfTutor(db, tutorId).map((c) => c.id),
  ).filter((s) => rollState(db, s).kind === 'due');
  if (!due.length) return null;
  return (
    <section
      aria-labelledby="rolls-due"
      className="rounded-2xl border border-warning-line bg-warning-bg px-4 py-3.5 sm:px-5"
    >
      <h2 id="rolls-due" className="flex items-center gap-2 text-sm font-medium text-warning-fg">
        <ClipboardCheck className="size-4" aria-hidden="true" />
        {plural(due.length, 'roll')} to take
      </h2>
      <ul className="mt-2 flex flex-col gap-1.5">
        {due.map((s) => {
          const c = classById(db, s.classId)!;
          const r = rollState(db, s);
          return (
            <li key={s.id}>
              <Link
                href={`/timetable/sessions/${s.id}/roll`}
                className="group inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink"
              >
                <span className="inline-flex items-center gap-1.5 font-medium underline decoration-warning-line underline-offset-4 group-hover:text-accent group-hover:decoration-accent">
                  <ClassDot hue={c.hue} />
                  {c.name}
                </span>
                <span className="text-ink-2">
                  {dayKey(s.start) === TODAY_KEY ? 'Today' : fmtDay(s.start)}, {fmtRange(s.start, s.end)}
                </span>
                <span className="text-xs text-muted">{r.kind === 'due' && r.marked ? `${r.marked} of ${r.total} marked` : 'Not started'}</span>
                <ArrowRight
                  className="size-3.5 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
