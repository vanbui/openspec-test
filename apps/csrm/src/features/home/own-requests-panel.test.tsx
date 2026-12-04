import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/app',
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { OwnRequestsPanel } from './own-requests-panel';

/*
 * The analyst Home's Your own work (D-18 item 7, UI-SPEC §5.3): the requests an analyst raised as a Requestor,
 * counted by who holds them from the status summary's byHolder, each count a whole-row link to My requests filtered
 * by that holder, so the list's total equals the figure (D-35).
 */

function panel(): HTMLElement {
  return screen.getByRole('region', { name: 'Your own work' });
}

describe('OwnRequestsPanel', () => {
  it('keeps the own-request links while omitting New request when creation is unavailable', () => {
    render(<OwnRequestsPanel canCreate={false} state={{ status: 'ready', data: { requestor: 1, participants: 0, analyst: 2, none: 0 } }} />);
    expect(within(panel()).getByRole('link', { name: 'View My requests' })).toHaveAttribute('href', '/app/requests');
    expect(within(panel()).queryByRole('link', { name: 'New request' })).not.toBeInTheDocument();
  });

  it('counts the analyst’s own requests by holder, each row one link to My requests filtered by that holder', () => {
    render(<OwnRequestsPanel state={{ status: 'ready', data: { requestor: 1, participants: 3, analyst: 2, none: 0 } }} />);

    expect(within(panel()).getByText('Requests you raised yourself, as a Requestor.')).toBeInTheDocument();
    const rows = within(within(panel()).getByRole('list')).getAllByRole('link');
    // Phase 17 D-08 (17-UI-SPEC §14.2): With other participants, between Needs your action and With the Security Analyst.
    expect(rows.map((row) => [row.getAttribute('aria-label'), row.getAttribute('href')])).toEqual([
      ['Needs your action: 1 request', '/app/requests?holder=requestor'],
      ['With other participants: 3 requests', '/app/requests?holder=participants'],
      ['With the Security Analyst: 2 requests', '/app/requests?holder=analyst'],
    ]);
    // The visible label and count begin the name (SC 2.5.3), and the chevron is the at-rest cue.
    expect(rows[0]).toHaveTextContent('Needs your action 1');
    expect(rows[1]).toHaveTextContent('With other participants 3');
    expect(rows[2]).toHaveTextContent('With the Security Analyst 2');
    for (const row of rows) expect(row.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('renders a zero row, because a zero is data', () => {
    render(<OwnRequestsPanel state={{ status: 'ready', data: { requestor: 0, participants: 0, analyst: 0, none: 3 } }} />);

    const rows = within(within(panel()).getByRole('list')).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual(['Needs your action: 0 requests', 'With other participants: 0 requests', 'With the Security Analyst: 0 requests']);
  });

  it('ends with View My requests and New request', () => {
    render(<OwnRequestsPanel state={{ status: 'ready', data: { requestor: 1, participants: 0, analyst: 2, none: 0 } }} />);

    const footer = panel().querySelector<HTMLElement>('[data-slot="dashboard-widget-footer"]');
    expect(footer).not.toBeNull();
    expect(within(footer!).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['View My requests', '/app/requests'],
      ['New request', '/app/requests/new'],
    ]);
  });

  it('fails on its own with a compact error and Try again, with no figure or link', () => {
    render(<OwnRequestsPanel state={{ status: 'unavailable' }} />);

    expect(within(panel()).getByRole('alert')).toHaveTextContent('We couldn’t load your own requests');
    expect(within(panel()).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(panel()).queryByRole('link')).toBeNull();
  });
});

/* Phase 20 (20-19; 20-UI-SPEC §9.3): Your own work adds the treatments and reviews that need the analyst. */
describe('OwnRequestsPanel: My risks and treatments', () => {
  const ready = { status: 'ready' as const, data: { requestor: 1, participants: 0, analyst: 2, none: 0 } };
  it('adds the row with its count, opening the needs-you list, named for what it counts', () => {
    render(<OwnRequestsPanel myRisksNeedingYou={1} state={ready} />);
    expect(screen.getByRole('link', { name: 'My risks and treatments: 1 risk needs you' })).toHaveAttribute('href', '/app/my-risks?show=needs-you');
  });
  it('leaves the row out when the count did not load', () => {
    render(<OwnRequestsPanel myRisksNeedingYou={null} state={ready} />);
    expect(screen.queryByRole('link', { name: /My risks and treatments/ })).toBeNull();
  });
});

/* Phase 20 review WA-16: the requests read fails on its own, so the risks row, read apart, still shows under the error. */
describe('OwnRequestsPanel: a failed requests read (WA-16)', () => {
  it('keeps My risks and treatments under the requests’ error', () => {
    render(<OwnRequestsPanel myRisksNeedingYou={2} state={{ status: 'unavailable' }} />);

    expect(within(panel()).getByRole('alert')).toHaveTextContent('We couldn’t load your own requests');
    const links = within(panel()).getAllByRole('link');
    expect(links.map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')])).toEqual([
      ['My risks and treatments: 2 risks need you', '/app/my-risks?show=needs-you'],
    ]);
  });
});
