'use client';

import Link from 'next/link';
import { AlarmClock, CalendarDays, CheckCircle2, CircleDashed, ListChecks, PenLine, type LucideIcon } from 'lucide-react';
import { Card, Dot } from '@/components/kit/page';
import { AttendanceBadge, classColor, kindLabel, Meter, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { attendanceOf, attendanceRate, classById, liveOrNext } from '@/lib/domain';
import { dueLabel, fmtDate, fmtTime, fmtWeekdayShort, plural } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { DB, Person } from '@/lib/types';
import { WeekRunway } from './runway';
import { cameBack, returnedText, weekPlan, whenText, type WeekPlan } from './week';

/*
  One child, for a parent. It opens with the answer to "is my child all
  right?" in plain words, chosen from the data, then shows the week, what came
  back and attendance. Class names are plain text and work has no links: the
  work pages are the child's. Every link goes to the child's own pages.
*/

/** A text link's hit area on phones, without moving the text */
const tap = 'inline-block max-md:-my-3.5 max-md:py-3.5';

type Headline = { tone: 'warning' | 'success' | 'neutral'; icon: LucideIcon; title: string; detail: string };

function headlineFor(child: Person, plan: WeekPlan): Headline {
  const name = child.firstName;
  const n = plan.overdue.length;
  if (n) {
    const first = plan.overdue[0];
    return {
      tone: 'warning',
      icon: AlarmClock,
      title: `${name} has ${n} overdue ${n === 1 ? 'piece' : 'pieces'} of work`,
      detail:
        n === 1
          ? `${first.title}, ${first.className}. ${dueLabel(first.due)}.`
          : `The oldest is ${first.title}, ${first.className}. ${dueLabel(first.due)}.`,
    };
  }
  if (!plan.classes.length) {
    return { tone: 'neutral', icon: CircleDashed, title: `${name} is not in a class yet`, detail: 'Classes appear here once the enrolment is approved.' };
  }
  const due = plan.days.flatMap((d) => d.work).filter((w) => w.open);
  return {
    tone: 'success',
    icon: CheckCircle2,
    title: `${name} is on track`,
    detail: due.length
      ? `Nothing overdue. ${plural(due.length, 'piece')} of work due this week.`
      : 'Nothing overdue and nothing due this week.',
  };
}

const toneGround = {
  warning: 'border-warning-line bg-warning-bg',
  success: 'border-success-line bg-success-bg',
  neutral: 'border-line bg-inset',
} as const;
const toneInk = { warning: 'text-warning-fg', success: 'text-success-fg', neutral: 'text-ink-2' } as const;

export function ChildCard({ db, child }: { db: DB; child: Person }) {
  const plan = weekPlan(db, child.id);
  const head = headlineFor(child, plan);
  const back = cameBack(plan.work, 14);
  const classIds = plan.classes.map((c) => c.id);
  const att = attendanceOf(db, child.id).filter(({ s }) => classIds.includes(s.classId));
  const rate = attendanceRate(att);
  const came = att.filter(({ a }) => a.status === 'PRESENT' || a.status === 'LATE').length;
  const lastMissed = att.find(({ a }) => a.status === 'ABSENT' || a.status === 'EXCUSED');
  const next = liveOrNext(db, classIds);
  const base = `/children/${child.id}`;
  const headId = `child-${child.id}`;
  const Icon = head.icon;

  return (
    <Card as="article" aria-labelledby={headId} className="@container flex h-full flex-col overflow-hidden">
      <header className={cn('border-b px-5 pb-5 pt-4 sm:px-6', toneGround[head.tone])}>
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line-strong bg-card font-mono text-xs text-ink-2">
            {child.initials}
          </span>
          <p className="min-w-0 flex-1 truncate text-xs text-ink-2">
            Year {child.yearLevel}
            {plan.classes.length ? (
              <>
                <Dot className="mx-1.5 text-ink-2" />
                {plan.classes.map((c) => c.name).join(', ')}
              </>
            ) : null}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href={base}>
              Overview
              <span className="sr-only"> for {child.firstName}</span>
            </Link>
          </Button>
        </div>
        <div className="mt-4 flex items-start gap-3">
          <Icon className={cn('mt-1 size-6 shrink-0 sm:mt-1.5 sm:size-7', toneInk[head.tone])} aria-hidden="true" strokeWidth={2} />
          <div className="min-w-0">
            <h2 id={headId} className="font-serif text-[1.625rem] font-medium leading-[1.12] tracking-tight text-ink sm:text-[2rem]">
              {head.title}
            </h2>
            <p className="mt-1.5 text-sm text-ink-2">{head.detail}</p>
          </div>
        </div>
      </header>

      <div className="grid flex-1 content-start gap-x-8 gap-y-6 px-5 py-5 sm:px-6 @[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section aria-label={`${child.firstName}’s week`} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">This week</h3>
            <Link href={`${base}/timetable`} className={cn('link text-xs', tap)}>
              Timetable
              <span className="sr-only"> for {child.firstName}</span>
            </Link>
          </div>
          {next ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
              {next.live ? (
                <span className="inline-flex items-center gap-2 font-medium text-success-fg">
                  <span className="pulse-dot" data-tone="success" aria-hidden="true" />
                  In class now
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4 text-muted" aria-hidden="true" />
                  Next class
                </span>
              )}
              <span className="font-medium text-ink">{classById(db, next.session.classId)!.name}</span>
              <span>{next.live ? `until ${fmtTime(next.session.end)}` : whenText(next.session.start)}</span>
            </p>
          ) : null}
          <WeekStrip plan={plan} className="mt-3" />
          <WeekRunway plan={plan} readOnly framed={false} emptyDays="hide" headingLevel={4} className="mt-2" />
          <Link href={`${base}/work`} className={cn('link mt-3 text-xs', tap)}>
            All of {child.firstName}’s work
          </Link>
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-label={`Came back for ${child.firstName}`}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Came back</h3>
              <Link href={`${base}/results`} className={cn('link text-xs', tap)}>
                Results
                <span className="sr-only"> for {child.firstName}</span>
              </Link>
            </div>
            {back.length ? (
              <ul className="mt-1">
                {back.slice(0, 3).map((w) => (
                  <li key={w.key} className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-0">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">
                        {w.title}
                        <span className="sr-only">, {kindLabel[w.kind]}</span>
                      </span>
                      <span className="block text-xs text-muted">
                        {w.className} · {returnedText(w)}
                      </span>
                    </span>
                    {w.score ? <ScoreText {...w.score} size="lg" className="text-xl" /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Nothing new in the last fortnight.</p>
            )}
          </section>

          <section aria-label={`${child.firstName}’s attendance this term`}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Attendance this term</h3>
              <Link href={`${base}/attendance`} className={cn('link text-xs', tap)}>
                Attendance
                <span className="sr-only"> for {child.firstName}</span>
              </Link>
            </div>
            {rate != null ? (
              <>
                <p className="mt-2 flex items-baseline gap-2 text-sm text-ink-2">
                  <span className="tabular font-serif text-3xl font-medium leading-none tracking-tight text-ink">{rate}%</span>
                  {came} of {plural(att.length, 'class', 'classes')} attended
                </p>
                <Meter
                  value={rate}
                  max={100}
                  tone={rate >= 90 ? 'success' : 'warning'}
                  label={`${child.firstName} attended ${came} of ${att.length} classes this term`}
                  className="mt-2.5"
                />
                {lastMissed ? (
                  <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted">
                    <span>
                      Last absence: {classById(db, lastMissed.s.classId)!.name}, {fmtDate(lastMissed.s.start)}
                    </span>
                    <AttendanceBadge a={lastMissed.a} />
                  </p>
                ) : (
                  <p className="mt-2.5 text-xs text-muted">No absences this term.</p>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">No classes recorded yet.</p>
            )}
          </section>
        </div>
      </div>
    </Card>
  );
}

const kindIcon = { homework: PenLine, test: ListChecks } as const;

/*
  The week's shape at a glance: seven joined days, a bar per class in the
  class colour and a mark per piece of work due. Decorative: the list under it
  says the same thing in words.
*/
function WeekStrip({ plan, className }: { plan: WeekPlan; className?: string }) {
  const hue = (id: string) => plan.classes.find((c) => c.id === id)?.hue ?? 0;
  return (
    <div aria-hidden="true" className={cn('grid grid-cols-7 overflow-hidden rounded-xl border border-line', className)}>
      {plan.days.map((d, i) => (
        <div
          key={d.key}
          className={cn('relative flex min-h-[4.75rem] min-w-0 flex-col gap-1 border-line px-1.5 pb-2 pt-2', i > 0 && 'border-l', d.today ? 'bg-card' : 'bg-paper')}
        >
          {d.today ? <span className="absolute inset-x-0 top-0 h-[3px] bg-accent" /> : null}
          <span className={cn('font-mono text-[0.6875rem] uppercase leading-none tracking-[0.06em]', d.today ? 'text-accent' : 'text-muted')}>
            {fmtWeekdayShort(d.iso)}
          </span>
          <span className={cn('tabular font-serif text-lg font-medium leading-none', d.sessions.length || d.work.length || d.today ? 'text-ink' : 'text-muted')}>
            {Number(d.key.slice(8))}
          </span>
          <span className="mt-0.5 flex flex-col gap-1">
            {d.sessions.map((s) => (
              <span key={s.id} className="h-1.5 rounded-full" style={{ background: classColor(hue(s.classId)) }} />
            ))}
            {d.work.length ? (
              <span className="flex flex-wrap gap-0.5 text-ink-2">
                {d.work.map((w) => {
                  const Icon = kindIcon[w.kind];
                  return <Icon key={w.key} className="size-3.5" />;
                })}
              </span>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}
