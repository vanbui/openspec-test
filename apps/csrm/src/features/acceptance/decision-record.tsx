import { ChevronDown } from 'lucide-react';
import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import type { RiskDecisionView } from '@/features/assessments/assessment-schema';

import {
  AUTHORITY_LABELS,
  currentDecisionOf,
  decisionEntryLabel,
  decisionTrailOf,
  PART_LABELS,
  replacingRevisionOf,
  type AuthorityKind,
  type DecisionBlock,
} from './decision-record-model';

export { decisionEntryLabel } from './decision-record-model';

/*
 * X-45, the decision record (Phase 17.1 D-51, D-52, D-64; 17.1-UI-SPEC §8, §9; docs/design/csrm-design-direction.md
 * "Decision record"). One component for every surface that shows a risk's decision: the released view, the A4 report,
 * the analyst editor's released view and the Risk Register's risk detail, and later the editor and participant page in
 * a round. It renders what the decision block's rows say and decides nothing: no Accept control ever renders here
 * (Pitfall 17: `Decision: Accept` is a recorded value). Zod-free and hook-free, so a Server Component renders it as is;
 * the released history sits behind a native disclosure, which needs no client code and prints closed.
 */

const NOT_RECORDED = 'Not recorded';

/*
 * Phase 17.2 (17.2-13; D-14; X-50; 17.2-UI-SPEC §8; F-B11): a void entry's `Show what changed` loads the one decision
 * comparison body on demand, so the three first loads this module is on carry none of it.
 */
const ShowWhatChanged = dynamic(() => import('./decision-comparison').then((module) => module.ShowWhatChanged), {
  loading: () => null,
});

/** X-3: calendar dates (JDL LocalDate) carry no zone, so they format as the stored day. */
const calendarDateFormatter = new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' });

function calendarDate(value: string | null | undefined): string {
  return value ? calendarDateFormatter.format(new Date(value)) : NOT_RECORDED;
}

function authorityLabel(value: string | null): string | null {
  return value !== null && Object.hasOwn(AUTHORITY_LABELS, value) ? AUTHORITY_LABELS[value as AuthorityKind] : null;
}

function partLabel(part: RiskDecisionView['part']): string | null {
  return part === null ? null : PART_LABELS[part];
}

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3';
const WIDE = 'sm:col-span-2 lg:col-span-3';

function Row({ label, value, wide = false }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('grid min-w-0 gap-1', wide && WIDE)}>
      <dt className="micro-label text-muted-foreground">{label}</dt>
      <dd className={cn('min-w-0 break-words text-sm text-foreground', wide && 'whitespace-pre-wrap')}>{value}</dd>
    </div>
  );
}

/* The values of one act that it carries; plain text, wrapping anywhere. */
function ActValues({ row }: { row: RiskDecisionView }) {
  const authority = authorityLabel(row.authority);
  const rows: ReactNode[] = [];
  if (authority) rows.push(<Row key="authority" label="Authority" value={authority} />);
  if (row.treatmentOwner) rows.push(<Row key="owner" label="Treatment owner" value={row.treatmentOwner.displayName} />);
  if (row.treatmentResolveDate) rows.push(<Row key="resolve" label="Resolve by" value={calendarDate(row.treatmentResolveDate)} />);
  if (row.reviewDate) rows.push(<Row key="review" label="Review by" value={calendarDate(row.reviewDate)} />);
  if (row.rationale) rows.push(<Row key="rationale" label="Rationale" value={row.rationale} wide />);
  if (row.comment) rows.push(<Row key="comment" label="Comment" value={row.comment} wide />);
  if (row.treatmentPlan) rows.push(<Row key="plan" label="Treatment plan" value={row.treatmentPlan} wide />);
  return rows.length > 0 ? <dl className={GRID}>{rows}</dl> : null;
}

/** §8: `{name} · {part} · Round {n} · {instant}`, a revision adding ` · Revision {r}`. */
function Attribution({ row }: { row: RiskDecisionView }) {
  const parts = [row.actor?.displayName ?? 'A Security Analyst', partLabel(row.part), row.roundNumber === null ? null : `Round ${row.roundNumber}`]
    .filter((part): part is string => part !== null);
  return (
    <p className="text-xs text-muted-foreground">
      {parts.join(' · ')}
      {row.recordedAt ? <> · <LocalInstant style="date-time" value={row.recordedAt} /></> : null}
      {row.revision !== null && row.revision > 1 ? ` · Revision ${row.revision}` : null}
    </p>
  );
}

/** One trail entry (§8): its label, attribution, values, and why it no longer stands. */
function TrailEntry({ assessmentId, row, rows }: { assessmentId: string | null; row: RiskDecisionView; rows: readonly RiskDecisionView[] }) {
  const replacedBy = replacingRevisionOf(row, rows);
  return (
    <li className="grid min-w-0 gap-2 border-l-2 border-border pl-4">
      <p className="text-sm font-medium text-foreground">{decisionEntryLabel(row, rows)}</p>
      <Attribution row={row} />
      {row.act === 'void'
        ? (
          <p className="text-sm text-foreground">
            {row.voidCause === 'risk-withdrawn' ? 'The risk was withdrawn.' : `Superseded by a change in round ${row.voidRoundNumber ?? row.roundNumber ?? ''}.`}
          </p>
        )
        : <ActValues row={row} />}
      {/* 17.2-13 (§8): a void because the risk changed offers what changed, from the acceptance read. */}
      {assessmentId && row.act === 'void' && row.voidCause === 'risk-changed' && row.riskId
        ? <ShowWhatChanged assessmentId={assessmentId} caption={row.riskNumber ?? row.riskId} decisionId={row.id} riskId={row.riskId} />
        : null}
      {replacedBy !== null ? <p className="text-xs text-muted-foreground">Replaced by revision {replacedBy}</p> : null}
    </li>
  );
}

export type DecisionTrailProps = {
  /** The rows the trail lists, newest first (decisionTrailOf). */
  entries: readonly RiskDecisionView[];
  /** Every row of the risk, so a label and a caption name the rows they refer to. */
  rows: readonly RiskDecisionView[];
  /** 17.2-13 (§8): the assessment whose acceptance read serves a void's comparison; without it no void offers one. */
  assessmentId?: string | null;
};

/** §8: the decision trail, newest first. Nothing is removed. */
export function DecisionTrail({ assessmentId = null, entries, rows }: DecisionTrailProps) {
  return <ol className="grid min-w-0 gap-4">{entries.map((row) => <TrailEntry assessmentId={assessmentId} key={row.id} row={row} rows={rows} />)}</ol>;
}

export type DecisionRecordProps = {
  /** The risk's decision block as Strapi serves it: its authority and its decision rows, oldest first. */
  block: DecisionBlock;
  /** `released`: the history behind `Decision history ({k})`; `in-round`: the history listed under the group. */
  variant: 'released' | 'in-round';
  /** The page decides, as for the Risk's other groups: h4 under an h3 Risk number, h3 beside h3 groups. */
  headingLevel?: 3 | 4;
  /**
   * Phase 17.1 (17.1-14; 17.1-UI-SPEC §5.2): the in-round group's decision-state badge beside the heading, and its
   * `Waits on {name}` line under it. The page renders them; this component decides nothing.
   */
  status?: ReactNode;
  waitsOn?: ReactNode;
  /** 17.2-13 (§8): passed by the pages whose reader may read the acceptance read, so a void offers `Show what changed`. */
  assessmentId?: string | null;
};

/**
 * X-45's decision group (§9): h4 `Decision`, the current decision as a definition list, the neutral
 * `Time-limited exception` tag for a Critical exception, and its history. A released record renders nothing while the
 * block holds no current decision (a release before this flow); in a round the group shows its rows so far, or §13's
 * `No decision recorded yet` before the first.
 */
export function DecisionRecord({ assessmentId = null, block, headingLevel = 4, status = null, variant, waitsOn = null }: DecisionRecordProps) {
  const current = currentDecisionOf(block);
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  /*
   * 17.1-14 (§5.2): in a round the group shows while the sequence is still open too, with its state and the rows so far,
   * newest first; a released record still renders nothing without a current decision.
   */
  if (!current) {
    if (variant !== 'in-round') return null;
    const rows = decisionTrailOf(block, null);
    return (
      <section aria-label="Decision" className="grid min-w-0 gap-3" data-decision-record={variant}>
        <div className="flex flex-wrap items-center gap-2">
          <Heading className="text-heading-sm text-foreground">Decision</Heading>
          {status}
        </div>
        {waitsOn}
        {/* §13: the trail's empty state before any row, with no action. */}
        {rows.length > 0 ? <DecisionTrail assessmentId={assessmentId} entries={rows} rows={block.decisions} /> : <p className="text-sm text-muted-foreground">No decision recorded yet</p>}
      </section>
    );
  }
  const { approval, decision } = current;
  const trail = decisionTrailOf(block, current);
  const decider = [decision.actor?.displayName ?? NOT_RECORDED, partLabel(decision.part)].filter((part): part is string => part !== null).join(' · ');
  return (
    <section aria-label="Decision" className="grid min-w-0 gap-3" data-decision-record={variant}>
      <div className="flex flex-wrap items-center gap-2">
        <Heading className="text-heading-sm text-foreground">Decision</Heading>
        {status}
        {current.exception ? <Badge variant="muted">Time-limited exception</Badge> : null}
      </div>
      {waitsOn}
      {current.exception ? <p className="text-sm text-foreground">Exception review by {calendarDate(current.reviewDate)}</p> : null}
      <dl className={GRID}>
        <Row label="Decision" value={decision.choice ?? NOT_RECORDED} />
        <Row label="Decided by" value={decider} />
        <Row label="Authority" value={AUTHORITY_LABELS[current.authority]} />
        {approval ? (
          <Row
            label="Approved by"
            value={<>{approval.actor?.displayName ?? NOT_RECORDED} · Executive approver{approval.recordedAt ? <> · <LocalInstant style="date-long" value={approval.recordedAt} /></> : null}</>}
          />
        ) : null}
        {decision.choice === 'Treat' ? <Row label="Treatment owner" value={decision.treatmentOwner?.displayName ?? NOT_RECORDED} /> : null}
        {decision.choice === 'Treat' ? <Row label="Resolve by" value={calendarDate(decision.treatmentResolveDate)} /> : null}
        <Row label="Review by" value={calendarDate(current.reviewDate)} />
        {decision.rationale ? <Row label="Rationale" value={decision.rationale} wide /> : null}
        {decision.choice === 'Treat' ? <Row label="Treatment plan" value={decision.treatmentPlan ?? NOT_RECORDED} wide /> : null}
      </dl>
      {trail.length > 0 && variant === 'released' ? (
        <details className="group grid min-w-0 gap-3">
          <summary className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden')}>
            Decision history ({trail.length.toLocaleString('en-AU')})
            <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="pt-3"><DecisionTrail assessmentId={assessmentId} entries={trail} rows={block.decisions} /></div>
        </details>
      ) : null}
      {trail.length > 0 && variant === 'in-round' ? <DecisionTrail assessmentId={assessmentId} entries={trail} rows={block.decisions} /> : null}
    </section>
  );
}
