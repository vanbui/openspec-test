'use client';

import { X } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from '@/features/assessments/owner-combobox';
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';
import { cn } from '@/lib/utils';

import { PARTICIPANTS_HEADING_ID } from './participants-section';
import { NOMINATION_DRAFT, OWNER_PICKER_HINT, setOwnerActionName, type NominationMode, type NominationRisk } from './response-domain';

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

type KeptChoice = { mode: NominationMode; riskIds: string[]; owner: ActiveUser | null };

/* A kept choice is read defensively: anything that is not one is no choice. */
function readKept(ownerKey: string | null, assessmentId: string): KeptChoice | null {
  if (!ownerKey) return null;
  try {
    const value: unknown = JSON.parse(readSessionDraft(NOMINATION_DRAFT, ownerKey, assessmentId) ?? 'null');
    if (typeof value !== 'object' || value === null) return null;
    const kept = value as Partial<KeptChoice>;
    const mode = kept.mode === 'selected' ? 'selected' : 'every';
    const riskIds = Array.isArray(kept.riskIds) ? kept.riskIds.filter((id): id is string => typeof id === 'string') : [];
    const owner = kept.owner && typeof kept.owner.documentId === 'string' && typeof kept.owner.displayName === 'string'
      ? { documentId: kept.owner.documentId, displayName: kept.owner.displayName }
      : null;
    return { mode, riskIds, owner };
  } catch {
    return null;
  }
}

export function NominationSheet(props: NominationSheetProps) {
  const { assessmentId, initialMode, initialRiskIds, notEligible, onApply, onOpenChange, open, ownerKey, ownerNames, risks, searchOwners, suggested } = props;
  const [initial] = useState(() => {
    const kept = readKept(ownerKey, assessmentId);
    const activeIds = new Set(risks.map((risk) => risk.documentId));
    /* The figure's Risks win over a kept choice's; the kept person stays. */
    if (initialRiskIds.length > 0) return { mode: 'selected' as const, riskIds: initialRiskIds.filter((id) => activeIds.has(id)), owner: kept?.owner ?? null };
    /* UR-11 (§2.2): the opener's mode wins over a kept choice's; the kept person and risks stay. */
    return { mode: initialMode, riskIds: (kept?.riskIds ?? []).filter((id) => activeIds.has(id)), owner: kept?.owner ?? null };
  });
  const [mode, setMode] = useState<NominationMode>(initial.mode);
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(initial.riskIds));
  const [owner, setOwner] = useState<ActiveUser | null>(initial.owner);
  const [errors, setErrors] = useState<{ owner?: string; risks?: string }>({});
  const fieldId = useId();
  const ownerField = useRef<HTMLDivElement>(null);
  /*
   * UR-04 (§2.2; X-13; contract 2.4.3): the sheet has no Radix trigger, so it remembers its opener as it opens (a layout
   * effect runs before Radix's focus scope moves focus in). Closing returns focus there; an Apply moves it to the
   * Participants heading instead, once the sheet's focus trap has gone.
   */
  const opener = useRef<HTMLElement | null>(null);
  const applied = useRef(false);
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  }, [open]);
  const closeAutoFocus = (event: Event) => {
    event.preventDefault();
    const target = applied.current ? document.getElementById(PARTICIPANTS_HEADING_ID) : opener.current;
    applied.current = false;
    if (target?.isConnected) target.focus();
  };
  const ownerErrorId = `${fieldId}-owner-error`;
  const risksErrorId = `${fieldId}-risks-error`;

  const keep = (next: KeptChoice) => {
    if (ownerKey) writeSessionDraft(NOMINATION_DRAFT, ownerKey, assessmentId, JSON.stringify(next));
  };
  const update = (next: Partial<KeptChoice>) => {
    const choice = { mode: next.mode ?? mode, riskIds: next.riskIds ?? [...checked], owner: next.owner === undefined ? owner : next.owner };
    keep(choice);
  };

  const chosenIds = mode === 'every' ? risks.map((risk) => risk.documentId) : risks.filter((risk) => checked.has(risk.documentId)).map((risk) => risk.documentId);
  const allChecked = risks.every((risk) => checked.has(risk.documentId));

  function toggle(riskId: string, on: boolean) {
    const next = new Set(checked);
    if (on) next.add(riskId);
    else next.delete(riskId);
    setChecked(next);
    if (errors.risks && next.size > 0) setErrors((current) => ({ ...current, risks: undefined }));
    update({ riskIds: [...next] });
  }

  function apply() {
    const next = {
      owner: owner ? undefined : 'Choose a risk owner.',
      risks: chosenIds.length > 0 ? undefined : 'Choose at least one risk.',
    };
    setErrors(next);
    if (!owner || chosenIds.length === 0) {
      /* UR-14 (contract 3.3.1): focus moves to the first invalid field, in reading order, which its error describes. */
      const firstRisk = risks[0];
      if (next.risks && mode === 'selected' && firstRisk) document.getElementById(`${fieldId}-risk-${firstRisk.documentId}`)?.focus();
      else ownerField.current?.querySelector<HTMLInputElement>('input')?.focus();
      return;
    }
    if (ownerKey) clearSessionDraft(NOMINATION_DRAFT, ownerKey, assessmentId);
    applied.current = true;
    onApply(owner, chosenIds);
    onOpenChange(false);
  }

  return (
    <SheetPrimitive.Root onOpenChange={onOpenChange} open={open}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <SheetPrimitive.Content
          aria-describedby={undefined}
          onCloseAutoFocus={closeAutoFocus}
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
              onValueChange={(value) => { setMode(value); update({ mode: value }); if (value === 'every') setErrors((current) => ({ ...current, risks: undefined })); }}
              options={[{ value: 'every', label: `Every risk (${risks.length.toLocaleString('en-AU')})` }, { value: 'selected', label: 'Selected risks' }]}
              value={mode}
            />
            {mode === 'selected' ? (
              <fieldset aria-describedby={errors.risks ? risksErrorId : undefined} className="grid min-w-0 gap-2">
                <legend className="mb-2 text-sm font-medium">Risks</legend>
                {errors.risks ? <p className="text-sm text-destructive" id={risksErrorId}>{errors.risks}</p> : null}
                <ul className="grid max-h-[min(24rem,45dvh)] gap-2 overflow-y-auto overscroll-contain pr-1">
                  {risks.map((risk) => {
                    const id = `${fieldId}-risk-${risk.documentId}`;
                    const ownerName = risk.riskOwner === null ? null : ownerNames[risk.riskOwner] ?? 'Name not available';
                    return (
                      <li className="flex items-start gap-3 rounded-md border border-border p-3" key={risk.documentId}>
                        <Checkbox checked={checked.has(risk.documentId)} className="mt-0.5" id={id} onCheckedChange={(state) => toggle(risk.documentId, state === true)} />
                        <div className="grid min-w-0 gap-0.5">
                          <label className="line-clamp-2 text-sm [overflow-wrap:anywhere]" htmlFor={id}>{risk.riskNumber}{risk.riskStatement ? ` · ${risk.riskStatement}` : ''}</label>
                          <span className="text-xs text-muted-foreground">{ownerName === null ? 'No owner' : `Owner: ${ownerName}`}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {allChecked ? null : (
                  <Button className="justify-self-start max-md:min-h-11" onClick={() => { const next = new Set(risks.map((risk) => risk.documentId)); setChecked(next); setErrors((current) => ({ ...current, risks: undefined })); update({ riskIds: [...next] }); }} size="sm" type="button" variant="ghost">Select all</Button>
                )}
              </fieldset>
            ) : null}
            <div className="grid gap-1" ref={ownerField}>
              <OwnerCombobox
                errorId={ownerErrorId}
                hint={OWNER_PICKER_HINT}
                invalid={Boolean(errors.owner)}
                label="Risk owner"
                notEligible={notEligible}
                onValueChange={(person) => { setOwner(person); update({ owner: person }); if (person) setErrors((current) => ({ ...current, owner: undefined })); }}
                searchOwners={searchOwners}
                selectedLabel="risk owner"
                suggested={suggested}
                value={owner}
              />
              {errors.owner ? <p className="text-sm text-destructive" id={ownerErrorId}>{errors.owner}</p> : null}
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t border-border p-4 md:flex-row md:justify-end md:px-6">
            <Button
              aria-label={owner && chosenIds.length > 0 ? setOwnerActionName(owner.displayName, chosenIds.length) : undefined}
              className="max-md:min-h-11 max-md:w-full"
              onClick={apply}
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
