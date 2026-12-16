'use client';

import Link from 'next/link';
import { FileText, Plus } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { HolderText, JourneyBadge, JourneyLine } from '@/components/csrm/journey';
import { DueText } from '@/components/csrm/due';
import { Button } from '@/components/ui/button';
import { journey, journeySteps, typeLabel, type Journey } from '@/lib/domain';
import { ago } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import type { AssessmentRequest } from '@/lib/types';

type Row = { r: AssessmentRequest; j: Journey; mine: boolean };

export default function RequestsPage() {
  const db = useDB();
  const { me } = useSession();
  const rows: Row[] = db.requests
    .filter((r) => r.requestorId === me.id)
    .map((r) => {
      const j = journey(db, r);
      return { r, j, mine: j.holder === 'requestor' || (j.holder === 'participants' && db.risks.some((k) => k.assessmentId === r.assessmentId && (k.ownerId === me.id || k.executiveId === me.id))) };
    });

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Request',
      card: 'title',
      sort: (x) => x.r.number,
      cell: (x) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/app/requests/${x.r.id}`} className="record-link truncate font-medium text-ink">
            {x.r.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">
            {x.r.number} · {typeLabel[x.r.assessmentType]}
          </span>
        </span>
      ),
    },
    {
      key: 'step',
      header: 'Where it is',
      card: 'badge',
      sort: (x) => x.j.index,
      cell: (x) => (
        <span className="flex flex-col items-start gap-1">
          <JourneyBadge j={x.j} mine={x.mine} />
          <HolderText j={x.j} mine={x.mine} />
        </span>
      ),
    },
    { key: 'journey', header: 'Journey', hideBelow: 'xl', card: 'hide', width: '9rem', cell: (x) => <JourneyLine j={x.j} className="w-32" /> },
    { key: 'updated', header: 'Updated', card: 'meta', sort: (x) => x.r.updatedAt, cell: (x) => <span className="text-xs text-ink-2">{ago(x.r.updatedAt)}</span> },
    { key: 'due', header: 'Needed by', card: 'meta', align: 'right', sort: (x) => x.r.dueDate ?? '9', cell: (x) => <DueText due={x.r.dueDate} done={x.j.index === 5} /> },
  ];

  return (
    <Page>
      <PageHeader
        eyebrow="My work"
        title="Requests"
        description="Everything you have asked security to assess, and where each one is."
        actions={
          <Button asChild>
            <Link href="/app/requests/new">
              <Plus aria-hidden="true" />
              New request
            </Link>
          </Button>
        }
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.r.id}
        rowHref={(x) => `/app/requests/${x.r.id}`}
        noun="request"
        caption="Your requests"
        search={{ placeholder: 'Search title or number', text: (x) => `${x.r.title} ${x.r.number}` }}
        views={[
          { value: 'active', label: 'In progress', test: (x) => x.j.index > 0 && x.j.index < 5 },
          { value: 'draft', label: 'Drafts', test: (x) => x.j.index === 0 },
          { value: 'done', label: 'Closed', test: (x) => x.j.index === 5 },
          { value: 'all', label: 'All', test: () => true },
        ]}
        filters={[
          { key: 'step', label: 'Step', inline: true, options: journeySteps.map((s) => ({ value: s, label: s })), test: (x, v) => x.j.step === v },
          { key: 'holder', label: 'With', inline: true, options: [{ value: 'me', label: 'With you' }, { value: 'other', label: 'With others' }], test: (x, v) => (v === 'me' ? x.mine : !x.mine) },
          { key: 'type', label: 'Type', options: Object.entries(typeLabel).map(([value, label]) => ({ value, label })), test: (x, v) => x.r.assessmentType === v },
        ]}
        initialSort={{ key: 'updated', dir: 'desc' }}
        empty={{
          icon: FileText,
          title: 'No requests here',
          body: 'Start one when you are planning a change that touches systems or data.',
          action: (
            <Button asChild variant="outline">
              <Link href="/app/requests/new">New request</Link>
            </Button>
          ),
        }}
      />
    </Page>
  );
}
