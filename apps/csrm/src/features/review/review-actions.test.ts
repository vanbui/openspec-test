import { afterEach, describe, expect, it, vi } from 'vitest';

const markReviewed = vi.hoisted(() => vi.fn());
const undoReview = vi.hoisted(() => vi.fn());
const listPeerApprovers = vi.hoisted(() => vi.fn());
const setPeerApprover = vi.hoisted(() => vi.fn());
const approveAsPeer = vi.hoisted(() => vi.fn());
const submitFinalAssessment = vi.hoisted(() => vi.fn());
const getAnalystAssessment = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock('./review-service', () => ({ markReviewed, undoReview, listPeerApprovers, setPeerApprover, approveAsPeer, submitFinalAssessment }));
vi.mock('@/features/assessments/assessment-service', () => ({ getAnalystAssessment }));
vi.mock('next/cache', () => ({ revalidatePath }));

const { markReviewedAction, undoReviewAction } = await import('./review-actions');

afterEach(() => {
  for (const mock of [markReviewed, undoReview, listPeerApprovers, setPeerApprover, approveAsPeer, submitFinalAssessment, getAnalystAssessment, revalidatePath]) mock.mockReset();
});

const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const reviewed = {
  state: 'current',
  reviewedAt: '2026-11-14T01:00:00.000Z',
  reviewedBy: bob,
  withdrawal: null,
  changed: { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] },
  peerApproval: { state: 'not-required', required: false, reason: { threshold: 'critical', riskNumbers: [] }, approver: null, requestedAt: null, approvedAt: null, approvedBy: null },
};
const mark = { assessmentId: 'a1', requestId: 'req1', assignedAnalystName: 'Bob Doe' };
const refused = (status: number | undefined, reason?: string) => ({ data: null, error: { message: 'x', ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}) } });

/* 17.1-UI-SPEC §2.1 and §12 V1 (D-05, D-06): Mark reviewed, its Undo and their refusals. */
describe('markReviewedAction (D-05; §2.1, V1)', () => {
  it('marks the assessment reviewed in one call and refreshes the analyst page', async () => {
    markReviewed.mockResolvedValue({ data: reviewed, error: null });
    await expect(markReviewedAction(mark)).resolves.toEqual({ ok: true, data: reviewed });
    expect(markReviewed).toHaveBeenCalledTimes(1);
    expect(markReviewed).toHaveBeenCalledWith('a1');
    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(['/app/review/assessments/a1', '/app/requests/req1']));
  });

  it('refuses an input outside its closed shape before any call', async () => {
    await expect(markReviewedAction({ ...mark, extra: true })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(markReviewedAction({ ...mark, assessmentId: '' })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(markReviewed).not.toHaveBeenCalled();
  });

  it('maps REVIEW_NOT_READY to V1’s sentence naming what is outstanding, from a fresh read without the review’s own items', async () => {
    markReviewed.mockResolvedValue(refused(409, 'REVIEW_NOT_READY'));
    getAnalystAssessment.mockResolvedValue({
      data: {
        submissionReadiness: {
          ready: false,
          requirements: [
            { scope: 'assessment', key: 'summary', label: 'Summary', state: 'outstanding' },
            { scope: 'risk', key: 'riskOwner', label: 'Eligible risk owner', state: 'outstanding', riskNumber: 'RSK-1', destination: 'risk-r1' },
            { scope: 'risk', key: 'riskOwner', label: 'Eligible risk owner', state: 'outstanding', riskNumber: 'RSK-2', destination: 'risk-r2' },
            { scope: 'assessment', key: 'reviewCurrent', label: 'Marked reviewed', state: 'outstanding', destination: 'review-and-submit' },
            { scope: 'assessment', key: 'overallRating', label: 'Overall rating', state: 'met' },
          ],
        },
      },
      error: null,
    });
    await expect(markReviewedAction(mark)).resolves.toEqual({
      ok: false,
      kind: 'blocked',
      status: 409,
      reason: 'REVIEW_NOT_READY',
      message: 'This assessment can’t be marked reviewed yet: Summary and Eligible risk owner. The checklist shows what’s outstanding.',
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('maps the assigned-analyst refusals with “mark it reviewed”', async () => {
    markReviewed.mockResolvedValue(refused(403, 'NOT_ASSIGNED_ANALYST'));
    await expect(markReviewedAction({ ...mark, assignedAnalystName: 'Riley Chen' })).resolves.toMatchObject({
      ok: false, kind: 'blocked', message: 'Only Riley Chen, the Security Analyst assigned to this request, can mark it reviewed.',
    });
    markReviewed.mockResolvedValue(refused(409, 'REQUEST_UNASSIGNED'));
    await expect(markReviewedAction(mark)).resolves.toMatchObject({ kind: 'blocked', message: 'This request isn’t picked up. Pick it up, then mark it reviewed.' });
    markReviewed.mockResolvedValue(refused(403, 'OWN_REQUEST'));
    await expect(markReviewedAction(mark)).resolves.toMatchObject({ kind: 'blocked', message: 'You raised this request, so another Security Analyst reviews its assessment.' });
  });

  it('reads a network failure as retryable', async () => {
    markReviewed.mockResolvedValue(refused(undefined));
    await expect(markReviewedAction(mark)).resolves.toMatchObject({ ok: false, kind: 'retryable', message: 'We couldn’t mark it reviewed. Try again.' });
  });
});

describe('undoReviewAction (D-06; §2.1)', () => {
  it('withdraws the review it names by reviewedAt and refreshes the analyst page', async () => {
    undoReview.mockResolvedValue({ data: { ...reviewed, state: 'withdrawn' }, error: null });
    await expect(undoReviewAction({ assessmentId: 'a1', requestId: 'req1', reviewedAt: reviewed.reviewedAt })).resolves.toMatchObject({ ok: true });
    expect(undoReview).toHaveBeenCalledWith('a1', reviewed.reviewedAt);
    expect(revalidatePath.mock.calls.map(([path]) => path)).toContain('/app/review/assessments/a1');
  });

  it('reads a review changed since the page loaded as V1’s REVIEW_NOT_CURRENT', async () => {
    undoReview.mockResolvedValue(refused(409, 'REVIEW_NOT_CURRENT'));
    await expect(undoReviewAction({ assessmentId: 'a1', requestId: 'req1', reviewedAt: reviewed.reviewedAt })).resolves.toMatchObject({
      ok: false, kind: 'blocked', message: 'The review has changed since this page loaded. Refresh the page to see where it stands.',
    });
  });

  it('refuses a malformed instant before any call', async () => {
    await expect(undoReviewAction({ assessmentId: 'a1', requestId: 'req1', reviewedAt: 'yesterday' })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(undoReview).not.toHaveBeenCalled();
  });
});
