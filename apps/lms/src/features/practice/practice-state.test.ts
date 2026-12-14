import { describe, expect, it } from 'vitest';
import { beginAnswer, choose, initialPracticeState, nextQuestion, settleAnswer } from './practice-state';
import { dueItems } from './practice-schema';
import { acknowledgement, settledAcknowledgement, set } from './practice-test-data';
const due = dueItems([set])[0];
describe('practice state', () => {
  it('does not record or advance without explicit selection and acknowledgment', () => {
    expect(beginAnswer(initialPracticeState, due, () => 'id')).toBe(initialPracticeState);
    expect(nextQuestion(initialPracticeState)).toBe(initialPracticeState);
  });
  it('preserves the exact body and request identifier through transport and rate-limit retries', () => {
    const selected = choose(initialPracticeState, 0, false);
    const recording = beginAnswer(selected, due, () => 'first');
    expect(beginAnswer(recording, due, () => 'duplicate')).toBe(recording);
    const retry = settleAnswer(recording, { status: 'unavailable', reason: 'network' });
    expect(nextQuestion(retry)).toBe(retry);
    expect(choose(retry, 1, false)).toBe(retry);
    const replay = beginAnswer(retry, due, () => 'must-not-use');
    expect(replay.pending).toBe(recording.pending);
    const limited = settleAnswer(replay, { status: 'rate-limited', retryAt: 100 });
    expect(beginAnswer(limited, due, () => 'must-not-use', 99)).toBe(limited);
    expect(beginAnswer(limited, due, () => 'must-not-use', 100).pending).toBe(recording.pending);
  });
  it.each(['refused', 'expired', 'not-found'] as const)('clears sensitive state on %s', status => {
    const recording = beginAnswer(choose(initialPracticeState, 1, false), due, () => 'id');
    expect(settleAnswer(recording, { status })).toEqual({ ...initialPracticeState, phase: 'refused' });
  });
  it('counts acknowledgments once and creates a new request only for a deliberate next answer', () => {
    const recording = beginAnswer(choose(initialPracticeState, 0, false), due, () => 'first');
    const ack = settleAnswer(recording, { status: 'available', data: settledAcknowledgement });
    expect(ack.recorded).toBe(1);
    expect(settleAnswer(ack, { status: 'available', data: settledAcknowledgement })).toBe(ack);
    const next = nextQuestion(ack);
    expect(next.index).toBe(1); expect(next.selected).toEqual([]); expect(next.pending).toBeUndefined();
    expect(beginAnswer(choose(next, 1, false), dueItems([set])[1], () => 'second').pending?.requestId).toBe('second');
  });
  it('single and multiple choice selection retain domain semantics', () => {
    expect(choose(choose(initialPracticeState, 0, false), 1, false).selected).toEqual([1]);
    expect(choose(choose(choose(initialPracticeState, 1, true), 0, true), 1, true).selected).toEqual([0]);
  });
  it('blocks absent required media and impossible selection counts', () => {
    const selected = { ...initialPracticeState, selected: [0, 1] };
    expect(beginAnswer(selected, due, () => 'id')).toBe(selected);
    const media = { ...due, item: { ...due.item, question: { ...due.item.question, images: [{ documentId: 'f'.repeat(24) }] } } };
    expect(beginAnswer(choose(initialPracticeState, 0, false), media, () => 'id').pending).toBeUndefined();
  });
});
