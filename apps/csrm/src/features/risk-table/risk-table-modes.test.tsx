import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { RiskTable } from './risk-table';
import { RiskTableBanner } from './risk-table-banner';
import { riskTableColumns } from './risk-table-columns';
import { STANDARD_VIEW_ID, stateFromAddress, viewFromSearchParams, withRoundDefaults } from './risk-table-view';

/*
 * 18-18 (18-UI-SPEC §7.1; D-05): the table's read-only modes come only from the server's riskTableMode. Each reason shows
 * one banner, its earlier line and the second line; read-only drops the edit controls and keeps only `Clear selection` in
 * the bar; while a round is open the Decision column is a default column.
 */

vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }) }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

const SECOND_LINE = 'You can still select, copy and export the risks.';
const roundHref = '/app/review/assessments/a1#acceptance-round';

describe('the read-only banner (§7.1)', () => {
  const cases = [
    ['ASSESSMENT_NOT_MUTABLE', null, 'ASM-2026-0001 is released, so its risks are read-only.'],
    ['RESPONSE_ROUND_OPEN', 1, 'Editing is paused while round 1 is open. Close the round to edit, decide responses or ask the AI.'],
    ['ACCEPTANCE_ROUND_OPEN', 2, 'Editing is paused while acceptance round 2 is open. Recall the round to edit.'],
    ['ACTOR_IS_RISK_OWNER', null, 'You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.'],
    ['ACTOR_IS_EXECUTIVE_APPROVER', null, 'You’re an executive approver on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.'],
  ] as const;

  for (const [reason, roundNumber, line] of cases) {
    it(`reads ${reason}'s line, then the second line`, () => {
      render(<RiskTableBanner assessmentNumber="ASM-2026-0001" mode={{ editable: false, reason, roundNumber }} roundHref={roundHref} />);
      const banner = screen.getByRole('status');
      expect(within(banner).getByText(line)).toBeInTheDocument();
      expect(within(banner).getByText(SECOND_LINE)).toBeInTheDocument();
      if (reason === 'ACCEPTANCE_ROUND_OPEN') expect(within(banner).getByRole('link', { name: 'Go to round 2' })).toHaveAttribute('href', roundHref);
      else expect(within(banner).queryByRole('link')).not.toBeInTheDocument();
    });
  }

  it('shows nothing while the table is editable', () => {
    const { container } = render(<RiskTableBanner assessmentNumber="ASM-2026-0001" mode={{ editable: true, reason: null, roundNumber: null }} roundHref={roundHref} />);
    expect(container).toBeEmptyDOMElement();
  });
});

function analystRisk(index: number): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`,
    riskNumber: `RSK-000${index}`,
    riskStatement: `Statement ${index}`,
    withdrawal: null,
  } as unknown as AnalystRiskDetail;
}

describe('the read-only table (§7.1)', () => {
  it('drops Add row and More risk actions, and its bar keeps only Clear selection for a selected range', async () => {
    const user = userEvent.setup();
    const rows = [analystRisk(1), analystRisk(2), analystRisk(3)];
    render(
      <RiskTable
        assessment={{ documentId: 'a1', assessmentNumber: 'ASM-2026-0001' }}
        columns={riskTableColumns({ actor: 'analyst', released: true })}
        densityUserId="risk-table-modes"
        mode={{ editable: false, reason: null }}
        rows={rows}
      />,
    );
    const grid = screen.getByRole('grid', { name: 'Risks' });
    expect(grid).toHaveAttribute('aria-readonly', 'true');
    expect(screen.queryByRole('button', { name: 'Add row' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More risk actions' })).not.toBeInTheDocument();

    // A statement cell: the Risk number opens the detail sheet (§6).
    await user.click(within(grid).getAllByRole('gridcell')[1]!);
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    const clear = await screen.findByRole('button', { name: 'Clear selection' });
    const bar = clear.closest('[data-slot="unsaved-changes-selection"]') as HTMLElement;
    expect(within(bar).getAllByRole('button').map((button) => button.textContent)).toEqual(['Clear selection']);
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    await user.click(clear);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument());

    await user.click(within(grid).getAllByRole('gridcell')[1]!);
    await user.keyboard('{Delete}');
    expect(document.querySelector('[data-slot="risk-table-announcer"]')).toHaveTextContent('These risks are read-only, so nothing changed.');
  });
});

describe('the Decision column while a round is open (§7.1)', () => {
  const offered = riskTableColumns({ actor: 'analyst', released: false }).map((column) => column.key);
  const opened = () => stateFromAddress(viewFromSearchParams(new URLSearchParams(), offered), [], offered);

  it('joins the Standard view’s default columns while a round is open, and Reset keeps it', () => {
    const view = withRoundDefaults(opened(), true);
    expect(view.base.id).toBe(STANDARD_VIEW_ID);
    expect(view.base.definition.columns.map((column) => column.key)).toContain('decision');
    expect(view.state.definition.columns.map((column) => column.key)).toContain('decision');
  });

  it('stays out of the default columns with no round open', () => {
    const view = withRoundDefaults(opened(), false);
    expect(view.base.definition.columns.map((column) => column.key)).not.toContain('decision');
    expect(view).toEqual(opened());
  });
});
