'use client';

import Link from 'next/link';
import { FileStack } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { RatingBadge, StatusBadge } from '@/components/ui/badge';
import { canSee, participantRole } from '@/components/assessment/access';
import { assessmentRisks, highestRating, risksAwaiting, stageInfo } from '@/lib/domain';
import { fmtShort } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import type { Assessment, AssessmentRequest } from '@/lib/types';

type Row = { a: Assessment; r: AssessmentRequest; parts: string[]; waiting: number };

export default function AssessmentsPage() {
  const db = useDB();
  const { me } = useSession();
  const awaiting = risksAwaiting(db, me.id);
  const rows: Row[] = db.assessments
    .filter((a) => a.stage !== 'DRAFTING' && canSee(db, a, { ...me, role: 'requestor' }))
    .map((a) => ({
      a,
      r: db.requests.find((x) => x.id === a.requestId)!,
      parts: participantRole(db, a, me),
      waiting: awaiting.filter((k) => k.assessmentId === a.id).length,
    }));

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Assessment',
      card: 'title',
      sort: (x) => x.a.number,
      cell: (x) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/app/assessments/${x.a.id}`} className="record-link truncate font-medium text-ink">
            {x.r.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">{x.a.number}</span>
        </span>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      card: 'badge',
      sort: (x) => x.a.stage,
      cell: (x) => <StatusBadge tone={stageInfo[x.a.stage].tone}>{x.a.stage === 'ACCEPTANCE_ROUND' ? `Round ${x.a.round} open` : stageInfo[x.a.stage].label}</StatusBadge>,
    },
    {
      key: 'waiting',
      header: 'Waiting on you',
      card: 'meta',
      sort: (x) => x.waiting,
      cell: (x) => (x.waiting ? <span className="text-sm font-medium text-accent">{x.waiting} decision{x.waiting === 1 ? '' : 's'}</span> : <span className="text-sm text-muted">Nothing</span>),
    },
    { key: 'parts', header: 'Your part', hideBelow: 'lg', card: 'meta', cell: (x) => <span className="text-xs text-ink-2">{x.parts.join(' · ')}</span> },
    { key: 'rating', header: 'Highest', card: 'meta', sort: (x) => ['Low', 'Moderate', 'High', 'Critical'].indexOf(highestRating(assessmentRisks(db, x.a.id)) ?? ''), cell: (x) => <RatingBadge rating={highestRating(assessmentRisks(db, x.a.id))} /> },
    { key: 'date', header: 'Released', align: 'right', hideBelow: 'lg', card: 'hide', sort: (x) => x.a.approvalDate ?? '9', cell: (x) => <span className="tabular font-mono text-xs text-ink-2">{x.a.approvalDate ? fmtShort(x.a.approvalDate) : '—'}</span> },
  ];

  return (
    <Page>
      <PageHeader eyebrow="My work" title="Assessments" description="Assessments you requested or hold a decision on." />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.a.id}
        rowHref={(x) => `/app/assessments/${x.a.id}`}
        noun="assessment"
        caption="Your assessments"
        search={{ placeholder: 'Search title or number', text: (x) => `${x.r.title} ${x.a.number}` }}
        views={[
          { value: 'you', label: 'Needs you', test: (x) => x.waiting > 0 },
          { value: 'open', label: 'In progress', test: (x) => x.a.stage !== 'RELEASED' },
          { value: 'released', label: 'Released', test: (x) => x.a.stage === 'RELEASED' },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialView={rows.some((x) => x.waiting) ? 'you' : 'all'}
        initialSort={{ key: 'waiting', dir: 'desc' }}
        empty={{ icon: FileStack, title: 'No assessments here', body: 'Assessments appear once security sends them out for decisions.' }}
      />
    </Page>
  );
}
