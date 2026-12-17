import { useId, useLayoutEffect, useRef, useState } from 'react';

import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { clearSessionDraft, readSessionDraft, writeSessionDraft, type SessionDraftKind } from '@/lib/session-drafts/session-drafts';

import { PARTICIPANTS_HEADING_ID } from './participants-section';

/*
 * The choice that `Set risk owners` and `Set executive approvers` share: one person for every risk, or for the risks
 * chosen, in one batch. It keeps the choice in the session store until it applies, checks it, and moves focus. Each
 * sheet keeps its own copy, its eligibility rule and its markup.
 */

export type PersonBatchMode = 'every' | 'selected';

type Choice = { mode: PersonBatchMode; riskIds: string[]; person: ActiveUser | null };

/* A kept choice is read defensively: anything that is not one is no choice. */
function readKept(kind: SessionDraftKind, personKey: string, ownerKey: string | null, assessmentId: string): Choice | null {
  if (!ownerKey) return null;
  try {
    const value: unknown = JSON.parse(readSessionDraft(kind, ownerKey, assessmentId) ?? 'null');
    if (typeof value !== 'object' || value === null) return null;
    const kept = value as Record<string, unknown>;
    const person = kept[personKey] as Partial<ActiveUser> | null | undefined;
    return {
      mode: kept.mode === 'selected' ? 'selected' : 'every',
      riskIds: Array.isArray(kept.riskIds) ? kept.riskIds.filter((id): id is string => typeof id === 'string') : [],
      person: person && typeof person.documentId === 'string' && typeof person.displayName === 'string'
        ? { documentId: person.documentId, displayName: person.displayName }
        : null,
    };
  } catch {
    return null;
  }
}

export function usePersonBatch<Risk extends { documentId: string }>({ assessmentId, draft, initialMode, initialRiskIds, missingPerson, onApply, onOpenChange, open, ownerKey, risks }: {
  assessmentId: string;
  /** The session draft's kind, and the name its person is kept under. */
  draft: { kind: SessionDraftKind; personKey: string };
  initialMode: PersonBatchMode;
  /** The risks the opener chose; empty for none. */
  initialRiskIds: readonly string[];
  /** The sentence for an Apply with no person. */
  missingPerson: string;
  onApply: (person: ActiveUser, riskIds: readonly string[]) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  /** The session draft owner key; null keeps the choice for this page only. */
  ownerKey: string | null;
  risks: readonly Risk[];
}) {
  const [initial] = useState((): Choice => {
    const kept = readKept(draft.kind, draft.personKey, ownerKey, assessmentId);
    const ids = new Set(risks.map((risk) => risk.documentId));
    const person = kept?.person ?? null;
    /* The figure's risks win over a kept choice's; the kept person stays. */
    if (initialRiskIds.length > 0) return { mode: 'selected', riskIds: initialRiskIds.filter((id) => ids.has(id)), person };
    /* UR-11 (17-UI-SPEC §2.2): the opener's mode wins over a kept choice's; the kept person and risks stay. */
    return { mode: initialMode, riskIds: (kept?.riskIds ?? []).filter((id) => ids.has(id)), person };
  });
  const [mode, setMode] = useState(initial.mode);
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(initial.riskIds));
  const [person, setPerson] = useState(initial.person);
  const [errors, setErrors] = useState<{ person?: string; risks?: string }>({});
  const fieldId = useId();
  const personField = useRef<HTMLDivElement>(null);
  /*
   * UR-04 (17-UI-SPEC §2.2; X-13; contract 2.4.3): the sheet has no Radix trigger, so it remembers its opener as it opens
   * (a layout effect runs before Radix's focus scope moves focus in). Closing returns focus there; an Apply moves it to
   * the Participants heading instead, once the sheet's focus trap has gone.
   */
  const opener = useRef<HTMLElement | null>(null);
  const applied = useRef(false);
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  }, [open]);

  const keep = (next: Partial<Choice>) => {
    if (!ownerKey) return;
    const kept = next.person === undefined ? person : next.person;
    writeSessionDraft(draft.kind, ownerKey, assessmentId, JSON.stringify({ mode: next.mode ?? mode, riskIds: next.riskIds ?? [...checked], [draft.personKey]: kept }));
  };
  const clearError = (name: 'person' | 'risks') => setErrors((current) => ({ ...current, [name]: undefined }));
  const riskFieldId = (riskId: string) => `${fieldId}-risk-${riskId}`;
  const chosen = mode === 'every' ? risks : risks.filter((risk) => checked.has(risk.documentId));

  return {
    allChecked: risks.every((risk) => checked.has(risk.documentId)),
    checked, chosen, errors, mode, person, personField, riskFieldId,
    personErrorId: `${fieldId}-person-error`,
    risksErrorId: `${fieldId}-risks-error`,
    changeMode(next: PersonBatchMode) {
      setMode(next);
      keep({ mode: next });
      if (next === 'every') clearError('risks');
    },
    changePerson(next: ActiveUser | null) {
      setPerson(next);
      keep({ person: next });
      if (next) clearError('person');
    },
    toggle(riskId: string, on: boolean) {
      const next = new Set(checked);
      if (on) next.add(riskId);
      else next.delete(riskId);
      setChecked(next);
      if (errors.risks && next.size > 0) clearError('risks');
      keep({ riskIds: [...next] });
    },
    selectAll() {
      const ids = risks.map((risk) => risk.documentId);
      setChecked(new Set(ids));
      clearError('risks');
      keep({ riskIds: ids });
    },
    apply() {
      const missing = { person: person ? undefined : missingPerson, risks: chosen.length > 0 ? undefined : 'Choose at least one risk.' };
      setErrors(missing);
      if (!person || chosen.length === 0) {
        /* UR-14 (contract 3.3.1): focus moves to the first invalid field, in reading order, which its error describes. */
        const firstRisk = risks[0];
        if (missing.risks && mode === 'selected' && firstRisk) document.getElementById(riskFieldId(firstRisk.documentId))?.focus();
        else personField.current?.querySelector<HTMLInputElement>('input')?.focus();
        return;
      }
      if (ownerKey) clearSessionDraft(draft.kind, ownerKey, assessmentId);
      applied.current = true;
      onApply(person, chosen.map((risk) => risk.documentId));
      onOpenChange(false);
    },
    closeAutoFocus(event: Event) {
      event.preventDefault();
      const target = applied.current ? document.getElementById(PARTICIPANTS_HEADING_ID) : opener.current;
      applied.current = false;
      if (target?.isConnected) target.focus();
    },
  };
}
