'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarCheck2, UserCheck } from 'lucide-react';
import { Card, EmptyState, Section } from '@/components/kit/page';
import { AttendanceBadge, ClassDot, Meter } from '@/components/kit/lms';
import { Segmented } from '@/components/ui/field';
import { Tag } from '@/components/ui/badge';
import { attendanceLabel, attendanceOf, attendanceRate, classesOfStudent, isPast, sessionsOfClass } from '@/lib/domain';
import { fmtDay, fmtRange, fmtShort, fmtWeekdayShort, plural, TODAY } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Attendance, AttendanceStatus, Class, DB, Session } from '@/lib/types';

/*
  Attendance, read by the student and by a parent: the rate per class with
  what is still to come, then every recorded session, newest first. Tutor
  notes are never part of it.
*/

const NOW = TODAY.getTime();
const STATUSES: AttendanceStatus[] = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'];

export type ClassAttendance = {
  c: Class;
  rows: { a: Attendance; s: Session }[];
  rate: number | null;
  tally: Record<AttendanceStatus, number>;
  /** Sessions that ran but have no record yet */
  notRecorded: number;
  /** Scheduled sessions still to come */
  upcoming: number;
  past: boolean;
};

export function attendanceByClass(db: DB, studentId: string): ClassAttendance[] {
  return classesOfStudent(db, studentId)
    .map((c) => {
      const rows = attendanceOf(db, studentId, c.id);
      const sessions = sessionsOfClass(db, c.id).filter((s) => s.status === 'SCHEDULED');
      const ran = sessions.filter((s) => Date.parse(s.end) < NOW);
      const tally = Object.fromEntries(STATUSES.map((st) => [st, rows.filter(({ a }) => a.status === st).length])) as Record<
        AttendanceStatus,
        number
      >;
      return {
        c,
        rows,
        rate: attendanceRate(rows),
        tally,
        notRecorded: ran.filter((s) => !rows.some((r) => r.s.id === s.id)).length,
        upcoming: sessions.filter((s) => Date.parse(s.start) > NOW).length,
        past: isPast(c),
      };
    })
    .filter((x) => x.rows.length || !x.past);
}

/** The whole attendance view, filtered by `?class=` */
export function AttendanceView({
  db,
  studentId,
  classParam,
  who,
}: {
  db: DB;
  studentId: string;
  classParam: string | null;
  /** "You" for the student, the child's first name for a parent */
  who: { name: string; self: boolean };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const items = attendanceByClass(db, studentId);
  const filterable = items.filter((x) => x.rows.length);
  const active = filterable.some((x) => x.c.id === classParam) ? classParam! : 'all';
  const shown = active === 'all' ? filterable : filterable.filter((x) => x.c.id === active);
  const rows = shown.flatMap((x) => x.rows).sort((p, q) => q.s.start.localeCompare(p.s.start));

  const setClass = (v: string) => router.replace(v === 'all' ? pathname : `${pathname}?class=${v}`, { scroll: false });

  if (!items.length) {
    return (
      <EmptyState
        icon={UserCheck}
        title="No attendance recorded yet"
        body={
          who.self
            ? 'Your tutor records the roll in each class. It shows up here after your first session.'
            : `Tutors record the roll in each class. ${who.name}’s attendance shows up here after the first session.`
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <Section index="01" title="By class" description="Present and late both count as attended.">
        <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {items.map((x) => (
            <li key={x.c.id}>
              <RateCard item={x} />
            </li>
          ))}
        </ul>
      </Section>

      <Section index="02" title="Sessions" description="Every recorded session, newest first.">
        {filterable.length > 1 ? (
          <div className="mb-4">
            <Segmented
              ariaLabel="Show sessions for"
              value={active}
              onValueChange={setClass}
              options={[
                { value: 'all', label: 'All classes', count: filterable.reduce((n, x) => n + x.rows.length, 0) },
                ...filterable.map((x) => ({ value: x.c.id, label: x.c.name, count: x.rows.length })),
              ]}
            />
          </div>
        ) : null}
        {rows.length ? (
          <Card>
            <ol aria-label="Recorded sessions">
              {rows.map(({ a, s }) => (
                <HistoryRow key={a.id} a={a} s={s} c={shown.find((x) => x.c.id === s.classId)!.c} />
              ))}
            </ol>
          </Card>
        ) : (
          <EmptyState icon={CalendarCheck2} title="No sessions recorded yet" />
        )}
      </Section>
    </div>
  );
}

function RateCard({ item: x }: { item: ClassAttendance }) {
  const came = x.tally.PRESENT + x.tally.LATE;
  return (
    <Card as="article" className="flex h-full flex-col p-5">
      <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink">
        <span className="inline-flex items-center gap-1.5">
          <ClassDot hue={x.c.hue} />
          {x.c.name}
        </span>
        {x.past ? <Tag>Past term</Tag> : null}
      </h3>
      {x.rate != null ? (
        <>
          <p className="mt-3 flex items-baseline gap-2">
            <span className="tabular font-serif text-3xl font-medium tracking-tight text-ink">{x.rate}%</span>
            <span className="text-sm text-muted">attended</span>
          </p>
          <Meter
            value={x.rate}
            max={100}
            tone={x.rate >= 90 ? 'success' : x.rate >= 75 ? 'accent' : 'warning'}
            label={`${x.c.name}: attended ${came} of ${x.rows.length} recorded sessions`}
            className="mt-2"
          />
          <p className="mt-2 text-xs text-ink-2">
            Came to {came} of {plural(x.rows.length, 'recorded session')}
          </p>
          <dl className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {STATUSES.map((st) => (
              <div key={st} className="inline-flex items-baseline gap-1">
                <dt>{attendanceLabel[st]}</dt>
                <dd className={cn('tabular font-mono', x.tally[st] ? 'text-ink' : 'text-faint')}>{x.tally[st]}</dd>
              </div>
            ))}
            {x.notRecorded ? (
              <div className="inline-flex items-baseline gap-1">
                <dt>Not recorded</dt>
                <dd className="tabular font-mono text-ink">{x.notRecorded}</dd>
              </div>
            ) : null}
          </dl>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">No sessions recorded yet.</p>
      )}
      <p className="mt-auto pt-4 text-xs text-muted">
        {x.past ? `Finished ${fmtShort(`${x.c.end}T12:00:00+10:00`)}` : x.upcoming ? `${plural(x.upcoming, 'session')} to go this term` : 'No more sessions this term'}
      </p>
    </Card>
  );
}

function HistoryRow({ a, s, c }: { a: Attendance; s: Session; c: Class }) {
  const [day, mon] = fmtShort(s.start).split(' ');
  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5">
      <span aria-hidden="true" className="flex w-11 shrink-0 flex-col items-center rounded-lg border border-line bg-paper py-1 leading-none">
        <span className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-muted">{fmtWeekdayShort(s.start)}</span>
        <span className="tabular mt-0.5 font-serif text-base font-medium text-ink">{day}</span>
        <span className="mt-0.5 font-mono text-[0.625rem] uppercase tracking-[0.08em] text-muted">{mon}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <ClassDot hue={c.hue} />
          <span className="truncate">{c.name}</span>
        </span>
        <span className="mt-0.5 block text-xs text-muted">
          {fmtDay(s.start)} · <span className="tabular">{fmtRange(s.start, s.end)}</span>
        </span>
        <AttendanceBadge a={a} className="mt-1.5 sm:hidden" />
      </span>
      <AttendanceBadge a={a} className="max-sm:hidden" />
    </li>
  );
}
