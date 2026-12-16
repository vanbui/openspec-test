'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, Inbox } from 'lucide-react';
import { Card, EmptyState, Section } from '@/components/kit/page';
import { AttendanceBadge, ClassDot, Meter, placeText, SessionCard } from '@/components/kit/lms';
import { useChild } from '@/components/family/child-context';
import { ChildWorkLine, ConsentBadge } from '@/components/family/child-bits';
import {
  attendanceOf,
  attendanceRate,
  byUrgency,
  classById,
  classesOfStudent,
  consentKinds,
  isLive,
  isPast,
  personById,
  sessionsFor,
  workFor,
  type WorkItem,
} from '@/lib/domain';
import { daysFromToday, fmtDate, fmtShort, plural, TODAY } from '@/lib/format';
import { useDB } from '@/lib/store';

/*
  A child at a glance, for a parent: what is coming up, what needs a look,
  what came back and how attendance is going. The same content as the Home
  card, in more depth, with a way into each tab.
*/

const NOW = TODAY.getTime();

export default function ChildOverviewPage() {
  const db = useDB();
  const { child } = useChild();
  const base = `/children/${child.id}`;
  const classes = classesOfStudent(db, child.id).filter((c) => !isPast(c));
  const classIds = classes.map((c) => c.id);
  const coming = sessionsFor(db, classIds)
    .filter((s) => isLive(s) || Date.parse(s.start) > NOW)
    .slice(0, 3);
  const work = workFor(db, child.id);
  const overdue = work.filter((w) => w.overdue).sort(byUrgency);
  const open = work.filter((w) => w.open && !w.overdue).sort(byUrgency);
  const needs = [...overdue, ...open];
  const back = work
    .filter((w) => w.resultAt && w.score && daysFromToday(w.resultAt) >= -14)
    .sort((a, b) => b.resultAt!.localeCompare(a.resultAt!));
  const att = attendanceOf(db, child.id).filter(({ s }) => classIds.includes(s.classId));
  const rate = attendanceRate(att);
  const came = att.filter(({ a }) => a.status === 'PRESENT' || a.status === 'LATE').length;
  const missed = att.filter(({ a }) => a.status === 'ABSENT' || a.status === 'EXCUSED');

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-12">
      <div className="flex min-w-0 flex-col gap-10">
        <Section
          index="01"
          title="Coming up"
          actions={
            <Link href={`${base}/timetable`} className="link text-sm">
              Timetable
            </Link>
          }
        >
          {coming.length ? (
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {coming.map((s) => (
                <li key={s.id}>
                  <SessionCard s={s} c={classById(db, s.classId)!} showDay={!isLive(s)} live={isLive(s)} className="h-full" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CalendarDays} title={`No sessions coming up for ${child.firstName}`} />
          )}
        </Section>

        <Section
          index="02"
          title="Needs a look"
          description="Overdue work first, then what is due next."
          actions={
            <Link href={`${base}/work`} className="link text-sm">
              All of {child.firstName}’s work
            </Link>
          }
        >
          {needs.length ? (
            <Card>
              <ul>
                {needs.slice(0, 6).map((w) => (
                  <ChildWorkLine key={w.key} w={w} />
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState icon={CheckCircle2} title="Nothing due right now" body={`New homework and tests show up here as ${child.firstName}’s tutors set them.`} />
          )}
          {needs.length > 6 ? (
            <p className="mt-3 text-sm text-muted">
              And {plural(needs.length - 6, 'more item')} under{' '}
              <Link href={`${base}/work`} className="link">
                To do
              </Link>
              .
            </p>
          ) : null}
        </Section>

        <Section
          index="03"
          title="Came back"
          description="Feedback and results from the last two weeks."
          actions={
            <Link href={`${base}/results`} className="link text-sm">
              All results
            </Link>
          }
        >
          {back.length ? (
            <Card>
              <ul>
                {back.slice(0, 5).map((w) => (
                  <ChildWorkLine key={w.key} w={w} meta={returnedText(w)} />
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState icon={Inbox} title="Nothing new in the last two weeks" body="When a tutor publishes feedback or a test is submitted, it shows up here." />
          )}
        </Section>
      </div>

      <aside aria-label={`${child.firstName} at a glance`} className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20 xl:self-start">
        <Card className="p-5">
          <h2 className="font-serif text-lg font-medium tracking-tight text-ink">Attendance this term</h2>
          {rate != null ? (
            <>
              <p className="mt-2 flex items-baseline gap-2 text-sm text-ink-2">
                <span className="tabular font-serif text-3xl font-medium tracking-tight text-ink">{rate}%</span>
                attended
              </p>
              <Meter
                value={rate}
                max={100}
                tone={rate >= 90 ? 'success' : rate >= 75 ? 'accent' : 'warning'}
                label={`Attended ${came} of ${att.length} sessions`}
                className="mt-2"
              />
              <p className="mt-2 text-xs text-muted">Came to {came} of {plural(att.length, 'session')} recorded this term.</p>
              {missed[0] ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                  <span>
                    Last missed: {classById(db, missed[0].s.classId)!.name}, {fmtDate(missed[0].s.start)}
                  </span>
                  <AttendanceBadge a={missed[0].a} />
                </div>
              ) : (
                <p className="mt-3 text-xs text-ink-2">No missed sessions this term.</p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">No attendance recorded yet.</p>
          )}
          <Link href={`${base}/attendance`} className="link mt-4 inline-block text-sm">
            All attendance
          </Link>
        </Card>

        <Card className="p-5">
          <h2 className="font-serif text-lg font-medium tracking-tight text-ink">Consents</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {consentKinds.map((k) => (
              <li key={k.kind} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-sm text-ink">{k.label}</span>
                <ConsentBadge db={db} studentId={child.id} kind={k.kind} />
              </li>
            ))}
          </ul>
          <Link href={`${base}/consents`} className="link mt-4 inline-block text-sm">
            Change consents
          </Link>
        </Card>

        <Card className="p-5">
          <h2 className="font-serif text-lg font-medium tracking-tight text-ink">Classes</h2>
          {classes.length ? (
            <ul className="mt-3 flex flex-col gap-3">
              {classes.map((c) => (
                <li key={c.id} className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    <ClassDot hue={c.hue} />
                    {c.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {c.schedule} · {placeText(c)}
                  </p>
                  <p className="text-xs text-muted">
                    {c.tutorIds.map((t) => personById(db, t)?.name).filter(Boolean).join(', ')}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">No classes yet.</p>
          )}
        </Card>
      </aside>
    </div>
  );
}

function returnedText(w: WorkItem) {
  const n = daysFromToday(w.resultAt!);
  const day = n === 0 ? 'today' : n === -1 ? 'yesterday' : fmtShort(w.resultAt!);
  return w.kind === 'homework' ? `Feedback ${day}` : `Submitted ${day}`;
}
