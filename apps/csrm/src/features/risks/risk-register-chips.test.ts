import { describe, expect, it } from 'vitest';

import { riskRegisterFilterChips } from './risk-register-chips';

/* 20-REVIEW WT-21: a figure link's `treatmentAction=none` reads the register's word for no value, never the raw one. */
describe('the register’s Treatment action chip', () => {
  it('names a Risk with no treatment action Not provided, as the register names no treatment status', () => {
    expect(riskRegisterFilterChips({ treatmentAction: 'none' }, () => '')).toContainEqual({ id: 'treatmentAction', label: 'Treatment action', value: 'Not provided' });
    expect(riskRegisterFilterChips({ treatmentAction: 'Accept' }, () => '')).toContainEqual({ id: 'treatmentAction', label: 'Treatment action', value: 'Accept' });
  });
});

/* 21-13 (D-03 item 5; 21-UI-SPEC §6; F-W2): the position and exception chips read `{Filter}: {label}`, after Decision review. */
describe('the register’s position and exception chips', () => {
  it('names a position by its served label, or Not on the scale, and the exception by its words', () => {
    const chips = riskRegisterFilterChips({ decisionReview: 'overdue', inherentLikelihood: 'Rare', inherentConsequence: 'Minor', residualLikelihood: 'Likely', residualConsequence: 'not-on-scale', exception: 'yes', targetDateFrom: '2026-01-01' }, () => '');
    expect(chips.map((chip) => chip.id)).toEqual(['decisionReview', 'inherentLikelihood', 'inherentConsequence', 'residualLikelihood', 'residualConsequence', 'exception', 'targetDateFrom']);
    expect(chips).toContainEqual({ id: 'inherentLikelihood', label: 'Inherent likelihood', value: 'Rare' });
    expect(chips).toContainEqual({ id: 'inherentConsequence', label: 'Inherent consequence', value: 'Minor' });
    expect(chips).toContainEqual({ id: 'residualLikelihood', label: 'Residual likelihood', value: 'Likely' });
    expect(chips).toContainEqual({ id: 'residualConsequence', label: 'Residual consequence', value: 'Not on the scale' });
    expect(chips).toContainEqual({ id: 'exception', label: 'Exception', value: 'With an exception' });
  });
});
