'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Section } from '@/components/csrm/page';
import { RatingBadge, StatusBadge, type Rating } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CountTable, Columns, Figure, HBars, Legend, RangeBars, type Cell } from './charts';
import * as R from '@/lib/reports';
import { daysFromToday, fmtDate, fmtDateTime, plural } from '@/lib/format';
import { journeySteps, residual } from '@/lib/domain';
import type { DB } from '@/lib/types';

export type Values = Record<string, string>;
type Props<Row> = { db: DB; rows: Row[]; scope: Values; months: number; k: R.ReportKey };

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const count = <T,>(rows: T[], test: (r: T) => boolean) => rows.filter(test).length;
const hrefFor = (k: R.ReportKey, scope: Values) => (extra: Values) => R.recordsHref(k, { ...scope, ...extra });

function RecordsLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="quiet" size="sm">
      <Link href={href}>
        {label} <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  );
}

/* Small ranked table with free-form cells, for "most exposed" style lists */
function RankTable({
  caption,
  head,
  rows,
  empty,
}: {
  caption: string;
  head: { label: string; align?: 'right' }[];
  rows: { key: string; cells: React.ReactNode[] }[];
  empty: string;
}) {
  if (!rows.length) return <p className="rounded-2xl border border-line bg-card px-4 py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <div className="scroll-quiet overflow-x-auto rounded-2xl border border-line bg-card">
      <table className="w-full border-collapse text-[0.8125rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {head.map((h) => (
              <th
                key={h.label}
                scope="col"
                className={`h-10 whitespace-nowrap px-4 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted ${h.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              {r.cells.map((c, i) => (
                <td key={i} className={`h-11 px-4 py-2 align-middle text-ink ${head[i]?.align === 'right' ? 'tabular text-right' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RecordTitle({ href, number, title }: { href: string; number: string; title: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <Link href={href} className="record-link font-mono text-xs">
        {number}
      </Link>
      <span className="max-w-[28rem] truncate text-[0.8125rem] text-ink-2" title={title}>
        {title}
      </span>
    </span>
  );
}

/* ---------------- Risk exposure ---------------- */

export function RiskExposure({ db, rows, scope, k }: Props<R.RiskRow>) {
  const href = hrefFor(k, scope);
  const series = R.exposureBuckets.map((b) => ({ key: b.key, label: b.label, color: b.color }));
  const data = R.ratingsHighFirst.map((rt) => ({
    key: rt,
    label: rt,
    values: Object.fromEntries(series.map((s) => [s.key, count(rows, (x) => x.rating === rt && x.bucket === s.key)])),
  }));
  const severe = rows.filter((x) => x.rating === 'Critical' || x.rating === 'High');
  const exposed = severe.filter((x) => ['OVERDUE', 'NOT_STARTED', 'UNDECIDED'].includes(x.bucket)).length;

  const systems = Array.from(new Set(rows.map((x) => x.r.systemId ?? '')))
    .map((id) => {
      const rs = rows.filter((x) => (x.r.systemId ?? '') === id);
      const highest = R.ratingsHighFirst.find((rt) => rs.some((x) => x.rating === rt)) as Rating;
      return { id, name: rs[0].systemName, n: rs.length, highest, overdue: count(rs, (x) => x.bucket === 'OVERDUE') };
    })
    .sort((a, b) => R.ratingsHighFirst.indexOf(a.highest) - R.ratingsHighFirst.indexOf(b.highest) || b.n - a.n)
    .slice(0, 6);

  const assessing = db.risks.filter((r) => {
    const a = db.assessments.find((x) => x.id === r.assessmentId);
    return (
      !r.withdrawn &&
      a?.stage !== 'RELEASED' &&
      (!scope.type || r.riskTypeId === scope.type) &&
      (!scope.system || r.systemId === scope.system) &&
      (!scope.rating || residual(r) === scope.rating)
    );
  });
  const assessingCount = new Set(assessing.map((r) => r.assessmentId)).size;

  return (
    <>
      <Section index="01" title="By rating and treatment" actions={<RecordsLink href={href({})} label={`All ${rows.length}`} />}>
        <Figure
          legend={<Legend series={series} />}
          note={
            <>
              {plural(rows.length, 'open risk')}. {severe.length} rated High or Critical
              {severe.length ? `, ${exposed} of them with no decision, an unstarted treatment or an overdue one.` : '.'}
            </>
          }
        >
          <HBars data={data} series={series} label={`Open released risks by residual rating, split by treatment status. ${rows.length} in total.`} labelWidth={96} />
        </Figure>
        <CountTable
          className="mt-4"
          caption="Open released risks by residual rating and treatment status"
          rowHeader="Rating"
          columns={[...series, { key: 'total', label: 'Total' }]}
          rows={data.map((d) => ({
            key: d.key,
            label: <RatingBadge rating={d.key as Rating} />,
            cells: {
              ...Object.fromEntries(series.map((s) => [s.key, { n: d.values[s.key], href: href({ rating: d.key, treatment: s.key }) } as Cell])),
              total: { n: sum(Object.values(d.values)), href: href({ rating: d.key }) },
            },
          }))}
          total={{
            label: 'All ratings',
            cells: {
              ...Object.fromEntries(series.map((s) => [s.key, { n: count(rows, (x) => x.bucket === s.key), href: href({ treatment: s.key }) } as Cell])),
              total: { n: rows.length, href: href({}) },
            },
          }}
        />
      </Section>

      <Section index="02" title="Most exposed systems" description="Ranked by their highest open rating, then by how many open risks they carry.">
        <RankTable
          caption="Information systems with the most exposure"
          head={[{ label: 'System' }, { label: 'Highest' }, { label: 'Open risks', align: 'right' }, { label: 'Overdue', align: 'right' }]}
          empty="No system carries an open, released risk."
          rows={systems.map((s) => ({
            key: s.id || 'none',
            cells: [
              <span key="n" className="font-medium">
                {s.name}
              </span>,
              <RatingBadge key="r" rating={s.highest} />,
              s.id ? (
                <Link key="c" href={href({ system: s.id })} className="link tabular">
                  {s.n}
                </Link>
              ) : (
                s.n
              ),
              <span key="o" className={s.overdue ? 'font-medium text-danger-fg' : 'text-muted'}>
                {s.overdue}
              </span>,
            ],
          }))}
        />
      </Section>

      <Section index="03" title="Still under assessment">
        <div className="rounded-2xl border border-line bg-card p-4 sm:p-5">
          <p className="text-sm text-ink-2">
            {assessing.length ? (
              <>
                {plural(assessing.length, 'more risk')} sit on {plural(assessingCount, 'assessment')} not yet released. They join this report when
                their assessment is released.
              </>
            ) : (
              'No risks are waiting on an unreleased assessment.'
            )}
          </p>
          {assessing.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {R.ratingsHighFirst.map((rt) => {
                const n = count(assessing, (r) => residual(r) === rt);
                return n ? (
                  <li key={rt} className="flex items-center gap-1.5 text-xs text-ink-2">
                    <RatingBadge rating={rt} /> <span className="tabular">{n}</span>
                  </li>
                ) : null;
              })}
              <li className="ml-auto">
                <RecordsLink href="/app/review/assessments" label="Assessments" />
              </li>
            </ul>
          ) : null}
        </div>
      </Section>
    </>
  );
}

/* ---------------- Treatment performance ---------------- */

export function TreatmentPerformance({ rows, scope, k }: Props<R.RiskRow>) {
  const href = hrefFor(k, scope);
  const series = R.dueStates.map((d) => ({ key: d.key, label: d.label, color: d.color }));
  const data = R.dueStates.map((d) => ({ key: d.key, label: d.label.replace('Due in 14 days', 'Due ≤14 d').replace('No due date', 'No date'), values: { [d.key]: count(rows, (x) => x.due === d.key) } }));
  const statuses = Object.keys(R.treatStatusLabel) as R.TreatStatus[];
  const overdue = rows
    .filter((x) => x.due === 'OVERDUE')
    .sort((a, b) => (a.r.treatmentResolveDate ?? '').localeCompare(b.r.treatmentResolveDate ?? ''));
  const late = count(rows, (x) => x.due === 'OVERDUE');
  return (
    <>
      <Section index="01" title="By due state" actions={<RecordsLink href={href({})} label={`All ${rows.length}`} />}>
        <Figure
          note={
            <>
              {plural(rows.length, 'treatment')}: {late} overdue, {count(rows, (x) => x.due === 'DUE_SOON')} due in the next 14 days,{' '}
              {count(rows, (x) => x.due === 'COMPLETE')} complete.
            </>
          }
        >
          <Columns data={data} series={series} label={`Risk treatments by due state. ${rows.length} in total, ${late} overdue.`} height={210} minColumn={56} />
        </Figure>
        <CountTable
          className="mt-4"
          caption="Risk treatments by due state and treatment status"
          rowHeader="Due state"
          columns={[...statuses.map((s) => ({ key: s, label: R.treatStatusLabel[s] })), { key: 'total', label: 'Total' }]}
          rows={R.dueStates.map((d) => ({
            key: d.key,
            label: (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ backgroundColor: d.color }} />
                {d.label}
              </span>
            ),
            cells: {
              ...Object.fromEntries(statuses.map((s) => [s, { n: count(rows, (x) => x.due === d.key && x.tstatus === s), href: href({ due: d.key, status: s }) } as Cell])),
              total: { n: count(rows, (x) => x.due === d.key), href: href({ due: d.key }) },
            },
          }))}
          total={{
            label: 'All',
            cells: {
              ...Object.fromEntries(statuses.map((s) => [s, { n: count(rows, (x) => x.tstatus === s), href: href({ status: s }) } as Cell])),
              total: { n: rows.length, href: href({}) },
            },
          }}
        />
      </Section>

      <Section index="02" title="Most overdue">
        <RankTable
          caption="Overdue treatments, most overdue first"
          head={[{ label: 'Risk' }, { label: 'Rating' }, { label: 'Treatment owner' }, { label: 'Was due' }, { label: 'Overdue', align: 'right' }]}
          empty="No treatment is overdue."
          rows={overdue.slice(0, 8).map((x) => ({
            key: x.id,
            cells: [
              <RecordTitle key="t" href={`/app/risks/${x.id}`} number={x.r.number} title={x.r.title} />,
              <RatingBadge key="r" rating={x.rating} />,
              <span key="o" className="whitespace-nowrap">
                {x.treatmentOwner}
              </span>,
              <span key="d" className="whitespace-nowrap">
                {fmtDate(x.r.treatmentResolveDate)}
              </span>,
              <span key="n" className="whitespace-nowrap font-medium text-danger-fg">
                {-daysFromToday(x.r.treatmentResolveDate!)} days
              </span>,
            ],
          }))}
        />
      </Section>
    </>
  );
}

/* ---------------- Assessment throughput ---------------- */

export function AssessmentThroughput({ rows, scope, k, months }: Props<R.RequestRow>) {
  const href = hrefFor(k, scope);
  const ms = R.lastMonths(months);
  const series = [
    { key: 'submitted', label: 'Requests submitted', color: 'var(--info-fg)' },
    { key: 'released', label: 'Assessments released', color: 'var(--success-fg)' },
  ];
  const per = ms.map((m) => ({
    m,
    submitted: count(rows, (x) => !!x.r.submittedDate && R.monthKey(x.r.submittedDate) === m.key),
    released: count(rows, (x) => !!x.releasedAt && R.monthKey(x.releasedAt) === m.key),
  }));
  const data = per.map((p) => ({ key: p.m.key, label: p.m.label, sublabel: p.m.showYear ? p.m.year : undefined, values: { submitted: p.submitted, released: p.released } }));
  const durations = rows.map((x) => x.totalDays).filter((n): n is number => n !== null);
  const med = R.median(durations);
  const steps = journeySteps.slice(1, 5);
  const open = rows.filter((x) => x.j.index > 0 && x.j.index < 5);
  return (
    <>
      <Section index="01" title="In and out, by month" actions={<RecordsLink href={href({})} label={`All ${rows.length}`} />}>
        <Figure
          legend={<Legend series={series} />}
          note={
            <>
              {sum(per.map((p) => p.submitted))} submitted and {sum(per.map((p) => p.released))} released in the last {months} months.
              {med !== null ? ` Median ${med} days from submission to release, across ${plural(durations.length, 'released assessment')}.` : ''}
            </>
          }
        >
          <Columns data={data} series={series} mode="group" label={`Requests submitted and assessments released per month over the last ${months} months.`} />
        </Figure>
        <CountTable
          className="mt-4"
          caption="Requests submitted and assessments released per month"
          rowHeader="Month"
          columns={series}
          rows={[...per].reverse().map((p) => ({
            key: p.m.key,
            label: R.monthLabel(p.m.key),
            cells: {
              submitted: { n: p.submitted, href: href({ submitted: p.m.key }) },
              released: { n: p.released, href: href({ released: p.m.key }) },
            },
          }))}
          total={{
            label: `Last ${months} months`,
            cells: { submitted: { n: sum(per.map((p) => p.submitted)) }, released: { n: sum(per.map((p) => p.released)) } },
          }}
        />
      </Section>

      <Section index="02" title="Where open requests sit" description="Open requests by journey step and who holds them now.">
        <CountTable
          caption="Open requests by journey step and holder"
          rowHeader="Step"
          columns={[
            { key: 'analyst', label: 'With security' },
            { key: 'requestor', label: 'With requestor' },
            { key: 'participants', label: 'With risk owners' },
            { key: 'total', label: 'Total' },
          ]}
          rows={steps.map((s) => ({
            key: s,
            label: s,
            cells: {
              analyst: { n: count(open, (x) => x.j.step === s && x.j.holder === 'analyst') },
              requestor: { n: count(open, (x) => x.j.step === s && x.j.holder === 'requestor') },
              participants: { n: count(open, (x) => x.j.step === s && x.j.holder === 'participants') },
              total: { n: count(open, (x) => x.j.step === s), href: href({ step: s }) },
            },
          }))}
          total={{
            label: 'All open',
            cells: {
              analyst: { n: count(open, (x) => x.j.holder === 'analyst') },
              requestor: { n: count(open, (x) => x.j.holder === 'requestor') },
              participants: { n: count(open, (x) => x.j.holder === 'participants') },
              total: { n: open.length },
            },
          }}
        />
      </Section>
    </>
  );
}

/* ---------------- Control effectiveness ---------------- */

export function ControlEffectiveness({ rows, scope, k }: Props<R.ControlRow>) {
  const href = hrefFor(k, scope);
  const series = R.effectivenessSeries.map((s) => ({ key: s.key, label: s.label, color: s.color }));
  const data = R.controlStatuses.map((st) => ({
    key: st.key,
    label: st.label,
    values: Object.fromEntries(series.map((s) => [s.key, count(rows, (x) => x.link.status === st.key && x.link.effectiveness === s.key)])),
  }));
  const working = count(rows, (x) => x.link.effectiveness === 'EFFECTIVE');
  const assessed = count(rows, (x) => x.link.effectiveness !== 'NOT_ASSESSED');
  const controls = Array.from(new Set(rows.map((x) => x.control.id))).map((id) => {
    const rs = rows.filter((x) => x.control.id === id);
    return { c: rs[0].control, rs };
  });
  controls.sort((a, b) => b.rs.length - a.rs.length || a.c.number.localeCompare(b.c.number));
  return (
    <>
      <Section index="01" title="By status and effectiveness" actions={<RecordsLink href={href({})} label={`All ${rows.length}`} />}>
        <Figure
          legend={<Legend series={series} />}
          note={
            <>
              {plural(rows.length, 'control link')} on open risks. {assessed} assessed, {working} of them effective.
              {count(rows, (x) => x.link.status === 'PLANNED')
                ? ` ${count(rows, (x) => x.link.status === 'PLANNED')} planned and not yet in place.`
                : ''}
            </>
          }
        >
          <HBars data={data} series={series} label={`Controls on open risks by implementation status, split by effectiveness. ${rows.length} links in total.`} labelWidth={110} />
        </Figure>
        <CountTable
          className="mt-4"
          caption="Controls on open risks by implementation status and effectiveness"
          rowHeader="Status"
          columns={[...series, { key: 'total', label: 'Total' }]}
          rows={data.map((d) => ({
            key: d.key,
            label: d.label,
            cells: {
              ...Object.fromEntries(series.map((s) => [s.key, { n: d.values[s.key], href: href({ status: d.key, eff: s.key }) } as Cell])),
              total: { n: sum(Object.values(d.values)), href: href({ status: d.key }) },
            },
          }))}
          total={{
            label: 'All statuses',
            cells: {
              ...Object.fromEntries(series.map((s) => [s.key, { n: count(rows, (x) => x.link.effectiveness === s.key), href: href({ eff: s.key }) } as Cell])),
              total: { n: rows.length, href: href({}) },
            },
          }}
        />
      </Section>

      <Section index="02" title="By control">
        <CountTable
          caption="Each control's links to open risks by effectiveness"
          rowHeader="Control"
          columns={[...series, { key: 'total', label: 'Risks' }]}
          rows={controls.map(({ c, rs }) => ({
            key: c.id,
            label: (
              <span className="flex min-w-0 flex-col">
                <Link href={`/app/admin/controls/${c.id}`} className="record-link font-mono text-xs">
                  {c.number}
                </Link>
                <span className="max-w-[18rem] truncate text-xs font-normal text-ink-2" title={c.name}>
                  {c.name}
                </span>
              </span>
            ),
            cells: {
              ...Object.fromEntries(series.map((s) => [s.key, { n: count(rs, (x) => x.link.effectiveness === s.key) } as Cell])),
              total: { n: rs.length },
            },
          }))}
        />
      </Section>
    </>
  );
}

/* ---------------- Risk trend ---------------- */

export function RiskTrend({ rows, scope, k, months }: Props<R.RiskRow>) {
  const href = hrefFor(k, scope);
  const ms = R.lastMonths(months);
  const stackOrder: Rating[] = ['Low', 'Moderate', 'High', 'Critical'];
  const series = stackOrder.map((r) => ({ key: r, label: r, color: R.ratingColor[r], hatch: r === 'Critical' }));
  const per = ms.map((m) => ({
    m,
    values: Object.fromEntries(stackOrder.map((rt) => [rt, count(rows, (x) => x.rating === rt && R.openAt(x, m.end))])) as Record<Rating, number>,
  }));
  const totals = per.map((p) => sum(Object.values(p.values)));
  const first = totals[0];
  const last = totals[totals.length - 1];
  const diff = last - first;
  const severeNow = per[per.length - 1].values.Critical + per[per.length - 1].values.High;
  return (
    <Section index="01" title="Open risks at each month end" actions={<RecordsLink href={href({})} label={`All ${rows.length}`} />}>
      <Figure
        legend={<Legend series={[...series].reverse()} />}
        note={
          <>
            {last} open now, {diff === 0 ? 'the same as' : `${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} from`} the end of {R.monthLabel(ms[0].key)}. {severeNow} rated High
            or Critical. Each risk counts at its current residual rating.
          </>
        }
      >
        <Columns
          data={per.map((p) => ({ key: p.m.key, label: p.m.label, sublabel: p.m.showYear ? p.m.year : undefined, values: p.values }))}
          series={series}
          label={`Open released risks at the end of each month over the last ${months} months, stacked by residual rating. ${last} open now.`}
        />
      </Figure>
      <CountTable
        className="mt-4"
        caption="Open released risks at the end of each month by residual rating"
        rowHeader="Month end"
        columns={[...[...series].reverse(), { key: 'total', label: 'Total' }]}
        rows={[...per].reverse().map((p, i) => ({
          key: p.m.key,
          label: i === 0 ? `${R.monthLabel(p.m.key)} (to date)` : R.monthLabel(p.m.key),
          cells: {
            ...Object.fromEntries(stackOrder.map((rt) => [rt, { n: p.values[rt], href: href({ month: p.m.key, rating: rt }) } as Cell])),
            total: { n: sum(Object.values(p.values)), href: href({ month: p.m.key }) },
          },
        }))}
      />
    </Section>
  );
}

/* ---------------- Cycle times ---------------- */

export function CycleTimes({ rows, scope, k }: Props<R.RequestRow>) {
  const href = hrefFor(k, scope);
  const stats = R.cycleStages.map((s) => {
    const done = rows.flatMap((x) => x.spans.filter((sp) => sp.stage === s && !!sp.end));
    const waiting = rows.filter((x) => x.current?.stage === s);
    return {
      s,
      done: done.length,
      median: R.median(done.map((d) => d.days)),
      longest: done.length ? Math.max(...done.map((d) => d.days)) : null,
      waiting: waiting.length,
    };
  });
  const slowest = rows
    .flatMap((x) => x.spans.map((sp) => ({ x, sp })))
    .sort((a, b) => b.sp.days - a.sp.days)
    .slice(0, 6);
  const bottleneck = [...stats].filter((s) => s.median !== null).sort((a, b) => (b.median ?? 0) - (a.median ?? 0))[0];
  return (
    <>
      <Section index="01" title="Time in each step" actions={<RecordsLink href={href({})} label={`All ${rows.length}`} />}>
        <Figure
          legend={
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-2" aria-label="Legend">
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-4 rounded-[3px] bg-accent" /> Median days
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-full border-2 border-ink-2" /> Longest
              </li>
            </ul>
          }
          note={
            bottleneck ? (
              <>
                Requests wait longest in {bottleneck.s}: a median of {bottleneck.median} days ({R.cycleStageHelp[bottleneck.s].toLowerCase()}). Finished steps only;
                open waits are in Queue ageing.
              </>
            ) : (
              'No step has finished yet.'
            )
          }
        >
          <RangeBars
            rows={stats.map((s) => ({ key: s.s, label: s.s, median: s.median, longest: s.longest, color: 'var(--accent)' }))}
            label={`Median and longest days per step. ${stats.map((s) => `${s.s}: median ${s.median ?? 'none'}, longest ${s.longest ?? 'none'}`).join('; ')}.`}
          />
        </Figure>
        <CountTable
          className="mt-4"
          caption="Days in each step"
          rowHeader="Step"
          columns={[
            { key: 'done', label: 'Finished' },
            { key: 'median', label: 'Median days' },
            { key: 'longest', label: 'Longest days' },
            { key: 'waiting', label: 'Waiting now' },
          ]}
          rows={stats.map((s) => ({
            key: s.s,
            label: (
              <span className="flex flex-col">
                <span>{s.s}</span>
                <span className="text-xs font-normal text-muted">{R.cycleStageHelp[s.s]}</span>
              </span>
            ),
            cells: {
              done: { n: s.done, href: href({ passed: s.s }) },
              median: s.median === null ? { n: 0, text: '—' } : { n: s.median },
              longest: s.longest === null ? { n: 0, text: '—' } : { n: s.longest },
              waiting: { n: s.waiting, href: href({ waiting: s.s }) },
            },
          }))}
        />
      </Section>

      <Section index="02" title="Queue ageing" description="Open requests by the step they wait in and how long they have waited there.">
        <CountTable
          caption="Open requests by step and days waiting"
          rowHeader="Waiting in"
          columns={[...R.ageBands.map((b) => ({ key: b.key, label: b.label })), { key: 'total', label: 'Total' }]}
          rows={R.cycleStages.map((s) => ({
            key: s,
            label: s,
            cells: {
              ...Object.fromEntries(
                R.ageBands.map((b) => [b.key, { n: count(rows, (x) => x.current?.stage === s && R.bandFor(x.current.days) === b.key), href: href({ waiting: s, band: b.key }) } as Cell]),
              ),
              total: { n: count(rows, (x) => x.current?.stage === s), href: href({ waiting: s }) },
            },
          }))}
        />
      </Section>

      <Section index="03" title="Slowest">
        <RankTable
          caption="The longest single steps, finished or still open"
          head={[{ label: 'Request' }, { label: 'Step' }, { label: 'From' }, { label: 'Days', align: 'right' }]}
          empty="Nothing to rank yet."
          rows={slowest.map(({ x, sp }) => ({
            key: `${x.id}-${sp.stage}`,
            cells: [
              <RecordTitle key="t" href={`/app/review/requests/${x.id}`} number={x.r.number} title={x.r.title} />,
              <span key="s" className="flex items-center gap-2 whitespace-nowrap">
                {sp.stage}
                {!sp.end ? <StatusBadge tone="warning">Still waiting</StatusBadge> : null}
              </span>,
              <span key="f" className="whitespace-nowrap">
                {fmtDate(sp.start)}
              </span>,
              <span key="d" className="font-medium">
                {sp.days}
              </span>,
            ],
          }))}
        />
      </Section>
    </>
  );
}

/* ---------------- AI assistance ---------------- */

export function AiAssistance({ rows, scope, k }: Props<R.AiRun>) {
  const href = hrefFor(k, scope);
  const series = R.proposalSeries.map((s) => ({ key: s.key, label: s.label, color: s.color }));
  const ops: R.AiOperation[] = ['Generate questionnaire', 'Draft assessment'];
  const data = ops.map((op) => {
    const rs = rows.filter((x) => x.operation === op);
    return {
      key: op,
      label: op === 'Generate questionnaire' ? 'Questions' : 'Risks',
      values: Object.fromEntries(series.map((s) => [s.key, sum(rs.map((x) => x.proposals[s.key as keyof R.AiRun['proposals']]))])),
    };
  });
  const all = sum(data.flatMap((d) => Object.values(d.values)));
  const kept = sum(data.map((d) => d.values.accepted + d.values.edited));
  const decided = all - sum(data.map((d) => d.values.pending));
  const outcomes: R.AiOutcome[] = ['Completed', 'Failed', 'Interrupted'];
  const failed = rows.filter((x) => x.outcome !== 'Completed');
  return (
    <>
      <Section index="01" title="What analysts did with proposals" actions={<RecordsLink href={href({})} label={`All ${rows.length} runs`} />}>
        <Figure
          legend={<Legend series={series} />}
          note={
            decided ? (
              <>
                {Math.round((kept / decided) * 100)}% of reviewed proposals were kept, {sum(data.map((d) => d.values.edited))} of them after an edit.{' '}
                {sum(data.map((d) => d.values.pending))} still wait for an analyst.
              </>
            ) : (
              'No proposal has been reviewed yet.'
            )
          }
        >
          <HBars data={data} series={series} label={`AI proposals by what analysts did with them. ${all} proposals, ${kept} kept.`} labelWidth={96} />
        </Figure>
        <CountTable
          className="mt-4"
          caption="AI proposals by operation and what analysts did with them"
          rowHeader="Proposed"
          columns={[...series, { key: 'total', label: 'Total' }]}
          rows={data.map((d) => ({
            key: d.key,
            label: d.label,
            cells: {
              ...Object.fromEntries(series.map((s) => [s.key, { n: d.values[s.key] } as Cell])),
              total: { n: sum(Object.values(d.values)), href: href({ operation: d.key }) },
            },
          }))}
        />
      </Section>

      <Section index="02" title="Runs by outcome">
        <CountTable
          caption="AI runs by operation and outcome"
          rowHeader="Operation"
          columns={[...outcomes.map((o) => ({ key: o, label: o })), { key: 'total', label: 'Total' }]}
          rows={ops.map((op) => ({
            key: op,
            label: op,
            cells: {
              ...Object.fromEntries(outcomes.map((o) => [o, { n: count(rows, (x) => x.operation === op && x.outcome === o), href: href({ operation: op, outcome: o }) } as Cell])),
              total: { n: count(rows, (x) => x.operation === op), href: href({ operation: op }) },
            },
          }))}
        />
      </Section>

      <Section index="03" title="Failed runs">
        {failed.length ? (
          <ul className="overflow-hidden rounded-2xl border border-line bg-card">
            {failed.map((x) => (
              <li key={x.id} className="flex flex-col gap-1 border-b border-line px-4 py-3.5 last:border-0 sm:px-5">
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <StatusBadge tone={x.outcome === 'Failed' ? 'danger' : 'warning'}>{x.outcome}</StatusBadge>
                  <span>{x.operation}</span>
                  <span aria-hidden="true">·</span>
                  <Link href={x.href} className="record-link font-mono">
                    {x.subject}
                  </Link>
                  <span aria-hidden="true">·</span>
                  <time dateTime={x.at}>{fmtDateTime(x.at)}</time>
                </p>
                <p className="text-sm text-ink-2">{x.failure}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-line bg-card px-4 py-6 text-center text-sm text-muted">No AI run failed or was interrupted in this period.</p>
        )}
      </Section>
    </>
  );
}
