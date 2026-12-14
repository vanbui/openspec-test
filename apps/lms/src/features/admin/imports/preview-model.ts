import type { ImportPreviewPage } from './schema';
export const previewStatusLabels = { READY: 'Ready', INVALID: 'Needs correction', COMMITTED: 'Committed', EXPIRED: 'Expired' } as const;
export function previewExpired(preview: ImportPreviewPage, now: number): boolean {
  return preview.status === 'EXPIRED' || (preview.status !== 'COMMITTED' && Date.parse(preview.expiresAt) <= now);
}
export function previewRange(preview: ImportPreviewPage): string {
  const start = (preview.pagination.page - 1) * preview.pagination.pageSize + 1;
  return `${preview.rows.length ? `${start}–${start + preview.rows.length - 1}` : '0'} of ${preview.counts.rows} rows`;
}
export function previewValue(value: string | boolean | string[]): string {
  return Array.isArray(value) ? value.join('; ') || 'None' : typeof value === 'boolean' ? String(value) : value || 'Not recorded';
}
export function missingChildEmails(preview: ImportPreviewPage): number[] {
  return preview.kind === 'FAMILIES' ? preview.rows.filter(row => row.action === 'CREATE' && !row.values.childEmail).map(row => row.rowNumber) : [];
}
