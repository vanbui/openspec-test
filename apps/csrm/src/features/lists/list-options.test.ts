import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { businessUnitFilterEntries, divisionFilterEntries, heldRiskTypeChoice, listFilterOptions, retiredLabel, riskTypeChoiceLabel } from './list-options';

/*
 * Phase 22 (22-22; D-18; 22-UI-SPEC §4.2, X-77): how a retired Risk Type reads where a risk holds it. The picker serves the
 * active types only, so a stored type absent from it is retired and reads `{name} (retired)`; it is never offered.
 */
describe('retired Risk Types where they are held (22-22; X-77)', () => {
  it('suffixes a retired name', () => {
    expect(retiredLabel('Legacy')).toBe('Legacy (retired)');
  });

  it('reads a stored type the active list lacks as retired, and an active one by its name', () => {
    const active = ['type-1', 'type-2'];
    expect(riskTypeChoiceLabel({ documentId: 'type-legacy', name: 'Legacy' }, active)).toBe('Legacy (retired)');
    expect(riskTypeChoiceLabel({ documentId: 'type-1', name: 'Access' }, active)).toBe('Access');
    expect(riskTypeChoiceLabel({ documentId: 'type-1', name: 'Access' }, new Set(active))).toBe('Access');
  });

  it('names the held choice only when the stored type is not active, by its served name or the fallback', () => {
    const active = [{ documentId: 'type-1', name: 'Access' }];
    const held = [{ documentId: 'type-legacy', name: 'Legacy' }];
    expect(heldRiskTypeChoice('type-legacy', active, held)).toEqual({ documentId: 'type-legacy', name: 'Legacy' });
    expect(heldRiskTypeChoice('type-1', active, held)).toBeNull();
    expect(heldRiskTypeChoice(null, active, held)).toBeNull();
    expect(heldRiskTypeChoice('', active, held)).toBeNull();
    // A stored type no read names still stays selected, so a save never clears it (10-UI-SPEC's owner fallback).
    expect(heldRiskTypeChoice('type-gone', active, held)).toEqual({ documentId: 'type-gone', name: 'Name not available' });
  });

  it('imports no zod, so the editors that read it stay small (form 16 (22))', () => {
    const source = readFileSync(resolve(__dirname, 'list-options.ts'), 'utf8');
    expect(source).not.toMatch(/from 'zod'/);
  });
});

/*
 * Phase 22 (22-30; D-19; 22-UI-SPEC §7.4; rulings 26 and 33): the analysts' Division and Business unit filters offer the
 * Admin's lists, active then retired, then the recorded values no entry names under `Not on the list`.
 */
describe('the analysts’ list filter options (22-30; D-19)', () => {
  const divisions = [
    { label: 'Technology', isActive: true, businessUnits: [{ label: 'Platforms', isActive: true }, { label: 'Mainframe', isActive: false }, { label: 'Security', isActive: true }] },
    { label: 'Finance', isActive: true, businessUnits: [{ label: 'Payroll', isActive: true }] },
    { label: 'Legacy', isActive: false, businessUnits: [{ label: 'Old desk', isActive: false }] },
  ];

  it('groups the active entries, then the retired ones suffixed, then the recorded values not on the list', () => {
    const entries = [{ label: 'Technology', isActive: true }, { label: 'Legacy', isActive: false }];
    expect(listFilterOptions(entries, ['Technology', 'legacy', 'Old Ops'])).toEqual([
      { label: null, offList: false, options: [{ value: 'Technology', label: 'Technology' }, { value: 'Legacy', label: 'Legacy (retired)' }] },
      { label: 'Not on the list', offList: true, options: [{ value: 'Old Ops', label: 'Old Ops' }] },
    ]);
  });

  it('keeps active entries before retired ones whatever the served order', () => {
    const entries = [{ label: 'Legacy', isActive: false }, { label: 'Technology', isActive: true }, { label: 'Finance', isActive: true }];
    expect(listFilterOptions(entries)[0]!.options.map((option) => option.label)).toEqual(['Technology', 'Finance', 'Legacy (retired)']);
  });

  it('narrows the entries to the typed text and lists each recorded value once', () => {
    const entries = divisionFilterEntries(divisions);
    expect(listFilterOptions(entries, ['Old Ops', 'old ops ', 'Finance'], 'o')).toEqual([
      { label: null, offList: false, options: [{ value: 'Technology', label: 'Technology' }] },
      { label: 'Not on the list', offList: true, options: [{ value: 'Old Ops', label: 'Old Ops' }] },
    ]);
    expect(listFilterOptions(entries, [], 'zz')).toEqual([]);
  });

  it('lists the chosen division’s units, or every division’s units under the division’s label', () => {
    expect(businessUnitFilterEntries(divisions, 'technology')).toEqual([
      { label: 'Platforms', isActive: true }, { label: 'Mainframe', isActive: false }, { label: 'Security', isActive: true },
    ]);
    const groups = listFilterOptions(businessUnitFilterEntries(divisions, 'Old Ops'));
    expect(groups.map((group) => [group.label, group.options.map((option) => option.label)])).toEqual([
      ['Technology', ['Platforms', 'Security', 'Mainframe (retired)']],
      ['Finance', ['Payroll']],
      ['Legacy (retired)', ['Old desk (retired)']],
    ]);
    expect(listFilterOptions(businessUnitFilterEntries(divisions))).toHaveLength(3);
  });
});
