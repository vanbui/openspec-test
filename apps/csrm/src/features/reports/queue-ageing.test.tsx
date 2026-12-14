import '@testing-library/jest-dom/vitest';

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { installTestResizeObserver, stubHorizontalGeometry, TestResizeObserver } from '@/test/layout-stubs';

import { QueueAgeing } from './queue-ageing';
import { queueAgeingViews } from './report-presentation';
import { cycleTimesReportFixture } from './test-fixtures';

/*
 * Phase 21 (21-08 Task 4; D-12, D-18, D-27; UI-D12; 21-UI-SPEC §8): queue ageing for the team and for the viewer. Both
 * tables are computed on the server; `Show` switches between them with no request. Every non-zero cell opens the
 * review queue filtered by its stage and band (and `assignee=me` for Yours); zeros and Total are plain.
 */

const views = queueAgeingViews(cycleTimesReportFixture().queueAgeing, { division: 'Retail Banking' });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the queue ageing widget', () => {
  it('shows the team’s table first, by stage and band, with each non-zero cell opening the queue', () => {
    render(<QueueAgeing history={null} showControl team={views.team} yours={views.yours} />);

    expect(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Team' })).toBeChecked();
    const table = screen.getByRole('table', { name: 'Open requests by working days in their current stage' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Stage', '0 to 2 days', '3 to 5 days', '6 to 10 days', 'Over 10 working days', 'Not recorded', 'Total']);
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Intake', 'Drafting', 'Not recorded']);
    const cell = within(table).getByRole('link', { name: '3 open requests in Intake, 0 to 2 days' });
    expect(cell).toHaveTextContent('3');
    expect(cell).toHaveAttribute('href', '/app/review/requests?queue=open&stage=intake&ageBand=0-2&division=Retail+Banking');
    // The requests whose stage began before the history: the band alone, as the queue lists them.
    expect(within(table).getByRole('link', { name: '2 open requests not recorded' })).toHaveAttribute('href', '/app/review/requests?queue=open&ageBand=not-recorded&division=Retail+Banking');
    // Zeros and Total are plain.
    const intake = within(table).getByRole('rowheader', { name: 'Intake' }).closest('tr') as HTMLElement;
    expect(within(intake).getAllByRole('link')).toHaveLength(2);
    expect(intake).toHaveTextContent(/4$/);
  });

  it('switches to Yours without a request, keeping focus on the segment', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<QueueAgeing history={null} showControl team={views.team} yours={views.yours} />);

    const yours = within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Yours' });
    await user.click(yours);

    expect(yours).toBeChecked();
    expect(yours).toHaveFocus();
    const table = screen.getByRole('table', { name: 'Open requests by working days in their current stage' });
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Drafting']);
    expect(within(table).getByRole('link', { name: '1 open request in Drafting, 3 to 5 days, assigned to you' }))
      .toHaveAttribute('href', '/app/review/requests?queue=open&stage=drafting&ageBand=3-5&assignee=me&division=Retail+Banking');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('draws one card per stage below the widget’s table size, its bands as links joined by the middle dot', () => {
    render(<QueueAgeing history={null} showControl={false} team={views.team} yours={views.yours} />);

    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    const cards = screen.getByRole('list', { name: 'Open requests by working days in their current stage' });
    const drafting = within(cards).getAllByRole('listitem')[1] as HTMLElement;
    expect(drafting).toHaveTextContent('Drafting');
    expect(drafting).toHaveTextContent('3 to 5 days: 2 · Over 10 working days: 2');
    expect(within(drafting).getByRole('link', { name: '2 open requests in Drafting, Over 10 working days' })).toHaveAttribute('href', '/app/review/requests?queue=open&stage=drafting&ageBand=over-10&division=Retail+Banking');
  });

  it('draws the served Not recorded count, not the total less its rows (22-23; LW-06)', () => {
    const bands = { '0-2': 0, '3-5': 0, '6-10': 0, 'over-10': 0, 'not-recorded': 0 };
    const gap = queueAgeingViews({
      team: { rows: [{ stage: 'intake', bands: { ...bands, '0-2': 2 }, total: 2 }], total: 5, notRecorded: 1 },
      yours: { rows: [], total: 0, notRecorded: 0 },
    });
    render(<QueueAgeing history={null} showControl team={gap.team} yours={gap.yours} />);

    const table = screen.getByRole('table', { name: 'Open requests by working days in their current stage' });
    expect(within(table).getByRole('link', { name: '1 open request not recorded' })).toHaveAttribute('href', '/app/review/requests?queue=open&ageBand=not-recorded');
    expect(within(table).queryByRole('link', { name: '3 open requests not recorded' })).not.toBeInTheDocument();
  });

  it('says there are no open requests when the table is empty, and states the history line when given', () => {
    const empty = queueAgeingViews({ team: { rows: [], total: 0, notRecorded: 0 }, yours: { rows: [], total: 0, notRecorded: 0 } });
    render(<QueueAgeing history="Stage history recorded from 1 July 2026." showControl team={empty.team} yours={empty.yours} />);

    expect(screen.getByRole('heading', { name: 'No open requests' })).toBeInTheDocument();
    expect(screen.getByText('Submitted requests appear here by stage.')).toBeInTheDocument();
    expect(screen.getByText('Stage history recorded from 1 July 2026.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  /* 21-UI-REVIEW UI-2: the empty state's heading follows the surrounding outline; h3 stays the default for Home and Cycle times. */
  it('heads its empty state at h3 by default and at the level its surroundings give', () => {
    const empty = queueAgeingViews({ team: { rows: [], total: 0, notRecorded: 0 }, yours: { rows: [], total: 0, notRecorded: 0 } });
    const { unmount } = render(<QueueAgeing history={null} showControl={false} team={empty.team} yours={empty.yours} />);
    expect(screen.getByRole('heading', { level: 3, name: 'No open requests' })).toBeInTheDocument();
    unmount();

    render(<QueueAgeing emptyHeadingLevel="h5" history={null} showControl={false} team={empty.team} yours={empty.yours} />);
    expect(screen.getByRole('heading', { level: 5, name: 'No open requests' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  /* 21-UI-REVIEW (Pillar 6; WCAG 1.4.10): the seven-column table scrolls inside a region named after its caption. */
  it('scrolls the table inside a region named after its caption while it cannot fit', () => {
    installTestResizeObserver();
    render(<QueueAgeing history={null} showControl={false} team={views.team} yours={views.yours} />);

    const table = screen.getByRole('table', { name: 'Open requests by working days in their current stage' });
    const scroller = table.closest('[data-overflow]') as HTMLElement | null;
    expect(scroller).not.toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
    stubHorizontalGeometry(scroller!, { scrollWidth: 640, clientWidth: 480 });
    act(() => TestResizeObserver.notifyAll());
    expect(screen.getByRole('region', { name: 'Open requests by working days in their current stage, scrolls horizontally' })).toBe(scroller);
  });

  it('is a small client island that imports no value from zod or the report schema (form 15; R-08-34)', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/reports/queue-ageing.tsx'), 'utf8');
    expect(source.split('\n')[0]).toBe("'use client';");
    expect(source).not.toMatch(/^import [^t].*from '(zod|@\/features\/reports\/report-schema|\.\/report-schema)'/m);
    expect(source).not.toMatch(/from '(zod|server-only)'/);
  });
});
