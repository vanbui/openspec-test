import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ reviewDecisionAction: vi.fn(), successToast: vi.fn(), refresh: vi.fn() }));
vi.mock('./treatment-actions', () => ({ reviewDecisionAction: mocks.reviewDecisionAction }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);

import { TimeZoneProvider } from '@/components/csrm/local-time';

import { DecisionReview } from './decision-review';

/* Phase 20 (20-17; D-17; G-14; X-64; 20-UI-SPEC §5, §15 Y3). */
const TODAY = '2026-11-30';
const base = {
  riskId: 'risk-1', riskNumber: 'RSK-2026-001', rating: 'Moderate', reviewerPart: 'risk-owner' as const, reviewerName: 'Maya Requestor',
  viewerParts: ['risk-owner'], exception: false, canReview: true, today: TODAY,
  review: { date: '2026-12-03', state: 'due-soon' as const, opensOn: '2026-11-26', intervalMonths: 12 },
};

afterEach(() => {
  cleanup();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('the decision review', () => {
  it('shows its reviewer the open line, the form, and the confirmation before submitting', async () => {
    mocks.reviewDecisionAction.mockResolvedValue({ ok: true, nextReviewDate: '2027-11-30' });
    render(<DecisionReview {...base} />);
    expect(screen.getByText('You review this Moderate risk as its risk owner. Confirming renews the acceptance for 12 months.')).toBeTruthy();
    expect(screen.getByText('Review by 3 Dec 2026')).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Review acceptance' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review acceptance' }));
    expect(screen.getByText('Write why the acceptance still stands.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Why the acceptance still stands'), { target: { value: 'Still within appetite.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review acceptance' }));
    expect(await screen.findByText('Confirm the acceptance of RSK-2026-001?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm acceptance' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledWith('Acceptance of RSK-2026-001 confirmed. Next review by 30 Nov 2027.'));
    expect(mocks.reviewDecisionAction).toHaveBeenCalledWith({ riskId: 'risk-1', outcome: 'confirmed', rationale: 'Still within appetite.', base: { reviewDate: '2026-12-03' } });
  });

  it('asks before stopping the acceptance', async () => {
    render(<DecisionReview {...base} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Don’t confirm' }));
    fireEvent.change(screen.getByLabelText('Why it no longer stands'), { target: { value: 'The control was retired.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review acceptance' }));
    expect(await screen.findByText('Stop accepting RSK-2026-001?')).toBeTruthy();
  });

  it('before it opens, tells the reviewer when, with no form', () => {
    render(<DecisionReview {...base} review={{ ...base.review, state: 'later', date: '2027-03-12', opensOn: '2027-03-05' }} />);
    expect(screen.getByText('You review this Moderate risk as its risk owner. You can review it from 5 Mar 2027.')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('tells a High risk’s owner the executive approver reviews it, and gives readers and analysts no form or disabled control (G-14)', () => {
    // Strapi serves review-decision only to the reviewer (D-13, WT-02), so the High risk's owner has no act.
    render(<DecisionReview {...base} canReview={false} rating="High" reviewerName="Morgan Lee" reviewerPart="executive-approver" />);
    expect(screen.getByText('Morgan Lee, the executive approver, reviews this High risk.')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    cleanup();
    render(<DecisionReview {...base} canReview={false} viewerParts={[]} />);
    expect(screen.getByText('Maya Requestor reviews this Moderate risk as its risk owner.')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    expect(document.querySelectorAll('button[disabled]').length).toBe(0);
  });

  it('reads the served reviewer: none served is 20 §5’s no-reviewer line, and a served part without a name reads Name not available (22-26; amendment 1)', () => {
    render(<DecisionReview {...base} canReview={false} rating="High" reviewerName={null} reviewerPart={null} viewerParts={['risk-owner']} />);
    expect(screen.getByText('No one can review this risk until a Security Analyst reassesses it: it’s rated High and has no executive approver who can act.')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    cleanup();
    render(<DecisionReview {...base} canReview={false} rating="High" reviewerName={null} reviewerPart="executive-approver" viewerParts={[]} />);
    expect(screen.getByText('Name not available reviews this High risk as its executive approver.')).toBeTruthy();
  });

  it('reads nobody eligible and the waiting badges from the owner pages’ module', () => {
    render(<DecisionReview {...base} rating="High" review={{ ...base.review, state: 'reviewer-missing' }} />);
    expect(screen.getByText('No one can review this risk until a Security Analyst reassesses it: it’s rated High and has no executive approver who can act.')).toBeTruthy();
    expect(screen.getByText('Reviewer needed')).toBeTruthy();
    cleanup();
    render(<DecisionReview {...base} review={{ ...base.review, state: 'not-confirmed' }} />);
    expect(screen.getByText('Not confirmed')).toBeTruthy();
  });

  it('names who last confirmed the acceptance, in which part and when, after a confirmation (WT-13)', () => {
    const review = { ...base.review, state: 'later' as const, date: '2027-05-01', opensOn: '2027-04-24', lastConfirmation: { by: { documentId: 'maya', displayName: 'Maya Requestor' }, at: '2026-05-01T02:00:00.000Z', outcome: 'confirmed' } };
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} people={{ riskOwner: 'maya', executiveApprover: 'morgan' }} review={review} /></TimeZoneProvider>);
    expect(screen.getByText(/^Last confirmed by Maya Requestor · Risk owner ·$/).textContent).toMatch(/1 May 2026/);
    cleanup();
    // Someone no longer holding a part is named without one; a review never confirmed shows no line.
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} people={{ riskOwner: 'riley', executiveApprover: null }} review={review} /></TimeZoneProvider>);
    expect(screen.getByText(/^Last confirmed by Maya Requestor ·$/).textContent).not.toMatch(/Risk owner|Executive approver/);
    cleanup();
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} review={{ ...review, lastConfirmation: null }} /></TimeZoneProvider>);
    expect(screen.queryByText(/Last confirmed by/)).toBeNull();
  });

  it('words a DECISION_NOT_PERMITTED refusal with the reviewer’s name and part (WT-14; §15 Y3)', async () => {
    mocks.reviewDecisionAction.mockResolvedValue({ ok: false, status: 403, reason: 'DECISION_NOT_PERMITTED' });
    render(<DecisionReview {...base} />);
    fireEvent.change(screen.getByLabelText('Why the acceptance still stands'), { target: { value: 'Still within appetite.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review acceptance' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm acceptance' }));
    expect(await screen.findByText('Only Maya Requestor, as risk owner, can review this acceptance.')).toBeTruthy();
  });

  it('uses the primary button for Don’t confirm acceptance, a governance step that destroys nothing (WT-17)', async () => {
    render(<DecisionReview {...base} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Don’t confirm' }));
    fireEvent.change(screen.getByLabelText('Why it no longer stands'), { target: { value: 'The control was retired.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review acceptance' }));
    const action = await screen.findByRole('button', { name: 'Don’t confirm acceptance' });
    expect(action.getAttribute('data-variant')).toBe('default');
  });

  it('says Y1’s retryable sentence and keeps the rationale when the review fails on the way (WT-07)', async () => {
    mocks.reviewDecisionAction.mockRejectedValue(new Error('network'));
    render(<DecisionReview {...base} />);
    fireEvent.change(screen.getByLabelText('Why the acceptance still stands'), { target: { value: 'Still within appetite.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review acceptance' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm acceptance' }));
    expect(await screen.findByText('We couldn’t save that. Your input is kept. Try again.')).toBeTruthy();
    expect((screen.getByLabelText('Why the acceptance still stands') as HTMLTextAreaElement).value).toBe('Still within appetite.');
  });

  it('returns focus to the form’s action when its confirmation closes (WT-08)', async () => {
    render(<DecisionReview {...base} />);
    fireEvent.change(screen.getByLabelText('Why the acceptance still stands'), { target: { value: 'Still within appetite.' } });
    const submit = screen.getByRole('button', { name: 'Review acceptance' });
    fireEvent.click(submit);
    fireEvent.click(await screen.findByRole('button', { name: 'Keep reviewing' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Review acceptance' })));
  });
});

/*
 * Phase 22 (22-22; ruling 12; 22-UI-SPEC pilot amendment 3, follow-up item 7): `Earlier reviews ({k})`, from the page's
 * own read. Closed by default and absent at 0; expanded, the earlier reviews newest first, each its outcome word, who,
 * in which part and when, then the rationale. The last confirmation stays on the status line.
 */
describe('the decision review’s earlier reviews (22-22; follow-up item 7)', () => {
  const earlierReviews = [
    { outcome: 'confirmed' as const, exception: true, reviewer: { documentId: 'sam', displayName: 'Sam Analyst' }, part: 'executive-approver' as const, reviewedAt: '2026-11-03T02:00:00.000Z', rationale: 'Renewed while the patch lands.\nSecond line.' },
    { outcome: 'not-confirmed' as const, exception: false, reviewer: null, part: 'risk-owner' as const, reviewedAt: '2026-05-04T02:00:00.000Z', rationale: null },
  ];
  const withEarlier = (count: number) => ({
    ...base.review,
    lastConfirmation: { by: { documentId: 'maya', displayName: 'Maya Requestor' }, at: '2026-11-20T02:00:00.000Z', outcome: 'confirmed' },
    earlierReviews: count === 0 ? [] : earlierReviews,
    earlierReviewCount: count,
  });

  it('opens the list from a closed toggle, newest first, each with its outcome, who, part and date, and the rationale', () => {
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} people={{ riskOwner: 'maya' }} review={withEarlier(2)} /></TimeZoneProvider>);
    const toggle = screen.getByRole('button', { name: 'Earlier reviews (2)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Renewed')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const entries = screen.getAllByRole('listitem');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent('Renewed');
    expect(entries[0]).toHaveTextContent('Sam Analyst · executive approver · 3 Nov 2026');
    expect(entries[0]!.querySelector('.whitespace-pre-wrap')?.textContent).toBe('Renewed while the patch lands.\nSecond line.');
    expect(entries[1]).toHaveTextContent('Not confirmed');
    expect(entries[1]).toHaveTextContent('Name not available · risk owner · 4 May 2026');
    // The last confirmation stays on the status line, not in the list.
    expect(screen.getByText(/^Last confirmed by Maya Requestor · Risk owner ·$/).textContent).toMatch(/20 Nov 2026/);
    for (const entry of entries) expect(entry).not.toHaveTextContent('Maya Requestor');
  });

  it('reads Confirmed for an acceptance confirmed, and draws no toggle at 0 or when the read serves none', () => {
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} review={{ ...withEarlier(1), earlierReviews: [{ ...earlierReviews[0]!, exception: false }] }} /></TimeZoneProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Earlier reviews (1)' }));
    expect(screen.getByRole('listitem')).toHaveTextContent('Confirmed');
    cleanup();
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} review={withEarlier(0)} /></TimeZoneProvider>);
    expect(screen.queryByRole('button', { name: /^Earlier reviews/ })).toBeNull();
    cleanup();
    render(<TimeZoneProvider zone="UTC"><DecisionReview {...base} /></TimeZoneProvider>);
    expect(screen.queryByRole('button', { name: /^Earlier reviews/ })).toBeNull();
  });
});
