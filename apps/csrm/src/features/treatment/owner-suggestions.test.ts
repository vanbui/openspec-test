import { describe, expect, it } from 'vitest';

import { onThisRequestSuggestions } from './owner-suggestions';

/*
 * 20-review WT-11 (20-UI-SPEC §4.4; X-40; 20-17's recorded decision): the owner change's `New treatment owner` offers the
 * people on this request first, under `On this request`, each with their part, from the people the page is served.
 */
const riley = { documentId: 'riley', displayName: 'Riley Chen' };
const morgan = { documentId: 'morgan', displayName: 'Morgan Lee' };
const jane = { documentId: 'jane', displayName: 'Jane Doe' };

describe('onThisRequestSuggestions', () => {
  it('lists each person once under On this request, with every part they hold, in the order given', () => {
    expect(onThisRequestSuggestions([[riley, 'risk-owner'], [morgan, 'executive-approver'], [riley, 'control-owner']], null)).toEqual({
      label: 'On this request',
      people: [
        { documentId: 'riley', displayName: 'Riley Chen', part: 'Risk owner · Control owner' },
        { documentId: 'morgan', displayName: 'Morgan Lee', part: 'Executive approver' },
      ],
    });
  });

  it('leaves out the current treatment owner, a person not served and a person with no name', () => {
    expect(onThisRequestSuggestions([[jane, 'risk-owner'], [null, 'executive-approver'], [{ documentId: 'x', displayName: '  ' }, 'control-owner'], [morgan, 'control-owner']], 'jane'))
      .toEqual({ label: 'On this request', people: [{ documentId: 'morgan', displayName: 'Morgan Lee', part: 'Control owner' }] });
  });

  it('offers no group when nobody is left to suggest', () => {
    expect(onThisRequestSuggestions([[jane, 'risk-owner'], [undefined, 'executive-approver']], 'jane')).toBeUndefined();
  });
});
