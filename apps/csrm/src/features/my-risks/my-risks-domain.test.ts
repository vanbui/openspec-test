import { describe, expect, it } from 'vitest';

import {
  buildMyRisksQuery,
  clearedMyRisksQuery,
  myRiskHref,
  myRisksExportQuery,
  myRisksFilterChips,
  myRisksSearch,
  nextStepLabel,
  partsLabel,
  riskCountLabel,
  sortOf,
  sortingOf,
  treatmentCaption,
  type MyRiskItem,
} from './my-risks-domain';

/* Phase 20 (20-18; D-20; 20-UI-SPEC §2): the list's words and its closed query. */
const tracked = (overrides: Partial<NonNullable<MyRiskItem['tracking']>>): Pick<MyRiskItem, 'stage' | 'tracking'> => ({
  stage: 'released',
  tracking: { applicable: true, status: 'In Progress', progress: 'In Progress', dueState: 'later', resolveDate: '2026-12-30', ...overrides },
});

describe('the my-risks words', () => {
  it('joins the viewer’s parts by a middle dot', () => {
    expect(partsLabel(['risk-owner', 'treatment-owner'])).toBe('Risk owner · Treatment owner');
    expect(partsLabel(['executive-approver'])).toBe('Executive approver');
  });

  it('words each next step, and none as Nothing now', () => {
    expect(nextStepLabel(null)).toBe('Nothing now');
    expect(nextStepLabel('decide')).toBe('Decide');
    expect(nextStepLabel('decide-again')).toBe('Decide again');
    expect(nextStepLabel('update-treatment')).toBe('Update the treatment');
    expect(nextStepLabel('review-acceptance')).toBe('Review acceptance');
    expect(nextStepLabel('renew-exception')).toBe('Renew exception');
  });

  it('captions the treatment: overdue by days, resolve by, accepted and not tracked yet', () => {
    expect(treatmentCaption(tracked({ status: 'Overdue', dueState: 'overdue', resolveDate: '2026-11-27' }), '2026-11-30')).toBe('In progress · Overdue by 3 days');
    expect(treatmentCaption(tracked({ status: 'Overdue', dueState: 'overdue', resolveDate: '2026-11-29', progress: 'Not Started' }), '2026-11-30')).toBe('Not started · Overdue by 1 day');
    expect(treatmentCaption(tracked({}), '2026-11-30')).toBe('Resolve by 30 Dec 2026');
    expect(treatmentCaption(tracked({ resolveDate: null, dueState: 'no-target-date' }), '2026-11-30')).toBe('No resolve date');
    expect(treatmentCaption({ stage: 'released', tracking: null }, '2026-11-30')).toBe('Accepted');
    expect(treatmentCaption({ stage: 'released', tracking: { applicable: false, status: null, progress: 'Not Started', dueState: 'not-tracked', resolveDate: null } }, '2026-11-30')).toBe('Accepted');
    expect(treatmentCaption({ stage: 'under-assessment', tracking: null }, '2026-11-30')).toBe('Not tracked yet');
  });

  it('counts with written plurals', () => {
    expect(riskCountLabel(0)).toBe('0 risks');
    expect(riskCountLabel(1)).toBe('1 risk');
    expect(riskCountLabel(2)).toBe('2 risks');
    expect(riskCountLabel(1200)).toBe('1,200 risks');
  });

  it('opens a released risk on its owner page and one before release on the decision view', () => {
    expect(myRiskHref({ id: 'risk 1', destination: 'owner-page', assessment: { id: 'a-1', assessmentNumber: null } })).toBe('/app/my-risks/risk%201');
    expect(myRiskHref({ id: 'risk-2', destination: 'decision-view', assessment: { id: 'a-2', assessmentNumber: null } })).toBe('/app/assessments/a-2#your-decisions');
  });

  it('opens a risk before release on the analyst page for a viewer who may review assessments, and a released one on its owner page', () => {
    expect(myRiskHref({ id: 'risk-2', destination: 'decision-view', assessment: { id: 'a 2', assessmentNumber: null } }, true)).toBe('/app/review/assessments/a%202#your-decisions');
    expect(myRiskHref({ id: 'risk 1', destination: 'owner-page', assessment: { id: 'a-1', assessmentNumber: null } }, true)).toBe('/app/my-risks/risk%201');
  });
});

describe('the my-risks query', () => {
  it('drops unknown parameters and values, and defaults show to open', () => {
    expect(buildMyRisksQuery({})).toEqual({ q: '', show: 'open', page: 1, pageSize: 25 });
    expect(buildMyRisksQuery({ show: 'everything', part: 'requestor', status: 'Late', dueState: 'soon', stage: 'draft', sort: 'name', page: '0', pageSize: '30', extra: 'x' })).toEqual({ q: '', show: 'open', page: 1, pageSize: 25 });
  });

  it('keeps every closed value it names', () => {
    expect(buildMyRisksQuery({ q: '  RSK-1 ', show: 'needs-you', part: 'treatment-owner', status: 'Overdue', dueState: 'due-soon', stage: 'released', sort: 'resolve-by:asc', page: '3', pageSize: '50' })).toEqual({
      q: 'RSK-1', show: 'needs-you', part: 'treatment-owner', status: 'Overdue', dueState: 'due-soon', stage: 'released', sort: 'resolve-by:asc', page: 3, pageSize: 50,
    });
  });

  it('writes the address back without defaults, and the export without page or size', () => {
    const query = buildMyRisksQuery({ show: 'needs-you', part: 'risk-owner', page: '2' });
    expect(myRisksSearch(query)).toBe('show=needs-you&part=risk-owner&page=2');
    expect(myRisksSearch(buildMyRisksQuery({}))).toBe('');
    expect(myRisksExportQuery(query)).toEqual({ show: 'needs-you', part: 'risk-owner' });
  });

  it('names its chips as the toolbar labels them, and Clear filters keeps Show', () => {
    const query = buildMyRisksQuery({ q: 'vendor', show: 'closed', part: 'treatment-owner', status: 'Overdue', dueState: 'due-soon', stage: 'released' });
    expect(myRisksFilterChips(query).map((chip) => `${chip.label}: ${chip.value}`)).toEqual(['Search: vendor', 'Part: Treatment owner', 'Status: Overdue', 'Due state: Due soon', 'Stage: Released']);
    expect(clearedMyRisksQuery(query)).toEqual({ q: '', show: 'closed', page: 1, pageSize: 25 });
  });

  it('maps the sort to the table and back, the default order unsorted', () => {
    expect(sortingOf(undefined)).toEqual([]);
    expect(sortingOf('resolve-by:asc')).toEqual([{ id: 'resolve-by', desc: false }]);
    expect(sortOf([{ id: 'review-by', desc: true }])).toBe('review-by:desc');
    expect(sortOf([{ id: 'treatment', desc: false }])).toBeUndefined();
    expect(sortOf([])).toBeUndefined();
  });
});
