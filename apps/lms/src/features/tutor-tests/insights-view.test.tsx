import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InsightsView } from './insights-view';
import { validatedReturnTo } from '@/lib/auth/return-to';
import type { InsightsOutcome } from './tutor-test-service';
import type { ScoreSummary, CohortRow } from './tutor-test-schema';
const scope = 'b'.repeat(64), testId = 't'.repeat(24);
const score: ScoreSummary = { count: 2, meanScore: 25, minScore: 0, maxScore: 50 };
const rows: CohortRow[] = [{ knowledgePointId: 'k'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: { documentId: 's'.repeat(24), name: 'Mathematics' } }, correct: 1, total: 4, mastery: 0.25 }];
const available = <T,>(data: T): InsightsOutcome<T> => ({ status: 'available', data, scope });
function setup() { return { testId, scope, loadScore: vi.fn(async () => available(score)), loadCohort: vi.fn(async () => available(rows)) }; }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { resolve, promise }; }
describe.each(['edbright', 'bproton'])('Tutor insights in %s', theme => {
  it('shows exact percentage and ratio units, row identities and a captioned evidence table', async () => {
    document.documentElement.dataset.theme = theme;
    render(<InsightsView {...setup()} />);
    await screen.findByText('25%', { selector: 'dd' });
    expect(screen.getByText('0%', { selector: 'dd' })).toBeVisible();
    const table = screen.getByRole('table', { name: 'Knowledge point evidence from the linked class' });
    expect(within(table).getAllByRole('columnheader').map(node => node.textContent)).toEqual(['Knowledge point', 'Correct', 'Total', 'Mastery (%)']);
    expect(within(table).getByRole('rowheader')).not.toHaveTextContent(/Knowledge point ID|[a-z0-9]{24}/);
    expect(within(table).getByText('25%')).toBeVisible();
    expect(screen.getByText(/including ungraded links/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /Student|preview/ })).toBeNull();
  });
  it('distinguishes zero observations, missing values, zero mastery and an empty cohort', async () => {
    const props = setup();
    props.loadScore.mockResolvedValue(available({ count: 0, meanScore: null, minScore: null, maxScore: null }));
    props.loadCohort.mockResolvedValue(available([]));
    render(<InsightsView {...props} />);
    await screen.findByText('No scored attempts yet.'); await screen.findByText('No knowledge point evidence yet.');
    expect(screen.getAllByText('Unavailable')).toHaveLength(3);
    expect(screen.queryByText('0%')).toBeNull(); expect(screen.getByRole('table')).toBeVisible();
    props.loadScore.mockResolvedValue(available({ ...score, meanScore: null }));
    props.loadCohort.mockResolvedValue(available([{ ...rows[0], correct: 0, mastery: 0 }, { knowledgePointId: 'z'.repeat(24), knowledgePoint: { title: 'Place value', code: null, subject: null }, correct: 0, total: 0, mastery: null }]));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh test insights' }));
    await screen.findByText('No answer evidence yet');
    expect(within(screen.getByRole('table')).getByText('0%')).toBeVisible();
  });
  it('retries only a failed section, retains the other evidence and focuses the section heading', async () => {
    const props = { ...setup(), loadScore: vi.fn<() => Promise<InsightsOutcome<ScoreSummary>>>().mockResolvedValueOnce({ status: 'unavailable', reason: 'network' }).mockResolvedValue(available(score)) };
    render(<InsightsView {...props} />);
    await screen.findByText('Score statistics could not be loaded.');
    await screen.findByText('25%', { selector: 'td' });
    fireEvent.click(screen.getByRole('button', { name: 'Retry score statistics' }));
    await screen.findByText('25%', { selector: 'dd' });
    expect(props.loadCohort).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Score statistics' })).toHaveFocus();
  });
  it('labels retained evidence while pending and after a failed reread', async () => {
    const pending = deferred<InsightsOutcome<CohortRow[]>>();
    const props = { ...setup(), loadCohort: vi.fn<() => Promise<InsightsOutcome<CohortRow[]>>>().mockResolvedValueOnce(available(rows)).mockReturnValueOnce(pending.promise) };
    render(<InsightsView {...props} />); await screen.findByText('25%', { selector: 'td' });
    fireEvent.click(screen.getByRole('button', { name: 'Retry knowledge point evidence' }));
    expect(screen.getByText(/Previous evidence/)).toBeVisible();
    await act(async () => pending.resolve({ status: 'unavailable', reason: 'service' }));
    expect(screen.getByText(/Previous evidence/)).toBeVisible();
    expect(screen.getByText('25%', { selector: 'td' })).toBeVisible();
  });
  it.each(['refused', 'expired', 'not-found'] as const)('clears both sections on %s and ignores pending late successes', async status => {
    const pending = deferred<InsightsOutcome<CohortRow[]>>();
    const props = { ...setup(), loadScore: vi.fn<() => Promise<InsightsOutcome<ScoreSummary>>>().mockResolvedValueOnce(available(score)).mockResolvedValueOnce({ status }), loadCohort: vi.fn<() => Promise<InsightsOutcome<CohortRow[]>>>().mockResolvedValueOnce(available(rows)).mockReturnValueOnce(pending.promise) };
    render(<InsightsView {...props} />); await screen.findByText('25%', { selector: 'td' });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh test insights' }));
    await screen.findByRole('heading', { name: 'Test insights unavailable' });
    await act(async () => pending.resolve(available(rows)));
    expect(screen.queryByRole('table')).toBeNull(); expect(screen.queryByText('25%')).toBeNull();
    if (status === 'expired') expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', `/sign-in?returnTo=${encodeURIComponent(`/tests/${testId}/insights`)}`);
  });
  it('masks old scope immediately and ignores older responses within the same scope', async () => {
    const first = deferred<InsightsOutcome<ScoreSummary>>(), second = deferred<InsightsOutcome<ScoreSummary>>();
    const props = { ...setup(), loadScore: vi.fn<() => Promise<InsightsOutcome<ScoreSummary>>>().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise) };
    const view = render(<InsightsView {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh test insights' }));
    await act(async () => second.resolve(available(score))); await act(async () => first.resolve(available({ ...score, meanScore: 13 })));
    expect(screen.queryByText('13%')).toBeNull(); expect(screen.getByText('25%', { selector: 'dd' })).toBeVisible();
    const next = { ...setup(), scope: 'c'.repeat(64), loadScore: vi.fn(() => new Promise<InsightsOutcome<ScoreSummary>>(() => {})), loadCohort: vi.fn(() => new Promise<InsightsOutcome<CohortRow[]>>(() => {})) };
    view.rerender(<InsightsView {...next} />);
    expect(screen.queryByText('25%')).toBeNull();
  });
  it('clears on session events and refuses an action response from another scope', async () => {
    const props = setup();
    const view = render(<InsightsView {...props} />); await screen.findByText('25%', { selector: 'dd' });
    fireEvent(window, new StorageEvent('storage', { key: 'authjs.session' }));
    expect(screen.queryByRole('table')).toBeNull(); view.unmount();
    render(<InsightsView {...setup()} loadScore={async () => ({ status: 'available', data: score, scope: 'other' })} />);
    await screen.findByRole('heading', { name: 'Test insights unavailable' }); expect(screen.queryByRole('table')).toBeNull();
  });
});
it('allows only opaque insights safe returns with no query, hash or suffix', () => {
  const path = `/tests/${testId}/insights`;
  expect(validatedReturnTo(path)).toBe(path);
  for (const bad of [`${path}?classId=${testId}`, `${path}#evidence`, `${path}/extra`, '/tests/bad/insights', '//evil.test/tests']) expect(validatedReturnTo(bad)).toBe('/dashboard');
});
