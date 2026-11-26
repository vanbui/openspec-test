import { describe, expect, it } from 'vitest';

import { riskTableExportHeading, riskTableExportScope, riskTableUnsavedExportNote } from './risk-table-export-copy';

describe('the risk table Export copy (18-UI-SPEC §9.2; pilot amendment 19)', () => {
  it('reads amendment 19’s singular for one unsaved change (WD-07, TE-03; E-10)', () => {
    expect(riskTableUnsavedExportNote(1)).toBe('Your unsaved change isn’t in the file. Save it first to include it.');
  });

  it('keeps §9.2’s plural from two unsaved changes up', () => {
    expect(riskTableUnsavedExportNote(2)).toBe('Your 2 unsaved changes aren’t in the file. Save them first to include them.');
    expect(riskTableUnsavedExportNote(1250)).toBe('Your 1,250 unsaved changes aren’t in the file. Save them first to include them.');
  });

  it('keeps the heading and the scope sentence', () => {
    expect(riskTableExportHeading('ASM-0001')).toBe('ASM-0001 risks');
    expect(riskTableExportScope({ total: 1, viewName: 'Standard', modified: false })).toBe('1 risk in the view “Standard”');
    expect(riskTableExportScope({ total: 3, viewName: 'Acceptance', modified: true })).toBe('3 risks in the view “Acceptance”, with your changes to it');
  });
});
