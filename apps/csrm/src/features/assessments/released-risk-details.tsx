import { useId, type ReactNode } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { StatusBadge } from '@/components/csrm/status-badge';
import { cn } from '@/lib/utils';
import { DecisionRecord } from '@/features/acceptance/decision-record';
import type { DecisionBlock } from '@/features/acceptance/decision-record-model';

import type { ActiveUser, AssessmentRiskListItem, ControlImplementation } from './assessment-schema';
import { controlLabel } from './control-label';

/*
 * One read-only Risk for both actors (D-34, UI-SPEC §15.2, UI-D20): the Requestor's released view and the
 * analyst's read-only editor render it, so a released Risk reads the same to everyone who may see it. It is
 * zod-free (types only from the schema module) and names every relation, never an internal id.
 */

/** Calendar dates (JDL LocalDate) carry no zone, so they format as the stored day (D-19). */
const calendarDateFormatter = new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' });

const NOT_RECORDED = 'Not recorded';

export function formatCalendarDate(value: string | null | undefined): string {
  return value ? calendarDateFormatter.format(new Date(value)) : NOT_RECORDED;
}

function text(value: string | null | undefined): string {
  return value?.trim() || NOT_RECORDED;
}

function personName(person: Pick<ActiveUser, 'displayName'> | null): string {
  return text(person?.displayName);
}

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3';
const WIDE = 'sm:col-span-2 lg:col-span-3';

function Row({ label, marker = null, value, wide = false }: { label: string; marker?: ReactNode; value: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('grid min-w-0 gap-1', wide && WIDE)}>
      {/* 17.2-UI-SPEC §2: a contest marker sits after the label, and wraps under it on a phone. */}
      <dt className={cn('micro-label text-muted-foreground', marker !== null && 'flex flex-wrap items-center gap-x-2 max-md:flex-col max-md:items-start')}>{label}{marker}</dt>
      <dd className={cn('min-w-0 break-words text-sm text-foreground', wide && 'whitespace-pre-wrap')}>{value}</dd>
    </div>
  );
}

function Group({ children, headingLevel, title }: { children: ReactNode; headingLevel: 3 | 4; title: string }) {
  const headingId = useId();
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-3">
      <Heading className="text-heading-sm text-foreground" id={headingId}>{title}</Heading>
      {children}
    </section>
  );
}

function ControlImplementationDetails({ action, implementation }: { action?: ReactNode; implementation: ControlImplementation }) {
  return (
    <li className="grid gap-2 rounded-lg border border-border bg-background p-4">
      {action ? <div className="flex justify-end">{action}</div> : null}
      <dl className={GRID}>
        <Row label="Control" value={implementation.controlSummary ? controlLabel(implementation.controlSummary) : NOT_RECORDED} />
        <Row label="Control owner" value={personName(implementation.controlOwner)} />
        <Row label="Status" value={implementation.controlStatus ?? NOT_RECORDED} />
        <Row label="Effectiveness" value={implementation.effectivenessRating ?? NOT_RECORDED} />
        <Row label="Implementation due" value={formatCalendarDate(implementation.implementationDueDate)} />
        <Row label="Implemented" value={formatCalendarDate(implementation.implementedDate)} />
        <Row label="Review date" value={formatCalendarDate(implementation.reviewDate)} />
        <Row label="Evidence" value={text(implementation.evidence)} wide />
      </dl>
    </li>
  );
}

export type ReleasedRiskDetailsProps = {
  risk: AssessmentRiskListItem;
  implementations: readonly ControlImplementation[];
  /** The page decides: h4 under the released view's h3 Risk number, h3 in the analyst's read-only editor. */
  groupHeadingLevel: 3 | 4;
  /**
   * Phase 17.1 (D-51; 17.1-UI-SPEC §9): the released risk's decision block. Its X-45 group follows `Ownership and
   * treatment`; a block with no current decision (a release before this flow) shows none.
   */
  decision?: DecisionBlock | null;
  /**
   * Phase 17.1 (17.1-15; 17.1-UI-SPEC §6.4): before release, the participant page's `Recommended treatment` group, which
   * takes `Ownership and treatment`'s place so the analyst's treatment never reads as a decision (Pitfall 17).
   */
  treatmentGroup?: ReactNode;
  /** Phase 17.2 (17.2-12; 17.2-UI-SPEC §3.1): a control implementation row's own action, `Contest` on the participant page. */
  controlAction?: (implementation: ControlImplementation) => ReactNode;
  /** Phase 17.2 (17.2-12; 17.2-UI-SPEC §2): a field's contest marker, by the risk field it shows (`treatmentPlan` …). */
  fieldMarker?: (field: string, label: string) => ReactNode;
  /**
   * 17.2-UI-SPEC pilot amendment 10 (ruling 43): the released participant card's served contest targets this group
   * otherwise omits (`executiveApprover` after Risk owner, `treatmentResolveDate` after Target date), each with its served
   * label and value. Only the participant card and (pilot amendment 11, ruling 44) the analyst editor's read-only risk pass
   * them, so 10 §15.2's other consumers (the report, the withdrawn card's details) are unchanged.
   */
  ownershipRows?: readonly ServedTargetRow[];
};

/** A row the participant card adds for a served contest target: the served field, its served label and its value. */
export type ServedTargetRow = { field: string; label: string; value: ReactNode };

export function ReleasedRiskDetails({ controlAction, decision, fieldMarker, groupHeadingLevel, implementations, ownershipRows, risk, treatmentGroup }: ReleasedRiskDetailsProps) {
  const marker = (field: string, label: string): ReactNode => fieldMarker?.(field, label) ?? null;
  const served = (field: string): ReactNode => {
    const row = ownershipRows?.find((candidate) => candidate.field === field);
    return row ? <Row label={row.label} marker={marker(field, row.label)} value={row.value} /> : null;
  };
  return (
    <div className="grid min-w-0 gap-6">
      <dl className={GRID}>
        <Row label="Information system impacted" marker={marker('informationSystemImpacted', 'Information system impacted')} value={text(risk.informationSystemImpacted?.name)} />
        <Row label="Information asset impacted" marker={marker('informationAssetImpacted', 'Information asset impacted')} value={text(risk.informationAssetImpacted?.name)} />
      </dl>
      <Group headingLevel={groupHeadingLevel} title="Ratings">
        <dl className={GRID}>
          <Row label="Inherent likelihood" value={text(risk.inherentLikelihood)} />
          <Row label="Highest inherent consequence" value={text(risk.highestInherentConsequence)} />
          <Row label="Inherent risk rating" marker={marker('inherentRating', 'Inherent risk rating')} value={risk.inherentRating ? <RiskRatingBadge rating={risk.inherentRating} /> : NOT_RECORDED} />
          <Row label="Residual likelihood" value={text(risk.residualLikelihood)} />
          <Row label="Highest residual consequence" value={text(risk.highestResidualConsequence)} />
          <Row label="Residual risk rating" marker={marker('residualRating', 'Residual risk rating')} value={risk.residualRating ? <RiskRatingBadge rating={risk.residualRating} /> : NOT_RECORDED} />
        </dl>
      </Group>
      {treatmentGroup ?? <Group headingLevel={groupHeadingLevel} title="Ownership and treatment">
        <dl className={GRID}>
          <Row label="Risk owner" marker={marker('riskOwner', 'Risk owner')} value={personName(risk.riskOwner)} />
          {served('executiveApprover')}
          <Row label="Treatment owner" marker={marker('treatmentOwner', 'Treatment owner')} value={personName(risk.treatmentOwner)} />
          <Row label="Treatment action" marker={marker('treatmentAction', 'Treatment action')} value={risk.treatmentAction ?? NOT_RECORDED} />
          <Row label="Treatment status" value={risk.treatmentStatus ? <StatusBadge family="treatment" value={risk.treatmentStatus} /> : NOT_RECORDED} />
          <Row label="Target date" marker={marker('targetDate', 'Target date')} value={formatCalendarDate(risk.targetDate)} />
          {served('treatmentResolveDate')}
          <Row label="Treatment plan" marker={marker('treatmentPlan', 'Treatment plan')} value={text(risk.treatmentPlan)} wide />
        </dl>
      </Group>}
      {decision ? <DecisionRecord block={decision} headingLevel={groupHeadingLevel} variant="released" /> : null}
      <Group headingLevel={groupHeadingLevel} title="Mitigation control implementations">
        {implementations.length > 0
          ? <ul className="grid gap-3">{implementations.map((implementation) => <ControlImplementationDetails action={controlAction?.(implementation)} implementation={implementation} key={implementation.documentId} />)}</ul>
          : <p className="text-sm text-muted-foreground">No mitigation control implementations are recorded.</p>}
      </Group>
    </div>
  );
}
