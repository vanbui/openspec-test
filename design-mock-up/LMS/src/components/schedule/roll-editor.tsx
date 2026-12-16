'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarX2, CheckCheck, Clock, Lock, Users } from 'lucide-react';
import { Dot, EmptyState, Page, PageHeader } from '@/components/kit/page';
import { BadgeOf, JoinButton, placeText, sessionBadges, sessionChangeLine } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { saveRoll, type RollEntry } from '@/lib/actions';
import { isLive, personById } from '@/lib/domain';
import { dayKey, fmtDate, fmtDateTime, fmtDay, fmtRange, fmtTime, plural, TODAY_KEY, weekStart } from '@/lib/format';
import { cn } from '@/lib/cn';
import { mutate } from '@/lib/store';
import type { AttendanceStatus, Class, DB, Person, Session } from '@/lib/types';
import { LeaveGuard } from './leave-guard';
import { needsReason, RollTile, type Entry } from './roll-tile';
import { bySurname, rollWindow, THIS_WEEK } from './time';

/*
  Take the roll: the whole class on screen at once, as a room of tiles (single
  rows on a phone). A tile takes the colour of its state and an unmarked one
  keeps a dashed outline, so what is left is plain at a glance. Above the
  room: a live tally, the sort, and Mark everyone present for the tiles still
  empty. A reason for Absent and Excused and an optional note for tutors open
  in a popover on the tile. The save bar stays in reach at every width, and
  only changed students are saved. Before the window opens and after it
  closes the roll reads only.
*/

type Sort = 'az' | 'unmarked';

function same(a: Entry, b: Entry) {
  return (
    a.status === b.status &&
    (!needsReason(a.status) || a.reason === b.reason) &&
    (a.note ?? '').trim() === (b.note ?? '').trim()
  );
}

export function RollEditor({ db, s, c, me }: { db: DB; s: Session; c: Class; me: Person }) {
  const toast = useToast();
  const w = rollWindow(s);
  const editable = w.phase === 'open';
  const students = c.studentIds.map((id) => personById(db, id)!).filter(Boolean).sort(bySurname);
  const rows = db.attendance.filter((a) => a.sessionId === s.id);
  const saved: Record<string, Entry> = Object.fromEntries(
    rows.map((a) => [a.studentId, { status: a.status, reason: a.reason, note: a.note ?? '' }]),
  );
  const lastSaved = rows.reduce<(typeof rows)[number] | undefined>(
    (m, a) => (!m || a.recordedAt > m.recordedAt ? a : m),
    undefined,
  );

  const [draft, setDraft] = React.useState<Record<string, Entry>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  /** The student whose reason and note are open */
  const [detailFor, setDetailFor] = React.useState<string | null>(null);
  /** Delay per student while Mark everyone present sweeps across the room */
  const [sweep, setSweep] = React.useState<Record<string, number>>({});
  const [message, setMessage] = React.useState('');

  const value = (sid: string): Entry => draft[sid] ?? saved[sid] ?? {};
  const isChanged = (sid: string) => !!draft[sid] && !same(draft[sid], saved[sid] ?? {});
  const changed = students.filter((p) => isChanged(p.id));
  const dirty = changed.length > 0;

  const set = (sid: string, patch: Entry) => {
    setDraft((d) => ({ ...d, [sid]: { ...(d[sid] ?? saved[sid] ?? {}), ...patch } }));
    if (patch.reason || (patch.status && !needsReason(patch.status))) {
      setErrors((e) => {
        if (!e[sid]) return e;
        const n = { ...e };
        delete n[sid];
        return n;
      });
    }
    setMessage('');
  };

  const counts = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0, NONE: 0 };
  for (const p of students) {
    const st = value(p.id).status;
    counts[st ?? 'NONE'] += 1;
  }
  const unmarked = students.filter((p) => !value(p.id).status);

  /* ---------- Order: fixed when the sort is chosen, so a tile never jumps as it is marked ---------- */

  const ordered = (how: Sort) => {
    const ids = students.map((p) => p.id);
    if (how === 'az') return ids;
    return [...ids.filter((id) => !value(id).status), ...ids.filter((id) => value(id).status)];
  };
  const [sort, setSort] = React.useState<Sort>('az');
  const [order, setOrder] = React.useState<string[]>(() => students.map((p) => p.id));
  const chooseSort = (how: Sort) => {
    setSort(how);
    setOrder(ordered(how));
  };
  const byId = new Map(students.map((p) => [p.id, p]));
  const room = [
    ...order.map((id) => byId.get(id)).filter((p): p is Person => !!p),
    ...students.filter((p) => !order.includes(p.id)),
  ];

  const sweepTimer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (sweepTimer.current != null) window.clearTimeout(sweepTimer.current);
    },
    [],
  );

  const markAllPresent = () => {
    const todo = room.filter((p) => !value(p.id).status);
    setDraft((d) => {
      const n = { ...d };
      for (const p of todo) n[p.id] = { ...(n[p.id] ?? saved[p.id] ?? {}), status: 'PRESENT' };
      return n;
    });
    setMessage(`${plural(todo.length, 'student')} marked present. Save the roll to keep it.`);
    // The room fills in one tile after another
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const step = Math.min(35, 420 / Math.max(1, todo.length));
      setSweep(Object.fromEntries(todo.map((p, i) => [p.id, Math.round((i + 1) * step)])));
      if (sweepTimer.current != null) window.clearTimeout(sweepTimer.current);
      sweepTimer.current = window.setTimeout(() => setSweep({}), 900);
    }
  };

  const save = () => {
    const missing = changed.filter((p) => needsReason(value(p.id).status) && !value(p.id).reason);
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((p) => [p.id, 'Choose a reason.'])));
      setMessage(`Choose a reason for ${plural(missing.length, 'student')} before saving.`);
      // Open the first one: its reasons take focus
      const first = room.find((p) => missing.includes(p)) ?? missing[0];
      setDetailFor(first.id);
      return;
    }
    const entries: RollEntry[] = changed
      .filter((p) => value(p.id).status)
      .map((p) => {
        const v = value(p.id);
        return { studentId: p.id, status: v.status!, reason: needsReason(v.status) ? v.reason : undefined, note: v.note };
      });
    mutate((d) => saveRoll(d, s.id, me.id, entries));
    setDraft({});
    setErrors({});
    setDetailFor(null);
    setOrder(ordered(sort));
    const marked = students.length - unmarked.length;
    setMessage(`Roll saved. ${marked} of ${students.length} marked.`);
    toast({ tone: 'success', title: 'Roll saved', body: `${c.name}, ${fmtDay(s.start)}: ${marked} of ${students.length} marked.` });
  };

  const live = isLive(s);
  const change = sessionChangeLine(s);

  if (w.phase === 'cancelled') {
    return (
      <Page>
        <Header s={s} c={c} live={false} />
        <EmptyState
          icon={CalendarX2}
          title="This session was cancelled, so it has no roll"
          body={s.note ?? 'Nothing to record for a cancelled session.'}
          action={
            <Button asChild variant="outline">
              <Link href={timetableHref(s)}>Back to the timetable</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  return (
    <Page>
      <Header s={s} c={c} live={live} />

      <div className="flex flex-col gap-5">
        {change || s.note ? (
          <div className="flex flex-col gap-0.5 text-sm text-ink-2">
            {change ? <p>{change}</p> : null}
            {s.note ? <p>{s.note}</p> : null}
          </div>
        ) : null}

        {w.phase === 'before' ? (
          <Notice icon={Clock} tone="info">
            The roll opens at {fmtTime(w.opens)} {dayKey(w.opens) === TODAY_KEY ? 'today' : `on ${fmtDay(w.opens)}`}, 30 minutes
            before the class starts. Until then you can check the class list.
          </Notice>
        ) : null}
        {w.phase === 'after' ? (
          <Notice icon={Lock} tone="neutral">
            This roll closed on {fmtDate(w.closes)}, 14 days after the session. It can be read but not changed. If something
            needs to change, ask the centre.
          </Notice>
        ) : null}

        {students.length ? (
          <>
            <div className="flex flex-col gap-x-8 gap-y-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 flex-1">
                <Tally counts={counts} total={students.length} />
                <p className="mt-2.5 text-xs text-muted">
                  {lastSaved
                    ? `Roll last saved ${fmtDateTime(lastSaved.recordedAt)} by ${personById(db, lastSaved.recordedBy)?.name ?? 'a tutor'}.`
                    : 'Not saved yet.'}
                </p>
              </div>
              <div className="flex flex-col gap-1.5 lg:items-end">
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented
                    size="sm"
                    ariaLabel="Sort students"
                    value={sort}
                    onValueChange={chooseSort}
                    options={[
                      { value: 'az', label: 'A to Z' },
                      { value: 'unmarked', label: 'Unmarked first' },
                    ]}
                  />
                  {editable ? (
                    <Button onClick={markAllPresent} disabled={!unmarked.length} className="max-sm:flex-1">
                      <CheckCheck aria-hidden="true" />
                      Mark everyone present
                    </Button>
                  ) : null}
                </div>
                {editable ? (
                  <p className="text-xs text-muted">
                    {unmarked.length ? `Fills the ${plural(unmarked.length, 'student')} not marked yet.` : 'Everyone has a status.'}
                  </p>
                ) : null}
              </div>
            </div>

            <section aria-labelledby="room-title">
              <h2 id="room-title" className="sr-only">
                Students
              </h2>
              <ul className="grid gap-1.5 sm:gap-2.5 sm:[grid-template-columns:repeat(auto-fill,minmax(11.5rem,1fr))]">
                {room.map((p) => (
                  <RollTile
                    key={p.id}
                    p={p}
                    v={value(p.id)}
                    saved={saved[p.id]}
                    changed={isChanged(p.id)}
                    error={errors[p.id]}
                    editable={editable}
                    delay={sweep[p.id]}
                    detailOpen={detailFor === p.id}
                    onDetail={(open) => setDetailFor((cur) => (open ? p.id : cur === p.id ? null : cur))}
                    onChange={(patch) => set(p.id, patch)}
                  />
                ))}
              </ul>
            </section>
          </>
        ) : (
          <EmptyState icon={Users} title="No students in this class yet" body="Students appear here once the centre adds them to the class." />
        )}
      </div>

      {editable && students.length ? (
        <div className="sticky bottom-[calc(var(--bottom-inset)+0.75rem)] z-30 mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-pop backdrop-blur-sm sm:px-5">
            <p className="min-w-0 text-sm text-ink-2" role="status" aria-live="polite">
              {message ||
                (dirty ? (
                  <>
                    <span className="tabular font-medium text-ink">{changed.length}</span> unsaved{' '}
                    {changed.length === 1 ? 'change' : 'changes'}
                  </>
                ) : (
                  `${students.length - unmarked.length} of ${students.length} marked · No unsaved changes`
                ))}
            </p>
            <div className="flex items-center gap-2 max-sm:w-full">
              {live ? (
                <span className="max-sm:hidden">
                  <JoinButton c={c} size="sm" variant="outline" />
                </span>
              ) : null}
              <Button variant="primary" onClick={save} disabled={!dirty} className="max-sm:flex-1">
                Save roll
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <LeaveGuard
        when={dirty}
        title="Leave without saving the roll?"
        body="Your changes to this roll haven’t been saved."
        stayLabel="Stay on the roll"
      />
    </Page>
  );
}

const timetableHref = (s: Session) => {
  const wk = weekStart(dayKey(s.start));
  return wk === THIS_WEEK ? '/timetable' : `/timetable?week=${wk}`;
};

function Header({ s, c, live }: { s: Session; c: Class; live: boolean }) {
  const badges = sessionBadges(s);
  return (
    <PageHeader
      crumbs={[{ label: 'Timetable', href: timetableHref(s) }, { label: `${c.name}, ${fmtDay(s.start)}` }]}
      eyebrow="Roll"
      title={c.name}
      meta={
        <>
          {live ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-success-fg">
              <span className="pulse-dot" data-tone="success" aria-hidden="true" />
              On now
            </span>
          ) : null}
          <span>{fmtDay(s.start)}</span>
          <Dot />
          <span className={cn('tabular', s.status === 'CANCELLED' && 'line-through')}>{fmtRange(s.start, s.end)}</span>
          <Dot />
          <span>{placeText(c)}</span>
          {s.focus ? (
            <>
              <Dot />
              <span>{s.focus}</span>
            </>
          ) : null}
          {badges.map((b) => (
            <BadgeOf key={b.label} b={b} />
          ))}
        </>
      }
      actions={
        <Button asChild variant="outline" size="sm">
          <Link href={`/classes/${c.id}`}>Class page</Link>
        </Button>
      }
    />
  );
}

function Notice({
  icon: Icon,
  tone,
  children,
}: {
  icon: typeof Clock;
  tone: 'info' | 'neutral';
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        'flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm',
        tone === 'info' ? 'border-info-line bg-info-bg text-info-fg' : 'border-line-strong bg-inset text-ink-2',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

const tallyStyle: Record<AttendanceStatus | 'NONE', { label: string; chip: string; bar: string }> = {
  PRESENT: { label: 'Present', chip: 'border-success-line bg-success-bg text-success-fg', bar: 'bg-success-fg' },
  LATE: { label: 'Late', chip: 'border-warning-line bg-warning-bg text-warning-fg', bar: 'bg-warning-fg' },
  ABSENT: { label: 'Absent', chip: 'border-danger-line bg-danger-bg text-danger-fg', bar: 'bg-danger-fg' },
  EXCUSED: { label: 'Excused', chip: 'border-info-line bg-info-bg text-info-fg', bar: 'bg-info-fg' },
  NONE: { label: 'Not marked', chip: 'border-neutral-line bg-neutral-bg text-neutral-fg', bar: 'bg-transparent' },
};

function Tally({ counts, total }: { counts: Record<AttendanceStatus | 'NONE', number>; total: number }) {
  const keys = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED', 'NONE'] as const;
  return (
    <div className="min-w-0 flex-1">
      <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
        Tally · {total} {total === 1 ? 'student' : 'students'}
      </h2>
      <dl className="mt-2 flex flex-wrap gap-1.5">
        {keys.map((k) => (
          <div
            key={k}
            className={cn('inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium', tallyStyle[k].chip)}
          >
            <dt>{tallyStyle[k].label}</dt>
            <dd className="tabular font-mono">{counts[k]}</dd>
          </div>
        ))}
      </dl>
      <div aria-hidden="true" className="mt-3 flex h-1.5 w-full max-w-md overflow-hidden rounded-full bg-inset">
        {keys.map((k) =>
          counts[k] ? (
            <span
              key={k}
              className={cn('h-full transition-[width] duration-[250ms] ease-[var(--ease-out)]', tallyStyle[k].bar)}
              style={{ width: `${(counts[k] / Math.max(1, total)) * 100}%` }}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}
