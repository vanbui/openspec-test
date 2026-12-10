import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen, within } from '@testing-library/react';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RiskRegisterContent } from '../../../app/(app)/app/risks/(register)/page';
import { RiskRegisterHeatMapSkeleton } from './risk-heat-map';

const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  current: vi.fn(),
  exportButton: vi.fn(),
  exportRiskRegisterAction: vi.fn(),
  getRiskHeatMap: vi.fn(),
  granted: vi.fn(),
  listRiskRegister: vi.fn(),
  listRiskRegisterAssessments: vi.fn(),
  listRiskRegisterAssets: vi.fn(),
  listRiskRegisterSystems: vi.fn(),
  searchRiskRegisterOwners: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/risks',
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/capabilities/capability-adapter', () => ({ can: mocks.can }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({
    current: mocks.current,
    capabilitiesFor: () => ({ granted: mocks.granted }),
  }),
}));
vi.mock('@/features/exports/export-actions', () => ({ exportRiskRegisterAction: mocks.exportRiskRegisterAction }));
vi.mock('@/components/csrm/export/export-button', () => ({
  ExportButton: (props: { heading: string }) => {
    mocks.exportButton(props);
    return <button type="button">Export <span className="sr-only">{props.heading}</span></button>;
  },
}));
/* 20-REVIEW WT-09 / WC-02: a set Control or Risk Type is named by reading that record. */
const recordMocks = vi.hoisted(() => ({ getAdministrationControl: vi.fn(), getRiskType: vi.fn() }));
vi.mock('@/features/administration/administration-service', () => recordMocks);
vi.mock('@/features/risks/risk-service', () => ({
  getRiskHeatMap: mocks.getRiskHeatMap,
  listRiskRegister: mocks.listRiskRegister,
  listRiskRegisterAssessments: mocks.listRiskRegisterAssessments,
  listRiskRegisterAssets: mocks.listRiskRegisterAssets,
  listRiskRegisterSystems: mocks.listRiskRegisterSystems,
  searchRiskRegisterOwners: mocks.searchRiskRegisterOwners,
}));

const emptyOptions = { data: [], error: null };
const emptyRegister = {
  data: {
    data: [],
    meta: {
      pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 },
      selectedLabels: {},
    },
  },
  error: null,
};

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
  mocks.granted.mockResolvedValue(new Set(['risk:manage']));
  mocks.can.mockReturnValue(true);
  mocks.listRiskRegister.mockResolvedValue(emptyRegister);
  mocks.listRiskRegisterAssessments.mockResolvedValue(emptyOptions);
  mocks.listRiskRegisterAssets.mockResolvedValue(emptyOptions);
  mocks.listRiskRegisterSystems.mockResolvedValue(emptyOptions);
  mocks.searchRiskRegisterOwners.mockResolvedValue(emptyOptions);
});

describe('Risk Register route date validation boundary', () => {
  it('keeps permission denial ahead of invalid filter disclosure and data requests', async () => {
    mocks.can.mockReturnValue(false);
    render(await RiskRegisterContent({ searchParams: Promise.resolve({ targetDateFrom: 'invalid' }) }));

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the Risk register');
    expect(screen.queryByText('Risk register filters are invalid')).not.toBeInTheDocument();
    expect(mocks.listRiskRegister).not.toHaveBeenCalled();
  });

  it.each([
    { targetDateFrom: '' },
    { targetDateFrom: '2026-02-30' },
    { targetDateTo: 'not-a-date' },
    { targetDateFrom: ['2026-01-01', '2026-01-02'] },
    { targetDateTo: ['2026-12-31', '2026-12-30'] },
    { targetDateFrom: '2026-12-31', targetDateTo: '2026-01-01' },
  ])('renders a non-data state and makes no Risk request for %j', async (searchParams) => {
    render(await RiskRegisterContent({ searchParams: Promise.resolve(searchParams) }));

    expect(screen.getByRole('alert')).toHaveTextContent('Risk register filters are invalid');
    expect(screen.getByRole('link', { name: 'Clear invalid filters' })).toHaveAttribute('href', '/app/risks');
    expect(screen.queryByText(/results/i)).not.toBeInTheDocument();
    expect(mocks.listRiskRegister).not.toHaveBeenCalled();
    expect(mocks.searchRiskRegisterOwners).not.toHaveBeenCalled();
    expect(mocks.listRiskRegisterAssessments).not.toHaveBeenCalled();
    expect(mocks.listRiskRegisterSystems).not.toHaveBeenCalled();
    expect(mocks.listRiskRegisterAssets).not.toHaveBeenCalled();
  });

  it.each([
    { targetDateFrom: '2026-01-01' },
    { targetDateTo: '2026-12-31' },
    { targetDateFrom: '2026-06-30', targetDateTo: '2026-06-30' },
    { targetDateFrom: '2026-01-01', targetDateTo: '2026-12-31' },
  ])('requests data for canonical date state %j', async (searchParams) => {
    render(await RiskRegisterContent({ searchParams: Promise.resolve(searchParams) }));

    expect(mocks.listRiskRegister).toHaveBeenCalledWith(expect.objectContaining(searchParams));
  });
});

/*
 * Phase 19 export placement (the pilot's ruling of 2026-10-16; D-16, D-20): the register's header carries Export only
 * when the session's capabilities grant the export and the register read returned data. The header renders inside the
 * Suspense-wrapped content, so no second read counts the rows, and the static fallback header carries no action.
 */
describe('the register header’s Export (19-06)', () => {
  const holding = (...capabilities: string[]) => {
    mocks.granted.mockResolvedValue(new Set(capabilities));
    mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => granted.has(capability));
  };
  const populated = {
    data: {
      data: [],
      meta: { pagination: { page: 1, pageSize: 25, pageCount: 3, total: 63 }, selectedLabels: {} },
    },
    error: null,
  };

  it('shows Export Risk register in the header for a session holding the export, given the read’s total, with one read', async () => {
    holding('risk:manage', 'risk-register:export');
    mocks.listRiskRegister.mockResolvedValue(populated);
    render(await RiskRegisterContent({ searchParams: Promise.resolve({ q: 'HYPERLINK' }) }));

    expect(screen.getByRole('heading', { level: 1, name: 'Risk register' })).toBeInTheDocument();
    const exportButton = screen.getByRole('button', { name: 'Export Risk register' });
    expect(exportButton.closest('.page-header')).not.toBeNull();
    expect(mocks.exportButton).toHaveBeenCalledWith(expect.objectContaining({
      heading: 'Risk register',
      view: 'risk-register',
      action: mocks.exportRiskRegisterAction,
      total: 63,
      multiplePages: true,
      searchActive: true,
      search: 'HYPERLINK',
      chips: [],
      query: expect.objectContaining({ q: 'HYPERLINK', sort: 'targetDate:asc' }),
    }));
    expect(mocks.exportButton.mock.calls[0]?.[0].query).not.toHaveProperty('page');
    expect(mocks.exportButton.mock.calls[0]?.[0].query).not.toHaveProperty('pageSize');
    expect(mocks.listRiskRegister).toHaveBeenCalledTimes(1);
  });

  it('shows the register without Export for a session holding the register read alone', async () => {
    holding('risk:manage');
    mocks.listRiskRegister.mockResolvedValue(populated);
    render(await RiskRegisterContent({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('heading', { level: 1, name: 'Risk register' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export Risk register' })).not.toBeInTheDocument();
  });

  it('shows the Requestor the register’s gate under the header, with no Export and no read', async () => {
    holding('assessment-request:create', 'assessment-request:read');
    render(await RiskRegisterContent({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('heading', { level: 1, name: 'Risk register' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the Risk register');
    expect(screen.queryByRole('button', { name: 'Export Risk register' })).not.toBeInTheDocument();
    expect(mocks.listRiskRegister).not.toHaveBeenCalled();
  });

  it.each([
    [403, 'You don’t have access to the Risk register'],
    [500, 'We couldn’t load the Risk register'],
  ])('shows no Export when the register read fails with %i', async (status, text) => {
    holding('risk:manage', 'risk-register:export');
    mocks.listRiskRegister.mockResolvedValue({ data: null, error: { message: 'x', status } });
    render(await RiskRegisterContent({ searchParams: Promise.resolve({}) }));

    expect(await screen.findByText(text, { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export Risk register' })).not.toBeInTheDocument();
  });

  it('keeps Export off the static header the Suspense fallback shows', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/(app)/app/risks/(register)/page.tsx'), 'utf8');
    const page = source.slice(source.indexOf('export default function RisksPage'));
    const fallback = /fallback=\{([\s\S]*?)\}>\s*<RiskRegisterContent/.exec(page)?.[1] ?? '';
    expect(fallback).toContain('<PageHeader');
    expect(fallback).not.toContain('action=');
    expect(source).toContain("can('risk-register:export'");
  });
});

describe('a set Control or Risk Type filter (20-REVIEW WT-09, WC-02)', () => {
  it('names the chips by reading the record, never by the raw id, whatever its place in the library', async () => {
    recordMocks.getAdministrationControl.mockResolvedValue({ data: { documentId: 'control-77', controlNumber: 'CTL-077', name: 'Disk encryption' }, error: null });
    recordMocks.getRiskType.mockResolvedValue({ data: { documentId: 'type-9', name: 'Supplier access' }, error: null });
    render(await RiskRegisterContent({ searchParams: Promise.resolve({ control: 'control-77', riskType: 'type-9' }) }));
    expect(recordMocks.getAdministrationControl).toHaveBeenCalledWith('control-77');
    expect(recordMocks.getRiskType).toHaveBeenCalledWith('type-9');
    expect(screen.getAllByText(/CTL-077/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Supplier access/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/control-77/)).toBeNull();
    expect(screen.queryByText(/type-9/)).toBeNull();
  });

  it('keeps the page when a record can’t be read, naming the chip by its id', async () => {
    recordMocks.getAdministrationControl.mockRejectedValue(new Error('invalid id'));
    recordMocks.getRiskType.mockResolvedValue({ data: null, error: { message: 'Not found', status: 404 } });
    render(await RiskRegisterContent({ searchParams: Promise.resolve({ control: 'control-77', riskType: 'type-9' }) }));
    expect(screen.getByRole('heading', { level: 1, name: 'Risk register' })).toBeInTheDocument();
  });
});

/*
 * Phase 21 (21-13; D-15, D-25, D-26; F-W14; UI-SPEC §6, §11 Z1): `display=heat-map` reads the heat map of the register's
 * own filters in a Suspense boundary of its own, and hands the rendered display to the register as a slot. `display` is
 * the web's value: neither read sends it, nor a page.
 */
describe('the register’s heat-map display (21-13)', () => {
  /* jsdom cannot await a server component, so each async one (the heat-map read in the register's slot) is resolved first. */
  async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
    if (Array.isArray(node)) return Promise.all(node.map((child) => resolveServerTree(child)));
    if (!isValidElement(node)) return node;
    const element = node as ReactElement<{ children?: ReactNode; heatMap?: ReactNode }>;
    if (typeof element.type === 'function' && element.type.constructor.name === 'AsyncFunction') {
      return resolveServerTree(await (element.type as (props: unknown) => Promise<ReactNode>)(element.props));
    }
    const heatMap = element.props.heatMap === undefined ? {} : { heatMap: await resolveServerTree(element.props.heatMap) };
    if (element.props.children === undefined) return cloneElement(element, heatMap);
    const children = await resolveServerTree(element.props.children);
    return cloneElement(element, heatMap, ...(Array.isArray(children) ? children : [children]));
  }
  /* The heat-map slot the page hands the register: the Suspense boundary around the read. */
  function heatMapSlot(node: ReactNode): ReactElement<{ fallback: ReactNode; children: ReactNode }> | undefined {
    if (Array.isArray(node)) return node.map(heatMapSlot).find(Boolean);
    if (!isValidElement(node)) return undefined;
    const props = node.props as { children?: ReactNode; heatMap?: ReactNode };
    if (isValidElement(props.heatMap)) return props.heatMap as ReactElement<{ fallback: ReactNode; children: ReactNode }>;
    return heatMapSlot(props.children);
  }

  const names = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
  const words = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'];
  const text = 'Described on the served scale.';
  const scale = {
    schemaVersion: 1,
    likelihoods: names.map((label, index) => ({ label, score: index + 1, description: text })),
    consequences: words.map((label, index) => ({ label, score: index + 1, descriptions: { financial: text, operational: text, regulatoryLegal: text, reputational: text, privacy: text, safety: text } })),
    bands: [{ rating: 'Low', minScore: 1, maxScore: 4 }, { rating: 'Moderate', minScore: 5, maxScore: 9 }, { rating: 'High', minScore: 10, maxScore: 16 }, { rating: 'Critical', minScore: 17, maxScore: 25 }],
  };
  const counts = (at: string, count: number) => ({
    cells: names.flatMap((likelihood) => words.map((consequence) => ({ likelihood, consequence, band: 'High', count: `${likelihood}|${consequence}` === at ? count : 0 }))),
    offScale: { likelihood: 0, consequence: 0, total: 0 },
  });
  const heatMap = { data: { available: true, total: 7, scale, inherent: counts('Almost certain|Severe', 7), residual: counts('Likely|Major', 3) }, error: null };
  const address = { stage: 'released', state: 'open', display: 'heat-map' };

  beforeEach(() => {
    mocks.getRiskHeatMap.mockResolvedValue(heatMap);
  });

  it('reads the heat map with the register’s filters and no display or page, and draws the scope, total and both matrices', async () => {
    render(await resolveServerTree(await RiskRegisterContent({ searchParams: Promise.resolve({ ...address, page: '4', pageSize: '50' }) })));

    expect(mocks.getRiskHeatMap).toHaveBeenCalledTimes(1);
    const sent = mocks.getRiskHeatMap.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sent).toEqual(expect.objectContaining({ stage: 'released', state: 'open' }));
    for (const key of ['display', 'page', 'pageSize']) expect(sent).not.toHaveProperty(key);
    // The register read gives the chips their labels: always its first page in this display.
    expect(mocks.listRiskRegister).toHaveBeenCalledTimes(1);
    expect(mocks.listRiskRegister.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ stage: 'released', state: 'open', page: 1 }));
    expect(mocks.listRiskRegister.mock.calls[0]?.[0]).not.toHaveProperty('display');

    expect(screen.getByText('Risks matching: Open · Released.')).toBeInTheDocument();
    expect(screen.getByText('7 Risks')).toBeInTheDocument();
    const residual = screen.getByRole('table', { name: /^Residual risk matrix: / });
    expect(within(residual).getByRole('link', { name: '3 Risks: likelihood Likely, consequence Major, High' })).toHaveAttribute(
      'href',
      '/app/risks?stage=released&state=open&display=table&residualLikelihood=Likely&residualConsequence=Major',
    );
    expect(screen.queryByRole('table', { name: 'Risk Register results' })).not.toBeInTheDocument();
  });

  it('reads the heat map inside its own Suspense boundary, whose fallback is the matrix skeleton (F-W14)', async () => {
    const slot = heatMapSlot(await RiskRegisterContent({ searchParams: Promise.resolve(address) }));

    expect(slot).toBeDefined();
    expect(isValidElement(slot?.props.fallback) && (slot?.props.fallback as ReactElement).type).toBe(RiskRegisterHeatMapSkeleton);
    expect(mocks.getRiskHeatMap).not.toHaveBeenCalled();
  });

  it('keeps the table display as it was, with no heat-map read', async () => {
    render(await resolveServerTree(await RiskRegisterContent({ searchParams: Promise.resolve({ stage: 'released', state: 'open' }) })));

    // The table display's own filtered empty state for the empty read, and nothing of the heat map's.
    expect(screen.getByRole('heading', { name: 'No Risks match these filters' })).toBeInTheDocument();
    expect(screen.queryByText(/^Risks matching:/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading Risk Register' })).not.toBeInTheDocument();
    expect(mocks.getRiskHeatMap).not.toHaveBeenCalled();
  });

  it('keeps the Requestor’s shipped permission state, with no read of either kind (D-25)', async () => {
    mocks.can.mockReturnValue(false);
    render(await resolveServerTree(await RiskRegisterContent({ searchParams: Promise.resolve(address) })));

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the Risk register');
    expect(mocks.listRiskRegister).not.toHaveBeenCalled();
    expect(mocks.getRiskHeatMap).not.toHaveBeenCalled();
  });

  it('shows the register’s permission state when Strapi refuses the heat-map read 403', async () => {
    mocks.getRiskHeatMap.mockResolvedValue({ data: null, error: { message: 'Forbidden', status: 403 } });
    render(await resolveServerTree(await RiskRegisterContent({ searchParams: Promise.resolve(address) })));

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the Risk register');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('explains a filter Strapi does not recognise, with Clear filters (Z1)', async () => {
    mocks.getRiskHeatMap.mockResolvedValue({ data: null, error: { message: 'Bad Request', status: 400, reason: 'LIST_FILTER_INVALID' } });
    render(await resolveServerTree(await RiskRegisterContent({ searchParams: Promise.resolve({ ...address, residualLikelihood: 'Sometimes' }) })));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('One of these filters isn’t recognised.');
    expect(within(alert).getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/app/risks?display=heat-map');
  });

  it('keeps the locked error with Try again when the heat-map read fails otherwise', async () => {
    mocks.getRiskHeatMap.mockResolvedValue({ data: null, error: { message: 'Server error', status: 500 } });
    render(await resolveServerTree(await RiskRegisterContent({ searchParams: Promise.resolve(address) })));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t load the Risk register');
    expect(within(alert).getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/app/risks?stage=released&state=open&display=heat-map');
  });
});
