import '@testing-library/jest-dom/vitest';

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { UsagePanel, UsagePanelSkeleton } from './usage-panel';

/*
 * 20-21 Task 3 (D-24, D-29; 20-UI-SPEC §11.1; X-65): a reference record's Used in. Each non-zero figure opens the list
 * whose total equals it; released and under-assessment figures sit apart; a control's implementation counts stay plain
 * with their row headers linking instead.
 */
const ratings = { critical: 2, high: 0, moderate: 1, low: 0, notRated: 1 };
// Compared as text: jsdom's selector engine misreads some of these addresses inside an attribute selector.
const linkTo = (container: HTMLElement, href: string) => [...container.querySelectorAll('a')].find((link) => link.getAttribute('href') === href) ?? null;

describe('UsagePanel', () => {
  it('shows a system’s requests, its open risks by residual rating and the under-assessment row, each opening its list', () => {
    const { container } = render(<UsagePanel kind="information-systems" recordId="sys-1" usage={{ requests: 3, openRisksByResidualRating: ratings, underAssessment: 1 }} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Used in' });
    expect(heading).toHaveAttribute('id', 'used-in');

    const requests = linkTo(container, '/app/review/requests?queue=all&informationSystem=sys-1');
    expect(requests).toHaveTextContent('3 requests');
    expect(screen.getByText('Drafts aren’t counted.')).toBeInTheDocument();

    expect(linkTo(container, '/app/risks?state=open&stage=released&system=sys-1&residualRating=Critical')).toHaveTextContent(/2$/);
    expect(within(linkTo(container, '/app/risks?state=open&stage=released&system=sys-1&residualRating=Critical')!).getByLabelText('Severity: critical (4 of 4)')).toBeInTheDocument();
    expect(linkTo(container, '/app/risks?state=open&stage=released&system=sys-1&residualRating=Moderate')).toHaveTextContent(/1$/);
    expect(linkTo(container, '/app/risks?state=open&stage=released&system=sys-1&residualRating=none')).toHaveTextContent(/Not rated\s*1$/);
    // A zero figure is plain: no list to open (11 §8.1 rule 3).
    expect(linkTo(container, '/app/risks?state=open&stage=released&system=sys-1&residualRating=High')).toBeNull();
    expect(screen.getByText('Released Risks only.')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Under assessment: 1 open Risk not yet released' })).toHaveAttribute('href', '/app/risks?state=open&stage=under-assessment&system=sys-1');
  });

  it('opens an asset’s lists by its own parameters', () => {
    const { container } = render(<UsagePanel kind="information-assets" recordId="asset-1" usage={{ requests: 1, openRisksByResidualRating: ratings, underAssessment: 0 }} />);
    expect(linkTo(container, '/app/review/requests?queue=all&informationAsset=asset-1')).toHaveTextContent('1 request');
    expect(linkTo(container, '/app/risks?state=open&stage=released&asset=asset-1&residualRating=Critical')).not.toBeNull();
    expect(screen.getByText(/^Under assessment/).closest('a')).toBeNull();
  });

  it('shows a control’s implementations by status as plain figures with linking row headers, and the Risks holding it', () => {
    const { container } = render(<UsagePanel kind="controls" recordId="control-1" usage={{ controlImplementationsByStatus: { planned: 2, existing: 0, implemented: 5, retired: 1 }, openRisksHoldingControl: 4 }} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Mitigation controls by status' })).toBeInTheDocument();
    for (const [status, count] of [['Planned', 2], ['Existing', 0], ['Implemented', 5], ['Retired', 1]] as const) {
      const header = screen.getByRole('link', { name: `${status}: view the Risks with them` });
      expect(header).toHaveAttribute('href', `/app/risks?control=control-1&mitigationStatus=${status}&state=open`);
      const row = header.closest('[data-slot="usage-row"]') as HTMLElement;
      expect(within(row).getByText(String(count)).closest('a')).toBeNull();
    }
    expect(screen.getByRole('heading', { level: 3, name: 'Risks holding this control' })).toBeInTheDocument();
    expect(linkTo(container, '/app/risks?control=control-1&state=open')).toHaveTextContent('4 Risks');
  });

  it('opens a Risk Type’s open risks by rating through riskType', () => {
    const { container } = render(<UsagePanel kind="risk-types" recordId="type-1" usage={{ openRisksByResidualRating: ratings, underAssessment: 2 }} />);
    expect(linkTo(container, '/app/risks?state=open&stage=released&riskType=type-1&residualRating=Critical')).not.toBeNull();
    expect(screen.queryByText('Drafts aren’t counted.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Under assessment: 2 open Risks not yet released' })).toHaveAttribute('href', '/app/risks?state=open&stage=under-assessment&riskType=type-1');
  });

  it('says first use when nothing uses the record', () => {
    render(<UsagePanel kind="information-systems" recordId="sys-1" usage={{ requests: 0, openRisksByResidualRating: { critical: 0, high: 0, moderate: 0, low: 0, notRated: 0 }, underAssessment: 0 }} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Used in' })).toBeInTheDocument();
    expect(screen.getByText('No requests or risks yet')).toBeInTheDocument();
    expect(screen.getByText('This information system appears here once a request names it or a risk uses it.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says the read failed and tries again', () => {
    render(<UsagePanel kind="controls" recordId="control-1" usage={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load where this is used');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalled();
  });

  it('loads with a heading and four row skeletons', () => {
    const { container } = render(<UsagePanelSkeleton />);
    expect(screen.getByRole('heading', { level: 2, name: 'Used in' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(4);
  });

  /*
   * 22-30 (D-06; UI-D12; 22-UI-SPEC §4.1): the Admin reads usage as plain counts. The lists the figures would open are
   * the Security Analysts' work, so no row links and one caption says who opens them.
   */
  it('shows the Admin plain counts with no links and says Security Analysts open these lists', () => {
    const inventory = render(<UsagePanel kind="information-systems" plain recordId="sys-1" usage={{ requests: 3, openRisksByResidualRating: ratings, underAssessment: 1 }} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Used in' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('3 requests')).toBeInTheDocument();
    expect(screen.getByText('Under assessment')).toBeInTheDocument();
    expect(screen.getByText('Security Analysts open these lists.')).toBeInTheDocument();
    expect(inventory.container.querySelectorAll('[data-slot="usage-row"]').length).toBeGreaterThan(0);
    inventory.unmount();

    render(<UsagePanel kind="controls" plain recordId="control-1" usage={{ controlImplementationsByStatus: { planned: 2, existing: 0, implemented: 5, retired: 1 }, openRisksHoldingControl: 4 }} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Planned')).toBeInTheDocument();
    expect(screen.getByText('4 Risks')).toBeInTheDocument();
    expect(screen.getByText('Security Analysts open these lists.')).toBeInTheDocument();
  });

  it('keeps an analyst’s figures as links, with no caption', () => {
    render(<UsagePanel kind="risk-types" recordId="type-1" usage={{ openRisksByResidualRating: ratings, underAssessment: 2 }} />);
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
    expect(screen.queryByText('Security Analysts open these lists.')).not.toBeInTheDocument();
  });

  it('sets Used in on the heading role and its group titles on the body role (U20-03, U20-07; §Typography)', () => {
    render(<UsagePanel kind="controls" recordId="control-1" usage={{ controlImplementationsByStatus: { planned: 2, existing: 0, implemented: 5, retired: 1 }, openRisksHoldingControl: 4 }} />);
    // The heading role is 16px `heading-sm` at 600; a group title is 14px body at 500, never 14px at 600.
    expect(screen.getByRole('heading', { level: 2, name: 'Used in' })).toHaveClass('text-heading-sm');
    expect(screen.getByRole('heading', { level: 2, name: 'Used in' })).not.toHaveClass('text-heading-md');
    for (const title of screen.getAllByRole('heading', { level: 3 })) {
      expect(title).toHaveClass('text-sm', 'font-medium');
      expect(title).not.toHaveClass('font-semibold');
    }
    cleanup();
    render(<UsagePanelSkeleton />);
    expect(screen.getByRole('heading', { level: 2, name: 'Used in' })).toHaveClass('text-heading-sm');
  });
});
