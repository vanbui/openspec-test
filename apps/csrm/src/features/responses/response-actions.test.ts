import { afterEach, describe, expect, it, vi } from 'vitest';

const nominateRiskOwners = vi.hoisted(() => vi.fn());
const openResponseRound = vi.hoisted(() => vi.fn());
const closeResponseRound = vi.hoisted(() => vi.fn());
const listResponseRounds = vi.hoisted(() => vi.fn());
const decideResponseItems = vi.hoisted(() => vi.fn());
const getMyResponse = vi.hoisted(() => vi.fn());
const saveMyResponse = vi.hoisted(() => vi.fn());
const submitMyResponse = vi.hoisted(() => vi.fn());
const getAnalystAssessment = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock('./responses-service', () => ({ nominateRiskOwners, openResponseRound, closeResponseRound, listResponseRounds, decideResponseItems, getMyResponse, saveMyResponse, submitMyResponse }));
vi.mock('@/features/assessments/assessment-service', () => ({ getAnalystAssessment }));
vi.mock('next/cache', () => ({ revalidatePath }));

const { closeResponseRoundAction, decideResponseItemsAction, readMyResponseAction, readResponseRoundsAction, releaseForResponseAction, saveMyResponseAction, submitMyResponseAction } = await import('./response-actions');

afterEach(() => {
  for (const mock of [nominateRiskOwners, openResponseRound, closeResponseRound, listResponseRounds, decideResponseItems, getAnalystAssessment, revalidatePath, getMyResponse, saveMyResponse, submitMyResponse]) mock.mockReset();
});

const round = {
  number: 1,
  openedAt: '2026-11-07T01:00:00.000Z',
  openedBy: { documentId: 'bob-id', displayName: 'Bob Doe' },
  message: 'Please respond by Friday.',
  closedAt: null,
  closedBy: null,
  askedCount: 2,
  submittedCount: 0,
};
const release = { assessmentId: 'a1', requestId: 'req1', roundNumber: 1, assignedAnalystName: 'Bob Doe' };
const refused = (status: number | undefined, reason?: string) => ({ data: null, error: { message: 'x', ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}) } });

/* 17-UI-SPEC §3.2 and §13 U2 (D-09, D-10, D-13): the release for response, its message and its refusals. */
describe('releaseForResponseAction (D-09, D-10, D-13; §3.2, U2)', () => {
  it('opens the round with the trimmed message, and refreshes the analyst, participant and request pages', async () => {
    openResponseRound.mockResolvedValue({ data: round, error: null });
    await expect(releaseForResponseAction({ ...release, message: '  Please respond by Friday.  ' })).resolves.toEqual({ ok: true, data: round });
    expect(openResponseRound).toHaveBeenCalledWith('a1', { message: 'Please respond by Friday.' });
    const paths = revalidatePath.mock.calls.map(([path]) => path);
    expect(paths).toEqual(expect.arrayContaining(['/app/review/assessments/a1', '/app/assessments/a1', '/app/assessments', '/app/requests/req1']));
  });

  it('sends no message when none or only spaces were typed', async () => {
    openResponseRound.mockResolvedValue({ data: round, error: null });
    await releaseForResponseAction({ ...release, message: '   ' });
    await releaseForResponseAction(release);
    expect(openResponseRound.mock.calls).toEqual([['a1', {}], ['a1', {}]]);
  });

  it('refuses a message over 2,000 characters before any call, as a field error', async () => {
    await expect(releaseForResponseAction({ ...release, message: 'x'.repeat(2_001) }))
      .resolves.toEqual({ ok: false, kind: 'field', status: 400, message: 'Keep the message to 2,000 characters or fewer.' });
    openResponseRound.mockResolvedValue(refused(undefined));
    await expect(releaseForResponseAction({ ...release, message: ` ${'x'.repeat(2_000)} ` })).resolves.toMatchObject({ ok: false, kind: 'retryable' });
    expect(openResponseRound).toHaveBeenCalledTimes(1);
  });

  it('refuses an input outside its closed shape before any call', async () => {
    await expect(releaseForResponseAction({ ...release, extra: true })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(releaseForResponseAction({ ...release, assessmentId: '' })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(openResponseRound).not.toHaveBeenCalled();
  });

  it('names what is outstanding when the server finds the assessment not ready, from a fresh read', async () => {
    openResponseRound.mockResolvedValue(refused(409, 'RELEASE_FOR_RESPONSE_NOT_READY'));
    getAnalystAssessment.mockResolvedValue({
      data: {
        releaseForResponseReadiness: {
          ready: false,
          undecidedFromEarlierRounds: 0,
          requirements: [
            { key: 'eligibleOwner', label: 'Eligible risk owner', state: 'outstanding', destination: 'risk-r1', riskId: 'r1' },
            { key: 'eligibleOwner', label: 'Eligible risk owner', state: 'outstanding', destination: 'risk-r2', riskId: 'r2' },
            { key: 'riskStatement', label: 'Risk statement', state: 'met', destination: 'risk-r1', riskId: 'r1' },
            { key: 'noAiJobRunning', label: 'No AI request running', state: 'outstanding', destination: 'ai-proposals' },
          ],
        },
      },
      error: null,
    });
    await expect(releaseForResponseAction(release)).resolves.toEqual({
      ok: false,
      kind: 'blocked',
      status: 409,
      reason: 'RELEASE_FOR_RESPONSE_NOT_READY',
      message: 'This assessment isn’t ready to release for response: Eligible risk owner and No AI request running. The checklist shows what’s outstanding.',
    });
    expect(getAnalystAssessment).toHaveBeenCalledWith('a1');
  });

  it.each([
    [409, 'RESPONSE_ROUND_OPEN', 'Round 1 is already open. Refresh the page to see it.'],
    [403, 'NOT_ASSIGNED_ANALYST', 'Only Bob Doe, the Security Analyst assigned to this request, can release it for response.'],
    [409, 'REQUEST_UNASSIGNED', 'This request isn’t picked up. Pick it up, then release it for response.'],
    [409, 'RESPONSE_ROUND_LIMIT', 'This assessment has had as many response rounds as it can hold. Contact your administrator.'],
    [409, 'ACTOR_IS_RISK_OWNER', 'You’re a risk owner on this assessment, so another Security Analyst makes this change.'],
    [409, 'ASSESSMENT_NOT_MUTABLE', 'This assessment can no longer be changed, so this change can’t be made.'],
    [403, undefined, 'You can’t release this assessment for response.'],
    [404, undefined, 'This assessment is no longer available.'],
    [409, undefined, 'This can’t be done in the assessment’s current state.'],
  ])('reads a %s %s as U2’s blocked sentence', async (status, reason, message) => {
    openResponseRound.mockResolvedValue(refused(status, reason));
    await expect(releaseForResponseAction(release)).resolves.toEqual({ ok: false, kind: 'blocked', status, ...(reason ? { reason } : {}), message });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reads a network failure or a 5xx as U2’s retryable sentence', async () => {
    openResponseRound.mockResolvedValueOnce(refused(undefined)).mockResolvedValueOnce(refused(503));
    await expect(releaseForResponseAction(release)).resolves.toEqual({ ok: false, kind: 'retryable', message: 'We couldn’t release it for response. Try again.' });
    await expect(releaseForResponseAction(release)).resolves.toEqual({ ok: false, kind: 'retryable', status: 503, message: 'We couldn’t release it for response. Try again.' });
  });
});

/* §4.2 and §13 U2 (D-12): closing the open round, with the proposals now awaiting a decision. */
describe('closeResponseRoundAction (D-12; §4.2, U2)', () => {
  const close = { assessmentId: 'a1', requestId: 'req1', roundNumber: 1, assignedAnalystName: 'Bob Doe' };
  const closed = { ...round, closedAt: '2026-11-08T01:00:00.000Z', closedBy: { documentId: 'bob-id', displayName: 'Bob Doe' } };

  it('closes the round, reads how many proposals await a decision, and refreshes the pages', async () => {
    closeResponseRound.mockResolvedValue({ data: closed, error: null });
    getAnalystAssessment.mockResolvedValue({ data: { responseRounds: { current: null, latest: closed, earlier: [], undecidedCount: 3 } }, error: null });
    await expect(closeResponseRoundAction(close)).resolves.toEqual({ ok: true, data: { round: closed, undecidedCount: 3 } });
    expect(closeResponseRound).toHaveBeenCalledWith('a1', 1);
    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(['/app/review/assessments/a1', '/app/assessments/a1', '/app/requests/req1']));
  });

  it('still reports the close when the read that follows fails, without a count', async () => {
    closeResponseRound.mockResolvedValue({ data: closed, error: null });
    getAnalystAssessment.mockResolvedValue(refused(503));
    await expect(closeResponseRoundAction(close)).resolves.toEqual({ ok: true, data: { round: closed, undecidedCount: null } });
  });

  it.each([
    [409, 'RESPONSE_ROUND_NOT_OPEN', 'Round 1 is already closed. Refresh the page to see where it stands.'],
    [403, 'NOT_ASSIGNED_ANALYST', 'Only Bob Doe, the Security Analyst assigned to this request, can close the round.'],
    [409, 'ACTOR_IS_RISK_OWNER', 'You’re a risk owner on this assessment, so another Security Analyst makes this change.'],
    [404, undefined, 'This assessment is no longer available.'],
    [409, undefined, 'This can’t be done in the assessment’s current state.'],
  ])('reads a %s %s as U2’s blocked sentence', async (status, reason, message) => {
    closeResponseRound.mockResolvedValue(refused(status, reason));
    await expect(closeResponseRoundAction(close)).resolves.toEqual({ ok: false, kind: 'blocked', status, ...(reason ? { reason } : {}), message });
  });

  it('reads a network failure as U2’s retryable sentence for closing', async () => {
    closeResponseRound.mockResolvedValue(refused(undefined));
    await expect(closeResponseRoundAction(close)).resolves.toEqual({ ok: false, kind: 'retryable', message: 'We couldn’t close the round. Try again.' });
  });
});

/* 17-16 (§8, §9; D-36, D-38): the rounds read and the decision batch. */
describe('readResponseRoundsAction (D-36; §8)', () => {
  const view = { rounds: [{ round, responses: [] }] };

  it('reads the assessment’s rounds through the typed service', async () => {
    listResponseRounds.mockResolvedValue({ data: view, error: null });
    await expect(readResponseRoundsAction({ assessmentId: 'a1' })).resolves.toEqual({ ok: true, data: view });
    expect(listResponseRounds).toHaveBeenCalledWith('a1');
  });

  it('refuses an input outside its closed shape before any call, and passes a refusal on without a sentence', async () => {
    await expect(readResponseRoundsAction({ assessmentId: '' })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(readResponseRoundsAction({ assessmentId: 'a1', extra: 1 })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(listResponseRounds).not.toHaveBeenCalled();
    listResponseRounds.mockResolvedValue(refused(403));
    await expect(readResponseRoundsAction({ assessmentId: 'a1' })).resolves.toMatchObject({ ok: false, status: 403 });
  });
});

describe('decideResponseItemsAction (D-38, D-39; §9, U4)', () => {
  const decide = { assessmentId: 'a1', requestId: 'req1', riskNumber: 'RSK-0042', decisions: [{ itemId: 'item-2', action: 'reject', reason: 'Covered already.' }] };
  const applied = { applied: [{ itemId: 'item-2', action: 'reject' }], unchanged: [] };

  it('sends the batch as one call and refreshes the analyst, participant and request pages', async () => {
    decideResponseItems.mockResolvedValue({ data: applied, error: null });
    await expect(decideResponseItemsAction(decide)).resolves.toEqual({ ok: true, data: applied });
    expect(decideResponseItems).toHaveBeenCalledWith('a1', [{ itemId: 'item-2', action: 'reject', reason: 'Covered already.' }]);
    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(['/app/review/assessments/a1', '/app/assessments/a1', '/app/requests/req1']));
  });

  it('sends an accepted control with the analyst’s values, and refuses a reject without a reason before any call', async () => {
    decideResponseItems.mockResolvedValue({ data: { applied: [{ itemId: 'item-1', action: 'accept', controlImplementationId: 'ci-1' }], unchanged: [] }, error: null });
    const accept = { itemId: 'item-1', action: 'accept', accept: { controlId: 'control-waf', controlStatus: 'Planned', effectivenessRating: 'Not Assessed' }, reason: 'Not live yet.' };
    await decideResponseItemsAction({ ...decide, decisions: [accept] });
    expect(decideResponseItems).toHaveBeenCalledWith('a1', [accept]);
    decideResponseItems.mockReset();
    await expect(decideResponseItemsAction({ ...decide, decisions: [{ itemId: 'item-2', action: 'reject' }] })).resolves.toMatchObject({ ok: false, kind: 'field', status: 400, message: 'Give a reason for rejecting this proposal.' });
    await expect(decideResponseItemsAction({ ...decide, decisions: [] })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(decideResponseItemsAction({ ...decide, decisions: [{ itemId: 'item-2', action: 'approve' }] })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(decideResponseItems).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'RESPONSE_ROUND_OPEN', 'Round 2 is still open. Close it to decide the responses.'],
    [403, undefined, 'You can’t decide responses on this assessment.'],
    [404, undefined, 'These proposals couldn’t be found. Refresh the page.'],
    [409, undefined, 'Your decision can’t be recorded in this assessment’s current state.'],
  ])('reads a %s %s as U4’s blocked sentence', async (status, reason, message) => {
    decideResponseItems.mockResolvedValue(refused(status, reason));
    await expect(decideResponseItemsAction({ ...decide, roundNumber: 2 })).resolves.toEqual({ ok: false, kind: 'blocked', status, ...(reason ? { reason } : {}), message });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reads a network failure or a 5xx as U4’s retryable sentence', async () => {
    decideResponseItems.mockResolvedValue(refused(503));
    await expect(decideResponseItemsAction(decide)).resolves.toEqual({ ok: false, kind: 'retryable', status: 503, message: 'We couldn’t record your decision. Try again.' });
  });
});

/* ---- 17-17 (17-UI-SPEC §6.4, §7.4, §13 U3; D-31, D-34, D-35): the participant's own response ---- */

describe('the participant’s response actions (D-31, D-35; §6.4, §7.4, U3)', () => {
  const draft = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'r1', controls: [{ key: 'k1', status: 'Planned', title: 'MFA for administrators', ownerId: 'jane-id' }] }] };
  const mine = {
    round: { number: 1, openedAt: '2026-11-07T01:00:00.000Z', closedAt: null },
    status: 'draft',
    savedAt: '2026-11-07T02:00:00.000Z',
    submittedAt: null,
    nothingToAdd: false,
    carriedFromRound: null,
    draft,
    permittedRiskIds: ['r1'],
    people: [{ documentId: 'jane-id', displayName: 'Jane Smith' }],
    assignedAnalystId: 'bob-id',
  };

  it('saves the whole draft with the savedAt last read and the round the page shows (amendment item 4)', async () => {
    saveMyResponse.mockResolvedValue({ data: mine, error: null });
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: null, draft })).resolves.toEqual({ ok: true, data: mine });
    expect(saveMyResponse).toHaveBeenCalledWith('a1', { expectedSavedAt: null, draft, roundNumber: 1 });
    await saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: mine.savedAt, draft });
    expect(saveMyResponse).toHaveBeenLastCalledWith('a1', { expectedSavedAt: mine.savedAt, draft, roundNumber: 1 });
  });

  it('reads a refused save as family U3, and a failure that is not a refusal as retryable', async () => {
    saveMyResponse.mockResolvedValue(refused(409, 'RESPONSE_CHANGED'));
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: null, draft })).resolves.toEqual({
      ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_CHANGED',
      message: 'Your response changed in another tab, so this change wasn’t saved. Refresh the page to continue from the latest version.',
    });
    saveMyResponse.mockResolvedValue(refused(409, 'RESPONSE_ROUND_NOT_OPEN'));
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 2, expectedSavedAt: null, draft })).resolves.toMatchObject({
      ok: false, kind: 'blocked', message: 'Round 2 has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.',
    });
    /* WD-02: a proposed risk owner who holds the request reads U1's sentence, as a field refusal. */
    saveMyResponse.mockResolvedValue(refused(409, 'OWNER_IS_ASSIGNED_ANALYST'));
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: null, draft })).resolves.toEqual({
      ok: false, kind: 'field', status: 409, reason: 'OWNER_IS_ASSIGNED_ANALYST',
      message: 'This person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.',
    });
    saveMyResponse.mockResolvedValue(refused(undefined));
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: null, draft })).resolves.toEqual({
      ok: false, kind: 'retryable', message: 'We couldn’t save your response. Your changes are kept here. Try again.',
    });
  });

  it('reads the participant’s own response again, or only the failure’s status and reason (WD-05)', async () => {
    getMyResponse.mockResolvedValue({ data: mine, error: null });
    await expect(readMyResponseAction({ assessmentId: 'a1' })).resolves.toEqual({ ok: true, data: mine });
    expect(getMyResponse).toHaveBeenCalledWith('a1');
    getMyResponse.mockResolvedValue(refused(404));
    await expect(readMyResponseAction({ assessmentId: 'a1' })).resolves.toEqual({ ok: false, status: 404 });
    await expect(readMyResponseAction({ assessmentId: '' })).resolves.toEqual({ ok: false, status: 400 });
  });

  it('refuses a draft outside the contract’s closed shape before any call', async () => {
    const extra = { ...draft, risks: [{ riskId: 'r1', controls: [{ key: 'k1', status: 'Planned', colour: 'red' }] }] };
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: null, draft: extra })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(saveMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: null, draft: { ...draft, risks: [{ riskId: 'r1', controls: [{ key: 'bad key', status: 'Planned' }] }] } })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(saveMyResponse).not.toHaveBeenCalled();
  });

  it('submits with the savedAt and the round the page shows (amendment item 4), refreshes the participant and analyst pages, and returns the issues of an incomplete response', async () => {
    const submitted = { ...mine, status: 'submitted', submittedAt: '2026-11-07T03:00:00.000Z' };
    submitMyResponse.mockResolvedValue({ data: submitted, error: null });
    await expect(submitMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: mine.savedAt })).resolves.toEqual({ ok: true, data: submitted });
    expect(submitMyResponse).toHaveBeenCalledWith('a1', { expectedSavedAt: mine.savedAt, roundNumber: 1 });
    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(['/app/assessments/a1', '/app/review/assessments/a1', '/app/assessments']));

    const issues = [{ riskId: 'r1', key: 'k1', field: 'dueDate' }];
    submitMyResponse.mockResolvedValue({ ...refused(409, 'RESPONSE_INCOMPLETE'), issues });
    await expect(submitMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: mine.savedAt })).resolves.toMatchObject({ ok: false, kind: 'field', reason: 'RESPONSE_INCOMPLETE', issues });

    submitMyResponse.mockResolvedValue(refused(409, 'RESPONSE_ALREADY_SUBMITTED'));
    await expect(submitMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: mine.savedAt })).resolves.toMatchObject({
      ok: false, kind: 'blocked', message: 'You’ve already submitted your response to round 1. Refresh the page to see it.',
    });
    /* A round that is not the open one: U3's existing sentence (amendment item 4). */
    submitMyResponse.mockResolvedValue(refused(409, 'RESPONSE_ROUND_NOT_OPEN'));
    await expect(submitMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: mine.savedAt })).resolves.toMatchObject({
      ok: false, kind: 'blocked', reason: 'RESPONSE_ROUND_NOT_OPEN', message: 'Round 1 has closed, so your response can’t be submitted. Your draft is kept and comes back if another round opens.',
    });
    submitMyResponse.mockResolvedValue(refused(503));
    await expect(submitMyResponseAction({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: mine.savedAt })).resolves.toMatchObject({ ok: false, kind: 'retryable', message: 'We couldn’t submit your response. Try again.' });
  });
});

/* BR-05's web half: an owner Undo the server refuses (the nomination rules) reads U4's owner sentence, not U1's. */
describe('a refused owner Undo (BR-05; U4)', () => {
  it('reads U4’s owner sentence for RESPONSE_DECISION_UNDO_UNAVAILABLE', async () => {
    decideResponseItems.mockResolvedValue(refused(409, 'RESPONSE_DECISION_UNDO_UNAVAILABLE'));
    await expect(decideResponseItemsAction({ assessmentId: 'a1', requestId: 'req1', riskNumber: 'RSK-0042', act: 'undo', undo: 'owner', decisions: [{ itemId: 'item-3', action: 'restore' }] })).resolves.toEqual({
      ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE', message: 'RSK-0042’s risk owner has changed since, so this can’t be undone here.',
    });
  });
});
