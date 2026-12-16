'use client';

import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { AnalystOnly } from '@/components/csrm/gates';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { JourneyBadge } from '@/components/csrm/journey';
import { DueText } from '@/components/csrm/due';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { pickUp } from '@/lib/actions';
import { analystQueue, critLabel, journeySteps, personName, typeLabel, type Journey } from '@/lib/domain';
import { ago } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import type { AssessmentRequest } from '@/lib/types';

type Row = { r: AssessmentRequest; j: Journey };

export default function ReviewRequestsPage() {
  return (
    <AnalystOnly>
      <Queue />
    </AnalystOnly>
  );
}

function Queue() {
  const db = useDB();
  const { me } = useSession();
  const toast = useToast();
  const rows = analystQueue(db);
  const analysts = db.people.filter((p) => p.role === 'analyst');

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Request',
      card: 'title',
      sort: (x) => x.r.number,
      cell: (x) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/app/review/requests/${x.r.id}`} className="record-link truncate font-medium text-ink">
            {x.r.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">
            {x.r.number} · {personName(db, x.r.requestorId)} · {x.r.businessUnit}
          </span>
        </span>
      ),
    },
    {
      key: 'step',
      header: 'Where it is',
      card: 'badge',
      sort: (x) => x.j.index,
      cell: (x) => {
        const mine = x.j.holder === 'analyst' && x.r.analystId === me.id;
        return (
          <span className="flex flex-col items-start gap-1">
            <JourneyBadge j={x.j} mine={mine} />
            <span className="text-xs text-muted">{x.j.detail}</span>
          </span>
        );
      },
    },
    {
      key: 'analyst',
      header: 'Analyst',
      card: 'meta',
      sort: (x) => personName(db, x.r.analystId),
      cell: (x) =>
        x.r.analystId ? (
          <span className={x.r.analystId === me.id ? 'text-sm font-medium text-accent' : 'text-sm text-ink-2'}>{x.r.analystId === me.id ? 'You' : personName(db, x.r.analystId)}</span>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              mutate((d) => pickUp(d, x.r.id, me.id, me.id));
              toast({ tone: 'success', title: `Picked up ${x.r.number}`, body: 'It is now in Assigned to me.' });
            }}
          >
            Pick up
          </Button>
        ),
    },
    { key: 'crit', header: 'Criticality', hideBelow: 'xl', card: 'hide', sort: (x) => ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'].indexOf(x.r.businessCriticality), cell: (x) => <span className="text-sm text-ink-2">{critLabel[x.r.businessCriticality]}</span> },
    { key: 'submitted', header: 'Submitted', hideBelow: 'lg', card: 'meta', sort: (x) => x.r.submittedDate ?? '', cell: (x) => <span className="text-xs text-ink-2">{x.r.submittedDate ? ago(x.r.submittedDate) : '—'}</span> },
    { key: 'due', header: 'Needed by', align: 'right', card: 'meta', sort: (x) => x.r.dueDate ?? '9', cell: (x) => <DueText due={x.r.dueDate} done={x.j.index === 5} /> },
  ];

  return (
    <Page>
      <PageHeader eyebrow="Review" title="Requests" description="Every submitted request, who holds it and what it needs next." />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.r.id}
        rowHref={(x) => `/app/review/requests/${x.r.id}`}
        noun="request"
        caption="Submitted requests"
        search={{ placeholder: 'Search title, number or requestor', text: (x) => `${x.r.title} ${x.r.number} ${personName(db, x.r.requestorId)}` }}
        views={[
          { value: 'pickup', label: 'Waiting for pick-up', test: (x) => !x.r.analystId && x.j.index < 5 },
          { value: 'mine', label: 'Mine', test: (x) => x.r.analystId === me.id && x.j.index < 5 },
          { value: 'open', label: 'Open', test: (x) => x.j.index < 5 },
          { value: 'closed', label: 'Closed', test: (x) => x.j.index === 5 },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialView="open"
        filters={[
          { key: 'step', label: 'Step', inline: true, options: journeySteps.slice(1).map((s) => ({ value: s, label: s })), test: (x, v) => x.j.step === v },
          { key: 'analyst', label: 'Analyst', inline: true, options: [{ value: 'none', label: 'Nobody yet' }, ...analysts.map((a) => ({ value: a.id, label: a.id === me.id ? 'You' : a.name }))], test: (x, v) => (v === 'none' ? !x.r.analystId : x.r.analystId === v) },
          { key: 'crit', label: 'Criticality', inline: true, options: Object.entries(critLabel).map(([value, label]) => ({ value, label })), test: (x, v) => x.r.businessCriticality === v },
          { key: 'type', label: 'Type', options: Object.entries(typeLabel).map(([value, label]) => ({ value, label })), test: (x, v) => x.r.assessmentType === v },
          { key: 'holder', label: 'With', options: [{ value: 'analyst', label: 'Security' }, { value: 'requestor', label: 'Requestor' }, { value: 'participants', label: 'Risk owners' }], test: (x, v) => x.j.holder === v },
        ]}
        initialSort={{ key: 'due', dir: 'asc' }}
        selectable
        bulkActions={(sel, clear) =>
          sel.some((x) => !x.r.analystId) ? (
            <Button
              size="sm"
              onClick={() => {
                const pick = sel.filter((x) => !x.r.analystId);
                mutate((d) => pick.forEach((x) => pickUp(d, x.r.id, me.id, me.id)));
                toast({ tone: 'success', title: `Picked up ${pick.length} request${pick.length === 1 ? '' : 's'}` });
                clear();
              }}
            >
              Pick up
            </Button>
          ) : (
            <span className="text-xs text-ink-2">Already picked up</span>
          )
        }
        empty={{ icon: Inbox, title: 'Nothing here', body: 'New requests arrive here when a requestor submits them.' }}
      />
    </Page>
  );
}

