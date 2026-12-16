'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChartNoAxesCombined, LayoutGrid, PenLine, Table2, Target } from 'lucide-react';
import { Card, EmptyState, Section } from '@/components/kit/page';
import { BandMeter, MasteryBadge, ScoreText } from '@/components/kit/lms';
import { FeaturedTopic, MasteryMap, TopicGauge } from '@/components/learn/mastery-map';
import { Segmented } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import {
  attemptResult,
  bandOrder,
  classById,
  homeworkState,
  mastery,
  subjectLevelOf,
  writingScore,
  type Band,
} from '@/lib/domain';
import { fmtDate, fmtShort, plural } from '@/lib/format';
import type { DB, Homework, Submission, Test } from '@/lib/types';

/*
  Progress, in two views shared by the student (/progress, /progress/mastery)
  and a parent (/children/[id]/progress, read-only, no links into work).
  Scores: test scores over time per subject (a line chart with a table
  beside it) and writing marks. Topics: the mastery map, every topic as a
  tile filled to its score in its band's tone, with the same facts as a
  table one switch away.
*/

/* ---------- Tabs at the two paths ---------- */

export function ProgressTabs({ active }: { active: 'scores' | 'topics' }) {
  const tabs = [
    { key: 'scores', href: '/progress', label: 'Scores' },
    { key: 'topics', href: '/progress/mastery', label: 'Topics' },
  ] as const;
  return (
    <nav aria-label="Progress views" className="mb-8">
      <ul className="inline-flex items-center gap-0.5 rounded-full border border-line-strong bg-card p-0.5">
        {tabs.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={active === t.key ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 items-center rounded-full px-4 text-[0.8125rem] font-medium transition-colors duration-150',
                active === t.key ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink',
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ---------- Band legend ---------- */

const bandRange: Record<Exclude<Band, 'NOT_ENOUGH'>, string> = {
  STARTING: 'Under 50%',
  BUILDING: '50–69%',
  SECURE: '70–89%',
  MASTERED: '90% or more',
};
/** Where the little gauge in the key sits for each band */
const bandSample: Record<Exclude<Band, 'NOT_ENOUGH'>, number> = { STARTING: 30, BUILDING: 60, SECURE: 80, MASTERED: 100 };

/** The key to the map: each band, how full its tile is, and the share of right answers it stands for */
export function BandLegend({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-line px-4 py-3.5 sm:px-5', className)}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Bands</h2>
        <p className="text-xs text-muted">Share of answers right in tests and practice</p>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2.5">
        {(bandOrder as Exclude<Band, 'NOT_ENOUGH'>[]).map((b) => (
          <div key={b} className="flex items-center gap-2">
            <dt className="flex items-center gap-2">
              <TopicGauge band={b} pct={bandSample[b]} className="h-6 w-4 rounded-[5px]" />
              <MasteryBadge band={b} />
            </dt>
            <dd className="tabular text-xs text-ink-2">{bandRange[b]}</dd>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <dt className="flex items-center gap-2">
            <TopicGauge band="NOT_ENOUGH" pct={0} className="h-6 w-4 rounded-[5px]" />
            <MasteryBadge band="NOT_ENOUGH" />
          </dt>
          <dd className="text-xs text-ink-2">Fewer than 3 answers</dd>
        </div>
      </dl>
    </div>
  );
}

/* ---------- Data ---------- */

type TestPoint = { t: Test; pct: number; at: string };

function testScores(db: DB, studentId: string) {
  const groups = new Map<string, { name: string; points: TestPoint[] }>();
  for (const a of db.attempts.filter((x) => x.studentId === studentId && x.status === 'SUBMITTED')) {
    const t = db.tests.find((x) => x.id === a.testId);
    const c = t ? classById(db, t.classId) : undefined;
    if (!t || !c || t.type !== 'MODULE') continue;
    const sl = subjectLevelOf(db, c);
    const g = groups.get(sl.id) ?? { name: sl.name, points: [] };
    g.points.push({ t, pct: attemptResult(db, t, a).pct, at: a.submittedAt ?? t.closes });
    groups.set(sl.id, g);
  }
  return [...groups.entries()].map(([id, g]) => ({ id, name: g.name, points: g.points.sort((x, y) => x.at.localeCompare(y.at)) }));
}

function writingMarks(db: DB, studentId: string) {
  const out: { h: Homework; sub: Submission; points: number; max: number; className: string }[] = [];
  for (const sub of db.submissions.filter((s) => s.studentId === studentId)) {
    if (homeworkState(sub) !== 'FEEDBACK') continue;
    const h = db.homework.find((x) => x.id === sub.homeworkId);
    const sc = writingScore(db, sub);
    if (!h || !sc) continue;
    out.push({ h, sub, ...sc, className: classById(db, h.classId)?.name ?? '' });
  }
  return out.sort((a, b) => (b.sub.marking?.publishedAt ?? '').localeCompare(a.sub.marking?.publishedAt ?? ''));
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : 0);
const pctText = (n: number) => `${Math.round(n * 10) / 10}%`;

/* ---------- Scores ---------- */

export function ScoresView({
  db,
  studentId,
  startIndex = 1,
  links = true,
  who,
}: {
  db: DB;
  studentId: string;
  startIndex?: number;
  /** Links into the student's own work (off for parents) */
  links?: boolean;
  /** "Zara" when someone else is looking */
  who?: string;
}) {
  const groups = testScores(db, studentId);
  const writing = writingMarks(db, studentId);
  const idx = (n: number) => String(startIndex + n).padStart(2, '0');
  return (
    <>
      <Section
        index={idx(0)}
        title="Test scores"
        description={`${who ? `${who}’s` : 'Your'} online test results over time, one chart per subject.`}
      >
        {groups.length ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {groups.map((g) => (
              <li key={g.id} className="min-w-0">
                <SubjectScores name={g.name} points={g.points} links={links} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={ChartNoAxesCombined}
            title="No test scores yet"
            body={who ? `Scores appear here after ${who} submits an online test.` : 'Scores appear here after you submit an online test.'}
          />
        )}
      </Section>
      <Section index={idx(1)} title="Writing" description="Marks for writing homework, once the tutor has published feedback.">
        {writing.length ? (
          <Card>
            <ul>
              {writing.map((w) => {
                const inner = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm font-medium text-ink', links && 'transition-colors duration-150 group-hover:text-accent')}>
                        {w.h.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {w.className} · Feedback {fmtShort(w.sub.marking?.publishedAt)}
                      </span>
                    </span>
                    <ScoreText points={w.points} max={w.max} className="min-w-14 text-right" />
                  </>
                );
                return (
                  <li key={w.sub.id} className="border-b border-line last:border-0">
                    {links ? (
                      <Link href={`/homework/${w.h.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5">
                        {inner}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-3 sm:px-5">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <EmptyState icon={PenLine} title="No writing marked yet" body="Marks appear here when a tutor publishes feedback." />
        )}
      </Section>
    </>
  );
}

function SubjectScores({ name, points, links }: { name: string; points: TestPoint[]; links: boolean }) {
  const headingId = React.useId();
  const mean = avg(points.map((p) => p.pct));
  const latest = points[points.length - 1];
  return (
    <Card as="article" className="flex h-full flex-col p-4 sm:p-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={headingId} className="font-serif text-lg font-medium tracking-tight text-ink">
          {name}
        </h3>
        {points.length > 1 ? (
          <p className="text-xs text-muted">
            {plural(points.length, 'test')} · average <span className="tabular font-mono text-ink-2">{mean}%</span> · latest{' '}
            <span className="tabular font-mono text-ink-2">{pctText(latest.pct)}</span>
          </p>
        ) : null}
      </div>
      {points.length > 1 ? (
        <>
          <ScoreChart
            className="mt-3"
            label={`${name} test scores`}
            summary={`${plural(points.length, 'test')} from ${fmtDate(points[0].at)} to ${fmtDate(latest.at)}. Average ${mean}%, latest ${pctText(latest.pct)}.`}
            points={points.map((p) => ({ key: p.t.id, label: p.t.title, date: p.at, value: p.pct }))}
          />
          <table className="mt-4 w-full text-[0.8125rem]">
            <caption className="sr-only">{name} test scores as a table</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 pr-3 text-left font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
                  Test
                </th>
                <th scope="col" className="hidden py-2 pr-3 text-left font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted sm:table-cell">
                  Submitted
                </th>
                <th scope="col" className="py-2 text-right font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.t.id} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-normal text-ink">
                    {links ? (
                      <Link href={`/tests/${p.t.id}/result`} className="record-link font-normal">
                        {p.t.title}
                      </Link>
                    ) : (
                      p.t.title
                    )}
                    <span className="block text-xs text-muted sm:hidden">{fmtShort(p.at)}</span>
                  </th>
                  <td className="tabular hidden whitespace-nowrap py-2 pr-3 text-ink-2 sm:table-cell">{fmtDate(p.at)}</td>
                  <td className="py-2 text-right">
                    <ScoreText pct={Math.round(p.pct * 10) / 10} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        /* One test is a number, not a trend */
        <div className="mt-4 flex flex-1 flex-col justify-between gap-4 rounded-xl border border-line bg-paper p-4">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <ScoreText pct={Math.round(latest.pct * 10) / 10} size="lg" className="text-4xl" />
            <p className="min-w-0 text-right text-sm">
              {links ? (
                <Link href={`/tests/${latest.t.id}/result`} className="record-link font-normal">
                  {latest.t.title}
                </Link>
              ) : (
                <span className="text-ink">{latest.t.title}</span>
              )}
              <span className="block text-xs text-muted">Submitted {fmtDate(latest.at)}</span>
            </p>
          </div>
          <p className="text-xs text-muted">One test so far. Complete another to see a trend.</p>
        </div>
      )}
    </Card>
  );
}

/* ---------- Line chart ---------- */

type ChartPoint = { key: string; label: string; date: string; value: number };

function useWidth<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [w, setW] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(Math.round(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
  One series, 0–100%. Thin accent line with a faint wash, markers ringed in
  the card colour, recessive gridlines at 0/50/100, values labelled on the
  points (all of them up to six, otherwise first, last, lowest and highest).
  Each point takes focus and hover, showing the test, date and score.
*/
export function ScoreChart({ points, label, summary, className }: { points: ChartPoint[]; label: string; summary: string; className?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = React.useState<number | null>(null);
  const titleId = React.useId();
  const descId = React.useId();
  const H = 200;
  const pad = { l: 40, r: 18, t: 26, b: 30 };
  const innerW = Math.max(0, width - pad.l - pad.r);
  const innerH = H - pad.t - pad.b;
  const n = points.length;
  const x = (i: number) => pad.l + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.t + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
  const values = points.map((p) => p.value);
  const lo = values.indexOf(Math.min(...values));
  const hi = values.indexOf(Math.max(...values));
  const labelled = (i: number) => n <= 6 || i === 0 || i === n - 1 || i === lo || i === hi;
  const dateLabelled = (i: number) => n <= 4 || i === 0 || i === n - 1;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const area = n > 1 ? `${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z` : '';

  const nearest = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const px = clientX - r.left;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    });
    return best;
  };

  const tip = active != null ? points[active] : null;
  const tipLeft = active != null ? Math.max(8, Math.min(width - 8 - 176, x(active) - 88)) : 0;

  return (
    <div ref={ref} className={cn('relative w-full', className)} style={{ height: H }}>
      {width ? (
        <svg
          width={width}
          height={H}
          role="group"
          aria-labelledby={titleId}
          aria-describedby={descId}
          className="block overflow-visible"
          onPointerMove={(e) => setActive(nearest(e.clientX, e.currentTarget))}
          onPointerLeave={() => setActive(null)}
        >
          <title id={titleId}>{label}</title>
          <desc id={descId}>{summary}</desc>
          {[0, 50, 100].map((v) => (
            <g key={v} aria-hidden="true">
              <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.l - 8} y={y(v) + 3.5} textAnchor="end" fontSize={11} fill="var(--muted)" fontFamily="var(--font-geist-mono)">
                {v}%
              </text>
            </g>
          ))}
          {area ? <path d={area} fill="var(--accent)" fillOpacity={0.08} aria-hidden="true" /> : null}
          {n > 1 ? <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" /> : null}
          {active != null ? (
            <line x1={x(active)} x2={x(active)} y1={pad.t - 6} y2={y(0)} stroke="var(--line-strong)" strokeWidth={1} aria-hidden="true" />
          ) : null}
          {points.map((p, i) => (
            <g
              key={p.key}
              role="img"
              tabIndex={0}
              aria-label={`${p.label}, ${fmtDate(p.date)}: ${pctText(p.value)}`}
              onFocus={() => setActive(i)}
              onBlur={() => setActive((a) => (a === i ? null : a))}
              className="outline-none"
            >
              <circle cx={x(i)} cy={y(p.value)} r={14} fill="transparent" />
              {active === i ? <circle cx={x(i)} cy={y(p.value)} r={8.5} fill="none" stroke="var(--accent)" strokeWidth={1.5} /> : null}
              <circle cx={x(i)} cy={y(p.value)} r={4.5} fill="var(--accent)" stroke="var(--card)" strokeWidth={2} />
              {labelled(i) ? (
                <text
                  x={x(i)}
                  y={y(p.value) - 11}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--ink-2)"
                  fontFamily="var(--font-geist-mono)"
                  aria-hidden="true"
                >
                  {Math.round(p.value)}%
                </text>
              ) : null}
              {dateLabelled(i) ? (
                <text
                  x={x(i)}
                  y={H - 8}
                  textAnchor={n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle'}
                  dx={n > 1 && i === 0 ? -6 : n > 1 && i === n - 1 ? 6 : 0}
                  fontSize={11}
                  fill="var(--muted)"
                  fontFamily="var(--font-geist-mono)"
                  aria-hidden="true"
                >
                  {fmtShort(p.date)}
                </text>
              ) : null}
            </g>
          ))}
        </svg>
      ) : null}
      {tip && active != null ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 w-44 rounded-lg border border-line bg-card px-3 py-2 shadow-pop"
          style={{ left: tipLeft, top: Math.max(0, y(tip.value) - 74) }}
        >
          <p className="truncate text-xs font-medium text-ink">{tip.label}</p>
          <p className="mt-0.5 flex items-center justify-between text-xs text-muted">
            <span>{fmtShort(tip.date)}</span>
            <span className="tabular font-mono font-medium text-ink">{pctText(tip.value)}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Topics ---------- */

type TopicsLayout = 'map' | 'table';

export function TopicsView({
  db,
  studentId,
  startIndex = 1,
  practiceLinks = true,
}: {
  db: DB;
  studentId: string;
  startIndex?: number;
  /** Tiles and rows that start practice on their topic (off for parents) */
  practiceLinks?: boolean;
  /** Kept for callers; the views no longer need the name */
  who?: string;
}) {
  const rows = mastery(db, studentId);
  const groups = new Map<string, typeof rows>();
  for (const r of rows) groups.set(r.topic.subjectLevelId, [...(groups.get(r.topic.subjectLevelId) ?? []), r]);
  const subjects = [...groups.keys()].map((id) => db.subjectLevels.find((s) => s.id === id)!).filter(Boolean);
  const focus = rows
    .filter((r) => r.total > 0 && (r.band === 'STARTING' || r.band === 'BUILDING' || r.band === 'NOT_ENOUGH'))
    .sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total)
    .slice(0, 3);
  const idx = (n: number) => String(startIndex + n).padStart(2, '0');
  const hasQuestions = (topicId: string) => db.questions.some((q) => q.topicIds.includes(topicId));
  const [view, setView] = React.useState<TopicsLayout>('map');
  const uid = React.useId();

  if (!rows.length) {
    return <EmptyState icon={Target} title="No topics yet" body="Topics appear once there are classes with tests or practice." />;
  }

  return (
    <>
      {focus.length ? (
        <Section index={idx(0)} title="Worth practising next">
          <ul className="grid gap-3 xl:grid-cols-3">
            {focus.map((r) => (
              <li key={r.topic.id} className="min-w-0">
                <FeaturedTopic
                  row={r}
                  subject={db.subjectLevels.find((s) => s.id === r.topic.subjectLevelId)?.name}
                  href={practiceLinks && hasQuestions(r.topic.id) ? `/practice/${r.topic.subjectLevelId}?topic=${r.topic.id}` : undefined}
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section
        index={idx(focus.length ? 1 : 0)}
        title="Every topic"
        actions={
          <Segmented<TopicsLayout>
            ariaLabel="Show topics as"
            value={view}
            onValueChange={setView}
            options={[
              {
                value: 'map',
                label: (
                  <>
                    <LayoutGrid className="size-3.5" aria-hidden="true" />
                    Map
                  </>
                ),
              },
              {
                value: 'table',
                label: (
                  <>
                    <Table2 className="size-3.5" aria-hidden="true" />
                    Table
                  </>
                ),
              },
            ]}
          />
        }
      >
        <div className="flex flex-col gap-8">
          {subjects.map((sl) => {
            const group = groups.get(sl.id)!;
            const banded = group.filter((r) => r.band !== 'NOT_ENOUGH').length;
            return (
              <section key={sl.id} aria-labelledby={`${uid}-${sl.id}`}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 id={`${uid}-${sl.id}`} className="font-serif text-lg font-medium tracking-tight text-ink">
                    {sl.name}
                  </h3>
                  <p className="tabular font-mono text-xs text-muted">
                    {banded} of {plural(group.length, 'topic')} with a band
                  </p>
                </div>
                {view === 'map' ? (
                  <MasteryMap rows={group} label={`${sl.name} topics`} practiceLinks={practiceLinks} hasQuestions={hasQuestions} />
                ) : (
                  <TopicTable rows={group} practiceLinks={practiceLinks} hasQuestions={hasQuestions} caption={`${sl.name} topics`} />
                )}
              </section>
            );
          })}
        </div>
      </Section>
    </>
  );
}

function TopicTable({
  rows,
  practiceLinks,
  hasQuestions,
  caption,
}: {
  rows: ReturnType<typeof mastery>;
  practiceLinks: boolean;
  hasQuestions: (id: string) => boolean;
  caption: string;
}) {
  const pct = (r: (typeof rows)[number]) =>
    r.total ? `${Math.round((r.correct / r.total) * 100)}%` : <span className="font-sans text-xs text-muted">No score</span>;
  const practise = (r: (typeof rows)[number]) =>
    practiceLinks && hasQuestions(r.topic.id) ? (
      <Link href={`/practice/${r.topic.subjectLevelId}?topic=${r.topic.id}`} className="link whitespace-nowrap text-[0.8125rem]">
        Practise<span className="sr-only"> {r.topic.title}</span>
      </Link>
    ) : null;
  const th = 'h-10 px-4 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted';
  return (
    <Card className="overflow-hidden">
      {/* Table from md up */}
      <table className="hidden w-full border-collapse text-[0.8125rem] md:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={cn(th, 'text-left')}>
              Topic
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              Right
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              Score
            </th>
            <th scope="col" className={cn(th, 'text-left')}>
              Band
            </th>
            {practiceLinks ? (
              <th scope="col" className={cn(th, 'text-right')}>
                <span className="sr-only">Practise</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.topic.id} className="border-b border-line last:border-0">
              <th scope="row" className="px-4 py-2.5 text-left font-normal">
                <span className="text-ink">{r.topic.title}</span>
                <span className="ml-2 font-mono text-[0.6875rem] text-muted">{r.topic.code}</span>
              </th>
              <td className="tabular whitespace-nowrap px-4 py-2.5 text-right text-ink-2">
                {r.total ? (
                  <>
                    {r.correct} of {r.total}
                  </>
                ) : (
                  <span className="text-muted">No answers yet</span>
                )}
              </td>
              <td className="tabular px-4 py-2.5 text-right font-mono text-ink">{pct(r)}</td>
              <td className="px-4 py-2.5">
                <span className="flex items-center gap-2.5">
                  <MasteryBadge band={r.band} />
                  <BandMeter band={r.band} />
                </span>
              </td>
              {practiceLinks ? <td className="px-4 py-2.5 text-right">{practise(r)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
      {/* Cards on phones */}
      <ul className="md:hidden" aria-label={caption}>
        {rows.map((r) => (
          <li key={r.topic.id} className="border-b border-line px-4 py-3 last:border-0">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-sm text-ink">
                {r.topic.title}
                <span className="ml-2 font-mono text-[0.6875rem] text-muted">{r.topic.code}</span>
              </p>
              <span className="tabular shrink-0 font-mono text-sm text-ink">{pct(r)}</span>
            </div>
            <p className="tabular mt-0.5 text-xs text-muted">{r.total ? `${r.correct} of ${r.total} right` : 'No answers yet'}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <MasteryBadge band={r.band} />
                <BandMeter band={r.band} />
              </span>
              {practise(r)}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
