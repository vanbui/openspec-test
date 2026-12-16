'use client';

import * as React from 'react';
import { BlockLink, Card, Dot, Section } from '@/components/csrm/page';
import { RatingBadge } from '@/components/ui/badge';
import { JourneyBadge } from '@/components/csrm/journey';
import { controlStatusLabel, effLabel, journey, residual } from '@/lib/domain';
import { hrefOf, type CollectionKey, type Usage } from '@/lib/admin';
import type { DB, Risk } from '@/lib/types';

/* Where a reference record is used: risks, requests and linked records */

function RiskList({ risks, db, controlId }: { risks: Risk[]; db: DB; controlId?: string }) {
  return (
    <Card className="overflow-hidden">
      <ul>
        {risks.map((r) => {
          const a = db.assessments.find((x) => x.id === r.assessmentId);
          const link = controlId ? r.controls.find((c) => c.controlId === controlId) : undefined;
          return (
            <li key={r.id} className="border-b border-line last:border-0">
              <BlockLink href={`/app/risks/${r.id}`} className="px-4 py-3 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{r.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                      <span className="font-mono">{r.number}</span>
                      <Dot />
                      <span>{a?.number}</span>
                      {r.closureDate ? (
                        <>
                          <Dot />
                          <span>Closed</span>
                        </>
                      ) : a?.stage === 'DRAFTING' ? (
                        <>
                          <Dot />
                          <span>In a draft assessment</span>
                        </>
                      ) : null}
                      {link ? (
                        <>
                          <Dot />
                          <span className="text-ink-2">
                            {controlStatusLabel[link.status]} · {effLabel[link.effectiveness]}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <RatingBadge rating={residual(r)} plain />
                </div>
              </BlockLink>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function UsagePanel({ k, usage, db, recordId, index }: { k: CollectionKey; usage: Usage; db: DB; recordId: string; index: string }) {
  // A risk type's applicable controls are shown with its details, not as usage
  const related = k === 'controls' ? usage.related : [];
  const none = !usage.risks.length && !usage.requests.length && !related.length;
  return (
    <Section index={index} title="Used in" id="used-in">
      {none ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-5 py-6 text-sm text-muted">
          Nothing refers to this record yet. Changes here won’t affect any request or risk.
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {usage.risks.length ? (
            <div>
              <h3 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                Risks · {usage.risks.length}
                {usage.openRisks.length !== usage.risks.length ? ` (${usage.openRisks.length} open)` : ''}
              </h3>
              <RiskList risks={usage.risks} db={db} controlId={k === 'controls' ? recordId : undefined} />
            </div>
          ) : null}
          {usage.requests.length ? (
            <div>
              <h3 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Requests · {usage.requests.length}</h3>
              <Card className="overflow-hidden">
                <ul>
                  {usage.requests.map((r) => (
                    <li key={r.id} className="border-b border-line last:border-0">
                      <BlockLink href={`/app/review/requests/${r.id}`} className="px-4 py-3 sm:px-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">{r.title}</p>
                            <p className="mt-0.5 font-mono text-xs text-muted">{r.number}</p>
                          </div>
                          <JourneyBadge j={journey(db, r)} />
                        </div>
                      </BlockLink>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          ) : null}
          {related.length ? (
            <div>
              <h3 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                Listed by risk types · {related.length}
              </h3>
              <Card className="overflow-hidden">
                <ul>
                  {related.map((x) => (
                    <li key={x.id} className="border-b border-line last:border-0">
                      <BlockLink href={hrefOf('risk-types', x.id)} className="px-4 py-3 sm:px-5">
                        <p className="text-sm text-ink">
                          {x.number ? <span className="mr-2 font-mono text-xs text-muted">{String(x.number)}</span> : null}
                          {x.name}
                        </p>
                      </BlockLink>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          ) : null}
        </div>
      )}
    </Section>
  );
}
