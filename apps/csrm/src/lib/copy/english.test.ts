import { describe, expect, it } from 'vitest';

import { englishList, formatCount } from './english';
import { changedLine } from '@/features/responses/response-decision-domain';
import { countOf, outstandingLabels } from '@/features/responses/response-domain';
import { releaseForResponseRefusal } from '@/features/responses/response-refusal-copy';

/*
 * WD-11 (17-REVIEW.md; 17.1-PLAN-CHECK iteration 2, W2 and decision 8): one zod-free module words an English list and a
 * count, and the response stage's modules read their sentences through it, unchanged.
 */
describe('the shared English list and count', () => {
  it('joins one, two and three items as an English list', () => {
    expect(englishList([])).toBe('');
    expect(englishList(['A'])).toBe('A');
    expect(englishList(['A', 'B'])).toBe('A and B');
    expect(englishList(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('writes a count in the en-AU form', () => {
    expect(formatCount(1234)).toBe('1,234');
    expect(formatCount(7)).toBe('7');
  });

  it('keeps the response stage’s sentences unchanged', () => {
    expect(countOf(1234, 'risk', 'risks')).toBe('1,234 risks');
    expect(countOf(1, 'risk', 'risks')).toBe('1 risk');
    expect(outstandingLabels({ requirements: [
      { key: 'eligibleOwner', label: 'Eligible risk owner', state: 'outstanding', destination: 'risk-r1', riskId: 'r1' },
      { key: 'riskStatement', label: 'Risk statement', state: 'outstanding', destination: 'risk-r1', riskId: 'r1' },
    ] })).toEqual(['Eligible risk owner', 'Risk statement']);
    expect(releaseForResponseRefusal({ status: 409, reason: 'RELEASE_FOR_RESPONSE_NOT_READY' }, { outstandingLabels: ['Summary', 'Eligible risk owner', 'Risk statement'] }).message)
      .toBe('This assessment isn’t ready to release for response: Summary, Eligible risk owner and Risk statement. The checklist shows what’s outstanding.');
    expect(changedLine({ decision: 'accepted', changed: ['controlStatus', 'ownerId', 'dueDate'], reason: null } as unknown as Parameters<typeof changedLine>[0]))
      .toBe('Changed: status, control owner and due date.');
  });
});
