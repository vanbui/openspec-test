import { describe, expect, it } from 'vitest';

import { importRowDetails } from './risk-import-model';
import type { RiskImportPreviewRow } from './risk-table-schema';

/*
 * 18-REVIEW BI-02 (R3, the web half; E-12 decision 2): the import's Review is the maker-checker control, so a change to a
 * person, a linked record or a date reads by the names Strapi serves beside the ids (`oldText`, `newText`), never by a
 * documentId. A column without them (text, a pick list) reads its values as before; `{field}: {old} → {new}` is unchanged.
 */

function row(changes: RiskImportPreviewRow['changes']): RiskImportPreviewRow {
  return { rowNumber: 2, state: 'update', riskId: 'risk-1', riskNumber: 'RSK-0001', controlNumber: null, changes, issues: [] } as unknown as RiskImportPreviewRow;
}

describe('the import Review’s change lines (BI-02, R3)', () => {
  it('names a person, a record and a date by the served texts, not by ids', () => {
    expect(importRowDetails(row([
      { field: 'riskOwner', label: 'Risk owner', old: null, new: 'kq3ownerdocumentid', oldText: null, newText: 'Jane Citizen' },
      { field: 'riskType', label: 'Risk type', old: 'type-old-id', new: 'type-new-id', oldText: 'Access', newText: 'Fraud' },
      { field: 'targetDate', label: 'Target date', old: '2026-12-31', new: '2027-01-15', oldText: '31/12/2026', newText: '15/01/2027' },
    ]), 'ASM-0001')).toEqual([
      'Risk owner: Not set → Jane Citizen',
      'Risk type: Access → Fraud',
      'Target date: 31/12/2026 → 15/01/2027',
    ]);
  });

  it('reads a column the texts do not cover by its values, as before', () => {
    expect(importRowDetails(row([
      { field: 'riskStatement', label: 'Risk statement', old: 'Old statement', new: 'New statement' },
      { field: 'isExempted', label: 'Exempted', old: false, new: true },
    ]), 'ASM-0001')).toEqual(['Risk statement: Old statement → New statement', 'Exempted: No → Yes']);
  });
});
