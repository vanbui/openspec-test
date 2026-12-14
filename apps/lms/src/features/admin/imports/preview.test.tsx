import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ read: vi.fn(), notFound: vi.fn(() => { throw Error('DOCUMENT_404'); }), redirect: vi.fn((url: string) => { throw Error(url); }) }));
vi.mock('./service', () => ({ createImportService: () => ({ preview: mocks.read }) }));
vi.mock('next/navigation', () => ({ notFound: mocks.notFound, redirect: mocks.redirect, useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/components/shell/account-menu', () => ({ SignOutControl: () => <button>Sign out</button> }));
import { render, screen, within, cleanup } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { PreviewView } from './preview-view';
import { PreviewPage, PreviewPageData, previewDocumentGate, PreviewUnavailable } from './preview-page';
import { previewPage, previewId } from './test-data';
import { importPreviewPageSchema, parsePreviewQuery, previewHref } from './schema';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { navigationFor, currentHref, adminImportCapability } from '@/features/access/route-registry';
const query = { page: 1, pageSize: 25 } as const;
beforeEach(() => { vi.clearAllMocks(); cleanup(); });
it.each([1, 50, 500])('reaches every one of %s rows with stable keys and global counts', total => {
  const numbers: number[] = [];
  for (let page = 1; page <= Math.ceil(total / 100); page++) {
    const preview = previewPage(total, { page, pageSize: 100 });
    render(<PreviewView preview={preview} />);
    const region = screen.getByRole('region', { name: 'Preview rows' });
    const rows = [...region.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(preview.rows.length);
    numbers.push(...rows.map(row => Number(row.querySelector('[scope="row"]')!.textContent)));
    expect(screen.getByText(`${(page - 1) * 100 + 1}–${Math.min(total, page * 100)} of ${total} rows`)).toBeVisible();
    expect(region).toHaveTextContent(preview.rows[0]!.key);
    expect(region).toHaveTextContent(preview.rows.at(-1)!.key);
    expect(screen.queryByRole('button', { name: /Commit|Create .* records/ })).not.toBeInTheDocument();
    cleanup();
  }
  expect(numbers).toEqual(Array.from({ length: total }, (_, index) => index + 1));
});
it('keeps the global blocking error on page 1 and renders all row-450 diagnostics later', () => {
  const first = previewPage(500, query, 450);
  render(<PreviewView preview={first} />);
  expect(screen.getByRole('alert')).toHaveTextContent('This import has 1 errors. Fix the CSV and create a new preview.');
  expect(screen.getByText('No errors on this page. The total above covers the whole file.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', previewHref(previewId, { page: 2, pageSize: 25 }));
  cleanup();
  const later = previewPage(500, { page: 18, pageSize: 25 }, 450);
  later.rows.at(-1)!.errors.push({ column: 'email', code: 'IMPORT_EMAIL', message: '<script>synthetic</script>' });
  render(<PreviewView preview={later} />);
  expect(screen.getByRole('link', { name: 'Row 450: 2 diagnostics' })).toHaveAttribute('href', '#preview-row-450');
  const row = document.getElementById('preview-row-450')!;
  expect(row).toHaveTextContent('campusId · IMPORT_REFERENCE_INVALID');
  expect(row).toHaveTextContent('email · IMPORT_EMAIL');
  expect(row).toHaveTextContent('<script>synthetic</script>');
  expect(row.querySelector('script')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('1 errors');
});
it('renders every normalized type, full long text and a named focusable local scroll region', () => {
  const preview = previewPage();
  preview.kind = 'CLASSES';
  preview.rows[0]!.values = { className: 'X'.repeat(1000), description: 'Line one\nLine two', tutorIds: ['one', 'two'], MEDIA: false };
  render(<PreviewView preview={preview} />);
  const table = screen.getByRole('region', { name: 'Preview rows' });
  expect(table).toHaveAttribute('tabindex', '0');
  expect(table).toHaveClass('overflow-x-auto', 'min-w-0', 'max-w-full');
  expect(within(table).getByText('X'.repeat(1000))).toBeVisible();
  expect(within(table).getByText('one; two')).toBeVisible();
  expect(within(table).getByText('false')).toBeVisible();
  expect(within(table).getByText('Line one Line two')).toHaveClass('whitespace-pre-wrap');
  expect(screen.getByText(/Australia\/Sydney/)).toHaveTextContent('12:00 pm');
});
it('uses server create counts and family facts without guessing full-file family totals', () => {
  const preview = previewPage(50); preview.kind = 'FAMILIES'; preview.counts.creates = 12;
  preview.rows.forEach((row, index) => { row.values = { familyKey: 'shared-family', childKey: `child-${index}`, childEmail: index ? 'child@example.test' : undefined, MEDIA: false, COMMUNICATION: true }; });
  render(<PreviewView preview={preview} />);
  expect(screen.getByText(/50 rows · 12 records to create/)).toBeVisible();
  expect(screen.getByText(/Children in rows 1 have no own email/)).toBeVisible();
  expect(screen.getByText(/Consent choices take effect only when approved/)).toBeVisible();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});
it.each(['EXPIRED', 'clock'] as const)('hides all private values when %s signals expiry', state => {
  const preview = previewPage();
  if (state === 'EXPIRED') preview.status = 'EXPIRED';
  render(<PreviewView preview={preview} now={state === 'clock' ? Date.parse(preview.expiresAt) : 0} />);
  expect(screen.getByText('This preview has expired. No records were created. Choose the CSV again to review it.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Create a fresh preview' })).toHaveAttribute('href', '/admin/data/import');
  expect(screen.queryByRole('region', { name: 'Preview rows' })).not.toBeInTheDocument();
  expect(screen.queryByText('synthetic1@example.test')).not.toBeInTheDocument();
});
it('keeps a committed DTO read only and does not invent a completion count', () => {
  const preview = previewPage(); preview.status = 'COMMITTED';
  render(<PreviewView preview={preview} now={Date.parse(preview.expiresAt) + 1} />);
  expect(screen.getByText(/This preview is read only/)).toBeVisible();
  expect(screen.queryByText(/records created/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Create .* records/ })).not.toBeInTheDocument();
});
it('renders an empty later page with a first-page recovery, never a clean empty file', () => {
  const preview = previewPage(1, { page: 2, pageSize: 25 });
  render(<PreviewView preview={preview} />);
  expect(screen.getByText('0 of 1 rows')).toBeVisible();
  expect(screen.getByRole('link', { name: 'First page' })).toHaveAttribute('href', previewHref(previewId, query));
  expect(importPreviewPageSchema.safeParse({ ...preview, counts: { rows: 0, creates: 0, errors: 0 }, pagination: { ...preview.pagination, total: 0 } }).success).toBe(false);
});
it('keeps only validated pagination and opaque preview identity in links and session returns', () => {
  for (const bad of [{ page: ['1', '2'] }, { page: '0' }, { page: '100001' }, { pageSize: '10' }, { email: 'private@example.test' }, { return: '/admin/people?q=private' }]) {
    expect(parsePreviewQuery(bad)).toBeUndefined();
  }
  expect(parsePreviewQuery({})).toEqual(query);
  for (const size of [25, 50, 100] as const) {
    const path = previewHref(previewId, { page: 5, pageSize: size });
    expect(validatedReturnTo(path)).toBe(path);
    expect(validatedReturnTo(`${path}&email=private@example.test`)).toBe('/dashboard');
    expect(validatedReturnTo(`${path}&page=1`)).toBe('/dashboard');
    expect(validatedReturnTo(`${path}#private`)).toBe('/dashboard');
  }
  expect(validatedReturnTo(`/admin/data/import/${previewId}`)).toBe(`/admin/data/import/${previewId}`);
  const nav = navigationFor({ displayName: 'Admin', functions: [{ name: 'Import', menuPath: adminImportCapability.menuPath }], operations: [adminImportCapability.operation] });
  expect(currentHref(`/admin/data/import/${previewId}`, nav)).toBe('/admin/data');
});
it('checks missing, malformed and foreign ids before the loading boundary can stream', async () => {
  await expect(previewDocumentGate('../bad')).rejects.toThrow('DOCUMENT_404');
  expect(mocks.read).not.toHaveBeenCalled();
  mocks.read.mockResolvedValue({ status: 'not-found' });
  await expect(previewDocumentGate(previewId)).rejects.toThrow('DOCUMENT_404');
  expect(mocks.notFound).toHaveBeenCalledTimes(2);
  const base = 'src/app/(protected)/admin/data';
  expect(existsSync(`${base}/loading.tsx`)).toBe(false);
  expect(existsSync(`${base}/import/loading.tsx`)).toBe(false);
  const layout = readFileSync(`${base}/import/[previewId]/layout.tsx`, 'utf8');
  expect(layout).toContain('await previewDocumentGate');
  for (const route of [`${base}/(hub)/page.tsx`, `${base}/import/(upload)/page.tsx`]) expect(readFileSync(route, 'utf8')).toContain('DataPage');
});
it('shows one Access unavailable heading for a refusal without leaking rows', async () => {
  mocks.read.mockResolvedValue({ status: 'refused' });
  render(await PreviewPageData({ id: previewId, query }));
  expect(screen.getAllByRole('heading', { name: 'Access unavailable' })).toHaveLength(1);
  expect(screen.queryByRole('region', { name: 'Preview rows' })).not.toBeInTheDocument();
});
it('keeps uniform unavailable copy for a missing read and has no owner or filename', () => {
  render(<PreviewUnavailable />);
  expect(screen.getByText('This preview is no longer available. Review the import in Audit or create a new preview.')).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Preview rows' })).not.toBeInTheDocument();
});
it('fails closed on malformed responses and invalid queries', async () => {
  mocks.read.mockResolvedValue({ status: 'unavailable', reason: 'malformed' });
  render(await PreviewPageData({ id: previewId, query }));
  expect(screen.getByText(/couldn't safely read this import preview/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Retry import preview' })).not.toBeInTheDocument();
  cleanup();
  render(await PreviewPage({ id: previewId, search: { email: 'private@example.test' } }));
  expect(screen.getByText(/These page options are not valid/)).toBeVisible();
  expect(mocks.read).toHaveBeenCalledTimes(1);
});
it.each(['rate-limited', 'unavailable'] as const)('offers recovery for %s without an empty table', async status => {
  mocks.read.mockResolvedValue(status === 'unavailable' ? { status, reason: 'network' } : { status });
  render(await PreviewPageData({ id: previewId, query }));
  expect(screen.getByRole('button', { name: status === 'rate-limited' ? 'Retry page' : 'Retry import preview' })).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Preview rows' })).not.toBeInTheDocument();
});
it('preserves the validated current page during session recovery', async () => {
  mocks.read.mockResolvedValue({ status: 'expired' });
  const later = { page: 18, pageSize: 25 } as const;
  await expect(PreviewPageData({ id: previewId, query: later })).rejects.toThrow(`returnTo=${encodeURIComponent(previewHref(previewId, later))}`);
});
