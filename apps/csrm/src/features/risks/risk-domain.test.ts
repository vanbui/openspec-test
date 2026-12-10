import { describe, expect, it } from 'vitest';

import {
  calendarDate,
  exceptionFilterOptions,
  formatRiskTargetDate,
  heatMapCellHref,
  isAcceptedRiskRow,
  offScaleHref,
  parseRegisterDisplay,
  positionFilterLabels,
  positionFilterOptions,
  readRiskRegisterQuery,
  registerDisplayHref,
  registerDisplays,
  registerRiskCount,
  registerScopeLine,
  riskRegisterCardMarker,
  riskRegisterClosedCaption,
  riskRegisterPositionFilterKeys,
  riskRegisterScopeLabel,
} from './risk-domain';
import { parseRiskRegisterQuery } from './risk-schema';

/*
 * The loading state reads the register's URL without zod (plan 08-13); the page validates it with
 * riskRegisterQuerySchema. The two must read every URL alike, so each case runs through both.
 */
const readable: [string, Record<string, unknown>][] = [
  ['no parameters', {}],
  ['every filter, the sort and the paging', {
    q: '  unauthorised access  ', treatmentStatus: 'In Progress', inherentRating: 'High', residualRating: 'Moderate',
    riskOwner: 'owner_1', treatmentOwner: ' owner-2 ', assessment: 'asm1', system: 'sys-1', asset: 'asset_1',
    mitigationStatus: 'Planned', state: 'closed', stage: 'under-assessment', treatmentAction: 'Treat', dueState: 'due-soon', mitigationEffectiveness: 'Not Assessed', impactedSystem: 'none', targetDateFrom: '2026-06-30', targetDateTo: '2026-07-31',
    sort: 'riskNumber:desc', page: '3', pageSize: '50',
  }],
  ['values outside each vocabulary', {
    treatmentStatus: 'Bogus', inherentRating: 'high', residualRating: '', mitigationStatus: 'Unknown', state: 'archived', stage: 'Released', treatmentAction: 'accept', dueState: 'Overdue', mitigationEffectiveness: 'not provided', impactedSystem: 'None',
    riskOwner: 'has space', treatmentOwner: '', assessment: 'a'.repeat(201), system: 'semi;colon', asset: '   ',
    sort: 'nope', page: '0', pageSize: '20',
  }],
  ['repeated parameters, of which the first counts', { q: ['first', 'second'], treatmentStatus: ['Complete', 'Overdue'], sort: ['targetDate:desc', 'riskNumber:asc'], page: ['2', '9'], pageSize: ['10', '50'] }],
  ['a search longer than 200 characters', { q: 'x'.repeat(201) }],
  ['a search of exactly 200 characters once trimmed', { q: ` ${'y'.repeat(200)} ` }],
  ['pages that are not whole numbers in range', { page: 'abc', pageSize: 'ten' }],
  ['a page past the last allowed', { page: '1000001' }],
  ['a fractional page', { page: '2.5' }],
  ['a page with spaces', { page: ' 4 ' }],
  ['one date bound', { targetDateFrom: '2026-02-28' }],
  ['equal date bounds', { targetDateFrom: '2026-12-01', targetDateTo: '2026-12-01' }],
  ['parameters the register does not know', { foo: 'bar', riskStatement: 'x' }],
  ['the none and any figure filters', { inherentRating: 'none', residualRating: 'none', treatmentStatus: 'none', mitigationStatus: 'any', mitigationEffectiveness: 'none' }],
  ['no impacted system beside a chosen system, which wins', { system: 'sys-1', impactedSystem: 'none' }],
  // Phase 21 (21-12; D-03 item 5): the position and exception filters.
  ['the position and exception filters', { inherentLikelihood: ' Almost certain ', inherentConsequence: 'not-on-scale', residualLikelihood: 'Likely', residualConsequence: 'Major', exception: 'yes' }],
  ['position and exception values the register does not take', { inherentLikelihood: 'Likely!', inherentConsequence: 'x'.repeat(65), residualLikelihood: '   ', residualConsequence: 'Not-on-scale', exception: 'no' }],
  ['repeated position parameters, of which the first counts', { residualLikelihood: ['Rare', 'Likely'], exception: ['yes', 'no'] }],
  // Phase 21 (21-12; ruling 17): the confirmed acceptances, and a case the vocabulary does not hold.
  ['the confirmed acceptances', { decisionReview: 'confirmed', stage: 'released', state: 'open', treatmentAction: 'Accept' }],
  ['a decision review value outside the vocabulary', { decisionReview: 'Confirmed' }],
];

const refused: [string, Record<string, unknown>][] = [
  ['an impossible calendar date', { targetDateFrom: '2026-02-30' }],
  ['a date that is not a date', { targetDateTo: 'tomorrow' }],
  ['an empty date', { targetDateFrom: '' }],
  ['a repeated date parameter', { targetDateFrom: ['2026-01-01', '2026-01-02'] }],
  ['a range whose start follows its end', { targetDateFrom: '2026-07-31', targetDateTo: '2026-06-30' }],
];

/*
 * D-41, D-44, UI-SPEC section 9.1: "Accepted" marks the recorded decision on a released Risk. A Risk still
 * under assessment with Accept shows only its treatment action, never as accepted.
 */
describe('isAcceptedRiskRow', () => {
  it.each([
    ['a closed released Risk with Accept', { stage: 'released', treatmentAction: 'Accept', accepted: false }, false],
    ['a released Risk with Accept', { stage: 'released', treatmentAction: 'Accept', accepted: true }, true],
    ['a Risk under assessment with Accept', { stage: 'under-assessment', treatmentAction: 'Accept' }, false],
    ['a released Risk with Treat', { stage: 'released', treatmentAction: 'Treat' }, false],
    ['a released Risk with no treatment action', { stage: 'released', treatmentAction: null }, false],
    ['a Risk under assessment with no treatment action', { stage: 'under-assessment', treatmentAction: null }, false],
  ] as const)('reads %s', (_case, row, accepted) => {
    expect(isAcceptedRiskRow(row)).toBe(accepted);
  });

  it('writes the card’s marker: the stage, then “ · Accepted” for an accepted Risk', () => {
    expect(riskRegisterCardMarker({ stage: 'released', treatmentAction: 'Accept', accepted: true })).toBe('Released · Accepted');
    expect(riskRegisterCardMarker({ stage: 'released', treatmentAction: 'Treat' })).toBe('Released');
    expect(riskRegisterCardMarker({ stage: 'under-assessment', treatmentAction: 'Accept' })).toBe('Under assessment');
    expect(riskRegisterCardMarker({ stage: 'under-assessment', treatmentAction: null })).toBe('Under assessment');
  });
});

describe('readRiskRegisterQuery', () => {
  it.each(readable)('reads %s exactly as the page’s schema does', (_case, input) => {
    expect(readRiskRegisterQuery(input)).toEqual(parseRiskRegisterQuery(input));
  });

  it.each(refused)('refuses %s, as the page’s schema does', (_case, input) => {
    expect(() => parseRiskRegisterQuery(input)).toThrow();
    expect(() => readRiskRegisterQuery(input)).toThrow('RISK_REGISTER_QUERY_INVALID');
  });

  it('reads decisionReview=confirmed as the Accepted risks view writes it (21-12; ruling 17)', () => {
    expect(readRiskRegisterQuery({ decisionReview: 'confirmed' }).decisionReview).toBe('confirmed');
  });

  it('applies the register’s defaults when the URL has none', () => {
    expect(readRiskRegisterQuery({})).toEqual({ q: '', sort: 'targetDate:asc', page: 1, pageSize: 25 });
  });
});

describe('the register’s pure helpers', () => {
  it('accepts only real calendar dates', () => {
    expect(calendarDate('2024-02-29')).toBe('2024-02-29');
    expect(calendarDate('2026-02-29')).toBeUndefined();
    expect(calendarDate('2026-2-01')).toBeUndefined();
    expect(calendarDate(20260201)).toBeUndefined();
  });

  it('formats a target date in UTC and names a missing one', () => {
    expect(formatRiskTargetDate('2026-12-01')).toBe('1 Dec 2026');
    expect(formatRiskTargetDate(null)).toBe('No target date');
  });

  it('reads an empty type, division or business unit as Not set and a closed risk as Closed {date} (20-21; 20-UI-SPEC §6.1)', () => {
    expect(riskRegisterScopeLabel('Project')).toBe('Project');
    expect(riskRegisterScopeLabel('Finance')).toBe('Finance');
    expect(riskRegisterScopeLabel(null)).toBe('Not set');
    expect(riskRegisterScopeLabel('  ')).toBe('Not set');
    expect(riskRegisterClosedCaption('2026-01-05')).toBe('Closed 5 Jan 2026');
    expect(riskRegisterClosedCaption(null)).toBeNull();
  });
});

/*
 * Phase 21 (21-13; D-15, D-26; UI-SPEC §6, §10; UI-D17; F-W2): the register's two displays, the position and exception
 * filters' options, and the links from a heat map's cells and off-scale axes back to the equal register list. The scale's
 * labels arrive from the served scale; this test names them, no source module does.
 */
const servedScale = {
  likelihoods: [
    { label: 'Likely', score: 4 }, { label: 'Rare', score: 1 }, { label: 'Possible', score: 3 }, { label: 'Almost certain', score: 5 }, { label: 'Unlikely', score: 2 },
  ],
  consequences: [
    { label: 'Insignificant', score: 1 }, { label: 'Minor', score: 2 }, { label: 'Moderate', score: 3 }, { label: 'Major', score: 4 }, { label: 'Severe', score: 5 },
  ],
};

describe('the register’s heat-map display (21-13)', () => {
  it('reads display=heat-map, and anything else as the default table, never a value Strapi sees', () => {
    expect(registerDisplays).toEqual(['table', 'heat-map']);
    expect(parseRegisterDisplay('heat-map')).toBe('heat-map');
    expect(parseRegisterDisplay(['heat-map', 'table'])).toBe('heat-map');
    for (const value of [undefined, '', 'table', 'Heat map', 'heatmap', ['table', 'heat-map']]) expect(parseRegisterDisplay(value)).toBe('table');
    expect(readRiskRegisterQuery({ display: 'heat-map', stage: 'released' })).not.toHaveProperty('display');
    expect(parseRiskRegisterQuery({ display: 'heat-map', stage: 'released' })).not.toHaveProperty('display');
  });

  it('opens a cell as the table with the same filters, without the page, plus the side’s likelihood and consequence (D-26)', () => {
    const query = readRiskRegisterQuery({ stage: 'released', state: 'open', page: '3', pageSize: '50' });
    expect(heatMapCellHref(query, 'residual', 'Likely', 'Major')).toBe('/app/risks?stage=released&state=open&display=table&residualLikelihood=Likely&residualConsequence=Major');
    expect(heatMapCellHref(query, 'inherent', 'Almost certain', 'Severe')).toBe('/app/risks?stage=released&state=open&display=table&inherentLikelihood=Almost+certain&inherentConsequence=Severe');
  });

  it('keeps the search, a chosen sort and the other side’s positions, and replaces the side’s own', () => {
    const query = readRiskRegisterQuery({ q: 'portal', residualLikelihood: 'Rare', inherentConsequence: 'Minor', exception: 'yes', sort: 'riskNumber:desc' });
    expect(heatMapCellHref(query, 'residual', 'Likely', 'Major')).toBe('/app/risks?q=portal&inherentConsequence=Minor&exception=yes&sort=riskNumber%3Adesc&display=table&residualLikelihood=Likely&residualConsequence=Major');
  });

  it('opens an off-scale axis with Not on the scale on that axis alone', () => {
    const query = readRiskRegisterQuery({ stage: 'released', state: 'open' });
    expect(offScaleHref(query, 'residual', 'likelihood')).toBe('/app/risks?stage=released&state=open&display=table&residualLikelihood=not-on-scale');
    expect(offScaleHref(query, 'inherent', 'consequence')).toBe('/app/risks?stage=released&state=open&display=table&inherentConsequence=not-on-scale');
  });

  it('writes the address of either display, and the heat map’s cleared address', () => {
    const query = readRiskRegisterQuery({ stage: 'released', page: '2' });
    expect(registerDisplayHref(query, 'heat-map')).toBe('/app/risks?stage=released&display=heat-map');
    expect(registerDisplayHref(readRiskRegisterQuery({}), 'heat-map')).toBe('/app/risks?display=heat-map');
  });

  it('writes the scope line from the chips and the matched total (UI-SPEC §2.3; pilot amendment item 2)', () => {
    expect(registerScopeLine(['Open', 'Released'])).toBe('Risks matching: Open · Released.');
    expect(registerScopeLine([])).toBe('All Risks in the register.');
    expect(registerRiskCount(1)).toBe('1 Risk');
    expect(registerRiskCount(0)).toBe('0 Risks');
    expect(registerRiskCount(1204)).toBe('1,204 Risks');
  });
});

describe('the register’s position and exception filters (21-13; D-03 item 5; F-W2)', () => {
  it('names the four position filters', () => {
    expect(riskRegisterPositionFilterKeys.map((key) => positionFilterLabels[key])).toEqual(['Inherent likelihood', 'Inherent consequence', 'Residual likelihood', 'Residual consequence']);
  });

  it('offers the served scale’s labels, lowest first, then Not on the scale for a missing or off-scale value alike', () => {
    expect(positionFilterOptions(servedScale, 'likelihood')).toEqual([
      { value: 'Rare', label: 'Rare' }, { value: 'Unlikely', label: 'Unlikely' }, { value: 'Possible', label: 'Possible' },
      { value: 'Likely', label: 'Likely' }, { value: 'Almost certain', label: 'Almost certain' }, { value: 'not-on-scale', label: 'Not on the scale' },
    ]);
    expect(positionFilterOptions(servedScale, 'consequence').map(({ value }) => value)).toEqual(['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe', 'not-on-scale']);
    expect(positionFilterOptions(undefined, 'likelihood')).toEqual([{ value: 'not-on-scale', label: 'Not on the scale' }]);
  });

  it('offers With an exception as Exception’s one value', () => {
    expect(exceptionFilterOptions).toEqual([{ value: 'yes', label: 'With an exception' }]);
  });
});
