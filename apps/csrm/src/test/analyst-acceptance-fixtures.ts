import type { AnalystAssessmentDetail, AnalystRiskAcceptanceDetail, AnalystRiskDetail } from '@/features/assessments/assessment-schema';

/** Phase 18 (18-06; D-20, D-27): the analyst detail's published scale, as riskScale serves it. */
export const publishedRiskScaleFixture = {
  schemaVersion: 1,
  likelihoods: (['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const).map((label, index) => ({ label, score: index + 1, description: `${label} description.` })),
  consequences: (['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'] as const).map((label, index) => ({
    label, score: index + 1,
    descriptions: { financial: 'Financial.', operational: 'Operational.', regulatoryLegal: 'Regulatory.', reputational: 'Reputational.', privacy: 'Privacy.', safety: 'Safety.' },
  })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 }, { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 }, { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
} as const;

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
  // Phase 17.2 (17.2-07; D-08, D-16, D-19; ruling 16): no contest point, the assigned analyst may answer and takes no part.
  contestPoints: { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] },
  viewerContestAnswer: { allowed: true },
  viewerContestActs: null,
  // 17.2-13 (17.2-PLAN-CHECK ruling 31): no raise vocabulary, exactly as no acts.
  contestTargetVocabulary: null,
  // Phase 18 (18-04; D-05): the risk table may edit, as the guard decides it for an analyst who takes no part.
  riskTableMode: { editable: true, reason: null, roundNumber: null },
  // Phase 18 (18-06; D-20, D-27): the published scale.
  riskScale: publishedRiskScaleFixture,
  // 22-26 (ruling 11; WD-11): the residual ratings the current appetite gives an executive approver, the default appetite's.
  executiveApproverRatings: ['High', 'Critical'],
} as const satisfies Pick<AnalystAssessmentDetail, 'review' | 'submissionReadiness' | 'acceptanceRound' | 'actions' | 'contestPoints' | 'viewerContestAnswer' | 'viewerContestActs' | 'contestTargetVocabulary' | 'riskTableMode' | 'riskScale' | 'executiveApproverRatings'>;

/** One analyst risk's decision facts before its first acceptance round. */
export const riskAcceptanceFacts = {
  executiveApprover: null,
  acceptanceState: null,
  authority: null,
  decisions: [],
  decisionOutlook: null,
  viewerActs: [],
  // Phase 18 (18-06; D-22, D-27): the served risk's override reasons and control summary.
  inherentRatingOverrideReason: null,
  residualRatingOverrideReason: null,
  controlImplementations: [],
} as const satisfies Omit<AnalystRiskAcceptanceDetail, keyof AnalystRiskDetail>;

/** An analyst risk fixture as the detail serves it since 17.1-09. */
export function withRiskAcceptance<T extends AnalystRiskDetail>(risk: T): T & typeof riskAcceptanceFacts {
  return { ...risk, ...riskAcceptanceFacts };
}

