'use client';

import { Ellipsis, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { approverNotEligible } from '@/features/acceptance/acceptance-lines';
import type { ApproverRisk } from '@/features/acceptance/acceptance-domain';
import { canMutateAssessment } from '@/features/assessments/assessment-domain';
import { useExecutiveApproverNaming, useRiskOwnerNomination } from '@/features/responses/participants-section';
import { ASSIGNED_ANALYST_NOT_ELIGIBLE, partLabel, type NominationRisk } from '@/features/responses/response-domain';
import { residualEligible } from '@/features/risk-curation/risk-curation-domain';
import { cn } from '@/lib/utils';

import type { RiskSheetContext } from './risk-detail-sheet';

/*
 * The toolbar's `More risk actions` (18-UI-SPEC §2.2; D-06): the assessment-wide acts the Overview offers, each opening
 * its earlier sheet or form unchanged, with the props the Overview gives it: `Suggest more risks` (16-13's start form,
 * in a side sheet), `Set one risk owner` (17-15's nomination sheet), `Set one executive approver` (17.1's naming sheet)
 * and `Reassess residual risk for all` (17-16's form). It loads on the pill's first press, so the grid's first load
 * carries only the pill. Offering an act is a courtesy: Strapi decides each one.
 */

const NominationSheet = dynamic(() => import('@/features/responses/nomination-sheet').then((module) => module.NominationSheet), { ssr: false });
const ExecutiveApproverSheet = dynamic(() => import('@/features/acceptance/executive-approver-sheet').then((module) => module.ExecutiveApproverSheet), { ssr: false });
const ProposalsStartForm = dynamic(() => import('@/features/risk-curation/ai-proposals-section-client').then((module) => module.ProposalsStartForm), { ssr: false });
const ResidualReassessmentForm = dynamic(() => import('@/features/risk-curation/residual-reassessment-form').then((module) => module.ResidualReassessmentForm), { ssr: false });

type Opened = 'suggest' | 'owner' | 'approver' | 'reassess' | null;

export type RiskTableActionsMenuProps = {
  readonly context: RiskSheetContext;
  /** The pill's own press opened the menu. */
  readonly defaultOpen?: boolean;
};

/** The pill and its menu, as the toolbar shows them in editable mode. */
export function RiskTableActionsMenu({ context, defaultOpen = false }: RiskTableActionsMenuProps) {
  const router = useRouter();
  const { assessment, ownerKey, searchOwners } = context;
  const assessmentId = assessment.documentId;
  const requestId = assessment.assessmentRequest.documentId;
  const [menuOpen, setMenuOpen] = useState(defaultOpen);
  const [opened, setOpened] = useState<Opened>(null);
  const [openedAt, setOpenedAt] = useState(0);
  const open = (which: Opened) => {
    setOpened(which);
    setOpenedAt(Date.now());
  };
  const refresh = () => router.refresh();
  /* WR-10 (WCAG 2.4.3): a sheet opened from a menu item has no trigger of its own, so focus goes back to the pill. */
  const pill = useRef<HTMLButtonElement>(null);
  const backToPill = (event: Event) => {
    event.preventDefault();
    pill.current?.focus();
  };

  /* The Overview's facts for the four acts, from the same analyst read. */
  const active = useMemo(() => assessment.risks.filter((risk) => !risk.withdrawal), [assessment.risks]);
  const nominationRisks = useMemo<NominationRisk[]>(() => active.map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    riskStatement: risk.riskStatement,
    riskOwner: risk.riskOwner ?? null,
  })), [active]);
  const approverRisks = useMemo<ApproverRisk[]>(() => active.map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    riskStatement: risk.riskStatement,
    riskOwner: risk.riskOwner ?? null,
    executiveApprover: risk.executiveApprover ?? null,
    needsApprover: risk.authority?.executiveApproverRequired === true,
  })), [active]);
  const openRound = assessment.responseRounds.current;
  const nomination = useRiskOwnerNomination({ assessmentId, requestId, risks: nominationRisks, roundNumber: openRound?.number ?? null });
  const naming = useExecutiveApproverNaming({ assessmentId, requestId, risks: approverRisks });
  const assignedAnalystId = assessment.releaseForResponse.assignedAnalyst?.documentId ?? null;
  const ownerNames = useMemo(() => Object.fromEntries([...assessment.ownerLabels, ...assessment.participants].map((person) => [person.documentId, person.displayName])), [assessment.ownerLabels, assessment.participants]);
  const suggested = useMemo(() => ({
    label: 'On this request',
    people: assessment.participants
      .filter((person) => person.documentId !== assignedAnalystId)
      .map((person) => ({ documentId: person.documentId, displayName: person.displayName, part: partLabel(person.parts) })),
  }), [assessment.participants, assignedAnalystId]);
  const eligibleCount = active.filter((risk) => residualEligible(risk, (risk.controlImplementations ?? []).length)).length;
  const mutable = canMutateAssessment(assessment);
  const ai = context.aiActions ?? { suggest: false, reassess: false };
  const item = 'max-md:min-h-11';

  return (
    <>
      <DropdownMenu onOpenChange={setMenuOpen} open={menuOpen}>
        <DropdownMenuTrigger asChild>
          {/* WR-16 (R10; §11): phones offer no assessment-wide AI acts; the Overview offers them at every width. */}
          <Button className="rounded-full max-md:hidden" ref={pill} size="sm" type="button" variant="outline"><Ellipsis aria-hidden="true" />More risk actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {ai.suggest ? <DropdownMenuItem className={item} onSelect={() => open('suggest')}>Suggest more risks</DropdownMenuItem> : null}
          {mutable && nominationRisks.length > 0 ? <DropdownMenuItem className={item} onSelect={() => open('owner')}>Set one risk owner</DropdownMenuItem> : null}
          {mutable && approverRisks.some((risk) => risk.needsApprover) ? <DropdownMenuItem className={item} onSelect={() => open('approver')}>Set one executive approver</DropdownMenuItem> : null}
          {ai.reassess && eligibleCount > 0 ? <DropdownMenuItem className={item} onSelect={() => open('reassess')}>Reassess residual risk for all</DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {opened === 'suggest' ? (
        <SheetPrimitive.Root onOpenChange={(next) => { if (!next) setOpened(null); }} open>
          <SheetPrimitive.Portal>
            <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay" />
            <SheetPrimitive.Content aria-describedby={undefined} className={cn('fixed inset-0 z-50 flex flex-col gap-4 bg-surface p-4 shadow-overlay outline-none', 'md:left-auto md:w-[min(640px,100vw)] md:border-l md:border-border md:px-6')} onCloseAutoFocus={backToPill}>
              <div className="flex items-start justify-between gap-4">
                <SheetPrimitive.Title className="text-heading-sm text-foreground">Suggest more risks</SheetPrimitive.Title>
                <SheetPrimitive.Close asChild>
                  <Button className="h-11 shrink-0 md:h-9" type="button" variant="outline"><X aria-hidden="true" className="hidden md:block" /><span className="md:sr-only">Close</span></Button>
                </SheetPrimitive.Close>
              </div>
              <ProposalsStartForm assessmentId={assessmentId} onStarted={() => { setOpened(null); refresh(); }} ownerKey={ownerKey} />
            </SheetPrimitive.Content>
          </SheetPrimitive.Portal>
        </SheetPrimitive.Root>
      ) : null}
      {opened === 'owner' ? (
        <NominationSheet
          assessmentId={assessmentId}
          initialMode="every"
          initialRiskIds={[]}
          key={openedAt}
          notEligible={(person) => (person.documentId === assignedAnalystId ? ASSIGNED_ANALYST_NOT_ELIGIBLE : null)}
          onApply={(owner, riskIds) => { void nomination.apply(owner, riskIds).then(refresh); }}
          onOpenChange={(next) => { if (!next) setOpened(null); }}
          open
          ownerKey={ownerKey}
          ownerNames={ownerNames}
          risks={nominationRisks}
          searchOwners={searchOwners}
          suggested={suggested}
        />
      ) : null}
      {opened === 'approver' ? (
        <ExecutiveApproverSheet
          assessmentId={assessmentId}
          initialMode="every"
          initialRiskIds={[]}
          key={openedAt}
          notEligibleFor={(riskOwnerIds) => (person) => approverNotEligible(person, {
            assignedAnalystId,
            reviewerId: assessment.review.reviewedBy?.documentId ?? null,
            peerApproverId: assessment.review.peerApproval.approver?.documentId ?? null,
            riskOwnerIds: new Set(riskOwnerIds.filter((id): id is string => id !== null)),
          })}
          onApply={(approver, riskIds) => { void naming.apply(approver, riskIds).then(refresh); }}
          onOpenChange={(next) => { if (!next) setOpened(null); }}
          open
          ownerKey={ownerKey}
          risks={approverRisks.filter((risk) => risk.needsApprover)}
          searchOwners={searchOwners}
          suggested={suggested}
        />
      ) : null}
      {opened === 'reassess' ? (
        <div className="basis-full" data-slot="risk-table-reassess">
          <ResidualReassessmentForm assessmentId={assessmentId} defaultOpen eligibleCount={eligibleCount} key={openedAt} onClose={() => setOpened(null)} onStarted={() => { setOpened(null); refresh(); }} ownerKey={ownerKey} scope="assessment" />
        </div>
      ) : null}
    </>
  );
}
