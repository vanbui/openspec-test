'use client';

import * as React from 'react';
import { ArrowRight, CheckCircle2, Undo2, Wrench } from 'lucide-react';
import { RatingBadge } from '@/components/ui/badge';
import { ContestList, ControlsList } from '@/components/risk/risk-bits';
import { DecisionMatrix } from '@/components/risk/decision-matrix';
import type { Ask } from '@/components/risk/decide';
import { partsOn, personName, residual } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import type { DB, Risk } from '@/lib/types';
import styles from './decision-desk.module.css';

/*
  The brief: everything the decider reads before choosing, in the order of
  the argument. What the risk is, what causes it and what it would cost,
  how far the controls move it, and what security would do.
*/

function Block({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className="mb-2.5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
        {label}
      </h2>
      {children}
    </section>
  );
}

export function DecisionBrief({
  db,
  risk,
  meId,
  ask,
  headingRef,
  newPoint,
}: {
  db: DB;
  risk: Risk;
  meId: string;
  /** What the viewer is asked for; null once it is recorded */
  ask: Ask | null;
  headingRef: React.Ref<HTMLHeadingElement>;
  /** A question was just sent from the desk: let it arrive */
  newPoint?: boolean;
}) {
  const type = db.riskTypes.find((t) => t.id === risk.riskTypeId);
  const system = db.systems.find((s) => s.id === risk.systemId);
  const parts = partsOn(risk, meId);
  const openPoints = risk.contestPoints.filter((c) => c.status === 'OPEN').length;
  const recommends = risk.treatmentAction;
  // Once the owner has decided, the plan on the risk is theirs, not security's proposal
  const proposal = ask === 'decide' && recommends === 'TREAT' && risk.treatmentPlan && !risk.executiveDecision;
  const sentBack = ask === 'decide' && risk.executiveDecision && !risk.executiveDecision.approved ? risk.executiveDecision : null;

  return (
    <article className="@container/brief flex min-w-0 flex-col gap-8">
      <header>
        <p className="tabular flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted">
          <span>{risk.number}</span>
          {type ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{type.name}</span>
            </>
          ) : null}
          {parts.length ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-accent">{parts.join(' · ')}</span>
            </>
          ) : null}
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 font-serif text-[1.875rem] font-medium leading-[1.12] tracking-tight text-ink outline-none @[34rem]/brief:text-[2.5rem]"
        >
          {risk.title}
        </h1>
        {risk.riskStatement ? <p className="mt-4 max-w-[42rem] text-[1.0625rem] leading-relaxed text-ink-2">{risk.riskStatement}</p> : null}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-[0.8125rem]">
          <div className="flex items-center gap-2">
            <dt className="text-muted">Rating</dt>
            <dd>
              <RatingBadge rating={residual(risk)} />
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">Owner</dt>
            <dd className="text-ink">{personName(db, risk.ownerId)}</dd>
          </div>
          {risk.executiveId ? (
            <div className="flex gap-2">
              <dt className="text-muted">Executive</dt>
              <dd className="text-ink">{personName(db, risk.executiveId)}</dd>
            </div>
          ) : null}
          {system ? (
            <div className="flex gap-2">
              <dt className="text-muted">System</dt>
              <dd className="text-ink">{system.name}</dd>
            </div>
          ) : null}
        </dl>
      </header>

      {sentBack ? (
        <section aria-label="Sent back" className="rounded-2xl border border-info-line bg-info-bg p-5">
          <h2 className="flex items-center gap-1.5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-info-fg">
            <Undo2 className="size-3.5" aria-hidden="true" />
            Sent back to you
          </h2>
          <p className="mt-1.5 font-serif text-xl font-medium leading-snug tracking-tight text-ink">{personName(db, sentBack.by)} asked you to decide again</p>
          {sentBack.rationale ? <p className="mt-2 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-2">“{sentBack.rationale}”</p> : null}
        </section>
      ) : null}

      {ask === 'approve' && risk.decision ? (
        <section aria-label="The decision to approve" className="rounded-2xl border border-accent/35 bg-accent-soft p-5">
          <h2 className="font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-ink-2">The decision to approve</h2>
          <p className="mt-1.5 flex items-start gap-2 font-serif text-xl font-medium leading-snug tracking-tight text-ink">
            {risk.decision.action === 'TREAT' ? <Wrench className="mt-1.5 size-4 shrink-0 text-accent" aria-hidden="true" /> : <CheckCircle2 className="mt-1.5 size-4 shrink-0 text-accent" aria-hidden="true" />}
            {personName(db, risk.decision.by)} chose to {risk.decision.action === 'TREAT' ? 'treat' : 'accept'} it
          </p>
          {risk.decision.rationale ? <p className="mt-2 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-2">“{risk.decision.rationale}”</p> : null}
          {risk.decision.action === 'TREAT' ? (
            <dl className="mt-4 grid gap-x-8 gap-y-3 border-t border-accent/25 pt-4 text-sm @[34rem]/brief:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-ink-2">Plan</dt>
                <dd className="mt-1 text-ink">{risk.treatmentPlan || '—'}</dd>
              </div>
              <div>
                <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-ink-2">Done by</dt>
                <dd className="mt-1 text-ink">
                  {fmtDate(risk.treatmentResolveDate)}
                  <span className="block text-[0.8125rem] text-ink-2">{personName(db, risk.treatmentOwnerId)}</span>
                </dd>
              </div>
            </dl>
          ) : null}
        </section>
      ) : null}

      {risk.riskCause || risk.potentialImpact ? (
        <section aria-label="Cause and impact" className="relative grid overflow-hidden rounded-2xl border border-line bg-card @[34rem]/brief:grid-cols-2">
          <div className="p-5 @[34rem]/brief:pr-8">
            <h2 className="font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">Cause</h2>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink">{risk.riskCause || 'Not recorded'}</p>
          </div>
          <div className="border-t border-line p-5 @[34rem]/brief:border-l @[34rem]/brief:border-t-0 @[34rem]/brief:pl-8">
            <h2 className="font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
              <span className="sr-only">Leads to: </span>Impact
            </h2>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink">{risk.potentialImpact || 'Not recorded'}</p>
          </div>
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 hidden size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line-strong bg-card text-ink-2 @[34rem]/brief:grid"
          >
            <ArrowRight className="size-3.5" />
          </span>
        </section>
      ) : null}

      <Block label="Before and after controls">
        <div className="rounded-2xl border border-line bg-card p-5">
          <DecisionMatrix risk={risk} />
        </div>
      </Block>

      <Block label="Controls">
        <ControlsList db={db} risk={risk} />
      </Block>

      <Block label={ask === 'decide' ? 'Security recommends' : 'Security recommended'}>
        {recommends ? (
          <div className="border-l-2 border-accent/60 pl-4">
            <p className="flex items-center gap-2 font-serif text-xl font-medium tracking-tight text-ink">
              {recommends === 'TREAT' ? <Wrench className="size-4 text-accent" aria-hidden="true" /> : <CheckCircle2 className="size-4 text-accent" aria-hidden="true" />}
              {recommends === 'TREAT' ? 'Treat it' : 'Accept it'}
            </p>
            {proposal ? (
              <>
                <p className="mt-1.5 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-2">{risk.treatmentPlan}</p>
                {risk.treatmentOwnerId || risk.treatmentResolveDate ? (
                  <p className="mt-1.5 text-[0.8125rem] text-muted">
                    {[risk.treatmentOwnerId ? personName(db, risk.treatmentOwnerId) : null, risk.treatmentResolveDate ? `by ${fmtDate(risk.treatmentResolveDate)}` : null].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted">No recommendation recorded.</p>
        )}
      </Block>

      {risk.contestPoints.length ? (
        <Block
          label={
            <>
              Questions on this risk
              {openPoints ? <span className="tabular ml-2 normal-case tracking-normal text-ink-2">{openPoints} open</span> : null}
            </>
          }
        >
          <div className={newPoint ? styles.newPoint : undefined}>
            <ContestList db={db} risk={risk} meId={meId} />
          </div>
        </Block>
      ) : null}
    </article>
  );
}
