'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Page, PageHeader, Section } from '@/components/csrm/page';
import { AnalystOnly } from '@/components/csrm/gates';
import { cn } from '@/lib/cn';
import * as R from '@/lib/reports';
import { fmtDate, TODAY } from '@/lib/format';
import { useDB } from '@/lib/store';
import type { DB } from '@/lib/types';

/*
  Report index: one card per report, each saying the question it answers,
  with a small preview drawn from the same rows the report uses. No metric
  strip; the reading under each preview is the one number worth knowing.
*/

export default function ReportsIndex() {
  return (
    <AnalystOnly>
      <Index />
    </AnalystOnly>
  );
}

const groups: { index: string; title: string; description: string; keys: R.ReportKey[] }[] = [
  {
    index: '01',
    title: 'Exposure',
    description: 'What the organisation carries and whether it is being dealt with.',
    keys: ['risk-exposure', 'risk-trend', 'treatment-performance', 'control-effectiveness'],
  },
  {
    index: '02',
    title: 'Flow',
    description: 'How requests move through security, and how much the AI helps.',
    keys: ['assessment-throughput', 'cycle-times', 'ai-assistance'],
  },
];

function Index() {
  const db = useDB();
  return (
    <Page>
      <PageHeader
        eyebrow={
          <>
            Computed from current records as at <time dateTime={TODAY.toISOString()}>{fmtDate(TODAY.toISOString())}</time>
          </>
        }
        title="Reports"
        description="Seven reports on exposure and on how work flows. Every figure links to the records behind it, and every report prints."
      />
      <div className="flex flex-col gap-12">
        {groups.map((g) => (
          <Section key={g.index} index={g.index} title={g.title} description={g.description}>
            <ul className={cn('grid gap-3 md:grid-cols-2', g.keys.length === 3 && 'xl:grid-cols-3')}>
              {g.keys.map((k, i) => (
                <ReportCard key={k} k={k} db={db} i={i} />
              ))}
            </ul>
          </Section>
        ))}
      </div>
    </Page>
  );
}

function ReportCard({ k, db, i }: { k: R.ReportKey; db: DB; i: number }) {
  const def = R.reportDef(k);
  const { figure, reading } = preview(db, k);
  return (
    <li className="rise min-w-0" style={{ ['--i' as string]: i }}>
      <div className="group relative flex h-full flex-col gap-4 rounded-2xl border border-line bg-card p-5 transition-[border-color,translate] duration-150 hover:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent motion-safe:hover:-translate-y-px">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-medium tracking-tight text-ink">
              <Link href={`/app/reports/${k}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
                {def.title}
              </Link>
            </h3>
            <p className="mt-1 text-sm text-ink-2">{def.question}</p>
          </div>
          <ArrowRight
            className="mt-1.5 size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] group-hover:translate-x-0.5 group-hover:text-accent"
            aria-hidden="true"
          />
        </div>
        <div className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-4">
          <p className="text-[0.8125rem] text-ink">{reading}</p>
          <div className="shrink-0" aria-hidden="true">
            {figure}
          </div>
        </div>
      </div>
    </li>
  );
}

/* ---------- Tiny previews (decorative; the reading carries the number) ---------- */

const W = 112;
const H = 36;

function MiniColumns({ values }: { values: { v: number; color: string }[] }) {
  const max = Math.max(1, ...values.map((x) => x.v));
  const gap = 3;
  const bw = (W - gap * (values.length - 1)) / values.length;
  return (
    <svg width={W} height={H} className="block">
      <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--line-strong)" />
      {values.map((x, i) => {
        const h = x.v ? Math.max(3, (x.v / max) * (H - 4)) : 0;
        return <rect key={i} x={i * (bw + gap)} y={H - 1 - h} width={bw} height={h} rx={1.5} fill={x.color} />;
      })}
    </svg>
  );
}

function MiniStack({ values }: { values: { v: number; color: string }[] }) {
  const total = values.reduce((a, b) => a + b.v, 0) || 1;
  let acc = 0;
  return (
    <svg width={W} height={H} className="block">
      {values.map((x, i) => {
        const w = (x.v / total) * W;
        const r = <rect key={i} x={acc} y={H / 2 - 6} width={w} height={12} rx={2} fill={x.color} stroke="var(--card)" strokeWidth={1.5} />;
        acc += w;
        return x.v ? r : null;
      })}
    </svg>
  );
}

function MiniLine({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (W - 6) + 3, H - 4 - (v / max) * (H - 10)] as const);
  const last = pts[pts.length - 1];
  return (
    <svg width={W} height={H} className="block">
      <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--line-strong)" />
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth={1.75} strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={3} fill="var(--accent)" />
    </svg>
  );
}

function preview(db: DB, k: R.ReportKey): { figure: React.ReactNode; reading: React.ReactNode } {
  const spec = R.reportSpec(db, k);
  switch (k) {
    case 'risk-exposure': {
      const rows = spec.rows as R.RiskRow[];
      const n = (r: string) => rows.filter((x) => x.rating === r).length;
      return {
        figure: <MiniColumns values={(['Low', 'Moderate', 'High', 'Critical'] as const).map((r) => ({ v: n(r), color: R.ratingColor[r] }))} />,
        reading: (
          <>
            <span className="tabular font-medium">{n('Critical')}</span> Critical, <span className="tabular font-medium">{n('High')}</span> High of {rows.length} open
          </>
        ),
      };
    }
    case 'risk-trend': {
      const rows = spec.rows as R.RiskRow[];
      const totals = R.lastMonths(12).map((m) => rows.filter((x) => R.openAt(x, m.end)).length);
      return {
        figure: <MiniLine values={totals} />,
        reading: (
          <>
            <span className="tabular font-medium">{totals[totals.length - 1]}</span> open now, {totals[0]} a year ago
          </>
        ),
      };
    }
    case 'treatment-performance': {
      const rows = spec.rows as R.RiskRow[];
      return {
        figure: <MiniColumns values={R.dueStates.map((d) => ({ v: rows.filter((x) => x.due === d.key).length, color: d.color }))} />,
        reading: (
          <>
            <span className="tabular font-medium">{rows.filter((x) => x.due === 'OVERDUE').length}</span> overdue of {rows.length} treatments
          </>
        ),
      };
    }
    case 'control-effectiveness': {
      const rows = spec.rows as R.ControlRow[];
      const eff = rows.filter((x) => x.link.effectiveness === 'EFFECTIVE').length;
      return {
        figure: <MiniStack values={R.effectivenessSeries.map((s) => ({ v: rows.filter((x) => x.link.effectiveness === s.key).length, color: s.color }))} />,
        reading: (
          <>
            <span className="tabular font-medium">{eff}</span> of {rows.length} control links effective
          </>
        ),
      };
    }
    case 'assessment-throughput': {
      const rows = spec.rows as R.RequestRow[];
      const ms = R.lastMonths(12);
      const rel = ms.map((m) => rows.filter((x) => x.releasedAt && R.monthKey(x.releasedAt) === m.key).length);
      const sub = ms.map((m) => rows.filter((x) => x.r.submittedDate && R.monthKey(x.r.submittedDate) === m.key).length);
      return {
        figure: <MiniColumns values={rel.map((v) => ({ v, color: 'var(--success-fg)' }))} />,
        reading: (
          <>
            <span className="tabular font-medium">{rel.reduce((a, b) => a + b, 0)}</span> released, {sub.reduce((a, b) => a + b, 0)} submitted in 12 months
          </>
        ),
      };
    }
    case 'cycle-times': {
      const rows = spec.rows as R.RequestRow[];
      const meds = R.cycleStages.map((s) => ({
        s,
        m: R.median(rows.flatMap((x) => x.spans.filter((sp) => sp.stage === s && sp.end).map((sp) => sp.days))) ?? 0,
      }));
      const worst = [...meds].sort((a, b) => b.m - a.m)[0];
      return {
        figure: <MiniColumns values={meds.map((x) => ({ v: x.m, color: x === worst ? 'var(--accent)' : 'var(--muted)' }))} />,
        reading: (
          <>
            Longest wait: {worst.s}, median <span className="tabular font-medium">{worst.m}</span> days
          </>
        ),
      };
    }
    case 'ai-assistance': {
      const rows = spec.rows as R.AiRun[];
      const t = (key: keyof R.AiRun['proposals']) => rows.reduce((a, x) => a + x.proposals[key], 0);
      const decided = t('accepted') + t('edited') + t('rejected');
      return {
        figure: <MiniStack values={R.proposalSeries.map((s) => ({ v: t(s.key), color: s.color }))} />,
        reading: (
          <>
            <span className="tabular font-medium">{decided ? Math.round(((t('accepted') + t('edited')) / decided) * 100) : 0}%</span> of reviewed proposals kept
          </>
        ),
      };
    }
  }
}
