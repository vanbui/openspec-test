'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlarmClock, AlertTriangle, BellOff, Clock3, type LucideIcon } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { AnalystOnly } from '@/components/csrm/gates';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { DotField } from '@/components/csrm/dot-field';
import { EmptyState } from '@/components/csrm/page';
import { RatingBadge, StatusBadge, ratingOrder, type Tone } from '@/components/ui/badge';
import { deriveAlerts, type Alert } from '@/lib/domain';
import { fmtDate, relDays, TODAY } from '@/lib/format';
import { useDB } from '@/lib/store';

/*
  Alerts are derived, never stored: each one clears itself when its record
  changes. One list, grouped by urgency in the quick views, filtered by kind
  and rating.
*/

const urgency: Record<Alert['urgency'], { tone: Tone; icon: LucideIcon }> = {
  Overdue: { tone: 'danger', icon: AlarmClock },
  'Due soon': { tone: 'warning', icon: Clock3 },
  'Needs attention': { tone: 'info', icon: AlertTriangle },
};

const kinds: Alert['kind'][] = [
  'Treatment overdue',
  'Treatment due soon',
  'Request overdue',
  'Request due soon',
  'Decision review due',
  'Critical risk not treated',
  'Ineffective control',
];

export default function AlertsPage() {
  return (
    <AnalystOnly>
      <Alerts />
    </AnalystOnly>
  );
}

function Alerts() {
  const db = useDB();
  const alerts = React.useMemo(() => deriveAlerts(db), [db]);
  const overdue = alerts.filter((a) => a.urgency === 'Overdue').length;

  const columns: Column<Alert>[] = [
    {
      key: 'record',
      header: 'Record',
      card: 'title',
      cell: (a) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <Link href={a.href} className="record-link font-mono text-xs">
            {a.record}
          </Link>
          <span className="line-clamp-2 text-[0.8125rem] text-ink-2 lg:line-clamp-1">{a.recordTitle}</span>
        </span>
      ),
      sort: (a) => a.record,
    },
    {
      key: 'urgency',
      header: 'Urgency',
      card: 'badge',
      cell: (a) => (
        <StatusBadge tone={urgency[a.urgency].tone} icon={urgency[a.urgency].icon}>
          {a.urgency}
        </StatusBadge>
      ),
      sort: (a) => ['Overdue', 'Due soon', 'Needs attention'].indexOf(a.urgency),
    },
    { key: 'kind', header: 'Alert', card: 'meta', cell: (a) => a.kind, sort: (a) => a.kind },
    {
      key: 'rating',
      header: 'Rating',
      card: 'badge',
      cell: (a) => (a.rating ? <RatingBadge rating={a.rating} /> : <span className="text-xs text-muted">Request</span>),
      sort: (a) => (a.rating ? ratingOrder.indexOf(a.rating) : -1),
    },
    {
      key: 'date',
      header: 'Date',
      card: 'meta',
      cell: (a) =>
        a.date ? (
          <span className="whitespace-nowrap">
            {fmtDate(a.date)}
            <span className={a.urgency === 'Overdue' ? 'text-danger-fg' : 'text-muted'}> · {relDays(a.date)}</span>
          </span>
        ) : (
          <span className="text-muted">No date</span>
        ),
      sort: (a) => a.date ?? '9999',
    },
  ];

  return (
    <Page>
      <PageHeader
        eyebrow={`As at ${fmtDate(TODAY.toISOString())}`}
        title="Alerts"
        description="Worked out from current records, so an alert clears itself once its record is dealt with."
        meta={
          alerts.length ? (
            <span>
              <span className="tabular font-medium text-ink">{alerts.length}</span> open
              {overdue ? (
                <>
                  , <span className="tabular font-medium text-danger-fg">{overdue}</span> overdue
                </>
              ) : null}
            </span>
          ) : null
        }
      />
      {alerts.length ? (
        <DataTable
          rows={alerts}
          columns={columns}
          rowKey={(a) => a.id}
          rowHref={(a) => a.href}
          noun="alert"
          views={[
            { value: 'all', label: 'All', test: () => true },
            { value: 'Overdue', label: 'Overdue', test: (a) => a.urgency === 'Overdue' },
            { value: 'Due soon', label: 'Due soon', test: (a) => a.urgency === 'Due soon' },
            { value: 'Needs attention', label: 'Needs attention', test: (a) => a.urgency === 'Needs attention' },
          ]}
          search={{ placeholder: 'Search number or title', text: (a) => `${a.record} ${a.recordTitle}` }}
          filters={[
            {
              key: 'kind',
              label: 'Alert',
              inline: true,
              options: kinds.filter((k) => alerts.some((a) => a.kind === k)).map((k) => ({ value: k, label: k })),
              test: (a, v) => a.kind === v,
            },
            {
              key: 'rating',
              label: 'Rating',
              inline: true,
              options: [...ratingOrder].reverse().map((r) => ({ value: r, label: r })),
              test: (a, v) => a.rating === v,
            },
          ]}
          empty={{ title: 'Nothing in this view', body: 'Other views may still have alerts.', icon: BellOff }}
          caption="Alerts"
        />
      ) : (
        <EmptyState
          icon={BellOff}
          title="No alerts"
          body="Nothing is overdue or due soon, and no Critical risk is waiting for treatment."
          texture={<DotField variant="quiet" />}
          className="border-solid border-line bg-card"
        />
      )}
    </Page>
  );
}
