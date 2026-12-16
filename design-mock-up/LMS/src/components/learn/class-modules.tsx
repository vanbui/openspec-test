'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Check, ChevronDown, CircleDashed, FileCheck2, ListChecks, Layers } from 'lucide-react';
import { EmptyState } from '@/components/kit/page';
import { BadgeOf, Meter, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import {
  attemptOf,
  attemptResult,
  availability,
  availabilityBadge,
  homeworkBadge,
  homeworkState,
  isClosed,
  isOverdue,
  markingState,
  overdueBadge,
  submissionOf,
  testBadge,
  testState,
  writingScore,
} from '@/lib/domain';
import { dueLabel, fmtDay, fmtDuration, fmtRange, fmtShort, fmtTime, plural } from '@/lib/format';
import type { Class, DB, Homework, Material, Module, Person, Test, Video } from '@/lib/types';
import {
  type ModulePhase,
  ResourceRow,
  modulePhase,
  moduleDates,
  modulesOf,
  sizeText,
  videoBadge,
  videoHref,
} from './shared';

/*
  A class's modules as a timeline, in order: a node per module (done, now,
  coming up), its dates and type, and every item in it with its status.
  Finished modules fold away unless something in them still needs doing.
  Materials, recordings and homework videos appear here only, once.
*/

type Items = { tests: Test[]; homework: Homework[]; materials: Material[]; recordings: Video[]; hwVideos: Video[] };

function itemsOf(db: DB, m: Module): Items {
  const videos = db.videos.filter((v) => v.moduleId === m.id);
  return {
    tests: db.tests.filter((t) => t.moduleId === m.id && t.type === 'MODULE'),
    homework: db.homework.filter((h) => h.moduleId === m.id),
    materials: db.materials.filter((x) => x.moduleId === m.id),
    recordings: videos.filter((v) => v.kind === 'RECORDING').sort((a, b) => a.uploaded.localeCompare(b.uploaded)),
    hwVideos: videos.filter((v) => v.kind === 'HOMEWORK_VIDEO').sort((a, b) => a.uploaded.localeCompare(b.uploaded)),
  };
}

const countOf = (it: Items) => it.tests.length + it.homework.length + it.materials.length + it.recordings.length + it.hwVideos.length;

export function ModuleTimeline({ db, c, me, view }: { db: DB; c: Class; me: Person; view: 'student' | 'tutor' }) {
  const mods = modulesOf(db, c.id);
  if (!mods.length) {
    return (
      <EmptyState
        icon={Layers}
        title="No modules yet"
        body={
          view === 'tutor'
            ? 'Modules, homework and tests are set up by the centre team. They appear here as soon as they’re added.'
            : 'Lessons, homework and tests appear here as your tutor adds them.'
        }
      />
    );
  }
  return (
    <ol className="flex flex-col" aria-label={`Modules in ${c.name}`}>
      {mods.map((m, i) => (
        <ModuleStep key={m.id} db={db} c={c} me={me} m={m} view={view} last={i === mods.length - 1} />
      ))}
    </ol>
  );
}

const phaseText: Record<ModulePhase, string> = { done: 'Finished', now: 'Current module', next: 'Coming up' };

function ModuleStep({ db, c, me, m, view, last }: { db: DB; c: Class; me: Person; m: Module; view: 'student' | 'tutor'; last: boolean }) {
  const phase = modulePhase(m);
  const items = itemsOf(db, m);

  // What still needs this viewer, shown in the summary and used to keep the module open
  let waiting = 0;
  if (view === 'student') {
    for (const h of items.homework) {
      const st = homeworkState(submissionOf(db, h.id, me.id));
      if ((st === 'NOT_STARTED' || st === 'DRAFT') && !isClosed(h)) waiting++;
    }
    for (const t of items.tests) {
      const st = testState(t, attemptOf(db, t.id, me.id));
      if ((st === 'NOT_STARTED' || st === 'IN_PROGRESS') && availability(t) !== 'CLOSED' && availability(t) !== 'OFFLINE') waiting++;
    }
  } else {
    for (const h of items.homework) {
      waiting += db.submissions.filter((s) => s.homeworkId === h.id && c.studentIds.includes(s.studentId) && markingState(s) === 'TO_MARK').length;
    }
  }

  const [open, setOpen] = React.useState(phase !== 'done' || waiting > 0);
  const panelId = React.useId();
  const n = countOf(items);

  return (
    <li className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0 sm:gap-x-4" aria-current={phase === 'now' ? 'step' : undefined}>
      {!last ? (
        <span
          aria-hidden="true"
          className={cn('absolute -bottom-3 left-[0.875rem] top-8 w-px -translate-x-1/2', phase === 'done' ? 'bg-line-strong' : 'bg-line')}
        />
      ) : null}
      <span
        aria-hidden="true"
        className={cn(
          'relative mt-3 grid size-7 place-items-center rounded-full border font-mono text-[0.6875rem]',
          phase === 'done' && 'border-line-strong bg-paper text-muted',
          phase === 'now' && 'border-accent bg-accent text-accent-ink ring-4 ring-accent-soft',
          phase === 'next' && 'border-line-strong bg-card text-ink-2',
        )}
      >
        {phase === 'done' ? <Check className="size-3.5" strokeWidth={2.5} /> : m.order}
      </span>

      <div className={cn('min-w-0 rounded-2xl border bg-card', phase === 'now' ? 'border-accent/40' : 'border-line')}>
        {/* Disclosure header: the heading holds the button (accordion pattern); the whole header is its hit area */}
        <div
          className={cn(
            'relative flex items-start gap-3 rounded-2xl px-4 py-3.5 transition-colors duration-150 hover:bg-hover sm:px-5',
            'has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2 has-[button:focus-visible]:outline-accent',
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted">
              <span>Module {m.order}</span>
              <span aria-hidden="true" className="text-faint">
                ·
              </span>
              <span className="tabular">{moduleDates(m)}</span>
            </p>
            <h3 className="mt-1 font-serif text-lg font-medium leading-snug tracking-tight text-ink">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen((o) => !o)}
                className="text-left after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none"
              >
                {m.title}
                <span className="sr-only">, {phaseText[phase]}</span>
              </button>
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {phase === 'now' ? (
                <span className="inline-flex h-[1.375rem] items-center gap-1 rounded-md bg-accent px-2 text-xs font-medium text-accent-ink">
                  Now
                </span>
              ) : null}
              {m.type === 'TEST' ? (
                <StatusBadge tone="info" icon={ListChecks}>
                  Test
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral" icon={BookOpen}>
                  Lesson
                </StatusBadge>
              )}
              {waiting ? (
                view === 'student' ? (
                  <StatusBadge tone="warning" icon={CircleDashed}>
                    {waiting} to do
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral" icon={CircleDashed}>
                    {waiting} to mark
                  </StatusBadge>
                )
              ) : null}
              <span className="text-xs text-muted">{plural(n, 'item')}</span>
            </div>
          </div>
          <ChevronDown
            aria-hidden="true"
            className={cn('mt-1 size-4 shrink-0 text-muted transition-[rotate] duration-[250ms] ease-[var(--ease-out)]', open && 'rotate-180')}
          />
        </div>
        <div id={panelId} hidden={!open} className="border-t border-line">
          {m.description ? <p className="px-4 pb-1 pt-3 text-sm text-ink-2 sm:px-5">{m.description}</p> : null}
          {n ? (
            <ul aria-label={`Items in ${m.title}`}>
              {view === 'student' ? <StudentItems db={db} me={me} items={items} /> : <TutorItems db={db} c={c} items={items} />}
            </ul>
          ) : (
            <p className="px-4 py-4 text-sm text-muted sm:px-5">Nothing in this module yet.</p>
          )}
        </div>
      </div>
    </li>
  );
}

/* ---------- Shared resource rows ---------- */

function MaterialRows({ list }: { list: Material[] }) {
  return (
    <>
      {list.map((x) => (
        <ResourceRow key={x.id} kind="material" title={x.title} href={`/materials/${x.id}`} meta={`PDF · ${plural(x.pages, 'page')} · ${sizeText(x.sizeKb)}`} />
      ))}
    </>
  );
}

function VideoRows({ list }: { list: Video[] }) {
  return (
    <>
      {list.map((v) => {
        const b = videoBadge(v);
        return (
          <ResourceRow
            key={v.id}
            kind={v.kind === 'RECORDING' ? 'recording' : 'homework-video'}
            title={v.title}
            href={videoHref(v)}
            meta={
              <>
                <span className="tabular">{fmtDuration(v.durationSec)}</span>
                <span aria-hidden="true" className="text-faint">
                  ·
                </span>
                <span>Uploaded {fmtShort(v.uploaded)}</span>
              </>
            }
            badges={b ? <BadgeOf b={b} /> : undefined}
          />
        );
      })}
    </>
  );
}

const byDue = <T extends { due: string }>(a: T, b: T) => a.due.localeCompare(b.due);

/* ---------- Student ---------- */

function StudentItems({ db, me, items }: { db: DB; me: Person; items: Items }) {
  const work = [
    ...items.homework.map((h) => ({ kind: 'homework' as const, h, due: h.due })),
    ...items.tests.map((t) => ({ kind: 'test' as const, t, due: t.due })),
  ].sort(byDue);
  return (
    <>
      {work.map((w) => (w.kind === 'homework' ? <StudentHomeworkRow key={w.h.id} db={db} me={me} h={w.h} /> : <StudentTestRow key={w.t.id} db={db} me={me} t={w.t} />))}
      <MaterialRows list={items.materials} />
      <VideoRows list={items.recordings} />
      <VideoRows list={items.hwVideos} />
    </>
  );
}

function StudentHomeworkRow({ db, me, h }: { db: DB; me: Person; h: Homework }) {
  const sub = submissionOf(db, h.id, me.id);
  const st = homeworkState(sub);
  const overdue = isOverdue(h, st);
  const sc = sub ? writingScore(db, sub) : null;
  const meta =
    st === 'FEEDBACK' && sub?.marking?.publishedAt
      ? `Feedback ${fmtShort(sub.marking.publishedAt)}`
      : st === 'SUBMITTED' && sub?.submittedAt
        ? `Submitted ${fmtShort(sub.submittedAt)}`
        : dueLabel(h.due);
  return (
    <ResourceRow
      kind="homework"
      title={h.title}
      href={`/homework/${h.id}`}
      meta={<span className={cn(overdue && 'font-medium text-warning-fg')}>{meta}</span>}
      badges={
        <>
          {overdue ? <BadgeOf b={overdueBadge} /> : null}
          <BadgeOf b={homeworkBadge[st]} />
        </>
      }
      aside={sc ? <ScoreText points={sc.points} max={sc.max} className="min-w-12 text-right" /> : undefined}
    />
  );
}

function StudentTestRow({ db, me, t }: { db: DB; me: Person; t: Test }) {
  const a = attemptOf(db, t.id, me.id);
  const st = testState(t, a);
  const av = availability(t);
  const res = a && st === 'SUBMITTED' ? attemptResult(db, t, a) : null;
  const meta =
    av === 'OFFLINE'
      ? `${fmtDay(t.opens)}, ${fmtRange(t.opens, t.closes)}`
      : st === 'SUBMITTED'
        ? `Submitted ${fmtShort(a?.submittedAt ?? t.closes)}`
        : st === 'MISSED'
          ? `Closed ${fmtShort(t.closes)}`
          : av === 'UPCOMING'
            ? fmtDuration(t.durationSec)
            : `Closes ${fmtShort(t.closes)}, ${fmtTime(t.closes)} · ${fmtDuration(t.durationSec)}`;
  return (
    <ResourceRow
      kind="test"
      title={t.title}
      href={st === 'SUBMITTED' ? `/tests/${t.id}/result` : `/tests/${t.id}`}
      meta={meta}
      badges={
        <>
          {av === 'OFFLINE' && st === 'NOT_STARTED' ? <BadgeOf b={availabilityBadge(t)} /> : <BadgeOf b={testBadge[st]} />}
          {st === 'NOT_STARTED' && av === 'UPCOMING' ? <BadgeOf b={availabilityBadge(t)} /> : null}
        </>
      }
      aside={res ? <ScoreText pct={res.pct} className="min-w-12 text-right" /> : undefined}
    />
  );
}

/* ---------- Tutor ---------- */

function TutorItems({ db, c, items }: { db: DB; c: Class; items: Items }) {
  const work = [
    ...items.homework.map((h) => ({ kind: 'homework' as const, h, due: h.due })),
    ...items.tests.map((t) => ({ kind: 'test' as const, t, due: t.due })),
  ].sort(byDue);
  return (
    <>
      {work.map((w) => (w.kind === 'homework' ? <TutorHomeworkRow key={w.h.id} db={db} c={c} h={w.h} /> : <TutorTestRow key={w.t.id} db={db} c={c} t={w.t} />))}
      <MaterialRows list={items.materials} />
      <VideoRows list={items.recordings} />
      <VideoRows list={items.hwVideos} />
    </>
  );
}

function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="tabular whitespace-nowrap text-xs text-ink-2">
        {done} of {total} submitted
      </span>
      <Meter value={done} max={total} label={label} className="w-16" tone={done === total ? 'success' : 'accent'} />
    </span>
  );
}

function TutorHomeworkRow({ db, c, h }: { db: DB; c: Class; h: Homework }) {
  const subs = db.submissions.filter((s) => s.homeworkId === h.id && s.status === 'SUBMITTED' && c.studentIds.includes(s.studentId));
  const toMark = subs.filter((s) => markingState(s) === 'TO_MARK').length;
  const ready = subs.filter((s) => markingState(s) === 'READY').length;
  const published = subs.filter((s) => markingState(s) === 'PUBLISHED').length;
  return (
    <ResourceRow
      kind="homework"
      title={h.title}
      href={`/classes/${c.id}/homework/${h.id}`}
      stacked
      meta={`Due ${fmtShort(h.due)}, ${fmtTime(h.due)}`}
      badges={
        <>
          {toMark ? (
            <StatusBadge tone="neutral" icon={CircleDashed}>
              {toMark} to mark
            </StatusBadge>
          ) : null}
          {ready ? (
            <StatusBadge tone="info" icon={FileCheck2}>
              {ready} ready to publish
            </StatusBadge>
          ) : null}
          {published && !toMark && !ready ? (
            <StatusBadge tone="success" icon={Check}>
              {published} published
            </StatusBadge>
          ) : null}
        </>
      }
      aside={<Progress done={subs.length} total={c.studentIds.length} label={`${h.title}: ${subs.length} of ${c.studentIds.length} submitted`} />}
    />
  );
}

function TutorTestRow({ db, c, t }: { db: DB; c: Class; t: Test }) {
  const av = availability(t);
  const submitted = c.studentIds.filter((sid) => testState(t, attemptOf(db, t.id, sid)) === 'SUBMITTED').length;
  const meta =
    av === 'OFFLINE'
      ? `${fmtDay(t.opens)}, ${fmtRange(t.opens, t.closes)}`
      : av === 'UPCOMING'
        ? `Opens ${fmtShort(t.opens)}, ${fmtTime(t.opens)} · ${fmtDuration(t.durationSec)}`
        : av === 'OPEN'
          ? `Closes ${fmtShort(t.closes)}, ${fmtTime(t.closes)} · ${fmtDuration(t.durationSec)}`
          : `Closed ${fmtShort(t.closes)}`;
  return (
    <ResourceRow
      kind="test"
      title={t.title}
      stacked
      meta={meta}
      badges={<BadgeOf b={availabilityBadge(t)} />}
      aside={av === 'OFFLINE' ? undefined : <Progress done={submitted} total={c.studentIds.length} label={`${t.title}: ${submitted} of ${c.studentIds.length} submitted`} />}
      actions={
        av === 'OFFLINE' ? undefined : (
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/tests/${t.id}/insights`}>
                Insights<span className="sr-only">: {t.title}</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/tests/${t.id}/preview`}>
                Preview<span className="sr-only">: {t.title}</span>
              </Link>
            </Button>
          </>
        )
      }
    />
  );
}
