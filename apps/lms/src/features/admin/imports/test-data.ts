import type { ImportPreviewPage, PreviewQuery } from './schema';
export const previewId = 'a'.repeat(24);
export const future = '2099-12-11T01:00:00.000Z';
export function previewPage(total = 1, query: PreviewQuery = { page: 1, pageSize: 25 }, errorRow?: number): ImportPreviewPage {
  const start = (query.page - 1) * query.pageSize;
  return {
    documentId: previewId, kind: 'STUDENTS', digest: 'b'.repeat(64), status: errorRow ? 'INVALID' : 'READY', expiresAt: future, updatedAt: '2026-12-11T01:00:00.000Z',
    counts: { rows: total, creates: total - (errorRow ? 1 : 0), errors: errorRow ? 1 : 0 },
    pagination: { ...query, total, hasMore: query.page * query.pageSize < total },
    rows: Array.from({ length: Math.max(0, Math.min(query.pageSize, total - start)) }, (_, index) => {
      const rowNumber = start + index + 1, failed = rowNumber === errorRow;
      return { rowNumber, key: `student-${rowNumber}`, action: failed ? 'ERROR' : 'CREATE', values: { studentKey: `student-${rowNumber}`, firstName: `Synthetic ${rowNumber}`, email: `synthetic${rowNumber}@example.test` },
        errors: failed ? [{ column: 'campusId', code: 'IMPORT_REFERENCE_INVALID', message: 'Choose an existing campus.' }] : [] };
    }),
  };
}
