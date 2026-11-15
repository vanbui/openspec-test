import { describe, expect, it } from 'vitest';

import { alreadyRecordedReason } from './response-decision-domain';

/* §9.1 (WD-08): the reason `Reject as already recorded` sends stays within the decision reason's 500 characters. */
describe('alreadyRecordedReason (WD-08)', () => {
  it('names the control as it is when the reason fits', () => {
    expect(alreadyRecordedReason('APP-11 · Web application firewall')).toBe('Already recorded as APP-11 · Web application firewall.');
  });

  it('shortens a long control label with an ellipsis, so the reason is at most 500 characters', () => {
    const label = `APP-11 · ${'Web application firewall '.repeat(21)}`.slice(0, 520);
    const reason = alreadyRecordedReason(label);
    expect(reason.length).toBeLessThanOrEqual(500);
    expect(reason.startsWith('Already recorded as APP-11 · Web application firewall')).toBe(true);
    expect(reason.endsWith('….')).toBe(true);
    expect(alreadyRecordedReason('x'.repeat(479))).toBe(`Already recorded as ${'x'.repeat(479)}.`);
    expect(alreadyRecordedReason('x'.repeat(480))).toHaveLength(500);
  });
});
