'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, CircleDashed, Clock3, MessageCircleQuestion, Sparkles, Wrench } from 'lucide-react';
import { cn } from '@/lib/cn';
import { RatingBadge, StatusBadge, Tag } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import {
  consequenceLabels,
  controlStatusLabel,
  decisionState,
  effLabel,
  inherent,
  likelihoodLabels,
  personName,
  residual,
  treatmentLabel,
  treatmentState,
  treatmentTone,
} from '@/lib/domain';
import { ago, fmtDate } from '@/lib/format';
import type { Assessment, DB, Effectiveness, Level, Risk } from '@/lib/types';

export const levelOptions = (labels: readonly string[]) =>
  ([1, 2, 3, 4, 5] as Level[]).map((n) => ({ value: String(n), label: `${n} · ${labels[n - 1]}` }));
export const likelihoodOptions = levelOptions(likelihoodLabels);
export const consequenceOptions = levelOptions(consequenceLabels);

/* Inherent → residual, the one comparison every risk view needs */
export function RatingPair({ risk, compact }: { risk: Risk; compact?: boolean }) {
  const i = inherent(risk);
  const r = residual(risk);
  if (compact)
    return (
      <span className="inline-flex items-center gap-1.5">
        <RatingBadge rating={r} />
        {i !== r ? <span className="sr-only">, down from {i} before controls</span> : null}
      </span>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex flex-col gap-1">
        <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Before controls</span>
        <RatingBadge rating={i} />
        <span className="tabular font-mono text-[0.6875rem] text-muted">
          L{risk.inherentL} × C{risk.inherentC}
        </span>
      </span>
      <ArrowRight className="size-4 text-muted" aria-hidden="true" />
      <span className="flex flex-col gap-1">
        <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">After controls</span>
        <RatingBadge rating={r} />
        <span className="tabular font-mono text-[0.6875rem] text-muted">
          L{risk.residualL} × C{risk.residualC}
        </span>
      </span>
    </div>
  );
}

/* Where the risk's decision stands, in one badge */
export function DecisionBadge({ risk, assessment }: { risk: Risk; assessment?: Assessment }) {
  const s = decisionState(risk, assessment);
  if (risk.withdrawn) return <StatusBadge tone="neutral">Withdrawn</StatusBadge>;
  if (risk.aiProposed) return <StatusBadge tone="warning" icon={Sparkles}>AI proposed</StatusBadge>;
  if (s === 'not-asked') return <StatusBadge tone="neutral" icon={CircleDashed}>Not asked yet</StatusBadge>;
  if (s === 'awaiting-owner') return <StatusBadge tone="info" icon={Clock3}>Owner to decide</StatusBadge>;
  if (s === 'awaiting-executive') return <StatusBadge tone="info" icon={Clock3}>{residual(risk) === 'Critical' ? 'Executive to decide' : 'Executive to approve'}</StatusBadge>;
  if (risk.closureDate) return <StatusBadge tone="neutral" icon={CheckCircle2}>Closed</StatusBadge>;
  return risk.decision?.action === 'ACCEPT' ? (
    <StatusBadge tone="success" icon={CheckCircle2}>Accepted</StatusBadge>
  ) : (
    <StatusBadge tone="success" icon={Wrench}>Treating</StatusBadge>
  );
}

export function TreatmentBadge({ risk }: { risk: Risk }) {
  const t = treatmentState(risk);
  if (!t) return <span className="text-xs text-muted">—</span>;
  return <StatusBadge tone={treatmentTone[t]}>{treatmentLabel[t]}</StatusBadge>;
}

const effTone: Record<Effectiveness, string> = {
  EFFECTIVE: 'text-success-fg',
  PARTIALLY_EFFECTIVE: 'text-warning-fg',
  INEFFECTIVE: 'text-danger-fg',
  NOT_ASSESSED: 'text-muted',
};

export function ControlsList({ db, risk }: { db: DB; risk: Risk }) {
  if (!risk.controls.length) return <p className="text-sm text-muted">No controls linked.</p>;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {risk.controls.map((c) => {
        const ctl = db.controls.find((x) => x.id === c.controlId);
        return (
          <li key={c.controlId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0">
              <span className="text-sm text-ink">{ctl?.name ?? 'Unknown control'}</span>
              <span className="ml-2 font-mono text-[0.6875rem] text-muted">{ctl?.number}</span>
            </span>
            <span className="flex items-center gap-2 text-xs">
              <Tag>{controlStatusLabel[c.status]}</Tag>
              <span className={cn('font-medium', effTone[c.effectiveness])}>{effLabel[c.effectiveness]}</span>
              {c.dueDate ? <span className="text-muted">due {fmtDate(c.dueDate)}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* Decision record in words */
export function DecisionText({ db, risk }: { db: DB; risk: Risk }) {
  if (!risk.decision) return <p className="text-sm text-muted">No decision yet.</p>;
  const d = risk.decision;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div>
        <p className="text-ink">
          <span className="font-medium">{d.action === 'ACCEPT' ? 'Accepted' : 'Chose to treat'}</span> by {personName(db, d.by)} · {fmtDate(d.at)}
        </p>
        {d.rationale ? <p className="mt-1 text-ink-2">“{d.rationale}”</p> : null}
      </div>
      {risk.executiveDecision ? (
        <div>
          <p className="text-ink">
            <span className="font-medium">{risk.executiveDecision.approved ? 'Approved' : 'Sent back'}</span> by {personName(db, risk.executiveDecision.by)} · {fmtDate(risk.executiveDecision.at)}
          </p>
          {risk.executiveDecision.rationale ? <p className="mt-1 text-ink-2">“{risk.executiveDecision.rationale}”</p> : null}
        </div>
      ) : null}
      {d.action === 'ACCEPT' && risk.reviewDate ? <p className="text-xs text-muted">Review the acceptance by {fmtDate(risk.reviewDate)}.</p> : null}
    </div>
  );
}

/* Contest points: participants question a field; security answers */
export function ContestList({
  db,
  risk,
  meId,
  canAnswer,
  onAnswer,
}: {
  db: DB;
  risk: Risk;
  meId: string;
  canAnswer?: boolean;
  onAnswer?: (cpId: string, reply: string, resolve: boolean) => void;
}) {
  if (!risk.contestPoints.length) return null;
  return (
    <ul className="flex flex-col gap-3">
      {risk.contestPoints.map((cp) => (
        <ContestItem key={cp.id} db={db} cp={cp} meId={meId} canAnswer={canAnswer && cp.status === 'OPEN'} onAnswer={onAnswer} />
      ))}
    </ul>
  );
}

function ContestItem({
  db,
  cp,
  meId,
  canAnswer,
  onAnswer,
}: {
  db: DB;
  cp: Risk['contestPoints'][number];
  meId: string;
  canAnswer?: boolean;
  onAnswer?: (cpId: string, reply: string, resolve: boolean) => void;
}) {
  const [reply, setReply] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const itemRef = React.useRef<HTMLLIElement>(null);
  const send = (resolve: boolean) => {
    if (reply.trim().length < 5) return setError('Write a reply first.');
    onAnswer?.(cp.id, reply.trim(), resolve);
    setReply('');
    // The reply form goes away once answered; keep focus on this point, not <body>
    requestAnimationFrame(() => itemRef.current?.focus());
  };
  return (
    <li ref={itemRef} tabIndex={-1} className="rounded-xl border border-line bg-card p-4">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
        <MessageCircleQuestion className="size-3.5 text-info-fg" aria-hidden="true" />
        <span className="font-medium text-ink">{cp.raisedBy === meId ? 'You' : personName(db, cp.raisedBy)}</span>
        <span aria-hidden="true">·</span>
        <span>questioned {cp.field.toLowerCase()}</span>
        <span aria-hidden="true">·</span>
        <span>{ago(cp.at)}</span>
        <span className="ml-auto">
          <StatusBadge tone={cp.status === 'OPEN' ? 'warning' : cp.status === 'RESOLVED' ? 'success' : 'neutral'}>
            {{ OPEN: 'Open', ANSWERED: 'Answered', RESOLVED: 'Resolved', WITHDRAWN: 'Withdrawn' }[cp.status]}
          </StatusBadge>
        </span>
      </p>
      <p className="mt-2 text-sm text-ink-2">{cp.reason}</p>
      {cp.reply ? (
        <p className="mt-3 border-l-2 border-accent/50 pl-3 text-sm text-ink-2">
          <span className="block text-xs font-medium text-ink">Security replied</span>
          {cp.reply}
        </p>
      ) : null}
      {canAnswer ? (
        <div className="mt-3 flex flex-col gap-2">
          <Field label="Reply" error={error}>
            {(p) => <Textarea {...p} rows={2} value={reply} onChange={(e) => (setReply(e.target.value), setError(null))} />}
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => send(false)}>
              Reply
            </Button>
            <Button size="sm" onClick={() => send(true)}>
              Reply and resolve
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/* A compact risk row link used in lists inside record pages */
export function RiskLinkRow({ href, risk, right }: { href: string; risk: Risk; right?: React.ReactNode }) {
  return (
    <Link href={href} className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink group-hover:text-accent">{risk.title}</span>
        <span className="tabular font-mono text-[0.6875rem] text-muted">{risk.number}</span>
      </span>
      {right}
      <RatingBadge rating={residual(risk)} />
    </Link>
  );
}
