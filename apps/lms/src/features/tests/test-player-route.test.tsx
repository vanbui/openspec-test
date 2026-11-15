// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
vi.mock('server-only', () => ({}));
vi.mock('./test-actions', () => ({ startOrResumeTest: vi.fn(), saveTestAnswers: vi.fn(), submitTest: vi.fn() }));
vi.mock('./test-service', () => ({ getTestIntroduction: vi.fn() }));
import TestPage from '@/app/(protected)/tests/[testId]/page';
import { TestPlayer } from './test-player';
import { startOrResumeTest, saveTestAnswers } from './test-actions';
import { testDefinition, testId, attemptId, scope } from './test-data';
import { completeSnapshot } from './answer-snapshot';
const admission = { definition: testDefinition, attemptId, answers: completeSnapshot(testDefinition, []), startedAt: '2026-11-13T09:00:00Z', elapsedSeconds: 30, receivedAt: Date.parse('2026-11-13T09:00:30Z') };
it('page keeps viewing read-only and mounts the safe player only after explicit validated admission', async () => {
  vi.mocked(startOrResumeTest).mockResolvedValue({ status: 'available', data: { documentId: attemptId, attemptStatus: 'IN_PROGRESS', admission } });
  const page = await TestPage({ params: Promise.resolve({ testId }), searchParams: Promise.resolve({}) });
  expect(startOrResumeTest).not.toHaveBeenCalled();
  const result = await page.props.startAction({ testId, scope });
  expect(startOrResumeTest).toHaveBeenCalledExactlyOnceWith({ testId, scope });
  expect(result.status).toBe('available'); if (result.status !== 'available' || !('player' in result.data)) throw new Error('Expected active player');
  const player = result.data.player;
  expect(player.type).toBe(TestPlayer); expect(player.props.admission).toEqual(admission); expect(player.props.saveAction).toBe(saveTestAnswers);
  expect(JSON.stringify(player.props)).not.toMatch(/isCorrect|correctOption|explanation|authorization|Bearer|score/);
  const html = renderToString(<>{player.props.content}{player.props.optionContent}</>);
  expect(html).toContain('Question one'); expect(html).toContain('One');
});
it('submitted and failed starts never mount a player or expose result content', async () => {
  const page = await TestPage({ params: Promise.resolve({ testId }), searchParams: Promise.resolve({}) });
  for (const result of [{ status: 'refused' }, { status: 'unavailable', reason: 'malformed' }, { status: 'available', data: { documentId: attemptId, attemptStatus: 'SUBMITTED' } }] as const) {
    vi.mocked(startOrResumeTest).mockResolvedValue(result);
    expect(await page.props.startAction({ testId, scope })).toEqual(result);
  }
});
