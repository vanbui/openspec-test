'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, Page, PageHeader } from '@/components/csrm/page';
import { Segmented } from '@/components/ui/field';
import { assessmentRisks } from '@/lib/domain';
import { fmtDateTime } from '@/lib/format';
import type { Assessment, DB } from '@/lib/types';

/* Full-page history for an assessment and its risks, newest first */
export function AssessmentHistory({ db, a, crumbs, riskHref }: { db: DB; a: Assessment; crumbs: { label: string; href?: string }[]; riskHref: (id: string) => string }) {
  const [view, setView] = React.useState<'all' | 'assessment' | 'risks'>('all');
  const r = db.requests.find((x) => x.id === a.requestId);
  const items = [
    ...a.history.map((h) => ({ ...h, risk: null as null | { id: string; number: string } })),
    ...assessmentRisks(db, a.id, true).flatMap((k) => k.history.map((h) => ({ ...h, risk: { id: k.id, number: k.number } }))),
  ]
    .filter((h) => view === 'all' || (view === 'assessment' ? !h.risk : !!h.risk))
    .sort((x, y) => y.at.localeCompare(x.at));

  return (
    <Page width="read">
      <PageHeader crumbs={crumbs} eyebrow={`${a.number} · History`} title={r?.title ?? a.number} description="Every change to the assessment and its risks, newest first." />
      <div className="mb-5">
        <Segmented
          ariaLabel="Show"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'all', label: 'All' },
            { value: 'assessment', label: 'Assessment', count: a.history.length },
            { value: 'risks', label: 'Risks' },
          ]}
        />
      </div>
      <Card className="p-5 sm:p-6">
        {items.length ? (
          <ol className="relative flex flex-col gap-5 border-l border-line pl-5">
            {items.map((h, i) => (
              <li key={i} className="relative">
                <span aria-hidden="true" className="absolute -left-[1.6rem] top-1 size-2.5 rounded-full border-2 border-card bg-line-strong" />
                <p className="text-sm text-ink">
                  {h.risk ? (
                    <Link href={riskHref(h.risk.id)} className="link mr-1.5 font-mono text-xs">
                      {h.risk.number}
                    </Link>
                  ) : null}
                  {h.text}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {db.people.find((p) => p.id === h.actorId)?.name ?? 'Someone'} · {fmtDateTime(h.at)}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">Nothing recorded here yet.</p>
        )}
      </Card>
    </Page>
  );
}
