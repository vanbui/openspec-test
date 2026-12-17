'use client';

import { X } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from '@/features/assessments/owner-combobox';
import { cn } from '@/lib/utils';

import { NOMINATION_DRAFT, OWNER_PICKER_HINT, setOwnerActionName, type NominationMode, type NominationRisk } from './response-domain';
import { usePersonBatch } from './use-person-batch';

/*
 * `Set risk owners` (17-UI-SPEC §2.2; X-13, X-40; D-17, D-55, D-70): one owner for every active Risk, or for the Risks
 * chosen, in one batch. From 768px a side sheet at the form width; below it X-13's full-screen sheet with a visible
 * `Close` named `Close risk owners`. The choice is kept in the session store until the change applies. Applying hands
 * the person and the Risks to the Participants section's nomination, which changes the page at once; the editor loads
 * this module with next/dynamic (D-72), so its first load carries none of it. The picker never offers the request's
 * assigned analyst, and Strapi refuses them anyway (D-20).
 */

export type NominationSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assessmentId: string;
  /** The session draft owner key; null keeps the choice for this page only. */
  ownerKey: string | null;
  initialMode: NominationMode;
  /** The Risks the opener chose (the `{u} without an owner` figure); empty for none. */
  initialRiskIds: readonly string[];
  /** The active Risks. */
  risks: readonly NominationRisk[];
  ownerNames: Readonly<Record<string, string>>;
  suggested: { label: string; people: readonly SuggestedPerson[] };
  notEligible: (person: ActiveUser) => string | null;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  onApply: (owner: ActiveUser, riskIds: readonly string[]) => void;
};

export function NominationSheet(props: NominationSheetProps) {
  const { assessmentId, initialMode, initialRiskIds, notEligible, onApply, onOpenChange, open, ownerKey, ownerNames, risks, searchOwners, suggested } = props;
  const batch = usePersonBatch({
    assessmentId, draft: { kind: NOMINATION_DRAFT, personKey: 'owner' }, initialMode, initialRiskIds, missingPerson: 'Choose a risk owner.', onApply, onOpenChange, open, ownerKey, risks,
  });
  const { checked, errors, mode, person: owner } = batch;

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
            <SheetPrimitive.Title asChild><h2 className="text-heading-sm text-foreground">Set risk owners</h2></SheetPrimitive.Title>
            <SheetPrimitive.Close asChild>
              <Button aria-label="Close risk owners" className="h-11 shrink-0 md:h-9" type="button" variant="outline">
                <X aria-hidden="true" className="hidden md:block" />
                <span className="md:sr-only">Close</span>
              </Button>
            </SheetPrimitive.Close>
          </div>
          <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain p-4 md:px-6">
            <SegmentedControl
              label="Apply to"
              onValueChange={batch.changeMode}
              options={[{ value: 'every', label: `Every risk (${risks.length.toLocaleString('en-AU')})` }, { value: 'selected', label: 'Selected risks' }]}
              value={mode}
            />
            {mode === 'selected' ? (
              <fieldset aria-describedby={errors.risks ? batch.risksErrorId : undefined} className="grid min-w-0 gap-2">
                <legend className="mb-2 text-sm font-medium">Risks</legend>
                {errors.risks ? <p className="text-sm text-destructive" id={batch.risksErrorId}>{errors.risks}</p> : null}
                <ul className="grid max-h-[min(24rem,45dvh)] gap-2 overflow-y-auto overscroll-contain pr-1">
                  {risks.map((risk) => {
                    const id = batch.riskFieldId(risk.documentId);
                    const ownerName = risk.riskOwner === null ? null : ownerNames[risk.riskOwner] ?? 'Name not available';
                    return (
                      <li className="flex items-start gap-3 rounded-md border border-border p-3" key={risk.documentId}>
                        <Checkbox checked={checked.has(risk.documentId)} className="mt-0.5" id={id} onCheckedChange={(state) => batch.toggle(risk.documentId, state === true)} />
                        <div className="grid min-w-0 gap-0.5">
                          <label className="line-clamp-2 text-sm [overflow-wrap:anywhere]" htmlFor={id}>{risk.riskNumber}{risk.riskStatement ? ` · ${risk.riskStatement}` : ''}</label>
                          <span className="text-xs text-muted-foreground">{ownerName === null ? 'No owner' : `Owner: ${ownerName}`}</span>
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
                hint={OWNER_PICKER_HINT}
                invalid={Boolean(errors.person)}
                label="Risk owner"
                notEligible={notEligible}
                onValueChange={batch.changePerson}
                searchOwners={searchOwners}
                selectedLabel="risk owner"
                suggested={suggested}
                value={owner}
              />
              {errors.person ? <p className="text-sm text-destructive" id={batch.personErrorId}>{errors.person}</p> : null}
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t border-border p-4 md:flex-row md:justify-end md:px-6">
            <Button
              aria-label={owner && batch.chosen.length > 0 ? setOwnerActionName(owner.displayName, batch.chosen.length) : undefined}
              className="max-md:min-h-11 max-md:w-full"
              onClick={batch.apply}
              type="button"
            >
              Set risk owner
            </Button>
          </div>
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}
