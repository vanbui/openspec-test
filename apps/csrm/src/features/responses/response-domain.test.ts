import { describe, expect, it } from 'vitest';

import {
  assignedAnalystLine,
  draftCompletenessIssues,
  draftSummary,
  dueDateError,
  errorSummaryTitle,
  issueFieldId,
  issueMessage,
  newControlKey,
  progressLine,
  risksWithResponse,
  wireDraft,
  draftWithinBounds,
  type ResponseDraft,
  nextRoundNumber,
  participantLine,
  readinessCountLine,
  releasedForResponseToast,
  releaseMessageError,
  roundPauseLine,
  submittedFigure,
  undecidedEarlierLine,
} from './response-domain';

const round = (number: number, closedAt: string | null) => ({
  number,
  openedAt: '2026-10-01T01:00:00.000Z',
  openedBy: null,
  message: null,
  closedAt,
  closedBy: null,
  askedCount: 2,
  submittedCount: 1,
});

/* 17-UI-SPEC §3.2 (D-10, D-13): who the confirmation names and how. */
describe('participantLine (§3.2; Parts)', () => {
  it('names the Requestor and a risk owner with their count, singular and plural', () => {
    expect(participantLine({ displayName: 'Jane Doe', parts: ['requestor'], ownedRiskCount: 0 })).toBe('Jane Doe · Requestor');
    expect(participantLine({ displayName: 'Riley Chen', parts: ['risk-owner'], ownedRiskCount: 2 })).toBe('Riley Chen · Risk owner of 2 risks');
    expect(participantLine({ displayName: 'Riley Chen', parts: ['risk-owner'], ownedRiskCount: 1 })).toBe('Riley Chen · Risk owner of 1 risk');
  });

  it('joins both parts with the middle dot, the Requestor first', () => {
    expect(participantLine({ displayName: 'Jane Doe', parts: ['risk-owner', 'requestor'], ownedRiskCount: 3 })).toBe('Jane Doe · Requestor · Risk owner of 3 risks');
  });
});

describe('undecidedEarlierLine (§3.2)', () => {
  it('says nothing when earlier rounds left nothing undecided, and pluralises the count and verb', () => {
    expect(undecidedEarlierLine(0)).toBeNull();
    expect(undecidedEarlierLine(1)).toBe('1 proposal from earlier rounds is still awaiting your decision. You can decide them after this round closes.');
    expect(undecidedEarlierLine(3)).toBe('3 proposals from earlier rounds are still awaiting your decision. You can decide them after this round closes.');
  });
});

describe('the release for response facts (§3.1, §3.2, §4.1, §5.1)', () => {
  it('numbers the next round from the latest one', () => {
    expect(nextRoundNumber({ latest: null })).toBe(1);
    expect(nextRoundNumber({ latest: round(1, '2026-10-03T01:00:00.000Z') })).toBe(2);
  });

  it('counts the requirements met, or says the assessment is ready', () => {
    expect(readinessCountLine({ met: 3, total: 11, ready: false })).toBe('3 of 11 requirements met');
    expect(readinessCountLine({ met: 11, total: 11, ready: true })).toBe('Ready to release for response');
  });

  it('keeps the message to 2,000 characters after trimming', () => {
    expect(releaseMessageError('')).toBeNull();
    expect(releaseMessageError(` ${'x'.repeat(2_000)} `)).toBeNull();
    expect(releaseMessageError('x'.repeat(2_001))).toBe('Keep the message to 2,000 characters or fewer.');
  });

  it('words the success toast, the pause lines and the figure', () => {
    expect(releasedForResponseToast('ASM-0042', 1)).toBe('ASM-0042 released for response. Round 1 is open.');
    expect(roundPauseLine(2)).toBe('Editing is paused while round 2 is open. Close the round to edit, decide responses or ask the AI.');
    expect(submittedFigure(1, 2)).toBe('1 of 2 responses submitted');
    expect(submittedFigure(1, 1)).toBe('1 of 1 response submitted');
  });

  it('tells another analyst who releases, or that the request needs picking up', () => {
    expect(assignedAnalystLine('Bob Doe', 'release')).toBe('Bob Doe, the assigned Security Analyst, releases this assessment for response.');
    expect(assignedAnalystLine(null, 'release')).toBe('Pick up this request to release it for response.');
    expect(assignedAnalystLine('Bob Doe', 'close')).toBe('Bob Doe, the assigned Security Analyst, closes this round.');
  });
});

/* ---- 17-17 (17-UI-SPEC §6.3, §6.4, §7; D-31, D-33, D-35): the participant's draft ---- */

describe('the participant’s draft (§6.4, §7; D-31, D-33, D-35)', () => {
  const today = '2026-11-07';
  const permitted = ['r1', 'r2'];
  const control = (key: string, values: Record<string, string> = {}) => ({ key, status: 'Planned' as const, ...values });
  const draft = (risks: unknown[], nothingToAdd = false) => ({ schemaVersion: 1 as const, nothingToAdd, risks: risks as ResponseDraft['risks'] });

  it('checks completeness with the server’s rules: title, owner, a due date when Planned, evidence when Existing, and a reason', () => {
    expect(draftCompletenessIssues(draft([{ riskId: 'r1', controls: [control('k1', { title: '  ' })] }]), { permittedRiskIds: permitted, todayUtc: today })).toEqual([
      { riskId: 'r1', key: 'k1', field: 'title' },
      { riskId: 'r1', key: 'k1', field: 'ownerId' },
      { riskId: 'r1', key: 'k1', field: 'dueDate' },
    ]);
    expect(draftCompletenessIssues(draft([{ riskId: 'r1', controls: [{ key: 'k2', status: 'Existing', title: 'MFA', ownerId: 'jane-id' }] }]), { permittedRiskIds: permitted, todayUtc: today }))
      .toEqual([{ riskId: 'r1', key: 'k2', field: 'evidence' }]);
    expect(draftCompletenessIssues(draft([{ riskId: 'r2', controls: [], proposedOwner: { ownerId: 'jane-id', reason: ' ' } }]), { permittedRiskIds: permitted, todayUtc: today }))
      .toEqual([{ riskId: 'r2', field: 'reason' }]);
  });

  /* UR-07 (R1's confirmed reuse of §2.2's `Choose a risk owner.`): a proposal with a reason and no person is not dropped. */
  it('asks for the person of a proposed risk owner that has a reason, and counts the proposal as an item (UR-07)', () => {
    const reasonOnly = draft([{ riskId: 'r2', controls: [], proposedOwner: { ownerId: '', reason: 'She runs the portal.' } }]);
    const issues = draftCompletenessIssues(reasonOnly, { permittedRiskIds: permitted, todayUtc: today });
    expect(issues).toEqual([{ riskId: 'r2', field: 'ownerId' }]);
    expect(issueMessage(issues[0]!, reasonOnly, today)).toBe('Choose a risk owner.');
    expect(issueFieldId(issues[0]!)).toBe('response-r2-owner-ownerId');
    // A proposal opened and left empty holds nothing to lose, so it asks for nothing.
    expect(draftCompletenessIssues(draft([{ riskId: 'r2', controls: [], proposedOwner: { ownerId: '' } }], true), { permittedRiskIds: permitted, todayUtc: today })).toEqual([]);
  });

  it('asks for a due date from today to five years ahead', () => {
    const planned = (dueDate: string) => draft([{ riskId: 'r1', controls: [control('k1', { title: 'MFA', ownerId: 'jane-id', dueDate })] }]);
    expect(draftCompletenessIssues(planned('2026-11-07'), { permittedRiskIds: permitted, todayUtc: today })).toEqual([]);
    expect(draftCompletenessIssues(planned('2031-11-07'), { permittedRiskIds: permitted, todayUtc: today })).toEqual([]);
    expect(draftCompletenessIssues(planned('2026-11-06'), { permittedRiskIds: permitted, todayUtc: today })).toEqual([{ riskId: 'r1', key: 'k1', field: 'dueDate' }]);
    expect(draftCompletenessIssues(planned('2031-11-08'), { permittedRiskIds: permitted, todayUtc: today })).toEqual([{ riskId: 'r1', key: 'k1', field: 'dueDate' }]);
    expect(dueDateError('', today)).toBe('Enter the date the control will be in place.');
    expect(dueDateError('2026-11-06', today)).toBe('Enter a date from today onwards.');
    expect(dueDateError('2031-11-08', today)).toBe('Enter a date within five years.');
    expect(dueDateError('2027-01-01', today)).toBeNull();
  });

  it('needs Nothing to add for an empty response, and nothing more once it is chosen', () => {
    expect(draftCompletenessIssues(draft([]), { permittedRiskIds: permitted, todayUtc: today })).toEqual([{ riskId: null, field: 'nothingToAdd' }]);
    expect(draftCompletenessIssues(draft([{ riskId: 'r1', controls: [], comment: '   ' }]), { permittedRiskIds: permitted, todayUtc: today })).toEqual([{ riskId: null, field: 'nothingToAdd' }]);
    expect(draftCompletenessIssues(draft([], true), { permittedRiskIds: permitted, todayUtc: today })).toEqual([]);
  });

  it('summarises the response for the confirmation, with written-out plurals', () => {
    expect(draftSummary(draft([{ riskId: 'r1', controls: [control('k1')] }]), permitted)).toBe('1 proposed control, 0 proposed owners and 0 comments on 1 risk');
    expect(draftSummary(draft([
      { riskId: 'r1', controls: [control('k1'), control('k2')], comment: 'See the audit.' },
      { riskId: 'r2', controls: [], proposedOwner: { ownerId: 'jane-id', reason: 'She runs it.' }, comment: 'Thanks.' },
    ]), permitted)).toBe('2 proposed controls, 1 proposed owner and 2 comments on 2 risks');
    expect(draftSummary(draft([], true), permitted)).toBe('Nothing to add');
  });

  it('names the error summary and each problem by its risk', () => {
    expect(errorSummaryTitle(1)).toBe('1 item needs attention before you submit');
    expect(errorSummaryTitle(3)).toBe('3 items need attention before you submit');
    const issues = draftCompletenessIssues(draft([{ riskId: 'r1', controls: [control('k1', { title: 'MFA', ownerId: 'jane-id' })] }]), { permittedRiskIds: permitted, todayUtc: today });
    expect(issues.map((issue) => issueMessage(issue, draft([{ riskId: 'r1', controls: [control('k1', { title: 'MFA', ownerId: 'jane-id' })] }]), today))).toEqual(['Enter the date the control will be in place.']);
    expect(issueMessage({ riskId: null, field: 'nothingToAdd' }, draft([]), today)).toBe('Add a response to at least one risk, or choose Nothing to add.');
    expect(issueFieldId({ riskId: 'r1', key: 'k1', field: 'dueDate' })).toBe('response-r1-k1-dueDate');
  });

  it('gives each new control a key the contract accepts, never the same twice', () => {
    const keys = new Set(Array.from({ length: 50 }, () => newControlKey()));
    expect(keys.size).toBe(50);
    for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });

  it('sends the draft as the contract takes it: trimmed, empty values left out, a proposal only with its person, and only the risks the person may respond on', () => {
    expect(wireDraft(draft([
      { riskId: 'r1', controls: [control('k1', { title: '  MFA  ', ownerId: '', description: ' ', evidence: '' })], proposedOwner: { ownerId: '', reason: 'Not chosen yet' }, comment: '  ' },
      { riskId: 'other', controls: [control('k9', { title: 'Elsewhere' })] },
      { riskId: 'r2', controls: [], proposedOwner: { ownerId: 'jane-id', reason: ' She runs it. ' } },
    ]), permitted)).toEqual({
      schemaVersion: 1,
      nothingToAdd: false,
      risks: [
        { riskId: 'r1', controls: [{ key: 'k1', status: 'Planned', title: 'MFA' }] },
        { riskId: 'r2', controls: [], proposedOwner: { ownerId: 'jane-id', reason: 'She runs it.' } },
      ],
    });
  });

  it('counts the risks with a response, and words the progress line', () => {
    expect(progressLine(1, 2)).toBe('1 of 2 risks have a response');
    expect(progressLine(1, 1)).toBe('1 of 1 risk has a response');
    expect(risksWithResponse(draft([{ riskId: 'r1', controls: [control('k1')] }, { riskId: 'r2', controls: [], comment: ' ' }]), permitted)).toBe(1);
  });
});

/* R1 item 1 (WD-04; §7.4): the draft's bounds, which the server refuses with a 400 (ResponseDraft). */
describe('draftWithinBounds (WD-04)', () => {
  const comment = (riskId: string, text: string) => ({ riskId, controls: [], comment: text });
  const draftOf = (risks: ResponseDraft['risks']): ResponseDraft => ({ schemaVersion: 1, nothingToAdd: false, risks });

  it('allows 500 items and refuses 501 (controls, proposed owners and comments)', () => {
    const control = (key: string) => ({ key, status: 'Planned' as const });
    const risks = Array.from({ length: 50 }, (_, index) => ({ riskId: `r${index}`, controls: Array.from({ length: 10 }, (__, key) => control(`k${key}`)) }));
    expect(draftWithinBounds(draftOf(risks))).toBe(true);
    expect(draftWithinBounds(draftOf([...risks, comment('r-extra', 'One more.')]))).toBe(false);
    expect(draftWithinBounds(draftOf([...risks.slice(1), { riskId: 'r0', controls: risks[0]!.controls, proposedOwner: { ownerId: 'jane-id' } }]))).toBe(false);
  });

  it('measures the serialised draft in UTF-8 bytes, not characters', () => {
    /* 87,382 three-byte characters are 262,146 bytes, over the bound, though far fewer characters. */
    expect(draftWithinBounds(draftOf([comment('r1', '漢'.repeat(87_382))]))).toBe(false);
    expect(draftWithinBounds(draftOf([comment('r1', 'a'.repeat(200_000))]))).toBe(true);
    expect(draftWithinBounds(draftOf([comment('r1', 'a'.repeat(262_144))]))).toBe(false);
  });
});
