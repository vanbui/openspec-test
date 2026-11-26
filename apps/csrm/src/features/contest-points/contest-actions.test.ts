import { afterEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const createStrapiClient = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath }));
/* A mocked client under the real service and the real normalizeTransportError: the whole typed path but the network. */
vi.mock('@/lib/api/transport/server-client', async (importOriginal) => ({
  createStrapiClient,
  normalizeTransportError: (await importOriginal<typeof import('@/lib/api/transport/server-client')>()).normalizeTransportError,
  normalizeResponseParserError: (operation: string) => ({
    data: null,
    error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation },
  }),
}));

import * as actions from './contest-actions';

/*
 * Phase 17.2 (17.2-10; D-02, D-06, D-19, D-26; 17.2-UI-SPEC §3.2, §12 W1): the contest Server Actions. Each validates
 * its input with a closed schema, calls one typed service operation once, revalidates both assessment pages and both
 * history routes after a write, and answers a refusal with family W's sentence and kind and the closed reason, never
 * Strapi's message. Strapi decides who may act.
 */

const detail = {
  number: 3,
  status: 'open',
  target: { kind: 'risk-field', field: 'treatmentPlan', key: 'risk:risk-2:treatmentPlan', label: 'R-002 · Treatment plan', riskId: 'risk-2', riskNumber: 'R-002', controlImplementationId: null, controlName: null },
  leftAssessment: false,
  reason: 'The plan names no owner for the firewall change.',
  raisedBy: { name: 'Riley Chen' },
  raiserParts: ['risk-owner'],
  roundNumber: 1,
  raisedAt: '2026-11-16T01:00:00.000Z',
  latestAnswer: null,
  replyCount: 0,
  followsUpNumber: null,
  snapshot: null,
  comparison: null,
  thread: { entries: [], earlierCount: 0 },
  viewerActs: {
    reply: { allowed: true },
    answer: { allowed: false, reason: 'NOT_A_PARTICIPANT', outcomes: [] },
    resolve: { allowed: false, reason: 'CONTEST_POINT_NOT_ANSWERED' },
    withdraw: { allowed: true },
    undo: { allowed: true, until: '2026-11-16T01:02:00.000Z' },
  },
} as const;

const raiseInput = {
  assessmentId: 'assessment-1',
  roundNumber: 1,
  target: { kind: 'risk-field', field: 'treatmentPlan', riskId: 'risk-2' },
  reason: 'The plan names no owner for the firewall change.',
  targetLabel: 'R-002 · Treatment plan',
} as const;

const refused = (status: number, reason?: string) => ({
  data: undefined,
  error: { error: { status, name: 'Error', message: 'raw server text', details: reason ? { reason } : {} } },
  response: { status },
});

/* A 409 CONTEST_POINT_LIMIT with the bound it names (ContestPointLimitErrorResponse). */
const limitRefused = (limit: 'per-person' | 'per-round' | 'replies') => ({
  data: undefined,
  error: { error: { status: 409, name: 'ConflictError', message: 'raw server text', details: { reason: 'CONTEST_POINT_LIMIT', limit } } },
  response: { status: 409 },
});

afterEach(() => {
  for (const mock of [get, post, createStrapiClient, revalidatePath]) mock.mockReset();
});

function useMockClient(): void {
  createStrapiClient.mockResolvedValue({ GET: get, POST: post });
}

/** The pages a contest write changes: both assessment pages and both history routes, by the encoded documentId. */
function expectRevalidated(assessmentId: string): void {
  const id = encodeURIComponent(assessmentId);
  for (const path of [`/app/assessments/${id}`, `/app/review/assessments/${id}`, `/app/assessments/${id}/history`, `/app/review/assessments/${id}/history`]) {
    expect(revalidatePath).toHaveBeenCalledWith(path);
  }
  /* WD-08: the requests a contest act changes, the participant's and the analyst's request pages and the review queue. */
  expect(revalidatePath).toHaveBeenCalledWith('/app/requests/[documentId]', 'page');
  expect(revalidatePath).toHaveBeenCalledWith('/app/review/requests/[documentId]', 'page');
  expect(revalidatePath).toHaveBeenCalledWith('/app/review/requests');
}

describe('raiseContestPointAction (§3.2; W1)', () => {
  it('raises the point and revalidates both assessment pages and both history routes', async () => {
    useMockClient();
    post.mockResolvedValueOnce({ data: { data: detail }, error: undefined, response: { status: 201 } });
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({ ok: true, data: detail });
    expect(post).toHaveBeenCalledTimes(1);
    expectRevalidated('assessment-1');
  });

  it('reads W1’s round sentence for a round that ended or changed, and revalidates nothing', async () => {
    useMockClient();
    for (const reason of ['ACCEPTANCE_ROUND_NOT_OPEN', 'ACCEPTANCE_ROUND_CHANGED']) {
      post.mockResolvedValueOnce(refused(409, reason));
      await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
        ok: false,
        refusal: { kind: 'blocked', message: 'Acceptance round 1 has ended, so your point wasn’t raised. Your text is kept.', reason },
      });
    }
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reads the target’s 404 with the label the form showed, and the assessment’s 404 without one', async () => {
    useMockClient();
    post.mockResolvedValueOnce(refused(404));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'R-002 · Treatment plan is no longer part of this assessment. Refresh the page.' },
    });
    post.mockResolvedValueOnce(refused(404));
    const { targetLabel: _label, ...unlabelled } = raiseInput;
    await expect(actions.raiseContestPointAction(unlabelled)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'This risk assessment is no longer available to you.' },
    });
  });

  /* 17.2-UI-SPEC pilot amendment 5 (17.2-PLAN-CHECK ruling 24): the raise limits read by the served details.limit. */
  it('reads amendment 5’s raise limits by the served limit, keeping the text', async () => {
    useMockClient();
    post.mockResolvedValueOnce(limitRefused('per-person'));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'You’ve raised the most contest points one person can in acceptance round 1 (20). Your text is kept. Add it as a reply to one of your points.', reason: 'CONTEST_POINT_LIMIT' },
    });
    post.mockResolvedValueOnce(limitRefused('per-round'));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'Acceptance round 1 already has the most contest points it can hold (100). Your text is kept. Add it as a reply to an existing point.', reason: 'CONTEST_POINT_LIMIT' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reads W1’s participation sentence for a 403 NOT_A_PARTICIPANT', async () => {
    useMockClient();
    post.mockResolvedValueOnce(refused(403, 'NOT_A_PARTICIPANT'));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'Only the people taking part in this assessment raise contest points.', reason: 'NOT_A_PARTICIPANT' },
    });
  });

  it('reads the target field error for a 400 once the reason passes the form’s own check', async () => {
    useMockClient();
    post.mockResolvedValueOnce(refused(400));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'field', message: 'That can’t be contested. Choose another target.' },
    });
  });

  it('reads the retryable W1 copy for a network error, keeping the text', async () => {
    useMockClient();
    post.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toEqual({
      ok: false,
      refusal: { kind: 'retryable', message: 'We couldn’t raise your contest point. Your text is kept. Try again.' },
    });
    post.mockResolvedValueOnce(refused(502));
    await expect(actions.raiseContestPointAction(raiseInput)).resolves.toMatchObject({ ok: false, refusal: { kind: 'retryable' } });
  });

  it('answers §3.2’s reason errors before calling Strapi, counting the trimmed text', async () => {
    useMockClient();
    await expect(actions.raiseContestPointAction({ ...raiseInput, reason: '   ' })).resolves.toEqual({
      ok: false,
      refusal: { kind: 'field', message: 'Write why you’re contesting this.' },
    });
    await expect(actions.raiseContestPointAction({ ...raiseInput, reason: ` ${'r'.repeat(2_345)} ` })).resolves.toEqual({
      ok: false,
      refusal: { kind: 'field', message: 'Keep the reason to 2,000 characters or fewer. It has 2,345.' },
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('never calls Strapi for input no form sends', async () => {
    useMockClient();
    for (const input of [{ ...raiseInput, assessmentId: '' }, { ...raiseInput, roundNumber: 0 }, { ...raiseInput, extra: 1 }, null, 'raise']) {
      await expect(actions.raiseContestPointAction(input)).resolves.toMatchObject({ ok: false, refusal: { kind: 'blocked' } });
    }
    expect(post).not.toHaveBeenCalled();
  });
});

/* 17.2-10 Task 2 (D-05, D-07 to D-11; 17.2-UI-SPEC §5, §6, §12 W2, W3; pilot amendment 3): every other act and the reads. */
const entry = { sequence: 4, kind: 'reply', authorName: 'Riley Chen', authorParts: ['risk-owner'], body: 'The vendor owns it.', answerOutcome: null, viaUndo: false, postedAt: '2026-11-16T02:00:00.000Z', replacedAt: null } as const;
const round = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: null, message: null, closedAt: '2026-11-16T03:00:00.000Z', closedBy: null, outcome: 'returned', outcomeReason: null, closedByParts: ['risk-owner'] } as const;
const ok = (data: unknown, status = 200) => ({ data, error: undefined, response: { status } });

describe('the thread, answer and closing acts (W2)', () => {
  it('posts a reply and revalidates; a closed point reads W2 with its status read again, keeping the text', async () => {
    useMockClient();
    post.mockResolvedValueOnce(ok({ data: entry }, 201));
    await expect(actions.replyToContestPointAction({ assessmentId: 'assessment-1', pointNumber: 2, body: 'The vendor owns it.', expectedSequence: 3 })).resolves.toEqual({ ok: true, data: entry });
    expectRevalidated('assessment-1');
    revalidatePath.mockReset();
    post.mockResolvedValueOnce(refused(409, 'CONTEST_POINT_CLOSED'));
    get.mockResolvedValueOnce(ok({ data: { ...detail, number: 2, status: 'resolved' } }));
    await expect(actions.replyToContestPointAction({ assessmentId: 'assessment-1', pointNumber: 2, body: 'Kept text', expectedSequence: 3 })).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'Point 2 is resolved, so nothing was added. Your text is kept below.', reason: 'CONTEST_POINT_CLOSED' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reads amendment 5’s reply limit by the served limit, keeping the text', async () => {
    useMockClient();
    post.mockResolvedValueOnce(limitRefused('replies'));
    await expect(actions.replyToContestPointAction({ assessmentId: 'assessment-1', pointNumber: 2, body: 'Kept text', expectedSequence: 3 })).resolves.toEqual({
      ok: false,
      refusal: { kind: 'blocked', message: 'Point 2 already has the most replies it can hold (100). Your text is kept. Raise a follow-up point instead.', reason: 'CONTEST_POINT_LIMIT' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('answers §5.3’s reply errors before calling Strapi', async () => {
    useMockClient();
    await expect(actions.replyToContestPointAction({ assessmentId: 'a', pointNumber: 2, body: ' ', expectedSequence: 0 })).resolves.toEqual({ ok: false, refusal: { kind: 'field', message: 'Write a reply before posting it.' } });
    await expect(actions.replyToContestPointAction({ assessmentId: 'a', pointNumber: 2, body: 'r'.repeat(5_001), expectedSequence: 0 })).resolves.toEqual({ ok: false, refusal: { kind: 'field', message: 'Keep the reply to 5,000 characters or fewer. It has 5,001.' } });
    expect(post).not.toHaveBeenCalled();
  });

  it('reads W2’s field copy for Changed while a round is open, and §5.4’s errors before calling Strapi', async () => {
    useMockClient();
    post.mockResolvedValueOnce(refused(409, 'ACCEPTANCE_ROUND_OPEN'));
    await expect(actions.answerContestPointAction({ assessmentId: 'a', pointNumber: 2, outcome: 'changed', body: 'Moved the owner.', expectedSequence: 1, roundNumber: 2 })).resolves.toEqual({
      ok: false,
      refusal: { kind: 'field', message: 'Acceptance round 2 is open, so the assessment can’t change yet. Answer Kept, or answer once the round is returned or recalled.', reason: 'ACCEPTANCE_ROUND_OPEN' },
    });
    await expect(actions.answerContestPointAction({ assessmentId: 'a', pointNumber: 2, outcome: 'changed', body: ' ', expectedSequence: 1 })).resolves.toEqual({ ok: false, refusal: { kind: 'field', message: 'Write what changed.' } });
    await expect(actions.answerContestPointAction({ assessmentId: 'a', pointNumber: 2, outcome: 'kept', body: '', expectedSequence: 1 })).resolves.toEqual({ ok: false, refusal: { kind: 'field', message: 'Write why it’s kept.' } });
    await expect(actions.answerContestPointAction({ assessmentId: 'a', pointNumber: 2, outcome: 'kept', body: 'k'.repeat(2_001), expectedSequence: 1 })).resolves.toEqual({ ok: false, refusal: { kind: 'field', message: 'Keep the answer to 2,000 characters or fewer. It has 2,001.' } });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('reads the raiser’s name for CONTEST_POINT_NOT_RAISER, and the nameless form when the name is empty (pilot amendment 3)', async () => {
    useMockClient();
    post.mockResolvedValue(refused(403, 'CONTEST_POINT_NOT_RAISER'));
    await expect(actions.resolveContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 5, raiserName: 'Riley Chen' })).resolves.toEqual({
      ok: false, refusal: { kind: 'blocked', message: 'Only Riley Chen, who raised Point 2, can resolve or withdraw it.', reason: 'CONTEST_POINT_NOT_RAISER' },
    });
    for (const raiserName of ['  ', null, undefined]) {
      await expect(actions.withdrawContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 5, ...(raiserName === undefined ? {} : { raiserName }) })).resolves.toEqual({
        ok: false, refusal: { kind: 'blocked', message: 'Only the person who raised Point 2 can resolve or withdraw it.', reason: 'CONTEST_POINT_NOT_RAISER' },
      });
    }
  });

  it('resolves and withdraws, and the raise’s Undo withdraws with viaUndo at sequence 0', async () => {
    useMockClient();
    post.mockResolvedValue(ok({ data: detail }));
    await expect(actions.resolveContestPointAction({ assessmentId: 'a', pointNumber: 3, expectedSequence: 5 })).resolves.toEqual({ ok: true, data: detail });
    await expect(actions.withdrawContestPointAction({ assessmentId: 'a', pointNumber: 3, expectedSequence: 0, viaUndo: true })).resolves.toEqual({ ok: true, data: detail });
    expect(post.mock.calls[1]![1].body).toEqual({ expectedSequence: 0, viaUndo: true });
    expectRevalidated('a');
  });

  it('reads W2’s undo sentence once the window has closed', async () => {
    useMockClient();
    post.mockResolvedValueOnce(refused(409, 'UNDO_NOT_AVAILABLE'));
    await expect(actions.undoContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 6, undoing: 'resolved' })).resolves.toEqual({
      ok: false, refusal: { kind: 'blocked', message: 'It’s too late to undo that. Point 2 stays resolved.', reason: 'UNDO_NOT_AVAILABLE' },
    });
    post.mockResolvedValueOnce(ok({ data: { ...detail, status: 'answered' } }));
    await expect(actions.undoContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 6, undoing: 'withdrawn' })).resolves.toMatchObject({ ok: true });
  });

  /*
   * WD-04: an undo names the resolution or withdrawal it undoes, at sequence 1 or more (ContestUndoRequest minimum 1),
   * so a 0 is input no form sends and reads 10 §10.2's fallback before Strapi; the raise's Undo stays a withdraw at 0.
   */
  it('refuses an undo at sequence 0 before calling Strapi, and the raise’s Undo still withdraws at 0', async () => {
    useMockClient();
    await expect(actions.undoContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 0, undoing: 'withdrawn' })).resolves.toEqual({
      ok: false, refusal: { kind: 'blocked', message: 'This can’t be done in the assessment’s current state.' },
    });
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValueOnce(ok({ data: detail }));
    await expect(actions.undoContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 1, undoing: 'withdrawn' })).resolves.toMatchObject({ ok: true });
    post.mockResolvedValueOnce(ok({ data: detail }));
    await expect(actions.withdrawContestPointAction({ assessmentId: 'a', pointNumber: 3, expectedSequence: 0, viaUndo: true })).resolves.toMatchObject({ ok: true });
    expect(post.mock.calls.map(([, options]) => options.body)).toEqual([{ expectedSequence: 1 }, { expectedSequence: 0, viaUndo: true }]);
  });

  it('reads the retryable W2 copy for each act', async () => {
    useMockClient();
    post.mockRejectedValue(new TypeError('fetch failed'));
    const message = async (result: Promise<unknown>) => ((await result) as { refusal: { message: string } }).refusal.message;
    expect(await message(actions.replyToContestPointAction({ assessmentId: 'a', pointNumber: 2, body: 'x', expectedSequence: 0 }))).toBe('We couldn’t post your reply. Your text is kept. Try again.');
    expect(await message(actions.answerContestPointAction({ assessmentId: 'a', pointNumber: 2, outcome: 'kept', body: 'x', expectedSequence: 0 }))).toBe('We couldn’t post your answer. Your text is kept. Try again.');
    expect(await message(actions.resolveContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 1 }))).toBe('We couldn’t resolve Point 2. Try again.');
    expect(await message(actions.withdrawContestPointAction({ assessmentId: 'a', pointNumber: 2, expectedSequence: 1 }))).toBe('We couldn’t withdraw Point 2. Try again.');
  });
});

describe('sendBackAction (§6.2; W3)', () => {
  const input = { assessmentId: 'assessment-1', roundNumber: 1, message: '  Point 3 needs an owner.  ' };

  it('sends the round back with the trimmed message and revalidates', async () => {
    useMockClient();
    post.mockResolvedValueOnce(ok({ data: round }));
    await expect(actions.sendBackAction(input)).resolves.toEqual({ ok: true, data: round });
    expect(post.mock.calls[0]![1].body).toEqual({ message: 'Point 3 needs an owner.' });
    expectRevalidated('assessment-1');
  });

  it('reads W3 for a sender with no open point, a part that cannot send back, and a round that ended', async () => {
    useMockClient();
    post.mockResolvedValueOnce(refused(409, 'SEND_BACK_NEEDS_OPEN_POINT')).mockResolvedValueOnce(refused(403, 'SEND_BACK_NOT_PERMITTED')).mockResolvedValueOnce(refused(409, 'ACCEPTANCE_ROUND_CHANGED'));
    await expect(actions.sendBackAction(input)).resolves.toEqual({ ok: false, refusal: { kind: 'blocked', message: 'Raise a contest point first. You can send the assessment back once you have an open point in this round.', reason: 'SEND_BACK_NEEDS_OPEN_POINT' } });
    await expect(actions.sendBackAction(input)).resolves.toEqual({ ok: false, refusal: { kind: 'blocked', message: 'Only risk owners and executive approvers can send the assessment back.', reason: 'SEND_BACK_NOT_PERMITTED' } });
    await expect(actions.sendBackAction(input)).resolves.toEqual({ ok: false, refusal: { kind: 'blocked', message: 'Acceptance round 1 has already ended. Refresh the page to see where it stands.', reason: 'ACCEPTANCE_ROUND_CHANGED' } });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reads W3’s retryable copy for a network error, and §6.2’s message error before calling Strapi', async () => {
    useMockClient();
    post.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(actions.sendBackAction(input)).resolves.toEqual({ ok: false, refusal: { kind: 'retryable', message: 'We couldn’t send the assessment back. Nothing changed. Try again.' } });
    await expect(actions.sendBackAction({ ...input, message: 'm'.repeat(2_001) })).resolves.toEqual({ ok: false, refusal: { kind: 'field', message: 'Keep the message to 2,000 characters or fewer.' } });
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('the reads a client panel loads on demand', () => {
  it('loads the points with the panel filter and one point with a page of its thread, revalidating nothing', async () => {
    useMockClient();
    const list = { data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, counts: { open: 0, answered: 0, closed: 0 } } };
    get.mockResolvedValueOnce(ok(list)).mockResolvedValueOnce(ok({ data: detail }));
    await expect(actions.loadContestPointsAction({ assessmentId: 'a', filter: { points: 'open', round: 2 } })).resolves.toEqual({ ok: true, data: { points: [], pagination: list.meta.pagination, counts: list.meta.counts } });
    await expect(actions.loadContestPointAction({ assessmentId: 'a', pointNumber: 3, entriesBefore: 21 })).resolves.toEqual({ ok: true, data: detail });
    expect(get.mock.calls[0]![1].params.query).toEqual({ status: 'open', round: 2 });
    expect(get.mock.calls[1]![1].params.query).toEqual({ entriesBefore: 21 });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('answers an unavailable service with its approved sentence', async () => {
    useMockClient();
    get.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(actions.loadContestPointsAction({ assessmentId: 'a' })).resolves.toEqual({ ok: false, refusal: { kind: 'retryable', message: 'The assessment service is unavailable. Please try again later.' } });
  });

  /*
   * WD-05 (17.2-UI-SPEC pilot amendment 8, R5): each read the panel loads on demand answers a 404 with V4's sentence, as
   * the acts do, so one panel never shows two sentences for one fact.
   */
  it('answers a 404 on the points read and on the point read with V4’s sentence, as the acts do', async () => {
    useMockClient();
    const gone = { ok: false, refusal: { kind: 'blocked', message: 'This risk assessment is no longer available to you.' } };
    get.mockResolvedValueOnce(refused(404)).mockResolvedValueOnce(refused(404));
    await expect(actions.loadContestPointsAction({ assessmentId: 'a', filter: { points: 'open' } })).resolves.toEqual(gone);
    await expect(actions.loadContestPointAction({ assessmentId: 'a', pointNumber: 3 })).resolves.toEqual(gone);
    post.mockResolvedValueOnce(refused(404));
    await expect(actions.replyToContestPointAction({ assessmentId: 'a', pointNumber: 3, body: 'Still here?', expectedSequence: 1 })).resolves.toEqual(gone);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

/*
 * BC-02's web mirror (17.2-PLAN-CHECK ruling 41, R2; the record's amendment of 2026-11-18): contest text as Strapi parses
 * it. CR and CRLF become LF, then the text is trimmed; a C0 control other than tab and LF is refused before any service
 * call with the field's own sentence (17.2-UI-SPEC pilot amendment 9; ruling 42), kind `field`, before the empty and
 * length checks, so the sentence names the actual fault; the bounds count the normalised text.
 */
describe('contest text as Strapi parses it (R2; BC-02)', () => {
  const pointAct = { assessmentId: 'a', pointNumber: 2, expectedSequence: 1 };
  const controls = ['a\u0000b', 'a\u0007b'];

  /* Pilot amendment 9's four sentences, one per field, and each act with its text in that field. */
  const hiddenCharacters: ReadonlyArray<[string, string, (text: string) => Promise<unknown>, number]> = [
    ['the raise’s reason', 'Remove the hidden formatting characters from the reason, then raise the point.', (reason) => actions.raiseContestPointAction({ ...raiseInput, reason }), 2_000],
    ['a reply', 'Remove the hidden formatting characters from the reply, then post it.', (body) => actions.replyToContestPointAction({ ...pointAct, body }), 5_000],
    ['an answer, Changed', 'Remove the hidden formatting characters from the answer, then post it.', (body) => actions.answerContestPointAction({ ...pointAct, outcome: 'changed', body }), 2_000],
    ['an answer, Kept', 'Remove the hidden formatting characters from the answer, then post it.', (body) => actions.answerContestPointAction({ ...pointAct, outcome: 'kept', body }), 2_000],
    ['the send-back message', 'Remove the hidden formatting characters from the message, then send it back.', (message) => actions.sendBackAction({ assessmentId: 'assessment-1', roundNumber: 1, message }), 2_000],
  ];

  it.each(hiddenCharacters)('refuses a NUL and a BEL in %s with its field’s sentence (pilot amendment 9), before Strapi', async (_field, message, act) => {
    useMockClient();
    for (const text of controls) {
      await expect(act(text), JSON.stringify(text)).resolves.toEqual({ ok: false, refusal: { kind: 'field', message } });
    }
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each(hiddenCharacters)('names the hidden character in %s before its bound and before its empty check', async (_field, message, act, bound) => {
    useMockClient();
    /* Over the bound, and holding a control character: the control character is the fault named. */
    await expect(act(`${'r'.repeat(bound)}\u0007${'r'.repeat(10)}`)).resolves.toEqual({ ok: false, refusal: { kind: 'field', message } });
    /* Nothing but a control character, which trimming keeps: not empty, but hidden. */
    await expect(act('\u0000')).resolves.toEqual({ ok: false, refusal: { kind: 'field', message } });
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps a tab, and sends CR and CRLF as LF, in every contest text', async () => {
    useMockClient();
    post.mockResolvedValueOnce(ok({ data: detail }, 201))
      .mockResolvedValueOnce(ok({ data: entry }, 201))
      .mockResolvedValueOnce(ok({ data: { ...entry, kind: 'answer', answerOutcome: 'kept' } }, 201))
      .mockResolvedValueOnce(ok({ data: round }));
    await expect(actions.raiseContestPointAction({ ...raiseInput, reason: ' Owner:\tnone\r\nPlan:\rnone \r\n' })).resolves.toMatchObject({ ok: true });
    await expect(actions.replyToContestPointAction({ ...pointAct, body: 'a\tb\r\nc\rd' })).resolves.toMatchObject({ ok: true });
    await expect(actions.answerContestPointAction({ ...pointAct, outcome: 'kept', body: 'a\tb\r\nc' })).resolves.toMatchObject({ ok: true });
    await expect(actions.sendBackAction({ assessmentId: 'assessment-1', roundNumber: 1, message: 'a\tb\r\nc' })).resolves.toMatchObject({ ok: true });
    expect(post.mock.calls.map(([, options]) => options.body.reason ?? options.body.body ?? options.body.message)).toEqual([
      'Owner:\tnone\nPlan:\nnone', 'a\tb\nc\nd', 'a\tb\nc', 'a\tb\nc',
    ]);
  });

  it('counts the bound on the normalised text: 1,999 characters and a CRLF is a reason of 2,000', async () => {
    useMockClient();
    post.mockResolvedValueOnce(ok({ data: detail }, 201));
    const reason = `${'r'.repeat(1_000)}\r\n${'r'.repeat(999)}`;
    await expect(actions.raiseContestPointAction({ ...raiseInput, reason })).resolves.toMatchObject({ ok: true });
    expect(post.mock.calls[0]![1].body.reason).toHaveLength(2_000);
  });
});
