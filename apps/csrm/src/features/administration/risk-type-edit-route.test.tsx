import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * WR-207: the Risk Type edit page labels each saved applicable control from the control library read. When that
 * read fails, a saved control has no label, and the form would read it as `Control not found` (D-36, the wording
 * for a control deleted from the library), inviting an administrator to remove a valid control. The page shows
 * its load failure instead, so no removal can rest on the failed read.
 */

const mocks = vi.hoisted(() => ({
  current: vi.fn(),
  granted: vi.fn(),
  getRiskType: vi.fn(),
  getAdministrationControl: vi.fn(),
  listControls: vi.fn(),
  listApplicableControlOptions: vi.fn(),
  notFound: vi.fn(),
}));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/admin/risk-types/risk-type-1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/administration/administration-service', () => ({
  getAdministrationControl: mocks.getAdministrationControl,
  getInformationAsset: vi.fn(),
  getInformationSystem: vi.fn(),
  getRiskType: mocks.getRiskType,
  listApplicableControlOptions: mocks.listApplicableControlOptions,
}));
vi.mock('@/features/assessments/assessment-service', () => ({ listControls: mocks.listControls }));
vi.mock('@/features/administration/administration-actions', () => ({
  commitAdministrationCsvAction: vi.fn(),
  createControlAction: vi.fn(),
  createInformationAssetAction: vi.fn(),
  createInformationSystemAction: vi.fn(),
  createRiskTypeAction: vi.fn(),
  downloadImportErrorReportAction: vi.fn(),
  downloadImportTemplateAction: vi.fn(),
  previewAdministrationCsvAction: vi.fn(),
  searchApplicableControlsAction: vi.fn(),
  updateControlAction: vi.fn(),
  updateInformationAssetAction: vi.fn(),
  updateInformationSystemAction: vi.fn(),
  updateRiskTypeAction: vi.fn(),
}));
vi.mock('@/features/assessments/assessment-actions', () => ({ searchActiveUsersAction: vi.fn() }));

import AdministrationRecordPage from '../../../app/(app)/app/admin/[collection]/[documentId]/page';
import AdministrationImportPage from '../../../app/(app)/app/admin/[collection]/import/page';
import NewAdministrationRecordPage from '../../../app/(app)/app/admin/[collection]/new/page';

const props = () => ({ params: Promise.resolve({ collection: 'risk-types', documentId: 'risk-type-1' }) });
const ok = <T,>(data: T) => ({ data, error: null });
const failed = (status: number) => ({ data: null, error: { status, message: 'raw internal detail' } });
const riskType = { documentId: 'risk-type-1', name: 'Internet Exposure', description: null, applicableControls: ['control-1'] };
const ac1 = { documentId: 'control-1', label: 'AC-1 · Access control' };

describe('the Risk Type edit page and its control library read (WR-207)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
    // The Admin (22-18; D-24): reads and manages reference data.
    mocks.granted.mockResolvedValue(new Set(['reference-data:read', 'reference-data:manage']));
    mocks.getRiskType.mockResolvedValue(ok(riskType));
    mocks.listApplicableControlOptions.mockResolvedValue(ok([ac1]));
  });

  it('labels a saved applicable control from the library read', async () => {
    render(await AdministrationRecordPage(props()));

    expect(screen.getByText('AC-1 · Access control')).toBeInTheDocument();
    expect(screen.queryByText('Control not found')).not.toBeInTheDocument();
  });

  /*
   * 22-18 (D-02, D-06): the Admin holds the Administration list read but not the analysts' bare picker read, so both
   * Risk Type pages read their options through the Administration read, with the saved selections named (D-36).
   */
  it('reads the options through the Administration list read, never the analysts’ picker read', async () => {
    render(await AdministrationRecordPage(props()));
    expect(mocks.listApplicableControlOptions).toHaveBeenCalledWith(['control-1']);
    expect(mocks.listControls).not.toHaveBeenCalled();

    render(await NewAdministrationRecordPage({ params: Promise.resolve({ collection: 'risk-types' }) }));
    expect(mocks.listApplicableControlOptions).toHaveBeenLastCalledWith();
    expect(mocks.listControls).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Create Risk Type' })).toBeInTheDocument();
  });

  it('shows the load failure, never Control not found, when the library read fails', async () => {
    mocks.listApplicableControlOptions.mockResolvedValue(failed(503));
    render(await AdministrationRecordPage(props()));

    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load this Risk Type.');
    expect(screen.queryByText('Control not found')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('shows the permission state when Strapi refuses the library read', async () => {
    mocks.listApplicableControlOptions.mockResolvedValue(failed(403));
    render(await AdministrationRecordPage(props()));

    expect(screen.queryByText('Control not found')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Risk Types' })).toBeInTheDocument();
  });
});

/*
 * Phase 22 (22-18; D-06, D-24; 22-UI-SPEC §2, §4.1): a Security Analyst reads reference data and cannot change it. The
 * detail draws no Edit or Save, and the new and import routes show the change permission state before any read.
 */
describe('reference data for a Security Analyst, read-only (D-06)', () => {
  const control = { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', description: null, framework: 'NIST SP 800-53' };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
    mocks.granted.mockResolvedValue(new Set(['reference-data:read']));
    mocks.getAdministrationControl.mockResolvedValue(ok(control));
    mocks.getRiskType.mockResolvedValue(ok(riskType));
    mocks.listApplicableControlOptions.mockResolvedValue(ok([ac1]));
  });

  it('shows a Control’s details with no Edit Control and no Save changes', async () => {
    render(await AdministrationRecordPage({ params: Promise.resolve({ collection: 'controls', documentId: 'control-1' }) }));

    expect(screen.getByRole('heading', { level: 1, name: 'AC-1 · Access control' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Access control');
    expect(screen.getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Edit Control' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    // P22-E7: a reader is not told to edit; the form omits its edit description rather than inventing new wording.
    expect(screen.queryByText(/Edit this control/)).not.toBeInTheDocument();
  });

  it('shows a Risk Type’s details with no Edit Risk Type, Save changes or Search controls', async () => {
    render(await AdministrationRecordPage(props()));

    expect(screen.getByText('AC-1 · Access control')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Risk Type' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search controls' })).toBeDisabled();
    expect(screen.queryByText(/Edit this Risk Type/)).not.toBeInTheDocument();
  });

  it.each([
    ['new', async () => NewAdministrationRecordPage({ params: Promise.resolve({ collection: 'controls' }) })],
    ['import', async () => AdministrationImportPage({ params: Promise.resolve({ collection: 'controls' }) })],
  ] as const)('refuses /app/admin/controls/%s with the change permission state before any read', async (_route, page) => {
    render(await page());

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('You don’t have permission to change Controls');
    expect(alert).toHaveTextContent('Controls are maintained by the Admin. You can read and export them.');
    expect(screen.getByRole('link', { name: 'Back to Controls' })).toHaveAttribute('href', '/app/admin/controls');
    expect(screen.queryByRole('button', { name: 'Create Control' })).not.toBeInTheDocument();
    expect(mocks.listApplicableControlOptions).not.toHaveBeenCalled();
    expect(mocks.listControls).not.toHaveBeenCalled();
  });

  it('refuses a first-line person at a reference detail with the view permission state before any read', async () => {
    mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));
    render(await AdministrationRecordPage({ params: Promise.resolve({ collection: 'controls', documentId: 'control-1' }) }));

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have permission to view reference data');
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
    expect(mocks.getAdministrationControl).not.toHaveBeenCalled();
  });
});
