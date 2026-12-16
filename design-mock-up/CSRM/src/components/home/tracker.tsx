'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlarmClock, ArrowRight, Check, CheckCircle2, CircleDashed, CircleDot, Clock3, Hourglass, Wrench, type LucideIcon } from 'lucide-react';
import { BlockLink, Card, Dot, Micro } from '@/components/csrm/page';
import { DotField } from '@/components/csrm/dot-field';
import { RatingBadge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDB, useSession } from '@/lib/store';
import { decisionState, journeySteps, progress, residual, treatmentLabel, treatmentState, treatmentTone, type Journey } from '@/lib/domain';
import { fmtDate, fmtShort } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { WorkItem } from '@/lib/work';
import type { Assessment, Risk, TreatmentStatus } from '@/lib/types';
import { BlockHead, DueChip, RatingShift } from './bits';
import { daysSince, trackerFor, type Tracked } from './flow';
import styles from './home.module.css';

/*
  The Tracker: where is my request, and does it need me? One hero for the
  thing that needs the viewer, then a tracking card per open request, then
  what is already released. One column, so a quiet day still looks intended.
*/

/* ---------- The journey as a labelled track ---------- */

function Track({ j, mine, className }: { j: Journey; mine: boolean; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-3 flex items-baseline gap-2 sm:hidden" aria-hidden="true">
        <span className="text-sm font-medium text-ink">{j.step}</span>
        <span className="tabular font-mono text-[0.6875rem] text-muted">Step {j.index + 1} of 6</span>
      </p>
      <div className="relative">
        {/* The line runs between the centres of the first and last step */}
        <span aria-hidden="true" className="absolute left-[8.333%] right-[8.333%] top-[9px] h-0.5 rounded-full bg-line-strong">
          <span className={cn('block h-full rounded-full bg-accent', styles.draw)} style={{ width: `${(j.index / 5) * 100}%` }} />
        </span>
        <ol aria-label="Journey" className="relative grid grid-cols-6">
          {journeySteps.map((s, i) => {
            const done = i < j.index;
            const current = i === j.index;
            return (
              <li key={s} aria-current={current ? 'step' : undefined} className="flex min-w-0 flex-col items-center text-center">
                <span className="grid size-5 place-items-center" aria-hidden="true">
                  {done ? (
                    <span className="grid size-4 place-items-center rounded-full bg-accent text-accent-ink">
                      <Check className="size-2.5" strokeWidth={3.5} />
                    </span>
                  ) : current ? (
                    <span className={cn('grid size-5 place-items-center rounded-full border-2 border-accent bg-card', styles.arrive)}>
                      {mine ? <span className="pulse-dot" /> : <span className="size-1.5 rounded-full bg-accent" />}
                    </span>
                  ) : (
                    <span className="size-2.5 rounded-full border border-line-strong bg-card" />
                  )}
                </span>
                <span
                  className={cn(
                    'mt-2 max-w-full truncate px-0.5 text-xs max-sm:sr-only',
                    current ? 'font-medium text-ink' : done ? 'text-ink-2' : 'text-muted',
                  )}
                >
                  {s}
                </span>
                <span className="sr-only">{done ? ', done' : current ? `, current: ${j.detail}` : ', to come'}</span>
                {current ? (
                  <span aria-hidden="true" className="mt-0.5 hidden max-w-full px-0.5 text-[0.6875rem] leading-tight text-muted sm:block">
                    {j.detail}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/* ---------- The hero: the one thing that needs the viewer ---------- */

function heroButton(w: WorkItem) {
  if (w.key.startsWith('a-')) return w.action.startsWith('Approve') ? 'Approve' : 'Decide';
  if (w.kind === 'questionnaire') return w.action.startsWith('Finish') ? 'Continue' : 'Start';
  if (w.kind === 'request') return 'Open draft';
  return 'Open risk';
}

function OtherWork({ items, className }: { items: WorkItem[]; className?: string }) {
  return (
    <ul className={className}>
      {items.map((w) => (
        <li key={w.key} className="border-b border-line last:border-0">
          <BlockLink href={w.href} className="px-5 py-3.5 sm:px-6">
            <p className="text-sm font-medium text-ink">{w.action}</p>
            <p className="mt-0.5 truncate text-xs text-ink-2">
              <span className="font-mono text-muted">{w.number}</span> <Dot /> {w.title}
            </p>
            {w.due ? <DueChip due={w.due} className="mt-1.5" /> : null}
          </BlockLink>
        </li>
      ))}
    </ul>
  );
}

function Hero({ hero, risks, assessment, others }: { hero: WorkItem; risks: Risk[]; assessment: Assessment | null; others: WorkItem[] }) {
  const db = useDB();
  const q = hero.kind === 'questionnaire' ? db.questionnaires.find((x) => x.number === hero.number) : undefined;
  const p = q ? progress(q) : null;
  const deciding = risks.length > 0 && assessment;
  const side = deciding || others.length > 0;

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden rounded-2xl border border-line-strong bg-card">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-accent" />
      <div className={cn('grid', side && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]')}>
        <div className="flex flex-col px-6 py-7 sm:px-9 sm:py-9 lg:px-8 lg:py-10 xl:px-10">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-accent">
            <span className="pulse-dot" aria-hidden="true" />
            Needs you
            {hero.due ? <DueChip due={hero.due} className="normal-case tracking-normal" /> : null}
          </p>
          <h2 id="hero-title" className="mt-3 font-serif text-[2rem] font-medium leading-[1.08] tracking-tight text-ink sm:text-[2.5rem]">
            {hero.action}
          </h2>
          <p className="mt-3 text-sm text-ink-2">
            <span className="whitespace-nowrap font-mono text-xs text-muted">
              {hero.number} <Dot />
            </span>{' '}
            {hero.title}
          </p>
          {hero.rating ? <RatingBadge rating={hero.rating} className="mt-2 self-start" /> : null}
          {p ? (
            <div className="mt-5 max-w-sm">
              <div
                role="progressbar"
                aria-label="Questions answered"
                aria-valuemin={0}
                aria-valuemax={p.total}
                aria-valuenow={p.answered}
                className="h-1.5 overflow-hidden rounded-full bg-inset"
              >
                <span
                  className={cn('block h-full rounded-full bg-accent', styles.draw)}
                  style={{ width: `${p.total ? Math.max(3, (p.answered / p.total) * 100) : 0}%` }}
                />
              </div>
              <p className="tabular mt-2 font-mono text-xs text-ink-2">
                {p.answered} of {p.total} answered
              </p>
            </div>
          ) : hero.detail && !deciding ? (
            <p className="mt-2 max-w-prose text-sm text-muted">{hero.detail}</p>
          ) : null}
          <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-2 pt-7">
            <Button asChild variant="primary" size="lg" className="max-sm:h-11 max-sm:w-full">
              <Link href={hero.href}>
                {heroButton(hero)} <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            {deciding ? (
              <Button asChild variant="ghost" size="lg" className="max-sm:h-11 max-sm:w-full">
                <Link href={`/app/assessments/${assessment.id}`}>Read the assessment</Link>
              </Button>
            ) : null}
          </div>
        </div>

        {deciding ? (
          <div className="border-t border-line bg-paper px-6 py-6 sm:px-9 lg:border-l lg:border-t-0 lg:px-8 lg:py-10">
            <div className="flex items-baseline justify-between gap-3">
              <Micro className="whitespace-nowrap">{hero.detail ?? 'Acceptance round'}</Micro>
              <Micro className="whitespace-nowrap">
                Before → after<span className="sr-only"> controls</span>
              </Micro>
            </div>
            <ul className="mt-2">
              {risks.map((k) => {
                const approving = residual(k) === 'High' && decisionState(k, assessment) === 'awaiting-executive';
                return (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line py-3.5 last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{k.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <span className="font-mono">{k.number}</span>
                        <Dot />
                        <span>{approving ? 'To approve' : 'To decide'}</span>
                      </p>
                    </div>
                    <RatingShift risk={k} />
                  </li>
                );
              })}
            </ul>
          </div>
        ) : others.length ? (
          <div className="border-t border-line bg-paper lg:border-l lg:border-t-0">
            <h3 className="px-5 pb-1 pt-5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted sm:px-6 lg:pt-8">
              Then
            </h3>
            <OtherWork items={others} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function AllClear({ hasRequests }: { hasRequests: boolean }) {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden rounded-2xl border border-line bg-card px-6 py-14 sm:px-10 sm:py-20"
    >
      <DotField variant="quiet" />
      <p className="flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-success-fg">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        Nothing needs you
      </p>
      <h2 id="hero-title" className="mt-3 font-serif text-[2rem] font-medium leading-[1.08] tracking-tight text-ink sm:text-[2.5rem]">
        You are up to date
      </h2>
      <p className="mt-3 max-w-md text-sm text-ink-2">
        {hasRequests ? 'Your requests are moving. Each one shows who has it now.' : 'Start a request when a change needs a cyber risk assessment.'}
      </p>
      <Button asChild variant={hasRequests ? 'outline' : 'primary'} size="lg" className="mt-6 max-sm:h-11">
        <Link href="/app/requests/new">New request</Link>
      </Button>
    </section>
  );
}

/* ---------- One open request, parcel-tracking style ---------- */

function holderIcon(t: Tracked): LucideIcon {
  if (t.mine) return CircleDot;
  return t.j.holder === 'participants' ? Clock3 : Hourglass;
}

function TrackCard({ t }: { t: Tracked }) {
  const Icon = holderIcon(t);
  const days = daysSince(t.since);
  const href = `/app/requests/${t.r.id}`;
  return (
    <li>
      <article
        aria-labelledby={`track-${t.r.id}`}
        className={cn('relative overflow-hidden rounded-2xl border bg-card', t.mine ? 'border-line-strong' : 'border-line')}
      >
        {t.mine ? <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" /> : null}
        <div className="px-5 pb-6 pt-5 sm:px-7 sm:pt-6 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-64">
              <p className="font-mono text-xs text-muted">{t.r.number}</p>
              <h3 id={`track-${t.r.id}`} className="mt-1 font-serif text-xl font-medium leading-snug tracking-tight text-ink sm:text-2xl">
                <Link href={href} className="transition-colors duration-150 hover:text-accent">
                  {t.r.title}
                </Link>
              </h3>
            </div>
            {t.work ? (
              <Button asChild variant="outline" className="border-accent text-accent max-sm:h-11 max-sm:w-full">
                <Link href={t.work.href}>
                  {t.work.action} <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="quiet" size="sm" className="-mr-3 max-sm:hidden">
                <Link href={href} aria-label={`Open ${t.r.number}`}>
                  Open <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
          <Track j={t.j} mine={t.mine} className="mt-6 sm:mt-7" />
        </div>
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] border-t border-line bg-paper sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,0.7fr)]">
          <div className="col-span-2 px-5 py-3.5 sm:col-span-1 sm:px-7 lg:px-8">
            <dt>
              <Micro>Now</Micro>
            </dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
              <span className={cn('inline-flex items-center gap-1.5', t.mine ? 'font-medium text-accent' : 'text-ink')}>
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                {t.holder}
              </span>
              {t.since ? (
                <span className="tabular text-xs text-muted">
                  since {fmtShort(t.since)}
                  {days ? ` (${days} d)` : ''}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="border-t border-line px-5 py-3.5 sm:border-l sm:border-t-0 sm:px-6">
            <dt>
              <Micro>Next</Micro>
            </dt>
            <dd className="mt-1 text-sm text-ink">{t.next}</dd>
          </div>
          <div className="border-l border-t border-line px-5 py-3.5 sm:border-t-0 sm:px-6">
            <dt>
              <Micro>Due</Micro>
            </dt>
            <dd className="mt-1 text-sm">
              {t.r.dueDate ? <DueChip due={t.r.dueDate} className="text-xs" /> : <span className="text-muted">Not set</span>}
            </dd>
          </div>
        </dl>
      </article>
    </li>
  );
}

/* ---------- Beneath: released assessments and treatments, compact ---------- */

const treatmentIcon: Record<TreatmentStatus, LucideIcon> = {
  NOT_STARTED: CircleDashed,
  IN_PROGRESS: Wrench,
  OVERDUE: AlarmClock,
  COMPLETE: CheckCircle2,
};

export function Tracker({ work }: { work: WorkItem[] }) {
  const db = useDB();
  const { me } = useSession();
  const t = React.useMemo(() => trackerFor(db, me, work), [db, me, work]);
  const deciding = t.heroRisks.length > 0;
  const both = t.released.length > 0 && t.treatments.length > 0;

  return (
    <div className="flex flex-col gap-10 lg:gap-12">
      <div className="flex flex-col gap-4">
        {t.hero ? (
          <Hero hero={t.hero} risks={t.heroRisks} assessment={t.heroAssessment} others={deciding ? [] : t.others} />
        ) : (
          <AllClear hasRequests={t.requests.length > 0} />
        )}
        {deciding && t.others.length ? (
          <Card as="section" aria-label="Also needs you" className="overflow-hidden">
            <OtherWork items={t.others} />
          </Card>
        ) : null}
      </div>

      {t.requests.length ? (
        <section aria-labelledby="home-requests">
          <BlockHead id="home-requests" title="Your requests" count={t.requests.length} href="/app/requests" linkLabel="All requests" />
          <ul className="flex flex-col gap-4">
            {t.requests.map((x) => (
              <TrackCard key={x.r.id} t={x} />
            ))}
          </ul>
        </section>
      ) : null}

      {t.released.length || t.treatments.length ? (
        <div className={cn('grid gap-x-6 gap-y-10', both && 'lg:grid-cols-2')}>
          {t.treatments.length ? (
            <section aria-labelledby="home-treatments" className="min-w-0">
              <BlockHead id="home-treatments" title="Your treatments" href="/app/my-risks" linkLabel="My risks" />
              <Card className="overflow-hidden">
                <ul>
                  {t.treatments.map((k) => {
                    const s = treatmentState(k)!;
                    return (
                      <li key={k.id} className="border-b border-line last:border-0">
                        <BlockLink href={`/app/my-risks/${k.id}`} className="px-5 py-3">
                          <p className="truncate text-sm font-medium text-ink">{k.title}</p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                            <span className="font-mono">{k.number}</span>
                            {s === 'OVERDUE' ? null : (
                              <StatusBadge tone={treatmentTone[s]} icon={treatmentIcon[s]}>
                                {treatmentLabel[s]}
                              </StatusBadge>
                            )}
                            <RatingBadge rating={residual(k)} plain />
                            <DueChip due={k.treatmentResolveDate} />
                          </p>
                        </BlockLink>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ) : null}
          {t.released.length ? (
            <section aria-labelledby="home-released" className="min-w-0">
              <BlockHead id="home-released" title="Released" href="/app/assessments" linkLabel="Assessments" />
              <Card className="overflow-hidden">
                <ul>
                  {t.released.map(({ a, r }) => (
                    <li key={a.id} className="border-b border-line last:border-0">
                      <BlockLink href={`/app/assessments/${a.id}`} className="px-5 py-3">
                        <p className="truncate text-sm font-medium text-ink">{r.title}</p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                          <span className="font-mono">{a.number}</span>
                          <RatingBadge rating={a.overallRating} plain />
                          <span className="tabular font-mono text-[0.6875rem]">Released {fmtDate(a.approvalDate)}</span>
                        </p>
                      </BlockLink>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
