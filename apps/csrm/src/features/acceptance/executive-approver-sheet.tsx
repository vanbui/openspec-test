'use client';

import { X } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { EmptyState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from '@/features/assessments/owner-combobox';
import { usePersonBatch } from '@/features/responses/use-person-batch';
import { cn } from '@/lib/utils';

import {
  APPROVER_SHEET_DRAFT,
  APPROVER_SHEET_EMPTY,
  EXECUTIVE_APPROVER_HINT,
  everyApproverRiskOption,
  setApproverActionName,
  type ApproverMode,
  type ApproverRisk,
} from './acceptance-domain';

/*
 * `Set executive approvers` (17.1-UI-SPEC §4, §13; 17 §2.2's sheet frame; X-13, X-40; D-15 to D-17, D-63): one executive
 * approver for every risk that needs one, or for the risks chosen, in one batch. From 768px a side sheet at the form
 * width; below it X-13's full-screen sheet with a visible `Close`. The choice is kept in the session store until it
 * applies. Applying hands the person and the risks to the Participants section's naming, which changes the page at once
 * with Undo. The editor loads this module with next/dynamic (D-65), so it is zod-free. The picker captions each person
 * the page knows can't approve; Strapi's eligibility rule decides and refuses the rest (D-16).
 */

export type ExecutiveApproverSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assessmentId: string;
  /** The session draft owner key; null keeps the choice for this page only. */
  ownerKey: string | null;
  initialMode: ApproverMode;
  /** The risks the opener chose (the `{u} without an executive approver` figure); empty for none. */
  initialRiskIds: readonly string[];
  /** The active risks whose served rating needs an executive approver. */
  risks: readonly ApproverRisk[];
  suggested: { label: string; people: readonly SuggestedPerson[] };
  /** The not-eligible rule for the risks chosen now, given their risk owners (§2.6), so the captions follow the choice. */
  notEligibleFor: (riskOwnerIds: readonly (string | null)[]) => (person: ActiveUser) => string | null;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  onApply: (approver: ActiveUser, riskIds: readonly string[]) => void;
};

export function ExecutiveApproverSheet(props: ExecutiveApproverSheetProps) {
  const { assessmentId, initialMode, initialRiskIds, notEligibleFor, onApply, onOpenChange, open, ownerKey, risks, searchOwners, suggested } = props;
  const batch = usePersonBatch({
    assessmentId, draft: { kind: APPROVER_SHEET_DRAFT, personKey: 'approver' }, initialMode, initialRiskIds, missingPerson: 'Choose an executive approver.', onApply, onOpenChange, open, ownerKey, risks,
  });
  const { checked, errors, mode, person: approver } = batch;
  /* §2.6 (WA-04): a person who owns any risk chosen now can't approve them; switching Apply to or ticking a risk re-reads it. */
  const notEligible = notEligibleFor(batch.chosen.map((risk) => risk.riskOwner));

  return (
    <SheetPrimitive.Root onOpenChange={onOpenChange} open={open}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <SheetPrimitive.Content
          aria-describedby={undefined}
          onCloseAutoFocus={batch.closeAutoFocus}
          className={cn(
            'fixed inset-0 z-50 flex flex-col bg-surface shadow-overlay outline-none',
            'md:left-auto md:w-[min(640px,100vw)] md:border-l md:border-border',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
            'motion-safe:md:data-[state=open]:slide-in-from-right motion-safe:md:data-[state=closed]:slide-out-to-right',
          )}
        >
          <div className="flex items-center justify-between gap-4 border-b border-border p-4 md:px-6">
            <SheetPrimitive.Title asChild><h2 className="text-heading-sm text-foreground">Set executive approvers</h2></SheetPrimitive.Title>
            <SheetPrimitive.Close asChild>
              <Button aria-label="Close executive approvers" className="h-11 shrink-0 md:h-9" type="button" variant="outline">
                <X aria-hidden="true" className="hidden md:block" />
                <span className="md:sr-only">Close</span>
              </Button>
            </SheetPrimitive.Close>
          </div>
          {risks.length === 0 ? (
            <div className="p-4 md:px-6">
              <EmptyState density="compact" description={APPROVER_SHEET_EMPTY.description} headingLevel="h3" kind="cleared" noun="risks" title={APPROVER_SHEET_EMPTY.title} />
            </div>
          ) : (
            <>
              <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain p-4 md:px-6">
                <SegmentedControl
                  label="Apply to"
                  onValueChange={batch.changeMode}
                  options={[{ value: 'every', label: everyApproverRiskOption(risks.length) }, { value: 'selected', label: 'Selected risks' }]}
                  value={mode}
                />
                {mode === 'selected' ? (
                  <fieldset aria-describedby={errors.risks ? batch.risksErrorId : undefined} className="grid min-w-0 gap-2">
                    <legend className="mb-2 text-sm font-medium">Risks</legend>
                    {errors.risks ? <p className="text-sm text-destructive" id={batch.risksErrorId}>{errors.risks}</p> : null}
                    <ul className="grid max-h-[min(24rem,45dvh)] gap-2 overflow-y-auto overscroll-contain pr-1">
                      {risks.map((risk) => {
                        const id = batch.riskFieldId(risk.documentId);
                        return (
                          <li className="flex items-start gap-3 rounded-md border border-border p-3" key={risk.documentId}>
                            <Checkbox checked={checked.has(risk.documentId)} className="mt-0.5" id={id} onCheckedChange={(state) => batch.toggle(risk.documentId, state === true)} />
                            <div className="grid min-w-0 gap-0.5">
                              <label className="line-clamp-2 text-sm [overflow-wrap:anywhere]" htmlFor={id}>{risk.riskNumber}{risk.riskStatement ? ` · ${risk.riskStatement}` : ''}</label>
                              <span className="text-xs text-muted-foreground">{risk.executiveApprover ? `Approver: ${risk.executiveApprover.displayName}` : 'No approver'}</span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {batch.allChecked ? null : (
                      <Button className="justify-self-start max-md:min-h-11" onClick={batch.selectAll} size="sm" type="button" variant="ghost">Select all</Button>
                    )}
                  </fieldset>
                ) : null}
                <div className="grid gap-1" ref={batch.personField}>
                  <OwnerCombobox
                    errorId={batch.personErrorId}
                    hint={EXECUTIVE_APPROVER_HINT}
                    invalid={Boolean(errors.person)}
                    label="Executive approver"
                    notEligible={notEligible}
                    onValueChange={batch.changePerson}
                    searchOwners={searchOwners}
                    selectedLabel="executive approver"
                    suggested={suggested}
                    value={approver}
                  />
                  {errors.person ? <p className="text-sm text-destructive" id={batch.personErrorId}>{errors.person}</p> : null}
                </div>
              </div>
              <div className="flex flex-col gap-2 border-t border-border p-4 md:flex-row md:justify-end md:px-6">
                <Button
                  aria-label={approver && batch.chosen.length > 0 ? setApproverActionName(approver.displayName, batch.chosen.length) : undefined}
                  className="max-md:min-h-11 max-md:w-full"
                  onClick={batch.apply}
                  type="button"
                >
                  Set executive approver
                </Button>
              </div>
            </>
          )}
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}
