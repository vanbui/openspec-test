import { describe, expect, it } from 'vitest';

import { analystAcceptanceFacts } from '@/test/analyst-acceptance-fixtures';

import {
  changedSectionLabels,
  markedReviewedToast,
  notEligibleBecause,
  notEligibleLine,
  primaryStep,
  readinessCountLine,
  REVIEW_UNDONE,
  reviewStepStates,
  submitConfirmationFacts,
  submitMessageError,
  submitMessageHint,
  submittedToast,
  type AllowedAction,
  type AssessmentReviewState,
  type ReviewPanelFacts,
  type SubmitRisk,
} from './review-domain';

const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const notReviewed = analystAcceptanceFacts.review as unknown as AssessmentReviewState;
const current: AssessmentReviewState = { ...notReviewed, state: 'current', reviewedAt: '2026-11-14T01:00:00.000Z', reviewedBy: bob };

const allowed = (action: AllowedAction['action']): AllowedAction => ({ action, allowed: true, reason: null });
const refused = (action: AllowedAction['action'], reason: NonNullable<AllowedAction['reason']>): AllowedAction => ({ action, allowed: false, reason });

function facts(overrides: Partial<ReviewPanelFacts> = {}): ReviewPanelFacts {
  return {
    review: notReviewed,
    actions: [allowed('mark-reviewed'), refused('ask-peer', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')],
    submissionReadiness: { ready: false, requirements: [] },
    acceptanceRound: { current: null, latest: null },
    assignedAnalystName: 'Bob Doe',
    ...overrides,
  };
}

const step = (view: ReturnType<typeof reviewStepStates>, key: 'review' | 'peer' | 'submit') => view.steps.find((candidate) => candidate.key === key);

/* 17.1-UI-SPEC §2.1 (D-05, D-19, D-62; X-43): the panel's steps, each with its badge, facts and at most one action. */
describe('the Review and submit steps (§2.1)', () => {
  it('offers Mark reviewed as the only primary once every requirement but the review is met', () => {
    const view = reviewStepStates(facts());
    expect(view.steps.map((candidate) => candidate.title)).toEqual(['Review', 'Submit']);
    expect(step(view, 'review')).toMatchObject({ badge: { family: 'review', value: 'not-reviewed' }, action: { kind: 'mark-reviewed', label: 'Mark reviewed' } });
    expect(step(view, 'submit')?.action).toBeNull();
    expect(step(view, 'submit')?.lines).toEqual([{ kind: 'text', text: 'Submit once every requirement is met.' }]);
    expect(primaryStep(view.steps)).toBe('review');
    expect(view.steps.filter((candidate) => candidate.action?.emphasis === 'primary')).toHaveLength(1);
  });

  it('says to mark it reviewed once the other requirements are met, with no control, while others are outstanding', () => {
    const view = reviewStepStates(facts({ actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('ask-peer', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')] }));
    expect(step(view, 'review')?.action).toBeNull();
    expect(step(view, 'review')?.lines).toEqual([{ kind: 'text', text: 'Mark it reviewed once the other requirements are met.' }]);
    expect(primaryStep(view.steps)).toBeNull();
  });

  it('shows Reviewed with who reviewed it and when, and no action', () => {
    const view = reviewStepStates(facts({ review: current, actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')] }));
    expect(step(view, 'review')).toMatchObject({ badge: { family: 'review', value: 'current' }, action: null, lines: [{ kind: 'reviewed', at: current.reviewedAt, by: 'Bob Doe' }] });
  });

  it('makes Submit the primary once the review is current and no peer approval is needed', () => {
    const view = reviewStepStates(facts({ review: current, actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('ask-peer', 'REVIEW_NOT_READY'), allowed('submit')] }));
    expect(step(view, 'peer')).toBeUndefined();
    expect(view.peerCaption).toBe('No peer approval needed: no residual risk is Critical.');
    expect(step(view, 'submit')?.action).toEqual({ kind: 'submit', label: 'Submit final assessment', emphasis: 'primary' });
    expect(primaryStep(view.steps)).toBe('submit');
  });

  it('counts the served readiness, or says it is ready', () => {
    expect(readinessCountLine({ met: 1234, total: 1240, ready: false })).toBe('1,234 of 1,240 requirements met');
    expect(readinessCountLine({ met: 12, total: 12, ready: true })).toBe('Ready to submit');
  });

  it('words the Undo toasts', () => {
    expect(markedReviewedToast('ASM-0042')).toBe('ASM-0042 marked reviewed.');
    expect(REVIEW_UNDONE).toBe('Review undone.');
  });
});

/* 17.1-UI-SPEC §2.1, §2.2 and §2.5 (D-08 to D-10, D-56, D-57; X-47): what changed since review, and who may act. */
describe('changed since review and who may act (§2.1, §2.2, §2.5)', () => {
  const withdrawn: AssessmentReviewState = {
    ...current,
    state: 'withdrawn',
    withdrawal: { at: '2026-11-14T03:00:00.000Z', by: { documentId: 'riley-id', displayName: 'Riley Chen' }, edit: { target: 'risk', riskId: 'r2', riskNumber: 'RSK-2', kind: 'fields' } },
    changed: { assessmentChanged: true, changedRiskNumbers: ['RSK-2'], addedRiskNumbers: [], withdrawnRiskNumbers: [] },
  };

  it('reads Changed since review with who changed what and when, a figure link to the first marked section, and Mark reviewed', () => {
    const view = reviewStepStates(facts({ review: withdrawn, riskLinks: { byNumber: { 'RSK-2': '/app/review/assessments/a1/risks?risk=RSK-2' }, risks: '/app/review/assessments/a1/risks' } }));
    expect(step(view, 'review')).toMatchObject({
      badge: { family: 'review', value: 'withdrawn' },
      lines: [{ kind: 'withdrawn', by: 'Riley Chen', what: 'RSK-2', at: '2026-11-14T03:00:00.000Z' }],
      figure: { text: '2 changed sections', href: '#assessment-details' },
      action: { kind: 'mark-reviewed', emphasis: 'primary' },
    });
    const details = reviewStepStates(facts({ review: { ...withdrawn, withdrawal: { ...withdrawn.withdrawal!, edit: { target: 'assessment', kind: 'fields' } }, changed: { assessmentChanged: false, changedRiskNumbers: ['RSK-2'], addedRiskNumbers: [], withdrawnRiskNumbers: [] } }, riskLinks: { byNumber: { 'RSK-2': '/app/review/assessments/a1/risks?risk=RSK-2' }, risks: '/app/review/assessments/a1/risks' } }));
    expect(step(details, 'review')).toMatchObject({ lines: [{ kind: 'withdrawn', what: 'the assessment details' }], figure: { text: '1 changed section', href: '/app/review/assessments/a1/risks?risk=RSK-2' } });
    /* 18-17 (ruling 18): a changed risk the page cannot name opens the Risks route, never a fragment the Overview lacks. */
    const unnamed = reviewStepStates(facts({ review: { ...withdrawn, changed: { assessmentChanged: false, changedRiskNumbers: ['RSK-9'], addedRiskNumbers: [], withdrawnRiskNumbers: [] } }, riskLinks: { byNumber: {}, risks: '/app/review/assessments/a1/risks' } }));
    expect(step(unnamed, 'review')).toMatchObject({ figure: { text: '1 changed section', href: '/app/review/assessments/a1/risks' } });
  });

  /* Phase 18 (ruling 11; 18-UI-SPEC pilot amendment 4): a table save and an import commit name the act and its first changed risk. */
  it('reads a table save and an import commit as their own acts, named or nameless', () => {
    const act = (kind: 'table-saved' | 'import-committed', by: { documentId: string; displayName: string } | null) =>
      step(reviewStepStates(facts({ review: { ...withdrawn, withdrawal: { at: '2026-11-14T03:00:00.000Z', by, edit: { target: 'risk', riskId: 'r2', riskNumber: 'RSK-2', kind } } } })), 'review')?.lines;
    const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
    expect(act('table-saved', riley)).toEqual([{ kind: 'withdrawn-act', before: 'Riley Chen saved changes in the risk table', at: '2026-11-14T03:00:00.000Z', after: ', which withdrew the review. The first changed risk is RSK-2.' }]);
    expect(act('import-committed', riley)).toEqual([{ kind: 'withdrawn-act', before: 'Riley Chen imported changes from a spreadsheet', at: '2026-11-14T03:00:00.000Z', after: ', which withdrew the review. The first changed risk is RSK-2.' }]);
    expect(act('table-saved', null)).toEqual([{ kind: 'withdrawn-act', before: 'Changes saved in the risk table', at: '2026-11-14T03:00:00.000Z', after: ' withdrew the review. The first changed risk is RSK-2.' }]);
    expect(act('import-committed', null)).toEqual([{ kind: 'withdrawn-act', before: 'Changes imported from a spreadsheet', at: '2026-11-14T03:00:00.000Z', after: ' withdrew the review. The first changed risk is RSK-2.' }]);
  });

  it('keeps the line and drops the figure for an edit since reverted', () => {
    const reverted = { ...withdrawn, changed: { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] } };
    const view = reviewStepStates(facts({ review: reverted }));
    expect(step(view, 'review')?.lines).toHaveLength(1);
    expect(step(view, 'review')?.figure).toBeNull();
    expect(changedSectionLabels(reverted)).toEqual({ assessment: null, risks: {} });
  });

  it('reads Review needed again with the served reason', () => {
    const recall = reviewStepStates(facts({ review: { ...current, state: 'reviewed-before-recall' }, acceptanceRound: { current: null, latest: { number: 1, openedAt: '2026-11-10T00:00:00.000Z', openedBy: bob, message: null, closedAt: '2026-11-12T00:00:00.000Z', closedBy: bob, outcome: 'recalled', outcomeReason: 'Changed scope', closedByParts: null } } }));
    expect(step(recall, 'review')).toMatchObject({ badge: { value: 'reviewed-before-recall' }, lines: [{ kind: 'text', text: 'Reviewed before acceptance round 1 was recalled.' }], action: { kind: 'mark-reviewed' } });
    const reassigned = reviewStepStates(facts({ review: { ...current, state: 'reviewed-before-reassignment' } }));
    expect(step(reassigned, 'review')?.lines).toEqual([{ kind: 'text', text: 'Reviewed by Bob Doe before the request was reassigned.' }]);
  });

  it('labels each changed section, added risk and withdrawn risk with its X-47 marker', () => {
    const marked = { ...withdrawn, changed: { assessmentChanged: true, changedRiskNumbers: ['RSK-2'], addedRiskNumbers: ['RSK-3'], withdrawnRiskNumbers: ['RSK-4'] } };
    expect(changedSectionLabels(marked)).toEqual({
      assessment: 'Changed since review',
      risks: { 'RSK-2': 'Changed since review', 'RSK-3': 'Added since review', 'RSK-4': 'Withdrawn since review' },
    });
    expect(changedSectionLabels(current)).toEqual({ assessment: null, risks: {} });
  });

  it('replaces every act with one line for a viewer who may not act, and draws no control', () => {
    const cases: Array<[NonNullable<AllowedAction['reason']>, string | null, string, boolean]> = [
      ['NOT_ASSIGNED_ANALYST', 'Riley Chen', 'Riley Chen, the assigned Security Analyst, marks this assessment reviewed and submits it.', false],
      ['REQUEST_UNASSIGNED', null, 'Pick up this request to review and submit its assessment.', false],
      ['OWN_REQUEST', 'Riley Chen', 'You raised this request, so another Security Analyst reviews, submits and releases its assessment.', true],
      ['ACTOR_IS_RISK_OWNER', 'Riley Chen', 'You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.', false],
    ];
    for (const [reason, name, text, lock] of cases) {
      const view = reviewStepStates(facts({ assignedAnalystName: name, actions: [refused('mark-reviewed', reason), refused('ask-peer', reason), refused('submit', reason)] }));
      expect(view.who, reason).toEqual({ text, lock });
      expect(view.steps.every((candidate) => candidate.action === null), reason).toBe(true);
      expect(view.steps.flatMap((candidate) => candidate.lines), reason).toEqual([]);
    }
  });
});

/* 17.1-UI-SPEC §2.4 (D-21; T-17.1-50): the governance confirmation names each person and what they decide. */
describe('the submit confirmation’s facts (§2.4)', () => {
  const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const participants = [
    { documentId: 'sam-id', displayName: 'Sam Requestor', parts: ['requestor' as const], ownedRiskCount: 0 },
    { documentId: 'jane-id', displayName: 'Jane Doe', parts: ['risk-owner' as const], ownedRiskCount: 3 },
    { documentId: 'riley-id', displayName: 'Riley Chen', parts: ['risk-owner' as const], ownedRiskCount: 2 },
  ];
  const risk = (id: string, overrides: Partial<SubmitRisk> = {}): SubmitRisk => ({ documentId: id, riskNumber: `RSK-${id}`, withdrawn: false, executiveApprover: null, decisionOutlook: null, ...overrides });

  it('lists each risk owner and executive approver with their risks, in round 1', () => {
    const facts = submitConfirmationFacts({ participants, risks: [risk('1'), risk('2', { executiveApprover: riley }), risk('3', { executiveApprover: riley, withdrawn: true })], acceptanceRound: { current: null, latest: null } });
    expect(facts).toEqual({
      roundNumber: 1,
      intro: 'In acceptance round 1, each person decides their risks:',
      people: ['Jane Doe · Risk owner of 3 risks', 'Riley Chen · Risk owner of 2 risks · Executive approver of 1 risk'],
      pause: 'Editing pauses until you recall the round, or release the assessment and close the request.',
      voided: null,
      stand: null,
    });
  });

  it('says from round 2 which earlier decisions are voided and how many stand', () => {
    const recalled = { number: 1, openedAt: '2026-11-10T00:00:00.000Z', openedBy: bob, message: null, closedAt: '2026-11-12T00:00:00.000Z', closedBy: bob, outcome: 'recalled' as const, outcomeReason: 'Scope', closedByParts: null };
    const facts = submitConfirmationFacts({
      participants,
      risks: [
        risk('1', { decisionOutlook: { stands: false, decidedBy: jane, roundNumber: 1 } }),
        risk('2', { decisionOutlook: { stands: false, decidedBy: riley, roundNumber: 1 } }),
        risk('3', { decisionOutlook: { stands: true, decidedBy: jane, roundNumber: 1 } }),
      ],
      acceptanceRound: { current: null, latest: recalled },
    });
    expect(facts.roundNumber).toBe(2);
    expect(facts.voided).toBe('2 earlier decisions are voided because their risks changed: RSK-1, RSK-2. Jane Doe and Riley Chen will decide again.');
    expect(facts.stand).toBe('1 decision stands.');
    const one = submitConfirmationFacts({ participants, risks: [risk('1', { decisionOutlook: { stands: false, decidedBy: jane, roundNumber: 1 } })], acceptanceRound: { current: null, latest: recalled } });
    expect(one.voided).toBe('1 earlier decision is voided because its risk changed: RSK-1. Jane Doe will decide again.');
    expect(one.stand).toBeNull();
  });

  it('words the message’s hint, its error and the success toast', () => {
    expect(submitMessageHint(2)).toBe('Shown with acceptance round 2. Plain text, up to 2,000 characters. It isn’t sent to the AI.');
    expect(submitMessageError('x'.repeat(2_001))).toBe('Keep the message to 2,000 characters or fewer.');
    expect(submitMessageError(` ${'x'.repeat(2_000)} `)).toBeNull();
    expect(submittedToast(3)).toBe('Final assessment submitted. Acceptance round 3 is open.');
  });
});

/*
 * 17.1-UI-SPEC §3 (code review WD-01, WA-01, WL-05): why the named colleague the served act refuses
 * PEER_APPROVER_NOT_ELIGIBLE may not approve, from the resolved viewer's IdamBox documentId, in Strapi's own order (the
 * assignee, the reviewer of record, then a risk owner or executive approver). A viewer the page cannot name by id gets no
 * reason rather than a wrong one.
 */
describe('why the named colleague may not approve (§3)', () => {
  const facts = { assignedAnalystId: 'sam-id', reviewedById: 'bob-id', viewerTakesPart: false };

  it('says a colleague refused as the assignee is assigned to it, before any other reason', () => {
    expect(notEligibleBecause({ ...facts, viewerId: 'sam-id', viewerTakesPart: true })).toBe('assigned');
    expect(notEligibleLine('assigned')).toBe('You can’t approve this assessment because you are assigned to it.');
  });

  it('says a colleague refused as the reviewer of record reviewed it', () => {
    expect(notEligibleBecause({ ...facts, viewerId: 'bob-id', viewerTakesPart: true })).toBe('reviewed');
    expect(notEligibleLine('reviewed')).toBe('You can’t approve this assessment because you reviewed it.');
  });

  it('says a colleague refused as a risk owner or executive approver takes part in it', () => {
    expect(notEligibleBecause({ ...facts, viewerId: 'riley-id', viewerTakesPart: true })).toBe('takes-part');
    expect(notEligibleLine('takes-part')).toBe('You can’t approve this assessment because you take part in it as a risk owner or executive approver.');
  });

  it('gives no reason for an eligible colleague', () => {
    expect(notEligibleBecause({ ...facts, viewerId: 'riley-id' })).toBeNull();
  });

  it('gives no reason for a viewer it cannot name by id, even one who takes part, since the assignee and reviewer come first', () => {
    expect(notEligibleBecause({ ...facts, viewerId: null, viewerTakesPart: true })).toBeNull();
    expect(notEligibleBecause({ ...facts, viewerId: '', viewerTakesPart: true })).toBeNull();
    expect(notEligibleBecause({ ...facts, assignedAnalystId: '', reviewedById: '', viewerId: '' })).toBeNull();
  });
});
