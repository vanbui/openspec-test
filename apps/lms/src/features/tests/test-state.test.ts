import { describe, expect, it } from 'vitest';
import { offlineInstruction, testStateView } from './test-state';

const now = new Date('2026-12-01T00:00:00Z');
const id = 't'.repeat(24), attemptId = 'a'.repeat(24);
const test = (ownAttempt: unknown, extra: Record<string, unknown> = {}) => ({ documentId: id, deliveryMode: 'ONLINE' as const, ownAttempt, ...extra }) as never;

describe('testStateView (UI16-02)', () => {
  it('keeps the server priority and never offers Start on a missed or closed test', () => {
    expect(testStateView(test({ state: 'SUBMITTED', attemptId, score: 60, submittedAt: null }, { endDate: '2026-12-05T00:00:00Z' }), now))
      .toMatchObject({ personal: { label: 'Submitted' }, availability: { label: '60%' }, href: `/tests/${id}/result`, actionLabel: 'View result', actionable: false });
    expect(testStateView(test({ state: 'IN_PROGRESS', attemptId }, { endDate: '2026-11-01T00:00:00Z' }), now))
      .toMatchObject({ personal: { label: 'In progress' }, availability: { label: 'Closed' }, actionLabel: 'Resume test', actionable: true });
    const missed = testStateView(test({ state: 'MISSED' }), now);
    expect([missed.personal.label, missed.href, missed.actionable]).toEqual(['Missed', undefined, false]);
    const closed = testStateView(test({ state: 'NOT_STARTED' }, { endDate: '2026-11-01T00:00:00Z' }), now);
    expect([closed.personal.label, closed.availability?.label, closed.href]).toEqual(['Not started', 'Closed', undefined]);
  });
  it('separates availability from personal state and treats offline work as an instruction', () => {
    expect(testStateView(test({ state: 'NOT_STARTED' }, { startDate: '2026-12-02T00:00:00Z' }), now)).toMatchObject({ availability: { tone: 'info' }, actionLabel: 'View test' });
    expect(testStateView(test({ state: 'NOT_STARTED' }), now)).toMatchObject({ availability: { label: 'Open' }, actionLabel: 'Start test' });
    const offline = testStateView(test({ state: 'NOT_STARTED' }, { deliveryMode: 'OFFLINE' }), now);
    expect([offline.href, offline.note, offline.availability?.label]).toEqual([undefined, offlineInstruction, 'Offline']);
    expect(testStateView(test({ state: 'SUBMITTED', attemptId, score: null, submittedAt: null }, { deliveryMode: 'OFFLINE' }), now).href).toBe(`/tests/${id}/result`);
  });
  it('shows unavailable rather than guessing when the own state is missing', () => {
    expect(testStateView(test(undefined), now)).toMatchObject({ personal: { label: 'Test status unavailable' }, actionable: false });
    expect(testStateView(test(undefined), now).href).toBeUndefined();
  });
});
