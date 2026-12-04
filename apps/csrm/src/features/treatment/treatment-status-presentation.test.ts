import { BadgeXIcon, LockKeyholeIcon, ShieldQuestionIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { statusPresentation } from '@/components/csrm/status-badge';

import {
  decisionReviewPresentation,
  decisionReviewStateLabels,
  partLabel,
  riskPartLabels,
  riskStatePresentation,
  treatmentProgressPresentation,
} from './treatment-status-presentation';

/* Phase 20 (20-16; G-13; UI-D2; 20-UI-SPEC §1 and pilot amendments 9 and 10). */
describe('the owner pages’ status families', () => {
  it('reads the treatment statuses in sentence case in the one mapping, with tones and icons unchanged', () => {
    expect(Object.fromEntries(Object.entries(statusPresentation.treatment).map(([value, presentation]) => [value, [presentation.label, presentation.tone]]))).toEqual({
      'Not Started': ['Not started', 'neutral'],
      'In Progress': ['In progress', 'info'],
      Overdue: ['Overdue', 'danger'],
      Complete: ['Complete', 'success'],
    });
  });

  it('mirrors the treatment family for progress, without Overdue', () => {
    expect(Object.keys(treatmentProgressPresentation)).toEqual(['Not Started', 'In Progress', 'Complete']);
    for (const value of ['Not Started', 'In Progress', 'Complete'] as const) expect(treatmentProgressPresentation[value]).toBe(statusPresentation.treatment[value]);
  });

  it('presents Closed, Not confirmed and Reviewer needed with their tones and icons, and nothing else', () => {
    expect(riskStatePresentation).toEqual({ closed: { icon: LockKeyholeIcon, label: 'Closed', tone: 'neutral' } });
    expect(decisionReviewPresentation).toEqual({
      'not-confirmed': { icon: BadgeXIcon, label: 'Not confirmed', tone: 'warning' },
      'reviewer-missing': { icon: ShieldQuestionIcon, label: 'Reviewer needed', tone: 'warning' },
    });
    expect((decisionReviewPresentation as Record<string, unknown>).later).toBeUndefined();
  });

  it('words the register row’s review states and the parts', () => {
    expect(decisionReviewStateLabels).toEqual({ 'due-soon': 'Due soon', due: 'Due soon', overdue: 'Overdue', 'not-confirmed': 'Not confirmed', 'reviewer-missing': 'Reviewer needed' });
    expect(riskPartLabels).toEqual({ 'risk-owner': 'Risk owner', 'executive-approver': 'Executive approver', 'treatment-owner': 'Treatment owner', 'control-owner': 'Control owner' });
    expect(partLabel('security-analyst')).toBe('Security Analyst');
    expect(partLabel('treatment-owner')).toBe('Treatment owner');
    expect(partLabel('someone')).toBeNull();
  });
});
