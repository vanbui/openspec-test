'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Printer, SearchX } from 'lucide-react';
import { EmptyState, Page, PageHeader, Skeleton } from '@/components/csrm/page';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Button } from '@/components/ui/button';
import { ReportFilters } from '@/components/reports/report-filters';
import {
  AiAssistance,
  AssessmentThroughput,
  ControlEffectiveness,
  CycleTimes,
  RiskExposure,
  RiskTrend,
  TreatmentPerformance,
  type Values,
} from '@/components/reports/report-views';
import { applyFilters, isReportKey, qs, recordsHref, reportDef, reportSpec, type ReportKey, type RowFilter } from '@/lib/reports';
import { fmtDate, TODAY } from '@/lib/format';
import { useDB } from '@/lib/store';
import type { DB } from '@/lib/types';

export default function ReportPage() {
  return (
    <AnalystOnly>
      <React.Suspense fallback={<ReportSkeleton />}>
        <Report />
      </React.Suspense>
    </AnalystOnly>
  );
}

function ReportSkeleton() {
  return (
    <Page>
      <Skeleton className="mb-3 h-3 w-40" />
      <Skeleton className="mb-8 h-8 w-72" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </Page>
  );
}

const monthly: ReportKey[] = ['risk-trend', 'assessment-throughput'];

function Report() {
  const { reportKey } = useParams<{ reportKey: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const db = useDB();

  if (!isReportKey(reportKey)) return <RecordNotFound noun="report" back="/app/reports" backLabel="All reports" />;
  const k = reportKey;
  const def = reportDef(k);
  const spec = reportSpec(db, k);
  const onReport = (spec.filters as RowFilter<unknown>[]).filter((f) => f.onReport);
  const scope: Values = {};
  for (const f of onReport) {
    const v = sp.get(f.key);
    if (v && f.options.some((o) => o.value === v)) scope[f.key] = v;
  }
  const months = monthly.includes(k) ? (sp.get('months') === '6' ? 6 : 12) : 12;

  const push = (next: Values, m = months) => {
    const q = qs({ ...next, months: monthly.includes(k) && m !== 12 ? m : undefined });
    router.replace(`${pathname}${q}`, { scroll: false });
  };

  const anyScope = Object.keys(scope).length > 0;

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Reports', href: '/app/reports' }, { label: def.title }]}
        eyebrow={
          <>
            Computed from current records as at <time dateTime={TODAY.toISOString()}>{fmtDate(TODAY.toISOString())}</time>
          </>
        }
        title={def.title}
        description={
          <>
            <span className="text-ink">{def.question}</span> {def.description}
          </>
        }
        actions={
          <>
            <Button asChild>
              <Link href={recordsHref(k, scope)}>Records</Link>
            </Button>
            <Button onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              Print
            </Button>
          </>
        }
      />
      <ReportFilters
        filters={onReport}
        values={scope}
        onChange={(key, v) => push({ ...scope, [key]: v })}
        onClear={() => push({})}
        months={monthly.includes(k) ? months : undefined}
        onMonths={monthly.includes(k) ? (n) => push(scope, n) : undefined}
      />

      <ReportBody db={db} k={k} scope={scope} months={months} anyScope={anyScope} onClear={() => push({})} />

      <p className="mt-12 hidden text-xs text-ink-2 print:block">
        Printed from CSRM (design mock-up). Figures count the records the printing analyst can read, as at {fmtDate(TODAY.toISOString())}.
      </p>
    </Page>
  );
}

function ReportBody({
  db,
  k,
  scope,
  months,
  anyScope,
  onClear,
}: {
  db: DB;
  k: ReportKey;
  scope: Values;
  months: number;
  anyScope: boolean;
  onClear: () => void;
}) {
  const spec = reportSpec(db, k);
  const def = reportDef(k);
  const empty = (
    <EmptyState
      icon={SearchX}
      title={anyScope ? `No ${def.records} match these filters` : `No ${def.records} to report yet`}
      body={anyScope ? 'Change or clear the filters to see more.' : 'Figures appear here once records reach this stage.'}
      action={anyScope ? <Button onClick={onClear}>Clear filters</Button> : undefined}
    />
  );
  const common = { db, scope, months, k };
  const wrap = (node: React.ReactNode) => <div className="flex flex-col gap-12">{node}</div>;

  switch (spec.kind) {
    case 'risk': {
      const rows = applyFilters(spec.rows, spec.filters.filter((f) => f.onReport), scope);
      if (!rows.length && k !== 'risk-trend') return empty;
      if (k === 'risk-exposure') return wrap(<RiskExposure {...common} rows={rows} />);
      if (k === 'treatment-performance') return wrap(<TreatmentPerformance {...common} rows={rows} />);
      return wrap(<RiskTrend {...common} rows={rows} />);
    }
    case 'request': {
      const rows = applyFilters(spec.rows, spec.filters.filter((f) => f.onReport), scope);
      if (!rows.length) return empty;
      if (k === 'assessment-throughput') return wrap(<AssessmentThroughput {...common} rows={rows} />);
      return wrap(<CycleTimes {...common} rows={rows} />);
    }
    case 'control': {
      const rows = applyFilters(spec.rows, spec.filters.filter((f) => f.onReport), scope);
      if (!rows.length) return empty;
      return wrap(<ControlEffectiveness {...common} rows={rows} />);
    }
    case 'run': {
      const rows = applyFilters(spec.rows, spec.filters.filter((f) => f.onReport), scope);
      if (!rows.length) return empty;
      return wrap(<AiAssistance {...common} rows={rows} />);
    }
  }
}
