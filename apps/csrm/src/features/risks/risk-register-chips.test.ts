import { describe, expect, it } from 'vitest';

import { riskRegisterFilterChips } from './risk-register-chips';

/* 20-REVIEW WT-21: a figure link's `treatmentAction=none` reads the register's word for no value, never the raw one. */
describe('the register’s Treatment action chip', () => {
  it('names a Risk with no treatment action Not provided, as the register names no treatment status', () => {
    expect(riskRegisterFilterChips({ treatmentAction: 'none' }, () => '')).toContainEqual({ id: 'treatmentAction', label: 'Treatment action', value: 'Not provided' });
    expect(riskRegisterFilterChips({ treatmentAction: 'Accept' }, () => '')).toContainEqual({ id: 'treatmentAction', label: 'Treatment action', value: 'Accept' });
  });
});
