'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Undo2, Wrench } from 'lucide-react';
import { cn } from '@/lib/cn';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DotField } from '@/components/csrm/dot-field';
import { askOf, check, commit, newDraft, type Choice, type Draft, type ErrorKey, type Errors } from '@/components/risk/decide';
import { DecisionBrief } from '@/components/risk/decision-brief';
import { loadDrafts, saveDrafts } from '@/components/risk/decision-drafts';
import { DecidedPanel, DecisionPanel, choiceLabel, confirmLabel } from '@/components/risk/decision-panel';
import { assessmentRisks, decisionState, personName, risksAwaiting } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import type { Assessment, AssessmentRequest, DB, Person, Risk } from '@/lib/types';
import styles from './decision-desk.module.css';

/*
  The Decision desk: one risk at a time, the brief on the left and the
  decision on the right. The queue is the risks that waited on this person
  when they sat down; a recorded decision leaves and the next one arrives,
  and after the last comes a summary of what was decided.
*/

const errorOrder: ErrorKey[] = ['choice', 'rationale', 'plan', 'date', 'field', 'reason'];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function DecisionDesk({ db, a, request, me, startRiskId }: { db: DB; a: Assessment; request: AssessmentRequest; me: Person; startRiskId?: string | null }) {
  const [queue] = React.useState(() =>
    risksAwaiting(db, me.id)
      .filter((k) => k.assessmentId === a.id)
      .map((k) => k.id),
  );
  const items = queue.map((id) => db.risks.find((k) => k.id === id)).filter((k): k is Risk => !!k);
  const [view, setView] = React.useState<number | 'done'>(() => Math.max(0, queue.indexOf(startRiskId ?? '')));
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>(() => loadDrafts(me.id, queue));
  const [did, setDid] = React.useState<Record<string, Choice>>({});
  const [asked, setAsked] = React.useState<Record<string, boolean>>({});
  // The decision that was selected before "Question something first", to return to once the question is sent
  const [held, setHeld] = React.useState<Record<string, Choice | ''>>({});
  const [errors, setErrors] = React.useState<Errors>({});
  const [leaving, setLeaving] = React.useState<Risk | null>(null);
  const [dir, setDir] = React.useState<1 | -1>(1);
  const [turn, setTurn] = React.useState(0);
  const [announce, setAnnounce] = React.useState('');
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const barRef = React.useRef<HTMLDivElement>(null);
  const timer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => saveDrafts(me.id, queue, drafts), [me.id, queue, drafts]);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  // Each arrival starts at the top of the brief; after the first, the heading takes focus
  React.useEffect(() => {
    window.scrollTo(0, 0);
    if (turn > 0) headingRef.current?.focus({ preventScroll: true });
  }, [turn]);

  const asks = items.map((k) => askOf(k, a, me.id));
  const allRecorded = asks.every((x) => !x);
  const index = view === 'done' ? items.length : Math.min(view, items.length - 1);
  // While a recorded decision slides away, keep showing it as it was
  const risk = leaving ?? (view === 'done' ? null : items[index]);
  const ask = risk ? askOf(risk, a, me.id) : null;
  const draft = risk ? (drafts[risk.id] ?? newDraft(risk, me.id)) : null;

  const go = (to: number | 'done', d: 1 | -1) => {
    window.clearTimeout(timer.current);
    setLeaving(null);
    setErrors({});
    setDir(d);
    setView(to);
    setTurn((t) => t + 1);
  };

  const change = (patch: Partial<Draft>) => {
    if (!risk || leaving) return;
    if (patch.choice === 'QUESTION') setHeld((h) => ({ ...h, [risk.id]: draft && draft.choice !== 'QUESTION' ? draft.choice : (h[risk.id] ?? '') }));
    setDrafts((all) => ({ ...all, [risk.id]: { ...(all[risk.id] ?? newDraft(risk, me.id)), ...patch } }));
    setErrors((e) => {
      const next = { ...e };
      (Object.keys(patch) as (keyof Draft)[]).forEach((k) => delete next[k as ErrorKey]);
      return next;
    });
  };

  const focusOn = (el: HTMLElement | null | undefined, message?: HTMLElement | null) => {
    if (!el) return;
    // With the confirm bar stuck to the bottom of the screen, bring the field clear of it
    const stacked = barRef.current ? getComputedStyle(barRef.current).display !== 'none' : false;
    if (stacked) {
      el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
    } else {
      el.focus();
      message?.scrollIntoView({ block: 'nearest' });
    }
  };
  const focusChoices = () => focusOn(document.querySelector<HTMLElement>('#dk-choice [role="radio"][data-state="checked"], #dk-choice [role="radio"]'));

  // After a failed confirm, once the messages are on the page, go to the first problem
  const [failed, setFailed] = React.useState(0);
  React.useEffect(() => {
    if (!failed) return;
    const first = errorOrder.find((k) => errors[k]);
    if (first === 'choice') focusChoices();
    else if (first) focusOn(document.getElementById(`dk-${first}`), document.getElementById(`dk-${first}-error`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  const confirm = () => {
    if (!risk || !ask || !draft || leaving) return;
    const e = check(ask, draft);
    setErrors(e);
    if (errorOrder.some((k) => e[k])) return setFailed((n) => n + 1);

    if (draft.choice === 'QUESTION') {
      commit(risk, me.id, draft);
      setAsked((x) => ({ ...x, [risk.id]: true }));
      setDrafts((all) => ({ ...all, [risk.id]: { ...draft, choice: held[risk.id] ?? '', field: '', reason: '' } }));
      setAnnounce(`Question on ${risk.number} sent to security.`);
      return;
    }

    const choice = draft.choice as Choice;
    // The next risk still waiting, looking forward from here and wrapping round
    let to: number | 'done' = 'done';
    for (let n = 1; n < items.length; n++) {
      const i = (index + n) % items.length;
      if (asks[i]) {
        to = i;
        break;
      }
    }
    setLeaving(risk);
    commit(risk, me.id, draft);
    setDid((x) => ({ ...x, [risk.id]: choice }));
    setAnnounce(`${risk.number}: ${recordedWord[choice].toLowerCase()}.`);
    timer.current = window.setTimeout(
      () => {
        setDrafts(({ [risk.id]: _recorded, ...rest }) => rest);
        go(to, 1);
      },
      reducedMotion() ? 0 : 200,
    );
  };

  const back = `/app/assessments/${a.id}`;
  const atSummary = view === 'done' && !leaving;

  return (
    <div className="@container flex min-h-[calc(100dvh-3.5rem)] flex-col overflow-x-clip">
      <div className="bar-glass z-30 border-b border-line @[47rem]:sticky @[47rem]:top-14">
        <div className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center gap-x-3 px-2 sm:px-4 xl:px-8">
          <div className="flex min-w-0 flex-1 basis-full items-center gap-1 @[47rem]:basis-0">
            <Link
              href={back}
              aria-label={`Back to assessment ${a.number}`}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-ink-2 transition-colors duration-150 hover:text-accent @[47rem]:h-12"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="tabular font-mono text-xs">{a.number}</span>
            </Link>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <p className="min-w-0 truncate pl-1 text-sm text-ink-2">{request.title}</p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 border-t border-line pl-2 @[47rem]:flex-none @[47rem]:justify-end @[47rem]:border-t-0 @[47rem]:pl-0">
            <div className="flex min-w-0 items-center gap-3">
              <StepMarks items={items} asks={asks} index={atSummary ? -1 : index} />
              <p className="tabular whitespace-nowrap font-mono text-xs text-ink-2">{atSummary ? 'Summary' : `Decision ${index + 1} of ${items.length}`}</p>
            </div>
            <div className="flex items-center">
              <Button variant="ghost" size="icon" className="max-sm:size-11" aria-label={atSummary ? 'Back to the last decision' : 'Previous decision'} disabled={!!leaving || index === 0} onClick={() => go(index - 1, -1)}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="max-sm:size-11"
                aria-label={index === items.length - 1 && allRecorded ? 'Summary' : 'Next decision'}
                disabled={!!leaving || atSummary || (index >= items.length - 1 && !allRecorded)}
                onClick={() => go(index >= items.length - 1 ? 'done' : index + 1, 1)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      {risk && draft ? (
        <>
          <div
            key={turn}
            inert={leaving ? true : undefined}
            style={{ '--dir': dir } as React.CSSProperties}
            className={cn('mx-auto w-full max-w-[90rem] flex-1 px-4 pb-12 pt-6 sm:px-6 @[47rem]:pt-8 xl:px-10', leaving ? styles.leave : styles.arrive)}
          >
            <div className="grid gap-8 @[47rem]:grid-cols-[minmax(0,3fr)_minmax(19rem,2fr)] @[47rem]:items-start @[47rem]:gap-7 @[68rem]:gap-12">
              <DecisionBrief db={db} risk={risk} meId={me.id} ask={ask} headingRef={headingRef} newPoint={!!asked[risk.id]} />
              <div className="@[47rem]:sticky @[47rem]:top-[7.75rem]">
                {ask ? (
                  <DecisionPanel
                    db={db}
                    risk={risk}
                    meId={me.id}
                    ask={ask}
                    draft={draft}
                    errors={errors}
                    asked={asked[risk.id]}
                    onChange={change}
                    onConfirm={confirm}
                    className="@[47rem]:max-h-[calc(100dvh-9rem)]"
                  />
                ) : (
                  <DecidedPanel db={db} risk={risk} a={a} did={did[risk.id]} />
                )}
              </div>
            </div>
          </div>

          {ask ? (
            <div ref={barRef} className="sticky bottom-0 z-30 mt-auto border-t border-line-strong bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 @[47rem]:hidden">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="tabular font-mono text-[0.6875rem] text-muted">{risk.number}</p>
                  <p className="truncate text-sm font-medium text-ink">{draft.choice ? choiceLabel[draft.choice] : 'Nothing chosen yet'}</p>
                </div>
                {/* One button throughout, so focus stays put when its job changes */}
                <Button variant={draft.choice ? 'primary' : 'outline'} className="h-11 px-5" disabled={!!leaving} onClick={draft.choice ? confirm : focusChoices}>
                  {draft.choice ? confirmLabel(ask, draft.choice) : 'Choose'}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <Summary key={turn} db={db} a={a} request={request} me={me} items={items} did={did} onOpen={(i) => go(i, -1)} headingRef={headingRef} />
      )}
    </div>
  );
}

/* Step marks: a tick for recorded, a dot for the one that is open, a ring for waiting */
function StepMarks({ items, asks, index }: { items: Risk[]; asks: (string | null)[]; index: number }) {
  if (items.length > 8) return null;
  return (
    <ol aria-label="Decisions" className="flex shrink-0 items-center">
      {items.map((k, i) => {
        const recorded = !asks[i];
        const open = i === index;
        return (
          <li key={k.id} aria-current={open ? 'step' : undefined} className="flex items-center">
            {i > 0 ? <span aria-hidden="true" className={cn('h-px w-3 transition-colors duration-[250ms]', recorded && !asks[i - 1] ? 'bg-accent' : 'bg-line-strong')} /> : null}
            <span
              className={cn(
                'grid size-[1.125rem] place-items-center rounded-full border transition-[background-color,border-color] duration-[250ms] ease-[var(--ease-out)]',
                recorded ? 'border-accent bg-accent text-accent-ink' : open ? 'border-accent bg-card' : 'border-field bg-card',
                open && 'outline outline-2 outline-offset-2 outline-accent/40',
              )}
            >
              {recorded ? <Check className={cn('size-3', styles.pop)} strokeWidth={3.5} aria-hidden="true" /> : open ? <span className="size-1.5 rounded-full bg-accent" /> : null}
              <span className="sr-only">{`${k.number}: ${recorded ? 'recorded' : 'waiting'}`}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const recordedWord: Record<Choice, string> = {
  ACCEPT: 'Accepted',
  TREAT: 'To be treated',
  APPROVE: 'Approved',
  SEND_BACK: 'Sent back',
  QUESTION: 'Questioned',
};

/* After the last decision: what was decided, what happens next, and the way out */
function Summary({
  db,
  a,
  request,
  me,
  items,
  did,
  onOpen,
  headingRef,
}: {
  db: DB;
  a: Assessment;
  request: AssessmentRequest;
  me: Person;
  items: Risk[];
  did: Record<string, Choice>;
  onOpen: (index: number) => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}) {
  const rows = items.map((k, i) => ({ k, i, waiting: !!askOf(k, a, me.id), what: did[k.id] ?? (k.decision?.action as Choice | undefined) }));
  const recorded = rows.filter((x) => !x.waiting);
  const waiting = rows.filter((x) => x.waiting);

  // What happens next, derived from where each risk now stands
  const next: string[] = [];
  const toApprove = new Map<string, string[]>();
  for (const { k } of recorded) {
    if (decisionState(k, a) === 'awaiting-executive' && k.executiveId && k.executiveId !== me.id) toApprove.set(k.executiveId, [...(toApprove.get(k.executiveId) ?? []), k.number]);
    if (did[k.id] === 'SEND_BACK') next.push(`${personName(db, k.ownerId)} decides ${k.number} again.`);
  }
  toApprove.forEach((numbers, exec) => next.unshift(`${personName(db, exec)} approves ${numbers.join(' and ')}.`));
  const round = assessmentRisks(db, a.id).some((k) => decisionState(k, a) !== 'decided');
  next.push(round ? 'Security releases the assessment when every decision is in.' : 'Every decision is in. Security releases the assessment next.');
  if (recorded.some((x) => x.k.decision?.action === 'TREAT')) next.push('Treatments are tracked from release, under My risks.');
  if (recorded.some((x) => x.k.decision?.action === 'ACCEPT')) next.push('Accepted risks come back to their owner for review in a year.');

  const detail = (k: Risk, what: Choice | undefined) => {
    if (what === 'SEND_BACK') return `${personName(db, k.ownerId)} decides again`;
    if (what === 'APPROVE') return `${personName(db, k.decision?.by)}’s decision to ${k.decision?.action === 'ACCEPT' ? 'accept' : 'treat'} stands`;
    if (k.decision?.action === 'TREAT') return `${personName(db, k.treatmentOwnerId)} · by ${fmtDate(k.treatmentResolveDate)}`;
    if (k.decision?.action === 'ACCEPT') return `Review by ${fmtDate(k.reviewDate)}`;
    return '';
  };

  return (
    <div style={{ '--dir': 1 } as React.CSSProperties} className={cn('relative isolate flex-1 overflow-hidden', styles.arrive)}>
      {waiting.length ? null : <DotField variant="quiet" className="h-[26rem]" />}
      <div className="mx-auto w-full max-w-[90rem] px-4 pb-16 pt-10 sm:px-6 @[47rem]:pt-14 xl:px-10">
        <svg viewBox="0 0 56 56" className="size-14" aria-hidden="true">
          <circle className={styles.ring} cx="28" cy="28" r="24" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" transform="rotate(-90 28 28)" />
          <path className={styles.tick} d="M17.5 28.5l7.5 7.5 14-15" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="tabular mt-6 font-mono text-xs text-muted">
          {a.number} · {request.title}
        </p>
        <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-serif text-[2rem] font-medium leading-[1.1] tracking-tight text-ink outline-none @[47rem]:text-[2.75rem]">
          {recorded.length === 0 ? 'Nothing recorded yet' : recorded.length === 1 ? 'Decision recorded' : `${recorded.length} decisions recorded`}
        </h1>

        <div className="mt-10 grid max-w-[72rem] gap-10 @[47rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @[47rem]:gap-12">
          <div className="flex min-w-0 flex-col gap-8">
            {recorded.length ? (
              <section aria-labelledby="dk-sum-decided">
                <h2 id="dk-sum-decided" className="mb-2.5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
                  What you decided
                </h2>
                <ul className="overflow-hidden rounded-2xl border border-line bg-card">
                  {recorded.map(({ k, what }, n) => (
                    <li key={k.id} style={{ '--i': n } as React.CSSProperties} className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line p-4 last:border-0 sm:px-5', styles.rise)}>
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="tabular font-mono text-[0.6875rem] text-muted">{k.number}</p>
                        <p className="mt-0.5 font-serif text-lg font-medium leading-snug tracking-tight text-ink">{k.title}</p>
                        <p className="mt-1 text-[0.8125rem] text-ink-2">{detail(k, what)}</p>
                      </div>
                      {what ? (
                        <StatusBadge tone={what === 'SEND_BACK' ? 'info' : 'success'} icon={what === 'SEND_BACK' ? Undo2 : what === 'TREAT' ? Wrench : CheckCircle2}>
                          {recordedWord[what]}
                        </StatusBadge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {waiting.length ? (
              <section aria-labelledby="dk-sum-waiting">
                <h2 id="dk-sum-waiting" className="mb-2.5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
                  Still waiting on you
                </h2>
                <ul className="overflow-hidden rounded-2xl border border-line bg-card">
                  {waiting.map(({ k, i }) => (
                    <li key={k.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line p-4 last:border-0 sm:px-5">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="tabular font-mono text-[0.6875rem] text-muted">{k.number}</p>
                        <p className="mt-0.5 text-sm font-medium text-ink">{k.title}</p>
                      </div>
                      <StatusBadge tone="info" icon={Clock3}>
                        Waiting
                      </StatusBadge>
                      <Button variant="outline" className="max-sm:h-11" onClick={() => onOpen(i)}>
                        Decide
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <section aria-labelledby="dk-sum-next" className="min-w-0">
            <h2 id="dk-sum-next" className="mb-2.5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
              What happens next
            </h2>
            <ol className="flex flex-col">
              {next.map((line, n) => (
                <li key={line} style={{ '--i': n + recorded.length } as React.CSSProperties} className={cn('flex gap-3 border-b border-line py-3 text-[0.9375rem] text-ink first:pt-0 last:border-0', styles.rise)}>
                  <span className="tabular pt-0.5 font-mono text-[0.6875rem] text-muted" aria-hidden="true">
                    {String(n + 1).padStart(2, '0')}
                  </span>
                  {line}
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap gap-2 [&>*]:max-sm:h-11 [&>*]:max-sm:flex-1">
              <Button asChild variant="primary">
                <Link href={`/app/assessments/${a.id}`}>Back to assessment</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/app">Go home</Link>
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
