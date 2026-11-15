import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
vi.mock('./result-service', () => ({ getTestResult: vi.fn() }));
vi.mock('./practice-action', () => ({ PracticeAction: () => <button>Add questions to practice</button> }));
vi.mock('@/features/media/private-image', () => ({ PrivateImage: () => null }));
import { ResultView } from './result-view';
import { testDefinition, attemptId, scope } from './test-data';
const result = { documentId: attemptId, attemptStatus: 'SUBMITTED' as const, startedAt: '2026-11-13T09:00:00Z', submittedAt: '2026-11-13T09:01:00Z', elapsedSeconds: 60, score: 0,
  analysis: [{ questionId: testDefinition.questions[0].documentId, isCorrect: false, pointsAwarded: 0, selectedOptionIndices: [1], correctOptionIndices: [0], explanation: 'Server explanation', knowledgePoints: [{ code: 'K1', title: 'Server knowledge point' }] }],
};
it('renders server zero, missing marks, explicit correctness text and table headers without inventing grades', () => {
  render(<ResultView scope={scope} outcome={{ status: 'available', data: { definition: testDefinition, result } }} analysis canMaterialize />);
  const region = screen.getByRole('region', { name: 'Test result' }); expect(region).toHaveTextContent('Score: 0'); expect(region).toHaveTextContent('Points: 0'); expect(region).toHaveTextContent('Correctness: Not provided'); expect(region).toHaveTextContent('Selected: Two'); expect(region).toHaveTextContent('Correct options: One');
  expect(within(region).getByRole('table', { name: 'Question analysis' })).toBeVisible(); expect(within(region).getAllByRole('columnheader')).toHaveLength(3);
  expect(within(region).getAllByRole('rowheader')).toHaveLength(2); expect(region).toHaveTextContent('Server explanation'); expect(region).toHaveTextContent('No explanation is available for this question.');
  expect(screen.getByRole('button', { name: 'Add questions to practice' })).toBeVisible(); expect(region.querySelector('aside')).toBeNull();
});
it.each(['refused', 'expired', 'not-found', 'conflict'] as const)('%s result never renders question content or practice action', status => {
  render(<ResultView scope={scope} outcome={{ status }} analysis canMaterialize />);
  expect(screen.getByRole('heading')).toHaveTextContent('Result unavailable'); expect(screen.queryByText('Question one')).toBeNull(); expect(screen.queryByRole('button')).toBeNull();
});
