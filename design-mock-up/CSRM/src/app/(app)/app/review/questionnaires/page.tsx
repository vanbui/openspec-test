'use client';

import * as React from 'react';
import Link from 'next/link';
import { ClipboardList, Sparkles } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { AnalystOnly } from '@/components/csrm/gates';
import { StatusBadge } from '@/components/ui/badge';
import { analystStatus } from '@/components/questionnaire/shared';
import { useDB, useSession } from '@/lib/store';
import { personName, progress } from '@/lib/domain';
import { daysFromToday, fmtShort } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { AssessmentRequest, Questionnaire } from '@/lib/types';

type Row = {
  q: Questionnaire;
  r: AssessmentRequest;
  proposals: number;
  answered: number;
  total: number;
};

function lastMoved(q: Questionnaire) {
  return q.submittedDate ?? q.releasedDate ?? q.generatedDate;
}

export default function ReviewQuestionnairesPage() {
  return (
    <AnalystOnly>
      <ReviewQuestionnaires />
    </AnalystOnly>
  );
}

function ReviewQuestionnaires() {
  const db = useDB();
  const { me } = useSession();

  const rows: Row[] = React.useMemo(
    () =>
      db.questionnaires.map((q) => {
        const p = progress(q);
        return {
          q,
          r: db.requests.find((r) => r.id === q.requestId)!,
          proposals: q.questions.filter((x) => x.proposal).length,
          answered: p.answered,
          total: p.total,
        };
      }),
    [db],
  );

  const analysts = db.people.filter((p) => p.role === 'analyst');

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Questionnaire',
      card: 'title',
      sort: (x) => x.q.number,
      cell: ({ q, r }) => (
        <div className="min-w-0">
          <Link href={`/app/review/questionnaires/${q.id}`} className="record-link">
            {r.title}
          </Link>
          <p className="mt-0.5 font-mono text-xs text-muted">{q.number}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      card: 'badge',
      sort: (x) => ['SUBMITTED', 'DRAFTING', 'RELEASED', 'REVIEWED'].indexOf(x.q.status),
      cell: ({ q }) => <StatusBadge tone={analystStatus[q.status].tone}>{analystStatus[q.status].label}</StatusBadge>,
    },
    {
      key: 'where',
      header: 'Where it stands',
      card: 'meta',
      cell: ({ q, proposals, answered, total }) =>
        q.status === 'DRAFTING' ? (
          proposals ? (
            <span className="inline-flex items-center gap-1 text-warning-fg">
              <Sparkles className="size-3.5" aria-hidden="true" />
              {proposals} AI proposal{proposals === 1 ? '' : 's'} to decide
            </span>
          ) : (
            <span className="text-ink-2">Ready to release</span>
          )
        ) : q.status === 'RELEASED' ? (
          <span className="tabular text-ink-2">
            {answered} of {total} answered
          </span>
        ) : q.status === 'SUBMITTED' ? (
          <span className="text-ink-2">Answers to review</span>
        ) : (
          <span className="text-muted">Assessment drafted</span>
        ),
    },
    {
      key: 'requestor',
      header: 'Requestor',
      card: 'meta',
      hideBelow: 'lg',
      sort: (x) => personName(db, x.r.requestorId),
      cell: ({ r }) => <span className="text-ink-2">{personName(db, r.requestorId)}</span>,
    },
    {
      key: 'analyst',
      header: 'Analyst',
      card: 'hide',
      hideBelow: 'xl',
      sort: (x) => personName(db, x.r.analystId),
      cell: ({ r }) => <span className={r.analystId === me.id ? 'font-medium text-accent' : 'text-ink-2'}>{r.analystId === me.id ? 'You' : personName(db, r.analystId)}</span>,
    },
    {
      key: 'due',
      header: 'Due',
      card: 'meta',
      sort: (x) => x.q.dueDate ?? '9999',
      cell: ({ q }) => {
        if (q.status !== 'RELEASED' || !q.dueDate) return <span className="text-muted">—</span>;
        const n = daysFromToday(q.dueDate);
        return (
          <span className={cn('tabular whitespace-nowrap', n < 0 ? 'font-medium text-danger-fg' : n <= 3 ? 'font-medium text-warning-fg' : 'text-ink-2')}>
            {n < 0 ? `Overdue · ${fmtShort(q.dueDate)}` : fmtShort(q.dueDate)}
          </span>
        );
      },
    },
    {
      key: 'moved',
      header: 'Last moved',
      card: 'hide',
      hideBelow: 'lg',
      align: 'right',
      sort: (x) => lastMoved(x.q),
      cell: ({ q }) => <span className="tabular text-muted">{fmtShort(lastMoved(q))}</span>,
    },
  ];

  const is = (s: Questionnaire['status']) => (x: Row) => x.q.status === s;

  return (
    <Page>
      <PageHeader
        eyebrow="Review"
        title="Questionnaires"
        description="Settle AI-proposed questions before release, follow answers in progress, and review what comes back."
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.q.id}
        rowHref={(x) => `/app/review/questionnaires/${x.q.id}`}
        noun="questionnaire"
        caption="Questionnaires for review"
        views={[
          { value: 'all', label: 'All', test: () => true },
          { value: 'drafting', label: 'Drafting', test: is('DRAFTING') },
          { value: 'released', label: 'With requestor', test: is('RELEASED') },
          { value: 'submitted', label: 'Submitted', test: is('SUBMITTED') },
          { value: 'reviewed', label: 'Reviewed', test: is('REVIEWED') },
        ]}
        initialSort={{ key: 'status', dir: 'asc' }}
        search={{
          placeholder: 'Search number, title or person',
          text: (x) => `${x.q.number} ${x.r.number} ${x.r.title} ${personName(db, x.r.requestorId)} ${personName(db, x.r.analystId)}`,
        }}
        filters={[
          {
            key: 'analyst',
            label: 'Analyst',
            inline: true,
            options: [{ value: 'me', label: 'Assigned to me' }, ...analysts.filter((a) => a.id !== me.id).map((a) => ({ value: a.id, label: a.name }))],
            test: (x, v) => x.r.analystId === (v === 'me' ? me.id : v),
          },
          {
            key: 'due',
            label: 'Due',
            inline: true,
            options: [
              { value: 'overdue', label: 'Overdue' },
              { value: 'week', label: 'Due in 7 days' },
            ],
            test: (x, v) => {
              if (x.q.status !== 'RELEASED' || !x.q.dueDate) return false;
              const n = daysFromToday(x.q.dueDate);
              return v === 'overdue' ? n < 0 : n >= 0 && n <= 7;
            },
          },
        ]}
        empty={{
          icon: ClipboardList,
          title: 'No questionnaires match',
          body: 'Generate one from a request you’ve picked up, or clear the filters.',
        }}
      />
    </Page>
  );
}
