'use client';

import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { Dot } from '@/components/kit/page';
import { BadgeOf, classColor, JoinButton, placeText, sessionBadges, sessionChangeLine } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { classById, type liveOrNext } from '@/lib/domain';
import { fmtRange, fmtTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { DB, Session } from '@/lib/types';
import { minutesText, sessionProgress, whenText } from './week';
import css from './home.module.css';

/*
  The Now band: the top of a student's Home. When a class is on it takes the
  class's colour and shows how far through the session we are; otherwise it
  says which class is next and when. The greeting stays the page's h1.
*/

/** A tint of the class colour that sits on either theme's card */
export const classTint = (hue: number, pct: number) => `color-mix(in oklch, ${classColor(hue)} ${pct}%, var(--card))`;
/** The class colour pushed towards the ink, so it holds its own on a tint in both themes */
export const classStrong = (hue: number) => `color-mix(in oklch, ${classColor(hue)} 76%, var(--ink))`;

export function NowBand({
  db,
  next,
  eyebrow,
  greeting,
}: {
  db: DB;
  next: ReturnType<typeof liveOrNext>;
  eyebrow: string;
  greeting: string;
}) {
  const c = next ? classById(db, next.session.classId)! : null;
  const live = !!next?.live;
  // "Live" opens 15 minutes early, so say which side of the bell we are on
  const started = next ? sessionProgress(next.session).started : false;
  return (
    <section
      aria-labelledby="now-title"
      className={cn(
        'relative overflow-hidden rounded-2xl border px-5 py-5 sm:px-7 sm:py-6 lg:px-9 lg:py-8',
        !live && 'border-line bg-card',
      )}
      style={live && c ? { background: classTint(c.hue, 15), borderColor: classTint(c.hue, 42) } : undefined}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-serif text-xl font-medium tracking-tight text-ink sm:text-2xl">{greeting}</h1>
        <p className="font-mono text-xs text-ink-2">{eyebrow}</p>
      </header>

      {next && c ? (
        <>
          <div className="mt-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between lg:mt-8">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs uppercase tracking-[0.08em]">
                {live ? (
                  <span className="inline-flex items-center gap-2 font-medium text-success-fg">
                    <span className="pulse-dot" data-tone="success" aria-hidden="true" />
                    {started ? 'On now' : 'Starting soon'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    Next class
                  </span>
                )}
                {live ? (
                  <>
                    <Dot />
                    <span className="tabular normal-case tracking-normal text-ink-2">{fmtRange(next.session.start, next.session.end)}</span>
                  </>
                ) : null}
              </p>
              <h2
                id="now-title"
                className="mt-2 font-serif text-[2.25rem] font-medium leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]"
              >
                {c.name}
              </h2>
              {!live ? <p className="mt-3 text-base font-medium text-ink">{whenText(next.session.start)}</p> : null}
              <p className={cn('text-[0.9375rem] text-ink-2', live ? 'mt-3' : 'mt-1')}>
                {next.session.focus ? (
                  <>
                    {next.session.focus}
                    <Dot className="mx-2" />
                  </>
                ) : null}
                {placeText(c)}
              </p>
              {sessionBadges(next.session).length ? (
                <p className="mt-3 flex flex-wrap items-center gap-1.5">
                  {sessionBadges(next.session).map((b) => (
                    <BadgeOf key={b.label} b={b} />
                  ))}
                  {sessionChangeLine(next.session) ? <span className="text-xs text-ink-2">{sessionChangeLine(next.session)}</span> : null}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 max-md:[&>*]:h-11 max-sm:[&>*]:flex-1">
              {live ? <JoinButton c={c} /> : null}
              <Button asChild variant={live && c.online ? 'outline' : 'primary'}>
                <Link href={`/classes/${c.id}`}>Class page</Link>
              </Button>
              {!live ? (
                <Button asChild variant="outline">
                  <Link href="/timetable">Timetable</Link>
                </Button>
              ) : null}
            </div>
          </div>
          {live ? <SessionLine s={next.session} hue={c.hue} className="mt-7 lg:mt-9" /> : null}
        </>
      ) : (
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted">Next class</p>
            <h2 id="now-title" className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              No classes coming up
            </h2>
          </div>
          <Button asChild variant="outline" className="max-md:h-11">
            <Link href="/timetable">Timetable</Link>
          </Button>
        </div>
      )}
    </section>
  );
}

/** The session as a line from its start to its end, filled up to now */
function SessionLine({ s, hue, className }: { s: Session; hue: number; className?: string }) {
  const p = sessionProgress(s);
  const words = p.started ? `${minutesText(p.left)} left` : `Starts in ${minutesText(p.until)}`;
  const spoken = p.started
    ? `${minutesText(p.elapsed)} in, ${minutesText(p.left)} left. Ends ${fmtTime(s.end)}.`
    : `Starts in ${minutesText(p.until)}, at ${fmtTime(s.start)}.`;
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label="Time through this class"
        aria-valuemin={0}
        aria-valuemax={p.total}
        aria-valuenow={p.elapsed}
        aria-valuetext={spoken}
        className={cn(css.track, 'relative h-4')}
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full" style={{ background: classTint(hue, 34) }}>
          <span className={cn(css.fill, 'block h-full rounded-full')} style={{ width: `${p.pct}%`, background: classStrong(hue) }} />
        </span>
        <span
          aria-hidden="true"
          className={cn(css.marker, 'absolute top-1/2 -ml-2 -mt-2 size-4 rounded-full border-[3px] border-card')}
          style={{ left: `${p.pct}%`, background: classStrong(hue), ['--p' as string]: p.pct }}
        />
      </div>
      <p className="mt-2 grid grid-cols-[1fr_auto_1fr] items-baseline gap-3 font-mono text-xs text-ink-2">
        <span className="tabular">{fmtTime(s.start)}</span>
        <span className="font-sans text-sm font-medium text-ink">{words}</span>
        <span className="tabular text-right">{fmtTime(s.end)}</span>
      </p>
    </div>
  );
}
