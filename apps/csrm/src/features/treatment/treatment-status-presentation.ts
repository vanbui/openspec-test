import { BadgeXIcon, LockKeyholeIcon, ShieldQuestionIcon } from 'lucide-react';

import { statusPresentation, type StatusPresentation } from '@/components/csrm/status-badge';

/*
 * Phase 20 (20-16; G-13; UI-D2; 20-UI-SPEC §1 and pilot amendment 9; F-B19; form 15): the status families only the owner
 * pages show, and the part labels, outside the one status mapping. status-badge.tsx loads on routes with fixed byte
 * budgets (the Risks route among them), so these families live here, rendered through its one tone rendering,
 * PresentedStatusBadge, as 19-13's import rows are. Only modules of /app/my-risks and /app/my-risks/{documentId}, and
 * modules loaded on demand, import this module. Every family is closed: a value it does not name has no presentation.
 */

/** Treatment progress: the treatment status family's labels, tones and icons, without Overdue (a status, not a progress). */
export const treatmentProgressPresentation: Readonly<Record<'Not Started' | 'In Progress' | 'Complete', StatusPresentation>> = Object.freeze({
  'Not Started': statusPresentation.treatment['Not Started'],
  'In Progress': statusPresentation.treatment['In Progress'],
  Complete: statusPresentation.treatment.Complete,
});

/** The risk state: a closed risk is terminal, as 17.1's Closed reads. */
export const riskStatePresentation: Readonly<Record<'closed', StatusPresentation>> = Object.freeze({
  closed: { icon: LockKeyholeIcon, label: 'Closed', tone: 'neutral' },
});

/** The decision review values that wait on someone; a due review carries the urgency badge instead. */
export const decisionReviewPresentation: Readonly<Record<'not-confirmed' | 'reviewer-missing', StatusPresentation>> = Object.freeze({
  'not-confirmed': { icon: BadgeXIcon, label: 'Not confirmed', tone: 'warning' },
  'reviewer-missing': { icon: ShieldQuestionIcon, label: 'Reviewer needed', tone: 'warning' },
});

/**
 * The words for each decision review state the register row serves (pilot amendment 10): §1's urgency words for a
 * review within its lead, on its date or after it, and the two waiting values. A confirmed review or one not yet due
 * has no word.
 */
export const decisionReviewStateLabels: Readonly<Record<'due-soon' | 'due' | 'overdue' | 'not-confirmed' | 'reviewer-missing', string>> = Object.freeze({
  'due-soon': 'Due soon',
  due: 'Due soon',
  overdue: 'Overdue',
  'not-confirmed': 'Not confirmed',
  'reviewer-missing': 'Reviewer needed',
});

/** A person's part on a risk (§1's part family; §2.1's `Part` options). */
export const riskPartLabels: Readonly<Record<'risk-owner' | 'executive-approver' | 'treatment-owner' | 'control-owner', string>> = Object.freeze({
  'risk-owner': 'Risk owner',
  'executive-approver': 'Executive approver',
  'treatment-owner': 'Treatment owner',
  'control-owner': 'Control owner',
});

/** The completer's or author's part in words, the Security Analyst included (§3.4). */
export function partLabel(part: string | null | undefined): string | null {
  if (part === 'security-analyst') return 'Security Analyst';
  return part !== null && part !== undefined && part in riskPartLabels ? riskPartLabels[part as keyof typeof riskPartLabels] : null;
}
