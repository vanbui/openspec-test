import { afterEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
const createStrapiClient = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('@/lib/api/transport/server-client', async (importOriginal) => ({
  createStrapiClient,
  normalizeTransportError: (await importOriginal<typeof import('@/lib/api/transport/server-client')>()).normalizeTransportError,
  normalizeResponseParserError: (operation: string) => ({
    data: null,
    error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation },
  }),
}));

import { assessmentHistoryResponseSchema, assessmentHistorySchema, HISTORY_EVENT_KINDS } from './history-schema';
import * as service from './history-service';

/*
 * Phase 17.2 (17.2-10 Task 3; D-15, D-19, D-20; ASSESS-26): the assessment history's typed read. The parser takes every
 * event kind the contract publishes, exactly as the contract declares HistoryEventView (one closed object whose kind
 * names which optional keys it carries), and refuses an unknown kind or key.
 */

afterEach(() => {
  get.mockReset();
  createStrapiClient.mockReset();
});

const AT = '2026-11-16T01:00:00.000Z';
const base = { at: AT, actorName: 'Sam Analyst', parts: ['security-analyst'], roundNumber: 1 };
const comparison = { fields: [{ key: 'residualRating', state: 'changed', before: 'High', after: 'Moderate' }], controlImplementations: [], nothingChanged: false };
const decision = { act: 'decide', choice: 'Accept', revision: 1, roundNumber: 1, approvesOwnerName: null };

/** One event of every kind the contract publishes, each with the keys its kind carries. */
const eventsByKind: Record<string, Record<string, unknown>> = {
  'response-round-opened': { message: 'Please confirm the owners.' },
  'response-submitted': {},
  'response-round-closed': {},
  'acceptance-round-opened': { message: null },
  'acceptance-round-recalled': { reason: 'R-002 needs a new control.' },
  'acceptance-round-returned': { message: 'Point 3 needs an owner.' },
  'acceptance-round-completed': {},
  'decision-recorded': { riskId: 'risk-2', riskNumber: 'R-002', decision },
  'decision-voided': { riskId: 'risk-2', riskNumber: 'R-002', decision, voidCause: 'risk-changed', comparison },
  'contest-point-raised': { pointNumber: 3, targetLabel: 'R-002 · Treatment plan', text: 'No owner is named.' },
  'contest-point-replied': { pointNumber: 3, targetLabel: 'R-002 · Treatment plan', text: 'The vendor owns it.' },
  'contest-point-answered': { pointNumber: 3, targetLabel: null, text: 'Kept as planned.', answerOutcome: 'kept' },
  'contest-point-resolved': { pointNumber: 3, targetLabel: 'R-002 · Treatment plan', viaUndo: false },
  'contest-point-withdrawn': { pointNumber: 4, targetLabel: 'Assessment details · Summary', viaUndo: true },
  'contest-point-undone': { pointNumber: 3, targetLabel: 'R-002 · Treatment plan', undoneKind: 'resolved' },
  'review-logged': { reviewAction: 'reviewed', riskId: null, riskNumber: null },
  'rework-risks-changed': { changedRisks: [{ riskId: 'risk-2', riskNumber: 'R-002' }] },
};
const events = Object.entries(eventsByKind).map(([kind, keys]) => ({ kind, ...base, ...keys }));
const history = {
  windows: [
    { kind: 'round', round: { kind: 'acceptance', number: 2, outcome: null, openedAt: AT, closedAt: null }, between: null, events: [events[0]] },
    { kind: 'between', round: { kind: 'acceptance', number: 1, outcome: 'returned', openedAt: AT, closedAt: AT }, between: { fromRoundNumber: 1, toRoundNumber: 2 }, events },
  ],
  earlierWindowCount: 3,
};

describe('the history parser (17.2-10 Task 3)', () => {
  it('accepts a window holding an event of every kind the contract publishes', () => {
    expect(HISTORY_EVENT_KINDS).toHaveLength(17);
    expect([...HISTORY_EVENT_KINDS].sort()).toEqual(Object.keys(eventsByKind).sort());
    expect(assessmentHistorySchema.parse(history)).toEqual(history);
  });

  it('refuses an unknown event kind, window kind, part or key', () => {
    const withEvent = (event: Record<string, unknown>) => ({ ...history, windows: [{ ...history.windows[0], events: [event] }] });
    expect(assessmentHistorySchema.safeParse(withEvent({ ...events[0], kind: 'contest-point-disputed' })).success).toBe(false);
    expect(assessmentHistorySchema.safeParse(withEvent({ ...events[0], parts: ['reviewer'] })).success).toBe(false);
    expect(assessmentHistorySchema.safeParse(withEvent({ ...events[0], fingerprint: 'abc' })).success).toBe(false);
    expect(assessmentHistorySchema.safeParse({ ...history, windows: [{ ...history.windows[0], kind: 'gap' }] }).success).toBe(false);
    expect(assessmentHistoryResponseSchema.safeParse({ data: history, meta: {} }).success).toBe(false);
  });
});

describe('getAssessmentHistory (17.2-10 Task 3)', () => {
  it('reads through the generated path with rounds and show, and returns the parsed history', async () => {
    createStrapiClient.mockResolvedValue({ GET: get });
    get.mockResolvedValueOnce({ data: { data: history }, error: undefined, response: { status: 200 } });
    await expect(service.getAssessmentHistory('assessment-1', { rounds: 'all', show: 'contest-points' })).resolves.toEqual({ data: history, error: null });
    expect(get).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/history', {
      params: { path: { assessmentId: 'assessment-1' }, query: { rounds: 'all', show: 'contest-points' } },
    });
  });

  it('sends no query for the defaults, and refuses another value as a 400 without calling Strapi', async () => {
    createStrapiClient.mockResolvedValue({ GET: get });
    get.mockResolvedValueOnce({ data: { data: history }, error: undefined, response: { status: 200 } });
    await service.getAssessmentHistory('assessment-1');
    expect(get).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/history', { params: { path: { assessmentId: 'assessment-1' } } });
    for (const query of [{ rounds: 'oldest' }, { show: 'decisions' }, { rounds: 'all', extra: 1 }]) {
      await expect(service.getAssessmentHistory('assessment-1', query as never)).resolves.toMatchObject({ data: null, error: { status: 400 } });
    }
    await expect(service.getAssessmentHistory(' ')).resolves.toMatchObject({ data: null, error: { status: 400 } });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('keeps a 404 as the transport’s status and names the operation for a response outside the contract', async () => {
    createStrapiClient.mockResolvedValue({ GET: get });
    get.mockResolvedValueOnce({ data: undefined, error: { error: { status: 404, name: 'NotFoundError', message: 'raw', details: {} } }, response: { status: 404 } });
    await expect(service.getAssessmentHistory('assessment-1')).resolves.toMatchObject({ data: null, error: { status: 404 } });
    get.mockResolvedValueOnce({ data: { data: { ...history, earlierWindowCount: -1 } }, error: undefined, response: { status: 200 } });
    await expect(service.getAssessmentHistory('assessment-1')).resolves.toMatchObject({ data: null, error: { kind: 'response-contract-mismatch', operation: 'getAssessmentHistory' } });
  });

  it('registers its response for the parity guard in acceptance-service.ts’s form', () => {
    expect(service.responseParserModule).toMatchObject({ modulePath: 'features/assessment-history/history-service.ts', mode: 'parsers' });
    expect(service.responseParserModule.parsers.map((entry) => [entry.label, entry.component])).toEqual([['getAssessmentHistory', 'AssessmentHistoryResponse']]);
  });
});
