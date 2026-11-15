import { TestIntroductionView } from '@/features/tests/test-view';
import { TestPlayer } from '@/features/tests/test-player';
import { testPlayerContent } from '@/features/tests/test-player-content';
import { startOrResumeTest, saveTestAnswers, submitTest } from '@/features/tests/test-actions';
import type { StartInput } from '@/features/tests/test-schema';
async function openPlayer(input: StartInput) {
  'use server';
  const result = await startOrResumeTest(input);
  if (result.status !== 'available') return result;
  const { admission, ...receipt } = result.data;
  if (receipt.attemptStatus === 'SUBMITTED') return { status: 'available' as const, data: receipt };
  if (!admission) return { status: 'unavailable' as const, reason: 'malformed' as const };
  return { status: 'available' as const, data: { ...receipt, player: <TestPlayer key={admission.attemptId} scope={input.scope} admission={admission} {...testPlayerContent(admission.definition)} saveAction={saveTestAnswers} submitAction={submitTest} /> } };
}
export default async function TestPage({ params, searchParams }: { params: Promise<{ testId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <TestIntroductionView testId={(await params).testId} query={await searchParams} startAction={openPlayer} />;
}
