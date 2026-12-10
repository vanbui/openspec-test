import { describe, expect, it } from 'vitest';

import { completionUndoUntil, duePhrase, reopeningBaseOf, reviewAuthorityLine, servedDecisionReviewer, statusLine, visibleTreatmentActs, withProgress, type TrackingFacts } from './treatment-domain';

/* Phase 20 (20-16; 20-UI-SPEC "Voice, formats and shared copy rules", §1, §3.2; UI-D1; D-13). */
const TODAY = '2026-11-30';

const tracking: TrackingFacts = {
  riskId: 'risk-1', applicable: true, tracked: true, closed: false, progress: 'In Progress', progressRecordedInCsrm: true,
  status: 'In Progress', dueState: 'later', resolveDate: '2027-03-12', plan: 'Deliver the control.', treatmentOwner: { documentId: 'jane', displayName: 'Jane Doe' },
  completion: null, lastProgressUpdate: null,
};

describe('duePhrase', () => {
  it('reads the served due state and date in the approved words', () => {
    expect(duePhrase('overdue', '2026-11-27', TODAY)).toBe('Overdue by 3 days');
    expect(duePhrase('overdue', '2026-11-29', TODAY)).toBe('Overdue by 1 day');
    expect(duePhrase('due-soon', TODAY, TODAY)).toBe('Due today');
    expect(duePhrase('due-soon', '2026-12-05', TODAY)).toBe('Due in 5 days');
    expect(duePhrase('due-soon', '2026-12-01', TODAY)).toBe('Due in 1 day');
    expect(duePhrase('later', '2027-03-12', TODAY)).toBe('Resolve by 12 Mar 2027');
    expect(duePhrase('no-target-date', null, TODAY)).toBe('No resolve date');
    expect(duePhrase('later', null, TODAY)).toBe('No resolve date');
  });
});

describe('statusLine', () => {
  it('reads `{progress} · {due phrase}` after the status badge', () => {
    expect(statusLine({ ...tracking, dueState: 'overdue', status: 'Overdue', resolveDate: '2026-11-27' }, TODAY))
      .toEqual({ status: 'Overdue', urgency: null, caption: 'In progress · Overdue by 3 days' });
  });

  it('adds the urgency badge only when due soon, never beside Overdue or Complete (UI-D1)', () => {
    expect(statusLine({ ...tracking, dueState: 'due-soon', resolveDate: '2026-12-05' }, TODAY).urgency).toBe('due-soon');
    expect(statusLine({ ...tracking, dueState: 'due-soon', status: 'Overdue' }, TODAY).urgency).toBeNull();
    expect(statusLine({ ...tracking, dueState: 'due-soon', status: 'Complete', progress: 'Complete' }, TODAY)).toEqual({ status: 'Complete', urgency: null, caption: 'Complete' });
    expect(statusLine({ ...tracking, dueState: 'later' }, TODAY).urgency).toBeNull();
  });
});

describe('withProgress', () => {
  it('follows the chosen progress, but an Overdue treatment stays Overdue until its date moves (§4.1)', () => {
    expect(withProgress({ ...tracking, progress: 'Not Started', status: 'Not Started' }, 'In Progress')).toMatchObject({ progress: 'In Progress', status: 'In Progress' });
    expect(withProgress({ ...tracking, status: 'Overdue' }, 'Not Started')).toMatchObject({ progress: 'Not Started', status: 'Overdue' });
  });
});

describe('visibleTreatmentActs', () => {
  it('is exactly the server’s allowed treatment acts, and drops a name it does not know (D-13)', () => {
    expect([...visibleTreatmentActs(['set-progress', 'complete', 'close-risk', 'made-up'])]).toEqual(['set-progress', 'complete']);
    expect(visibleTreatmentActs([]).size).toBe(0);
  });
});

describe('completionUndoUntil', () => {
  it('is 120 seconds after the completion', () => {
    expect(completionUndoUntil({ at: '2026-11-30T01:00:00.000Z' }).toISOString()).toBe('2026-11-30T01:02:00.000Z');
  });
});

/* Phase 22 (22-06; ruling 13; follow-up item 3): a reopening names the served completion, or null when none is served. */
describe('reopeningBaseOf', () => {
  it('is the served completion instant, or null when no completion is served', () => {
    expect(reopeningBaseOf({ completion: { at: '2026-11-30T02:00:00.000Z', by: { documentId: 'jane', displayName: 'Jane Doe' }, part: 'treatment-owner', statement: 'Report RT-9.' } })).toBe('2026-11-30T02:00:00.000Z');
    expect(reopeningBaseOf({ completion: null })).toBeNull();
  });
});

/*
 * 22-26 (ruling 11; follow-up item 4; 22-UI-SPEC pilot amendment 1): who reviews a standing decision is Strapi's answer,
 * served on both decision reviews as reviewerPart and reviewerName; the web keeps no copy of the appetite's rule.
 */
describe('servedDecisionReviewer', () => {
  it('is the served part and name, an exception for any action but Accept, or null with no review', () => {
    expect(servedDecisionReviewer({ reviewerPart: 'executive-approver', reviewerName: 'Morgan Lee' }, 'Accept')).toEqual({ part: 'executive-approver', name: 'Morgan Lee', exception: false });
    expect(servedDecisionReviewer({ reviewerPart: 'risk-owner', reviewerName: 'Riley Chen' }, 'Treat')).toEqual({ part: 'risk-owner', name: 'Riley Chen', exception: true });
    expect(servedDecisionReviewer({ reviewerPart: null, reviewerName: null }, 'Accept')).toEqual({ part: null, name: null, exception: false });
    expect(servedDecisionReviewer(null, 'Accept')).toBeNull();
  });

  it('takes the served part whatever the rating, so a Low risk can name its executive approver', () => {
    const reviewer = servedDecisionReviewer({ reviewerPart: 'executive-approver', reviewerName: 'Morgan Lee' }, 'Accept')!;
    const review = { date: '2027-01-10', state: 'later' as const, opensOn: '2026-12-11', intervalMonths: 12 };
    expect(reviewAuthorityLine({ rating: 'Low', reviewerPart: reviewer.part, reviewerName: reviewer.name, viewerParts: ['treatment-owner'], review, exception: false }))
      .toBe('Morgan Lee reviews this Low risk as its executive approver.');
  });
});

describe('reviewAuthorityLine on the served reviewer (amendment 1)', () => {
  const review = { date: '2027-01-10', state: 'later' as const, opensOn: '2026-12-11', intervalMonths: 6 };

  it('reads 20 §5’s no-reviewer line when Strapi serves no reviewer', () => {
    expect(reviewAuthorityLine({ rating: 'High', reviewerPart: null, reviewerName: null, viewerParts: ['risk-owner'], review, exception: false }))
      .toBe('No one can review this risk until a Security Analyst reassesses it: it’s rated High and has no executive approver who can act.');
  });

  it('names a served reviewer whose name is missing Name not available', () => {
    expect(reviewAuthorityLine({ rating: 'High', reviewerPart: 'executive-approver', reviewerName: null, viewerParts: ['treatment-owner'], review, exception: false }))
      .toBe('Name not available reviews this High risk as its executive approver.');
    expect(reviewAuthorityLine({ rating: 'High', reviewerPart: 'executive-approver', reviewerName: ' ', viewerParts: ['risk-owner'], review, exception: false }))
      .toBe('Name not available, the executive approver, reviews this High risk.');
  });
});
