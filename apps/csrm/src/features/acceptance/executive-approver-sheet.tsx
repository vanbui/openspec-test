'use client';

import { X } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { EmptyState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from '@/features/assessments/owner-combobox';
import { PARTICIPANTS_HEADING_ID } from '@/features/responses/participants-section';
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';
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
 * approver for every High and Critical risk, or for the risks chosen, in one batch. From 768px a side sheet at the form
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

type KeptChoice = { mode: ApproverMode; riskIds: string[]; approver: ActiveUser | null };

/* A kept choice is read defensively: anything that is not one is no choice. */
function readKept(ownerKey: string | null, assessmentId: string): KeptChoice | null {
  if (!ownerKey) return null;
  try {
    const value: unknown = JSON.parse(readSessionDraft(APPROVER_SHEET_DRAFT, ownerKey, assessmentId) ?? 'null');
    if (typeof value !== 'object' || value === null) return null;
    const kept = value as Partial<KeptChoice>;
    const mode = kept.mode === 'selected' ? 'selected' : 'every';
    const riskIds = Array.isArray(kept.riskIds) ? kept.riskIds.filter((id): id is string => typeof id === 'string') : [];
    const approver = kept.approver && typeof kept.approver.documentId === 'string' && typeof kept.approver.displayName === 'string'
      ? { documentId: kept.approver.documentId, displayName: kept.approver.displayName }
      : null;
    return { mode, riskIds, approver };
  } catch {
    return null;
  }
}

export function ExecutiveApproverSheet(props: ExecutiveApproverSheetProps) {
  const { assessmentId, initialMode, initialRiskIds, notEligibleFor, onApply, onOpenChange, open, ownerKey, risks, searchOwners, suggested } = props;
  const [initial] = useState(() => {
    const kept = readKept(ownerKey, assessmentId);
    const ids = new Set(risks.map((risk) => risk.documentId));
    /* The figure's risks win over a kept choice's; the kept person stays. */
    if (initialRiskIds.length > 0) return { mode: 'selected' as const, riskIds: initialRiskIds.filter((id) => ids.has(id)), approver: kept?.approver ?? null };
    return { mode: initialMode, riskIds: (kept?.riskIds ?? []).filter((id) => ids.has(id)), approver: kept?.approver ?? null };
  });
  const [mode, setMode] = useState<ApproverMode>(initial.mode);
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(initial.riskIds));
  const [approver, setApprover] = useState<ActiveUser | null>(initial.approver);
  const [errors, setErrors] = useState<{ approver?: string; risks?: string }>({});
  const fieldId = useId();
  const approverField = useRef<HTMLDivElement>(null);
  /* UR-04 (X-13; contract 2.4.3): closing returns focus to the opener; an Apply moves it to the Participants heading. */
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
  const approverErrorId = `${fieldId}-approver-error`;
  const risksErrorId = `${fieldId}-risks-error`;

  const update = (next: Partial<KeptChoice>) => {
    const choice = { mode: next.mode ?? mode, riskIds: next.riskIds ?? [...checked], approver: next.approver === undefined ? approver : next.approver };
    if (ownerKey) writeSessionDraft(APPROVER_SHEET_DRAFT, ownerKey, assessmentId, JSON.stringify(choice));
  };

  const chosen = mode === 'every' ? risks : risks.filter((risk) => checked.has(risk.documentId));
  const chosenIds = chosen.map((risk) => risk.documentId);
  /* §2.6 (WA-04): a person who owns any risk chosen now can't approve them; switching Apply to or ticking a risk re-reads it. */
  const notEligible = notEligibleFor(chosen.map((risk) => risk.riskOwner));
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
      approver: approver ? undefined : 'Choose an executive approver.',
      risks: chosenIds.length > 0 ? undefined : 'Choose at least one risk.',
    };
    setErrors(next);
    if (!approver || chosenIds.length === 0) {
      /* UR-14 (contract 3.3.1): focus moves to the first invalid field, in reading order. */
      const firstRisk = risks[0];
      if (next.risks && mode === 'selected' && firstRisk) document.getElementById(`${fieldId}-risk-${firstRisk.documentId}`)?.focus();
      else approverField.current?.querySelector<HTMLInputElement>('input')?.focus();
      return;
    }
    if (ownerKey) clearSessionDraft(APPROVER_SHEET_DRAFT, ownerKey, assessmentId);
    applied.current = true;
    onApply(approver, chosenIds);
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
                  onValueChange={(value) => { setMode(value); update({ mode: value }); if (value === 'every') setErrors((current) => ({ ...current, risks: undefined })); }}
                  options={[{ value: 'every', label: everyApproverRiskOption(risks.length) }, { value: 'selected', label: 'Selected risks' }]}
                  value={mode}
                />
                {mode === 'selected' ? (
                  <fieldset aria-describedby={errors.risks ? risksErrorId : undefined} className="grid min-w-0 gap-2">
                    <legend className="mb-2 text-sm font-medium">Risks</legend>
                    {errors.risks ? <p className="text-sm text-destructive" id={risksErrorId}>{errors.risks}</p> : null}
                    <ul className="grid max-h-[min(24rem,45dvh)] gap-2 overflow-y-auto overscroll-contain pr-1">
                      {risks.map((risk) => {
                        const id = `${fieldId}-risk-${risk.documentId}`;
                        return (
                          <li className="flex items-start gap-3 rounded-md border border-border p-3" key={risk.documentId}>
                            <Checkbox checked={checked.has(risk.documentId)} className="mt-0.5" id={id} onCheckedChange={(state) => toggle(risk.documentId, state === true)} />
                            <div className="grid min-w-0 gap-0.5">
                              <label className="line-clamp-2 text-sm [overflow-wrap:anywhere]" htmlFor={id}>{risk.riskNumber}{risk.riskStatement ? ` · ${risk.riskStatement}` : ''}</label>
                              <span className="text-xs text-muted-foreground">{risk.executiveApprover ? `Approver: ${risk.executiveApprover.displayName}` : 'No approver'}</span>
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
                <div className="grid gap-1" ref={approverField}>
                  <OwnerCombobox
                    errorId={approverErrorId}
                    hint={EXECUTIVE_APPROVER_HINT}
                    invalid={Boolean(errors.approver)}
                    label="Executive approver"
                    notEligible={notEligible}
                    onValueChange={(person) => { setApprover(person); update({ approver: person }); if (person) setErrors((current) => ({ ...current, approver: undefined })); }}
                    searchOwners={searchOwners}
                    selectedLabel="executive approver"
                    suggested={suggested}
                    value={approver}
                  />
                  {errors.approver ? <p className="text-sm text-destructive" id={approverErrorId}>{errors.approver}</p> : null}
                </div>
              </div>
              <div className="flex flex-col gap-2 border-t border-border p-4 md:flex-row md:justify-end md:px-6">
                <Button
                  aria-label={approver && chosenIds.length > 0 ? setApproverActionName(approver.displayName, chosenIds.length) : undefined}
                  className="max-md:min-h-11 max-md:w-full"
                  onClick={apply}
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
