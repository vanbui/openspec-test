import type { DueItem, PracticeAnswer } from './practice-schema';
import type { SafeMathHtml } from '@idambox/math-markdown/render-math-markdown';
import { hasRequiredMedia } from './practice-schema';
import type { PracticeOutcome } from './practice-service';
export type PracticeState = { index: number; recorded: number; selected: number[]; pending?: PracticeAnswer; phase: 'choosing' | 'recording' | 'retry' | 'acknowledged' | 'refused'; correct?: boolean; explanationHtml?: SafeMathHtml | null; retryAt?: number };
export const initialPracticeState: PracticeState = { index: 0, recorded: 0, selected: [], phase: 'choosing' };
export function choose(state: PracticeState, index: number, multiple: boolean): PracticeState {
  if (state.phase !== 'choosing') return state;
  return { ...state, selected: multiple ? state.selected.includes(index) ? state.selected.filter(i => i !== index) : [...state.selected, index].sort((a, b) => a - b) : [index] };
}
export function beginAnswer(state: PracticeState, due: DueItem, requestId: () => string, now = Date.now(), mediaReady = false): PracticeState {
  if (!['choosing', 'retry'].includes(state.phase) || (state.retryAt && state.retryAt > now) || !state.selected.length || (hasRequiredMedia(due.item.question) && !mediaReady) || state.selected.some(i => i < 0 || i >= due.item.question.options.length) || (due.item.question.answerMode === 'SINGLE' && state.selected.length !== 1)) return state;
  const pending = state.pending ?? { questionSetId: due.questionSetId, itemId: due.item.documentId, questionId: due.item.question.documentId, selectedOptionIndices: [...state.selected], requestId: requestId() };
  return { ...state, pending, phase: 'recording', retryAt: undefined };
}
export function settleAnswer(state: PracticeState, outcome: PracticeOutcome): PracticeState {
  if (state.phase !== 'recording') return state;
  if (['refused', 'expired', 'not-found'].includes(outcome.status)) return { ...initialPracticeState, phase: 'refused' };
  if (outcome.status !== 'available') return { ...state, phase: 'retry', retryAt: outcome.status === 'rate-limited' ? outcome.retryAt : undefined };
  return { ...state, phase: 'acknowledged', correct: outcome.data.isCorrect, explanationHtml: outcome.data.explanationHtml, recorded: state.recorded + 1 };
}
export function nextQuestion(state: PracticeState): PracticeState {
  return state.phase === 'acknowledged' ? { ...initialPracticeState, index: state.index + 1, recorded: state.recorded } : state;
}
