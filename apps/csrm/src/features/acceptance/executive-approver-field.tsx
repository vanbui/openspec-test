'use client';

import type { ReactNode } from 'react';

import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from '@/features/assessments/owner-combobox';

import { approverClearingLine, EXECUTIVE_APPROVER_HINT } from './acceptance-domain';

/*
 * The Risk form's executive approver (17.1-UI-SPEC §2.6; D-15 to D-17; X-40), which renders only on a risk whose served
 * rating needs one, and the line under the rating when a save would clear it. risk-editor.tsx loads this module with
 * next/dynamic (17.1-14, ruling 30; D-65), so an editor page without a High or Critical risk never fetches it. The form
 * holds the value and saves it with the Risk; Strapi decides who may be named (D-16). Zod-free.
 */

export function ExecutiveApproverField({ labelSuffix = null, notEligible, onValueChange, searchOwners, suggested, value }: {
  /** Phase 17.2 (WC-07): the field's contest marker after its label. */
  labelSuffix?: ReactNode;
  value: ActiveUser | null;
  onValueChange: (person: ActiveUser | null) => void;
  notEligible: (person: ActiveUser) => string | null;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  suggested?: { label: string; people: readonly SuggestedPerson[] };
}) {
  return (
    <OwnerCombobox
      clearable
      hint={EXECUTIVE_APPROVER_HINT}
      label="Executive approver"
      labelSuffix={labelSuffix}
      notEligible={notEligible}
      onValueChange={onValueChange}
      searchOwners={searchOwners}
      selectedLabel="executive approver"
      value={value}
      {...(suggested ? { suggested } : {})}
    />
  );
}

/** §2.6: under the residual rating, the approver a save with a rating the served appetite gives none clears, and why. */
export function ExecutiveApproverClearingLine({ approver, neededAt, rating }: { approver: ActiveUser | null; neededAt: readonly string[]; rating: string | null | undefined }) {
  const line = approverClearingLine(rating, approver, neededAt);
  return line ? <p aria-live="polite" className="text-xs text-foreground-secondary">{line}</p> : null;
}
