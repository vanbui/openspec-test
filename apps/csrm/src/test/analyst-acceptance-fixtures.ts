import type { AnalystAssessmentDetail, AnalystRiskAcceptanceDetail, AnalystRiskDetail } from '@/features/assessments/assessment-schema';

/*
 * Phase 17.1 (17.1-09; D-08, D-09, D-48): the analyst detail's acceptance facts before any review or acceptance round,
 * for test fixtures of the analyst detail: not reviewed, no peer approval needed, nothing ready, no round and no act
 * reported. A test of the acceptance facts themselves builds its own.
 */
export const analystAcceptanceFacts = {
  review: {
    state: 'not-reviewed',
    reviewedAt: null,
    reviewedBy: null,
    withdrawal: null,
    changed: { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] },
    peerApproval: {
      state: 'not-required', required: false, reason: { threshold: 'critical', riskNumbers: [] }, approver: null, requestedAt: null, approvedAt: null, approvedBy: null,
    },
  },
  submissionReadiness: { ready: false, requirements: [] },
  acceptanceRound: { current: null, latest: null, progress: { decided: 0, total: 0 }, waitingOn: [], lastDecisionId: null },
  actions: [],
} as const satisfies Pick<AnalystAssessmentDetail, 'review' | 'submissionReadiness' | 'acceptanceRound' | 'actions'>;

/** One analyst risk's decision facts before its first acceptance round. */
export const riskAcceptanceFacts = {
  executiveApprover: null,
  acceptanceState: null,
  authority: null,
  decisions: [],
  decisionOutlook: null,
  viewerActs: [],
} as const satisfies Omit<AnalystRiskAcceptanceDetail, keyof AnalystRiskDetail>;

/** An analyst risk fixture as the detail serves it since 17.1-09. */
export function withRiskAcceptance<T extends AnalystRiskDetail>(risk: T): T & typeof riskAcceptanceFacts {
  return { ...risk, ...riskAcceptanceFacts };
}
