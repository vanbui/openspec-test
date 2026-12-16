'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlarmClock, CircleAlert, Clock3 } from 'lucide-react';
import { BlockLink, Card } from '@/components/csrm/page';
import { Heatmap } from '@/components/csrm/heatmap';
import { RatingBadge, StatusBadge, ratingOrder } from '@/components/ui/badge';
import { useDB } from '@/lib/store';
import { ago, relDays } from '@/lib/format';
import { deriveAlerts, personName, residual } from '@/lib/domain';
import type { WorkItem } from '@/lib/work';
import { BlockHead } from './bits';
import { FlowBoard } from './flow-board';

const urgency = {
  Overdue: { tone: 'danger', icon: AlarmClock },
  'Due soon': { tone: 'warning', icon: Clock3 },
  'Needs attention': { tone: 'info', icon: CircleAlert },
} as const;

/* Security analyst: the pipeline first, then one calm row of context */
export function AnalystHome({ work }: { work: WorkItem[] }) {
  const db = useDB();
  const router = useRouter();
  // The same risks as the register's Open view, so a cell opens the number it shows
  const open = db.risks.filter((k) => {
    const a = db.assessments.find((x) => x.id === k.assessmentId);
    return !!a && a.stage !== 'DRAFTING' && !k.withdrawn && !k.closureDate;
  });
  const alerts = deriveAlerts(db).slice(0, 4);
  const counts = [...ratingOrder].reverse().map((r) => ({ r, n: open.filter((k) => residual(k) === r).length }));

  return (
    <div className="flex flex-col gap-12">
      <FlowBoard work={work} />

      <div className="@container">
        <div className="grid gap-x-6 gap-y-10 @min-[40rem]:grid-cols-2 @min-[60rem]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-labelledby="home-exposure" className="min-w-0 @min-[40rem]:col-span-2 @min-[60rem]:col-span-1">
            <BlockHead id="home-exposure" title="Exposure" href="/app/risks" linkLabel="Risk register" />
            <Card className="grid gap-4 p-3 sm:p-4 @min-[40rem]:grid-cols-[minmax(0,1fr)_12rem] @min-[60rem]:grid-cols-1">
              {/* Phones: the matrix needs 22.5rem, so it borrows the card's padding and draws at 90% to keep all five columns in view */}
              <div className="min-w-0">
                <Heatmap
                  size="sm"
                  risks={open}
                  caption="Open released risks by residual likelihood and consequence"
                  onSelect={(cell) => cell && router.push(`/app/risks?l=${cell.l}&c=${cell.c}`)}
                />
              </div>
              <ul
                aria-label="Open risks by rating"
                className="grid grid-cols-2 content-center gap-x-3 border-t border-line pt-3 @min-[40rem]:grid-cols-1 @min-[40rem]:border-l @min-[40rem]:border-t-0 @min-[40rem]:pl-4 @min-[40rem]:pt-0 @min-[60rem]:grid-cols-2 @min-[60rem]:border-l-0 @min-[60rem]:border-t @min-[60rem]:pl-0 @min-[60rem]:pt-3"
              >
                {counts.map(({ r, n }) => (
                  <li key={r}>
                    <Link
                      href={`/app/risks?rating=${r}`}
                      className="group flex min-h-9 items-center justify-between gap-2 rounded-lg px-1.5 transition-colors duration-150 hover:bg-hover max-sm:min-h-11"
                    >
                      <RatingBadge rating={r} plain />
                      <span className="tabular font-mono text-sm text-ink transition-colors duration-150 group-hover:text-accent">
                        {n}
                        <span className="sr-only"> open {r} risks</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          <section aria-labelledby="home-due" className="min-w-0">
            <BlockHead id="home-due" title="Due soon" href="/app/alerts" linkLabel="Alerts" />
            {alerts.length ? (
              <Card className="overflow-hidden">
                <ul>
                  {alerts.map((a) => (
                    <li key={a.id} className="border-b border-line last:border-0">
                      <BlockLink href={a.href} className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={urgency[a.urgency].tone} icon={urgency[a.urgency].icon}>
                            {a.urgency}
                          </StatusBadge>
                          <span className="truncate text-xs text-muted">{a.kind}</span>
                        </div>
                        <p className="mt-1.5 truncate text-sm text-ink">{a.recordTitle}</p>
                        <p className="mt-0.5 font-mono text-[0.6875rem] text-muted">
                          {a.record}
                          {a.date ? ` · ${relDays(a.date)}` : ''}
                        </p>
                      </BlockLink>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">Nothing due soon</p>
            )}
          </section>

          <section aria-labelledby="home-activity" className="min-w-0">
            <BlockHead id="home-activity" title="Activity" />
            <ol className="relative ml-1 flex flex-col gap-4 border-l border-line pl-4 pt-1">
              {db.activity.slice(0, 6).map((a) => (
                <li key={a.id} className="relative">
                  <span aria-hidden="true" className="absolute -left-[1.3rem] top-1.5 size-2 rounded-full border border-line-strong bg-paper" />
                  <p className="text-[0.8125rem] text-ink-2">
                    <span className="font-medium text-ink">{personName(db, a.actorId)}</span>{' '}
                    <Link href={a.href} className="link">
                      {a.text}
                    </Link>
                  </p>
                  <p className="mt-0.5 font-mono text-[0.6875rem] text-muted">{ago(a.at)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
