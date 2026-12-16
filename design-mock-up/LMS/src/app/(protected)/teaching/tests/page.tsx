'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ClipboardList } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { DataTable, type Column } from '@/components/kit/data-table';
import { RoleOnly } from '@/components/kit/gates';
import { BadgeOf, ClassDot, Meter } from '@/components/kit/lms';
import { availability, classById, testQuestions } from '@/lib/domain';
import { fmtDuration } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Class, Test } from '@/lib/types';
import { currentClasses, pctText, testStatus, testSummary, windowText } from '@/components/teach/data';

type Row = { t: Test; c: Class; s: ReturnType<typeof testSummary>; questions: number };

const statusRank = { OPEN: 0, UPCOMING: 1, CLOSED: 2, OFFLINE: 3 } as const;

export default function TeachingTestsPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <Suspense fallback={null}>
        <Tests />
      </Suspense>
    </RoleOnly>
  );
}

function Tests() {
  usePageTitle('Tests');
  const db = useDB();
  const { me } = useSession();
  const params = useSearchParams();
  const classParam = params.get('class') ?? '';
  const initialFilters = React.useMemo(() => (classParam ? { class: classParam } : undefined), [classParam]);

  const classes = currentClasses(db, me.id);
  const ids = new Set(classes.map((c) => c.id));
  const rows: Row[] = db.tests
    .filter((t) => t.type === 'MODULE' && ids.has(t.classId))
    .map((t) => ({ t, c: classById(db, t.classId)!, s: testSummary(db, t), questions: testQuestions(db, t).length }))
    .sort(
      (a, b) =>
        statusRank[availability(a.t)] - statusRank[availability(b.t)] ||
        (availability(a.t) === 'CLOSED' ? b.t.closes.localeCompare(a.t.closes) : a.t.opens.localeCompare(b.t.opens)),
    );

  const href = (r: Row) =>
    r.t.delivery === 'OFFLINE' ? `/classes/${r.c.id}/gradebook?column=${r.t.id}` : `/tests/${r.t.id}/insights`;

  const columns: Column<Row>[] = [
    {
      key: 'test',
      header: 'Test',
      card: 'title',
      sort: (r) => r.t.title,
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <Link href={href(r)} className="record-link">
            {r.t.title}
          </Link>
          <span className="mt-0.5 text-xs text-muted">
            {r.t.delivery === 'OFFLINE'
              ? 'In class, no online questions'
              : `${r.questions} questions · ${r.t.durationSec ? fmtDuration(r.t.durationSec) : 'No time limit'}`}
          </span>
        </span>
      ),
    },
    {
      key: 'class',
      header: 'Class',
      card: 'meta',
      sort: (r) => r.c.name,
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink-2">
          <ClassDot hue={r.c.hue} />
          {r.c.name}
        </span>
      ),
    },
    {
      key: 'window',
      header: 'Window',
      card: 'meta',
      sort: (r) => r.t.opens,
      cell: (r) => <span className="whitespace-nowrap text-ink-2">{windowText(r.t.opens, r.t.closes)}</span>,
    },
    { key: 'status', header: 'Status', card: 'badge', cell: (r) => <BadgeOf b={testStatus(r.t)} /> },
    {
      key: 'submitted',
      header: 'Submitted',
      card: 'meta',
      sort: (r) => (r.s.total ? r.s.submitted / r.s.total : 0),
      cell: (r) =>
        r.t.delivery === 'OFFLINE' ? (
          <span className="text-muted">In class</span>
        ) : (
          <span className="flex min-w-24 flex-col gap-1">
            <span className="tabular whitespace-nowrap text-ink">
              {r.s.submitted} of {r.s.total}
              {r.s.inProgress ? <span className="text-muted"> · {r.s.inProgress} in progress</span> : null}
            </span>
            <Meter value={r.s.submitted} max={r.s.total} label={`${r.s.submitted} of ${r.s.total} submitted`} className="hidden w-24 md:block" />
          </span>
        ),
    },
    {
      key: 'mean',
      header: 'Mean',
      align: 'right',
      card: 'meta',
      sort: (r) => r.s.mean ?? -1,
      cell: (r) => <span className="tabular font-mono text-ink">{pctText(r.s.mean)}</span>,
    },
    {
      key: 'links',
      header: 'Open',
      align: 'right',
      card: 'badge',
      cell: (r) =>
        r.t.delivery === 'OFFLINE' ? (
          <Link href={href(r)} className="link whitespace-nowrap text-xs">
            Gradebook
          </Link>
        ) : (
          <span className="inline-flex items-center gap-3 whitespace-nowrap text-xs">
            <Link href={`/tests/${r.t.id}/insights`} className="link">
              Insights<span className="sr-only">: {r.t.title}</span>
            </Link>
            <Link href={`/tests/${r.t.id}/preview`} className="link">
              Preview<span className="sr-only">: {r.t.title}</span>
            </Link>
          </span>
        ),
    },
  ];

  return (
    <Page>
      <PageHeader title="Tests" description="Tests in your classes this term: who has submitted, how they went, and what each test asks." />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.t.id}
        rowHref={href}
        noun="test"
        caption="Tests in your classes"
        search={{ placeholder: 'Search tests', text: (r) => `${r.t.title} ${r.c.name}` }}
        views={[
          { value: 'all', label: 'All', test: () => true },
          { value: 'open', label: 'Open', test: (r) => availability(r.t) === 'OPEN' },
          { value: 'upcoming', label: 'Upcoming', test: (r) => availability(r.t) === 'UPCOMING' },
          { value: 'closed', label: 'Closed', test: (r) => availability(r.t) === 'CLOSED' },
        ]}
        initialFilters={initialFilters}
        filters={[
          {
            key: 'class',
            label: 'Class',
            inline: true,
            options: classes.map((c) => ({ value: c.id, label: c.name })),
            test: (r, v) => r.c.id === v,
          },
        ]}
        empty={{ icon: ClipboardList, title: 'No tests yet', body: 'Tests appear here as the centre adds them to your classes’ modules.' }}
      />
    </Page>
  );
}
