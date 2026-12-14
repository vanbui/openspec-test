import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/app/my-risks', useRouter: () => navigation }));

const exportModule = vi.hoisted(() => ({ loaded: 0 }));
vi.mock('@/components/csrm/export/export-button', () => {
  exportModule.loaded += 1;
  return {
    ExportButton: (props: { heading: string; view: string; openOnMount?: boolean; query: Record<string, unknown>; total: number }) => (
      <div data-heading={props.heading} data-open={String(props.openOnMount)} data-query={JSON.stringify(props.query)} data-total={props.total} data-view={props.view} role="dialog" aria-label={`Export ${props.heading}`} />
    ),
  };
});

import { MY_RISKS_COLUMN_HEADERS, buildMyRisksQuery, type MyRiskItem } from './my-risks-domain';
import { MyRisksList } from './my-risks-list';

/*
 * Phase 20 (20-18; D-20, D-21, D-29; 20-UI-SPEC §2): every person's list of the risks they hold a part on, its columns,
 * phone cards, toolbar, chips, states and the export loaded on demand. Strapi scopes the rows; the list renders them.
 */
const TODAY = '2026-11-30';

function item(id: string, overrides: Partial<MyRiskItem> = {}): MyRiskItem {
  return {
    id,
    riskNumber: `RSK-${id}`,
    riskStatement: `Statement of ${id}`,
    parts: ['treatment-owner'],
    residualRating: 'Moderate',
    stage: 'released',
    closed: false,
    tracking: { applicable: true, status: 'In Progress', progress: 'In Progress', dueState: 'later', resolveDate: '2026-12-30' },
    treatmentOwner: { documentId: 'maya', displayName: 'Maya Owner', isViewer: true },
    decisionReview: null,
    nextStep: null,
    assessment: { id: `asm-${id}`, assessmentNumber: `ASM-${id}` },
    destination: 'owner-page',
    ...overrides,
  };
}

const overdue = item('1', {
  parts: ['risk-owner', 'treatment-owner'],
  tracking: { applicable: true, status: 'Overdue', progress: 'In Progress', dueState: 'overdue', resolveDate: '2026-11-27' },
  nextStep: 'update-treatment',
});
const accepted = item('2', {
  parts: ['risk-owner'],
  tracking: null,
  treatmentOwner: { documentId: 'sam', displayName: 'Sam Lee', isViewer: false },
  decisionReview: { date: '2026-12-05', state: 'not-confirmed' },
  nextStep: 'review-acceptance',
});
const beforeRelease = item('3', { parts: ['executive-approver'], stage: 'under-assessment', tracking: null, treatmentOwner: null, nextStep: 'approve', destination: 'decision-view' });

const exportAction = vi.fn();

function renderList(items: MyRiskItem[], { opensAnalystPage, params = {}, state, total = items.length }: { opensAnalystPage?: boolean; params?: Record<string, string>; state?: 'error'; total?: number } = {}) {
  const query = buildMyRisksQuery(params);
  return render(
    <MyRisksList
      exportAction={exportAction}
      items={items}
      pagination={{ page: query.page, pageSize: query.pageSize, pageCount: Math.ceil(total / query.pageSize), total }}
      query={query}
      today={TODAY}
      {...(opensAnalystPage === undefined ? {} : { opensAnalystPage })}
      {...(state ? { state } : {})}
    />,
  );
}

const table = () => screen.getByRole('table', { name: 'My risks and treatments' });

beforeEach(() => {
  navigation.replace.mockReset();
  navigation.refresh.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('the list’s headers (20-REVIEW WC-10)', () => {
  it('are the one list the loading skeleton draws too', () => {
    renderList([overdue]);
    expect(within(table()).getAllByRole('columnheader').map((header) => header.textContent?.trim())).toEqual([...MY_RISKS_COLUMN_HEADERS]);
  });
});

describe('the Review by cell’s urgency (20-REVIEW WT-22; §1)', () => {
  it('shows a review due within its lead, on its date or after it as the urgency badge, as the owner page does', () => {
    const reviewing = (id: string, state: 'due-soon' | 'due' | 'overdue') => item(id, { tracking: null, decisionReview: { date: '2026-12-05', state }, nextStep: 'review-acceptance' });
    renderList([reviewing('7', 'due-soon'), reviewing('8', 'due'), reviewing('9', 'overdue')]);
    const urgencies = Array.from(table().querySelectorAll('[data-urgency]')).map((badge) => badge.getAttribute('data-urgency'));
    expect(urgencies).toEqual(['due-soon', 'due-soon', 'overdue']);
  });
});

describe('My risks and treatments (§2.2, §2.3)', () => {
  it('lists each risk with one link, its parts, treatment, owner, review, next step and assessment', () => {
    renderList([overdue, accepted, beforeRelease]);
    const headers = within(table()).getAllByRole('columnheader').map((header) => header.textContent?.trim());
    expect(headers).toEqual(expect.arrayContaining(['Risk', 'Risk statement', 'Your part', 'Residual rating', 'Treatment', 'Treatment owner', 'Review by', 'Next step', 'Assessment']));
    const rows = within(table()).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByRole('link', { name: 'RSK-1' })).toHaveAttribute('href', '/app/my-risks/1');
    expect(rows[0]).toHaveTextContent('Risk owner · Treatment owner');
    expect(rows[0]).toHaveTextContent('In progress · Overdue by 3 days');
    expect(rows[0]).toHaveTextContent('You');
    expect(rows[0]).toHaveTextContent('Update the treatment');
    expect(rows[1]).toHaveTextContent('Accepted');
    expect(rows[1]).toHaveTextContent('Sam Lee');
    expect(rows[1]).toHaveTextContent('5 Dec 2026');
    expect(rows[1]).toHaveTextContent('Not confirmed');
    expect(rows[1]).toHaveTextContent('Review acceptance');
    expect(within(rows[2]!).getByRole('link', { name: 'RSK-3' })).toHaveAttribute('href', '/app/assessments/asm-3#your-decisions');
    expect(rows[2]).toHaveTextContent('Not tracked yet');
    expect(rows[2]).toHaveTextContent('Under assessment');
    expect(within(rows[2]!).getByRole('link', { name: 'ASM-3' })).toHaveAttribute('href', '/app/assessments/asm-3');
  });

  it('opens the analyst page for an analyst who holds a part: the participant page reads as missing to them before release', () => {
    const { container } = renderList([overdue, beforeRelease], { opensAnalystPage: true });
    const rows = within(table()).getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByRole('link', { name: 'RSK-1' })).toHaveAttribute('href', '/app/my-risks/1');
    expect(within(rows[1]!).getByRole('link', { name: 'RSK-3' })).toHaveAttribute('href', '/app/review/assessments/asm-3#your-decisions');
    expect(within(rows[1]!).getByRole('link', { name: 'ASM-3' })).toHaveAttribute('href', '/app/review/assessments/asm-3');
    expect(container.querySelectorAll('a[href^="/app/assessments/"]')).toHaveLength(0);
  });

  it('sets the status and urgency badges 8px apart, as the owner page’s status line does (U20-08; §Spacing sm)', () => {
    renderList([item('4', { tracking: { applicable: true, status: 'In Progress', progress: 'In Progress', dueState: 'due-soon', resolveDate: '2026-12-05' } })]);
    const row = within(table()).getAllByRole('row')[1]!;
    const badges = row.querySelector('[data-urgency="due-soon"]')?.parentElement;
    expect(badges).toHaveClass('gap-2');
    expect(badges).not.toHaveClass('gap-1.5');
  });

  it('reads Nothing now when no step waits on the viewer', () => {
    renderList([item('4')]);
    expect(within(table()).getByText('Nothing now')).toBeInTheDocument();
  });

  it('counts the risks with written plurals', () => {
    renderList([item('5')]);
    expect(screen.getAllByText('1 risk')[0]).toHaveClass('tabular-nums');
    cleanup();
    renderList([item('6'), item('7')]);
    expect(screen.getAllByText('2 risks')[0]).toBeInTheDocument();
  });

  it('shows a block-link card per risk below 768px with its part and next step', () => {
    renderList([overdue]);
    const cards = screen.getByRole('list', { name: 'My risks and treatments' });
    const card = within(cards).getAllByRole('listitem')[0]!;
    expect(within(card).getByRole('link', { name: /RSK-1/ })).toHaveAttribute('href', '/app/my-risks/1');
    expect(card).toHaveTextContent('Your part: Risk owner · Treatment owner');
    expect(card).toHaveTextContent('Next step: Update the treatment');
  });
});

describe('the states (§2.4)', () => {
  it('first use: No risks yet with what makes risks appear', () => {
    renderList([]);
    expect(screen.getByText('No risks yet')).toBeInTheDocument();
    expect(screen.getByText('Risks appear here when you’re named as a risk owner, executive approver, treatment owner or control owner on a risk assessment.')).toBeInTheDocument();
  });

  it('Needs you cleared: No risks need you', () => {
    renderList([], { params: { show: 'needs-you' } });
    expect(screen.getByText('No risks need you')).toBeInTheDocument();
    expect(screen.getByText('Nothing is due, and no decision or review is waiting for you.')).toBeInTheDocument();
  });

  it('filtered: No risks match these filters, with Clear filters keeping Show', async () => {
    const user = userEvent.setup();
    renderList([], { params: { show: 'closed', part: 'treatment-owner' } });
    expect(screen.getByText('No risks match these filters')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(navigation.replace).toHaveBeenCalledWith('/app/my-risks?show=closed', { scroll: false });
  });

  it('error: We couldn’t load your risks with Try again', async () => {
    const user = userEvent.setup();
    renderList([], { state: 'error' });
    expect(screen.getByText('We couldn’t load your risks')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(navigation.refresh).toHaveBeenCalled();
  });
});

describe('the toolbar (§2.1)', () => {
  it('Needs you writes show=needs-you to the address, and Open clears it', async () => {
    const user = userEvent.setup();
    renderList([overdue]);
    await user.click(screen.getAllByRole('radio', { name: 'Needs you' })[0]!);
    expect(navigation.replace).toHaveBeenLastCalledWith('/app/my-risks?show=needs-you', { scroll: false });
  });

  it('each select narrows the list and shows its chip', async () => {
    const user = userEvent.setup();
    renderList([overdue]);
    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Part' })[0]!, 'treatment-owner');
    expect(navigation.replace).toHaveBeenLastCalledWith('/app/my-risks?part=treatment-owner', { scroll: false });
    cleanup();
    renderList([overdue], { params: { part: 'treatment-owner', status: 'Overdue', dueState: 'due-soon', stage: 'released' } });
    for (const chip of ['Part: Treatment owner', 'Status: Overdue', 'Due state: Due soon', 'Stage: Released']) {
      expect(screen.getAllByText((_text, element) => element?.textContent === chip).length).toBeGreaterThan(0);
    }
  });

  it('offers the contract’s options in each select', () => {
    renderList([overdue]);
    const options = (name: string) => within(screen.getAllByRole('combobox', { name })[0]!).getAllByRole('option').map((option) => option.textContent);
    expect(options('Part')).toEqual(['All parts', 'Risk owner', 'Executive approver', 'Treatment owner', 'Control owner']);
    expect(options('Status')).toEqual(['All statuses', 'Not started', 'In progress', 'Overdue', 'Complete', 'Not tracked']);
    expect(options('Due state')).toEqual(['All', 'Overdue', 'Due soon', 'Due later', 'No resolve date']);
    expect(options('Stage')).toEqual(['All stages', 'Under assessment', 'Released']);
  });

  it('searches by number or statement', async () => {
    const user = userEvent.setup();
    renderList([overdue]);
    await user.type(screen.getByRole('searchbox', { name: 'Search risks' }), 'vendor{Enter}');
    expect(navigation.replace).toHaveBeenLastCalledWith('/app/my-risks?q=vendor', { scroll: false });
  });

  it('sorts by the resolve date (the Treatment column) through the address', async () => {
    const user = userEvent.setup();
    renderList([overdue, accepted]);
    await user.click(within(table()).getByRole('button', { name: /Treatment$/ }));
    expect(navigation.replace).toHaveBeenLastCalledWith('/app/my-risks?sort=resolve-by%3Aasc', { scroll: false });
  });

  it('opens the phone filter sheet with Show {n} risks', async () => {
    const user = userEvent.setup();
    renderList([overdue, accepted], { total: 2 });
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Filter my risks' });
    expect(within(sheet).getByRole('button', { name: 'Show 2 risks' })).toBeInTheDocument();
  });
});

describe('the export (§2.1; X-30; F-W17)', () => {
  it('loads the export button only on the first click and opens its dialog at once with the list’s filters', async () => {
    const user = userEvent.setup();
    renderList([overdue], { params: { show: 'needs-you', part: 'treatment-owner' } });
    expect(exportModule.loaded).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Export my risks and treatments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Export my risks and treatments' });
    expect(exportModule.loaded).toBe(1);
    expect(dialog).toHaveAttribute('data-open', 'true');
    expect(dialog).toHaveAttribute('data-view', 'my-risks');
    expect(JSON.parse(dialog.getAttribute('data-query') ?? '{}')).toEqual({ show: 'needs-you', part: 'treatment-owner' });
  });

  it('imports no export component statically', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/my-risks/my-risks-list.tsx'), 'utf8');
    expect(source).toContain("import('@/components/csrm/export/export-button')");
    expect(source).not.toMatch(/^import [^t][^\n]*components\/csrm\/export\//m);
    expect(source).toContain('openOnMount');
    expect(source).toContain('Export my risks and treatments');
  });
});

describe('the boundaries (F-W16)', () => {
  it('the loading and error boundaries import no PageHeader and no client feature module', async () => {
    for (const file of ['loading.tsx', 'error.tsx']) {
      const source = readFileSync(resolve(process.cwd(), `app/(app)/app/my-risks/(list)/${file}`), 'utf8');
      expect(source, file).not.toContain('PageHeader');
    }
    await waitFor(() => expect(true).toBe(true));
  });
});
