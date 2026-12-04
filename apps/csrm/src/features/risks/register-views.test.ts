import { describe, expect, it } from 'vitest';

import { REGISTER_BUILT_IN_VIEWS, REGISTER_VIEW_FILTER_KEYS, REGISTER_VIEW_KEY, registerQueryOfView, registerViewOfQuery } from './register-views';

/* Phase 20 (20-21; D-23; X-59, X-61): the register's built-in views and their round trip through the address. */
describe('the register views', () => {
  it('uses the risk-register saved-view key and offers Standard, Project, BAU and Accepted risks', () => {
    expect(REGISTER_VIEW_KEY).toBe('risk-register');
    expect(REGISTER_BUILT_IN_VIEWS.map((view) => [view.id, view.name])).toEqual([
      ['builtin:standard', 'Standard'], ['builtin:project', 'Project'], ['builtin:bau', 'BAU'], ['builtin:accepted-risks', 'Accepted risks'],
    ]);
  });

  it('keeps Standard to Phase 11’s eight columns and shows the type in Project and BAU (P20-E6)', () => {
    const keys = (index: number) => REGISTER_BUILT_IN_VIEWS[index]!.definition.columns.map((column) => column.key);
    const phase11 = ['riskNumber', 'riskStatement', 'inherentRating', 'residualRating', 'treatmentStatus', 'treatmentOwner', 'targetDate', 'assessment'];
    expect(keys(0)).toEqual(phase11);
    expect(keys(1)).toEqual([...phase11, 'assessmentType', 'division', 'businessUnit']);
    expect(keys(2)).toEqual([...phase11, 'assessmentType', 'division', 'businessUnit']);
  });

  it('defines Project by its type, its division and business unit columns and residual rating high to low', () => {
    const project = REGISTER_BUILT_IN_VIEWS[1]!.definition;
    expect(project.filters).toEqual([{ key: 'assessmentType', kind: 'contains', value: 'Project' }]);
    expect(project.sort).toEqual([{ key: 'residualRating', direction: 'desc' }]);
    expect(project.columns.map((column) => column.key).slice(-2)).toEqual(['division', 'businessUnit']);
  });

  it('defines Accepted risks as released, open, accepted and confirmed, by review date soonest (21-12; ruling 17)', () => {
    const accepted = REGISTER_BUILT_IN_VIEWS[3]!.definition;
    expect(accepted.filters).toEqual([
      { key: 'stage', kind: 'contains', value: 'released' },
      { key: 'state', kind: 'contains', value: 'open' },
      { key: 'treatmentAction', kind: 'contains', value: 'Accept' },
      { key: 'decisionReview', kind: 'contains', value: 'confirmed' },
    ]);
    expect(registerQueryOfView(accepted)).toMatchObject({ decisionReview: 'confirmed' });
    expect(accepted.sort).toEqual([{ key: 'reviewBy', direction: 'asc' }]);
    expect(accepted.columns.map((column) => column.key)).toEqual(['riskNumber', 'riskStatement', 'residualRating', 'decidedBy', 'authority', 'reviewBy', 'decisionReview', 'assessmentType']);
  });

  it('holds the register’s position and exception filters in Strapi’s order, after the Phase 20 keys (21-12; ruling 12)', () => {
    expect(REGISTER_VIEW_FILTER_KEYS.slice(-5)).toEqual(['inherentLikelihood', 'inherentConsequence', 'residualLikelihood', 'residualConsequence', 'exception']);
    const view = registerViewOfQuery({ residualLikelihood: 'not-on-scale', exception: 'yes', display: 'heat-map' }, ['riskNumber']);
    expect(view.filters).toEqual([
      { key: 'residualLikelihood', kind: 'contains', value: 'not-on-scale' },
      { key: 'exception', kind: 'contains', value: 'yes' },
    ]);
  });

  it('writes a view into the address and reads the address back as a view’s filters and sort', () => {
    const query = registerQueryOfView(REGISTER_BUILT_IN_VIEWS[1]!.definition);
    expect(query).toEqual({ assessmentType: 'Project', sort: 'residualRating:desc' });
    const view = registerViewOfQuery({ q: 'vendor', assessmentType: 'BAU', division: 'Finance', sort: 'targetDate:asc', page: 3, pageSize: 25 }, ['riskNumber', 'riskStatement']);
    expect(view.filters).toEqual([
      { key: 'q', kind: 'contains', value: 'vendor' },
      { key: 'assessmentType', kind: 'contains', value: 'BAU' },
      { key: 'division', kind: 'contains', value: 'Finance' },
    ]);
    expect(view.sort).toEqual([{ key: 'targetDate', direction: 'asc' }]);
    expect(view.columns.map((column) => column.key)).toEqual(['riskNumber', 'riskStatement']);
  });
});
