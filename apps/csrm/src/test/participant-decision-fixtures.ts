import type { AssessmentRiskListItem, ParticipantRiskListItem, RiskDecisionView, ViewerDecisionAct } from '@/features/assessments/assessment-schema';
import type { DecisionBlock } from '@/features/acceptance/decision-record-model';

/*
 * Phase 17.1 (17.1-15; 17.1-UI-SPEC §6, §7): the people, acts and risks the decider's tests share. Riley Chen owns the
 * risks she decides; Jane Doe is the Requestor; Sam Reyes is the executive approver; Bob Doe is the Security Analyst.
 */

export const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
export const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
export const sam = { documentId: 'sam-id', displayName: 'Sam Reyes' };
export const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };

export const moderateAuthority = { kind: 'risk-owner', reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false } as const;
export const highAuthority = { kind: 'risk-owner-with-executive-approval', reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true, treatmentExpected: true } as const;
export const criticalAuthority = { kind: 'executive-exception', reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true, treatmentExpected: true } as const;

/** One act the viewer may take, allowed and pending unless the case says otherwise. */
export function viewerAct(overrides: Partial<ViewerDecisionAct> = {}): ViewerDecisionAct {
  return {
    act: 'decide',
    part: 'risk-owner',
    allowed: true,
    pending: true,
    because: null,
    previewReviewDate: '2027-11-14',
    acceptAvailable: true,
    plannedControlLabel: null,
    revisesDecisionId: null,
    approvesDecisionId: null,
    standsFromRound: null,
    ...overrides,
  };
}

/** One served decision row, the risk owner's decide on R-1 unless the case says otherwise. */
export function decisionRow(overrides: Partial<RiskDecisionView> = {}): RiskDecisionView {
  return {
    id: 'd-1', riskId: 'risk-1', riskNumber: 'RSK-0042', roundNumber: 1, act: 'decide', part: 'risk-owner', actor: riley, choice: 'Accept',
    rationale: 'Within appetite.', comment: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, reviewDate: '2027-11-14',
    authority: 'risk-owner', residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [], voidCause: null,
    voidRoundNumber: null, recordedAt: '2026-11-12T01:00:00.000Z',
    ...overrides,
  };
}

const riskBase: AssessmentRiskListItem = {
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  riskStatement: 'An attacker could misuse privileged access.',
  informationSystemImpacted: null,
  informationAssetImpacted: null,
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'High',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  treatmentAction: null,
  treatmentPlan: null,
  treatmentStatus: null,
  riskOwner: riley,
  treatmentOwner: null,
  targetDate: null,
};

export type ParticipantDecisionRisk = AssessmentRiskListItem
  & Pick<ParticipantRiskListItem, 'recommendation' | 'executiveApprover' | 'acceptanceState' | 'authority' | 'decisions' | 'viewerActs'>
  & { decision: DecisionBlock };

/** Riley's Moderate risk RSK-0042 awaiting her decision, with the Security Analyst's recommendation to accept it. */
export function participantRisk(overrides: Partial<Omit<ParticipantDecisionRisk, 'decision'>> = {}): ParticipantDecisionRisk {
  const risk = {
    ...riskBase,
    recommendation: { treatmentAction: 'Accept', advice: 'Within appetite while the portal is a pilot.', suggestedTreatmentOwner: null, suggestedResolveDate: null },
    executiveApprover: null,
    acceptanceState: 'awaiting-owner',
    authority: moderateAuthority,
    decisions: [],
    viewerActs: [viewerAct()],
    ...overrides,
  } as ParticipantDecisionRisk;
  return { ...risk, decision: { authority: risk.authority, decisions: risk.decisions } };
}
