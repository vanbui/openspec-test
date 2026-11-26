import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RequestAttachment } from './attachments-schema';

/*
 * 18-PLAN-CHECK execution ruling E-1 (T-a): the Files list's DataTable loads on demand, behind the DataTable's own loading
 * state. The DataTable module carries @tanstack/react-table, whose shared chunk grew with the risk grid (18-05), so a
 * request page whose Files section has no file to list, as the measured `/app/requests/{documentId}` has, loads none of it.
 */
const loads = vi.hoisted(() => ({ dataTable: 0 }));

vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('@/components/csrm/data-table', async (importOriginal) => {
  loads.dataTable += 1;
  return importOriginal();
});
vi.mock('./attachments-actions', () => ({
  downloadAttachmentAction: vi.fn(),
  setAttachmentRemovalAction: vi.fn(),
  setAttachmentAiInputAction: vi.fn(),
  getAttachmentAiTextAction: vi.fn(),
}));
vi.mock('@/lib/files/save-file', () => ({ saveFile: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const { TimeZoneProvider } = await import('@/components/csrm/local-time');
const { FilesList } = await import('./files-list');

const PACK = 'vendor-security-pack.pdf';

function attachment(overrides: Partial<RequestAttachment> = {}): RequestAttachment {
  return {
    documentId: 'att-pack', fileName: PACK, fileType: 'pdf', byteSize: 1457, state: 'available',
    uploadedBy: { documentId: 'u-jane', displayName: 'Jane Doe' }, uploaderPart: 'requestor', uploadedAt: '2026-10-10T01:00:00.000Z',
    note: null, removedBy: null, removedAt: null, detection: null, actions: { download: true, remove: false, restore: false }, ...overrides,
  };
}

const empty = { kind: 'first-use', description: 'Add files with a note to share documents with the Requestor.' } as const;

function list(attachments: RequestAttachment[]) {
  return render(
    <TimeZoneProvider zone="Australia/Sydney">
      <FilesList attachments={attachments} densityUserId="owner-jane" empty={empty} requestId="req-1" total={attachments.length} viewer="requestor" />
    </TimeZoneProvider>,
  );
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('the Files table loads on demand (18-PLAN-CHECK ruling E-1, T-a)', () => {
  it('imports no DataTable value statically and loads the DataTable through next/dynamic', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/attachments/files-list.tsx'), 'utf8');
    const staticImports = [...source.matchAll(/^import\s+(type\s+)?[^;]*?from\s+'@\/components\/csrm\/data-table';$/gm)];
    expect(staticImports.length).toBeGreaterThan(0);
    for (const match of staticImports) expect(match[1], `${match[0]}: a static value import keeps the DataTable on the first load`).toBe('type ');
    expect(source).toMatch(/dynamic\(\s*\(\) => import\('@\/components\/csrm\/data-table'\)/);
  });

  it('never loads the DataTable for a list with no file to show, which shows its empty state', () => {
    list([]);
    expect(screen.getByText(empty.description)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Files' })).toBeNull();
    expect(loads.dataTable).toBe(0);
  });

  it('shows the DataTable’s loading state, with the list’s headers, until the table has loaded', async () => {
    list([attachment()]);
    const loading = screen.getByRole('status', { name: 'Loading files' });
    for (const header of ['Name', 'Size', 'Added by', 'Added', 'Note']) {
      expect(within(loading).getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
    const table = await screen.findByRole('table', { name: 'Files' });
    expect(within(table).getByText(PACK)).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading files' })).toBeNull();
    expect(loads.dataTable).toBe(1);
  });
});
