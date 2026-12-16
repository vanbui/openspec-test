'use client';

import * as React from 'react';
import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { DataTable, type Column, type Filter } from '@/components/csrm/data-table';
import { JourneyBadge } from '@/components/csrm/journey';
import { RatingBadge, StatusBadge, ratingOrder, type Tone } from '@/components/ui/badge';
import * as R from '@/lib/reports';
import { controlStatusLabel, effLabel, typeLabel } from '@/lib/domain';
import { fmtDate, fmtDateTime, relDays } from '@/lib/format';
import type { Effectiveness } from '@/lib/types';

/*
  The records behind a report: the shared list pattern, with the report's
  filters arriving as active chips so "Clear filters" widens to the whole
  report population.
*/

type Common = { initial: Record<string, string>; caption: string };

const toFilters = <Row,>(fs: R.RowFilter<Row>[]): Filter<Row>[] =>
  fs.map((f, i) => ({ key: f.key, label: f.label, options: f.options, test: f.test, inline: i < 3 }));

const empty = { title: 'No records yet', body: 'Records appear here once they reach this stage.', icon: Inbox };

function TitleCell({ href, number, title }: { href: string; number: string; title: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <Link href={href} className="record-link font-mono text-xs">
        {number}
      </Link>
      <span className="line-clamp-2 text-[0.8125rem] text-ink-2 lg:line-clamp-1">{title}</span>
    </span>
  );
}

const tstatusTone: Record<R.TreatStatus, Tone> = {
  NOT_TRACKED: 'neutral',
  NOT_STARTED: 'neutral',
  IN_PROGRESS: 'info',
  OVERDUE: 'danger',
  COMPLETE: 'success',
};
const bucketTone: Record<R.ExposureBucket, Tone> = {
  OVERDUE: 'danger',
  NOT_STARTED: 'warning',
  IN_PROGRESS: 'info',
  COMPLETE: 'success',
  ACCEPTED: 'neutral',
  UNDECIDED: 'neutral',
};
const effTone: Record<Effectiveness, Tone> = { EFFECTIVE: 'success', PARTIALLY_EFFECTIVE: 'warning', INEFFECTIVE: 'danger', NOT_ASSESSED: 'neutral' };

export function RiskRecords({ rows, filters, initial, caption, treatment }: Common & { rows: R.RiskRow[]; filters: R.RowFilter<R.RiskRow>[]; treatment: boolean }) {
  const columns: Column<R.RiskRow>[] = [
    {
      key: 'risk',
      header: 'Risk',
      card: 'title',
      cell: (x) => <TitleCell href={`/app/risks/${x.id}`} number={x.r.number} title={x.r.title} />,
      sort: (x) => x.r.number,
    },
    { key: 'rating', header: 'Rating', card: 'badge', cell: (x) => <RatingBadge rating={x.rating} />, sort: (x) => ratingOrder.indexOf(x.rating) },
    treatment
      ? {
          key: 'status',
          header: 'Treatment',
          card: 'badge',
          cell: (x) => <StatusBadge tone={tstatusTone[x.tstatus]}>{R.treatStatusLabel[x.tstatus]}</StatusBadge>,
          sort: (x) => x.tstatus,
        }
      : {
          key: 'bucket',
          header: 'Treatment',
          card: 'badge',
          cell: (x) => <StatusBadge tone={bucketTone[x.bucket]}>{R.exposureBuckets.find((b) => b.key === x.bucket)!.label}</StatusBadge>,
          sort: (x) => x.bucket,
        },
    {
      key: 'due',
      header: 'Treatment due',
      card: 'meta',
      cell: (x) =>
        x.r.treatmentResolveDate ? (
          <span className={x.due === 'OVERDUE' ? 'text-danger-fg' : undefined}>
            {fmtDate(x.r.treatmentResolveDate)}
            <span className="sr-only">, </span>
            <span className="hidden text-muted xl:inline"> · {relDays(x.r.treatmentResolveDate)}</span>
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
      sort: (x) => x.r.treatmentResolveDate ?? '9999',
    },
    { key: 'owner', header: treatment ? 'Treatment owner' : 'Risk owner', card: 'meta', cell: (x) => (treatment ? x.treatmentOwner : x.owner), sort: (x) => (treatment ? x.treatmentOwner : x.owner) },
    { key: 'system', header: 'System', card: 'meta', hideBelow: 'lg', cell: (x) => x.systemName, sort: (x) => x.systemName },
    { key: 'assessment', header: 'Assessment', card: 'hide', hideBelow: 'xl', cell: (x) => <span className="font-mono text-xs">{x.assessmentNumber}</span>, sort: (x) => x.assessmentNumber },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(x) => x.id}
      rowHref={(x) => `/app/risks/${x.id}`}
      noun="risk"
      search={{ placeholder: 'Search number or title', text: (x) => `${x.r.number} ${x.r.title}` }}
      filters={toFilters(filters)}
      initialFilters={initial}
      initialSort={{ key: 'rating', dir: 'desc' }}
      empty={empty}
      caption={caption}
    />
  );
}

export function RequestRecords({ rows, filters, initial, caption }: Common & { rows: R.RequestRow[]; filters: R.RowFilter<R.RequestRow>[] }) {
  const columns: Column<R.RequestRow>[] = [
    {
      key: 'request',
      header: 'Request',
      card: 'title',
      cell: (x) => <TitleCell href={`/app/review/requests/${x.id}`} number={x.r.number} title={x.r.title} />,
      sort: (x) => x.r.number,
    },
    { key: 'step', header: 'Step', card: 'badge', cell: (x) => <JourneyBadge j={x.j} />, sort: (x) => x.j.index },
    { key: 'type', header: 'Type', card: 'meta', cell: (x) => typeLabel[x.r.assessmentType], sort: (x) => x.r.assessmentType, hideBelow: 'xl' },
    { key: 'submitted', header: 'Submitted', card: 'meta', cell: (x) => fmtDate(x.r.submittedDate), sort: (x) => x.r.submittedDate ?? '' },
    {
      key: 'waiting',
      header: 'Waiting',
      card: 'meta',
      cell: (x) => (x.current ? `${x.current.days} d in ${x.current.stage}` : <span className="text-muted">—</span>),
      sort: (x) => x.current?.days ?? -1,
    },
    {
      key: 'released',
      header: 'Released',
      card: 'meta',
      cell: (x) => (x.releasedAt ? `${fmtDate(x.releasedAt)} · ${x.totalDays} d` : <span className="text-muted">—</span>),
      sort: (x) => x.releasedAt ?? '',
      hideBelow: 'lg',
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(x) => x.id}
      rowHref={(x) => `/app/review/requests/${x.id}`}
      noun="request"
      search={{ placeholder: 'Search number or title', text: (x) => `${x.r.number} ${x.r.title}` }}
      filters={toFilters(filters)}
      initialFilters={initial}
      initialSort={{ key: 'submitted', dir: 'desc' }}
      empty={empty}
      caption={caption}
    />
  );
}

export function ControlRecords({ rows, filters, initial, caption }: Common & { rows: R.ControlRow[]; filters: R.RowFilter<R.ControlRow>[] }) {
  const columns: Column<R.ControlRow>[] = [
    {
      key: 'control',
      header: 'Control',
      card: 'title',
      cell: (x) => <TitleCell href={`/app/admin/controls/${x.control.id}`} number={x.control.number} title={x.control.name} />,
      sort: (x) => x.control.number,
    },
    { key: 'eff', header: 'Effectiveness', card: 'badge', cell: (x) => <StatusBadge tone={effTone[x.link.effectiveness]}>{effLabel[x.link.effectiveness]}</StatusBadge>, sort: (x) => x.link.effectiveness },
    { key: 'status', header: 'Status', card: 'meta', cell: (x) => controlStatusLabel[x.link.status], sort: (x) => x.link.status },
    {
      key: 'risk',
      header: 'On risk',
      card: 'meta',
      cell: (x) => (
        <Link href={`/app/risks/${x.risk.id}`} className="record-link font-mono text-xs">
          {x.risk.number}
        </Link>
      ),
      sort: (x) => x.risk.number,
    },
    { key: 'rating', header: 'Risk rating', card: 'badge', cell: (x) => <RatingBadge rating={x.rating} />, sort: (x) => ratingOrder.indexOf(x.rating) },
    { key: 'type', header: 'Type', card: 'meta', hideBelow: 'lg', cell: (x) => R.controlTypeLabel[x.control.controlType], sort: (x) => x.control.controlType },
    { key: 'due', header: 'Due', card: 'meta', hideBelow: 'xl', cell: (x) => (x.link.dueDate ? fmtDate(x.link.dueDate) : <span className="text-muted">—</span>), sort: (x) => x.link.dueDate ?? '' },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(x) => x.id}
      noun="control link"
      search={{ placeholder: 'Search control or risk', text: (x) => `${x.control.number} ${x.control.name} ${x.risk.number} ${x.risk.title}` }}
      filters={toFilters(filters)}
      initialFilters={initial}
      initialSort={{ key: 'control', dir: 'asc' }}
      empty={empty}
      caption={caption}
    />
  );
}

const outcomeTone: Record<R.AiOutcome, Tone> = { Completed: 'success', Failed: 'danger', Interrupted: 'warning' };

export function RunRecords({ rows, filters, initial, caption }: Common & { rows: R.AiRun[]; filters: R.RowFilter<R.AiRun>[] }) {
  const columns: Column<R.AiRun>[] = [
    {
      key: 'run',
      header: 'Run',
      card: 'title',
      cell: (x) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[0.8125rem] font-medium text-ink">{x.operation}</span>
          <span className="text-xs text-ink-2">
            <Link href={x.href} className="record-link font-mono">
              {x.subject}
            </Link>{' '}
            · {x.subjectTitle}
          </span>
        </span>
      ),
      sort: (x) => x.operation,
    },
    { key: 'outcome', header: 'Outcome', card: 'badge', cell: (x) => <StatusBadge tone={outcomeTone[x.outcome]}>{x.outcome}</StatusBadge>, sort: (x) => x.outcome },
    { key: 'at', header: 'Started', card: 'meta', cell: (x) => fmtDateTime(x.at), sort: (x) => x.at },
    { key: 'analyst', header: 'Analyst', card: 'meta', cell: (x) => x.analyst, sort: (x) => x.analyst },
    {
      key: 'proposals',
      header: 'Proposals',
      card: 'meta',
      cell: (x) => {
        const p = x.proposals;
        const total = p.accepted + p.edited + p.rejected + p.pending;
        if (!total) return <span className="text-muted">{x.failure ? 'None, run did not finish' : '—'}</span>;
        return `${p.accepted + p.edited} kept · ${p.rejected} rejected${p.pending ? ` · ${p.pending} waiting` : ''}`;
      },
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(x) => x.id}
      rowHref={(x) => x.href}
      noun="AI run"
      search={{ placeholder: 'Search record number', text: (x) => `${x.subject} ${x.subjectTitle} ${x.operation}` }}
      filters={toFilters(filters)}
      initialFilters={initial}
      initialSort={{ key: 'at', dir: 'desc' }}
      empty={empty}
      caption={caption}
    />
  );
}
