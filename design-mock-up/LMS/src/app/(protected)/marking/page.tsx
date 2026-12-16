'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlarmClock, ArrowRight, Inbox } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { DataTable, type Column } from '@/components/kit/data-table';
import { RoleOnly } from '@/components/kit/gates';
import { BadgeOf, ClassDot, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { classById, classesOfTutor, markingBadge, markingQueue, writingScore } from '@/lib/domain';
import { fmtDateTime, fmtShort } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { lateText, relDue, relTime } from '@/components/teach/data';
import type { Class } from '@/lib/types';

type Row = ReturnType<typeof markingQueue>[number] & {
  cls: Class;
  score: { points: number; max: number } | null;
  late: string | null;
};

type SortKey = 'oldest' | 'newest' | 'due';

const sorts: Record<SortKey, (a: Row, b: Row) => number> = {
  oldest: (a, b) => (a.sub.submittedAt ?? '').localeCompare(b.sub.submittedAt ?? ''),
  newest: (a, b) => (b.sub.submittedAt ?? '').localeCompare(a.sub.submittedAt ?? ''),
  due: (a, b) => a.hw.due.localeCompare(b.hw.due) || (a.sub.submittedAt ?? '').localeCompare(b.sub.submittedAt ?? ''),
};

export default function MarkingPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <Suspense fallback={null}>
        <MarkingQueue />
      </Suspense>
    </RoleOnly>
  );
}

function MarkingQueue() {
  usePageTitle('Marking');
  const db = useDB();
  const { me } = useSession();
  const params = useSearchParams();
  const classParam = params.get('class') ?? '';
  const hwParam = params.get('homework') ?? '';
  const studentParam = params.get('student') ?? '';
  const stateParam = params.get('state');
  const initialView = stateParam === 'ready-to-publish' || stateParam === 'published' ? stateParam : 'to-mark';
  const initialFilters = React.useMemo(() => {
    const f: Record<string, string> = {};
    if (classParam) f.class = classParam;
    if (hwParam) f.homework = hwParam;
    if (studentParam) f.student = studentParam;
    return f;
  }, [classParam, hwParam, studentParam]);
  const [sort, setSort] = React.useState<SortKey>('oldest');

  const classes = classesOfTutor(db, me.id);
  const rows: Row[] = markingQueue(db, me.id)
    .map((x) => ({
      ...x,
      cls: classById(db, x.hw.classId)!,
      score: x.state === 'PUBLISHED' ? writingScore(db, x.sub) : null,
      late: x.sub.submittedAt ? lateText(x.sub.submittedAt, x.hw.due) : null,
    }))
    .sort(sorts[sort]);

  const q = classParam ? `?class=${classParam}` : '';
  const href = (r: Row) => `/marking/${r.sub.id}${q}`;
  const oldest = rows
    .filter((r) => r.state === 'TO_MARK' && (!classParam || r.hw.classId === classParam))
    .sort(sorts.oldest)[0];

  const homeworkOptions = [...new Map(rows.map((r) => [r.hw.id, r.hw])).values()]
    .sort((a, b) => a.classId.localeCompare(b.classId) || a.due.localeCompare(b.due))
    .map((h) => ({ value: h.id, label: h.title }));
  const studentOptions = [...new Map(rows.map((r) => [r.student.id, r.student])).values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ value: p.id, label: p.name }));

  const columns: Column<Row>[] = [
    {
      key: 'student',
      header: 'Student',
      card: 'title',
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <Link href={href(r)} className="record-link truncate">
            {r.student.name}
          </Link>
          <span className="mt-0.5 text-xs text-muted md:hidden">
            {r.hw.title} · {r.cls.name}
          </span>
        </span>
      ),
    },
    {
      key: 'homework',
      header: 'Homework',
      card: 'hide',
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-ink">{r.hw.title}</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <ClassDot hue={r.cls.hue} />
            {r.cls.name}
          </span>
        </span>
      ),
    },
    {
      key: 'submitted',
      header: 'Submitted',
      card: 'meta',
      cell: (r) => (
        <span className="whitespace-nowrap text-ink-2">
          <span className="sr-only">{fmtDateTime(r.sub.submittedAt)}, </span>
          <span aria-hidden="true">{relTime(r.sub.submittedAt!)}</span>
          {r.late ? (
            <span className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-warning-fg">
              <AlarmClock className="size-3" aria-hidden="true" />
              Late
              <span className="sr-only">{r.late.slice(4)}</span>
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'due',
      header: 'Due',
      card: 'meta',
      cell: (r) => (
        <span className="whitespace-nowrap text-ink-2">
          {fmtShort(r.hw.due)} <span className="text-muted">({relDue(r.hw.due)})</span>
        </span>
      ),
    },
    { key: 'state', header: 'Status', card: 'badge', cell: (r) => <BadgeOf b={markingBadge[r.state]} /> },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      card: 'meta',
      cell: (r) =>
        r.score ? (
          <ScoreText points={r.score.points} max={r.score.max} />
        ) : (
          <span className="text-muted">
            <span aria-hidden="true">—</span>
            <span className="sr-only">Not published</span>
          </span>
        ),
    },
  ];

  return (
    <Page>
      <PageHeader
        title="Marking"
        description="Writing from your classes. Marking saves as you go, and nothing reaches a student until you publish."
        actions={
          oldest ? (
            <Button asChild variant="primary">
              <Link href={href(oldest)}>
                Mark next
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          ) : null
        }
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.sub.id}
        rowHref={href}
        noun="submission"
        caption="Submissions to mark"
        search={{ placeholder: 'Search by student', text: (r) => r.student.name }}
        views={[
          { value: 'to-mark', label: 'To mark', test: (r) => r.state === 'TO_MARK' },
          { value: 'ready-to-publish', label: 'Ready to publish', test: (r) => r.state === 'READY' },
          { value: 'published', label: 'Published', test: (r) => r.state === 'PUBLISHED' },
        ]}
        initialView={initialView}
        initialFilters={initialFilters}
        filters={[
          {
            key: 'class',
            label: 'Class',
            inline: true,
            options: classes.map((c) => ({ value: c.id, label: c.name })),
            test: (r, v) => r.hw.classId === v,
          },
          {
            key: 'student',
            label: 'Student',
            inline: true,
            options: studentOptions,
            test: (r, v) => r.student.id === v,
          },
          {
            key: 'homework',
            label: 'Homework',
            options: homeworkOptions,
            test: (r, v) => r.hw.id === v,
          },
        ]}
        toolbar={
          <div className="w-56">
            <Select
              size="sm"
              aria-label="Sort"
              value={sort}
              onValueChange={(v) => setSort(v)}
              options={[
                { value: 'oldest', label: 'Oldest submitted first' },
                { value: 'newest', label: 'Newest submitted first' },
                { value: 'due', label: 'Due soonest' },
              ]}
              className="rounded-full"
            />
          </div>
        }
        empty={{
          icon: Inbox,
          title: 'Nothing here',
          body: 'Submitted writing lands in To mark, moves to Ready to publish once you start marking, and to Published when you publish.',
        }}
      />
    </Page>
  );
}
