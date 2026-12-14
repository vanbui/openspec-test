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
const maths = { documentId: 'l'.repeat(24), subject: { documentId: 's'.repeat(24), name: 'Mathematics' }, level: { documentId: 'v'.repeat(24), name: 'Year 5' } };
const filters = { subjects: [], levels: [], base: '/progress', resetKey: '/progress' };
const data: ProgressData = { scope: 'a'.repeat(64), query: {}, metadata: { status: 'available', data: { subjects: [], levels: [] } },
  trend: { status: 'available', data: [{ date: '2026-11-12T09:00:00Z', score: 0, totalPoints: 10, test: { documentId: '1'.padStart(24, 'n'), title: 'Fractions quiz' }, subjectLevel: maths }, { date: '2026-11-13T09:00:00Z', score: null, totalPoints: 0, test: { documentId: '2'.padStart(24, 'n'), title: 'Unscored check' }, subjectLevel: maths }, { date: '2026-11-14T09:00:00Z', score: 75, totalPoints: 10, test: { documentId: '3'.padStart(24, 'n'), title: 'Decimals test' }, subjectLevel: maths }] },
  mastery: { status: 'available', data: [{ knowledgePointId: 'a'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: { documentId: 's'.repeat(24), name: 'Mathematics' } }, correct: 0, total: 3, mastery: 0 }, { knowledgePointId: 'b'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: { documentId: 's'.repeat(24), name: 'Mathematics' } }, correct: 0, total: 0, mastery: null }, { knowledgePointId: 'c'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: { documentId: 's'.repeat(24), name: 'Mathematics' } }, correct: 3, total: 4, mastery: 0.75 }] },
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
    expect(screen.getByRole('img')).toHaveAccessibleName('Mathematics test scores, 0 to 100 percent');
    // Named tests, and the table is announced by the chart description.
    expect(table).toHaveTextContent('Fractions quiz'); expect(table).toHaveTextContent('Unscored check');
    expect(screen.getByRole('img')).toHaveAccessibleDescription(/Show test scores lists every test and score/);
    expect(screen.getByText('Show test scores')).toBeVisible();
  });
  it('names every topic by title and code under its subject, with exact counts, zero and no evidence; only positive ratios draw a filled bar', () => {
    if (data.mastery.status !== 'available') throw Error('fixture');
    const { container } = render(<MasteryChart rows={data.mastery.data} />);
    const table = screen.getByRole('table');
    expect(table).toHaveTextContent('Adding fractions (MA5-F1)'); expect(table).toHaveTextContent('Mathematics'); expect(table).not.toHaveTextContent('unavailable'); expect(table).toHaveTextContent('No answer evidence yet'); expect(table).toHaveTextContent('0%'); expect(table).toHaveTextContent('75%');
    expect(container.querySelectorAll('rect[width="75"]')).toHaveLength(1); expect(container.querySelectorAll('rect[width="0"]')).toHaveLength(0);
    expect(container.textContent).not.toContain('a'.repeat(24));
  });
  it('renders no empty table and no fabricated points or bars (P13-15)', () => {
    const { container } = render(<><ScoreTrend rows={[]} /><MasteryChart rows={[]} /></>);
    expect(screen.queryAllByRole('table')).toHaveLength(0); expect(container.querySelector('svg')).toBeNull();
    expect(screen.getByText('No recorded scores yet.')).toBeVisible(); expect(screen.getByText('No topic results yet.')).toBeVisible();
  });
});
it('renders GET filters disabled until interactive, with an explicit submit button', () => {
  const html = renderToString(<ProgressFilters query={{}} subjects={[]} levels={[]} base="/progress"><p>Current results</p></ProgressFilters>);
  expect(html).toContain('method="get"'); expect(html).toContain('disabled=""'); expect(html).toContain('type="submit"');
});
it('retains and labels previous results while correcting invalid dates', () => {
  render(<ProgressFilters query={{}} subjects={[]} levels={[]} base="/progress"><p>Current results</p></ProgressFilters>);
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-12' } }); fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-11' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Apply filters' }).closest('form')!);
  expect(screen.getByRole('alert')).toHaveTextContent('Previous results'); expect(screen.getByLabelText('Previous progress results')).toHaveTextContent('Current results'); expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true');
});
it('retries a failed section with current scope and retains successful tables', async () => {
  const partial = { ...data, trend: { status: 'unavailable' as const, reason: 'network' as const } };
  vi.mocked(retryProgress).mockResolvedValue({ status: 'available', data });
  render(<ProgressSections data={partial} masteryOnly={false} filters={filters} />);
  expect(screen.getByRole('region', { name: 'Topic results table' })).toBeVisible();
  // The topic summary leads even while the trend is unavailable.
  expect(screen.getByRole('heading', { name: 'Topics to practise' })).toBeVisible(); expect(screen.getAllByRole('link', { name: 'Practise Adding fractions' })[0]).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Retry score trend' }));
  expect(retryProgress).toHaveBeenCalledWith({ scope: data.scope, query: {}, section: 'trend' });
  expect(await screen.findByRole('region', { name: 'Mathematics test scores table' })).toBeVisible();
});
it('clears all sibling aggregates when membership or identity is refused on retry', async () => {
  vi.mocked(retryProgress).mockResolvedValue({ status: 'refused' });
  render(<ProgressSections data={{ ...data, trend: { status: 'unavailable', reason: 'network' } }} masteryOnly={false} filters={filters} />);
  await userEvent.click(screen.getByRole('button', { name: 'Retry score trend' }));
  expect(await screen.findByText('Your progress is not available. Check your session and access, or try again.')).toBeVisible(); expect(screen.queryByRole('table')).toBeNull();
});
it('separates unfiltered empty, filtered empty, partial failure and unavailable pages', async () => {
  const empty = { ...data, trend: { status: 'available' as const, data: [] }, mastery: { status: 'available' as const, data: [] } };
  for (const [query, text] of [[{}, 'Answer a test or a practice question to see your progress.'], [{ from: '2026-11-01' }, 'Try a different choice.']] as const) {
    vi.mocked(getProgressPage).mockResolvedValue({ status: 'available', data: { ...empty, query } });
    const { unmount } = render(await ProgressView({ query }));
    expect(screen.getByText(text)).toBeVisible(); expect(screen.queryAllByRole('table')).toHaveLength(0); expect(screen.getAllByText(text)).toHaveLength(1);
    expect(screen.getByText('About this data')).toBeVisible(); unmount();
  }
  vi.mocked(getProgressPage).mockResolvedValue({ status: 'refused' });
  render(await ProgressView({ query: {} })); expect(screen.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible(); expect(screen.queryByRole('table')).toBeNull();
});

it('disables section retries in server-rendered markup before the component is interactive', () => {
  const html = renderToString(<ProgressSections data={{ ...data, trend: { status: 'unavailable', reason: 'service' } }} masteryOnly={false} filters={filters} />);
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>Retry score trend<\/button>/);
  expect(html).toContain('Topic results table');
});

it('a mastery failure suppresses both rankings; the summary never fills the strong section with the only topic', () => {
  render(<ProgressSections data={{ ...data, mastery: { status: 'unavailable', reason: 'network' } }} masteryOnly={false} filters={filters} />);
  expect(screen.queryByRole('heading', { name: 'Topics to practise' })).toBeNull(); expect(screen.getByRole('button', { name: 'Retry knowledge point evidence' })).toBeVisible();
});
it('one observed topic is under Topics to practise only, with its small-sample note', () => {
  if (data.mastery.status !== 'available') throw Error('fixture');
  const one = [{ ...data.mastery.data[2], correct: 1, total: 1, mastery: 1 }];
  render(<ProgressSections data={{ ...data, mastery: { status: 'available', data: one } }} masteryOnly={false} filters={filters} />);
  expect(screen.getByRole('heading', { name: 'Topics to practise' })).toBeVisible(); expect(screen.queryByRole('heading', { name: 'Your strongest topics' })).toBeNull();
  expect(screen.getByText('Based on 1 answer.')).toBeVisible(); expect(screen.getByText('1 right out of 1 answer')).toBeVisible();
});
it('one valid point shows its marker and asks for another test (C25)', () => {
  render(<ScoreTrend rows={[{ date: '2026-11-12T09:00:00Z', score: 60, totalPoints: 5, test: { documentId: 'n'.repeat(24), title: 'Only test' }, subjectLevel: maths }]} />);
  expect(screen.getByText('Complete another test to see a trend.')).toBeVisible();
});
