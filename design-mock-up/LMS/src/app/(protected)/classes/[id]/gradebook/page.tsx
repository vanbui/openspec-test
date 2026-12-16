'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { AlarmClock, ArrowUp, BookOpen, CheckCircle2, MoveHorizontal, Users } from 'lucide-react';
import { Card, EmptyState, Page, PageHeader, Section } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { ClassDot } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { Checkbox, Select } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { classById, gradebookCell, gradebookColumns, personById, type GradebookColumn } from '@/lib/domain';
import { fmtDateTime, fmtShort, plural } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Class, DB, Person } from '@/lib/types';
import { CellBadge } from '@/components/teach/cell-badge';
import {
  cellBadge,
  cellGroup,
  cellHref,
  cellPct,
  cellRank,
  groupOrder,
  isDone,
  kindText,
  mean,
  needsFollowUp,
  round1,
  scoreOf,
  type Cell,
  type CellGroup,
} from '@/components/teach/data';
import { useOverflow } from '@/components/teach/use-overflow';

export default function GradebookPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <Suspense fallback={null}>
        <Gradebook />
      </Suspense>
    </RoleOnly>
  );
}

function Gradebook() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const column = params.get('column');
  const db = useDB();
  const { me } = useSession();
  const c = classById(db, id);
  const mine = !!c && c.tutorIds.includes(me.id);
  const cols = mine ? gradebookColumns(db, c.id) : [];
  const col = column ? cols.find((x) => x.id === column) : undefined;
  usePageTitle(!mine ? 'Gradebook' : col ? `Students for ${col.title}` : `${c!.name} gradebook`);
  if (!c || !mine) return <RecordNotFound noun="class" back="/classes" backLabel="Back to classes" />;
  if (column && !col) {
    return <RecordNotFound noun="item" back={`/classes/${c.id}/gradebook`} backLabel="Show the whole gradebook" />;
  }
  if (col) return <ColumnView db={db} c={c} col={col} />;
  return <Matrix db={db} c={c} cols={cols} />;
}

/* ---------- Helpers ---------- */

const students = (db: DB, c: Class) =>
  c.studentIds.map((sid) => personById(db, sid)).filter((p): p is Person => !!p);

function columnSummary(col: GradebookColumn, cells: Cell[]) {
  const done = cells.filter((x) => isDone(x.state)).length;
  if (col.kind === 'WRITING') {
    const pts = cells.filter((x) => x.state === 'PUBLISHED').map((x) => scoreOf(x)).filter((x): x is number => x != null);
    const avg = mean(pts);
    return { done, avg: avg == null ? null : `${round1(avg)} / ${col.max}`, spoken: avg == null ? null : `${round1(avg)} out of ${col.max}` };
  }
  if (col.kind === 'TEST') {
    const pcts = cells.map((x) => cellPct(col, x)).filter((x): x is number => x != null);
    const avg = mean(pcts);
    return { done, avg: avg == null ? null : `${round1(avg)}%`, spoken: avg == null ? null : `${round1(avg)} percent` };
  }
  return { done: null, avg: null, spoken: null };
}

const thBase = 'border-b border-line bg-card px-3 py-2.5 font-normal';

/* ---------- The whole gradebook ---------- */

function Matrix({ db, c, cols }: { db: DB; c: Class; cols: GradebookColumn[] }) {
  const [sort, setSort] = React.useState('name');
  const [followOnly, setFollowOnly] = React.useState(false);
  const [scrollRef, scroll] = useOverflow<HTMLDivElement>('x');
  const sortId = React.useId();

  const rows = students(db, c).map((p) => {
    const cells = cols.map((col) => gradebookCell(db, col, p.id));
    const pcts = cells.map((cell, i) => cellPct(cols[i], cell)).filter((x): x is number => x != null);
    return { p, cells, avg: mean(pcts), follow: cells.filter((x) => needsFollowUp(x.state)).length };
  });
  const summaries = cols.map((col, i) =>
    columnSummary(
      col,
      rows.map((r) => r.cells[i]),
    ),
  );
  const classAvg = mean(rows.map((r) => r.avg).filter((x): x is number => x != null));
  const followCount = rows.filter((r) => r.follow).length;

  const sortCol = sort.startsWith('col:') ? cols.findIndex((x) => `col:${x.id}` === sort) : -1;
  const shown = rows
    .filter((r) => !followOnly || r.follow > 0)
    .sort((a, b) => {
      const byName = a.p.name.localeCompare(b.p.name);
      if (sort === 'avg-asc') return (a.avg ?? 101) - (b.avg ?? 101) || byName;
      if (sort === 'avg-desc') return (b.avg ?? -1) - (a.avg ?? -1) || byName;
      if (sortCol >= 0) return cellRank(cols[sortCol], a.cells[sortCol]) - cellRank(cols[sortCol], b.cells[sortCol]) || byName;
      return byName;
    });

  const base = `/classes/${c.id}/gradebook`;
  const header = (
    <PageHeader
      crumbs={[{ label: 'Classes', href: '/classes' }, { label: c.name, href: `/classes/${c.id}` }, { label: 'Gradebook' }]}
      eyebrow={
        <span className="inline-flex items-center gap-1.5">
          <ClassDot hue={c.hue} />
          {c.name}
        </span>
      }
      title="Gradebook"
      description={
        rows.length && cols.length
          ? `${plural(rows.length, 'student')} and ${plural(cols.length, 'homework or test', 'homework and tests')}, in module order.`
          : undefined
      }
      actions={
        <Button asChild variant="outline">
          <Link href={`/marking?class=${c.id}`}>Marking for this class</Link>
        </Button>
      }
    />
  );

  if (!rows.length || !cols.length) {
    return (
      <Page>
        {header}
        <EmptyState
          icon={!rows.length ? Users : BookOpen}
          title={!rows.length ? 'No students in this class yet' : 'This class has no homework or tests yet'}
          body={!rows.length ? 'Students appear here once the centre enrols them.' : 'Homework and tests appear here as the centre adds them to modules.'}
          action={
            <Button asChild variant="outline">
              <Link href={`/classes/${c.id}`}>Back to the class</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  return (
    <Page>
      {header}

      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="flex w-full flex-col gap-1.5 sm:w-64">
            <label htmlFor={sortId} className="text-xs font-medium text-ink-2">
              Sort by
            </label>
            <Select
              id={sortId}
              size="sm"
              value={sort}
              onValueChange={setSort}
              className="rounded-full"
              options={[
                { value: 'name', label: 'Student name' },
                { value: 'avg-asc', label: 'Average, lowest first' },
                { value: 'avg-desc', label: 'Average, highest first' },
                ...cols.filter((x) => x.kind !== 'OFFLINE').map((x) => ({ value: `col:${x.id}`, label: x.title })),
              ]}
            />
          </div>
          <div className="pb-1.5">
            <Checkbox
              checked={followOnly}
              onCheckedChange={setFollowOnly}
              label={`Needs follow-up (${followCount})`}
            />
          </div>
        </div>
        <p className="text-xs text-muted" aria-live="polite">
          {sortCol >= 0 ? 'Missing work first, then the lowest score. ' : ''}
          {followOnly ? `${plural(shown.length, 'student')} shown of ${rows.length}` : plural(rows.length, 'student')}
        </p>
      </div>

      {scroll.overflows ? (
        <p className="mb-2 flex items-center gap-1.5 text-xs text-muted">
          <MoveHorizontal className="size-3.5" aria-hidden="true" />
          Scroll the table sideways to see every column.
        </p>
      ) : null}

      {shown.length ? (
        <div
          ref={scrollRef}
          role="region"
          aria-labelledby="gb-caption"
          tabIndex={0}
          className={cn(
            'scroll-quiet relative max-h-[min(72dvh,46rem)] overflow-auto rounded-2xl border border-line bg-card',
            scroll.overflows && !scroll.atEnd && 'scroll-fade-end',
          )}
        >
          <table className="w-full min-w-max border-separate border-spacing-0 text-[0.8125rem]">
            <caption id="gb-caption" className="sr-only">
              {c.name} gradebook: one row per student, one column per homework and test
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  aria-sort={sort === 'name' ? 'ascending' : undefined}
                  className={cn(thBase, 'sticky left-0 top-0 z-30 w-40 min-w-40 border-r text-left align-bottom sm:min-w-48')}
                >
                  <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Student</span>
                </th>
                {cols.map((col, i) => (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={sortCol === i ? 'ascending' : undefined}
                    className={cn(thBase, 'sticky top-0 z-20 min-w-[9.5rem] max-w-[13rem] text-left align-bottom')}
                  >
                    <span className="block font-mono text-[0.625rem] uppercase tracking-[0.08em] text-muted">
                      {kindText[col.kind]} · {fmtShort(col.due)}
                    </span>
                    <Link href={`${base}?column=${col.id}`} className="record-link mt-1 line-clamp-2 leading-snug">
                      {col.title}
                    </Link>
                    <span className="mt-1 flex items-center gap-2 text-[0.6875rem] text-muted">
                      <span>{col.kind === 'WRITING' ? `out of ${col.max}` : col.kind === 'TEST' ? 'percent' : 'in class'}</span>
                      {col.kind !== 'OFFLINE' ? (
                        <Link href={col.href} className="link text-[0.6875rem]">
                          {col.kind === 'WRITING' ? 'Overview' : 'Insights'}
                          <span className="sr-only">: {col.title}</span>
                        </Link>
                      ) : null}
                      {sortCol === i ? <ArrowUp className="size-3 text-ink" aria-hidden="true" /> : null}
                    </span>
                  </th>
                ))}
                <th
                  scope="col"
                  aria-sort={sort.startsWith('avg') ? (sort === 'avg-asc' ? 'ascending' : 'descending') : undefined}
                  className={cn(thBase, 'sticky top-0 z-20 min-w-[6rem] text-right align-bottom')}
                >
                  <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Average</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.p.id}>
                  <th scope="row" className="sticky left-0 z-10 border-b border-r border-line bg-card px-3 py-2 text-left font-normal">
                    <Link href={`/students/${r.p.id}`} className="record-link block truncate">
                      {r.p.name}
                    </Link>
                    {r.follow ? (
                      <span className="mt-0.5 flex items-center gap-1 text-[0.6875rem] font-medium text-warning-fg">
                        <AlarmClock className="size-3" aria-hidden="true" />
                        {r.follow} to follow up
                      </span>
                    ) : null}
                  </th>
                  {r.cells.map((cell, i) => {
                    const href = cellHref(cols[i], cell);
                    return (
                      <td key={cols[i].id} className="border-b border-line px-3 py-2 align-middle">
                        <CellBadge b={cellBadge(db, cols[i], cell)} href={href} label={href ? `${r.p.name}, ${cols[i].title}` : undefined} />
                      </td>
                    );
                  })}
                  <td className="tabular border-b border-line px-3 py-2 text-right font-mono text-ink">
                    {r.avg != null ? (
                      `${Math.round(r.avg)}%`
                    ) : (
                      <span className="text-muted">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">No scores yet</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="sticky bottom-0 left-0 z-30 border-r border-t border-line bg-paper px-3 py-2.5 text-left align-top font-normal">
                  <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Class</span>
                </th>
                {summaries.map((s, i) => (
                  <td key={cols[i].id} className="sticky bottom-0 z-20 border-t border-line bg-paper px-3 py-2.5 align-top text-xs text-ink-2">
                    {s.done == null ? (
                      <span className="text-muted">Recorded in class</span>
                    ) : (
                      <>
                        <span className="tabular block">
                          <span className="font-medium text-ink">
                            {s.done}/{rows.length}
                          </span>{' '}
                          done
                        </span>
                        <span className="tabular block text-muted">
                          {s.avg ? (
                            <>
                              Average <span aria-hidden="true">{s.avg}</span>
                              <span className="sr-only">{s.spoken}</span>
                            </>
                          ) : (
                            'No scores yet'
                          )}
                        </span>
                      </>
                    )}
                  </td>
                ))}
                <td className="tabular sticky bottom-0 z-20 border-t border-line bg-paper px-3 py-2.5 text-right align-top font-mono text-xs text-ink">
                  {classAvg != null ? `${Math.round(classAvg)}%` : '—'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={CheckCircle2}
          title="No one needs following up"
          body="Nobody in this class has a missed test or overdue homework."
          action={<Button onClick={() => setFollowOnly(false)}>Show everyone</Button>}
        />
      )}

      <p className="mt-3 max-w-3xl text-xs text-muted">
        Average is each student’s published writing and submitted tests, as a percentage. Drafts stay hidden until a student
        submits. Choose a column title to see who is behind on that item.
      </p>
    </Page>
  );
}

/* ---------- One item: who is where ---------- */

const groupHint: Record<CellGroup, string> = {
  'Not done': 'Missed, overdue, or not submitted yet.',
  'In progress': 'Started the test and not submitted yet.',
  'Waiting for you': 'Submitted and waiting for your marking or publishing.',
  Done: 'Published or submitted.',
  Offline: 'Recorded in class, not online.',
};

function ColumnView({ db, c, col }: { db: DB; c: Class; col: GradebookColumn }) {
  const base = `/classes/${c.id}/gradebook`;
  const rows = students(db, c).map((p) => {
    const cell = gradebookCell(db, col, p.id);
    return { p, cell, b: cellBadge(db, col, cell), href: cellHref(col, cell), group: cellGroup(cell.state) };
  });
  const summary = columnSummary(
    col,
    rows.map((r) => r.cell),
  );
  const groups = groupOrder
    .map((g) => ({ g, items: rows.filter((r) => r.group === g).sort((a, b) => a.p.name.localeCompare(b.p.name)) }))
    .filter((x) => x.items.length);

  return (
    <Page width="read">
      <PageHeader
        crumbs={[
          { label: 'Classes', href: '/classes' },
          { label: c.name, href: `/classes/${c.id}` },
          { label: 'Gradebook', href: base },
          { label: col.title },
        ]}
        eyebrow={`${kindText[col.kind]} · ${col.kind === 'WRITING' ? 'Due' : 'Closes'} ${fmtDateTime(col.due)}`}
        title={`Students for ${col.title}`}
        description={
          summary.done != null
            ? `${summary.done} of ${rows.length} done${summary.avg ? `, average ${summary.avg}` : ''}.`
            : 'This test happens in class, so results are recorded there.'
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={base}>Show the whole gradebook</Link>
            </Button>
            {col.kind !== 'OFFLINE' ? (
              <Button asChild variant="outline">
                <Link href={col.href}>{col.kind === 'WRITING' ? 'Homework overview' : 'Test insights'}</Link>
              </Button>
            ) : null}
          </>
        }
      />
      <div className="flex flex-col gap-10">
        {groups.map(({ g, items }, i) => (
          <Section key={g} index={String(i + 1).padStart(2, '0')} title={`${g} (${items.length})`} description={groupHint[g]}>
            <Card>
              <ul>
                {items.map((r) => (
                  <li key={r.p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-0 sm:px-5">
                    <Link href={`/students/${r.p.id}`} className="record-link min-w-0 flex-1 text-sm">
                      {r.p.name}
                    </Link>
                    <CellBadge b={r.b} />
                    {r.href && r.cell.state !== 'SUBMITTED' ? (
                      <Button asChild size="sm" variant={r.cell.state === 'TO_MARK' ? 'primary' : 'outline'}>
                        <Link href={r.href}>
                          {r.cell.state === 'TO_MARK' ? 'Mark' : r.cell.state === 'READY' ? 'Review' : 'Open'}
                          <span className="sr-only"> {r.p.name}’s work</span>
                        </Link>
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
        ))}
      </div>
    </Page>
  );
}
