import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Plan 17.1-16 (D-50, UI-D14; 17.1-UI-SPEC §11.3): the analyst Home's Assigned to you group adds Peer approvals for you,
 * the number of assessments whose peer approval is asked of the viewer, read as the total of the Risk assessments list
 * with filters[peer]=me, which its row opens, so the figure equals that list (X-10). 17.1-UI-SPEC amendment 8 (ruling
 * 37): the row renders only when its figure is above zero; a zero, or a refused or failed read, leaves it out and changes
 * nothing else.
 */

const mocks = vi.hoisted(() => ({
  current: vi.fn(),
  granted: vi.fn(),
  getAnalystDashboard: vi.fn(),
  getMyRequestStatusSummary: vi.fn(),
  countAnalystAssessments: vi.fn(),
  resolveE2eUiState: vi.fn(),
  resolveE2eAnalystDashboardPartial: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app',
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/analyst-dashboard/analyst-dashboard-service', () => ({ getAnalystDashboard: mocks.getAnalystDashboard }));
vi.mock('@/features/requests/request-service', () => ({ getMyRequestStatusSummary: mocks.getMyRequestStatusSummary }));
vi.mock('@/features/assessments/assessment-service', () => ({ countAnalystAssessments: mocks.countAnalystAssessments }));
vi.mock('@/lib/testing/e2e-ui-state', () => ({
  E2eUiStateBoundary: ({ children, state }: { children: ReactNode; state: string }) => <section data-ui-state={state}>{children}</section>,
  resolveE2eUiState: mocks.resolveE2eUiState,
  resolveE2eAnalystDashboardPartial: mocks.resolveE2eAnalystDashboardPartial,
}));

import { TimeZoneProvider } from '@/components/csrm/local-time';
import { emptyAnalystDashboard } from '../analyst-dashboard/analyst-dashboard-presentation';
import { AnalystHomeContent } from './analyst-home';

async function renderAnalystHome(searchParams: Record<string, string> = {}) {
  const content = await AnalystHomeContent({ searchParams: Promise.resolve(searchParams) });
  return render(<TimeZoneProvider zone="Australia/Sydney">{content}</TimeZoneProvider>);
}

function assignedToYou(): HTMLElement {
  return screen.getByRole('list', { name: 'Assigned to you' });
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ subject: 'bob' });
  mocks.granted.mockResolvedValue(new Set(['assessment:review', 'assessment-request:read', 'assessment-request:create']));
  mocks.getAnalystDashboard.mockResolvedValue({ kind: 'ready', dashboard: emptyAnalystDashboard(14) });
  mocks.getMyRequestStatusSummary.mockResolvedValue({ data: { byHolder: { requestor: 0, participants: 0, analyst: 0, none: 0 } }, error: null });
  // 17.2-14: the peer figure reads 2; the contest points figure reads 0 unless a case says otherwise.
  mocks.countAnalystAssessments.mockImplementation(async (filters: { peer?: string }) => ({ data: filters.peer ? 2 : 0, error: null }));
  mocks.resolveE2eUiState.mockReturnValue(undefined);
  mocks.resolveE2eAnalystDashboardPartial.mockReturnValue(false);
});

describe('the analyst Home’s Peer approvals for you (17.1-16)', () => {
  it('reads the Risk assessments list’s total with peer=me and shows it last in Assigned to you, opening that list', async () => {
    await renderAnalystHome();

    expect(mocks.countAnalystAssessments).toHaveBeenCalledWith({ peer: 'me' });
    const rows = within(assignedToYou()).getAllByRole('link');
    const peer = rows[rows.length - 1];
    expect(peer).toHaveAttribute('href', '/app/review/assessments?peer=me');
    expect(peer).toHaveAccessibleName('Peer approvals for you: 2 Risk Assessments');
    expect(peer).toHaveTextContent('Peer approvals for you 2');
  });

  it('leaves the row out at zero, and keeps Assigned to you’s four rows (amendment 8)', async () => {
    mocks.countAnalystAssessments.mockResolvedValue({ data: 0, error: null });
    await renderAnalystHome();

    expect(within(assignedToYou()).queryByRole('link', { name: /^Peer approvals for you/ })).not.toBeInTheDocument();
    expect(within(assignedToYou()).getAllByRole('link')).toHaveLength(4);
  });

  it('names one assessment in the singular, with its count and its link', async () => {
    mocks.countAnalystAssessments.mockImplementation(async (filters: { peer?: string }) => ({ data: filters.peer ? 1 : 0, error: null }));
    await renderAnalystHome();

    const peer = within(assignedToYou()).getByRole('link', { name: 'Peer approvals for you: 1 Risk Assessment' });
    expect(peer).toHaveTextContent('Peer approvals for you 1');
    expect(peer).toHaveAttribute('href', '/app/review/assessments?peer=me');
    expect(within(assignedToYou()).getAllByRole('link')).toHaveLength(5);
  });

  it('leaves the row out when the read is refused, fails or throws, and keeps the rest of Assigned to you', async () => {
    for (const result of [
      () => mocks.countAnalystAssessments.mockResolvedValue({ data: null, error: { message: 'Forbidden', status: 403 } }),
      () => mocks.countAnalystAssessments.mockResolvedValue({ data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 503 } }),
      () => mocks.countAnalystAssessments.mockRejectedValue(new Error('network')),
    ]) {
      result();
      const view = await renderAnalystHome();
      expect(within(assignedToYou()).queryByRole('link', { name: /^Peer approvals for you/ })).not.toBeInTheDocument();
      expect(within(assignedToYou()).getByRole('link', { name: /^Needs your action/ })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('leaves the row out in the empty fixture, never showing the figure the read returned', async () => {
    mocks.resolveE2eUiState.mockReturnValue('empty');
    await renderAnalystHome({ __e2eState: 'empty' });

    expect(within(assignedToYou()).queryByRole('link', { name: /^Peer approvals for you/ })).not.toBeInTheDocument();
  });
});

/*
 * Phase 17.2 (17.2-14; D-16; X-10; 17.2-UI-SPEC §11 and pilot amendment 1; rulings 3 and 15): Assigned to you ends with
 * the assessments assigned to the viewer that hold an open contest point, the total of the list the row opens, and only
 * when it is above zero, as Peer approvals for you.
 */
describe('the analyst Home’s Assessments with open contest points (17.2-14)', () => {
  function contestFigure(result: { data: number | null; error: unknown } | Error) {
    mocks.countAnalystAssessments.mockImplementation(async (filters: { peer?: string }) => {
      if (filters.peer) return { data: 0, error: null };
      if (result instanceof Error) throw result;
      return result;
    });
  }

  it('reads the list’s total with assigned=me and contestPoints=open, and shows it last, opening that list', async () => {
    contestFigure({ data: 1, error: null });
    await renderAnalystHome();

    expect(mocks.countAnalystAssessments).toHaveBeenCalledWith({ assigned: 'me', contestPoints: 'open' });
    expect(mocks.countAnalystAssessments.mock.calls.filter(([filters]) => (filters as { contestPoints?: string }).contestPoints)).toHaveLength(1);
    const rows = within(assignedToYou()).getAllByRole('link');
    const contest = rows[rows.length - 1]!;
    expect(contest).toHaveAttribute('href', '/app/review/assessments?assigned=me&contestPoints=open');
    expect(contest).toHaveAccessibleName('Assessments with open contest points: 1 Risk Assessment');
    expect(contest).toHaveTextContent('Assessments with open contest points 1');
    expect(rows).toHaveLength(5);
  });

  /* 17.2-PLAN-CHECK ruling 43 (U-02's rule, 17.2-UI-SPEC Typography): the row's figure is set in tabular-nums. */
  it('sets its figure in tabular-nums', async () => {
    contestFigure({ data: 12, error: null });
    await renderAnalystHome();

    const contest = within(assignedToYou()).getByRole('link', { name: 'Assessments with open contest points: 12 Risk Assessments' });
    expect(within(contest).getByText('12', { exact: true })).toHaveClass('tabular-nums');
  });

  it('follows Peer approvals for you when both show', async () => {
    mocks.countAnalystAssessments.mockImplementation(async () => ({ data: 2, error: null }));
    await renderAnalystHome();
    const names = within(assignedToYou()).getAllByRole('link').map((link) => link.textContent);
    expect(names.slice(-2)).toEqual(['Peer approvals for you 2', 'Assessments with open contest points 2']);
  });

  it('leaves the row out at zero and keeps Assigned to you’s four rows (pilot amendment 1)', async () => {
    contestFigure({ data: 0, error: null });
    await renderAnalystHome();
    expect(within(assignedToYou()).queryByRole('link', { name: /^Assessments with open contest points/ })).toBeNull();
    expect(within(assignedToYou()).getAllByRole('link')).toHaveLength(4);
  });

  it('leaves the row out when the read is refused, fails or throws, and in the empty fixture', async () => {
    for (const result of [{ data: null, error: { message: 'Forbidden', status: 403 } }, { data: null, error: { message: 'Unavailable', status: 503 } }, new Error('network')]) {
      contestFigure(result);
      const view = await renderAnalystHome();
      expect(within(assignedToYou()).queryByRole('link', { name: /^Assessments with open contest points/ })).toBeNull();
      view.unmount();
    }
    contestFigure({ data: 3, error: null });
    mocks.resolveE2eUiState.mockReturnValue('empty');
    await renderAnalystHome({ e2eState: 'empty' });
    expect(within(assignedToYou()).queryByRole('link', { name: /^Assessments with open contest points/ })).toBeNull();
  });
});
