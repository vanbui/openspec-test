import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
vi.mock('./result-service', () => ({ getTestResult: vi.fn() }));
vi.mock('./practice-action', () => ({ PracticeAction: () => <button>Add missed questions</button> }));
vi.mock('@/features/media/private-image', () => ({ PrivateImage: () => null }));
import { ResultView } from './result-view';
import { resultDefinition, resultSubjectLevel, attemptId, scope } from './test-data';
import type { TestResult } from './result-schema';
const [first, second] = resultDefinition.questions;
const definition = { ...resultDefinition, questions: [{ ...first, points: 2 }, { ...second, points: 3 }] };
const result = (extra: Record<string, unknown> = {}) => ({ documentId: attemptId, attemptStatus: 'SUBMITTED' as const, startedAt: '2026-11-13T09:00:00Z', submittedAt: '2026-11-13T09:01:00Z', elapsedSeconds: 60, score: 60,
  analysis: [
    { questionId: first.documentId, isCorrect: true, pointsAwarded: 2, selectedOptionIndices: [0], correctOptionIndices: [0], explanation: 'Server explanation' },
    { questionId: second.documentId, isCorrect: false, pointsAwarded: 1, selectedOptionIndices: [], correctOptionIndices: [1], knowledgePoints: [{ documentId: 'k'.repeat(24), code: 'K1', title: 'Fractions' }] },
  ],
  definition, subjectLevel: resultSubjectLevel, submissionOrigin: 'EXPLICIT' as const, ...extra });
const view = (extra?: Record<string, unknown>, canMaterialize = true) => render(<ResultView scope={scope} outcome={{ status: 'available', data: { definition, result: result(extra) } as unknown as TestResult }} canMaterialize={canMaterialize} />);
it('leads with Submitted, marks and percentage, then Practise these and every question header', () => {
  view();
  const region = screen.getByRole('region', { name: 'Test result' });
  expect(region).toHaveTextContent('Maths · Year 7'); expect(region).toHaveTextContent('Submitted'); expect(region).toHaveTextContent('3 out of 5 (60%)');
  expect(region).not.toHaveTextContent('Time ran out');
  const practise = within(region).getByRole('heading', { name: 'Practise these' }).parentElement!;
  expect(within(practise).getByRole('link', { name: 'Practise Fractions' })).toHaveAttribute('href', `/practice/${'j'.repeat(24)}?levelId=${'v'.repeat(24)}&knowledgePointId=${'k'.repeat(24)}`);
  expect(within(practise).getByRole('button', { name: 'Add missed questions' })).toBeVisible();
  const headers = within(region).getAllByRole('heading', { level: 3 }).map(node => node.textContent);
  expect(headers).toEqual(['Question 1Right2 out of 2 points', 'Question 2Unanswered1 out of 3 points']);
  expect(region).toHaveTextContent('Your answer: One'); expect(region).toHaveTextContent('Your answer: No answer'); expect(region).toHaveTextContent('Correct answer: Four');
  expect(region).toHaveTextContent('Server explanation'); expect(region).toHaveTextContent('No explanation is available for this question.');
  // No Result/Analysis toggle, no raw codes, no title crumb into a closed player.
  expect(within(region).queryByRole('link', { name: 'Analysis' })).toBeNull(); expect(region).not.toHaveTextContent('K1');
  expect(within(region).getAllByRole('link').map(link => link.getAttribute('href'))).not.toContain(`/tests/${definition.documentId}`);
});
it('only a stored TIMER_EXPIRED origin claims the timer (C19)', () => {
  view({ submissionOrigin: 'TIMER_EXPIRED' }); expect(screen.getByRole('region', { name: 'Test result' })).toHaveTextContent('Time ran out. Your answers were submitted.');
});
it('UNKNOWN origin, missing marks and missing percentage stay silent or unavailable', () => {
  view({ submissionOrigin: 'UNKNOWN', score: undefined, analysis: [] }, false);
  const region = screen.getByRole('region', { name: 'Test result' });
  expect(region).not.toHaveTextContent('Time ran out'); expect(region).toHaveTextContent('Marks unavailable · Score unavailable');
  expect(region).toHaveTextContent('Answer result unavailable'); expect(region).toHaveTextContent('No topics to suggest from this test.');
  expect(screen.queryByRole('button', { name: 'Add missed questions' })).toBeNull();
});
it.each(['refused', 'expired', 'not-found', 'conflict'] as const)('%s result never renders question content or practice action', status => {
  render(<ResultView scope={scope} outcome={{ status }} canMaterialize />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Result unavailable'); expect(screen.queryByText('Question one')).toBeNull(); expect(screen.queryByRole('button')).toBeNull();
});
