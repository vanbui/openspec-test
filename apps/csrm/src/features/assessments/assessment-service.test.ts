import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import * as service from './assessment-service';

import {
  aiPolicyStatusSchema,
  analystAssessmentDetailSchema,
  assessmentDraftJobSchema,
  questionnaireGenerationJobSchema,
  assessmentRatings,
  assessmentStatuses,
  controlImplementationCreateInputSchema,
  controlImplementationSchema,
  controlImplementationWritableFields,
  assessmentRiskListResponseSchema,
  releasedAssessmentDetailSchema,
  assessmentSummarySchema,
  riskCreateInputSchema,
  riskSchema,
  riskTypeSchema,
  riskUpdateInputSchema,
  riskWritableFields,
  releaseReadinessSchema,
} from './assessment-schema';
import {
  acceptanceRoundSummarySchema,
  analystAssessmentReadSchema,
  myRiskAssessmentListResponseSchema,
  participantAssessmentDetailSchema,
  participantRiskListResponseSchema,
  releasedRiskListResponseSchema,
  releasedAssessmentDetailForActorSchema,
  riskAuthoritySchema,
  riskDecisionViewSchema,
  viewerDecisionActSchema,
} from './assessment-server-schema';
import {
  assessmentRatingPresentation,
} from './assessment-domain';
import { riskPickerContractParsers } from '../risks/risk-schema';
import { analystAcceptanceFacts, publishedRiskScaleFixture, withRiskAcceptance } from '@/test/analyst-acceptance-fixtures';

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const patch = vi.hoisted(() => vi.fn());
const remove = vi.hoisted(() => vi.fn());
const normalizeTransportError = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('../../lib/api/transport/server-client', () => ({
  createStrapiClient: vi.fn(async () => ({ GET: get, POST: post, PATCH: patch, DELETE: remove })),
  normalizeTransportError,
  normalizeResponseParserError: (operation: string) => ({ data: null, error: { message: 'contract', operation } }),
}));

afterEach(() => {
  get.mockReset();
  post.mockReset();
  patch.mockReset();
  remove.mockReset();
  normalizeTransportError.mockReset();
});

const timestamp = '2026-08-30T01:02:03.000Z';

const analyst = { documentId: 'user-1', displayName: 'Alex Analyst' };
/* D-18: every job state carries who started it, whether the viewer did, and whether the viewer may retry it. */
const viewerFacts = { canRetry: false, initiatedBy: { documentId: 'user-2', displayName: 'Bob Doe' }, initiatedByViewer: false } as const;

const assessment = {
  documentId: 'assessment-1',
  assessmentNumber: 'ASM-0001',
  assessmentStatus: 'in-review',
  assessmentDate: null,
  generatedDate: timestamp,
  nextReviewDate: '2026-12-01',
  approvalDate: null,
  summary: 'Reviewed assessment',
  overallRating: 'High',
  overallControlEffectiveness: 'Partially Effective',
  recommendationsSummary: 'Complete the treatment plan.',
  overallRiskRationale: 'Material residual exposure remains.',
  assessmentRequest: {
    documentId: 'request-1',
    requestNumber: 'REQ-0001',
    title: 'Review me',
    requestStatus: 'under-review',
  },
  generatedBy: analyst,
  reviewedBy: analyst,
  approvedBy: null,
} as const;

const riskInput = {
  issueStatement: 'Access is broader than required.',
  riskStatement: 'An unauthorised actor may access restricted data.',
  riskCategory: 'Access control',
  riskSubCategory: 'Privileged access',
  riskCause: 'Excessive permissions',
  potentialImpact: 'Restricted data disclosure',
  riskType: 'risk-type-1',
  riskOwner: 'user-1',
  informationSystemImpacted: 'system-1',
  informationAssetImpacted: 'asset-1',
  dataClassification: 'Restricted',
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'High',
  inherentRatingRationale: 'Broad access increases exposure.',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  residualRatingRationale: 'Monitoring reduces likelihood.',
  controlEffectiveness: 'Partially Effective',
  riskVelocity: 'High',
  identifiedDate: '2026-08-30',
  targetDate: '2026-10-30',
  closureDate: null,
  isExempted: false,
  exemptionReviewDate: null,
  escalationDetails: null,
  comments: 'Owner confirmed treatment.',
  riskCommunicationDate: '2026-08-30',
  treatmentAction: 'Treat',
  treatmentPlan: 'Reduce privileged membership.',
  treatmentOwner: 'user-1',
  treatmentResolveDate: '2026-10-30',
  treatmentStatus: 'In Progress',
} as const;

const persistedRisk = { documentId: 'risk-1', riskNumber: 'RSK-0001', ...riskInput } as const;

/*
 * Phase 17 (D-25, D-27): the participant projection every non-analyst reader gets from the gate on, here a risk owner's
 * read while the Security Analyst decides, before release.
 */
const { generatedBy: _participantGenerator, ...participantAssessmentFacts } = assessment;
/* Phase 17.2 (17.2-07; D-04): the raise form's vocabulary as Strapi serves it (contest-targets.ts), trimmed to a few entries. */
const contestTargetVocabulary = {
  assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }, { key: 'overallRating', label: 'Overall rating', covers: ['overallRating', 'overallRiskRationale'] }],
  riskFields: [{ key: 'treatmentPlan', label: 'Treatment plan', covers: ['treatmentPlan'] }, { key: 'residualRating', label: 'Residual rating', covers: ['residualLikelihood', 'highestResidualConsequence', 'residualRating', 'residualRatingRationale'] }],
  controlImplementationCovers: ['control', 'controlOwner', 'controlStatus', 'effectivenessRating', 'evidence', 'implementationDueDate', 'implementedDate', 'reviewDate'],
};
const participantDetail = {
  ...participantAssessmentFacts,
  actor: 'participant' as const,
  aiAssisted: true,
  stage: 'with-security-analyst' as const,
  parts: ['risk-owner' as const],
  ownRiskIds: ['risk-1'],
  requestorName: 'Jane Doe',
  assignedAnalystName: 'Bob Doe',
  request: {
    requestNumber: 'REQ-0001', title: 'Review me', description: 'Payroll access review', assessmentType: 'Project' as const,
    division: 'Finance', businessUnit: 'Payroll', businessCriticality: 'High' as const, informationSystems: ['Payroll'], informationAssets: [],
  },
  releasedAt: null,
  releasedByName: null,
  responseRound: null,
  // Phase 17.1 (17.1-09; D-47 as amended): no acceptance round yet, the review disclosure and no pending act.
  acceptanceRound: null,
  review: { reviewed: true, peerApproved: false },
  viewerPendingActCount: 0,
  // Phase 17.2 (17.2-07; D-04, D-16): the served target vocabulary, no point yet, no round closed and the viewer's acts.
  contestTargetVocabulary,
  contestPoints: { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] },
  latestRoundOutcome: null,
  viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' as const }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' as const, ownOpenPointCount: 0 } },
};
const releasedParticipantDetail = {
  ...participantDetail,
  parts: ['requestor' as const],
  ownRiskIds: [],
  stage: 'released' as const,
  assessmentStatus: 'approved' as const,
  assessmentDate: timestamp,
  approvalDate: timestamp,
  approvedBy: analyst,
  releasedAt: timestamp,
  releasedByName: analyst.displayName,
};

/* Phase 17 (D-25, D-26; W9): a participant's risk list item, full or masked while the Security Analyst prepares it. */
const assessmentRiskItem = {
  documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: 'An unauthorised actor may access restricted data.',
  informationSystemImpacted: { documentId: 'system-1', name: 'Payroll' }, informationAssetImpacted: null,
  inherentLikelihood: 'Likely', highestInherentConsequence: 'Major', inherentRating: 'High' as const,
  residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate' as const,
  treatmentAction: 'Treat' as const, treatmentPlan: 'Reduce privileged membership.', treatmentStatus: 'In Progress' as const,
  riskOwner: analyst, treatmentOwner: null, targetDate: '2026-10-30',
  // Phase 18 (18-06; D-22): the two override reasons beside their ratings.
  inherentRatingOverrideReason: null, residualRatingOverrideReason: 'Monitoring is weekly, not daily.',
};
const participantRiskItem = {
  ...assessmentRiskItem,
  issueStatement: 'Access is broader than required.', riskCause: 'Excessive permissions', potentialImpact: 'Restricted data disclosure',
  inherentRatingRationale: 'Broad access increases exposure.', residualRatingRationale: 'Monitoring reduces likelihood.',
  beingPrepared: false,
  // Phase 17.1 (17.1-09; D-26, D-36, D-47 as amended): the recommendation and the decision block, before any round.
  recommendation: { treatmentAction: 'Treat' as const, advice: 'Reduce privileged membership.', suggestedTreatmentOwner: null, suggestedResolveDate: null },
  executiveApprover: null,
  acceptanceState: null,
  authority: { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false },
  decisions: [],
  viewerActs: [],
};
const maskedParticipantRiskItem = Object.fromEntries(Object.keys(participantRiskItem).map((key) => [key, null])) as Record<string, unknown>;
Object.assign(maskedParticipantRiskItem, { documentId: 'risk-2', riskNumber: 'RSK-0002', beingPrepared: true, decisions: [], viewerActs: [] });

/*
 * Phase 17.1 (17.1-09; D-26 to D-36, D-47 as amended): a risk owner's read while acceptance round 1 is open: the round
 * with its message, two pending acts, and on their Moderate risk its decide act with the review date it would record;
 * a decided risk's trail row.
 */
const acceptanceRound = {
  number: 1, message: 'Please decide by Friday.', openedAt: timestamp, openedByName: 'Bob Doe', closedAt: null, outcome: null, outcomeReason: null,
};
const awaitingParticipantDetail = { ...participantDetail, stage: 'awaiting-acceptance' as const, acceptanceRound, viewerPendingActCount: 2 };
const decideAct = {
  act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-09',
  acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null, standsFromRound: null,
};
const decisionRow = {
  id: 'decision-1', riskId: 'risk-1', riskNumber: 'RSK-0001', roundNumber: 1, act: 'decide' as const, part: 'risk-owner' as const, actor: analyst,
  choice: 'Accept' as const, rationale: 'Within appetite: retain it.', comment: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null,
  reviewDate: '2027-11-09', authority: 'risk-owner' as const, residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [],
  voidCause: null, voidRoundNumber: null, recordedAt: timestamp,
};
const awaitingParticipantRisk = { ...participantRiskItem, acceptanceState: 'awaiting-owner' as const, viewerActs: [decideAct] };
const decidedParticipantRisk = { ...participantRiskItem, acceptanceState: 'decided' as const, decisions: [decisionRow], viewerActs: [{ ...decideAct, pending: false, revisesDecisionId: 'decision-1' }] };

const analystDetail = {
  ...assessment,
  actor: 'analyst' as const,
  risks: [{ ...persistedRisk, aiProvenance: null, withdrawal: null }],
  generation: null,
  aiProvenance: null,
  ownerLabels: [analyst],
  releaseReadiness: {
    ready: true,
    requirements: [
      { scope: 'assessment', key: 'summary', label: 'Summary', state: 'met' },
      { scope: 'risk', key: 'riskStatement', label: 'Risk statement', state: 'met', riskNumber: 'RSK-0001', destination: 'risk-risk-1' },
    ],
  },
};

/*
 * Phase 17 (17-09; D-06, D-10, D-13, D-37): the analyst detail's response stage during round 1, with the Requestor asked
 * and the assignee viewing. Parsed only in server-only code (analystAssessmentReadSchema), beside the released flag.
 */
const roundOne = {
  number: 1, openedAt: timestamp, openedBy: analyst, message: 'Please respond by Friday.', closedAt: null, closedBy: null, askedCount: 1, submittedCount: 0,
};
const responseStage = {
  stage: 'released-for-response' as const,
  participants: [{ documentId: 'requestor-1', displayName: 'Jane Doe', parts: ['requestor' as const, 'risk-owner' as const], ownedRiskCount: 1, responseStatus: 'requested' as const, submittedAt: null }],
  responseRounds: { current: roundOne, latest: roundOne, earlier: [], undecidedCount: 0 },
  releaseForResponseReadiness: {
    ready: false,
    requirements: [
      { key: 'activeRisk' as const, label: 'At least one Risk', state: 'met' as const, destination: 'identified-risks' },
      { key: 'eligibleOwner' as const, label: 'Eligible risk owner', state: 'met' as const, destination: 'risk-risk-1', riskId: 'risk-1' },
      { key: 'noRoundOpen' as const, label: 'No response round open', state: 'outstanding' as const, destination: 'response-round' },
    ],
    undecidedFromEarlierRounds: 0,
  },
  releaseForResponse: { viewerMayAct: true, assignedAnalyst: analyst },
  viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false },
};

/* Phase 17.1 (17.1-09): the analyst detail's acceptance facts before any review or round, and each risk's. */
const analystReadFacts = { ...analystAcceptanceFacts, riskScale: publishedRiskScaleFixture, risks: analystDetail.risks.map(withRiskAcceptance) };

const controlInput = {
  control: 'control-1',
  controlOwner: 'user-1',
  controlStatus: 'Implemented',
  effectivenessRating: 'Effective',
  evidence: 'Quarterly access review evidence.',
  implementationDueDate: '2026-09-30',
  implementedDate: '2026-08-15',
  reviewDate: '2026-11-15',
} as const;

const controlSummary = { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', framework: 'NIST SP 800-53' } as const;

describe('assessment contract schemas', () => {
  it('requires a populated questionnaire only for completed questionnaire generation jobs', () => {
    const base = { jobId: 'job-1', requestId: 'request-1', providerName: 'Configured provider', providerVersion: '1', attempt: 1, queuedAt: timestamp, ...viewerFacts };
    expect(questionnaireGenerationJobSchema.safeParse({ ...base, status: 'queued' }).success).toBe(true);
    expect(questionnaireGenerationJobSchema.safeParse({ ...base, status: 'completed', startedAt: timestamp, completedAt: timestamp }).success).toBe(false);
    const questionnaire = { documentId: 'questionnaire-1', questionnaireNumber: 'QNR-2026-KX2AHV', title: 'Generated questionnaire', generatedDate: timestamp, generatedBy: { documentId: 'user-1', displayName: 'Alex Analyst' } };
    expect(questionnaireGenerationJobSchema.safeParse({ ...base, status: 'completed', startedAt: timestamp, completedAt: timestamp, questionnaire }).success).toBe(true);
    // The summary is bounded: the server projects these five fields and nothing
    // else, so a raw questionnaire record must not parse.
    expect(questionnaireGenerationJobSchema.safeParse({ ...base, status: 'completed', startedAt: timestamp, completedAt: timestamp, questionnaire: { ...questionnaire, id: 1, publishedAt: timestamp, questions: [] } }).success).toBe(false);
  });
  it.each(assessmentRatings)('accepts and presents the %s rating exhaustively', (rating) => {
    expect(assessmentRatingPresentation[rating].label).toBe(rating);
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, overallRating: rating }).success).toBe(true);
  });

  it.each(assessmentStatuses)('accepts the %s assessment state', (assessmentStatus) => {
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, assessmentStatus }).success).toBe(true);
  });

  it.each([
    ['queued', { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, ...viewerFacts }],
    ['running', { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, ...viewerFacts, startedAt: timestamp }],
    ['completed', { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, ...viewerFacts, startedAt: timestamp, completedAt: timestamp, assessmentId: 'assessment-1' }],
    ['failed', { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, ...viewerFacts, startedAt: timestamp, completedAt: timestamp, failureCode: 'provider-failed', failureMessage: 'Draft generation failed.' }],
  ] as const)('parses the %s job state and rejects state-incompatible fields', (status, fields) => {
    expect(assessmentDraftJobSchema.parse({ status, ...fields }).status).toBe(status);
    expect(assessmentDraftJobSchema.safeParse({ status, ...fields, approvedBy: analyst }).success).toBe(false);
  });

  /* D-18: the three viewer facts are required in every questionnaire job state and every draft job variant. */
  it.each(['canRetry', 'initiatedBy', 'initiatedByViewer'] as const)('requires %s in every questionnaire generation and draft job state', (field) => {
    const without = <T extends Record<string, unknown>>(value: T) => Object.fromEntries(Object.entries(value).filter(([key]) => key !== field));
    const questionnaire = { documentId: 'questionnaire-1', questionnaireNumber: 'QNR-2026-KX2AHV', title: 'Generated questionnaire', generatedDate: timestamp, generatedBy: null };
    const generationBase = { jobId: 'job-1', requestId: 'request-1', providerName: 'Configured provider', providerVersion: '1', attempt: 1, queuedAt: timestamp, ...viewerFacts };
    const generationStates = [
      { ...generationBase, status: 'queued' },
      { ...generationBase, status: 'running', startedAt: timestamp },
      { ...generationBase, status: 'completed', startedAt: timestamp, completedAt: timestamp, questionnaire },
      { ...generationBase, status: 'failed', startedAt: timestamp, completedAt: timestamp, failureCode: 'PROVIDER_TIMEOUT', failureMessage: 'The provider timed out.' },
    ];
    const draftBase = { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, ...viewerFacts };
    const draftStates = [
      { ...draftBase, status: 'queued' },
      { ...draftBase, status: 'running', startedAt: timestamp },
      { ...draftBase, status: 'completed', startedAt: timestamp, completedAt: timestamp, assessmentId: 'assessment-1' },
      { ...draftBase, status: 'failed', startedAt: timestamp, completedAt: timestamp, failureCode: 'PROVIDER_TIMEOUT', failureMessage: 'The provider timed out.' },
    ];
    for (const state of generationStates) {
      expect(questionnaireGenerationJobSchema.safeParse(state).success, `${state.status} with ${field}`).toBe(true);
      expect(questionnaireGenerationJobSchema.safeParse(without(state)).success, `${state.status} without ${field}`).toBe(false);
    }
    for (const state of draftStates) {
      expect(assessmentDraftJobSchema.safeParse(state).success, `${state.status} with ${field}`).toBe(true);
      expect(assessmentDraftJobSchema.safeParse(without(state)).success, `${state.status} without ${field}`).toBe(false);
    }
  });

  it('parses a failed job naming the files its CONTEXT_TOO_LARGE failure counted, and refuses a file carrying more (D-33)', () => {
    /* Phase 14 D-33: a CONTEXT_TOO_LARGE failure names the files it counted, as they are named now (null when gone). */
    const failureAttachments = [{ documentId: 'attachment-1', fileName: 'access-review-q1.txt' }, { documentId: 'attachment-2', fileName: null }];
    const failedDraft = { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, ...viewerFacts, status: 'failed', startedAt: timestamp, completedAt: timestamp, failureCode: 'CONTEXT_TOO_LARGE', failureMessage: 'The AI context is too large.' };
    const failedGeneration = { jobId: 'job-1', requestId: 'request-1', providerName: 'Configured provider', providerVersion: '1', attempt: 1, queuedAt: timestamp, ...viewerFacts, status: 'failed', startedAt: timestamp, completedAt: timestamp, failureCode: 'CONTEXT_TOO_LARGE', failureMessage: 'The AI context is too large.' };
    for (const schema of [assessmentDraftJobSchema, questionnaireGenerationJobSchema] as const) {
      const failed = schema === assessmentDraftJobSchema ? failedDraft : failedGeneration;
      expect(schema.safeParse({ ...failed, failureAttachments }).success, 'failure naming its files').toBe(true);
      expect(schema.safeParse(failed).success, 'failure naming no files').toBe(true);
      expect(schema.safeParse({ ...failed, failureAttachments: [{ ...failureAttachments[0], text: 'Vendor access review.' }] }).success, 'a file carrying its text').toBe(false);
      expect(schema.safeParse({ ...failed, failureAttachments: [{ documentId: 'attachment-1' }] }).success, 'a file without its name').toBe(false);
    }
  });

  it('accepts a job whose initiator is no longer readable, and the viewer’s own job', () => {
    const base = { jobId: 'job-1', questionnaireId: 'questionnaire-1', attempt: 1, queuedAt: timestamp, status: 'queued' as const };
    expect(assessmentDraftJobSchema.safeParse({ ...base, canRetry: false, initiatedBy: null, initiatedByViewer: false }).success).toBe(true);
    expect(assessmentDraftJobSchema.safeParse({ ...base, canRetry: false, initiatedBy: { documentId: 'user-1', displayName: 'Alex Analyst' }, initiatedByViewer: true }).success).toBe(true);
    expect(assessmentDraftJobSchema.safeParse({ ...base, canRetry: false, initiatedBy: { documentId: 'user-1', displayName: 'Alex Analyst', email: 'alex@idambox.com' }, initiatedByViewer: true }).success).toBe(false);
  });

  it('keeps analyst and Requestor assessment projections separate and rejects partial release facts', () => {
    expect(analystAssessmentDetailSchema.safeParse(analystDetail).success).toBe(true);
    expect(releasedAssessmentDetailSchema.safeParse(assessment).success).toBe(false);

    const released = {
      ...assessment,
      assessmentStatus: 'approved',
      assessmentDate: timestamp,
      approvalDate: timestamp,
      approvedBy: analyst,
    };
    expect(releasedAssessmentDetailSchema.safeParse(released).success).toBe(true);
    for (const partial of [
      { ...released, approvedBy: null },
      { ...released, approvalDate: null },
      { ...released, assessmentDate: null },
      { ...released, assessmentStatus: 'in-review' },
    ]) {
      expect(releasedAssessmentDetailSchema.safeParse(partial).success).toBe(false);
    }
    expect(releasedAssessmentDetailSchema.safeParse({ ...released, requestorEmail: 'hidden@example.test' }).success).toBe(false);
    expect(releasedAssessmentDetailSchema.safeParse({ ...released, assessmentRequest: { ...assessment.assessmentRequest, requestor: analyst } }).success).toBe(false);
  });

  it('parses each analyst Risk with its withdrawal block, null when active and closed when withdrawn (16-06, D-03 item 9)', () => {
    const withdrawal = { at: timestamp, by: analyst, reason: 'Proposed under the wrong Risk Type' };
    const withRisk = (risk: Record<string, unknown>) => ({ ...analystDetail, risks: [risk] });
    const [activeRisk] = analystDetail.risks;
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal: null })).success).toBe(true);
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal })).success).toBe(true);
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal: { ...withdrawal, by: null } })).success).toBe(true);
    const { withdrawal: _required, ...withoutWithdrawal } = activeRisk;
    expect(analystAssessmentDetailSchema.safeParse(withRisk(withoutWithdrawal)).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal: { ...withdrawal, undo: true } })).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal: { ...withdrawal, reason: '' } })).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal: { ...withdrawal, reason: 'x'.repeat(501) } })).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse(withRisk({ ...activeRisk, withdrawal: { ...withdrawal, at: 'yesterday' } })).success).toBe(false);
  });

  it('requires the complete closed generated actor-specific detail projections', () => {
    expect(analystAssessmentDetailSchema.parse(analystDetail)).toEqual(analystDetail);
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, assessmentRequest: { ...assessment.assessmentRequest, requestor: analyst } }).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, risks: [{ documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: 'lossy', inherentRating: null, residualRating: null }] }).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, releaseReadiness: undefined }).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, ownerLabels: Array.from({ length: 2_000 }, () => analyst) }).success).toBe(true);
    expect(analystAssessmentDetailSchema.safeParse({ ...analystDetail, ownerLabels: Array.from({ length: 2_001 }, () => analyst) }).success).toBe(false);
    // Phase 17 (D-25, D-27): the participant branch, before release and once released, parsed closed.
    for (const detail of [participantDetail, releasedParticipantDetail]) {
      expect(participantAssessmentDetailSchema.parse(detail)).toEqual(detail);
    }
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, assessmentRequest: { ...assessment.assessmentRequest, questionnaire: 'questionnaire-1' } }).success).toBe(false);
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, request: { ...participantDetail.request, notes: [] } }).success).toBe(false);
    // WD-07: the contract's parts are uniqueItems, as every other parts parser this phase checks.
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, parts: ['requestor', 'requestor'] }).success).toBe(false);
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, parts: ['risk-owner', 'requestor'] }).success).toBe(true);
    for (const forbidden of ['ownerLabels', 'releaseReadiness', 'risks'] as const) {
      expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, [forbidden]: forbidden === 'risks' ? [persistedRisk] : [] }).success).toBe(false);
    }
    // D-23, D-26: a participant learns that AI assisted, and nothing else of it: not who generated the draft (WR-304, IN-107).
    for (const forbidden of ['generation', 'aiProvenance', 'generatedBy'] as const) {
      expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, [forbidden]: null }).success).toBe(false);
    }
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, generatedBy: analyst }).success).toBe(false);
    const { aiAssisted: _aiAssisted, ...withoutFlag } = participantDetail;
    expect(participantAssessmentDetailSchema.safeParse(withoutFlag).success).toBe(false);
    // The closed vocabularies: Phase 17.1's part and stage parse (D-18, D-47; 17.1-08), with up to three parts; an unknown
    // part or stage is refused, and so is the retired Requestor actor.
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, parts: ['requestor', 'risk-owner', 'executive-approver'] }).success).toBe(true);
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, stage: 'awaiting-acceptance' }).success).toBe(true);
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, parts: ['contest-owner'] }).success).toBe(false);
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, stage: 'not-a-stage' }).success).toBe(false);
    expect(participantAssessmentDetailSchema.safeParse({ ...participantDetail, actor: 'requestor' }).success).toBe(false);
    // Once released, the release facts are required, as they were of the Requestor's released read.
    expect(participantAssessmentDetailSchema.safeParse({ ...releasedParticipantDetail, approvedBy: null }).success).toBe(false);
  });

  /*
   * Phase 17.1 (17.1-09; D-26, D-36, D-47 as amended; 06.9 lesson): the participant detail and risk list parse what a
   * decider reads while a round is open, closed at every level, in server-only code (ruling 9's budgets).
   */
  /*
   * Phase 17.2 (17.2-07; D-04, D-11, D-13, D-16; 06.9 lesson): the participant detail's contest facts, the latest closed
   * round's outcome and the viewer's acts, parsed closed in server-only code beside the rest of the participant read.
   */
  it('parses the contest counts per target and per risk, the returned round and the viewer’s acts closed, and refuses an unknown contest status', () => {
    const returned = {
      ...awaitingParticipantDetail,
      stage: 'with-security-analyst' as const,
      acceptanceRound: { ...acceptanceRound, closedAt: timestamp, outcome: 'returned' as const, outcomeReason: 'Point 1 needs a new plan owner.' },
      contestPoints: {
        counts: { open: 1, answered: 1, closed: 0 },
        byTarget: [{ key: 'risk:risk-1:treatmentPlan', open: 1, answered: 0, closed: 0 }, { key: 'assessment:overallRating', open: 0, answered: 1, closed: 0 }],
        byRisk: [{ riskId: 'risk-1', open: 1, answered: 0, closed: 0 }],
      },
      latestRoundOutcome: { number: 1, outcome: 'returned' as const, closedAt: timestamp, closedByName: 'Rita Owner', closedByParts: ['risk-owner' as const], message: 'Point 1 needs a new plan owner.' },
      viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' as const }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' as const, ownOpenPointCount: 0 } },
    };
    expect(participantAssessmentDetailSchema.parse(returned)).toEqual(returned);
    const open = { ...awaitingParticipantDetail, viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: true, ownOpenPointCount: 1 } } };
    expect(participantAssessmentDetailSchema.parse(open)).toEqual(open);
    const recalled = { ...returned, latestRoundOutcome: { ...returned.latestRoundOutcome, outcome: 'recalled' as const, closedByName: 'Bob Doe', closedByParts: null, message: 'Reworking.' } };
    expect(participantAssessmentDetailSchema.safeParse(recalled).success).toBe(true);
    for (const field of ['contestTargetVocabulary', 'contestPoints', 'latestRoundOutcome', 'viewerContestActs'] as const) {
      const { [field]: _missing, ...without } = returned;
      expect(participantAssessmentDetailSchema.safeParse(without).success, `MISSING_${field}`).toBe(false);
    }
    const refused: Array<[string, Record<string, unknown>]> = [
      ['UNKNOWN_CONTEST_STATUS', { contestPoints: { ...returned.contestPoints, counts: { ...returned.contestPoints.counts, reopened: 1 } } }],
      ['UNKNOWN_TARGET_STATUS', { contestPoints: { ...returned.contestPoints, byTarget: [{ key: 'assessment:summary', open: 1, answered: 0, closed: 0, reopened: 0 }] } }],
      ['NEGATIVE_COUNT', { contestPoints: { ...returned.contestPoints, counts: { open: -1, answered: 0, closed: 0 } } }],
      ['BLANK_TARGET_KEY', { contestPoints: { ...returned.contestPoints, byTarget: [{ key: '', open: 1, answered: 0, closed: 0 }] } }],
      ['UNKNOWN_OUTCOME', { latestRoundOutcome: { ...returned.latestRoundOutcome, outcome: 'abandoned' } }],
      ['UNKNOWN_PART', { latestRoundOutcome: { ...returned.latestRoundOutcome, closedByParts: ['security-analyst'] } }],
      ['UNKNOWN_REASON', { viewerContestActs: { ...returned.viewerContestActs, raise: { allowed: false, reason: 'NOT_TODAY' } } }],
      ['NO_POINT_COUNT', { viewerContestActs: { ...returned.viewerContestActs, sendBack: { allowed: false } } }],
      ['EXTRA_ACT', { viewerContestActs: { ...returned.viewerContestActs, answer: { allowed: true } } }],
      ['EXTRA_VOCABULARY', { contestTargetVocabulary: { ...contestTargetVocabulary, treatmentStatus: [] } }],
    ];
    for (const [label, change] of refused) expect(participantAssessmentDetailSchema.safeParse({ ...returned, ...change }).success, label).toBe(false);
  });

  it('parses a decider’s round, pending acts, recommendation, authority, acts and trail closed, and refuses an unknown key', () => {
    expect(participantAssessmentDetailSchema.parse(awaitingParticipantDetail)).toEqual(awaitingParticipantDetail);
    const recalled = { ...awaitingParticipantDetail, acceptanceRound: { ...acceptanceRound, closedAt: timestamp, outcome: 'recalled', outcomeReason: 'Executive approver is on leave' } };
    expect(participantAssessmentDetailSchema.safeParse(recalled).success).toBe(true);
    for (const field of ['acceptanceRound', 'review', 'viewerPendingActCount'] as const) {
      const { [field]: _missing, ...without } = awaitingParticipantDetail;
      expect(participantAssessmentDetailSchema.safeParse(without).success, `MISSING_${field}`).toBe(false);
    }
    const refusedDetails: Array<[string, Record<string, unknown>]> = [
      ['EXTRA_KEY', { reviewLog: [] }],
      ['REVIEW_FACTS', { review: { reviewed: true, peerApproved: false, reviewedBy: analyst } }],
      ['ROUND_EXTRA', { acceptanceRound: { ...acceptanceRound, openedBy: analyst } }],
      ['NEGATIVE_COUNT', { viewerPendingActCount: -1 }],
    ];
    for (const [label, change] of refusedDetails) expect(participantAssessmentDetailSchema.safeParse({ ...awaitingParticipantDetail, ...change }).success, label).toBe(false);

    const risks = { data: [awaitingParticipantRisk, decidedParticipantRisk, maskedParticipantRiskItem] };
    expect(participantRiskListResponseSchema.parse(risks)).toEqual(risks);
    const blocked = { ...awaitingParticipantRisk, viewerActs: [{ ...decideAct, acceptAvailable: false, plannedControlLabel: 'C-9 · Multi-factor authentication' }] };
    expect(participantRiskListResponseSchema.safeParse({ data: [blocked] }).success).toBe(true);
    const refusedRisks: Array<[string, Record<string, unknown>]> = [
      ['UNKNOWN_KEY', { decisionOutlook: null }],
      ['FINGERPRINT', { decisions: [{ ...decisionRow, fingerprint: 'sha256:0' }] }],
      ['ACT_EXTRA', { viewerActs: [{ ...decideAct, snapshot: {} }] }],
      ['UNKNOWN_BECAUSE', { viewerActs: [{ ...decideAct, allowed: false, because: 'too-late' }] }],
      ['UNKNOWN_STATE', { acceptanceState: 'accepted' }],
      ['AUTHORITY_EXTRA', { authority: { ...participantRiskItem.authority, threshold: 'High' } }],
      ['RECOMMENDATION_EXTRA', { recommendation: { ...participantRiskItem.recommendation, rationale: 'x' } }],
    ];
    for (const [label, change] of refusedRisks) expect(participantRiskListResponseSchema.safeParse({ data: [{ ...awaitingParticipantRisk, ...change }] }).success, label).toBe(false);
    const schemaSource = readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-schema.ts'), 'utf8');
    expect(schemaSource).not.toMatch(/viewerActs: z\./);
    expect(schemaSource).not.toMatch(/acceptanceRound: z\./);
  });

  /* Phase 17 (D-25, D-26; W9): the participant risk list is its own closed branch; the analyst list is unchanged. */
  it('parses an outstanding Ratings follow the scale item through the readiness parser unchanged (18-06, F-W6)', () => {
    // Phase 18 (D-21): the readiness parser reads `key` as a free string, so the new per-risk key needs no client change.
    const item = { scope: 'risk' as const, key: 'ratingsFollowScale', label: 'Ratings follow the scale', state: 'outstanding' as const, riskNumber: 'RSK-0001', destination: 'risk-risk-1' };
    expect(releaseReadinessSchema.parse({ ready: false, requirements: [item] })).toEqual({ ready: false, requirements: [item] });
  });

  it('parses a participant risk list, full and masked, closed, and keeps the analyst risk list unchanged', () => {
    expect(participantRiskListResponseSchema.parse({ data: [participantRiskItem, maskedParticipantRiskItem] })).toEqual({ data: [participantRiskItem, maskedParticipantRiskItem] });
    expect(participantRiskListResponseSchema.safeParse({ data: [{ ...participantRiskItem, comments: null }] }).success).toBe(false);
    expect(participantRiskListResponseSchema.safeParse({ data: [{ ...maskedParticipantRiskItem, riskNumber: null }] }).success).toBe(false);
    const { beingPrepared: _flag, ...withoutFlag } = participantRiskItem;
    expect(participantRiskListResponseSchema.safeParse({ data: [withoutFlag] }).success).toBe(false);
    // Phase 18 (18-06; D-22): the released list item is parsed server-side with its two reasons; the client-loaded schema
    // stays the base shape, and the reasons are typed only.
    expect(releasedRiskListResponseSchema.parse({ data: [assessmentRiskItem] })).toEqual({ data: [assessmentRiskItem] });
    expect(releasedRiskListResponseSchema.safeParse({ data: [participantRiskItem] }).success).toBe(false);
    expect(Object.keys(releasedRiskListResponseSchema.shape.data.element.shape).sort()).toEqual(Object.keys(assessmentRiskItem).sort());
    const { inherentRatingOverrideReason: _inherent, residualRatingOverrideReason: _residual, ...baseItem } = assessmentRiskItem;
    expect(Object.keys(assessmentRiskListResponseSchema.shape.data.element.shape).sort()).toEqual(Object.keys(baseItem).sort());
  });

  /*
   * D10, WR-304 (D-23): the released view's parse keeps exactly what ReleasedAssessmentDetailView renders, for either
   * actor, so the route hands the client nothing else: not the generating analyst, not the analyst's aggregate, and of
   * the AI facts only the Requestor's aiAssisted.
   */
  it('keeps exactly what the released view renders, never the generating analyst or the AI facts', () => {
    const released = { assessmentStatus: 'approved' as const, assessmentDate: timestamp, approvalDate: timestamp, approvedBy: analyst };
    const requestorView = releasedAssessmentDetailForActorSchema.parse(releasedParticipantDetail)!;
    const analystView = releasedAssessmentDetailForActorSchema.parse({
      ...analystDetail, ...responseStage, ...analystReadFacts, ...released, released: true,
      generation: { generatedAt: timestamp, generatedBy: { documentId: 'analyst-9', displayName: 'Gen Analyst' }, providerName: 'deterministic-assessment-draft', providerVersion: '2', runId: 'run-1', aiInputsChanged: null, manualStart: null },
      generatedBy: { documentId: 'analyst-9', displayName: 'Gen Analyst' },
    })!;
    const viewKeys = ['actor', 'approvalDate', 'approvedBy', 'assessmentDate', 'assessmentNumber', 'assessmentRequest', 'assessmentStatus',
      'nextReviewDate', 'overallControlEffectiveness', 'overallRating', 'overallRiskRationale', 'recommendationsSummary', 'reviewedBy', 'stage', 'summary'];
    /* 17-17 (D-25, D-27; 17-UI-SPEC §6.1): a participant's view adds the facts the stage-aware page renders, and only those. */
    expect(Object.keys(requestorView).sort()).toEqual([...viewKeys, 'aiAssisted', 'participation'].sort());
    /*
     * 17.1-15 (17.1-UI-SPEC §6.1 to §6.3): the acceptance round, the review disclosure, the pending acts and the assigned
     * analyst; 17.2-11 (ruling 27): the served raise and send back, which the points panel reads; 17.2-12: the raise
     * form's vocabulary and the counts the markers read; 17.2-13: the latest closed round's outcome, which the returned
     * round panel and the stage notice read.
     */
    expect(Object.keys((requestorView as { participation: object }).participation).sort()).toEqual([
      'acceptanceRound', 'assignedAnalystName', 'contestPoints', 'contestTargetVocabulary', 'latestRoundOutcome', 'ownRiskIds', 'parts', 'request', 'requestorName', 'responseRound', 'returnedStageNotice', 'review', 'viewerContestActs', 'viewerPendingActCount',
    ]);
    expect(requestorView).toMatchObject({ actor: 'participant', aiAssisted: true, stage: 'released' });
    // FE4-01 (19-UI-SPEC §4.3): the analyst's view keeps whether AI assisted, by Strapi's rule, so the paper discloses it.
    // Phase 17.1 (D-51): and each risk's decision block, by risk id, which the released record shows.
    expect(Object.keys(analystView).sort()).toEqual([...viewKeys, 'aiAssisted', 'decisionsByRisk'].sort());
    expect(analystView).toMatchObject({ actor: 'analyst', aiAssisted: true, stage: 'released' });
    // Phase 17 (D-27): a participant's view before release keeps its stage and needs no release facts.
    const sharedView = releasedAssessmentDetailForActorSchema.parse(participantDetail)!;
    expect(Object.keys(sharedView).sort()).toEqual([...viewKeys, 'aiAssisted', 'participation'].sort());
    expect(sharedView).toMatchObject({ actor: 'participant', stage: 'with-security-analyst', approvedBy: null });
    for (const view of [requestorView, analystView, sharedView]) {
      expect(JSON.stringify(view)).not.toMatch(/generatedBy|generatedDate|generation|Gen Analyst|providerName|deterministic|run-1|ownerLabels|releaseReadiness|aiProvenance/);
    }
    // An analyst's view carries no participant facts.
    expect(JSON.stringify(analystView)).not.toMatch(/participation|ownRiskIds|requestorName/);
  });

  /*
   * 17.2-13 (§6.3; pilot amendment 3; 17.2-PLAN-CHECK rulings 23 and 33): the returned round's stage notice is worded on
   * the server from the served latest outcome, named or nameless, and is null for any other round.
   */
  it('words a returned round’s stage notice on the server, named or nameless, and none for another round', () => {
    const closedAt = '2026-11-14T06:00:00.000Z';
    const returnedRound = { number: 1, message: null, openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt, outcome: 'returned' as const, outcomeReason: 'Point 1 needs a new owner.' };
    const outcome = (closedByName: string | null) => ({ number: 1, outcome: 'returned' as const, closedAt, closedByName, closedByParts: ['risk-owner' as const], message: 'Point 1 needs a new owner.' });
    const noticeOf = (detail: Record<string, unknown>) => (releasedAssessmentDetailForActorSchema.parse({ ...participantDetail, ...detail }) as { participation?: { returnedStageNotice?: string | null } } | null)?.participation?.returnedStageNotice;
    expect(noticeOf({ acceptanceRound: returnedRound, latestRoundOutcome: outcome('Riley Chen') })).toBe('Riley Chen sent the assessment back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.');
    expect(noticeOf({ acceptanceRound: returnedRound, latestRoundOutcome: outcome(' ') })).toBe('The assessment was sent back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.');
    expect(noticeOf({ acceptanceRound: { ...returnedRound, outcome: 'recalled' as const }, latestRoundOutcome: null })).toBeNull();
  });

  /* Phase 13 D-16, D-25: the analyst's request summary names the assignee, the pick-up state and the notes figures. */
  it('accepts the request summary’s assignee and notes figures, or null for each, and refuses anything else in them', () => {
    const assignment = { assignee: { documentId: 'analyst-1', displayName: 'Bob Doe' }, pickUp: 'allowed' as const };
    const notes = { total: 3, unread: 0 };
    const withSummary = (summary: Record<string, unknown>) => ({ ...analystDetail, assessmentRequest: { ...analystDetail.assessmentRequest, ...summary } });
    expect(analystAssessmentDetailSchema.parse(withSummary({ assignment, notes })).assessmentRequest).toMatchObject({ assignment, notes });
    expect(analystAssessmentDetailSchema.parse(withSummary({ assignment: null, notes: null })).assessmentRequest).toMatchObject({ assignment: null, notes: null });
    for (const summary of [
      { assignment: { ...assignment, pickUp: 'own' }, notes },
      { assignment: { ...assignment, assignee: { ...assignment.assignee, email: 'bob@example.com' } }, notes },
      { assignment, notes: { ...notes, closedReason: null } },
    ]) {
      expect(analystAssessmentDetailSchema.safeParse(withSummary(summary)).success).toBe(false);
    }
  });

  /* Phase 14 D-27: and how many files the request holds and how many are in the AI inputs, closed. */
  it('accepts the request summary’s files figures, or null, and refuses anything else in them', () => {
    const withSummary = (summary: Record<string, unknown>) => ({ ...analystDetail, assessmentRequest: { ...analystDetail.assessmentRequest, ...summary } });
    expect(analystAssessmentDetailSchema.parse(withSummary({ files: { count: 2, included: 1 } })).assessmentRequest).toMatchObject({ files: { count: 2, included: 1 } });
    expect(analystAssessmentDetailSchema.parse(withSummary({ files: null })).assessmentRequest).toMatchObject({ files: null });
    for (const files of [{ count: 2, included: 1, removed: 0 }, { included: 1 }, { count: 2, included: -1 }]) {
      expect(analystAssessmentDetailSchema.safeParse(withSummary({ files })).success).toBe(false);
    }
  });

  it('accepts the analyst’s resolved AI provenance and refuses an unknown key inside it (D-12, D-14, D-21)', () => {
    const citation = { key: 'answer.payment-files', kind: 'answer', label: 'Are payment files signed?', section: 'Payment processing', classification: null } as const;
    const provenance = {
      runId: 'run-1',
      proposalKey: 'risk-1',
      fields: [
        { field: 'riskStatement', state: 'edited', by: analyst, at: timestamp, sources: [citation, { key: 'system-1', kind: 'system', label: 'Source no longer available', section: null, classification: null }] },
        { field: 'residualRating', state: 'proposed', by: null, at: null, sources: null },
      ],
      uncitedClaims: ['Payment files are exchanged daily.'],
      suggestions: [{ key: 'risk-1-control-1', control: { documentId: 'control-1', controlNumber: 'CTL-001', name: 'File integrity verification', description: null }, rationale: 'Signing payment files prevents tampering.', state: 'present', by: null, at: null, implementation: null }],
      adjustments: ['accept-with-suggested-controls'],
      outstanding: 1,
    } as const;
    const detail = {
      ...analystDetail,
      risks: [{ ...persistedRisk, aiProvenance: provenance, withdrawal: null }],
      generation: {
        generatedAt: timestamp, generatedBy: analyst, providerName: 'deterministic-assessment-draft', providerVersion: '2', runId: 'run-1',
        // Phase 13 D-29: a note marked since this draft's run, named by identity and change only.
        aiInputsChanged: { count: 1, notes: [{ documentId: 'note-1', part: 'requestor', sequence: 1, postedAt: timestamp, change: 'marked' }], files: [] },
        manualStart: null,
      },
      aiProvenance: { runId: 'run-1', fields: [{ field: 'summary', state: 'proposed', by: null, at: null, sources: [citation] }], adjustments: [], outstanding: 1 },
    };
    expect(analystAssessmentDetailSchema.parse(detail)).toEqual(detail);
    expect(analystAssessmentDetailSchema.safeParse({ ...detail, risks: [{ ...persistedRisk, withdrawal: null, aiProvenance: { ...provenance, modelPrompt: 'hidden' } }] }).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse({ ...detail, risks: [{ ...persistedRisk, withdrawal: null, aiProvenance: { ...provenance, fields: [{ ...provenance.fields[0], confidence: 0.9 }] } }] }).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse({ ...detail, risks: [persistedRisk] }).success).toBe(false);
  });

  it('enumerates the complete frozen Risk writable surface and rejects server-owned fields', () => {
    expect(riskWritableFields).toEqual(Object.keys(riskInput));
    expect(riskCreateInputSchema.parse(riskInput)).toEqual(riskInput);
    expect(riskUpdateInputSchema.parse(riskInput)).toEqual(riskInput);

    for (const forbidden of ['documentId', 'id', 'riskNumber', 'assessment', 'createdAt', 'updatedAt', 'generatedBy', 'reviewedBy', 'approvedBy', 'approvalDate']) {
      expect(riskCreateInputSchema.safeParse({ ...riskInput, [forbidden]: 'forged' }).success).toBe(false);
    }
    expect(riskCreateInputSchema.safeParse({ ...riskInput, inherentRating: 'Extreme' }).success).toBe(false);
    expect(riskCreateInputSchema.safeParse({ ...riskInput, targetDate: '30/10/2026' }).success).toBe(false);
    expect(riskCreateInputSchema.safeParse({ ...riskInput, exemptionReviewDate: '2026-10-30' }).success).toBe(false);
  });

  it('enumerates the exact ControlImplementation surface and preserves domain terminology', () => {
    expect(controlImplementationWritableFields).toEqual(Object.keys(controlInput));
    expect(controlImplementationCreateInputSchema.parse(controlInput)).toEqual(controlInput);
    for (const forbidden of ['documentId', 'id', 'risk', 'assessment', 'createdAt', 'updatedAt']) {
      expect(controlImplementationCreateInputSchema.safeParse({ ...controlInput, [forbidden]: 'forged' }).success).toBe(false);
    }

    expect(riskTypeSchema.safeParse({ documentId: 'risk-type-1', name: 'Internet Exposure', description: null, applicableControls: [] }).success).toBe(true);
    expect(riskSchema.safeParse({ documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: 'A risk.', inherentRating: 'High', residualRating: 'Moderate' }).success).toBe(true);
    expect(riskTypeSchema.safeParse({ documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: 'A risk.' }).success).toBe(false);
    expect(controlImplementationSchema.safeParse({ documentId: 'implementation-1', ...controlInput, controlSummary, controlOwner: analyst }).success).toBe(true);
    expect(controlImplementationSchema.safeParse({ documentId: 'implementation-1', ...controlInput, controlSummary: null, controlOwner: analyst }).success).toBe(true);
    // D-34: the summary is required, so a served implementation can never fall back to naming its control by id.
    expect(controlImplementationSchema.safeParse({ documentId: 'implementation-1', ...controlInput, controlOwner: analyst }).success).toBe(false);
    expect(controlImplementationSchema.safeParse({ documentId: 'implementation-1', ...controlInput, controlSummary: { ...controlSummary, framework: '' }, controlOwner: analyst }).success).toBe(false);
    expect(controlImplementationSchema.safeParse({ documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control' }).success).toBe(false);
  });
});

describe('release readiness response boundary', () => {
  const assessmentRequirement = { scope: 'assessment' as const, key: 'summary', label: 'Summary', state: 'met' as const };
  const riskRequirement = { scope: 'risk' as const, key: 'riskOwner', label: 'Risk owner', state: 'outstanding' as const, riskNumber: 'RSK-0001', destination: 'risk-risk-1' };

  it('accepts the complete server-authoritative assessment and Risk requirement variants', () => {
    expect(releaseReadinessSchema.parse({ ready: false, requirements: [assessmentRequirement, riskRequirement] })).toEqual({ ready: false, requirements: [assessmentRequirement, riskRequirement] });
  });

  it('rejects retired paths, unknown states, duplicate identities, index-only Risk identity, and variant overpopulation', () => {
    expect(releaseReadinessSchema.safeParse({ ready: false, missing: ['risks[0].riskOwner'] }).success).toBe(false);
    expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...assessmentRequirement, state: 'missing' }] }).success).toBe(false);
    expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [assessmentRequirement, assessmentRequirement] }).success).toBe(false);
    expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...riskRequirement, riskNumber: undefined, index: 0 }] }).success).toBe(false);
    expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...assessmentRequirement, riskNumber: 'RSK-0001' }] }).success).toBe(false);
    expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...riskRequirement, extra: 'forbidden' }] }).success).toBe(false);
  });

  /* Phase 17.2 (17.2-06; D-12): the two contest items carry their open points; a risk requirement never does. */
  const contestRequirement = {
    scope: 'assessment' as const, key: 'contestPointsAnswered', label: 'Every contest point answered', state: 'outstanding' as const,
    destination: 'contest-points', contestPoints: [{ number: 1, targetLabel: 'RSK-0002 · Treatment plan' }, { number: 3, targetLabel: 'Summary' }],
  };

  it('accepts the contest items with their open points, met or outstanding', () => {
    const release = { ...contestRequirement, key: 'noContestPointOpen', label: 'No contest point open', contestPoints: [{ number: 3, targetLabel: 'Summary' }] };
    const met = { scope: 'assessment' as const, key: 'contestPointsAnswered', label: 'Every contest point answered', state: 'met' as const, destination: 'contest-points' };
    expect(releaseReadinessSchema.parse({ ready: false, requirements: [contestRequirement] })).toEqual({ ready: false, requirements: [contestRequirement] });
    expect(releaseReadinessSchema.parse({ ready: false, requirements: [release] })).toEqual({ ready: false, requirements: [release] });
    expect(releaseReadinessSchema.parse({ ready: true, requirements: [met] })).toEqual({ ready: true, requirements: [met] });
  });

  /*
   * Phase 22 (22-07; D-11; 22-UI-SPEC §6.7): each requirement names the setting it follows, or null; the new risk item
   * No executive approver needed follows the risk appetite. An unknown setting is refused.
   */
  it('accepts the setting each requirement follows, or null, and refuses an unknown one (22-07)', () => {
    const notNeeded = { scope: 'risk' as const, key: 'executiveApproverNotNeeded', label: 'No executive approver needed', state: 'outstanding' as const, follows: 'risk-appetite' as const, riskNumber: 'RSK-0001', destination: 'risk-risk-1' };
    const requirements = [
      { ...assessmentRequirement, follows: null },
      { ...assessmentRequirement, key: 'peerApproval', label: 'Peer approval', follows: 'peer-review' as const },
      { ...riskRequirement, key: 'ratingsFollowScale', label: 'Ratings follow the scale', follows: 'rating-bands' as const },
      notNeeded,
    ];
    expect(releaseReadinessSchema.parse({ ready: false, requirements })).toEqual({ ready: false, requirements });
    for (const follows of ['risk-scale', 'review-policy', '', 1]) {
      expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...notNeeded, follows }] }).success, String(follows)).toBe(false);
      expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...assessmentRequirement, follows }] }).success, String(follows)).toBe(false);
    }
  });

  it('rejects open points as an unknown key on a risk requirement, and malformed open points', () => {
    const points = contestRequirement.contestPoints;
    expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...riskRequirement, contestPoints: points }] }).success).toBe(false);
    for (const contestPoints of [
      [], [{ number: 0, targetLabel: 'Summary' }], [{ number: 1.5, targetLabel: 'Summary' }], [{ number: 1, targetLabel: '' }], [{ number: 1 }],
      [{ number: 1, targetLabel: 'Summary', status: 'open' }], [{ number: 1, targetLabel: 'Summary' }, { number: 1, targetLabel: 'Summary' }],
    ]) {
      expect(releaseReadinessSchema.safeParse({ ready: false, requirements: [{ ...contestRequirement, contestPoints }] }).success, JSON.stringify(contestPoints)).toBe(false);
    }
  });
});

describe('assessment generated-client service boundary', () => {
  const response = (data: unknown, status = 200) => ({ data, response: { status } });
  const job = {
    jobId: 'job-1',
    questionnaireId: 'questionnaire-1',
    attempt: 1,
    queuedAt: timestamp,
    status: 'queued',
    ...viewerFacts,
  };
  const summary = {
    documentId: assessment.documentId,
    assessmentNumber: assessment.assessmentNumber,
    assessmentStatus: assessment.assessmentStatus,
    summary: assessment.summary,
    overallRating: assessment.overallRating,
    generatedDate: assessment.generatedDate,
    generatedBy: assessment.generatedBy,
    approvalDate: assessment.approvalDate,
    requestTitle: 'Customer portal assessment',
    riskCount: 1,
    highestResidualRating: 'Moderate',
    stage: 'not-shared',
  };
  const risk = {
    documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: riskInput.riskStatement,
    inherentRating: 'High', residualRating: 'Moderate',
  };
  // D-34: the assessment's risk list item, wider than the five-field create and update response.
  const riskListItem = {
    ...risk,
    informationSystemImpacted: { documentId: 'system-1', name: 'Customer portal' },
    informationAssetImpacted: null,
    inherentLikelihood: 'Likely',
    highestInherentConsequence: 'Major',
    residualLikelihood: 'Possible',
    highestResidualConsequence: 'Moderate',
    treatmentAction: 'Treat',
    treatmentPlan: 'Apply the control.',
    treatmentStatus: 'In Progress',
    riskOwner: analyst,
    treatmentOwner: null,
    inherentRatingOverrideReason: null,
    residualRatingOverrideReason: null,
    targetDate: '2026-12-31',
  };
  const implementation = {
    documentId: 'implementation-1',
    ...controlInput,
    controlSummary,
    controlOwner: analyst,
  };


  it('uses only generated methods for queue, job, assessment, and Requestor reads', async () => {
    get
      .mockResolvedValueOnce(response({ data: [{ documentId: 'request-1', requestNumber: 'REQ-0001', title: 'Review me', requestStatus: 'submitted', submittedDate: timestamp, requestorName: 'Jane Doe', assessmentType: 'Project', businessCriticality: 'High', dueDate: '2026-10-30', daysSinceSubmission: 1, assignee: null, pickUp: 'allowed', unreadNotes: 0, inStage: null }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, viewer: { documentId: 'bob-id', displayName: 'Bob Doe' } } }))
      .mockResolvedValueOnce(response({ data: job }))
      .mockResolvedValueOnce(response({ data: [{ ...summary, readyToReleaseAndClose: false, openContestPointCount: 0 }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } }))
      .mockResolvedValueOnce(response({ data: { draft: 1, inReview: 1, approved: 0, total: 2 } }))
      .mockResolvedValueOnce(response({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, released: false } }))
      // Phase 17 (D-28): a My list item, a legacy released record's facts.
      .mockResolvedValueOnce(response({ data: [{ ...summary, assessmentStatus: 'approved', approvalDate: timestamp, stage: 'released', parts: ['requestor'], ownRiskCount: 0, roundNumber: null, awaitingYourResponse: false, roundOpenedAt: null, yourResponseDraft: false, pendingDecideCount: 0, pendingApproveCount: 0, openContestPointCount: 0, viewerAnsweredPointCount: 0 }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } }))
      .mockResolvedValueOnce(response({ data: { Low: 0, Moderate: 0, High: 1, Critical: 0, total: 1 } }))
      .mockResolvedValueOnce(response({ data: { ...releasedParticipantDetail, aiAssisted: false } }));
    post
      .mockResolvedValueOnce(response({ data: job }, 202))
      .mockResolvedValueOnce(response({ data: { ...job, attempt: 2 } }, 202));

    await expect(service.listAssessmentRequests()).resolves.toMatchObject({ data: [{ documentId: 'request-1' }], error: null });
    await expect(service.startAssessmentDraft('questionnaire-1')).resolves.toEqual({ data: job, error: null });
    await expect(service.getAssessmentDraftJob('job-1')).resolves.toEqual({ data: job, error: null });
    await expect(service.retryAssessmentDraftJob('job-1')).resolves.toMatchObject({ data: { attempt: 2 }, error: null });
    await expect(service.listAnalystAssessments()).resolves.toMatchObject({ data: [{ assessmentNumber: 'ASM-0001' }], error: null });
    await expect(service.getAssessmentStatusSummary()).resolves.toMatchObject({ data: { total: 2 }, error: null });
    await expect(service.getAnalystAssessment('assessment-1')).resolves.toEqual({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, released: false }, error: null });
    await expect(service.listMyReleasedAssessments()).resolves.toMatchObject({ data: [{ assessmentStatus: 'approved' }], error: null });
    await expect(service.getMyAssessmentRatingSummary()).resolves.toMatchObject({ data: { High: 1, total: 1 }, error: null });
    await expect(service.getParticipantAssessment('assessment-1')).resolves.toMatchObject({ data: { actor: 'participant', approvedBy: analyst }, error: null });

    expect(post).toHaveBeenCalledWith('/v1/questionnaires/{questionnaireId}/generate_assessment', {
      params: { path: { questionnaireId: 'questionnaire-1' } },
    });
    expect(post).toHaveBeenCalledWith('/v1/assessment_draft_jobs/{jobId}/retry', {
      params: { path: { jobId: 'job-1' } },
    });
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/v1/assessment_requests',
      '/v1/assessment_draft_jobs/{jobId}',
      '/v1/risk_assessments',
      '/v1/risk_assessments/status_summary',
      '/v1/risk_assessments/{assessmentId}',
      '/v1/my_risk_assessments',
      '/v1/my_risk_assessments/rating_summary',
      '/v1/risk_assessments/{assessmentId}',
    ]);
    expect(JSON.stringify([...get.mock.calls, ...post.mock.calls])).not.toMatch(/identity|requestor|email/i);
  });

  /* D-18: the request's jobs read carries who started each job, whether the viewer did, and whether they may retry it. */
  it('parses the request generation jobs read with each job’s viewer facts', async () => {
    const failedGeneration = { jobId: 'generation-1', requestId: 'request-1', providerName: 'Configured provider', providerVersion: '1', attempt: 1, queuedAt: timestamp, startedAt: timestamp, completedAt: timestamp, status: 'failed', failureCode: 'PROVIDER_TIMEOUT', failureMessage: 'The provider timed out.', canRetry: true, initiatedBy: { documentId: 'user-2', displayName: 'Bob Doe' }, initiatedByViewer: false };
    const runningDraft = { ...job, status: 'running', startedAt: timestamp, initiatedByViewer: true };
    // 22-15 (D-03 item 8): the draft card's manual start state, at its lifecycle point; the questionnaire's is not.
    const manualStart = { questionnaire: null, assessmentDraft: { available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee: { documentId: 'user-2', displayName: 'Bob Doe' } } };
    const aiPolicy = { status: 'allowed', reason: null, requestClassification: 'Internal', classificationSource: 'default', ceiling: null, manualStart };
    get.mockResolvedValueOnce(response({ data: { questionnaireGeneration: { job: failedGeneration, canRetry: true }, assessmentDraft: { job: runningDraft, canRetry: false }, aiPolicy } }));

    await expect(service.getRequestGenerationJobs('request-1')).resolves.toEqual({
      data: { questionnaireGeneration: { job: failedGeneration, canRetry: true }, assessmentDraft: { job: runningDraft, canRetry: false }, aiPolicy },
      error: null,
    });
  });

  /*
   * 22-15 Task 1 (D-03 item 8; D-22; 22-UI-SPEC §11.1): the policy block says, per card, whether a start without AI is
   * available and why, whether this viewer may start it, what blocks them and who the assignee is, read closed.
   */
  it('parses the manual start states of the jobs read closed', () => {
    const bob = { documentId: 'user-2', displayName: 'Bob Doe' };
    const policy = {
      status: 'refused', reason: 'AI_CLASSIFICATION_ABOVE_CEILING', requestClassification: 'Restricted', classificationSource: 'assets', ceiling: 'Internal',
      manualStart: {
        questionnaire: { available: true, reason: 'AI_CLASSIFICATION_ABOVE_CEILING', viewerMayStart: false, blockedBy: 'NOT_ASSIGNED_ANALYST', assignee: bob },
        assessmentDraft: null,
      },
    };
    expect(aiPolicyStatusSchema.parse(policy)).toEqual(policy);
    for (const blockedBy of ['OWN_REQUEST', 'REQUEST_UNASSIGNED', 'NOT_ASSIGNED_ANALYST', null]) {
      const state = { available: true, reason: 'GENERATION_FAILED', viewerMayStart: blockedBy === null, blockedBy, assignee: blockedBy === 'REQUEST_UNASSIGNED' ? null : bob };
      expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: null, assessmentDraft: state } }).success).toBe(true);
    }
    for (const reason of ['AI_POLICY_NOT_CONFIGURED', 'GENERATION_INTERRUPTED', 'CONTEXT_TOO_LARGE']) {
      expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: { ...policy.manualStart.questionnaire, reason }, assessmentDraft: null } }).success).toBe(true);
    }
    const notAvailable = { available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee: bob };
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: notAvailable, assessmentDraft: notAvailable } }).success).toBe(true);
    // Closed: an unknown reason, blocker or key, a missing block, or a state with a missing key fails the read.
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: { ...policy.manualStart.questionnaire, reason: 'BY_CHOICE' }, assessmentDraft: null } }).success).toBe(false);
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: { ...policy.manualStart.questionnaire, blockedBy: 'ADMIN' }, assessmentDraft: null } }).success).toBe(false);
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: { ...policy.manualStart.questionnaire, extra: true }, assessmentDraft: null } }).success).toBe(false);
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { ...policy.manualStart, risk: null } }).success).toBe(false);
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: null } }).success).toBe(false);
    const { manualStart: _absent, ...withoutBlock } = policy;
    expect(aiPolicyStatusSchema.safeParse(withoutBlock).success).toBe(false);
    const { assignee: _assignee, ...withoutAssignee } = policy.manualStart.questionnaire;
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: withoutAssignee, assessmentDraft: null } }).success).toBe(false);
    expect(aiPolicyStatusSchema.safeParse({ ...policy, manualStart: { questionnaire: { ...policy.manualStart.questionnaire, assignee: { ...bob, email: 'bob@example.test' } }, assessmentDraft: null } }).success).toBe(false);
  });

  /* 22-15 Task 2 (D-23; X-80): the analyst detail reads how a draft began: a start without AI, with every AI fact null. */
  it('parses the analyst detail of a draft started without AI, and of a generated one, closed', () => {
    const manualStart = { by: { documentId: 'user-2', displayName: 'Bob Doe' }, at: timestamp, reason: 'GENERATION_FAILED' };
    const started = { ...analystDetail, generation: { generatedAt: null, generatedBy: null, providerName: null, providerVersion: null, runId: null, aiInputsChanged: null, manualStart } };
    expect(analystAssessmentDetailSchema.parse(started)).toEqual(started);
    const generated = { ...analystDetail, generation: { generatedAt: timestamp, generatedBy: { documentId: 'user-2', displayName: 'Bob Doe' }, providerName: 'Configured provider', providerVersion: '1', runId: 'run-1', aiInputsChanged: null, manualStart: null } };
    expect(analystAssessmentDetailSchema.parse(generated)).toEqual(generated);
    expect(analystAssessmentDetailSchema.safeParse({ ...started, generation: { ...started.generation, manualStart: { ...manualStart, reason: 'BY_CHOICE' } } }).success).toBe(false);
    expect(analystAssessmentDetailSchema.safeParse({ ...started, generation: { ...started.generation, manualStart: { ...manualStart, note: 'hidden' } } }).success).toBe(false);
  });

  it('routes only exact assessment, Risk, and ControlImplementation bodies', async () => {
    patch
      .mockResolvedValueOnce(response({ data: assessment }))
      // Phase 18 (D-22 step 6): the risk update also names each override it cleared.
      .mockResolvedValueOnce(response({ data: risk, overridesCleared: [{ stage: 'residual', reason: 'Board-level exposure' }] }))
      .mockResolvedValueOnce(response({ data: implementation }));
    post
      .mockResolvedValueOnce(response({ data: risk }, 201))
      .mockResolvedValueOnce(response({ data: implementation }, 201))
      .mockResolvedValueOnce(response({ data: { ...assessment, assessmentStatus: 'approved', assessmentDate: timestamp, approvalDate: timestamp, approvedBy: analyst } }));
    remove.mockResolvedValueOnce({ response: { status: 204 } });

    await service.updateAssessment('assessment-1', { summary: 'Updated', overallRating: 'High' });
    await service.createRisk('assessment-1', riskInput);
    await service.updateRisk('risk-1', riskInput);
    await service.createControlImplementation('risk-1', controlInput);
    await service.updateControlImplementation('implementation-1', controlInput);
    await expect(service.deleteControlImplementation('implementation-1')).resolves.toEqual({ data: undefined, error: null });
    await service.releaseAssessment('assessment-1', { roundNumber: 2, lastDecisionId: 'decision-9' });

    expect(patch.mock.calls[0]).toEqual(['/v1/risk_assessments/{assessmentId}', { params: { path: { assessmentId: 'assessment-1' } }, body: { summary: 'Updated', overallRating: 'High' } }]);
    expect(post.mock.calls[0]).toEqual(['/v1/risk_assessments/{assessmentId}/risks', { params: { path: { assessmentId: 'assessment-1' } }, body: riskInput }]);
    expect(patch.mock.calls[1]).toEqual(['/v1/risks/{riskId}', { params: { path: { riskId: 'risk-1' } }, body: riskInput }]);
    expect(post.mock.calls[1]).toEqual(['/v1/risks/{riskId}/control_implementations', { params: { path: { riskId: 'risk-1' } }, body: controlInput }]);
    expect(patch.mock.calls[2]).toEqual(['/v1/control_implementations/{implementationId}', { params: { path: { implementationId: 'implementation-1' } }, body: controlInput }]);
    expect(remove).toHaveBeenCalledWith('/v1/control_implementations/{implementationId}', { params: { path: { implementationId: 'implementation-1' } } });
    // Phase 17.1 (D-41, D-42): release and close sends the round and the newest decision the analyst saw.
    expect(post.mock.calls[2]).toEqual(['/v1/risk_assessments/{assessmentId}/release', { params: { path: { assessmentId: 'assessment-1' } }, body: { roundNumber: 2, lastDecisionId: 'decision-9' } }]);
    expect(service).not.toHaveProperty('deleteRisk');
  });

  /* 18-15 (D-14): a single-risk save's bases are one top-level key of the flat body, never a { data, bases } wrapper. */
  it('sends bases beside the fields in one flat risk update body', async () => {
    patch.mockResolvedValueOnce(response({ data: risk, overridesCleared: [] }));
    await service.updateRisk('risk-1', { riskStatement: 'A sharper statement' }, { riskStatement: 'Original statement' });
    const body = (patch.mock.calls.at(-1) as unknown as [string, { body: Record<string, unknown> }])[1].body;
    expect(body).toEqual({ riskStatement: 'A sharper statement', bases: { riskStatement: 'Original statement' } });
    expect(Object.keys(body).sort()).toEqual(['bases', 'riskStatement']);
    expect(body).not.toHaveProperty('data');
  });

  it('parses descendants and bounded reference pickers through their generated paths', async () => {
    get
      .mockResolvedValueOnce(response({ data: [riskListItem] }))
      .mockResolvedValueOnce(response({ data: [implementation] }))
      .mockResolvedValueOnce(response({ data: [{ documentId: 'risk-type-1', name: 'Internet Exposure', description: null, applicableControls: [] }] }))
      .mockResolvedValueOnce(response({ data: [{ documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', description: null }] }))
      .mockResolvedValueOnce(response({ data: [analyst] }));

    await expect(service.listAssessmentRisks('assessment-1')).resolves.toMatchObject({ data: [riskListItem], error: null });
    await expect(service.listControlImplementations('risk-1')).resolves.toMatchObject({ data: [implementation], error: null });
    await expect(service.listRiskTypes()).resolves.toMatchObject({ data: [{ name: 'Internet Exposure' }], error: null });
    await expect(service.listControls()).resolves.toMatchObject({ data: [{ controlNumber: 'AC-1' }], error: null });
    await expect(service.searchActiveUsers('  Alex  ')).resolves.toMatchObject({ data: [analyst], error: null });

    expect(get.mock.calls.at(-1)).toEqual(['/v1/users', { params: { query: { search: 'Alex' } } }]);
    expect(service.parseActiveUserSearch('x'.repeat(300))).toBe('x'.repeat(100));
  });

  it('fails closed on over-populated success payloads and normalizes status/network errors', async () => {
    const unavailable = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 503 } };
    const forbidden = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 403 } };
    normalizeTransportError.mockImplementation((_error: unknown, status?: number) => status === 403 ? forbidden : unavailable);
    get
      .mockResolvedValueOnce(response({ data: [{ ...riskListItem, assessment: { documentId: 'secret' } }] }))
      .mockResolvedValueOnce({ error: { message: 'raw provider detail' }, response: { status: 403 } })
      .mockRejectedValueOnce(new Error('connection string'))
      .mockResolvedValueOnce(response({ data: Array.from({ length: 21 }, (_, index) => ({ documentId: `user-${index}`, displayName: `User ${index}` })) }));

    await expect(service.listAssessmentRisks('assessment-1')).resolves.toEqual(unavailable);
    await expect(service.getAnalystAssessment('assessment-1')).resolves.toEqual(forbidden);
    await expect(service.listAssessmentRequests()).resolves.toEqual(unavailable);
    await expect(service.searchActiveUsers('Alex')).resolves.toEqual(unavailable);
  });

  /*
   * 19-10 (D-14): the analyst detail says whether the assessment is released, decided by Strapi's one record-read check.
   * Only server-only code parses the flag (assessment-server-schema.ts), so the client-loaded assessment-schema.ts gains
   * no runtime code and the route budgets keep their headroom.
   */
  it('parses the analyst detail’s released flag in server-only code and refuses a detail without it', async () => {
    const unavailable = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 503 } };
    normalizeTransportError.mockImplementation(() => unavailable);
    get
      .mockResolvedValueOnce(response({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, released: true } }))
      .mockResolvedValueOnce(response({ data: analystDetail }))
      .mockResolvedValueOnce(response({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, released: 'yes' } }));

    await expect(service.getAnalystAssessment('assessment-1')).resolves.toEqual({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, released: true }, error: null });
    await expect(service.getAnalystAssessment('assessment-1')).resolves.toEqual(unavailable);
    await expect(service.getAnalystAssessment('assessment-1')).resolves.toEqual(unavailable);

    expect(analystAssessmentReadSchema.parse({ ...analystDetail, ...responseStage, ...analystReadFacts, released: false })).toEqual({ ...analystDetail, ...responseStage, ...analystReadFacts, released: false });
    expect(analystAssessmentReadSchema.safeParse(analystDetail).success).toBe(false);
    // The released page's parse still accepts both actors' details, and drops the flag from the view.
    const releasedFacts = { assessmentStatus: 'approved' as const, assessmentDate: timestamp, approvalDate: timestamp, approvedBy: analyst };
    const analystView = releasedAssessmentDetailForActorSchema.parse({ ...analystDetail, ...responseStage, ...analystReadFacts, ...releasedFacts, released: true });
    expect(analystView).toMatchObject({ actor: 'analyst', assessmentNumber: 'ASM-0001' });
    expect(Object.prototype.hasOwnProperty.call(analystView, 'released')).toBe(false);
    expect(releasedAssessmentDetailForActorSchema.safeParse({ ...analystDetail, ...releasedFacts }).success).toBe(false);
    expect(releasedAssessmentDetailForActorSchema.safeParse({ ...releasedParticipantDetail, aiAssisted: false }).success).toBe(true);

    /*
     * FE4-02 (19-UI-SPEC §4.4): an analyst's read of an assessment that is not released is the released read's missing
     * record, as Strapi answers a Requestor: a 404, never a contract mismatch, so both released routes render the
     * in-shell not-found and log nothing.
     */
    get.mockReset();
    get
      .mockResolvedValueOnce(response({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, released: false } }))
      .mockResolvedValueOnce(response({ data: { ...analystDetail, ...responseStage, ...analystReadFacts, ...releasedFacts, released: false } }));
    for (let read = 0; read < 2; read += 1) {
      const unreleased = await service.getParticipantAssessment('assessment-1');
      expect(unreleased).toMatchObject({ data: null, error: { status: 404 } });
      expect(unreleased.error).not.toHaveProperty('kind');
      expect(unreleased.error).not.toHaveProperty('operation');
    }

    const schemaSource = readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-schema.ts'), 'utf8');
    expect(schemaSource).not.toMatch(/released: z\.boolean\(\)/);
    expect(schemaSource).not.toMatch(/releasedAssessmentDetailForActorSchema =/);
    const serverSource = readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-server-schema.ts'), 'utf8');
    expect(serverSource.startsWith("import 'server-only';")).toBe(true);
  });

  /*
   * Phase 17 (17-09; D-06, D-10, D-13, D-37): the analyst detail carries the response stage, parsed closed in server-only
   * code beside the released flag, so the client-loaded assessment-schema.ts gains no runtime code (ruling 9's budgets).
   */
  /*
   * Phase 17.2 (17.2-07; D-08, D-16, D-19; 17.2-PLAN-CHECK ruling 16; 06.9 lesson): the analyst detail's contest counts,
   * the viewer's answer permission and, for an analyst who takes part, the participant's acts; null for one who takes none.
   */
  it('parses the analyst detail’s contest counts, answer permission and acts, null or the participant’s, and refuses an unknown key inside them', () => {
    const read = { ...analystDetail, ...responseStage, ...analystReadFacts, released: false };
    expect(analystAssessmentReadSchema.parse(read)).toEqual(read);
    const counted = { contestPoints: { counts: { open: 1, answered: 0, closed: 0 }, byTarget: [{ key: 'risk:risk-1:treatmentPlan', open: 1, answered: 0, closed: 0 }], byRisk: [{ riskId: 'risk-1', open: 1, answered: 0, closed: 0 }] } };
    const named = {
      ...read, ...counted,
      viewerContestAnswer: { allowed: false, reason: 'ACTOR_IS_RISK_OWNER' as const },
      viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT' as const, ownOpenPointCount: 0 } },
    };
    expect(analystAssessmentReadSchema.parse(named)).toEqual(named);
    expect(analystAssessmentReadSchema.safeParse({ ...read, viewerContestAnswer: { allowed: false, reason: 'OWN_REQUEST' } }).success).toBe(true);
    /* 17.2-13 (ruling 31): beside the acts, the participant's raise vocabulary; null for an analyst who takes no part. */
    expect(read.contestTargetVocabulary).toBeNull();
    const withVocabulary = { ...named, contestTargetVocabulary };
    expect(analystAssessmentReadSchema.parse(withVocabulary)).toEqual(withVocabulary);
    expect(analystAssessmentReadSchema.safeParse({ ...withVocabulary, contestTargetVocabulary: { ...contestTargetVocabulary, treatmentStatus: [] } }).success, 'VOCABULARY_EXTRA').toBe(false);
    {
      const { contestTargetVocabulary: _missing, ...without } = withVocabulary;
      expect(analystAssessmentReadSchema.safeParse(without).success, 'MISSING_contestTargetVocabulary').toBe(false);
    }
    for (const field of ['contestPoints', 'viewerContestAnswer', 'viewerContestActs'] as const) {
      const { [field]: _missing, ...without } = named;
      expect(analystAssessmentReadSchema.safeParse(without).success, `MISSING_${field}`).toBe(false);
    }
    const refused: Array<[string, Record<string, unknown>]> = [
      ['ACTS_EXTRA', { viewerContestActs: { ...named.viewerContestActs, answer: { allowed: true } } }],
      ['RAISE_EXTRA', { viewerContestActs: { ...named.viewerContestActs, raise: { allowed: true, until: timestamp } } }],
      ['ANSWER_EXTRA', { viewerContestAnswer: { allowed: true, outcomes: ['kept'] } }],
      ['ANSWER_UNKNOWN_REASON', { viewerContestAnswer: { allowed: false, reason: 'NOT_ASSIGNED_ANALYST' } }],
      ['COUNTS_EXTRA', { contestPoints: { ...counted.contestPoints, counts: { open: 1, answered: 0, closed: 0, reopened: 0 } } }],
    ];
    for (const [label, change] of refused) expect(analystAssessmentReadSchema.safeParse({ ...named, ...change }).success, label).toBe(false);
  });

  /*
   * Phase 17.2 (17.2-07; D-14; 17.1 D-35): a decision row's comparison, which the acceptance read serves on each of its
   * rows, and a viewer act's standsFromRound, parsed by the one decision row and viewer act parsers.
   */
  it('parses a decision row’s comparison and a viewer act’s standsFromRound, closed', () => {
    const comparison = {
      fields: [{ key: 'treatmentPlan', state: 'changed' as const, before: 'Accept within appetite.', after: 'Payroll Operations implements the signing.' }],
      controlImplementations: [],
      nothingChanged: false,
    };
    expect(riskDecisionViewSchema.parse({ ...decisionRow, comparison })).toEqual({ ...decisionRow, comparison });
    expect(riskDecisionViewSchema.parse({ ...decisionRow, comparison: null })).toEqual({ ...decisionRow, comparison: null });
    expect(riskDecisionViewSchema.parse(decisionRow)).toEqual(decisionRow);
    expect(riskDecisionViewSchema.safeParse({ ...decisionRow, comparison: { ...comparison, fingerprint: 'x' } }).success).toBe(false);
    expect(riskDecisionViewSchema.safeParse({ ...decisionRow, snapshot: {} }).success).toBe(false);
    expect(viewerDecisionActSchema.parse({ ...decideAct, standsFromRound: 1 })).toEqual({ ...decideAct, standsFromRound: 1 });
    expect(viewerDecisionActSchema.safeParse({ ...decideAct, standsFromRound: 0 }).success).toBe(false);
    const { standsFromRound: _missing, ...withoutStands } = decideAct;
    expect(viewerDecisionActSchema.safeParse(withoutStands).success).toBe(false);
  });

  it('parses the analyst detail’s response stage in server-only code and refuses an unknown part, stage, key or a missing field', () => {
    const read = { ...analystDetail, ...responseStage, ...analystReadFacts, released: false, ...responseStage };
    expect(analystAssessmentReadSchema.parse(read)).toEqual(read);
    const closedRound = { ...roundOne, closedAt: timestamp, closedBy: analyst, submittedCount: 1 };
    const between = { ...read, stage: 'with-security-analyst' as const, responseRounds: { current: null, latest: closedRound, earlier: [], undecidedCount: 2 } };
    expect(analystAssessmentReadSchema.safeParse(between).success).toBe(true);
    for (const field of ['stage', 'participants', 'responseRounds', 'releaseForResponseReadiness', 'releaseForResponse', 'viewerParticipation'] as const) {
      const { [field]: _missing, ...without } = read;
      expect(analystAssessmentReadSchema.safeParse(without).success, `MISSING_${field}`).toBe(false);
    }
    // Phase 17.1 (D-18, D-47; 17.1-08): the executive approver part and the stage awaiting acceptance parse.
    expect(analystAssessmentReadSchema.safeParse({ ...read, stage: 'awaiting-acceptance', participants: [{ ...responseStage.participants[0], parts: ['requestor', 'risk-owner', 'executive-approver'] }] }).success).toBe(true);
    const refused: Array<[string, Record<string, unknown>]> = [
      ['UNKNOWN_STAGE', { stage: 'not-a-stage' }],
      ['UNKNOWN_PART', { participants: [{ ...responseStage.participants[0], parts: ['contest-owner'] }] }],
      ['UNKNOWN_STATUS', { participants: [{ ...responseStage.participants[0], responseStatus: 'lapsed' }] }],
      ['UNKNOWN_KEY', { releaseForResponseReadiness: { ...responseStage.releaseForResponseReadiness, requirements: [{ key: 'riskOwner', label: 'Risk owner', state: 'met', destination: 'risk-risk-1' }] } }],
      ['EXTRA_ROUND_FIELD', { responseRounds: { ...responseStage.responseRounds, current: { ...roundOne, outcome: 'closed' } } }],
      ['LONG_MESSAGE', { responseRounds: { ...responseStage.responseRounds, current: { ...roundOne, message: 'x'.repeat(2001) } } }],
      ['EXTRA_VIEWER_FIELD', { viewerParticipation: { ...responseStage.viewerParticipation, canRelease: true } }],
    ];
    for (const [label, change] of refused) expect(analystAssessmentReadSchema.safeParse({ ...read, ...change }).success, label).toBe(false);
    const schemaSource = readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-schema.ts'), 'utf8');
    expect(schemaSource).not.toMatch(/viewerParticipation: z\./);
    expect(schemaSource).not.toMatch(/releaseForResponseReadiness: z\./);
  });

  /*
   * Phase 17.1 (17.1-09; D-08, D-09, D-40, D-48; 06.9 lesson): the analyst detail's review, submission readiness, round,
   * allowed actions and each risk's decision facts, parsed closed in server-only code (ruling 9's budgets).
   */
  it('parses the analyst detail’s review, readiness, round, actions and risk decision facts closed, and refuses an unknown key or value', () => {
    const round = { number: 1, openedAt: timestamp, openedBy: analyst, message: 'Please decide.', closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
    const acceptance = {
      review: {
        state: 'withdrawn' as const, reviewedAt: timestamp, reviewedBy: analyst,
        withdrawal: { at: timestamp, by: analyst, edit: { target: 'risk' as const, riskId: 'risk-1', riskNumber: 'RSK-0001', kind: 'fields' as const } },
        changed: { assessmentChanged: false, changedRiskNumbers: ['RSK-0001'], addedRiskNumbers: [], withdrawnRiskNumbers: [] },
        peerApproval: { state: 'not-required' as const, required: false, reason: { threshold: 'critical' as const, riskNumbers: [] }, approver: null, requestedAt: null, approvedAt: null, approvedBy: null },
      },
      submissionReadiness: { ready: false, requirements: [{ scope: 'assessment' as const, key: 'reviewCurrent', label: 'Marked reviewed', state: 'outstanding' as const, destination: 'review-and-submit' }] },
      acceptanceRound: { current: round, latest: round, progress: { decided: 1, total: 3 }, waitingOn: [{ person: analyst, toDecide: 1, toApprove: 0 }], lastDecisionId: 'decision-1' },
      actions: [
        { action: 'mark-reviewed' as const, allowed: true, reason: null },
        { action: 'submit' as const, allowed: false, reason: 'SUBMISSION_NOT_READY' as const },
      ],
      contestPoints: analystAcceptanceFacts.contestPoints,
      viewerContestAnswer: analystAcceptanceFacts.viewerContestAnswer,
      viewerContestActs: null,
      contestTargetVocabulary: null,
      riskTableMode: analystAcceptanceFacts.riskTableMode,
      riskScale: publishedRiskScaleFixture,
      executiveApproverRatings: analystAcceptanceFacts.executiveApproverRatings,
      risks: analystDetail.risks.map((risk) => ({
        ...risk, executiveApprover: null, acceptanceState: 'decided' as const, authority: participantRiskItem.authority, decisions: [decisionRow],
        decisionOutlook: { stands: false, decidedBy: analyst, roundNumber: 1 }, viewerActs: [],
        inherentRatingOverrideReason: null, residualRatingOverrideReason: null, controlImplementations: [],
      })),
    };
    const read = { ...analystDetail, ...responseStage, released: false, ...acceptance };
    expect(analystAssessmentReadSchema.parse(read)).toEqual(read);
    for (const field of ['review', 'submissionReadiness', 'acceptanceRound', 'actions'] as const) {
      const { [field]: _missing, ...without } = read;
      expect(analystAssessmentReadSchema.safeParse(without).success, `MISSING_${field}`).toBe(false);
    }
    const [risk] = acceptance.risks;
    const refused: Array<[string, Record<string, unknown>]> = [
      ['UNKNOWN_ACTION', { actions: [{ action: 'release', allowed: true, reason: null }] }],
      ['UNKNOWN_REASON', { actions: [{ action: 'submit', allowed: false, reason: 'NOT_READY' }] }],
      ['REVIEW_EXTRA', { review: { ...acceptance.review, reviewLog: [] } }],
      ['UNKNOWN_EDIT', { review: { ...acceptance.review, withdrawal: { ...acceptance.review.withdrawal, edit: { target: 'risk', riskId: 'risk-1', riskNumber: 'RSK-0001', kind: 'renamed' } } } }],
      ['ROUND_EXTRA', { acceptanceRound: { ...acceptance.acceptanceRound, roundNumber: 1 } }],
      ['RISK_WITHOUT_OUTLOOK', { risks: [{ ...risk, decisionOutlook: undefined }] }],
      ['OUTLOOK_EXTRA', { risks: [{ ...risk, decisionOutlook: { ...risk.decisionOutlook, fingerprint: 'sha256:0' } }] }],
      ['ROW_SNAPSHOT', { risks: [{ ...risk, decisions: [{ ...decisionRow, snapshot: {} }] }] }],
    ];
    for (const [label, change] of refused) expect(analystAssessmentReadSchema.safeParse({ ...read, ...change }).success, label).toBe(false);
    const schemaSource = readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-schema.ts'), 'utf8');
    expect(schemaSource).not.toMatch(/decisionOutlook: z\./);
    expect(schemaSource).not.toMatch(/submissionReadiness: z\./);
  });
});

describe('the picker Risk Type list carries bounded applicable controls (D-31, D-02)', () => {
  const riskRegisterRiskTypes = riskPickerContractParsers.find(({ label }) => label === 'listRiskRegisterRiskTypes')!.parser;
  const applicableControl = (overrides: Record<string, unknown> = {}) => ({
    documentId: 'control-app-11',
    controlNumber: 'APP-11',
    name: 'APP-11 — Security of personal information',
    framework: 'Privacy Act 1988 — Australian Privacy Principles and Notifiable Data Breaches scheme',
    ...overrides,
  });
  const riskType = (applicableControls: unknown) => ({ documentId: 'risk-type-1', name: 'Internet Exposure', description: null, applicableControls });
  const parsers = [
    ['the assessment editor picker (riskTypeSchema)', (value: unknown) => riskTypeSchema.safeParse(value).success],
    ['the Risk Register picker (listRiskRegisterRiskTypes)', (value: unknown) => riskRegisterRiskTypes.safeParse({ data: [value] }).success],
  ] as const;

  it.each(parsers)('%s accepts strings of 1 and 255 characters and a list of 1,000', (_label, accepts) => {
    for (const field of ['documentId', 'controlNumber', 'name', 'framework']) {
      expect(accepts(riskType([applicableControl({ [field]: 'x' })])), `${field} of 1 character`).toBe(true);
      expect(accepts(riskType([applicableControl({ [field]: 'x'.repeat(255) })])), `${field} of 255 characters`).toBe(true);
    }
    expect(accepts(riskType(Array.from({ length: 1_000 }, (_, index) => applicableControl({ documentId: `control-${index}` }))))).toBe(true);
    expect(accepts(riskType([]))).toBe(true);
  });

  it.each(parsers)('%s rejects a 256-character name, an empty field and a list of 1,001', (_label, accepts) => {
    expect(accepts(riskType([applicableControl({ name: 'x'.repeat(256) })]))).toBe(false);
    expect(accepts(riskType([applicableControl({ framework: '' })]))).toBe(false);
    expect(accepts(riskType(Array.from({ length: 1_001 }, (_, index) => applicableControl({ documentId: `control-${index}` }))))).toBe(false);
  });

  it.each(parsers)('%s requires the list and closes each control to its four fields', (_label, accepts) => {
    expect(accepts({ documentId: 'risk-type-1', name: 'Internet Exposure', description: null })).toBe(false);
    expect(accepts(riskType([applicableControl({ description: 'Not part of the summary' })]))).toBe(false);
    const { framework: _framework, ...withoutFramework } = applicableControl();
    expect(accepts(riskType([withoutFramework]))).toBe(false);
  });
});

/*
 * D-02 item 2: both assessment lists take the overall rating and the released date range from the URL and send them
 * to Strapi exactly as given, and leave each out when absent. A hand-edited URL never reaches Strapi malformed.
 */
describe('countReviewQueue: the sidebar’s one-row queue count (D-11)', () => {
  const response = (data: unknown) => ({ data, response: { status: 200 } });
  const viewer = { documentId: 'bob-id', displayName: 'Bob Doe' };
  const queueItem = { documentId: 'request-1', requestNumber: 'REQ-0001', title: 'Review me', requestStatus: 'submitted', submittedDate: timestamp, requestorName: 'Jane Doe', assessmentType: 'Project', businessCriticality: 'High', dueDate: '2026-10-30', daysSinceSubmission: 1, assignee: null, pickUp: 'allowed', unreadNotes: 0, inStage: null };

  it('reads one row of the Requires attention queue and returns the queue’s total', async () => {
    get.mockResolvedValueOnce(response({ data: [queueItem], meta: { pagination: { page: 1, pageSize: 1, pageCount: 9, total: 9 }, viewer } }));

    await expect(service.countReviewQueue('requires-attention')).resolves.toEqual({ data: 9, error: null });

    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0]).toEqual(['/v1/assessment_requests', {
      params: { query: { 'filters[queue]': 'requires-attention', 'pagination[page]': 1, 'pagination[pageSize]': 1 } },
    }]);
  });

  it('counts an empty queue as zero', async () => {
    get.mockResolvedValueOnce(response({ data: [], meta: { pagination: { page: 1, pageSize: 1, pageCount: 0, total: 0 }, viewer } }));

    await expect(service.countReviewQueue('requires-attention')).resolves.toEqual({ data: 0, error: null });
  });

  /* D-13 (13-12): each item names its holder, whether the viewer may pick it up and the viewer's new notes; the read names its viewer. */
  it('parses the queue item’s assignee, pick-up and new-note fields and the viewer the read names', async () => {
    const held = { ...queueItem, documentId: 'request-2', assignee: { documentId: 'sam-id', displayName: 'Sam Analyst' }, pickUp: 'not-offered', unreadNotes: 2 };
    const own = { ...queueItem, documentId: 'request-3', pickUp: 'own-request' };
    get.mockResolvedValueOnce(response({ data: [queueItem, held, own], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 3 }, viewer } }));

    const result = await service.listAssessmentRequests({ q: '', queue: 'requires-attention', sort: 'submittedDate:desc', page: 1, pageSize: 25 });
    expect(result.error).toBeNull();
    expect(result.data?.viewer).toEqual(viewer);
    expect(result.data?.records.map((record) => [record.assignee, record.pickUp, record.unreadNotes])).toEqual([
      [null, 'allowed', 0],
      [{ documentId: 'sam-id', displayName: 'Sam Analyst' }, 'not-offered', 2],
      [null, 'own-request', 0],
    ]);
  });

  it('refuses an item whose pick-up state or new-note count the contract does not allow, or a holder with an email', async () => {
    const unavailable = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } };
    normalizeTransportError.mockReturnValue(unavailable);
    for (const item of [
      { ...queueItem, pickUp: 'claimed' },
      { ...queueItem, unreadNotes: -1 },
      { ...queueItem, unreadNotes: 1.5 },
      { ...queueItem, assignee: { documentId: 'sam-id', displayName: 'Sam Analyst', email: 'sam@example.test' } },
    ]) {
      get.mockResolvedValueOnce(response({ data: [item], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, viewer } }));
      const result = await service.listAssessmentRequests({ q: '', queue: 'requires-attention', sort: 'submittedDate:desc', page: 1, pageSize: 25 });
      expect(result, JSON.stringify(item)).toEqual(unavailable);
    }
  });

  /* D-14 (13-13's counts): a count of one person's requests, or of those nobody has picked up, is one more filter. */
  it('counts with the assignee filter when asked, and sends nothing else new', async () => {
    get.mockResolvedValueOnce(response({ data: [], meta: { pagination: { page: 1, pageSize: 1, pageCount: 3, total: 3 }, viewer } }));
    await expect(service.countReviewQueue('requires-attention', { assignee: 'unassigned' })).resolves.toEqual({ data: 3, error: null });
    expect(get.mock.calls[0]).toEqual(['/v1/assessment_requests', {
      params: { query: { 'filters[queue]': 'requires-attention', 'filters[assignee]': 'unassigned', 'pagination[page]': 1, 'pagination[pageSize]': 1 } },
    }]);
  });

  it('sends the queue, assignee and notes filters of the Requests page, and reads them from its URL', async () => {
    const query = service.parseAssessmentRequestReviewQuery({ queue: 'open', assignee: 'me', notes: 'unread', q: 'vendor' });
    expect(query).toEqual({ q: 'vendor', queue: 'open', assignee: 'me', notes: 'unread', sort: 'submittedDate:desc', page: 1, pageSize: 25 });
    // A hand-edited URL falls back to no filter rather than reaching Strapi malformed.
    expect(service.parseAssessmentRequestReviewQuery({ assignee: 'second-analyst', notes: 'read' })).toEqual({ q: '', queue: 'requires-attention', sort: 'submittedDate:desc', page: 1, pageSize: 25 });

    get.mockResolvedValueOnce(response({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, viewer } }));
    await service.listAssessmentRequests(query);
    expect(get.mock.calls[0]).toEqual(['/v1/assessment_requests', {
      params: { query: { 'filters[q]': 'vendor', 'filters[queue]': 'open', 'filters[assignee]': 'me', 'filters[notes]': 'unread', sort: 'submittedDate:desc', 'pagination[page]': 1, 'pagination[pageSize]': 25 } },
    }]);
  });

  /* 21-07 (D-12; ruling 12): the queue's Stage and Time in stage filters and its In stage sort, from the URL to Strapi. */
  it('reads the stage, time in stage and In stage sort from the URL and sends them on the list and its export (21-07)', async () => {
    const query = service.parseAssessmentRequestReviewQuery({ queue: 'open', stage: 'rework', ageBand: 'over-10', sort: 'inStage:desc' });
    expect(query).toEqual({ q: '', queue: 'open', stage: 'rework', ageBand: 'over-10', sort: 'inStage:desc', page: 1, pageSize: 25 });
    expect(service.parseAssessmentRequestReviewQuery({ sort: 'inStage:asc' }).sort).toBe('inStage:asc');
    // A stage that is not open, an unknown band or a list falls back to no filter rather than reaching Strapi malformed.
    const unfiltered = { q: '', queue: 'requires-attention', sort: 'submittedDate:desc', page: 1, pageSize: 25 };
    expect(service.parseAssessmentRequestReviewQuery({ stage: 'released', ageBand: '11' })).toEqual(unfiltered);
    expect(service.parseAssessmentRequestReviewQuery({ stage: 'returned-to-draft', ageBand: 'Over 10' })).toEqual(unfiltered);
    expect(service.parseAssessmentRequestReviewQuery({ stage: 'Rework', ageBand: 'over-10 ' })).toEqual(unfiltered);

    get.mockResolvedValueOnce(response({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, viewer } }));
    await service.listAssessmentRequests(query);
    expect(get.mock.calls[0]).toEqual(['/v1/assessment_requests', {
      params: { query: { 'filters[queue]': 'open', 'filters[stage]': 'rework', 'filters[ageBand]': 'over-10', sort: 'inStage:desc', 'pagination[page]': 1, 'pagination[pageSize]': 25 } },
    }]);

    get.mockResolvedValueOnce({ data: new ArrayBuffer(0), response: new Response(null, { status: 500 }) });
    normalizeTransportError.mockReturnValue({ data: null, error: { message: 'unavailable' } });
    await service.exportReviewRequests({ query: { q: '', queue: 'open', stage: 'rework', ageBand: 'over-10', sort: 'inStage:desc' }, format: 'csv' });
    expect(get.mock.calls[1][0]).toBe('/v1/assessment_requests/export');
    expect(get.mock.calls[1][1].params.query).toMatchObject({ 'filters[queue]': 'open', 'filters[stage]': 'rework', 'filters[ageBand]': 'over-10', sort: 'inStage:desc', format: 'csv' });
  });

  it('parses each row’s time in its current stage, null when not recorded, and refuses an unknown stage (21-07)', async () => {
    const inStage = { stage: 'rework', enteredAt: timestamp, workingDays: 12, calendarDays: 16 };
    get.mockResolvedValueOnce(response({ data: [{ ...queueItem, inStage }, { ...queueItem, documentId: 'request-2' }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 2 }, viewer } }));
    const result = await service.listAssessmentRequests({ q: '', queue: 'open', sort: 'inStage:desc', page: 1, pageSize: 25 });
    expect(result.error).toBeNull();
    expect(result.data?.records.map((record) => record.inStage)).toEqual([inStage, null]);

    const unavailable = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } };
    normalizeTransportError.mockReturnValue(unavailable);
    for (const malformed of [
      { ...inStage, stage: 'released-ish' },
      { ...inStage, workingDays: -1 },
      { ...inStage, calendarDays: 1.5 },
      { ...inStage, extra: true },
      'rework',
    ]) {
      get.mockResolvedValueOnce(response({ data: [{ ...queueItem, inStage: malformed }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, viewer } }));
      const refused = await service.listAssessmentRequests({ q: '', queue: 'open', sort: 'inStage:desc', page: 1, pageSize: 25 });
      expect(refused, JSON.stringify(malformed)).toEqual(unavailable);
    }
    const { inStage: _missing, ...withoutInStage } = queueItem;
    get.mockResolvedValueOnce(response({ data: [withoutInStage], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, viewer } }));
    await expect(service.listAssessmentRequests({ q: '', queue: 'open', sort: 'inStage:desc', page: 1, pageSize: 25 })).resolves.toEqual(unavailable);
  });

  it('passes a refusal on as the transport’s error, never a count', async () => {
    const forbidden = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 403 } };
    normalizeTransportError.mockReturnValue(forbidden);
    get.mockResolvedValueOnce({ error: { message: 'Forbidden' }, response: { status: 403 } });

    await expect(service.countReviewQueue('requires-attention')).resolves.toEqual(forbidden);
  });
});

describe('the assessment list filters', () => {
  const empty = { data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } };
  const response = (data: unknown) => ({ data, response: { status: 200 } });
  const base = { q: '', sort: 'generatedDate:desc' as const, page: 1, pageSize: 25 as const };

  it('sends the overall rating and the released date range exactly as given on both lists', async () => {
    get.mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response(empty));

    await service.listAnalystAssessments({ ...base, overallRating: 'High', approvedFrom: '2026-09-01', approvedTo: '2026-09-30' });
    await service.listMyReleasedAssessments({ ...base, q: 'payroll', overallRating: 'Critical' });

    expect(get.mock.calls[0]).toEqual(['/v1/risk_assessments', {
      params: { query: { sort: 'generatedDate:desc', page: 1, pageSize: 25, overallRating: 'High', approvedFrom: '2026-09-01', approvedTo: '2026-09-30' } },
    }]);
    expect(get.mock.calls[1]).toEqual(['/v1/my_risk_assessments', {
      params: { query: { sort: 'generatedDate:desc', page: 1, pageSize: 25, q: 'payroll', overallRating: 'Critical', 'filters[stage]': 'released' } },
    }]);
  });

  it('leaves out each filter that is absent', async () => {
    get.mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response(empty));

    await service.listAnalystAssessments(base);
    await service.listMyReleasedAssessments({ ...base, approvedTo: '2026-09-30' });

    expect(Object.keys(get.mock.calls[0][1].params.query).sort()).toEqual(['page', 'pageSize', 'sort']);
    expect(Object.keys(get.mock.calls[1][1].params.query).sort()).toEqual(['approvedTo', 'filters[stage]', 'page', 'pageSize', 'sort']);
  });

  it('reads the overall rating and the released date range from the URL', () => {
    expect(service.parseAssessmentCollectionQuery({ overallRating: 'High', approvedFrom: '2026-09-01', approvedTo: '2026-09-30' })).toEqual({
      ...base, overallRating: 'High', approvedFrom: '2026-09-01', approvedTo: '2026-09-30',
    });
    expect(service.parseAssessmentCollectionQuery({ overallRating: ['Low', 'High'], approvedFrom: '2026-09-30', approvedTo: '2026-09-30' })).toEqual({
      ...base, overallRating: 'Low', approvedFrom: '2026-09-30', approvedTo: '2026-09-30',
    });
  });

  it('drops a rating off the ladder, a malformed or impossible date, and an inverted range from the URL', () => {
    for (const overallRating of ['Extreme', 'high', '']) {
      expect(service.parseAssessmentCollectionQuery({ overallRating }), overallRating).toEqual(base);
    }
    for (const date of ['2026-02-30', '2026-9-1', '20260930', '2026-09-30T00:00:00Z', '']) {
      expect(service.parseAssessmentCollectionQuery({ approvedFrom: date, approvedTo: date }), date).toEqual(base);
    }
    expect(service.parseAssessmentCollectionQuery({ approvedFrom: '2026-09-21', approvedTo: '2026-09-20' })).toEqual(base);
  });
});

/*
 * Plan 17-08 (D-06, D-28; RD-B1, RD-W4, RB-W1): My risk assessments' own item carries the stage, the viewer's parts, owned
 * Risks, the round and whether a response is awaited; the analyst list item carries the stage. The full My parser holds
 * only the contract's bounds; listMyReleasedAssessments stays released-only by its stage filter and its own refinement.
 */
describe('the My risk assessments item and the stage on both lists', () => {
  const response = (data: unknown) => ({ data, response: { status: 200 } });
  const page = (data: readonly unknown[]) => ({ data, meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: data.length } } });
  const listed = {
    documentId: 'assessment-1',
    assessmentNumber: 'ASM-0001',
    assessmentStatus: 'in-review',
    summary: null,
    overallRating: null,
    generatedDate: null,
    generatedBy: null,
    approvalDate: null,
    requestTitle: 'Payroll access review',
    riskCount: 2,
    highestResidualRating: null,
    stage: 'released-for-response',
  } as const;
  const mine = {
    ...listed,
    parts: ['risk-owner'],
    ownRiskCount: 1,
    roundNumber: 1,
    awaitingYourResponse: true,
    roundOpenedAt: timestamp,
    yourResponseDraft: true,
    pendingDecideCount: 0,
    pendingApproveCount: 0,
    // Phase 17.2 (17.2-07; D-16): the assessment's open points and the viewer's own answered ones.
    openContestPointCount: 1,
    viewerAnsweredPointCount: 0,
  };
  const released = {
    ...mine,
    assessmentStatus: 'approved',
    approvalDate: timestamp,
    stage: 'released',
    parts: ['requestor'],
    ownRiskCount: 0,
    roundNumber: null,
    awaitingYourResponse: false,
    roundOpenedAt: null,
    yourResponseDraft: false,
  };

  /*
   * Phase 17.2 (17.2-07; D-16; 17.2-PLAN-CHECK ruling 7; 17.2-01's participant-read amendment): the point counts, required,
   * and ruling 7's open round, re-decide count and approver risk count, each optional, served for 17.2-14's Home.
   */
  it('parses the item’s contest point counts and ruling 7’s three optional fields, and an item without the three', () => {
    const ruling7 = { ...mine, acceptanceRound: { number: 2, submittedAt: timestamp }, pendingRedecideCount: 1, executiveApproverRiskCount: 3 };
    expect(myRiskAssessmentListResponseSchema.parse(page([ruling7, mine]))).toEqual(page([ruling7, mine]));
    expect(myRiskAssessmentListResponseSchema.safeParse(page([{ ...ruling7, acceptanceRound: null }])).success).toBe(true);
    for (const key of ['openContestPointCount', 'viewerAnsweredPointCount'] as const) {
      const { [key]: _omitted, ...without } = mine;
      expect(myRiskAssessmentListResponseSchema.safeParse(page([without])).success, key).toBe(false);
    }
    for (const invalid of [
      { ...ruling7, openContestPointCount: -1 },
      { ...ruling7, pendingRedecideCount: -1 },
      { ...ruling7, executiveApproverRiskCount: 1.5 },
      { ...ruling7, acceptanceRound: { number: 0, submittedAt: timestamp } },
      { ...ruling7, acceptanceRound: { number: 1, submittedAt: timestamp, openedBy: 'bob' } },
    ]) expect(myRiskAssessmentListResponseSchema.safeParse(page([invalid])).success, JSON.stringify(invalid)).toBe(false);
  });

  it('parses every participation with its stage, parts and round pair, and refuses an unknown stage, part or round value', () => {
    expect(myRiskAssessmentListResponseSchema.parse(page([mine, released]))).toEqual(page([mine, released]));
    expect(myRiskAssessmentListResponseSchema.parse(page([{ ...mine, parts: ['requestor', 'risk-owner'], awaitingYourResponse: false, yourResponseDraft: false }])).data[0]?.parts).toEqual(['requestor', 'risk-owner']);
    // Phase 17.1 (D-18, D-47; 17.1-08): a Requestor who owns one risk and approves another reads three parts.
    expect(myRiskAssessmentListResponseSchema.parse(page([{ ...mine, stage: 'awaiting-acceptance', parts: ['requestor', 'risk-owner', 'executive-approver'] }])).data[0]?.parts).toEqual(['requestor', 'risk-owner', 'executive-approver']);
    for (const invalid of [
      { ...mine, stage: 'not-a-stage' },
      { ...mine, parts: ['contest-owner'] },
      { ...mine, parts: ['requestor', 'risk-owner', 'executive-approver', 'requestor'] },
      { ...mine, parts: [] },
      { ...mine, roundOpenedAt: 'yesterday' },
      { ...mine, yourResponseDraft: 'yes' },
      { ...mine, awaitingYourResponse: null },
      { ...mine, ownRiskCount: -1 },
      { ...mine, roundNumber: 0 },
      { ...mine, requestTitle: '' },
      { ...mine, createdBy: 'forged' },
    ]) {
      expect(myRiskAssessmentListResponseSchema.safeParse(page([invalid])).success, JSON.stringify(invalid)).toBe(false);
    }
    for (const key of ['stage', 'parts', 'ownRiskCount', 'roundNumber', 'awaitingYourResponse', 'roundOpenedAt', 'yourResponseDraft', 'pendingDecideCount', 'pendingApproveCount'] as const) {
      const { [key]: _omitted, ...without } = mine;
      expect(myRiskAssessmentListResponseSchema.safeParse(page([without])).success, key).toBe(false);
    }
  });

  it('holds only the contract’s bounds: the unbounded strings parse empty or very long', () => {
    const long = 'x'.repeat(70_000);
    for (const value of ['', ' ', long]) {
      const item = { ...mine, documentId: value, assessmentNumber: value, summary: value, generatedBy: { documentId: value, displayName: value } };
      expect(myRiskAssessmentListResponseSchema.parse(page([item])).data[0]).toEqual(item);
    }
  });

  it('carries the stage on the analyst list item and refuses an item without one', () => {
    const analystItem = { ...listed, readyToReleaseAndClose: false, openContestPointCount: 0 };
    expect(assessmentSummarySchema.parse({ ...analystItem, stage: 'not-shared' })).toEqual({ ...analystItem, stage: 'not-shared' });
    const { stage: _stage, ...withoutStage } = analystItem;
    expect(assessmentSummarySchema.safeParse(withoutStage).success).toBe(false);
    expect(assessmentSummarySchema.safeParse({ ...analystItem, stage: 'bogus' }).success).toBe(false);
    // Phase 17.1 (UI-D14): the caption fact is required on the analyst item.
    expect(assessmentSummarySchema.parse({ ...analystItem, stage: 'awaiting-acceptance', readyToReleaseAndClose: true }).readyToReleaseAndClose).toBe(true);
    expect(assessmentSummarySchema.safeParse(listed).success).toBe(false);
  });

  it('reads released assessments only, by the stage filter, and still refuses an unreleased item', async () => {
    get.mockResolvedValueOnce(response(page([released]))).mockResolvedValueOnce(response(page([mine])));

    await expect(service.listMyReleasedAssessments()).resolves.toEqual({ data: [released], error: null });
    expect(get.mock.calls[0]?.[1]).toEqual({ params: { query: { sort: 'generatedDate:desc', page: 1, pageSize: 25, 'filters[stage]': 'released' } } });

    // A payload the parser refuses is the transport's error, never data.
    normalizeTransportError.mockReturnValue({ data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } });
    const unreleased = await service.listMyReleasedAssessments();
    expect(unreleased.data).toBeNull();
    expect(unreleased.error).not.toBeNull();
    expect(normalizeTransportError.mock.calls[0]?.[0]).toBeInstanceOf(Error);
  });
});

/*
 * Plan 17-18 (D-28; SC2): My risk assessments' page reads the full list, every participation at every stage, with the
 * Part, Stage and Response filters the URL carries; the released-only read stays for Home's Released assessments.
 */
describe('the full My risk assessments read (17-18)', () => {
  const response = (data: unknown) => ({ data, response: { status: 200 } });
  const base = { q: '', sort: 'generatedDate:desc' as const, page: 1, pageSize: 25 as const };
  const mine = {
    documentId: 'assessment-1', assessmentNumber: 'ASM-0001', assessmentStatus: 'in-review', summary: null, overallRating: null,
    generatedDate: null, generatedBy: null, approvalDate: null, requestTitle: 'Payroll access review', riskCount: 2,
    highestResidualRating: null, stage: 'released-for-response', parts: ['risk-owner'], ownRiskCount: 1, roundNumber: 1,
    awaitingYourResponse: true, roundOpenedAt: timestamp, yourResponseDraft: false, pendingDecideCount: 0, pendingApproveCount: 0,
    openContestPointCount: 0, viewerAnsweredPointCount: 0,
  };
  const page = (data: readonly unknown[], total = data.length) => ({ data, meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total } } });

  it('sends the part, the stage and awaiting=me (any, 17.1-16) as their filters with the collection’s own, and nothing absent', async () => {
    get.mockResolvedValueOnce(response(page([]))).mockResolvedValueOnce(response(page([])));

    await service.listMyRiskAssessments({ ...base, q: 'payroll', overallRating: 'High', part: 'risk-owner', stage: 'released-for-response', awaiting: 'me' });
    await service.listMyRiskAssessments(base);

    expect(get.mock.calls[0]).toEqual(['/v1/my_risk_assessments', {
      params: { query: { sort: 'generatedDate:desc', page: 1, pageSize: 25, q: 'payroll', overallRating: 'High', 'filters[part]': 'risk-owner', 'filters[stage]': 'released-for-response', 'filters[awaiting]': 'any' } },
    }]);
    expect(Object.keys(get.mock.calls[1][1].params.query).sort()).toEqual(['page', 'pageSize', 'sort']);
  });

  it('returns an unreleased participation the released-only read refuses, with its pagination', async () => {
    get.mockResolvedValueOnce(response(page([mine], 3)));

    await expect(service.listMyRiskAssessments(base)).resolves.toEqual({ data: { records: [mine], pagination: { page: 1, pageSize: 25, pageCount: 1, total: 3 } }, error: null });
  });

  it('reads the part, the stage and awaiting from the URL, and drops a value off their closed lists', () => {
    expect(service.parseMyRiskAssessmentQuery({ part: 'risk-owner', stage: 'with-security-analyst', awaiting: 'me', overallRating: 'Low' })).toEqual({
      ...base, overallRating: 'Low', part: 'risk-owner', stage: 'with-security-analyst', awaiting: 'me',
    });
    expect(service.parseMyRiskAssessmentQuery({ part: ['requestor', 'risk-owner'], stage: ['released'] })).toEqual({ ...base, part: 'requestor', stage: 'released' });
    for (const bad of [{ part: 'executive' }, { stage: 'not-shared' }, { stage: 'closed' }, { awaiting: 'them' }, { awaiting: '' }]) {
      expect(service.parseMyRiskAssessmentQuery(bad), JSON.stringify(bad)).toEqual(base);
    }
    expect(service.parseMyRiskAssessmentQuery({ approvedFrom: '2026-09-21', approvedTo: '2026-09-20', stage: 'released' })).toEqual({ ...base, stage: 'released' });
  });

  it('counts the list as a one-row page of the same read, with only the filters asked, and passes a refusal on', async () => {
    get.mockResolvedValueOnce(response(page([mine], 4)));

    await expect(service.countMyRiskAssessments({ awaiting: 'me' })).resolves.toEqual({ data: 4, error: null });
    expect(get.mock.calls[0]).toEqual(['/v1/my_risk_assessments', { params: { query: { 'filters[awaiting]': 'any', page: 1, pageSize: 1 } } }]);

    const forbidden = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 403 } };
    normalizeTransportError.mockReturnValue(forbidden);
    get.mockResolvedValueOnce({ error: { message: 'Forbidden' }, response: { status: 403 } });
    await expect(service.countMyRiskAssessments({})).resolves.toEqual(forbidden);
    expect(get.mock.calls[1]).toEqual(['/v1/my_risk_assessments', { params: { query: { page: 1, pageSize: 1 } } }]);
  });

  it('guards the read with the full My parser in the contract parity inventory, never narrowed', () => {
    const entry = service.contractResponseParsers.find((parser) => parser.label === 'listMyRiskAssessments');
    expect(entry).toEqual({ label: 'listMyRiskAssessments', component: 'MyRiskAssessmentListResponse', parser: myRiskAssessmentListResponseSchema });
  });

  /*
   * Plan 17.1-16 (B4 as 17.1-11 applies it; X-10): the web's URL values map onto Strapi's closed filters[awaiting] in one
   * place. awaiting=me, the link the sidebar and Home open, selects any (a response or a decision); response selects the
   * viewer's awaited response (Strapi's me); decision selects decision. So the sidebar figure equals the list it opens.
   */
  it.each([
    ['me', 'any'],
    ['response', 'me'],
    ['decision', 'decision'],
  ] as const)('sends the URL value awaiting=%s as filters[awaiting]=%s on the list and its count', async (value, served) => {
    get.mockResolvedValueOnce(response(page([]))).mockResolvedValueOnce(response(page([], 2)));

    await service.listMyRiskAssessments({ ...base, awaiting: value });
    await expect(service.countMyRiskAssessments({ awaiting: value })).resolves.toEqual({ data: 2, error: null });

    expect(get.mock.calls[0][1].params.query['filters[awaiting]']).toBe(served);
    expect(get.mock.calls[1]).toEqual(['/v1/my_risk_assessments', { params: { query: { 'filters[awaiting]': served, page: 1, pageSize: 1 } } }]);
  });

  it('reads the executive approver’s part and the acceptance stage from the URL (17.1-16; D-50)', () => {
    expect(service.parseMyRiskAssessmentQuery({ part: 'executive-approver', stage: 'awaiting-acceptance' })).toEqual({ ...base, part: 'executive-approver', stage: 'awaiting-acceptance' });
  });

  /*
   * Plan 17.1-16 (UI-D14; X-10): the analyst Home's Peer approvals for you is the total of the Risk assessments list with
   * filters[peer]=me, read as a one-row page of the same read, so the figure equals the list its row opens.
   */
  it('sends peer=me as filters[peer] on the analyst list and its count, and reads it from the URL', async () => {
    const analystPage = (total: number) => ({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total } } });
    get.mockResolvedValueOnce(response(analystPage(3))).mockResolvedValueOnce(response(analystPage(3))).mockResolvedValueOnce(response(analystPage(9)));

    await service.listAnalystAssessments({ ...base, peer: 'me' });
    await expect(service.countAnalystAssessments({ peer: 'me' })).resolves.toEqual({ data: 3, error: null });
    await service.listAnalystAssessments(base);

    expect(get.mock.calls[0]).toEqual(['/v1/risk_assessments', { params: { query: { sort: 'generatedDate:desc', page: 1, pageSize: 25, 'filters[peer]': 'me' } } }]);
    expect(get.mock.calls[1]).toEqual(['/v1/risk_assessments', { params: { query: { 'filters[peer]': 'me', page: 1, pageSize: 1 } } }]);
    expect(get.mock.calls[2][1].params.query).not.toHaveProperty('filters[peer]');
    expect(service.parseAssessmentCollectionQuery({ peer: 'me' })).toEqual({ ...base, peer: 'me' });
    for (const bad of ['you', 'any', '']) expect(service.parseAssessmentCollectionQuery({ peer: bad }), bad).toEqual(base);
  });

  /*
   * Phase 17.2 (17.2-07; D-16; X-10; 17.2-PLAN-CHECK ruling 15): the analyst list's closed contestPoints=open and
   * assigned=me, read from the URL and sent as filters[contestPoints] and filters[assigned] on the list and its count, so
   * the analyst Home's figure is the total of the list it opens. The export's request is 17.2-14's (ruling 21).
   */
  it('sends contestPoints=open and assigned=me as their filters on the analyst list and its count, and reads them from the URL', async () => {
    const analystPage = (total: number) => ({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total } } });
    get.mockResolvedValueOnce(response(analystPage(2))).mockResolvedValueOnce(response(analystPage(2)));

    await service.listAnalystAssessments({ ...base, assigned: 'me', contestPoints: 'open' });
    await expect(service.countAnalystAssessments({ assigned: 'me', contestPoints: 'open' })).resolves.toEqual({ data: 2, error: null });

    expect(get.mock.calls[0]).toEqual(['/v1/risk_assessments', { params: { query: { sort: 'generatedDate:desc', page: 1, pageSize: 25, 'filters[assigned]': 'me', 'filters[contestPoints]': 'open' } } }]);
    expect(get.mock.calls[1]).toEqual(['/v1/risk_assessments', { params: { query: { 'filters[assigned]': 'me', 'filters[contestPoints]': 'open', page: 1, pageSize: 1 } } }]);
    expect(service.parseAssessmentCollectionQuery({ assigned: 'me', contestPoints: 'open' })).toEqual({ ...base, assigned: 'me', contestPoints: 'open' });
    expect(service.parseAssessmentCollectionQuery({ assigned: ['me', 'you'], contestPoints: ['open'] })).toEqual({ ...base, assigned: 'me', contestPoints: 'open' });
    for (const bad of ['you', 'unassigned', '']) expect(service.parseAssessmentCollectionQuery({ assigned: bad }), bad).toEqual(base);
    for (const bad of ['closed', 'answered', '']) expect(service.parseAssessmentCollectionQuery({ contestPoints: bad }), bad).toEqual(base);
  });

  it('reads the three awaiting values from the URL and drops any other', () => {
    for (const value of ['me', 'response', 'decision'] as const) expect(service.parseMyRiskAssessmentQuery({ awaiting: value })).toEqual({ ...base, awaiting: value });
    for (const bad of ['any', 'them', 'decisions', '']) expect(service.parseMyRiskAssessmentQuery({ awaiting: bad }), bad).toEqual(base);
  });
});

/*
 * Phase 22 (22-07; D-11, D-14; 22-UI-SPEC §6.7): the round panel says which criteria the open round follows and whether
 * they differ from the configuration in force, and a risk's authority serves its treatment expectation.
 */
describe('the round criteria and the treatment expectation (22-07)', () => {
  const person = { documentId: 'user-1', displayName: 'Bob Analyst' };
  const round = { number: 1, openedAt: '2026-11-09T00:00:00.000Z', openedBy: person, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  const summary = { current: round, latest: round, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null };
  const criteria = { takenAt: '2026-11-09T00:00:00.000Z', scaleVersion: 0, appetiteVersion: 2, reviewPolicyVersion: 1 };

  it('parses the open round’s criteria versions, or null, and whether they differ from the configuration in force, closed', () => {
    for (const value of [{ ...summary, criteria, criteriaDifferFromCurrent: true }, { ...summary, criteria: null, criteriaDifferFromCurrent: false }]) {
      expect(acceptanceRoundSummarySchema.parse(value)).toEqual(value);
    }
    const refused: Array<[string, Record<string, unknown>]> = [
      ['CRITERIA_EXTRA', { criteria: { ...criteria, bands: {} } }],
      ['CRITERIA_MISSING_VERSION', { criteria: { takenAt: criteria.takenAt, scaleVersion: 0, appetiteVersion: 2 } }],
      ['NEGATIVE_VERSION', { criteria: { ...criteria, appetiteVersion: -1 } }],
      ['NOT_AN_INSTANT', { criteria: { ...criteria, takenAt: '9 November' } }],
      ['DIFFER_NOT_BOOLEAN', { criteria, criteriaDifferFromCurrent: 'yes' }],
    ];
    for (const [label, change] of refused) expect(acceptanceRoundSummarySchema.safeParse({ ...summary, criteriaDifferFromCurrent: false, ...change }).success, label).toBe(false);
  });

  it('parses the authority’s treatment expectation and refuses a non-boolean one', () => {
    const authority = { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: true };
    expect(riskAuthoritySchema.parse(authority)).toEqual(authority);
    expect(riskAuthoritySchema.safeParse({ ...authority, treatmentExpected: 'yes' }).success).toBe(false);
  });

  /* 22 verification gap 2 (D-14; 22-07 decision 11): the contract requires the treatment expectation, so the parser does. */
  it('refuses an authority without its treatment expectation, as the contract requires it', () => {
    const { treatmentExpected: _omitted, ...withoutIt } = { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false };
    expect(riskAuthoritySchema.safeParse(withoutIt).success).toBe(false);
  });
});
