'use client';

import Link from 'next/link';
import { ListChecks } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { DueText } from '@/components/csrm/due';
import { RatingBadge } from '@/components/ui/badge';
import { DecisionBadge, TreatmentBadge } from '@/components/risk/risk-bits';
import { decisionState, myRisks, partsOn, residual, treatmentState } from '@/lib/domain';
import { daysFromToday } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import type { Assessment, Risk } from '@/lib/types';

type Row = { k: Risk; a: Assessment; parts: string[]; due: string | null; needs: string | null };

const order = ['Low', 'Moderate', 'High', 'Critical'];

export default function MyRisksPage() {
  const db = useDB();
  const { me } = useSession();
  const rows: Row[] = myRisks(db, me.id).map((k) => {
    const a = db.assessments.find((x) => x.id === k.assessmentId)!;
    const s = decisionState(k, a);
    const t = treatmentState(k);
    let needs: string | null = null;
    if (s === 'awaiting-owner' && k.ownerId === me.id) needs = 'Decide';
    else if (s === 'awaiting-executive' && k.executiveId === me.id) needs = residual(k) === 'Critical' ? 'Decide' : 'Approve';
    else if (a.stage === 'RELEASED' && !k.closureDate && k.decision?.action === 'TREAT' && t !== 'COMPLETE' && (k.treatmentOwnerId === me.id || k.ownerId === me.id)) needs = t === 'OVERDUE' ? 'Overdue' : 'Update';
    else if (a.stage === 'RELEASED' && k.decision?.action === 'ACCEPT' && k.reviewDate && daysFromToday(k.reviewDate) <= 30 && k.ownerId === me.id) needs = 'Review';
    const due = k.decision?.action === 'TREAT' ? k.treatmentResolveDate : k.decision?.action === 'ACCEPT' ? k.reviewDate : null;
    return { k, a, parts: partsOn(k, me.id), due, needs };
  });

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Risk',
      card: 'title',
      sort: (x) => x.k.number,
      cell: (x) => (
        <span className="flex min-w-0 flex-col">
          <Link href={x.a.stage === 'RELEASED' ? `/app/my-risks/${x.k.id}` : `/app/assessments/${x.a.id}#${x.k.id}`} className="record-link truncate font-medium text-ink">
            {x.k.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">
            {x.k.number} · {x.a.number}
          </span>
        </span>
      ),
    },
    { key: 'rating', header: 'Rating', card: 'badge', sort: (x) => order.indexOf(residual(x.k)), cell: (x) => <RatingBadge rating={residual(x.k)} /> },
    {
      key: 'needs',
      header: 'Needs you',
      card: 'meta',
      sort: (x) => (x.needs ? 0 : 1),
      cell: (x) => (x.needs ? <span className={x.needs === 'Overdue' ? 'text-sm font-medium text-danger-fg' : 'text-sm font-medium text-accent'}>{x.needs}</span> : <span className="text-sm text-muted">—</span>),
    },
    { key: 'status', header: 'Status', card: 'meta', cell: (x) => <span className="flex flex-wrap gap-1.5"><DecisionBadge risk={x.k} assessment={x.a} />{treatmentState(x.k) ? <TreatmentBadge risk={x.k} /> : null}</span> },
    { key: 'parts', header: 'Your part', hideBelow: 'xl', card: 'hide', cell: (x) => <span className="text-xs text-ink-2">{x.parts.join(' · ')}</span> },
    { key: 'due', header: 'Due', align: 'right', card: 'meta', sort: (x) => x.due ?? '9', cell: (x) => <DueText due={x.due} done={!!x.k.closureDate || treatmentState(x.k) === 'COMPLETE'} /> },
  ];

  return (
    <Page>
      <PageHeader eyebrow="My work" title="My risks" description="Risks you own, approve or are treating, and what each needs from you." />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.k.id}
        rowHref={(x) => (x.a.stage === 'RELEASED' ? `/app/my-risks/${x.k.id}` : `/app/assessments/${x.a.id}#${x.k.id}`)}
        noun="risk"
        caption="Your risks"
        search={{ placeholder: 'Search title or number', text: (x) => `${x.k.title} ${x.k.number} ${x.a.number}` }}
        views={[
          { value: 'you', label: 'Needs you', test: (x) => !!x.needs },
          { value: 'treating', label: 'Treating', test: (x) => x.k.decision?.action === 'TREAT' && !x.k.closureDate },
          { value: 'accepted', label: 'Accepted', test: (x) => x.k.decision?.action === 'ACCEPT' && !x.k.closureDate },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialView={rows.some((x) => x.needs) ? 'you' : 'all'}
        filters={[
          { key: 'rating', label: 'Rating', inline: true, options: order.map((v) => ({ value: v, label: v })), test: (x, v) => residual(x.k) === v },
          { key: 'part', label: 'Your part', inline: true, options: ['Risk owner', 'Executive approver', 'Treatment owner'].map((v) => ({ value: v, label: v })), test: (x, v) => x.parts.includes(v) },
        ]}
        initialSort={{ key: 'needs', dir: 'asc' }}
        empty={{ icon: ListChecks, title: 'No risks in this view', body: 'Risks appear here once an assessment names you as owner, approver or treatment owner.' }}
      />
    </Page>
  );
}
