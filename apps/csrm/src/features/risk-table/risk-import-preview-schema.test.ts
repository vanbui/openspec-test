import { describe, expect, it } from 'vitest';

import { riskImportPreviewSchema } from './risk-table-schema';

/*
 * The Phase 18 code review amendment R3 (BI-02; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md, "names
 * beside ids in the import preview"): a relation or date change of RiskImportPreviewResponse carries optional `oldText`
 * and `newText` beside `old` and `new`, each text of at most 255 characters or null. The web parses the preview strictly,
 * so it takes the two keys from the commit that serves them, and still refuses any other key.
 */
function preview(change: Record<string, unknown>): unknown {
  return {
    data: {
      previewDigest: `sha256:${'a'.repeat(64)}`,
      fileName: 'risks.csv',
      table: 'risks',
      summary: { create: 0, update: 1, unchanged: 0, rejected: 0 },
      rows: [{ rowNumber: 3, state: 'update', riskId: 'risk-1', riskNumber: 'RSK-2026-000001', controlNumber: null, changes: [change], issues: [] }],
      warnings: [],
      notes: [],
      limits: { maxBytes: 5_242_880, maxRows: 5_000 },
    },
  };
}

describe('the import preview parser (R3)', () => {
  it('takes a change with the names beside the ids, and one with neither', () => {
    const named = riskImportPreviewSchema.parse(preview({ field: 'treatmentOwner', label: 'Treatment owner', old: 'user-sam', new: 'user-jane', oldText: 'Sam Lee', newText: 'Jane Citizen' }));
    expect(named.data.rows[0]?.changes[0]).toEqual({ field: 'treatmentOwner', label: 'Treatment owner', old: 'user-sam', new: 'user-jane', oldText: 'Sam Lee', newText: 'Jane Citizen' });
    const emptied = riskImportPreviewSchema.parse(preview({ field: 'targetDate', label: 'Target date', old: '2026-12-31', new: null, oldText: '31/12/2026', newText: null }));
    expect(emptied.data.rows[0]?.changes[0]?.newText).toBeNull();
    const plain = riskImportPreviewSchema.parse(preview({ field: 'comments', label: 'Comments', old: null, new: 'Reviewed' }));
    expect(plain.data.rows[0]?.changes[0]).toEqual({ field: 'comments', label: 'Comments', old: null, new: 'Reviewed' });
  });

  it('refuses a text over 255 characters, a text that is not a string and any other key', () => {
    expect(() => riskImportPreviewSchema.parse(preview({ field: 'riskOwner', label: 'Risk owner', old: null, new: 'user-jane', oldText: null, newText: 'J'.repeat(256) }))).toThrow();
    expect(() => riskImportPreviewSchema.parse(preview({ field: 'riskOwner', label: 'Risk owner', old: null, new: 'user-jane', oldText: null, newText: 7 }))).toThrow();
    expect(() => riskImportPreviewSchema.parse(preview({ field: 'riskOwner', label: 'Risk owner', old: null, new: 'user-jane', display: 'Jane Citizen' }))).toThrow();
  });
});
