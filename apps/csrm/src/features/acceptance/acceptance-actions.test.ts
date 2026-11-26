import { afterEach, describe, expect, it, vi } from 'vitest';

const listAcceptanceRounds = vi.hoisted(() => vi.fn());
const recallAcceptanceRound = vi.hoisted(() => vi.fn());
const setExecutiveApprovers = vi.hoisted(() => vi.fn());
const recordRiskDecisions = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock('./acceptance-service', () => ({ listAcceptanceRounds, recallAcceptanceRound, recordRiskDecisions, setExecutiveApprovers }));
vi.mock('next/cache', () => ({ revalidatePath }));

import * as actions from './acceptance-actions';
import { acceptanceViewSchema } from './acceptance-schema';
import { acceptanceRoundSchema } from '@/features/review/review-schema';

/*
 * Phase 17.1 (17.1-UI-SPEC §4, §5; D-15 to D-17, D-22, D-25): the analyst's acceptance Server Actions. Each validates
 * its input with a closed schema, calls one typed service operation once, and answers a refusal with its kind, closed
 * reason and family V sentence, never the served message. Strapi decides who may act.
 */

const round1 = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: null, message: null, closedAt: '2026-11-11T01:00:00.000Z', closedBy: null, outcome: 'recalled', outcomeReason: 'Risk R-2 needs a new control.' };

afterEach(() => {
  for (const mock of [listAcceptanceRounds, recallAcceptanceRound, recordRiskDecisions, setExecutiveApprovers, revalidatePath]) mock.mockReset();
});

describe('readAcceptanceRoundsAction (§5.1 earlier rounds)', () => {
  it('reads the rounds and decisions through the typed layer', async () => {
    listAcceptanceRounds.mockResolvedValueOnce({ data: { rounds: [round1], decisions: [] }, error: null });
    await expect(actions.readAcceptanceRoundsAction({ assessmentId: 'assessment/1' })).resolves.toEqual({ ok: true, data: { rounds: [round1], decisions: [] } });
    expect(listAcceptanceRounds).toHaveBeenCalledWith('assessment/1');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('answers a refusal with its sentence and never calls the service for invalid input', async () => {
    listAcceptanceRounds.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 404 } });
    await expect(actions.readAcceptanceRoundsAction({ assessmentId: 'assessment/1' })).resolves.toEqual({ ok: false, kind: 'blocked', status: 404, message: 'This assessment is no longer available.' });
    listAcceptanceRounds.mockResolvedValueOnce({ data: null, error: { message: 'raw' } });
    await expect(actions.readAcceptanceRoundsAction({ assessmentId: 'assessment/1' })).resolves.toMatchObject({ ok: false, kind: 'retryable', message: 'The assessment service is unavailable. Please try again later.' });
    await expect(actions.readAcceptanceRoundsAction({ assessmentId: '' })).resolves.toMatchObject({ ok: false, kind: 'blocked' });
    await expect(actions.readAcceptanceRoundsAction({ assessmentId: 'a', extra: 1 })).resolves.toMatchObject({ ok: false });
    expect(listAcceptanceRounds).toHaveBeenCalledTimes(2);
  });
});

/*
 * 17.2-05 (D-11, D-13; 17.2-PLAN-CHECK ruling 13): the one round parser every reader of a round goes through, the
 * acceptance read included, takes a round an owner or approver sent back, with the sender's parts and a message of up to
 * 2,000 characters, and nothing else.
 */
describe('the one acceptance round parser (17.2-05)', () => {
  const returned = { ...round1, closedBy: { documentId: 'riley-id', displayName: 'Riley Chen' }, outcome: 'returned', outcomeReason: 'Point 1 needs the plan owner changed.', closedByParts: ['risk-owner'] };

  it('parses a returned round with the sender’s parts, and a recalled round with none', () => {
    expect(acceptanceRoundSchema.parse(returned)).toEqual(returned);
    expect(acceptanceRoundSchema.parse({ ...round1, closedByParts: null })).toEqual({ ...round1, closedByParts: null });
    expect(acceptanceViewSchema.safeParse({ rounds: [returned, { ...round1, number: 2, closedByParts: null }], decisions: [] }).success).toBe(true);
  });

  it('refuses an outcome outside the closed list and a part outside the participant parts', () => {
    expect(acceptanceRoundSchema.safeParse({ ...returned, outcome: 'rejected' }).success).toBe(false);
    expect(acceptanceRoundSchema.safeParse({ ...returned, closedByParts: ['security-analyst'] }).success).toBe(false);
    expect(acceptanceRoundSchema.safeParse({ ...returned, closedByParts: [] }).success).toBe(false);
  });

  /* WD-04: AcceptanceRound.closedByParts is uniqueItems, as latestRoundOutcomeSchema already reads it; each part once. */
  it('refuses a part named twice, and takes three different parts', () => {
    expect(acceptanceRoundSchema.safeParse({ ...returned, closedByParts: ['risk-owner', 'risk-owner'] }).success).toBe(false);
    expect(acceptanceRoundSchema.safeParse({ ...returned, closedByParts: ['requestor', 'risk-owner', 'requestor'] }).success).toBe(false);
    expect(acceptanceRoundSchema.safeParse({ ...returned, closedByParts: ['requestor', 'risk-owner', 'executive-approver'] }).success).toBe(true);
  });

  it('takes an outcome reason of 2,000 characters and refuses 2,001 (ruling 13)', () => {
    expect(acceptanceRoundSchema.safeParse({ ...returned, outcomeReason: 'm'.repeat(2_000) }).success).toBe(true);
    expect(acceptanceRoundSchema.safeParse({ ...returned, outcomeReason: 'm'.repeat(2_001) }).success).toBe(false);
  });
});

/* 17.1-14 Task 2 (17.1-UI-SPEC §5.3, §12 V3; D-25; Orchestrator amendment 1): recall with the reason participants read. */
describe('recallAcceptanceRoundAction (§5.3)', () => {
  const input = { assessmentId: 'assessment/1', requestId: 'request/1', roundNumber: 1, reason: '  R-2 needs a new control.  ', assignedAnalystName: 'Bob Doe' };

  it('recalls the open round with the trimmed reason and revalidates the pages that change', async () => {
    recallAcceptanceRound.mockResolvedValueOnce({ data: round1, error: null });
    await expect(actions.recallAcceptanceRoundAction(input)).resolves.toEqual({ ok: true, data: round1 });
    expect(recallAcceptanceRound).toHaveBeenCalledWith('assessment/1', 1, 'R-2 needs a new control.');
    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual([
      '/app/review/assessments/assessment%2F1', '/app/review/assessments', '/app/assessments/assessment%2F1', '/app/assessments', '/app/requests/request%2F1', '/app',
    ]);
  });

  it('refuses an empty or over-long reason with §5.3’s field errors before calling Strapi', async () => {
    await expect(actions.recallAcceptanceRoundAction({ ...input, reason: '   ' })).resolves.toEqual({ ok: false, kind: 'field', status: 400, message: 'Give a reason for recalling the round.' });
    await expect(actions.recallAcceptanceRoundAction({ ...input, reason: 'x'.repeat(501) })).resolves.toEqual({ ok: false, kind: 'field', status: 400, message: 'Keep the reason to 500 characters or fewer.' });
    expect(recallAcceptanceRound).not.toHaveBeenCalled();
  });

  it('answers each refusal with V3’s recall sentence', async () => {
    recallAcceptanceRound.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 409, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' } });
    await expect(actions.recallAcceptanceRoundAction(input)).resolves.toEqual({
      ok: false, kind: 'blocked', status: 409, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', message: 'Acceptance round 1 has already ended. Refresh the page to see where it stands.',
    });
    recallAcceptanceRound.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 403, reason: 'NOT_ASSIGNED_ANALYST' } });
    await expect(actions.recallAcceptanceRoundAction(input)).resolves.toMatchObject({ kind: 'blocked', message: 'Only Bob Doe, the Security Analyst assigned to this request, can recall the round.' });
    recallAcceptanceRound.mockResolvedValueOnce({ data: null, error: { message: 'raw' } });
    await expect(actions.recallAcceptanceRoundAction(input)).resolves.toMatchObject({ kind: 'retryable', message: 'We couldn’t recall the round. Try again.' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

/* 17.1-14 Task 3 (17.1-UI-SPEC §4, §12 V2; D-15 to D-17; new decision 18): naming executive approvers in one batch. */
describe('setExecutiveApproversAction (§4)', () => {
  const input = {
    assessmentId: 'assessment/1', requestId: 'request/1', items: [{ riskId: 'r-1', approverId: 'sam-id' }, { riskId: 'r-2', approverId: 'sam-id' }],
    approverName: 'Sam Reyes', riskNumbers: { 'r-1': 'R-1', 'r-2': 'R-2' },
  };
  const result = { applied: [{ riskId: 'r-1', previousApproverId: null, approverId: 'sam-id' }], unchanged: [{ riskId: 'r-2' }] };

  it('names the approvers in one call and revalidates the pages that change', async () => {
    setExecutiveApprovers.mockResolvedValueOnce({ data: result, error: null });
    await expect(actions.setExecutiveApproversAction(input)).resolves.toEqual({ ok: true, data: result });
    expect(setExecutiveApprovers).toHaveBeenCalledWith('assessment/1', input.items);
    expect(revalidatePath).toHaveBeenCalledWith('/app/review/assessments/assessment%2F1');
  });

  it('answers V2 with the person, the risk the refusal names and the served reason', async () => {
    setExecutiveApprovers.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 409, reason: 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', refusedRiskId: 'r-2', eligibility: 'is-reviewer' } });
    await expect(actions.setExecutiveApproversAction(input)).resolves.toEqual({
      ok: false, kind: 'field', status: 409, reason: 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', message: 'Sam Reyes can’t approve R-2: reviewed this assessment. Choose someone else.',
    });
    setExecutiveApprovers.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 409, reason: 'ACCEPTANCE_ROUND_OPEN' } });
    await expect(actions.setExecutiveApproversAction(input)).resolves.toMatchObject({ kind: 'blocked', message: 'An acceptance round is open, so the assessment can’t change until you recall it.' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('never calls Strapi for an empty or malformed batch', async () => {
    await expect(actions.setExecutiveApproversAction({ ...input, items: [] })).resolves.toMatchObject({ ok: false });
    await expect(actions.setExecutiveApproversAction({ ...input, items: [{ riskId: '', approverId: null }] })).resolves.toMatchObject({ ok: false });
    expect(setExecutiveApprovers).not.toHaveBeenCalled();
  });
});

/*
 * 17.1-15 (17.1-UI-SPEC §7.2; D-34): the record bar sends every prepared decision in one batch, with the round number the
 * page shows; a refusal keeps the prepared input, which lives in the page's session store.
 */
describe('recordRiskDecisionsAction (§7.2)', () => {
  const item = { riskId: 'risk-1', roundNumber: 1, act: 'decide' as const, choice: 'Accept' as const, rationale: 'Within appetite.' };
  const input = { assessmentId: 'assessment/1', requestId: 'request/1', roundNumber: 1, items: [item], riskNumbers: { 'risk-1': 'RSK-0042' }, treatmentOwnerNames: {} };
  const result = { applied: [{ riskId: 'risk-1', decisionId: 'd-1', act: 'decide', revision: 1, acceptanceState: 'decided' }], unchanged: [] };

  it('records the whole batch in one call and revalidates the participant and analyst pages', async () => {
    recordRiskDecisions.mockResolvedValueOnce({ data: result, error: null });
    await expect(actions.recordRiskDecisionsAction(input)).resolves.toEqual({ ok: true, data: result });
    expect(recordRiskDecisions).toHaveBeenCalledTimes(1);
    expect(recordRiskDecisions).toHaveBeenCalledWith('assessment/1', [item]);
    expect(revalidatePath).toHaveBeenCalledWith('/app/assessments/assessment%2F1');
    expect(revalidatePath).toHaveBeenCalledWith('/app/review/assessments/assessment%2F1');
  });

  it('answers a failure with V4’s retryable sentence and records nothing', async () => {
    recordRiskDecisions.mockResolvedValueOnce({ data: null, error: { message: 'raw' } });
    await expect(actions.recordRiskDecisionsAction(input)).resolves.toMatchObject({ ok: false, kind: 'retryable', message: 'We couldn’t record your decisions. They’re kept here. Try again.' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('answers a refusal with V4, naming the item the refusal names from the page', async () => {
    const two = { ...input, items: [item, { riskId: 'risk-2', roundNumber: 1, act: 'decide' as const, choice: 'Treat' as const, treatmentPlan: 'Sign it.', treatmentOwnerId: 'jane-id', treatmentResolveDate: '2027-06-30' }], riskNumbers: { 'risk-1': 'RSK-0042', 'risk-2': 'RSK-0043' }, treatmentOwnerNames: { 'risk-2': 'Jane Doe' } };
    recordRiskDecisions.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 409, reason: 'OWNER_NOT_ELIGIBLE', refusedRiskId: 'risk-2' } });
    await expect(actions.recordRiskDecisionsAction(two)).resolves.toEqual({ ok: false, kind: 'field', status: 409, reason: 'OWNER_NOT_ELIGIBLE', riskId: 'risk-2', message: 'Jane Doe can’t be the treatment owner. Choose someone else.' });
    recordRiskDecisions.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 409, reason: 'DECISION_NOT_AVAILABLE', refusedRiskId: 'risk-1', decisionBecause: 'revision-limit' } });
    await expect(actions.recordRiskDecisionsAction(two)).resolves.toMatchObject({ kind: 'blocked', riskId: 'risk-1', message: 'RSK-0042 can’t take this decision now: it has had as many revisions as a round allows. Refresh the page.' });
    recordRiskDecisions.mockResolvedValueOnce({ data: null, error: { message: 'raw', status: 409, reason: 'ACCEPTANCE_ROUND_CHANGED', refusedRiskId: 'risk-1' } });
    await expect(actions.recordRiskDecisionsAction(two)).resolves.toMatchObject({ kind: 'blocked', message: 'Acceptance round 1 has ended, so nothing was recorded. Your prepared decisions are kept for when you’re asked again.' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  /* Code review WD-06: the web closes the item to the contract's keys and bounds; which fields an act takes is Strapi's. */
  it('never calls Strapi for an empty batch, an item with a key the contract does not have, or a round the items do not carry', async () => {
    await expect(actions.recordRiskDecisionsAction({ ...input, items: [] })).resolves.toMatchObject({ ok: false });
    await expect(actions.recordRiskDecisionsAction({ ...input, items: [{ ...item, extra: 1 }] })).resolves.toMatchObject({ ok: false });
    await expect(actions.recordRiskDecisionsAction({ ...input, items: [{ ...item, roundNumber: 2 }] })).resolves.toMatchObject({ ok: false });
    expect(recordRiskDecisions).not.toHaveBeenCalled();
  });
});
