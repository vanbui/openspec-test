import { describe, expect, it } from 'vitest';

import type { RiskDecisionView } from '@/features/assessments/assessment-schema';

import { criticalAuthority, decisionRow, highAuthority, participantRisk, sam, viewerAct } from '@/test/participant-decision-fixtures';

import {
  ACCEPTANCE_ROUND_ID,
  APPROVER_SHEET_EMPTY,
  approverClearingLine,
  approverCoverageLine,
  everyApproverRiskOption,
  EXECUTIVE_APPROVER_HINT,
  acceptancePausedLines,
  acceptUnavailableLine,
  authorityLine,
  buildDecisionItem,
  decideActionLabel,
  decisionWaitingLine,
  voidedDecisionLine,
  prefilledDecision,
  preparedCountLine,
  rationaleLabel,
  rationaleRequired,
  readyLine,
  recommendationLine,
  recordConfirmationFacts,
  recordedToast,
  resetToast,
  validatePreparedDecision,
  awaitingDecisionOption,
  decisionOutlookLine,
  decisionOutlookLines,
  earlierRounds,
  earlierRoundsToggle,
  RECALL_REASON_LABEL,
  recallConfirmation,
  recalledToast,
  recallReasonError,
  otherAnalystLine,
  namedPartLine,
  viewerNamedPart,
  releaseConfirmationFacts,
  releasedToast,
  releaseReadinessLine,
  roundProgress,
  waitingOnLines,
} from './acceptance-domain';

/*
 * Phase 17.1 (17.1-UI-SPEC §5.1 to §5.3; D-22, D-23, D-41, D-42; X-46): the analyst form of the round panel and the
 * release and close confirmation, worded once from the served round summary and each risk's decision rows.
 */

const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
const openRound = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: { documentId: 'bob-id', displayName: 'Bob Doe' }, message: 'Please decide by Friday.', closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };

function decide(id: string, riskId: string, choice: 'Accept' | 'Treat', reviewDate: string, overrides: Partial<RiskDecisionView> = {}): RiskDecisionView {
  return {
    id, riskId, riskNumber: riskId.toUpperCase(), roundNumber: 1, act: 'decide', part: 'risk-owner', actor: riley, choice,
    rationale: choice === 'Accept' ? 'Within appetite.' : null, comment: null, treatmentPlan: choice === 'Treat' ? 'Patch it.' : null,
    treatmentOwner: choice === 'Treat' ? jane : null, treatmentResolveDate: choice === 'Treat' ? '2027-02-01' : null, reviewDate,
    authority: 'risk-owner', residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [], voidCause: null,
    voidRoundNumber: null, recordedAt: '2026-11-11T01:00:00.000Z', ...overrides,
  };
}
const authority = { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false };

describe('the analyst form of the round panel (§5.1)', () => {
  it('names the section the submit confirmation focuses', () => {
    expect(ACCEPTANCE_ROUND_ID).toBe('acceptance-round');
  });

  it('words the open round, its pause line and its progress with the figure link', () => {
    const view = roundProgress({ current: openRound, latest: openRound, progress: { decided: 1, total: 3 }, waitingOn: [], lastDecisionId: 'd-1' });
    expect(view).toEqual({
      title: 'Acceptance round 1 is open',
      pause: 'Editing is paused until you recall round 1, or release the assessment and close the request.',
      progress: '1 of 3 risks decided',
      awaiting: 2,
      figure: '2 risks await a decision',
    });
    expect(roundProgress({ current: openRound, latest: openRound, progress: { decided: 2, total: 3 }, waitingOn: [], lastDecisionId: 'd-1' })?.figure).toBe('1 risk awaits a decision');
    expect(roundProgress({ current: openRound, latest: openRound, progress: { decided: 3, total: 3 }, waitingOn: [], lastDecisionId: 'd-1' })?.figure).toBeNull();
    expect(roundProgress({ current: null, latest: openRound, progress: { decided: 0, total: 0 }, waitingOn: [], lastDecisionId: null })).toBeNull();
  });

  it('lists who the round waits on, one line per person and act', () => {
    expect(waitingOnLines([
      { person: riley, toDecide: 2, toApprove: 0 },
      { person: jane, toDecide: 0, toApprove: 1 },
    ])).toEqual(['Riley Chen · 2 to decide', 'Jane Doe · 1 to approve']);
    expect(waitingOnLines([])).toEqual([]);
  });

  it('says whether the assessment is ready to release and close', () => {
    expect(releaseReadinessLine(false)).toBe('Release and close once every risk has a valid decision.');
    expect(releaseReadinessLine(true)).toBe('Ready to release and close');
  });

  it('tells another analyst who acts', () => {
    expect(otherAnalystLine('Bob Doe')).toBe('Bob Doe, the assigned Security Analyst, recalls this round or releases and closes it.');
    expect(otherAnalystLine(null)).toBeNull();
  });

  it('words the paused editor’s lines and the Show option (§5.2)', () => {
    expect(acceptancePausedLines(2)).toEqual({
      risks: 'Editing is paused while acceptance round 2 is open. Recall the round to edit.',
      proposals: 'Acceptance round 2 is open, so the AI can’t be asked and proposals can’t be decided until you recall it.',
      participants: 'Risk owners and executive approvers can change once round 2 is recalled.',
    });
    expect(awaitingDecisionOption(1)).toBe('Awaiting a decision (1)');
  });
});

describe('the release and close confirmation (§5.3)', () => {
  const blocks = [
    { authority, decisions: [decide('d-1', 'r-1', 'Accept', '2027-11-11')] },
    { authority, decisions: [decide('d-2', 'r-2', 'Treat', '2027-05-11')] },
    { authority, decisions: [decide('d-3', 'r-3', 'Treat', '2027-08-11')] },
  ];

  it('lists the five things release and close does, with the counts and the earliest decision review date', () => {
    expect(releaseConfirmationFacts({ assessmentNumber: 'ASM-0042', requestNumber: 'RAR-2026-0042', blocks, nextReviewDate: null })).toEqual({
      title: 'Release ASM-0042 and close RAR-2026-0042?',
      items: [
        'The assessment becomes read-only for everyone.',
        'The request closes.',
        'Each risk takes its decision: 1 accepted, 2 treated.',
        'Next review date: 11 May 2027, the earliest decision review date.',
        'Everyone taking part is told.',
      ],
    });
  });

  it('names the analyst’s date when it comes first, and counts time-limited exceptions', () => {
    const exception = {
      authority: { kind: 'executive-exception' as const, reviewIntervalMonths: 6, exception: true, executiveApproverRequired: true, treatmentExpected: true },
      decisions: [decide('d-4', 'r-4', 'Accept', '2027-03-01', { part: 'executive-approver', authority: 'executive-exception' })],
    };
    const facts = releaseConfirmationFacts({ assessmentNumber: 'ASM-0042', requestNumber: 'RAR-2026-0042', blocks: [...blocks, exception], nextReviewDate: '2027-01-15' });
    expect(facts.items[2]).toBe('Each risk takes its decision: 2 accepted, 2 treated, 1 as time-limited exception.');
    expect(facts.items[3]).toBe('Next review date: 15 January 2027, the date you set.');
  });

  it('confirms the release in the toast', () => {
    expect(releasedToast('ASM-0042', 'RAR-2026-0042')).toBe('ASM-0042 released. RAR-2026-0042 is closed.');
  });
});

/* 17.1-14 Task 2 (17.1-UI-SPEC §2.2, §5.3; D-25, D-40; X-47; Orchestrator amendments 1 and 4). */
describe('recall and what a resubmission voids', () => {
  it('words the recall confirmation, with the peer approval clause only when the policy needs one', () => {
    expect(recallConfirmation(1, false)).toEqual({
      title: 'Recall acceptance round 1?',
      body: 'The people deciding can’t act in round 1 once it’s recalled. Decisions already recorded stand only while their risks stay unchanged. You’ll mark the assessment reviewed again before you submit.',
      confirm: 'Recall round 1',
    });
    expect(recallConfirmation(2, true).body).toBe('The people deciding can’t act in round 2 once it’s recalled. Decisions already recorded stand only while their risks stay unchanged. You’ll mark the assessment reviewed again, and ask for peer approval again, before you submit.');
  });

  it('checks the reason participants will see: required and at most 500 characters after trimming', () => {
    expect(RECALL_REASON_LABEL).toBe('Reason (participants will see this)');
    expect(recallReasonError('   ')).toBe('Give a reason for recalling the round.');
    expect(recallReasonError('x'.repeat(501))).toBe('Keep the reason to 500 characters or fewer.');
    expect(recallReasonError(` ${'x'.repeat(500)} `)).toBeNull();
  });

  it('confirms the recall in the toast', () => {
    expect(recalledToast(1)).toBe('Acceptance round 1 recalled. You can edit the assessment again.');
  });

  it('says whether each recorded decision stands or will be decided again (X-47)', () => {
    expect(decisionOutlookLine({ stands: true, decidedBy: riley, roundNumber: 1 })).toEqual({ again: false, text: 'Riley Chen’s decision from round 1 stands if you submit again.' });
    expect(decisionOutlookLine({ stands: false, decidedBy: riley, roundNumber: 1 })).toEqual({ again: true, badge: 'Will be decided again', text: 'Changed since Riley Chen decided in round 1: they will decide again.' });
    expect(decisionOutlookLine(null)).toBeNull();
    expect(decisionOutlookLine({ stands: true, decidedBy: null, roundNumber: 1 })).toBeNull();
  });

  it('lists the earlier rounds before the open one, each with its recall reason', () => {
    const recalled = { number: 1, openedAt: '2026-11-09T01:00:00.000Z', openedBy: null, message: null, closedAt: '2026-11-10T01:00:00.000Z', closedBy: null, outcome: 'recalled' as const, outcomeReason: 'R-2 needs a new control.', closedByParts: null };
    expect(earlierRounds([{ ...openRound, number: 2 }, recalled], 2)).toEqual([{ number: 1, openedAt: recalled.openedAt, closedAt: recalled.closedAt, reason: 'Recalled: “R-2 needs a new control.”' }]);
    expect(earlierRoundsToggle(2)).toBe('Earlier rounds (1)');
    expect(earlierRoundsToggle(1)).toBeNull();
  });

  /* 17.2-13 (§6.3; ruling 23): a returned earlier round carries who returned it, in which part, and the message. */
  it('carries a returned earlier round’s outcome, for its returned line', () => {
    const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
    const returned = { number: 1, openedAt: '2026-11-09T01:00:00.000Z', openedBy: null, message: null, closedAt: '2026-11-10T01:00:00.000Z', closedBy: riley, outcome: 'returned' as const, outcomeReason: 'Point 1 needs a new owner.', closedByParts: ['risk-owner' as const] };
    expect(earlierRounds([{ ...openRound, number: 2 }, returned], 2)).toEqual([{
      number: 1, openedAt: returned.openedAt, closedAt: returned.closedAt, reason: null,
      returned: { number: 1, closedAt: returned.closedAt, closedByName: 'Riley Chen', closedByParts: ['risk-owner'], message: 'Point 1 needs a new owner.' },
    }]);
  });
});

/*
 * 17.1-15 Task 1 (17.1-UI-SPEC §7.1, §7.2; D-26, D-27, D-34, D-36, D-58): the decider's lines, the pre-fill from the
 * recommendation, the Accept rules, the closed item and the record confirmation, worded from the served facts only.
 */
describe('the decision area (§7.1) and the record confirmation (§7.2)', () => {
  const today = '2026-11-14';
  const moderate = participantRisk();

  it('opens with the served authority line and the recommendation, never worded as a decision', () => {
    expect(authorityLine(moderate, moderate.viewerActs[0]!)).toBe('You decide this Moderate risk as its risk owner. Review within 12 months.');
    expect(recommendationLine(moderate.recommendation)).toBe('The Security Analyst recommends accepting this risk.');
    expect(recommendationLine({ treatmentAction: 'Treat', advice: null, suggestedTreatmentOwner: null, suggestedResolveDate: null })).toBe('The Security Analyst recommends treating this risk.');
    expect(recommendationLine(null)).toBeNull();
  });

  /*
   * 22 verification gap 2 (D-14; 17.1 D-27; decision 8's "Treatment is required"): the Accept rationale's label follows the
   * served treatment expectation, never who decides. The Admin may expect treatment at a rating the risk owner decides
   * alone, and may let a rating that needs an approval expect none.
   */
  it('labels the Accept rationale by the served treatment expectation, not by who decides', () => {
    const accept = { ...prefilledDecision(moderate, moderate.viewerActs[0]!), choice: 'Accept' as const };
    const ownerExpected = participantRisk({ authority: { kind: 'risk-owner', reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: true } });
    expect(rationaleLabel(accept, ownerExpected, ownerExpected.viewerActs[0]!)).toBe('Why treatment isn’t practicable');
    const approvalNotExpected = participantRisk({ residualRating: 'High', authority: { kind: 'risk-owner-with-executive-approval', reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true, treatmentExpected: false } });
    expect(rationaleLabel(accept, approvalNotExpected, approvalNotExpected.viewerActs[0]!)).toBe('Why you accept this risk');
    expect(rationaleLabel(accept, moderate, moderate.viewerActs[0]!)).toBe('Why you accept this risk');
    const high = participantRisk({ residualRating: 'High', authority: highAuthority });
    expect(rationaleLabel(accept, high, high.viewerActs[0]!)).toBe('Why treatment isn’t practicable');
    expect(rationaleRequired(accept, ownerExpected, ownerExpected.viewerActs[0]!)).toBe(true);
  });

  it('pre-fills the form from the recommendation', () => {
    expect(prefilledDecision(moderate, moderate.viewerActs[0]!)).toEqual({ choice: 'Accept', rationale: '', treatmentPlan: '', treatmentOwner: riley, treatmentResolveDate: '', approve: false, comment: '' });
  });

  it('needs a rationale to accept, and asks for it in §7.1’s words', () => {
    const empty = prefilledDecision(moderate, moderate.viewerActs[0]!);
    expect(validatePreparedDecision(empty, { risk: moderate, act: moderate.viewerActs[0]!, today })).toEqual({ rationale: 'Write why you accept this risk.' });
    expect(validatePreparedDecision({ ...empty, rationale: '  ' }, { risk: moderate, act: moderate.viewerActs[0]!, today })).toEqual({ rationale: 'Write why you accept this risk.' });
    expect(validatePreparedDecision({ ...empty, rationale: 'x'.repeat(2_001) }, { risk: moderate, act: moderate.viewerActs[0]!, today })).toEqual({ rationale: 'Keep this to 2,000 characters or fewer.' });
    expect(validatePreparedDecision({ ...empty, rationale: 'Within appetite.' }, { risk: moderate, act: moderate.viewerActs[0]!, today })).toEqual({});
  });

  it('builds the closed decide item with the served round number, and nothing an Accept forbids', () => {
    const values = { ...prefilledDecision(moderate, moderate.viewerActs[0]!), rationale: '  Within appetite.  ', treatmentPlan: 'left over', treatmentResolveDate: '2027-01-01' };
    expect(buildDecisionItem({ risk: moderate, act: moderate.viewerActs[0]!, values, roundNumber: 1 })).toEqual({ riskId: 'risk-1', roundNumber: 1, act: 'decide', choice: 'Accept', rationale: 'Within appetite.' });
    const revising = viewerAct({ revisesDecisionId: 'd-1' });
    expect(buildDecisionItem({ risk: moderate, act: revising, values, roundNumber: 2 })).toEqual({ riskId: 'risk-1', roundNumber: 2, act: 'decide', choice: 'Accept', rationale: 'Within appetite.', revisesDecisionId: 'd-1' });
  });

  it('says what is ready, and counts the prepared decisions and the recorded ones', () => {
    expect(readyLine({ ...prefilledDecision(moderate, moderate.viewerActs[0]!), rationale: 'Fine.' })).toBe('Ready to record: Accept');
    expect(preparedCountLine(1)).toBe('1 decision ready to record');
    expect(preparedCountLine(2)).toBe('2 decisions ready to record');
    expect(recordedToast(1)).toBe('1 decision recorded.');
    expect(recordedToast(3)).toBe('3 decisions recorded.');
  });

  it('lists each risk’s choice, authority and review date in the confirmation', () => {
    const values = { ...prefilledDecision(moderate, moderate.viewerActs[0]!), rationale: 'Fine.' };
    const facts = recordConfirmationFacts({ assessmentNumber: 'ASM-0042', items: [{ risk: moderate, act: moderate.viewerActs[0]!, values }] });
    expect(facts.title).toBe('Record 1 decision on ASM-0042?');
    expect(facts.confirm).toBe('Record 1 decision');
    expect(facts.items).toEqual([{ riskId: 'risk-1', heading: 'RSK-0042 · Accept', lines: ['Authority: Risk owner', 'Review by 14 November 2027', 'Retained without further treatment.'], replacesAt: null }]);
    expect(facts.closing).toBe('Each decision is recorded with your name and the time. The Security Analyst and everyone taking part will see it. You can revise it until the assessment is released.');
  });

  it('names who acts next when the act does not complete the authority', () => {
    const high = participantRisk({ residualRating: 'High', authority: highAuthority, executiveApprover: sam, viewerActs: [viewerAct({ previewReviewDate: null })] });
    const values = { ...prefilledDecision(high, high.viewerActs[0]!), rationale: 'Treatment isn’t practicable.' };
    expect(recordConfirmationFacts({ assessmentNumber: 'ASM-0042', items: [{ risk: high, act: high.viewerActs[0]!, values }] }).items[0]!.lines)
      .toEqual(['Authority: Risk owner, approved by the executive approver', 'Sam Reyes approves it next.', 'Retained without further treatment.']);
    expect(decisionRow().id).toBe('d-1');
  });
});

/* 17.1-15 Task 2 (§7.1; D-27, D-28; G-16): Treat's fields, the planned-control rule and the date bounds. */
describe('Treat and the planned-control rule (§7.1)', () => {
  const today = '2026-11-14';
  const planned = participantRisk({ residualRating: 'Low', viewerActs: [viewerAct({ acceptAvailable: false, plannedControlLabel: 'CTL-0007 File signing' })] });
  const act = planned.viewerActs[0]!;
  const treat = { ...prefilledDecision(planned, act), treatmentPlan: 'Sign every artefact.', treatmentResolveDate: '2027-06-30' };

  it('pre-fills Treat where Accept is not available, and says why', () => {
    expect(prefilledDecision(planned, act).choice).toBe('Treat');
    expect(acceptUnavailableLine(act)).toBe('Accept isn’t available: CTL-0007 File signing is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.');
    expect(acceptUnavailableLine(viewerAct())).toBeNull();
  });

  /* Phase 17.2 (17.2-12; F-I5; 17.2-UI-SPEC §3.1): the contest sentence lives in the domain, only beside the raise act. */
  it('appends the contest sentence only when the viewer may contest, and returns 17.1’s line unchanged otherwise', () => {
    const line = 'Accept isn’t available: CTL-0007 File signing is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.';
    expect(acceptUnavailableLine(act, { canContest: true })).toBe(`${line} If you think this is wrong, contest it.`);
    expect(acceptUnavailableLine(act, { canContest: false })).toBe(line);
    expect(acceptUnavailableLine(act)).toBe(line);
    expect(acceptUnavailableLine(viewerAct(), { canContest: true })).toBeNull();
  });

  it('needs a plan, a treatment owner and a resolve date after today within five years', () => {
    const context = { risk: planned, act, today };
    expect(validatePreparedDecision(treat, context)).toEqual({});
    expect(validatePreparedDecision({ ...treat, treatmentPlan: ' ', treatmentOwner: null, treatmentResolveDate: '' }, context)).toEqual({
      treatmentPlan: 'Write the treatment plan.', treatmentOwner: 'Choose a treatment owner.', treatmentResolveDate: 'Choose a resolve date after today.',
    });
    expect(validatePreparedDecision({ ...treat, treatmentResolveDate: today }, context)).toEqual({ treatmentResolveDate: 'Choose a resolve date after today.' });
    expect(validatePreparedDecision({ ...treat, treatmentResolveDate: '2031-11-14' }, context)).toEqual({});
    expect(validatePreparedDecision({ ...treat, treatmentResolveDate: '2031-11-15' }, context)).toEqual({ treatmentResolveDate: 'Choose a resolve date within five years.' });
    expect(validatePreparedDecision({ ...treat, treatmentPlan: 'x'.repeat(2_001) }, context)).toEqual({ treatmentPlan: 'Keep this to 2,000 characters or fewer.' });
    expect(validatePreparedDecision({ ...treat, choice: 'Accept', rationale: 'Fine.' }, context)).toEqual({ choice: 'Accept isn’t available: CTL-0007 File signing is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.' });
  });

  it('builds the closed Treat item, with the optional rationale only when written', () => {
    expect(buildDecisionItem({ risk: planned, act, values: treat, roundNumber: 1 })).toEqual({
      riskId: 'risk-1', roundNumber: 1, act: 'decide', choice: 'Treat', treatmentPlan: 'Sign every artefact.', treatmentOwnerId: 'riley-id', treatmentResolveDate: '2027-06-30',
    });
    expect(buildDecisionItem({ risk: planned, act, values: { ...treat, rationale: ' Cheaper than a breach. ' }, roundNumber: 1 })).toMatchObject({ rationale: 'Cheaper than a breach.' });
  });

  it('summarises a prepared Treat and lists its resolve date and treatment owner in the confirmation', () => {
    expect(readyLine(treat)).toBe('Ready to record: Treat · Resolve by 30 June 2027 · Treatment owner Riley Chen');
    expect(recordConfirmationFacts({ assessmentNumber: 'ASM-0042', items: [{ risk: planned, act, values: treat }] }).items[0]!.lines)
      .toEqual(['Authority: Risk owner', 'Review by 14 November 2027', 'Resolve by 30 June 2027 · Treatment owner Riley Chen']);
    expect(resetToast('RSK-0042')).toBe('Decision on RSK-0042 reset.');
  });
});

/* 17.1-15 Task 3 (§7.1, §7.3, §7.6; D-29, D-30, D-35, D-38): who decides High and Critical risks, revisions and voids. */
describe('High approval, Critical exception, revisions and voids (§7.1, §7.3, §7.6)', () => {
  const today = '2026-11-14';
  const high = participantRisk({ residualRating: 'High', authority: highAuthority, executiveApprover: sam });
  const critical = participantRisk({ residualRating: 'Critical', authority: criticalAuthority, executiveApprover: sam });
  const approve = viewerAct({ act: 'approve', part: 'executive-approver', approvesDecisionId: 'd-1' });

  it('words each authority line from the served authority and the viewer’s part', () => {
    expect(authorityLine(high, viewerAct())).toBe('You decide this High risk. Then Sam Reyes, the executive approver, approves your decision. Review within 6 months.');
    expect(authorityLine(high, approve)).toBe('Riley Chen decided this High risk. As executive approver, you approve their decision.');
    expect(authorityLine(critical, viewerAct({ act: 'propose' }))).toBe('You propose a decision on this Critical risk. Sam Reyes, the executive approver, then decides it as a time-limited exception, reviewed within 3 months.');
    expect(authorityLine(critical, viewerAct({ part: 'executive-approver' }))).toBe('You decide this Critical risk as executive approver. It’s recorded as a time-limited exception, reviewed within 3 months.');
  });

  it('says why a served act waits, and labels the phone action per act', () => {
    expect(decisionWaitingLine(high, viewerAct({ act: 'approve', part: 'executive-approver', allowed: false, because: 'owner-has-not-decided' }))).toBe('Riley Chen hasn’t decided yet. You’ll be asked to approve once they do.');
    expect(decisionWaitingLine(critical, viewerAct({ act: 'propose', allowed: false, because: 'executive-has-decided' }))).toBe('Sam Reyes decided this risk as executive approver, so your proposal is closed for this round.');
    expect(decisionWaitingLine(high, viewerAct())).toBeNull();
    expect(decideActionLabel(high, viewerAct())).toBe('Decide RSK-0042');
    expect(decideActionLabel(critical, viewerAct({ act: 'propose' }))).toBe('Propose on RSK-0042');
    expect(decideActionLabel(high, approve)).toBe('Approve on RSK-0042');
    expect(decideActionLabel(high, viewerAct({ revisesDecisionId: 'd-1' }))).toBe('Revise decision on RSK-0042');
  });

  it('builds an approval with the owner’s decision and the optional comment, and no choice', () => {
    const values = { ...prefilledDecision(high, approve), approve: true, comment: '  ' };
    expect(buildDecisionItem({ risk: high, act: approve, values, roundNumber: 1 })).toEqual({ riskId: 'risk-1', roundNumber: 1, act: 'approve', approvesDecisionId: 'd-1' });
    expect(buildDecisionItem({ risk: high, act: approve, values: { ...values, comment: ' Agreed. ' }, roundNumber: 1 })).toEqual({ riskId: 'risk-1', roundNumber: 1, act: 'approve', approvesDecisionId: 'd-1', comment: 'Agreed.' });
  });

  /* 17.1-UI-SPEC amendment 10 (ruling 45; code review WD-04): the 500-character comment's error names its own limit. */
  it('names the approval comment’s 500-character limit in its error', () => {
    const values = { ...prefilledDecision(high, approve), approve: true };
    expect(validatePreparedDecision({ ...values, comment: 'x'.repeat(500) }, { risk: high, act: approve, today })).toEqual({});
    expect(validatePreparedDecision({ ...values, comment: 'x'.repeat(501) }, { risk: high, act: approve, today })).toEqual({ comment: 'Keep the comment to 500 characters or fewer.' });
  });

  /* 17.1-UI-SPEC amendment 7 (17.1-PLAN-CHECK ruling 34): the exception rationale's error matches its field, whatever the choice. */
  it('needs the exception rationale from the Critical approver, whatever the choice, in amendment 7’s words', () => {
    const act = viewerAct({ part: 'executive-approver' });
    const treat = { ...prefilledDecision(critical, act), choice: 'Treat' as const, treatmentPlan: 'Replace it.', treatmentResolveDate: '2027-06-30' };
    expect(validatePreparedDecision(treat, { risk: critical, act, today })).toEqual({ rationale: 'Write why the organisation runs this risk as an exception.' });
    const accept = { ...prefilledDecision(critical, act), choice: 'Accept' as const, rationale: '  ' };
    expect(validatePreparedDecision(accept, { risk: critical, act, today })).toEqual({ rationale: 'Write why the organisation runs this risk as an exception.' });
  });

  it('keeps §7.1’s rationale error for every rationale that is not the Critical exception', () => {
    const owner = viewerAct();
    const accept = { ...prefilledDecision(high, owner), choice: 'Accept' as const, rationale: '' };
    expect(validatePreparedDecision(accept, { risk: high, act: owner, today })).toEqual({ rationale: 'Write why you accept this risk.' });
    const proposal = viewerAct({ act: 'propose' });
    expect(validatePreparedDecision({ ...prefilledDecision(critical, proposal), choice: 'Accept' as const, rationale: '' }, { risk: critical, act: proposal, today })).toEqual({ rationale: 'Write why you accept this risk.' });
  });

  it('pre-fills the Critical approver from the owner’s proposal, and a revision from the standing decision', () => {
    const proposal = decisionRow({ id: 'p-1', act: 'propose', choice: 'Treat', rationale: 'Cost.', treatmentPlan: 'Replace it.', treatmentOwner: sam, treatmentResolveDate: '2027-09-30' });
    const withProposal = { ...critical, decisions: [proposal] };
    expect(prefilledDecision(withProposal, viewerAct({ part: 'executive-approver' }))).toMatchObject({ choice: 'Treat', treatmentPlan: 'Replace it.', treatmentOwner: sam, treatmentResolveDate: '2027-09-30', rationale: '' });
    const standing = decisionRow({ id: 'd-1', choice: 'Accept', rationale: 'Within appetite.' });
    expect(prefilledDecision({ ...high, decisions: [standing] }, viewerAct({ revisesDecisionId: 'd-1' }))).toMatchObject({ choice: 'Accept', rationale: 'Within appetite.' });
  });

  it('confirms an exception, an approval and a revision in §7.2’s words', () => {
    const act = viewerAct({ part: 'executive-approver', previewReviewDate: '2027-02-14' });
    const exception = { ...prefilledDecision(critical, act), choice: 'Accept' as const, rationale: 'Retired next year.' };
    expect(recordConfirmationFacts({ assessmentNumber: 'A', items: [{ risk: critical, act, values: exception }] }).items[0]!.lines)
      .toEqual(['Authority: Executive approver, as a time-limited exception', 'Recorded as a time-limited exception, reviewed by 14 February 2027.', 'Retained without further treatment.']);
    const standing = decisionRow({ id: 'd-1', recordedAt: '2026-11-12T01:00:00.000Z' });
    const revising = viewerAct({ revisesDecisionId: 'd-1', previewReviewDate: null });
    const revised = recordConfirmationFacts({ assessmentNumber: 'A', items: [{ risk: { ...high, decisions: [standing] }, act: revising, values: { ...prefilledDecision(high, revising), rationale: 'x' } }] }).items[0]!;
    expect(revised.replacesAt).toBe('2026-11-12T01:00:00.000Z');
    expect(revised.lines).toContain('Sam Reyes will be asked to approve again.');
    const approval = recordConfirmationFacts({ assessmentNumber: 'A', items: [{ risk: high, act: { ...approve, previewReviewDate: '2027-05-14' }, values: { ...prefilledDecision(high, approve), approve: true } }] }).items[0]!;
    expect(approval.heading).toBe('RSK-0042 · Approve Riley Chen’s decision');
    expect(approval.lines).toEqual(['Authority: Risk owner, approved by the executive approver', 'Review by 14 May 2027']);
  });

  it('says a decision voided in a later round no longer stands', () => {
    const voided = decisionRow({ id: 'd-1', roundNumber: 1 });
    const voidRow = decisionRow({ id: 'v-1', act: 'void', roundNumber: 2, voidsIds: ['d-1'], voidCause: 'risk-changed', voidRoundNumber: 2, part: null, actor: null });
    expect(voidedDecisionLine({ ...high, decisions: [voided, voidRow] }, viewerAct())).toBe('Your decision from round 1 no longer stands because this risk changed. Decide again.');
    expect(voidedDecisionLine({ ...high, decisions: [voided] }, viewerAct())).toBeNull();
  });
});

/*
 * 17.1-UI-SPEC §5.4 (17.1-PLAN-CHECK ruling 35): the viewer's named part, read from the served parts (risk-owner first,
 * then executive-approver), gates the editor and words its line; Strapi refuses both with ACTOR_IS_RISK_OWNER and
 * ACTOR_IS_EXECUTIVE_APPROVER.
 */
describe('the analyst’s named part and §5.4’s line', () => {
  it('reads risk-owner first, then executive-approver, else none', () => {
    expect(viewerNamedPart(['risk-owner'])).toBe('risk-owner');
    expect(viewerNamedPart(['executive-approver'])).toBe('executive-approver');
    expect(viewerNamedPart(['executive-approver', 'risk-owner'])).toBe('risk-owner');
    expect(viewerNamedPart(['requestor', 'executive-approver'])).toBe('executive-approver');
    expect(viewerNamedPart(['requestor'])).toBeNull();
    expect(viewerNamedPart([])).toBeNull();
  });

  it('words §5.4’s line with the matching part', () => {
    expect(namedPartLine('risk-owner')).toBe('You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.');
    expect(namedPartLine('executive-approver')).toBe('You’re an executive approver on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.');
  });
});

/*
 * Phase 17.2 (17.2-13 Task 4; D-14; 17.2-UI-SPEC §8): in round n+1 each decider's progress says what stands and what to
 * decide again, from the served acts' standsFromRound and the voids; 17.1's analyst line is unchanged.
 */
describe('decisionOutlookLines (17.2-13)', () => {
  const act = (overrides: Record<string, unknown> = {}) => ({ act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: false, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null, standsFromRound: null, ...overrides });
  const row = (overrides: Record<string, unknown>) => ({ id: 'd-1', riskId: 'risk-1', riskNumber: 'R-001', roundNumber: 1, act: 'decide', part: 'risk-owner', actor: null, choice: 'Accept', rationale: null, comment: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, reviewDate: null, authority: 'risk-owner', residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [], voidCause: null, voidRoundNumber: null, recordedAt: '2026-11-12T01:00:00.000Z', ...overrides });
  const standing = { documentId: 'risk-1', decisions: [row({ id: 'd-1' })], viewerActs: [act({ revisesDecisionId: 'd-1', standsFromRound: 1 })] };
  const voided = { documentId: 'risk-2', decisions: [row({ id: 'd-2', riskId: 'risk-2' }), row({ id: 'v-2', riskId: 'risk-2', act: 'void', roundNumber: 2, choice: null, voidsIds: ['d-2'], voidCause: 'risk-changed', voidRoundNumber: 2, part: null })], viewerActs: [act({ pending: true })] };

  it('counts what stands and what to decide again, zero parts omitted, and names each risk’s state', () => {
    const both = decisionOutlookLines([standing, voided] as never);
    expect(both.progress).toBe('1 of your decisions stand · 1 to decide again');
    expect(both.byRisk).toEqual({ 'risk-1': { state: 'stands', roundNumber: 1 }, 'risk-2': { state: 'decide-again', roundNumber: 1 } });
    expect(decisionOutlookLines([standing, { ...standing, documentId: 'risk-3' }] as never).progress).toBe('2 of your decisions stand');
    expect(decisionOutlookLines([voided] as never).progress).toBe('1 to decide again');
    expect(decisionOutlookLines([{ documentId: 'risk-4', decisions: [], viewerActs: [act({ pending: true })] }] as never).progress).toBeNull();
    expect(decisionOutlookLine({ stands: false, decidedBy: riley, roundNumber: 1 })).toEqual({ again: true, badge: 'Will be decided again', text: 'Changed since Riley Chen decided in round 1: they will decide again.' });
  });
});

/*
 * 22-26 (ruling 11; 17.1 WD-11; 22-UI-SPEC pilot amendment 1): the clearing line reads the residual ratings the served
 * appetite gives an executive approver (AnalystAssessmentDetail.executiveApproverRatings), never two fixed ratings.
 */
describe('approverClearingLine on the served approver ratings', () => {
  const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };

  it('says a save clears the approver only for a rating the appetite asks none for, with amendment 1’s clause', () => {
    expect(approverClearingLine('Moderate', jane, ['High', 'Critical']))
      .toBe('Saving with a Moderate residual rating clears the executive approver, Jane Doe, because the risk appetite doesn’t ask for one at Moderate.');
    expect(approverClearingLine('Low', jane, ['High', 'Critical']))
      .toBe('Saving with a Low residual rating clears the executive approver, Jane Doe, because the risk appetite doesn’t ask for one at Low.');
  });

  it('says nothing for a rating the appetite gives an approver, with no approver, or with no rating', () => {
    expect(approverClearingLine('Moderate', jane, ['Moderate', 'High', 'Critical'])).toBeNull();
    expect(approverClearingLine('High', jane, ['High', 'Critical'])).toBeNull();
    expect(approverClearingLine('Moderate', null, ['High', 'Critical'])).toBeNull();
    expect(approverClearingLine('', jane, ['High', 'Critical'])).toBeNull();
    expect(approverClearingLine(null, jane, ['High', 'Critical'])).toBeNull();
  });
});

/*
 * 22-26 Task 3 (22-UI-SPEC pilot amendment 9; worker ruling 31, pending the pilot; P21-E10): the approver copy names the
 * risks that need an executive approver, never two fixed ratings, so the words match the served population when the
 * Admin changes the appetite.
 */
describe('the executive approver copy follows the appetite (amendment 9)', () => {
  it('names the risks that need an executive approver in the coverage line and the sheet’s choice', () => {
    expect(approverCoverageLine(1, 3)).toBe('1 of 3 risks that need an executive approver have one');
    expect(everyApproverRiskOption(3)).toBe('Every risk that needs an executive approver (3)');
  });

  it('says why no risk needs one by the appetite, and hints the approver’s part as the appetite asks', () => {
    expect(APPROVER_SHEET_EMPTY).toEqual({ title: 'No risk needs an executive approver', description: 'The risk appetite doesn’t ask for one at these risks’ residual ratings.' });
    expect(EXECUTIVE_APPROVER_HINT).toBe('Approves the risk owner’s decision or decides the risk, as the risk appetite asks. Type at least 2 letters of a name.');
  });
});
