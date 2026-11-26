import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('server-only', () => ({}));
import { HomeworkDetailView, HomeworkListView, WritingSkeleton } from './writing-view';
import { homeworkResponseSchema } from './writing-schema';
const retry = vi.fn(async () => null);
const id = 'a'.repeat(24);
describe('writing discovery presentation', () => {
  it('renders the entire supplied prompt as escaped text, complete criteria and no private content', () => {
    const promptText = '<script>unsafe()</script>\n' + 'Complete supplied writing prompt. '.repeat(300);
    const result = homeworkResponseSchema.parse({ data: { documentId: id, title: 'Own homework', promptText, criteria: [{ name: 'Ideas', description: 'Think clearly', tiers: [{ points: 0, description: 'Start' }] }], submissions: [{ documentId: 'b'.repeat(24), submissionText: 'essay secret', student: { name: 'foreign person' } }] } });
    const { container } = render(<HomeworkDetailView result={{ status: 'available', data: result.data }} retry={retry} />);
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByRole('region', { name: 'Writing prompt content' }).textContent?.trim()).toBe(promptText.trim());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Own homework');
    expect(screen.getByText('0 points:')).toBeInTheDocument();
    expect(container.textContent).not.toContain('essay secret');
    expect(container.textContent).not.toContain('foreign person');
    expect(container.querySelector('form')).toBeNull();
  });
  it('renders authorized mathematical prompt content without loading markdown media', () => {
    const { data } = homeworkResponseSchema.parse({ data: { documentId: id,
      promptText: String.raw`Explain \(x^2\). $5 remains currency. ![private](https://foreign.test/private)` } });
    render(<HomeworkDetailView result={{ status: 'available', data }} retry={retry} />);
    const passage = screen.getByRole('region', { name: 'Writing prompt content' });
    expect(passage.querySelector('.katex')).not.toBeNull();
    expect(passage).toHaveTextContent('$5 remains currency.');
    expect(passage.querySelector('img,a')).toBeNull();
  });
  it.each(['refused', 'not-found'] as const)('uses the same private refusal for %s', status => {
    render(<HomeworkDetailView result={{ status }} retry={retry} />);
    expect(screen.getByText('This homework is not available to you.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View my classes' })).toHaveAttribute('href', '/classes');
    expect(screen.queryByText('You have no writing homework yet')).toBeNull();
  });
  it('keeps valid empty and stale collections separate', () => {
    const { rerender } = render(<HomeworkListView result={{ status: 'available', data: { homeworks: [], stale: false } }} retry={retry} />);
    expect(screen.getByText('You have no writing homework yet')).toBeInTheDocument();
    rerender(<HomeworkListView result={{ status: 'available', data: { homeworks: [], stale: true, classId: id } }} retry={retry} />);
    expect(screen.queryByText('You have no writing homework yet')).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to first page' })).toHaveAttribute('href', `/homework?classId=${id}`);
  });
  it('keeps failed membership separate from confirmed no enrolment', () => {
    const { rerender } = render(<HomeworkListView result={{ status: 'membership-unavailable' }} retry={retry} />);
    expect(screen.getByText('We could not check your class access.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry class access' })).toBeInTheDocument();
    expect(screen.queryByText('You are not enrolled in a class yet.')).toBeNull();
    rerender(<HomeworkListView result={{ status: 'unenrolled' }} retry={retry} />);
    expect(screen.getByText('You are not enrolled in a class yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View profile' })).toHaveAttribute('href', '/profile');
  });
  it('points a Tutor on a Student homework URL to Marking, never to enrolment (P10-06)', () => {
    const { container } = render(<HomeworkListView result={{ status: 'for-students' }} retry={retry} />);
    expect(screen.getByText('This page is for Students.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open marking' })).toHaveAttribute('href', '/marking');
    expect(container.textContent).not.toMatch(/enrol/i);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('announces one bounded loading region', () => {
    const { container } = render(<WritingSkeleton />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Loading homework…');
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
  });
  it('shows essential media failure without loading an unadmitted URL or enabling submission', () => {
    const { data } = homeworkResponseSchema.parse({ data: { documentId: id, promptImage: { downloadUrl: 'https://foreign.test/secret' } } });
    const { container } = render(<HomeworkDetailView result={{ status: 'available', data }} retry={retry} />);
    expect(screen.getByRole('status')).toHaveTextContent('writing submission is blocked');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button', { name: /Submit|Save draft/ })).toBeNull();
    expect(container.innerHTML).not.toContain('https://foreign.test/secret');
  });
  it('preserves Retry-After gating and never renders a failed response as empty', () => {
    render(<HomeworkListView result={{ status: 'rate-limited', retryAt: Date.now() + 120000 }} retry={retry} />);
    expect(screen.getByText('Please wait before trying again.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry homework' })).toBeNull();
    expect(screen.queryByText('You have no writing homework yet')).toBeNull();
  });
});
