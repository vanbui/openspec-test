import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
vi.mock('./progress-actions', () => ({ retryProgress: vi.fn() }));
vi.mock('./progress-service', () => ({ getProgressPage: vi.fn() }));
import { retryProgress } from './progress-actions';
import { getProgressPage, type ProgressData } from './progress-service';
import { ProgressView } from './progress-view';
import { ProgressSections } from './progress-results';
import { ProgressFilters } from './progress-filters';
import { MasteryChart, ScoreTrend } from './progress-charts';
const data: ProgressData = { scope: 'a'.repeat(64), query: {}, metadata: { status: 'available', data: { subjects: [], levels: [] } },
  trend: { status: 'available', data: [{ date: '2026-11-12T09:00:00Z', score: 0, totalPoints: 10 }, { date: '2026-11-13T09:00:00Z', score: null, totalPoints: 0 }, { date: '2026-11-14T09:00:00Z', score: 75, totalPoints: 10 }] },
  mastery: { status: 'available', data: [{ knowledgePointId: 'a'.repeat(24), correct: 0, total: 3, mastery: 0 }, { knowledgePointId: 'b'.repeat(24), correct: 0, total: 0, mastery: null }, { knowledgePointId: 'c'.repeat(24), correct: 3, total: 4, mastery: 0.75 }] },
  stats: { status: 'available', data: { count: 0, meanScore: null } } };
describe('readable chart equivalents', () => {
  it('renders exact trend dates, percentage values, null gaps and zero denominators in the table', () => {
    if (data.trend.status !== 'available') throw Error('fixture');
    const { container } = render(<ScoreTrend rows={data.trend.data} />);
    const table = screen.getByRole('table');
    expect(within(table).getByText('0%')).toBeVisible(); expect(within(table).getByText('75%')).toBeVisible(); expect(within(table).getByText('No evidence')).toBeVisible(); expect(within(table).getByText('0', { exact: true })).toBeVisible();
    // P14-04: dates render in the viewer's local time, keeping the supplied instant on <time>.
    expect(table.querySelector('time')).toHaveAttribute('datetime', '2026-11-12T09:00:00Z'); expect(table).not.toHaveTextContent('UTC');
    expect(container.querySelectorAll('[data-point]')).toHaveLength(2); expect(container.querySelectorAll('line')).toHaveLength(0);
    expect(screen.getByRole('img')).toHaveAccessibleName('Score trend, 0 to 100 percent');
  });
  it('keeps evidence without labels, exact counts, zero and no evidence; only positive ratios draw a filled bar', () => {
    if (data.mastery.status !== 'available') throw Error('fixture');
    const { container } = render(<MasteryChart rows={data.mastery.data} />);
    const table = screen.getByRole('table');
    expect(table).toHaveTextContent('Knowledge point 1'); expect(table).not.toHaveTextContent('unavailable'); expect(table).toHaveTextContent('No answer evidence yet'); expect(table).toHaveTextContent('0%'); expect(table).toHaveTextContent('75%');
    expect(container.querySelectorAll('rect[width="75"]')).toHaveLength(1); expect(container.querySelectorAll('rect[width="0"]')).toHaveLength(0);
    expect(container.textContent).not.toContain('a'.repeat(24));
  });
  it('renders no empty table and no fabricated points or bars (P13-15)', () => {
    const { container } = render(<><ScoreTrend rows={[]} /><MasteryChart rows={[]} /></>);
    expect(screen.queryAllByRole('table')).toHaveLength(0); expect(container.querySelector('svg')).toBeNull();
    expect(screen.getByText('No recorded scores yet.')).toBeVisible(); expect(screen.getByText('No knowledge point evidence yet.')).toBeVisible();
  });
});
it('renders GET filters disabled until interactive, with an explicit submit button', () => {
  const html = renderToString(<ProgressFilters query={{}} subjects={[]} levels={[]} base="/progress"><p>Current results</p></ProgressFilters>);
  expect(html).toContain('method="get"'); expect(html).toContain('disabled=""'); expect(html).toContain('type="submit"');
});
it('retains and labels previous results while correcting invalid dates', () => {
  render(<ProgressFilters query={{}} subjects={[]} levels={[]} base="/progress"><p>Current results</p></ProgressFilters>);
  fireEvent.change(screen.getByLabelText('From (UTC)'), { target: { value: '2026-11-12' } }); fireEvent.change(screen.getByLabelText('To (UTC)'), { target: { value: '2026-11-11' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Apply filters' }).closest('form')!);
  expect(screen.getByRole('alert')).toHaveTextContent('Previous results'); expect(screen.getByLabelText('Previous progress results')).toHaveTextContent('Current results'); expect(screen.getByLabelText('To (UTC)')).toHaveAttribute('aria-invalid', 'true');
});
it('retries a failed section with current scope and retains successful tables', async () => {
  const partial = { ...data, trend: { status: 'unavailable' as const, reason: 'network' as const } };
  vi.mocked(retryProgress).mockResolvedValue({ status: 'available', data });
  render(<ProgressSections data={partial} masteryOnly={false} />);
  expect(screen.getByRole('region', { name: 'Knowledge point evidence table' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Retry score trend' }));
  expect(retryProgress).toHaveBeenCalledWith({ scope: data.scope, query: {}, section: 'trend' });
  expect(await screen.findByRole('region', { name: 'Score trend table' })).toBeVisible();
});
it('clears all sibling aggregates when membership or identity is refused on retry', async () => {
  vi.mocked(retryProgress).mockResolvedValue({ status: 'refused' });
  render(<ProgressSections data={{ ...data, trend: { status: 'unavailable', reason: 'network' } }} masteryOnly={false} />);
  await userEvent.click(screen.getByRole('button', { name: 'Retry score trend' }));
  expect(await screen.findByText('Your progress is not available. Check your session and access, or try again.')).toBeVisible(); expect(screen.queryByRole('table')).toBeNull();
});
it('separates unfiltered empty, filtered empty, partial failure and unavailable pages', async () => {
  const empty = { ...data, trend: { status: 'available' as const, data: [] }, mastery: { status: 'available' as const, data: [] } };
  for (const [query, text] of [[{}, 'Your progress starts with your first recorded answer.'], [{ from: '2026-11-01' }, 'No recorded answers match these filters.']] as const) {
    vi.mocked(getProgressPage).mockResolvedValue({ status: 'available', data: { ...empty, query } });
    const { unmount } = render(await ProgressView({ query }));
    expect(screen.getByText(text)).toBeVisible(); expect(screen.queryAllByRole('table')).toHaveLength(0); expect(screen.getAllByText(text)).toHaveLength(1);
    expect(screen.getByText('About this data')).toBeVisible(); unmount();
  }
  vi.mocked(getProgressPage).mockResolvedValue({ status: 'refused' });
  render(await ProgressView({ query: {} })); expect(screen.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible(); expect(screen.queryByRole('table')).toBeNull();
});

it('disables section retries in server-rendered markup before the component is interactive', () => {
  const html = renderToString(<ProgressSections data={{ ...data, trend: { status: 'unavailable', reason: 'service' } }} masteryOnly={false} />);
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>Retry score trend<\/button>/);
  expect(html).toContain('Knowledge point evidence table');
});
