import { describe, expect, it } from 'vitest';

import { criticalAuthority, decisionRow, highAuthority, sam } from '@/test/participant-decision-fixtures';

import { currentDecisionOf, standingRows } from './decision-record-model';

/*
 * Code review WD-10: the web twins of Strapi's standingActs and releasedDecisionOf (decision-sequence.ts), tested on their
 * own over the reachable shapes: a revision supersedes, an approval stands only with the decision it approves, a void
 * voids, a High decision needs its approval, and a Critical exception is the executive approver's decide.
 */

const ownerDecide = decisionRow({ id: 'd-1' });
const highOwner = decisionRow({ id: 'd-1', authority: 'risk-owner-with-executive-approval', residualRating: 'High', reviewDate: null });
const approval = decisionRow({ id: 'a-1', act: 'approve', part: 'executive-approver', actor: sam, choice: null, rationale: null, approvesId: 'd-1', authority: 'risk-owner-with-executive-approval', residualRating: 'High', reviewDate: '2027-05-14' });

describe('standingRows (Strapi’s standingActs)', () => {
  it('drops a superseded row and keeps its revision', () => {
    const revision = decisionRow({ id: 'd-2', revision: 2, supersedesId: 'd-1', rationale: 'Revised.' });
    expect(standingRows([ownerDecide, revision]).map((row) => row.id)).toEqual(['d-2']);
  });

  it('keeps an approval only while the decision it approves stands', () => {
    expect(standingRows([highOwner, approval]).map((row) => row.id)).toEqual(['d-1', 'a-1']);
    const revision = decisionRow({ ...highOwner, id: 'd-2', revision: 2, supersedesId: 'd-1' });
    expect(standingRows([highOwner, approval, revision]).map((row) => row.id)).toEqual(['d-2']);
  });

  it('drops every row a void names, and the void itself', () => {
    const voidRow = decisionRow({ id: 'v-1', act: 'void', roundNumber: 2, choice: null, rationale: null, voidsIds: ['d-1', 'a-1'], voidCause: 'risk-changed', voidRoundNumber: 2, actor: null, part: null, authority: null });
    expect(standingRows([highOwner, approval, voidRow])).toEqual([]);
  });
});

describe('currentDecisionOf (Strapi’s releasedDecisionOf)', () => {
  it('is the risk owner’s decide on a Low or Moderate risk', () => {
    expect(currentDecisionOf({ authority: null, decisions: [ownerDecide] })).toMatchObject({ decision: { id: 'd-1' }, approval: null, authority: 'risk-owner', reviewDate: '2027-11-14', exception: false });
  });

  it('waits on a High risk until the executive approver approves, then reads the approval’s review date', () => {
    expect(currentDecisionOf({ authority: highAuthority, decisions: [highOwner] })).toBeNull();
    expect(currentDecisionOf({ authority: highAuthority, decisions: [highOwner, approval] })).toMatchObject({ decision: { id: 'd-1' }, approval: { id: 'a-1' }, reviewDate: '2027-05-14', exception: false });
  });

  it('is the executive approver’s decide on a Critical risk, as a time-limited exception, never the owner’s proposal', () => {
    const proposal = decisionRow({ id: 'p-1', act: 'propose', choice: 'Treat', authority: 'executive-exception', residualRating: 'Critical', reviewDate: null });
    expect(currentDecisionOf({ authority: criticalAuthority, decisions: [proposal] })).toBeNull();
    const exception = decisionRow({ id: 'e-1', part: 'executive-approver', actor: sam, choice: 'Accept', authority: 'executive-exception', residualRating: 'Critical', reviewDate: '2027-02-14' });
    expect(currentDecisionOf({ authority: criticalAuthority, decisions: [proposal, exception] })).toMatchObject({ decision: { id: 'e-1' }, approval: null, authority: 'executive-exception', reviewDate: '2027-02-14', exception: true });
  });

  it('is null with no rows, and after a void', () => {
    expect(currentDecisionOf({ authority: null, decisions: [] })).toBeNull();
    const voidRow = decisionRow({ id: 'v-1', act: 'void', roundNumber: 2, choice: null, rationale: null, voidsIds: ['d-1'], voidCause: 'risk-changed', voidRoundNumber: 2, actor: null, part: null, authority: null });
    expect(currentDecisionOf({ authority: null, decisions: [ownerDecide, voidRow] })).toBeNull();
  });
});
