import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { decisionRow, highAuthority, moderateAuthority } from '@/test/participant-decision-fixtures';

import { DecisionRecord } from './decision-record';

/*
 * Phase 17.1 UI review, Top fix 1 (17.1-UI-SPEC §13 "Trail", the Copywriting contract's empty states): in an open round a
 * risk with no decision yet and no rows shows the trail's empty state, `No decision recorded yet`, with no action. Once
 * a row exists the trail lists it instead, and a released record without a current decision still renders nothing.
 */

const EMPTY_TRAIL = 'No decision recorded yet';

describe('the in-round decision trail’s empty state (§13)', () => {
  it('says no decision is recorded yet while the risk has no rows, and offers no action', () => {
    render(<DecisionRecord block={{ authority: moderateAuthority, decisions: [] }} variant="in-round" />);
    const group = screen.getByRole('region', { name: 'Decision' });
    expect(within(group).getByRole('heading', { level: 4, name: 'Decision' })).toBeInTheDocument();
    expect(within(group).getByText(EMPTY_TRAIL)).toBeInTheDocument();
    expect(within(group).queryByRole('button')).not.toBeInTheDocument();
    expect(within(group).queryByRole('link')).not.toBeInTheDocument();
    expect(within(group).queryByRole('list')).not.toBeInTheDocument();
  });

  it('keeps the state badge and the waits-on line around the empty state', () => {
    render(<DecisionRecord block={{ authority: moderateAuthority, decisions: [] }} status={<span>Awaiting risk owner</span>} variant="in-round" waitsOn={<p>Waits on Riley Chen</p>} />);
    const group = screen.getByRole('region', { name: 'Decision' });
    expect(within(group).getByText('Awaiting risk owner')).toBeInTheDocument();
    expect(within(group).getByText('Waits on Riley Chen')).toBeInTheDocument();
    expect(within(group).getByText(EMPTY_TRAIL)).toBeInTheDocument();
  });

  it('lists the rows instead once one exists, though no decision is current yet', () => {
    const awaitingApproval = decisionRow({ authority: 'risk-owner-with-executive-approval', residualRating: 'High' });
    render(<DecisionRecord block={{ authority: highAuthority, decisions: [awaitingApproval] }} variant="in-round" />);
    const group = screen.getByRole('region', { name: 'Decision' });
    expect(within(group).getByRole('list')).toBeInTheDocument();
    expect(within(group).getByText('Decided: Accept')).toBeInTheDocument();
    expect(within(group).queryByText(EMPTY_TRAIL)).not.toBeInTheDocument();
  });

  it('shows the current decision, not the empty state, once one stands', () => {
    render(<DecisionRecord block={{ authority: moderateAuthority, decisions: [decisionRow()] }} variant="in-round" />);
    expect(screen.getByRole('region', { name: 'Decision' })).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TRAIL)).not.toBeInTheDocument();
  });

  it('renders nothing for a released record without a current decision', () => {
    const { container } = render(<DecisionRecord block={{ authority: moderateAuthority, decisions: [] }} variant="released" />);
    expect(container).toBeEmptyDOMElement();
  });
});
