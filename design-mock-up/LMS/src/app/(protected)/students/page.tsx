'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlarmClock, TrendingDown, Users } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { DataTable, type Column } from '@/components/kit/data-table';
import { RoleOnly } from '@/components/kit/gates';
import { ClassDot, Meter } from '@/components/kit/lms';
import { StatusBadge } from '@/components/ui/badge';
import { attendanceRate, followUps, followUpText } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Class, Person } from '@/lib/types';
import { attendanceInClasses, currentClasses, tutorStudents } from '@/components/teach/data';

type Row = {
  p: Person;
  classes: Class[];
  rate: number | null;
  sessions: number;
  follow: { missed: number; overdue: number; total: number };
};

/** Below this, attendance shows as a warning */
const LOW = 85;

export default function StudentsPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <Suspense fallback={null}>
        <Students />
      </Suspense>
    </RoleOnly>
  );
}

function Students() {
  usePageTitle('Students');
  const db = useDB();
  const { me } = useSession();
  const params = useSearchParams();
  const classParam = params.get('class') ?? '';
  const initialView = params.get('followUp') === '1' || params.get('view') === 'follow-up' ? 'follow-up' : 'all';
  const initialFilters = React.useMemo(() => (classParam ? { class: classParam } : undefined), [classParam]);

  const classes = currentClasses(db, me.id);
  const classIds = classes.map((c) => c.id);
  const rows: Row[] = tutorStudents(db, me.id).map(({ p, classes: cs }) => {
    const att = attendanceInClasses(db, p.id, classIds);
    return { p, classes: cs, rate: attendanceRate(att), sessions: att.length, follow: followUps(db, me.id, p.id) };
  });
  const years = [...new Set(rows.map((r) => r.p.yearLevel).filter((y): y is number => y != null))].sort((a, b) => a - b);

  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: 'Student',
      card: 'title',
      sort: (r) => r.p.name,
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-3">
          <span
            className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-paper font-mono text-[0.6875rem] text-ink-2"
            aria-hidden="true"
          >
            {r.p.initials}
          </span>
          <span className="min-w-0">
            <Link href={`/students/${r.p.id}`} className="record-link block truncate">
              {r.p.name}
            </Link>
            <span className="block truncate text-xs text-muted">{r.p.school ?? 'School not provided'}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'year',
      header: 'Year',
      card: 'meta',
      sort: (r) => r.p.yearLevel ?? 0,
      cell: (r) => <span className="whitespace-nowrap text-ink-2">{r.p.yearLevel ? `Year ${r.p.yearLevel}` : 'Not provided'}</span>,
    },
    {
      key: 'classes',
      header: 'Classes',
      card: 'meta',
      cell: (r) => (
        <span className="flex flex-col gap-0.5">
          {r.classes.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink-2">
              <ClassDot hue={c.hue} />
              {c.name}
            </span>
          ))}
        </span>
      ),
    },
    {
      key: 'attendance',
      header: 'Attendance',
      card: 'meta',
      sort: (r) => r.rate ?? 101,
      cell: (r) =>
        r.rate == null ? (
          <span className="text-muted">No sessions yet</span>
        ) : (
          <span className="flex min-w-24 flex-col gap-1">
            <span className={r.rate < LOW ? 'inline-flex items-center gap-1 font-medium text-warning-fg' : 'text-ink'}>
              {r.rate < LOW ? <TrendingDown className="size-3.5" aria-hidden="true" /> : null}
              <span className="tabular font-mono">{r.rate}%</span>
              <span className="sr-only">{r.rate < LOW ? ', low' : ''} of {r.sessions} sessions</span>
            </span>
            <Meter value={r.rate} max={100} label={`Attendance ${r.rate}%`} tone={r.rate < LOW ? 'warning' : 'success'} className="hidden w-24 md:block" />
          </span>
        ),
    },
    {
      key: 'follow',
      header: 'Follow-up',
      card: 'badge',
      sort: (r) => -r.follow.total,
      cell: (r) =>
        r.follow.total ? (
          <StatusBadge tone="warning" icon={AlarmClock}>
            {followUpText(r.follow)}
          </StatusBadge>
        ) : (
          <span className="text-xs text-muted">Nothing to follow up</span>
        ),
    },
  ];

  return (
    <Page>
      <PageHeader
        title="Students"
        description="Everyone in your classes this term, with attendance and anything to follow up."
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.p.id}
        rowHref={(r) => `/students/${r.p.id}`}
        noun="student"
        caption="Students in your classes"
        search={{ placeholder: 'Find a student', text: (r) => `${r.p.name} ${r.p.school ?? ''}` }}
        views={[
          { value: 'all', label: 'All', test: () => true },
          { value: 'follow-up', label: 'Needs follow-up', test: (r) => r.follow.total > 0 },
        ]}
        initialView={initialView}
        initialFilters={initialFilters}
        initialSort={{ key: 'name', dir: 'asc' }}
        filters={[
          {
            key: 'class',
            label: 'Class',
            inline: true,
            options: classes.map((c) => ({ value: c.id, label: c.name })),
            test: (r, v) => r.classes.some((c) => c.id === v),
          },
          {
            key: 'year',
            label: 'Year',
            inline: true,
            options: years.map((y) => ({ value: String(y), label: `Year ${y}` })),
            test: (r, v) => String(r.p.yearLevel) === v,
          },
          {
            key: 'attendance',
            label: 'Attendance',
            inline: true,
            options: [{ value: 'low', label: `Below ${LOW}%` }],
            test: (r, v) => v === 'low' && r.rate != null && r.rate < LOW,
          },
        ]}
        empty={{
          icon: Users,
          title: 'No students yet',
          body: 'Students appear here once the centre adds them to your classes.',
        }}
      />
    </Page>
  );
}
