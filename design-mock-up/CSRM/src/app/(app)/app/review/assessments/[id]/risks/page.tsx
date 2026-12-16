'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ListChecks, Undo2, Upload } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { RatingBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { DecisionBadge } from '@/components/risk/risk-bits';
import { reinstateRisk } from '@/lib/actions';
import { assessmentRisks, inherent, personName, residual } from '@/lib/domain';
import { mutate, useDB, useSession } from '@/lib/store';
import type { Risk } from '@/lib/types';

export default function AssessmentRisksPage() {
  return (
    <AnalystOnly>
      <Risks />
    </AnalystOnly>
  );
}

const order = ['Low', 'Moderate', 'High', 'Critical'];

function Risks() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const toast = useToast();
  const a = db.assessments.find((x) => x.id === id);
  if (!a) return <RecordNotFound noun="assessment" back="/app/review/assessments" backLabel="All assessments" />;
  const rows = assessmentRisks(db, a.id, true);

  const columns: Column<Risk>[] = [
    {
      key: 'title',
      header: 'Risk',
      card: 'title',
      sort: (k) => k.number,
      cell: (k) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/app/risks/${k.id}`} className="record-link truncate font-medium text-ink">
            {k.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">{k.number}</span>
        </span>
      ),
    },
    { key: 'state', header: 'Status', card: 'badge', cell: (k) => <DecisionBadge risk={k} assessment={a} /> },
    { key: 'before', header: 'Before', hideBelow: 'lg', card: 'hide', sort: (k) => order.indexOf(inherent(k)), cell: (k) => <RatingBadge rating={inherent(k)} plain /> },
    { key: 'after', header: 'After', card: 'meta', sort: (k) => order.indexOf(residual(k)), cell: (k) => <RatingBadge rating={residual(k)} /> },
    { key: 'owner', header: 'Owner', card: 'meta', sort: (k) => personName(db, k.ownerId), cell: (k) => <span className="text-sm text-ink-2">{personName(db, k.ownerId)}</span> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      card: 'meta',
      cell: (k) =>
        k.withdrawn && a.stage === 'DRAFTING' ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              mutate((d) => reinstateRisk(d, k.id, me.id));
              toast({ tone: 'success', title: `${k.number} reinstated` });
            }}
          >
            <Undo2 aria-hidden="true" />
            Reinstate
          </Button>
        ) : null,
    },
  ];

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Assessments', href: '/app/review/assessments' }, { label: a.number, href: `/app/review/assessments/${a.id}` }, { label: 'Risks' }]}
        eyebrow={`${a.number} · Risks`}
        title="All risks in this assessment"
        description="Including withdrawn risks, which can be reinstated while the assessment is in drafting."
        actions={
          a.stage === 'DRAFTING' ? (
            <Button asChild variant="outline">
              <Link href={`/app/review/assessments/${a.id}/risks/import`}>
                <Upload aria-hidden="true" />
                Import
              </Link>
            </Button>
          ) : null
        }
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(k) => k.id}
        rowHref={(k) => `/app/risks/${k.id}`}
        noun="risk"
        caption={`Risks in ${a.number}`}
        search={{ placeholder: 'Search title or number', text: (k) => `${k.title} ${k.number}` }}
        views={[
          { value: 'active', label: 'Active', test: (k) => !k.withdrawn },
          { value: 'ai', label: 'AI proposed', test: (k) => k.aiProposed && !k.withdrawn },
          { value: 'withdrawn', label: 'Withdrawn', test: (k) => k.withdrawn },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialSort={{ key: 'after', dir: 'desc' }}
        empty={{ icon: ListChecks, title: 'No risks in this view' }}
      />
    </Page>
  );
}
