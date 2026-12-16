'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { Card, Facts, Page, Section } from '@/components/csrm/page';
import { Heatmap } from '@/components/csrm/heatmap';
import { RatingBadge, StatusBadge, ratingOrder } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DecisionBadge } from '@/components/risk/risk-bits';
import { assessmentRisks, effLabel, highestRating, inherent, personName, residual, stageInfo } from '@/lib/domain';
import { fmtDate, fmtShort } from '@/lib/format';
import type { Assessment, DB } from '@/lib/types';

/*
  The assessment report: one printable page. Reads like a document, not an
  app screen: serif headings, numbered sections, the matrix before and after
  controls, then every risk in a table. Controls are hidden when printing.
*/
export function AssessmentReport({ db, a, back }: { db: DB; a: Assessment; back: { href: string; label: string } }) {
  const r = db.requests.find((x) => x.id === a.requestId)!;
  const risks = assessmentRisks(db, a.id);
  const top = highestRating(risks);
  const counts = ratingOrder.map((k) => ({ k, before: risks.filter((x) => inherent(x) === k).length, after: risks.filter((x) => residual(x) === k).length }));
  const ctlIds = Array.from(new Set(risks.flatMap((k) => k.controls.map((c) => c.controlId))));

  return (
    <Page width="read">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" className="-ml-3">
          <Link href={back.href}>
            <ArrowLeft aria-hidden="true" />
            {back.label}
          </Link>
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer aria-hidden="true" />
          Print
        </Button>
      </div>

      <article className="flex flex-col gap-12">
        <header className="border-b border-line pb-8">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted">
            Security risk assessment · {a.number}
          </p>
          <h1 className="mt-3 font-serif text-3xl font-medium leading-tight tracking-tight text-ink sm:text-4xl">{r.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusBadge tone={stageInfo[a.stage].tone}>{stageInfo[a.stage].label}</StatusBadge>
            <RatingBadge rating={top} />
            <span className="text-sm text-ink-2">
              {risks.length} risk{risks.length === 1 ? '' : 's'}
            </span>
          </div>
          <Facts
            className="mt-6"
            columns={3}
            items={[
              { label: 'Requested by', value: personName(db, r.requestorId) },
              { label: 'Business unit', value: r.businessUnit },
              { label: 'Assessed by', value: personName(db, r.analystId) },
              { label: 'Released', value: a.approvalDate ? fmtDate(a.approvalDate) : 'Not yet' },
              { label: 'Next review', value: a.nextReviewDate ? fmtDate(a.nextReviewDate) : '—' },
              { label: 'Controls overall', value: effLabel[a.overallControlEffectiveness] },
            ]}
          />
        </header>

        <Section index="01" title="Summary">
          <p className="max-w-[68ch] whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink-2">{a.summary || 'No summary written.'}</p>
        </Section>

        <Section index="02" title="Risk profile" description="Each risk placed by likelihood and consequence, before and after the controls in place.">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="min-w-0 p-4">
              <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Before controls</p>
              <Heatmap risks={risks} which="inherent" caption="Risks before controls" size="sm" />
            </Card>
            <Card className="min-w-0 p-4">
              <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">After controls</p>
              <Heatmap risks={risks} which="residual" caption="Risks after controls" size="sm" />
            </Card>
          </div>
          <table className="mt-4 w-full text-sm">
            <caption className="sr-only">Risks by rating, before and after controls</caption>
            <thead>
              <tr className="border-b border-line text-left font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                <th scope="col" className="py-2 font-normal">Rating</th>
                <th scope="col" className="py-2 text-right font-normal">Before</th>
                <th scope="col" className="py-2 text-right font-normal">After</th>
              </tr>
            </thead>
            <tbody>
              {counts.map((c) => (
                <tr key={c.k} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2 text-left font-normal">
                    <RatingBadge rating={c.k} plain />
                  </th>
                  <td className="tabular py-2 text-right text-ink-2">{c.before}</td>
                  <td className="tabular py-2 text-right font-medium text-ink">{c.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section index="03" title="Risks">
          <div className="overflow-x-auto scroll-quiet">
            <table className="w-full min-w-[40rem] text-sm">
              <caption className="sr-only">Risks in this assessment</caption>
              <thead>
                <tr className="border-b border-line-strong text-left font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                  <th scope="col" className="py-2 pr-3 font-normal">Risk</th>
                  <th scope="col" className="py-2 pr-3 font-normal">Before</th>
                  <th scope="col" className="py-2 pr-3 font-normal">After</th>
                  <th scope="col" className="py-2 pr-3 font-normal">Decision</th>
                  <th scope="col" className="py-2 font-normal">Owner</th>
                </tr>
              </thead>
              <tbody>
                {risks.map((k) => (
                  <tr key={k.id} className="border-b border-line align-top last:border-0">
                    <td className="py-3 pr-3">
                      <p className="font-medium text-ink">{k.title}</p>
                      <p className="mt-0.5 max-w-[40ch] text-xs text-ink-2">{k.riskStatement}</p>
                      <p className="tabular mt-1 font-mono text-[0.6875rem] text-muted">{k.number}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <RatingBadge rating={inherent(k)} plain />
                    </td>
                    <td className="py-3 pr-3">
                      <RatingBadge rating={residual(k)} plain />
                    </td>
                    <td className="py-3 pr-3">
                      <DecisionBadge risk={k} assessment={a} />
                      {k.decision?.action === 'TREAT' && k.treatmentResolveDate ? <p className="mt-1 text-xs text-ink-2">by {fmtShort(k.treatmentResolveDate)}</p> : null}
                    </td>
                    <td className="py-3 text-ink-2">{personName(db, k.ownerId)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section index="04" title="Recommendations">
          <p className="max-w-[68ch] whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink-2">{a.recommendationsSummary || 'None written yet.'}</p>
        </Section>

        <Section index="05" title="Controls relied on">
          {ctlIds.length ? (
            <ul className="divide-y divide-line">
              {ctlIds.map((id) => {
                const c = db.controls.find((x) => x.id === id);
                const links = risks.flatMap((k) => k.controls.filter((x) => x.controlId === id));
                const worst = links.map((l) => l.effectiveness).sort((x, y) => ['INEFFECTIVE', 'PARTIALLY_EFFECTIVE', 'NOT_ASSESSED', 'EFFECTIVE'].indexOf(x) - ['INEFFECTIVE', 'PARTIALLY_EFFECTIVE', 'NOT_ASSESSED', 'EFFECTIVE'].indexOf(y))[0];
                return (
                  <li key={id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                    <span className="text-sm text-ink">
                      {c?.name} <span className="ml-1 font-mono text-[0.6875rem] text-muted">{c?.number}</span>
                    </span>
                    <span className="text-xs text-ink-2">
                      {effLabel[worst]} · {links.length} risk{links.length === 1 ? '' : 's'}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">No controls linked yet.</p>
          )}
        </Section>

        <footer className="border-t border-line pt-6 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
          {a.number} · {r.number} · mock data for design review
        </footer>
      </article>
    </Page>
  );
}
