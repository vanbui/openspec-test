import { afterEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const createStrapiClient = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
/*
 * The real normalizeTransportError, so a refusal's closed reason (ACCEPTANCE_ROUND_NOT_OPEN, CONTEST_POINT_CLOSED …)
 * is proven to cross this seam as the actions branch on it. Only the client and the parser error (whose wording depends
 * on NODE_ENV) are stood in for.
 */
vi.mock('@/lib/api/transport/server-client', async (importOriginal) => ({
  createStrapiClient,
  normalizeTransportError: (await importOriginal<typeof import('@/lib/api/transport/server-client')>()).normalizeTransportError,
  normalizeResponseParserError: (operation: string) => ({
    data: null,
    error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation },
  }),
}));

import { contestPointDetailSchema, contestPointResponseSchema } from './contest-schema';
import * as service from './contest-service';

/*
 * Phase 17.2 (17.2-10; D-02, D-26): the contest points' typed layer. Every call names its literal contract path through
 * the generated client, the response is read by its closed parser, and a refusal crosses as its status and closed reason
 * only. The fixture is the contract's ContestPointDetail (the specification publishes no example for it), with every key
 * the contract requires and no other.
 */

afterEach(() => {
  get.mockReset();
  post.mockReset();
  createStrapiClient.mockReset();
});

function useMockClient(): void {
  createStrapiClient.mockResolvedValue({ GET: get, POST: post });
}

const detail = {
  number: 3,
  status: 'open',
  target: {
    kind: 'risk-field',
    field: 'treatmentPlan',
    key: 'risk:risk-2:treatmentPlan',
    label: 'R-002 · Treatment plan',
    riskId: 'risk-2',
    riskNumber: 'R-002',
    controlImplementationId: null,
    controlName: null,
  },
  leftAssessment: false,
  reason: 'The plan names no owner for the firewall change.',
  raisedBy: { name: 'Riley Chen' },
  raiserParts: ['risk-owner'],
  roundNumber: 1,
  raisedAt: '2026-11-16T01:00:00.000Z',
  latestAnswer: null,
  replyCount: 0,
  followsUpNumber: null,
  snapshot: { fields: [{ key: 'treatmentPlan', value: 'Replace the edge firewall.' }], controlImplementations: [] },
  comparison: {
    fields: [{ key: 'treatmentPlan', state: 'unchanged', before: 'Replace the edge firewall.', after: 'Replace the edge firewall.' }],
    controlImplementations: [],
    nothingChanged: true,
  },
  thread: { entries: [], earlierCount: 0 },
  viewerActs: {
    reply: { allowed: true },
    answer: { allowed: false, reason: 'NOT_A_PARTICIPANT', outcomes: [] },
    resolve: { allowed: false, reason: 'CONTEST_POINT_NOT_ANSWERED' },
    withdraw: { allowed: true },
    undo: { allowed: true, until: '2026-11-16T01:02:00.000Z' },
  },
} as const;

const raise = {
  roundNumber: 1,
  target: { kind: 'risk-field', field: 'treatmentPlan', riskId: 'risk-2' },
  reason: '  The plan names no owner for the firewall change.  ',
} as const;

describe('the contest point parser (17.2-10 Task 1)', () => {
  it('accepts the contract’s ContestPointDetail and its response', () => {
    expect(contestPointDetailSchema.parse(detail)).toEqual(detail);
    expect(contestPointResponseSchema.parse({ data: detail })).toEqual({ data: detail });
  });

  it('refuses a status, a target kind or a part outside the closed lists, and any other key', () => {
    expect(contestPointDetailSchema.safeParse({ ...detail, status: 'closed' }).success).toBe(false);
    expect(contestPointDetailSchema.safeParse({ ...detail, target: { ...detail.target, kind: 'questionnaire' } }).success).toBe(false);
    expect(contestPointDetailSchema.safeParse({ ...detail, raiserParts: ['reviewer'] }).success).toBe(false);
    expect(contestPointDetailSchema.safeParse({ ...detail, withdrawnBy: 'Bob' }).success).toBe(false);
    expect(contestPointResponseSchema.safeParse({ data: detail, meta: {} }).success).toBe(false);
  });

  it('takes a 2,000-character reason and refuses 2,001', () => {
    expect(contestPointDetailSchema.safeParse({ ...detail, reason: 'r'.repeat(2_000) }).success).toBe(true);
    expect(contestPointDetailSchema.safeParse({ ...detail, reason: 'r'.repeat(2_001) }).success).toBe(false);
  });
});

describe('raiseContestPoint (17.2-10 Task 1)', () => {
  it('raises through the generated path with the trimmed reason and returns the parsed point', async () => {
    useMockClient();
    post.mockResolvedValueOnce({ data: { data: detail }, error: undefined, response: { status: 201 } });
    await expect(service.raiseContestPoint('assessment-1', raise)).resolves.toEqual({ data: detail, error: null });
    expect(post).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/contest_points', {
      params: { path: { assessmentId: 'assessment-1' } },
      body: { roundNumber: 1, target: { kind: 'risk-field', field: 'treatmentPlan', riskId: 'risk-2' }, reason: 'The plan names no owner for the firewall change.' },
    });
  });

  it('carries a follow-up point number when the raise follows one up', async () => {
    useMockClient();
    post.mockResolvedValueOnce({ data: { data: { ...detail, followsUpNumber: 1 } }, error: undefined, response: { status: 201 } });
    await service.raiseContestPoint('assessment-1', { ...raise, followsUpPointNumber: 1 });
    expect(post.mock.calls[0]![1].body.followsUpPointNumber).toBe(1);
  });

  it('keeps a refusal’s status and closed reason, and nothing of the served message', async () => {
    useMockClient();
    post.mockResolvedValueOnce({
      data: undefined,
      error: { error: { status: 409, name: 'ConflictError', message: 'raw', details: { reason: 'ACCEPTANCE_ROUND_NOT_OPEN' } } },
      response: { status: 409 },
    });
    const result = await service.raiseContestPoint('assessment-1', raise);
    expect(result.data).toBeNull();
    expect(result.error).toMatchObject({ status: 409, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' });
    expect(JSON.stringify(result.error)).not.toContain('raw');
  });

  it('names the operation when a 201 falls outside the contract', async () => {
    useMockClient();
    post.mockResolvedValueOnce({ data: { data: { ...detail, status: 'closed' } }, error: undefined, response: { status: 201 } });
    await expect(service.raiseContestPoint('assessment-1', raise)).resolves.toMatchObject({ data: null, error: { kind: 'response-contract-mismatch', operation: 'raiseContestPoint' } });
  });

  it('refuses input outside the contract as a 400 without calling Strapi', async () => {
    useMockClient();
    for (const body of [
      { ...raise, reason: '   ' },
      { ...raise, reason: 'r'.repeat(2_001) },
      { ...raise, roundNumber: 0 },
      { ...raise, target: { kind: 'questionnaire' } },
      { ...raise, target: { kind: 'risk-field', field: 'riskTitle', riskId: 'risk-2' } },
      { ...raise, extra: true },
    ]) {
      await expect(service.raiseContestPoint('assessment-1', body as never)).resolves.toMatchObject({ data: null, error: { status: 400 } });
    }
    await expect(service.raiseContestPoint('', raise)).resolves.toMatchObject({ data: null, error: { status: 400 } });
    expect(post).not.toHaveBeenCalled();
  });

  it('answers a network failure as the transport’s retryable error', async () => {
    useMockClient();
    post.mockRejectedValueOnce(new TypeError('fetch failed'));
    const result = await service.raiseContestPoint('assessment-1', raise);
    expect(result.data).toBeNull();
    expect(result.error?.status).toBeUndefined();
  });
});

describe('the contest service’s parity registration (17.2-10, F-W6)', () => {
  it('exports responseParserModule in acceptance-service.ts’s form', () => {
    expect(service.responseParserModule.modulePath).toBe('features/contest-points/contest-service.ts');
    expect(service.responseParserModule.mode).toBe('parsers');
    expect(service.responseParserModule.parsers).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'raiseContestPoint', component: 'ContestPointResponse' }),
    ]));
  });
});

/* 17.2-10 Task 2 (D-05, D-07 to D-11, D-16): every other contest operation through its literal path and closed parser. */
const summary = (({ snapshot: _s, comparison: _c, thread: _t, viewerActs: _v, ...rest }) => rest)(detail);
const reply = {
  sequence: 4,
  kind: 'reply',
  authorName: 'Riley Chen',
  authorParts: ['risk-owner'],
  body: 'The vendor owns the change window.',
  answerOutcome: null,
  viaUndo: false,
  postedAt: '2026-11-16T02:00:00.000Z',
  replacedAt: null,
} as const;
const answer = { ...reply, sequence: 5, kind: 'answer', authorName: 'Sam Analyst', authorParts: ['security-analyst'], body: 'The plan stays.', answerOutcome: 'kept' } as const;
const list = { data: [summary], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, counts: { open: 1, answered: 0, closed: 2 } } };
const round = {
  number: 1,
  openedAt: '2026-11-10T01:00:00.000Z',
  openedBy: { documentId: 'sam-id', displayName: 'Sam Analyst' },
  message: null,
  closedAt: '2026-11-16T03:00:00.000Z',
  closedBy: { documentId: 'riley-id', displayName: 'Riley Chen' },
  outcome: 'returned',
  outcomeReason: 'Point 3 needs an owner.',
  closedByParts: ['risk-owner'],
} as const;
const ok = (data: unknown, status = 200) => ({ data, error: undefined, response: { status } });

describe('the other contest operations (17.2-10 Task 2)', () => {
  it('lists the points with the panel filter serialised as the contract’s query', async () => {
    useMockClient();
    get.mockResolvedValueOnce(ok(list));
    await expect(service.listContestPoints('assessment-1', { points: 'open', round: 2, mine: true, target: 'risk:risk-2' })).resolves.toEqual({
      data: { points: [summary], pagination: list.meta.pagination, counts: list.meta.counts },
      error: null,
    });
    expect(get).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/contest_points', {
      params: { path: { assessmentId: 'assessment-1' }, query: { status: 'open', round: 2, mine: 'true', target: 'risk:risk-2' } },
    });
    get.mockResolvedValueOnce(ok(list));
    await service.listContestPoints('assessment-1', { points: 'all', mine: false });
    expect(get.mock.calls[1]![1]).toEqual({ params: { path: { assessmentId: 'assessment-1' }, query: { status: 'all' } } });
  });

  it('reads one point with a page of its thread', async () => {
    useMockClient();
    get.mockResolvedValueOnce(ok({ data: { ...detail, thread: { entries: [reply, answer], earlierCount: 3 } } }));
    const result = await service.getContestPoint('assessment-1', 3, { entriesBefore: 4, entriesPageSize: 20 });
    expect(result.data?.thread).toEqual({ entries: [reply, answer], earlierCount: 3 });
    expect(get).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}', {
      params: { path: { assessmentId: 'assessment-1', pointNumber: 3 }, query: { entriesBefore: 4, entriesPageSize: 20 } },
    });
  });

  it('replies and answers, each returning its parsed entry', async () => {
    useMockClient();
    post.mockResolvedValueOnce(ok({ data: reply }, 201)).mockResolvedValueOnce(ok({ data: answer }, 201));
    await expect(service.replyToContestPoint('assessment-1', 3, { body: ' The vendor owns the change window. ', expectedSequence: 3 })).resolves.toEqual({ data: reply, error: null });
    await expect(service.answerContestPoint('assessment-1', 3, { outcome: 'kept', body: 'The plan stays.', expectedSequence: 4 })).resolves.toEqual({ data: answer, error: null });
    expect(post.mock.calls[0]).toEqual(['/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies', {
      params: { path: { assessmentId: 'assessment-1', pointNumber: 3 } }, body: { body: 'The vendor owns the change window.', expectedSequence: 3 },
    }]);
    expect(post.mock.calls[1]![0]).toBe('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers');
  });

  it('resolves, withdraws (with the raise’s Undo) and undoes, each returning the parsed point', async () => {
    useMockClient();
    post.mockResolvedValue(ok({ data: detail }));
    await expect(service.resolveContestPoint('assessment-1', 3, { expectedSequence: 5 })).resolves.toEqual({ data: detail, error: null });
    await service.withdrawContestPoint('assessment-1', 3, { expectedSequence: 0, viaUndo: true });
    await service.undoContestPointAct('assessment-1', 3, { expectedSequence: 6 });
    expect(post.mock.calls.map(([path, options]) => [path, options.body])).toEqual([
      ['/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve', { expectedSequence: 5 }],
      ['/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw', { expectedSequence: 0, viaUndo: true }],
      ['/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo', { expectedSequence: 6 }],
    ]);
  });

  it('sends the round back through the one round parser, with a blank message sent as none', async () => {
    useMockClient();
    post.mockResolvedValueOnce(ok({ data: round })).mockResolvedValueOnce(ok({ data: { ...round, outcomeReason: null } }));
    await expect(service.returnAcceptanceRound('assessment-1', 1, { message: '  Point 3 needs an owner.  ' })).resolves.toEqual({ data: round, error: null });
    await service.returnAcceptanceRound('assessment-1', 1, { message: '   ' });
    expect(post.mock.calls[0]).toEqual(['/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return', {
      params: { path: { assessmentId: 'assessment-1', roundNumber: 1 } }, body: { message: 'Point 3 needs an owner.' },
    }]);
    expect(post.mock.calls[1]![1].body).toEqual({});
  });

  it('refuses input outside the contract as a 400 without calling Strapi', async () => {
    useMockClient();
    const refusals = await Promise.all([
      service.listContestPoints('assessment-1', { points: 'closed-ish' as never }),
      service.getContestPoint('assessment-1', 0),
      service.getContestPoint('assessment-1', 3, { entriesPageSize: 51 }),
      service.replyToContestPoint('assessment-1', 3, { body: ' ', expectedSequence: 0 }),
      service.replyToContestPoint('assessment-1', 3, { body: 'r'.repeat(5_001), expectedSequence: 0 }),
      service.answerContestPoint('assessment-1', 3, { outcome: 'rejected' as never, body: 'No.', expectedSequence: 0 }),
      service.resolveContestPoint('assessment-1', 3, { expectedSequence: -1 }),
      service.resolveContestPoint('assessment-1', 3, { expectedSequence: 1, viaUndo: true } as never),
      service.undoContestPointAct('assessment-1', 3, { expectedSequence: 1.5 }),
      /* WD-04: ContestUndoRequest.expectedSequence is minimum 1, the undone resolution or withdrawal; the raise is 0. */
      service.undoContestPointAct('assessment-1', 3, { expectedSequence: 0 }),
      service.returnAcceptanceRound('assessment-1', 0, {}),
      service.returnAcceptanceRound('assessment-1', 1, { message: 'm'.repeat(2_001) }),
    ]);
    for (const result of refusals) expect(result).toMatchObject({ data: null, error: { status: 400 } });
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('names each operation when its response falls outside the contract', async () => {
    useMockClient();
    get.mockResolvedValueOnce(ok({ ...list, data: [{ ...summary, status: 'closed' }] }));
    await expect(service.listContestPoints('assessment-1')).resolves.toMatchObject({ error: { operation: 'listContestPoints' } });
    post.mockResolvedValueOnce(ok({ data: { ...reply, kind: 'comment' } }, 201));
    await expect(service.replyToContestPoint('assessment-1', 3, { body: 'x', expectedSequence: 0 })).resolves.toMatchObject({ error: { operation: 'replyToContestPoint' } });
    post.mockResolvedValueOnce(ok({ data: { ...round, outcome: 'rejected' } }));
    await expect(service.returnAcceptanceRound('assessment-1', 1, {})).resolves.toMatchObject({ error: { operation: 'returnAcceptanceRound' } });
  });

  it('registers every contest response for the parity guard, the send back through the one round parser', async () => {
    const { acceptanceRoundResponseSchema } = await import('@/features/review/review-schema');
    const labels = Object.fromEntries(service.responseParserModule.parsers.map((entry) => [entry.label, entry.component]));
    expect(labels).toEqual({
      raiseContestPoint: 'ContestPointResponse',
      listContestPoints: 'ContestPointListResponse',
      getContestPoint: 'ContestPointResponse',
      replyToContestPoint: 'ContestEntryResponse',
      answerContestPoint: 'ContestEntryResponse',
      resolveContestPoint: 'ContestPointResponse',
      withdrawContestPoint: 'ContestPointResponse',
      undoContestPointAct: 'ContestPointResponse',
      returnAcceptanceRound: 'AcceptanceRoundResponse',
    });
    expect(service.responseParserModule.parsers.find((entry) => entry.label === 'returnAcceptanceRound')?.parser).toBe(acceptanceRoundResponseSchema);
  });
});
