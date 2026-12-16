'use client';

import * as React from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { StatusBadge } from '@/components/ui/badge';
import { ProgressMeter } from '@/components/questionnaire/shared';
import { useDB, useSession } from '@/lib/store';
import { progress, questionnaireStatus } from '@/lib/domain';
import { daysFromToday, fmtDate, fmtShort } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { AssessmentRequest, Questionnaire } from '@/lib/types';

type Row = { q: Questionnaire; r: AssessmentRequest; p: ReturnType<typeof progress> };

function Due({ q }: { q: Questionnaire }) {
  if (q.status !== 'RELEASED' || !q.dueDate) return <span className="text-muted">{q.submittedDate ? `Sent ${fmtShort(q.submittedDate)}` : '—'}</span>;
  const n = daysFromToday(q.dueDate);
  return (
    <span className={cn('tabular whitespace-nowrap', n < 0 ? 'font-medium text-danger-fg' : n <= 3 ? 'font-medium text-warning-fg' : 'text-ink-2')}>
      {n < 0 ? `Overdue · ${fmtShort(q.dueDate)}` : fmtDate(q.dueDate)}
    </span>
  );
}

export default function MyQuestionnairesPage() {
  const db = useDB();
  const { me } = useSession();

  // A questionnaire reaches its requestor once security releases it
  const rows: Row[] = React.useMemo(
    () =>
      db.questionnaires
        .filter((q) => q.status !== 'DRAFTING')
        .map((q) => ({ q, r: db.requests.find((r) => r.id === q.requestId)!, p: progress(q) }))
        .filter(({ r }) => r && r.requestorId === me.id),
    [db, me.id],
  );

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Questionnaire',
      card: 'title',
      sort: (x) => x.q.number,
      cell: ({ q, r }) => (
        <div className="min-w-0">
          <Link href={`/app/questionnaires/${q.id}`} className="record-link">
            {r.title}
          </Link>
          <p className="mt-0.5 font-mono text-xs text-muted">
            {q.number} · {r.number}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      card: 'badge',
      sort: (x) => x.q.status,
      cell: ({ q }) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={questionnaireStatus[q.status].tone}>{questionnaireStatus[q.status].label}</StatusBadge>
          {q.status === 'RELEASED' && q.revertReason ? <StatusBadge tone="warning">Returned</StatusBadge> : null}
        </span>
      ),
    },
    {
      key: 'progress',
      header: 'Progress',
      card: 'meta',
      width: '12rem',
      sort: (x) => (x.p.total ? x.p.answered / x.p.total : 0),
      cell: ({ p, q }) =>
        q.status === 'RELEASED' ? (
          <ProgressMeter answered={p.answered} total={p.total} className="w-36 max-md:w-full" label={`${q.number} progress`} />
        ) : (
          <span className="text-ink-2">Complete</span>
        ),
    },
    {
      key: 'due',
      header: 'Due',
      card: 'meta',
      sort: (x) => x.q.dueDate ?? x.q.submittedDate ?? '',
      cell: ({ q }) => <Due q={q} />,
    },
  ];

  const toAnswer = rows.filter((x) => x.q.status === 'RELEASED').length;

  return (
    <Page>
      <PageHeader
        eyebrow="My work"
        title="Questionnaires"
        description="Questions from security about your requests. Answers save as you go, so you can finish later."
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.q.id}
        rowHref={(x) => `/app/questionnaires/${x.q.id}`}
        noun="questionnaire"
        caption="Your questionnaires"
        views={[
          { value: 'open', label: 'To answer', test: (x) => x.q.status === 'RELEASED' },
          { value: 'sent', label: 'Submitted', test: (x) => x.q.status === 'SUBMITTED' || x.q.status === 'REVIEWED' },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialView={toAnswer ? 'open' : 'all'}
        initialSort={{ key: 'due', dir: 'asc' }}
        search={{ placeholder: 'Search questionnaires', text: (x) => `${x.q.number} ${x.r.number} ${x.r.title}` }}
        empty={{
          icon: ClipboardList,
          title: 'No questionnaires here',
          body: 'A questionnaire appears once security releases one for your request.',
        }}
      />
    </Page>
  );
}
