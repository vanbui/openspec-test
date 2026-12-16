'use client';

import * as React from 'react';
import Link from 'next/link';
import { Globe, Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge, Tag, type Tone } from '@/components/ui/badge';
import { DataTable, type Column, type Filter } from '@/components/csrm/data-table';
import {
  collections,
  controlTypeLabel,
  deploymentLabel,
  environmentLabel,
  hrefOf,
  lifecycleLabel,
  recordsOf,
  riskCategories,
  usageLine,
  usageOf,
  type AdminRecord,
  type CollectionKey,
  type Usage,
} from '@/lib/admin';
import { classLabel, critLabel } from '@/lib/domain';
import type { DB } from '@/lib/types';

type Row = AdminRecord & { usage: Usage };

const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const yesNo = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];
const flag = (key: string) => (r: Row, v: string) => !!r[key] === (v === 'yes');

export const lifecycleTone: Record<string, Tone> = { NEW: 'info', CHANGED: 'warning', EXISTING: 'neutral', DECOMMISSIONING: 'neutral' };
export const classTone: Record<string, Tone> = { PUBLIC: 'neutral', INTERNAL: 'neutral', RESTRICTED: 'warning', CRITICAL_INFRASTRUCTURE_SENSITIVE: 'danger' };

function NameCell({ r, k, sub }: { r: Row; k: CollectionKey; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <Link href={hrefOf(k, r.id)} className="record-link font-medium text-ink">
        {r.name}
      </Link>
      {sub ? <p className="mt-0.5 truncate text-xs text-muted">{sub}</p> : null}
    </div>
  );
}

const usedCol: Column<Row> = {
  key: 'used',
  header: 'Used in',
  cell: (r) => <span className={r.usage.openRisks.length || r.usage.requests.length ? 'text-ink-2' : 'text-muted'}>{usageLine(r.usage)}</span>,
  sort: (r) => r.usage.openRisks.length * 100 + r.usage.requests.length,
  card: 'meta',
};

function columnsFor(k: CollectionKey, db: DB): Column<Row>[] {
  switch (k) {
    case 'risk-types':
      return [
        { key: 'name', header: 'Name', cell: (r) => <NameCell r={r} k={k} sub={String(r.description ?? '')} />, sort: (r) => r.name, card: 'title', width: '40%' },
        { key: 'category', header: 'Category', cell: (r) => String(r.category ?? '—'), sort: (r) => String(r.category ?? ''), card: 'meta' },
        {
          key: 'controls',
          header: 'Controls',
          cell: (r) => {
            const n = ((r.applicableControlIds as string[] | undefined) ?? []).length;
            return <span className={n ? 'text-ink-2' : 'text-muted'}>{n ? `${n} applicable` : 'None listed'}</span>;
          },
          sort: (r) => ((r.applicableControlIds as string[] | undefined) ?? []).length,
          card: 'meta',
        },
        usedCol,
      ];
    case 'controls':
      return [
        { key: 'number', header: 'Number', cell: (r) => <span className="font-mono text-xs text-ink-2">{String(r.number)}</span>, sort: (r) => String(r.number), card: 'meta', width: '7.5rem' },
        { key: 'name', header: 'Name', cell: (r) => <NameCell r={r} k={k} />, sort: (r) => r.name, card: 'title' },
        { key: 'type', header: 'Type', cell: (r) => <Tag>{controlTypeLabel[r.controlType as keyof typeof controlTypeLabel]}</Tag>, sort: (r) => String(r.controlType), card: 'badge' },
        {
          key: 'framework',
          header: 'Framework',
          cell: (r) => (
            <span className="text-ink-2">
              {String(r.framework)}
              {r.frameworkVersion ? <span className="text-muted"> {String(r.frameworkVersion)}</span> : null}
            </span>
          ),
          sort: (r) => String(r.framework),
          card: 'meta',
        },
        { key: 'ref', header: 'Reference', cell: (r) => <span className="text-ink-2">{String(r.controlReference || '—')}</span>, hideBelow: 'xl', card: 'hide' },
        usedCol,
      ];
    case 'information-systems':
      return [
        { key: 'name', header: 'Name', cell: (r) => <NameCell r={r} k={k} sub={String(r.systemType ?? '')} />, sort: (r) => r.name, card: 'title', width: '28%' },
        {
          key: 'lifecycle',
          header: 'Lifecycle',
          cell: (r) => <StatusBadge tone={lifecycleTone[String(r.lifecycleState)] ?? 'neutral'}>{lifecycleLabel[r.lifecycleState as keyof typeof lifecycleLabel]}</StatusBadge>,
          sort: (r) => String(r.lifecycleState),
          card: 'badge',
        },
        {
          key: 'exposure',
          header: 'Exposure',
          cell: (r) =>
            r.internetFacing ? (
              <StatusBadge tone="warning" icon={Globe}>
                Internet facing
              </StatusBadge>
            ) : (
              <span className="text-muted">Internal</span>
            ),
          sort: (r) => (r.internetFacing ? 0 : 1),
          card: 'badge',
        },
        { key: 'deploy', header: 'Deployment', cell: (r) => <span className="text-ink-2">{deploymentLabel[r.deploymentModel as keyof typeof deploymentLabel]}</span>, sort: (r) => String(r.deploymentModel), card: 'meta', hideBelow: 'lg' },
        { key: 'crit', header: 'Criticality', cell: (r) => <span className="text-ink-2">{critLabel[r.businessCriticality as keyof typeof critLabel]}</span>, sort: (r) => ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'].indexOf(String(r.businessCriticality)), card: 'meta' },
        {
          key: 'owner',
          header: 'Owner',
          cell: (r) => <span className="text-ink-2">{db.people.find((p) => p.id === r.ownerId)?.name ?? <span className="text-muted">Not set</span>}</span>,
          hideBelow: 'xl',
          card: 'hide',
        },
        usedCol,
      ];
    case 'information-assets':
      return [
        { key: 'name', header: 'Name', cell: (r) => <NameCell r={r} k={k} sub={String(r.type ?? '')} />, sort: (r) => r.name, card: 'title', width: '28%' },
        {
          key: 'class',
          header: 'Classification',
          cell: (r) => <StatusBadge tone={classTone[String(r.dataClassification)] ?? 'neutral'}>{classLabel[r.dataClassification as keyof typeof classLabel]}</StatusBadge>,
          sort: (r) => Object.keys(classLabel).indexOf(String(r.dataClassification)),
          card: 'badge',
        },
        {
          key: 'contains',
          header: 'Contains',
          cell: (r) => {
            const t = [r.containsPersonalData && 'Personal', r.containsCreditCardData && 'Card', r.containsLegalData && 'Legal'].filter(Boolean) as string[];
            return t.length ? (
              <span className="flex flex-wrap gap-1">
                {t.map((x) => (
                  <Tag key={x}>{x}</Tag>
                ))}
              </span>
            ) : (
              <span className="text-muted">—</span>
            );
          },
          card: 'badge',
        },
        { key: 'location', header: 'Location', cell: (r) => <span className="text-ink-2">{String(r.location || '—')}</span>, sort: (r) => String(r.location ?? ''), hideBelow: 'lg', card: 'meta' },
        usedCol,
      ];
  }
}

function filtersFor(k: CollectionKey, rows: Row[]): Filter<Row>[] {
  switch (k) {
    case 'risk-types':
      return [{ key: 'category', label: 'Category', inline: true, options: riskCategories.map((c) => ({ value: c, label: c })), test: (r, v) => r.category === v }];
    case 'controls': {
      const frameworks = [...new Set(rows.map((r) => String(r.framework)))].sort();
      return [
        { key: 'framework', label: 'Framework', inline: true, options: frameworks.map((f) => ({ value: f, label: f })), test: (r, v) => r.framework === v },
        { key: 'type', label: 'Type', inline: true, options: opts(controlTypeLabel), test: (r, v) => r.controlType === v },
      ];
    }
    case 'information-systems':
      return [
        { key: 'lifecycle', label: 'Lifecycle', inline: true, options: opts(lifecycleLabel), test: (r, v) => r.lifecycleState === v },
        { key: 'deploy', label: 'Deployment', inline: true, options: opts(deploymentLabel), test: (r, v) => r.deploymentModel === v },
        { key: 'internet', label: 'Internet facing', inline: true, options: yesNo, test: flag('internetFacing') },
        { key: 'env', label: 'Environment', options: opts(environmentLabel), test: (r, v) => r.environment === v },
        { key: 'crit', label: 'Criticality', options: opts(critLabel), test: (r, v) => r.businessCriticality === v },
      ];
    case 'information-assets':
      return [
        { key: 'class', label: 'Classification', inline: true, options: opts(classLabel), test: (r, v) => r.dataClassification === v },
        { key: 'personal', label: 'Personal data', inline: true, options: yesNo, test: flag('containsPersonalData') },
        { key: 'card', label: 'Card data', inline: true, options: yesNo, test: flag('containsCreditCardData') },
        { key: 'legal', label: 'Legal data', options: yesNo, test: flag('containsLegalData') },
      ];
  }
}

export function CollectionTable({ k, db }: { k: CollectionKey; db: DB }) {
  const cfg = collections[k];
  const rows: Row[] = React.useMemo(() => recordsOf(db, k).map((r) => ({ ...r, usage: usageOf(db, k, r.id) })), [db, k]);
  const columns = React.useMemo(() => columnsFor(k, db), [k, db]);
  const filters = React.useMemo(() => filtersFor(k, rows), [k, rows]);
  return (
    <DataTable<Row>
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      rowHref={(r) => hrefOf(k, r.id)}
      noun={cfg.running}
      nounPlural={cfg.runningPlural}
      caption={cfg.plural}
      search={{
        placeholder: `Search ${cfg.runningPlural}`,
        text: (r) => [r.name, r.number, r.description, r.framework, r.controlReference, r.systemType, r.type, r.location, r.category].filter(Boolean).join(' '),
      }}
      views={[
        { value: 'all', label: 'All', test: () => true },
        { value: 'used', label: 'In use', test: (r) => r.usage.openRisks.length + r.usage.requests.length > 0 },
        { value: 'unused', label: 'Not used', test: (r) => r.usage.openRisks.length + r.usage.requests.length === 0 },
      ]}
      filters={filters}
      initialSort={{ key: cfg.naturalKey === 'number' ? 'number' : 'name', dir: 'asc' }}
      empty={{
        icon: cfg.icon,
        title: `No ${cfg.runningPlural} yet`,
        body: `Add one at a time, or import a CSV file.`,
        action: (
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" asChild>
              <Link href={`/app/admin/${k}/new`}>
                <Plus aria-hidden="true" />
                New
              </Link>
            </Button>
            <Button asChild>
              <Link href={`/app/admin/${k}/import`}>
                <Upload aria-hidden="true" />
                Import
              </Link>
            </Button>
          </div>
        ),
      }}
    />
  );
}
