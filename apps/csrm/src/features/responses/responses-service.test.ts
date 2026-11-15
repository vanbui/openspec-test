import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * The participant's response service (17-11's operations; responses-service.ts), driven through a mocked generated
 * client: what each call sends on the wire, and how it reads what the server answers. The transport's own refusal
 * normaliser is the real one, so a served reason and RESPONSE_INCOMPLETE's issues cross exactly as in production.
 */

const put = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const get = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('../../lib/api/transport/server-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/transport/server-client')>();
  return { ...actual, createStrapiClient: vi.fn(async () => ({ GET: get, POST: post, PUT: put })) };
});

const { decideResponseItems, listResponseRounds, nominateRiskOwners, saveMyResponse, submitMyResponse } = await import('./responses-service');

afterEach(() => {
  for (const mock of [put, post, get]) mock.mockReset();
});

const draft = { schemaVersion: 1 as const, nothingToAdd: false, risks: [{ riskId: 'r1', controls: [], comment: 'Monthly reviews.' }] };
const mine = {
  round: { number: 1, openedAt: '2026-11-07T01:00:00.000Z', closedAt: null },
  status: 'draft',
  savedAt: '2026-11-07T02:00:00.000Z',
  submittedAt: null,
  nothingToAdd: false,
  carriedFromRound: null,
  draft,
  permittedRiskIds: ['r1'],
  people: [],
  assignedAnalystId: null,
};
const answered = (data: unknown) => ({ data: { data }, error: undefined, response: { status: 200 } });
const refusedWith = (status: number, error: unknown) => ({ data: undefined, error, response: { status } });

describe('the round a save or a submission is for (amendment item 4)', () => {
  it('sends the round the page shows with each save', async () => {
    put.mockResolvedValue(answered(mine));
    await expect(saveMyResponse('a1', { expectedSavedAt: null, draft, roundNumber: 1 })).resolves.toEqual({ data: mine, error: null });
    expect(put).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/my_response', {
      params: { path: { assessmentId: 'a1' } },
      body: { expectedSavedAt: null, draft, roundNumber: 1 },
    });
  });

  it('sends the round the page shows with each submission', async () => {
    post.mockResolvedValue(answered({ ...mine, status: 'submitted', submittedAt: '2026-11-07T03:00:00.000Z' }));
    await submitMyResponse('a1', { expectedSavedAt: mine.savedAt, roundNumber: 2 });
    expect(post).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/my_response/submit', {
      params: { path: { assessmentId: 'a1' } },
      body: { expectedSavedAt: mine.savedAt, roundNumber: 2 },
    });
  });

  it('refuses a round outside the contract’s 1 to 20 before any call', async () => {
    await expect(saveMyResponse('a1', { expectedSavedAt: null, draft, roundNumber: 21 })).resolves.toMatchObject({ data: null, error: { status: 400 } });
    await expect(submitMyResponse('a1', { expectedSavedAt: null, roundNumber: 0 })).resolves.toMatchObject({ data: null, error: { status: 400 } });
    expect(put).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('reads the server’s refusal of a round that is not open as RESPONSE_ROUND_NOT_OPEN', async () => {
    put.mockResolvedValue(refusedWith(409, { error: { status: 409, name: 'ConflictError', message: 'CSRM response round is not the open round.', details: { reason: 'RESPONSE_ROUND_NOT_OPEN' } } }));
    await expect(saveMyResponse('a1', { expectedSavedAt: null, draft, roundNumber: 1 })).resolves.toMatchObject({ data: null, error: { status: 409, reason: 'RESPONSE_ROUND_NOT_OPEN' } });
  });
});

/*
 * F1 (17-UI-SPEC §8.2; the control label rule, 10 §16.1): the server serves an added control's label as `{number} ·
 * {name}`, and a seeded name repeats the number (`8.24 — Use of cryptography`). The rounds read names the control by the
 * label rule, so a note reads `Added as 8.24 · Use of cryptography`, never `Added as 8.24 · 8.24 — Use of cryptography`.
 */
describe('the control an added proposal names (F1; §8.2)', () => {
  const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
  const decided = (documentId: string, position: number, controlLabel: string | null) => ({
    documentId,
    riskId: 'r1',
    position,
    kind: 'proposed-control',
    controlKey: `key-${documentId}`,
    title: 'Encrypt the customer records',
    description: null,
    controlStatus: 'Existing',
    owner: null,
    dueDate: null,
    evidence: null,
    reason: null,
    text: null,
    decision: {
      decision: controlLabel === null ? 'rejected' : 'accepted',
      reason: controlLabel === null ? 'Covered elsewhere.' : null,
      decidedBy: bob,
      decidedAt: '2026-11-08T02:00:00.000Z',
      changed: [],
      controlImplementationId: controlLabel === null ? null : `ci-${documentId}`,
      controlLabel,
      previousOwner: null,
    },
  });
  const rounds = (items: unknown[]) => ({
    rounds: [{
      round: { number: 1, openedAt: '2026-11-07T01:00:00.000Z', openedBy: bob, message: null, closedAt: '2026-11-08T01:00:00.000Z', closedBy: bob, askedCount: 1, submittedCount: 1 },
      responses: [{ documentId: 'response-1', responder: { documentId: 'jane-id', displayName: 'Jane Doe' }, parts: ['requestor'], former: false, submittedAt: '2026-11-07T03:00:00.000Z', nothingToAdd: false, items }],
    }],
  });
  const labels = async (items: unknown[]) => {
    get.mockResolvedValue(answered(rounds(items)));
    const result = await listResponseRounds('a1');
    expect(result.error).toBeNull();
    return result.data!.rounds[0]!.responses[0]!.items.map((item) => item.decision?.controlLabel);
  };

  it('names a control whose stored name repeats its number by the number once', async () => {
    expect(await labels([decided('i1', 1, '8.24 · 8.24 — Use of cryptography')])).toEqual(['8.24 · Use of cryptography']);
  });

  it('keeps a label that already names the number once, a number alone, and no label', async () => {
    expect(await labels([
      decided('i1', 1, 'APP-11 · Web application firewall'),
      decided('i2', 2, 'ACCESS-1a'),
      decided('i3', 3, null),
    ])).toEqual(['APP-11 · Web application firewall', 'ACCESS-1a', null]);
  });

  it('reads the rounds through the generated client’s literal path', async () => {
    await labels([]);
    expect(get).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/response_rounds', { params: { path: { assessmentId: 'a1' } } });
  });
});

/*
 * WD-10: the service's own reading of a refused submission and its own input checks, which the action tests reach only
 * through mocks.
 */
describe('a refused submission and what it still needs (WD-10)', () => {
  const incomplete = (issues: unknown) => refusedWith(409, { error: { status: 409, name: 'ConflictError', message: 'Incomplete.', details: { reason: 'RESPONSE_INCOMPLETE', issues } } });

  it('reads RESPONSE_INCOMPLETE’s issues from error.details.issues', async () => {
    const issues = [{ riskId: 'r1', key: 'k1', field: 'dueDate' }, { riskId: null, field: 'nothingToAdd' }];
    post.mockResolvedValue(incomplete(issues));
    await expect(submitMyResponse('a1', { expectedSavedAt: mine.savedAt, roundNumber: 1 })).resolves.toEqual({
      data: null,
      error: expect.objectContaining({ status: 409, reason: 'RESPONSE_INCOMPLETE' }),
      issues,
    });
  });

  it('carries no issues when the served issues are outside the contract, or the refusal is another reason', async () => {
    post.mockResolvedValue(incomplete([{ riskId: 'r1', key: 'k1', field: 'colour' }]));
    const malformed = await submitMyResponse('a1', { expectedSavedAt: mine.savedAt, roundNumber: 1 });
    expect(malformed).toMatchObject({ data: null, error: { status: 409, reason: 'RESPONSE_INCOMPLETE' } });
    expect(malformed).not.toHaveProperty('issues');
    post.mockResolvedValue(refusedWith(409, { error: { status: 409, name: 'ConflictError', message: 'Changed.', details: { reason: 'RESPONSE_CHANGED', issues: [{ riskId: null, field: 'nothingToAdd' }] } } }));
    const changed = await submitMyResponse('a1', { expectedSavedAt: mine.savedAt, roundNumber: 1 });
    expect(changed).toMatchObject({ data: null, error: { status: 409, reason: 'RESPONSE_CHANGED' } });
    expect(changed).not.toHaveProperty('issues');
  });

  it('reads a failed call, and an answer outside the contract, as a failure with no status and no issues', async () => {
    post.mockRejectedValue(new Error('socket hang up'));
    const lost = await submitMyResponse('a1', { expectedSavedAt: mine.savedAt, roundNumber: 1 });
    expect(lost.data).toBeNull();
    expect(lost.error).not.toHaveProperty('status');
    expect(lost).not.toHaveProperty('issues');
    post.mockResolvedValue(answered({ ...mine, status: 'archived' }));
    const mismatch = await submitMyResponse('a1', { expectedSavedAt: mine.savedAt, roundNumber: 1 });
    expect(mismatch.data).toBeNull();
    expect(mismatch.error).not.toHaveProperty('status');
    expect(mismatch).not.toHaveProperty('issues');
  });
});

describe('the service’s own input checks (WD-10)', () => {
  it('refuses a draft outside the closed envelope before any call', async () => {
    const extra = { ...draft, risks: [{ riskId: 'r1', controls: [{ key: 'k1', status: 'Planned', colour: 'red' }] }] } as unknown as typeof draft;
    await expect(saveMyResponse('a1', { expectedSavedAt: null, draft: extra, roundNumber: 1 })).resolves.toMatchObject({ data: null, error: { status: 400 } });
    await expect(saveMyResponse('a1', { expectedSavedAt: 'yesterday', draft, roundNumber: 1 })).resolves.toMatchObject({ data: null, error: { status: 400 } });
    expect(put).not.toHaveBeenCalled();
  });

  it('refuses decisions outside ResponseDecisionRequest before any call', async () => {
    const refusedBatches = [
      [{ itemId: 'i1', action: 'reject' as const }],
      [{ itemId: 'i1', action: 'reject' as const, reason: 'Out of scope.', accept: { controlId: 'c1' } }],
      [{ itemId: 'i1', action: 'accept' as const }, { itemId: 'i1', action: 'reject' as const, reason: 'Twice.' }],
      [{ itemId: 'i1', action: 'reject' as const, reason: 'x'.repeat(501) }],
      [],
    ];
    for (const decisions of refusedBatches) {
      await expect(decideResponseItems('a1', decisions)).resolves.toMatchObject({ data: null, error: { status: 400 } });
    }
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValue(answered({ applied: [{ itemId: 'i1', action: 'accept' }], unchanged: [] }));
    await decideResponseItems('a1', [{ itemId: 'i1', action: 'accept', accept: { controlId: 'c1' } }]);
    expect(post).toHaveBeenCalledWith('/v1/risk_assessments/{assessmentId}/response_decisions', { params: { path: { assessmentId: 'a1' } }, body: { decisions: [{ itemId: 'i1', action: 'accept', accept: { controlId: 'c1' } }] } });
  });

  it('refuses owner pairs outside RiskOwnerNominationRequest before any call', async () => {
    await expect(nominateRiskOwners('a1', [])).resolves.toMatchObject({ data: null, error: { status: 400 } });
    await expect(nominateRiskOwners('a1', [{ riskId: 'r1', ownerId: 'u1' }, { riskId: 'r1', ownerId: null }])).resolves.toMatchObject({ data: null, error: { status: 400 } });
    await expect(nominateRiskOwners('a1', Array.from({ length: 201 }, (_, index) => ({ riskId: `r${index}`, ownerId: null })))).resolves.toMatchObject({ data: null, error: { status: 400 } });
    expect(put).not.toHaveBeenCalled();
  });
});
