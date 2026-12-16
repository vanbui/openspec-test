'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Page, PageHeader, Skeleton } from '@/components/csrm/page';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Button } from '@/components/ui/button';
import { ControlRecords, RequestRecords, RiskRecords, RunRecords } from '@/components/reports/records-table';
import { isReportKey, qs, reportDef, reportSpec, type RowFilter } from '@/lib/reports';
import { useDB } from '@/lib/store';

export default function ReportRecordsPage() {
  return (
    <AnalystOnly>
      <React.Suspense
        fallback={
          <Page>
            <Skeleton className="mb-8 h-8 w-72" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </Page>
        }
      >
        <Records />
      </React.Suspense>
    </AnalystOnly>
  );
}

function Records() {
  const { reportKey } = useParams<{ reportKey: string }>();
  const sp = useSearchParams();
  const db = useDB();
  const key = sp.toString();

  const valid = isReportKey(reportKey);
  const spec = React.useMemo(() => (valid ? reportSpec(db, reportKey) : null), [db, reportKey, valid]);

  /* Only filters the report knows, with values it offers; anything else in the link is ignored */
  const initial = React.useMemo(() => {
    const out: Record<string, string> = {};
    if (!spec) return out;
    for (const f of spec.filters as RowFilter<unknown>[]) {
      const v = sp.get(f.key);
      if (v && f.options.some((o) => o.value === v)) out[f.key] = v;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, spec]);

  if (!valid || !spec) return <RecordNotFound noun="report" back="/app/reports" backLabel="All reports" />;
  const def = reportDef(reportKey);

  /* Back to the report with its own filters, not the figure's */
  const back: Record<string, string> = {};
  for (const f of spec.filters as RowFilter<unknown>[]) if (f.onReport && initial[f.key]) back[f.key] = initial[f.key];

  const caption = `${def.title}: records`;
  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Reports', href: '/app/reports' }, { label: def.title, href: `/app/reports/${reportKey}` }, { label: 'Records' }]}
        title={`${def.title}: the ${def.records}`}
        description="Every record behind the report's figures. Filters from the figure you followed are applied; clear them to see the whole report."
        actions={
          <Button asChild>
            <Link href={`/app/reports/${reportKey}${qs(back)}`}>
              <ArrowLeft aria-hidden="true" />
              Report
            </Link>
          </Button>
        }
      />
      {spec.kind === 'risk' ? (
        <RiskRecords rows={spec.rows} filters={spec.filters} initial={initial} caption={caption} treatment={reportKey === 'treatment-performance'} />
      ) : spec.kind === 'request' ? (
        <RequestRecords rows={spec.rows} filters={spec.filters} initial={initial} caption={caption} />
      ) : spec.kind === 'control' ? (
        <ControlRecords rows={spec.rows} filters={spec.filters} initial={initial} caption={caption} />
      ) : (
        <RunRecords rows={spec.rows} filters={spec.filters} initial={initial} caption={caption} />
      )}
    </Page>
  );
}
