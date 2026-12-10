import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analystAcceptanceFacts } from '@/test/analyst-acceptance-fixtures';

/*
 * WCAG 2.4.2 on the Requestor's released assessment route. Strapi answers another Requestor's
 * assessment read with 404, so the page renders the in-shell not-found. That notFound() is raised
 * after the page has started streaming, so it cannot change the document title; the route's metadata
 * therefore makes the same read and raises notFound() itself, and Next renders the not-found's title,
 * `Page not found | IdamBox CSRM`, in place of the route's.
 */

const mocks = vi.hoisted(() => ({
  getParticipantAssessment: vi.fn(),
  listMyRiskAssessments: vi.fn(),
  listAssessmentRisks: vi.fn(),
  listReleasedAssessmentRisks: vi.fn(),
  listReleasedControlImplementations: vi.fn(),
  canViewerReviewAssessments: vi.fn(),
  notFound: vi.fn(),
  parseAssessmentCollectionQuery: vi.fn(),
  parseMyRiskAssessmentQuery: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/assessments',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/features/assessments/assessment-service', () => ({
  getParticipantAssessment: mocks.getParticipantAssessment,
  listMyRiskAssessments: mocks.listMyRiskAssessments,
  listAssessmentRisks: mocks.listAssessmentRisks,
  listReleasedAssessmentRisks: mocks.listReleasedAssessmentRisks,
  listReleasedControlImplementations: mocks.listReleasedControlImplementations,
  parseAssessmentCollectionQuery: mocks.parseAssessmentCollectionQuery,
  parseMyRiskAssessmentQuery: mocks.parseMyRiskAssessmentQuery,
}));

vi.mock('@/lib/capabilities/analyst-review-gate', () => ({ canViewerReviewAssessments: mocks.canViewerReviewAssessments }));

type RouteProps = { params: Promise<{ documentId: string }> };
type AssessmentRoute = { generateMetadata?: (props: RouteProps) => Promise<{ title?: unknown }> };

async function loadRoute(): Promise<AssessmentRoute> {
  const path = '../../../app/(app)/app/assessments/[documentId]/page';
  return import(/* @vite-ignore */ path) as Promise<AssessmentRoute>;
}

const props = (): RouteProps => ({ params: Promise.resolve({ documentId: 'assessment-of-another-requestor' }) });

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.notFound.mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND');
  });
});


/* Phase 17.2 (17.2-07; D-04, D-16): the contest facts every participant read carries, none here. */
const participantContestFacts = {
  contestTargetVocabulary: { assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }], riskFields: [{ key: 'treatmentPlan', label: 'Treatment plan', covers: ['treatmentPlan'] }], controlImplementationCovers: ['control'] },
  contestPoints: { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] },
  latestRoundOutcome: null,
  viewerContestActs: { raise: { allowed: false, reason: 'ASSESSMENT_NOT_MUTABLE' as const }, sendBack: { allowed: false, reason: 'ASSESSMENT_NOT_MUTABLE' as const, ownOpenPointCount: 0 } },
};

describe('the Requestor released assessment route title', () => {
  // UL-03 (17-UI-SPEC UI-D6): participants read before release, so the title is Risk Assessment at every stage.
  it('names the page Risk Assessment while the assessment can be read', async () => {
    const route = await loadRoute();
    expect(route.generateMetadata, 'the route resolves its title through the record read').toBeTypeOf('function');

    mocks.getParticipantAssessment.mockResolvedValue({ data: { documentId: 'assessment-of-another-requestor' }, error: null });
    await expect(route.generateMetadata!(props())).resolves.toEqual({ title: 'Risk Assessment | IdamBox CSRM' });
    expect(mocks.getParticipantAssessment).toHaveBeenLastCalledWith('assessment-of-another-requestor');
  });

  /* UL-04 (17-UI-SPEC §6.5, D-24): a refused reader gets the in-shell not-found, its title and its page, at every stage. */
  it('takes the not-found title and page when the read is refused (403), as for a missing record (UL-04)', async () => {
    type PageRoute = { default: (props: RouteProps) => Promise<unknown> };
    const route = await loadRoute() as AssessmentRoute & PageRoute;
    mocks.getParticipantAssessment.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });

    await expect(route.generateMetadata!(props())).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(route.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledTimes(2);
  });

  it('takes the not-found title when the read answers 404, as Strapi does for another Requestor', async () => {
    const route = await loadRoute();
    mocks.getParticipantAssessment.mockResolvedValue({ data: null, error: { status: 404, message: 'Not Found' } });

    await expect(route.generateMetadata!(props())).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
  });
});

/*
 * D10, WR-304 (D-23, UAT-032): the released page hands its client view only what the view renders. The read is the
 * real parser's output, as the service returns it, for either actor, so the serialised props carry no generating
 * analyst and no AI fact beyond the Requestor's aiAssisted.
 */
describe('the released assessment route passes its client view only what it renders', () => {
  type PageRoute = { default: (props: RouteProps) => Promise<{ props: Record<string, unknown> }> };
  const reviewer = { documentId: 'analyst-1', displayName: 'Rae Reviewer' };
  const generator = { documentId: 'analyst-9', displayName: 'Gen Analyst' };
  const released = {
    documentId: 'assessment-1', assessmentNumber: 'ASM-0001', assessmentStatus: 'approved', assessmentDate: '2026-09-01T00:00:00.000Z',
    generatedDate: '2026-08-30T00:00:00.000Z', nextReviewDate: null, approvalDate: '2026-09-01T00:00:00.000Z', summary: 'Released summary.',
    overallRating: 'High', overallControlEffectiveness: null, recommendationsSummary: null, overallRiskRationale: null,
    assessmentRequest: { documentId: 'request-1', requestNumber: 'RAR-2026-0001', title: 'Customer portal', requestStatus: 'approved' },
    reviewedBy: reviewer, approvedBy: reviewer,
  };
  const generation = { generatedAt: '2026-08-30T00:00:00.000Z', generatedBy: generator, providerName: 'deterministic-assessment-draft', providerVersion: '2', runId: 'run-1', aiInputsChanged: null, manualStart: null };

  it.each([
    ['the Requestor', {
      ...released, actor: 'participant', aiAssisted: true, stage: 'released', parts: ['requestor'], ownRiskIds: [], requestorName: 'Jane Doe',
      assignedAnalystName: 'Rae Reviewer', releasedAt: '2026-09-01T00:00:00.000Z', releasedByName: 'Rae Reviewer', responseRound: null,
      acceptanceRound: null, review: { reviewed: true, peerApproved: false }, viewerPendingActCount: 0,
      // Phase 17.2 (17.2-07): the participant read's contest facts.
      ...participantContestFacts,
      request: { requestNumber: 'RAR-2026-0001', title: 'Customer portal', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] },
    }],
    ['an analyst', {
      ...released, actor: 'analyst', released: true, generatedBy: generator, generation, aiProvenance: null, risks: [], ownerLabels: [reviewer],
      ...analystAcceptanceFacts,
      releaseReadiness: { ready: true, requirements: [{ scope: 'assessment', key: 'summary', label: 'Assessment summary', state: 'met' }] },
      // Plan 17-09 (D-06): the response stage of an assessment released without a round.
      stage: 'released' as const, participants: [], responseRounds: { current: null, latest: null, earlier: [], undecidedCount: 0 }, releaseForResponseReadiness: { ready: false, requirements: [], undecidedFromEarlierRounds: 0 }, releaseForResponse: { viewerMayAct: false, assignedAnalyst: null }, viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false },
    }],
  ])('for %s, the serialised props carry no generating analyst and no AI internals', async (_actor, payload) => {
    const { releasedAssessmentDetailForActorSchema } = await import('@/features/assessments/assessment-server-schema');
    mocks.getParticipantAssessment.mockResolvedValue({ data: releasedAssessmentDetailForActorSchema.parse(payload), error: null });
    mocks.listReleasedAssessmentRisks.mockResolvedValue({ data: [], error: null });
    // WD-01: an analyst's risks are read with the analyst's risk list.
    mocks.listAssessmentRisks.mockResolvedValue({ data: [], error: null });
    const route = await loadRoute() as unknown as PageRoute;

    const page = await route.default(props());
    const serialised = JSON.stringify(page.props);

    expect(page.props.state).toBe('populated');
    expect(serialised).toContain('ASM-0001');
    expect(serialised).not.toMatch(/generatedBy|generatedDate|Gen Analyst|analyst-9|generation|providerName|deterministic|run-1|ownerLabels|releaseReadiness|aiProvenance/);
  });
});

/*
 * D-23, WR-304, D10: the Requestor's released assessment list hands its client list only what the list renders, so
 * no generating analyst reaches her browser, even from a read that served one.
 */
describe('the Requestor’s released assessment list passes its client list only what it renders', () => {
  type ListRoute = { default: (props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) => Promise<{ props: { children: Array<{ props: Record<string, unknown> }> } }> };

  it('serialises no generating analyst and no field the list does not render', async () => {
    const served = {
      documentId: 'assessment-1', assessmentNumber: 'ASM-0001', assessmentStatus: 'approved', summary: 'Released summary text.',
      overallRating: 'High', generatedDate: '2026-08-30T00:00:00.000Z', generatedBy: { documentId: 'analyst-9', displayName: 'Gen Analyst' },
      approvalDate: '2026-09-01T00:00:00.000Z', requestTitle: 'Customer portal', riskCount: 2, highestResidualRating: 'Moderate',
      stage: 'released', parts: ['requestor'], ownRiskCount: 0, roundNumber: null, awaitingYourResponse: false, roundOpenedAt: null, yourResponseDraft: false,
      pendingDecideCount: 0, pendingApproveCount: 0, openContestPointCount: 0, viewerAnsweredPointCount: 0, acceptanceRound: null, pendingRedecideCount: 0,
    };
    mocks.parseMyRiskAssessmentQuery.mockReturnValue({ q: '', sort: 'approvalDate:desc', page: 1, pageSize: 25 });
    mocks.listMyRiskAssessments.mockResolvedValue({ data: { records: [served], pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } }, error: null });
    const path = '../../../app/(app)/app/assessments/page';
    const route = await import(/* @vite-ignore */ path) as ListRoute;

    const page = await route.default({ searchParams: Promise.resolve({}) });
    const list = page.props.children[1];
    const assessments = list?.props.assessments as Array<Record<string, unknown>>;

    // 17-18: the stage, the parts, the owned count, the round and whether a response is awaited, which the list renders;
    // 17.1-16: the counts of the viewer's acts in the open acceptance round, which the Stage cell's link counts;
    // 17.2-14: the contest counts the Stage cell's captions show (the approver's count only when served).
    expect(assessments.map((assessment) => Object.keys(assessment).sort())).toEqual([['approvalDate', 'assessmentNumber', 'awaitingYourResponse', 'documentId', 'openContestPointCount', 'overallRating', 'ownRiskCount', 'parts', 'pendingApproveCount', 'pendingDecideCount', 'requestTitle', 'roundNumber', 'stage', 'viewerAnsweredPointCount']]);
    const serialised = JSON.stringify(page.props);
    expect(serialised).toContain('ASM-0001');
    expect(serialised).not.toMatch(/Gen Analyst|analyst-9|generatedBy|Released summary text|riskCount|highestResidualRating|roundOpenedAt|yourResponseDraft|acceptanceRound|pendingRedecideCount/);
  });
});

/*
 * WD-01 (D-27; 17-UI-SPEC §14.1): Strapi serves an analyst the analyst's risk items (AssessmentRiskListItem) and every
 * other reader the participant's (ParticipantRiskListItem), so the loader reads the risks as its reader is served them;
 * and My risk assessments links each row to the page the viewer's capabilities choose.
 */
describe('the participant page and My risk assessments follow the viewer (WD-01; D-27)', () => {
  type PageRoute = { default: (props: RouteProps) => Promise<{ props: Record<string, unknown> }> };
  const reviewer = { documentId: 'analyst-1', displayName: 'Rae Reviewer' };
  const analystDetail = {
    documentId: 'assessment-1', assessmentNumber: 'ASM-0001', assessmentStatus: 'approved', assessmentDate: '2026-09-01T00:00:00.000Z',
    generatedDate: '2026-08-30T00:00:00.000Z', nextReviewDate: null, approvalDate: '2026-09-01T00:00:00.000Z', summary: 'Released summary.',
    overallRating: 'High', overallControlEffectiveness: null, recommendationsSummary: null, overallRiskRationale: null,
    assessmentRequest: { documentId: 'request-1', requestNumber: 'RAR-2026-0001', title: 'Customer portal', requestStatus: 'approved' },
    reviewedBy: reviewer, approvedBy: reviewer,
    actor: 'analyst', released: true, generatedBy: null, generation: null, aiProvenance: null, risks: [], ownerLabels: [reviewer],
    ...analystAcceptanceFacts,
    releaseReadiness: { ready: true, requirements: [{ scope: 'assessment', key: 'summary', label: 'Assessment summary', state: 'met' }] },
    stage: 'released' as const, participants: [], responseRounds: { current: null, latest: null, earlier: [], undecidedCount: 0 }, releaseForResponseReadiness: { ready: false, requirements: [], undecidedFromEarlierRounds: 0 }, releaseForResponse: { viewerMayAct: false, assignedAnalyst: null }, viewerParticipation: { parts: ['requestor'], ownRiskIds: [], namedOwner: false },
  };
  /* An analyst's risk item as Strapi serves it: none of the participant item's narrative fields. */
  const analystRisk = {
    documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: 'An attacker could misuse privileged access.', informationSystemImpacted: null, informationAssetImpacted: null,
    inherentLikelihood: 'Likely', highestInherentConsequence: 'Major', inherentRating: 'Critical', residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate',
    treatmentAction: 'Treat', treatmentPlan: 'Enforce MFA for administrators.', treatmentStatus: 'In Progress', riskOwner: reviewer, treatmentOwner: null, targetDate: '2027-03-31',
    // Phase 18 (18-06; D-22): the two override reasons beside their ratings.
    inherentRatingOverrideReason: 'Privileged access to payroll is irreversible.', residualRatingOverrideReason: null,
  };

  it('reads an analyst’s risks with the analyst’s risk list, so their released assessment is populated', async () => {
    const { releasedAssessmentDetailForActorSchema } = await import('@/features/assessments/assessment-server-schema');
    // Phase 18 (18-06): the released list item, with its two reasons, is parsed server-side.
    const { releasedRiskListResponseSchema } = await import('@/features/assessments/assessment-server-schema');
    mocks.getParticipantAssessment.mockResolvedValue({ data: releasedAssessmentDetailForActorSchema.parse(analystDetail), error: null });
    mocks.listAssessmentRisks.mockResolvedValue({ data: releasedRiskListResponseSchema.parse({ data: [analystRisk] }).data, error: null });
    /* The participant's parser refuses an analyst's item: a parser failure reaches the loader as a transport error. */
    mocks.listReleasedAssessmentRisks.mockResolvedValue({ data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } });
    mocks.listReleasedControlImplementations.mockResolvedValue({ data: [], error: null });
    const route = await loadRoute() as unknown as PageRoute;

    const page = await route.default(props());

    expect(page.props.state).toBe('populated');
    expect((page.props.risks as Array<{ riskNumber: string }>).map((risk) => risk.riskNumber)).toEqual(['RSK-0001']);
    expect(mocks.listAssessmentRisks).toHaveBeenCalledWith('assessment-of-another-requestor');
  });

  it('reads a participant’s risks with the participant’s risk list, and hands the view no narrative field it does not render (WD-10)', async () => {
    const { releasedAssessmentDetailForActorSchema } = await import('@/features/assessments/assessment-server-schema');
    const { participantRiskListResponseSchema } = await import('@/features/assessments/assessment-server-schema');
    const participantDetail = {
      ...analystDetail, actor: 'participant', aiAssisted: false, stage: 'released', parts: ['requestor'], ownRiskIds: [], requestorName: 'Jane Doe',
      assignedAnalystName: 'Rae Reviewer', releasedAt: '2026-09-01T00:00:00.000Z', releasedByName: 'Rae Reviewer', responseRound: null,
      acceptanceRound: null, review: { reviewed: true, peerApproved: false }, viewerPendingActCount: 0,
      // Phase 17.2 (17.2-07): the participant read's contest facts.
      ...participantContestFacts,
      request: { requestNumber: 'RAR-2026-0001', title: 'Customer portal', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] },
    };
    for (const key of ['released', 'generatedBy', 'generation', 'aiProvenance', 'risks', 'ownerLabels', 'releaseReadiness', 'participants', 'responseRounds', 'releaseForResponseReadiness', 'releaseForResponse', 'viewerParticipation', 'submissionReadiness', 'actions', 'viewerContestAnswer', 'riskTableMode', 'riskScale', 'executiveApproverRatings'] as const) delete (participantDetail as Record<string, unknown>)[key];
    const participantRisk = {
      ...analystRisk, issueStatement: 'Access is broader than required.', riskCause: 'Excessive permissions', potentialImpact: 'Restricted data disclosure',
      inherentRatingRationale: 'Broad access increases exposure.', residualRatingRationale: 'Monitoring reduces likelihood.', beingPrepared: false,
      recommendation: null, executiveApprover: null, acceptanceState: 'decided', authority: null, decisions: [], viewerActs: [],
    };
    mocks.getParticipantAssessment.mockResolvedValue({ data: releasedAssessmentDetailForActorSchema.parse(participantDetail), error: null });
    mocks.listReleasedAssessmentRisks.mockResolvedValue({ data: participantRiskListResponseSchema.parse({ data: [participantRisk] }).data, error: null });
    mocks.listReleasedControlImplementations.mockResolvedValue({ data: [], error: null });
    const route = await loadRoute() as unknown as PageRoute;

    const page = await route.default(props());

    expect(page.props.state).toBe('populated');
    expect((page.props.risks as Array<{ riskNumber: string }>).map((risk) => risk.riskNumber)).toEqual(['RSK-0001']);
    expect(mocks.listAssessmentRisks).not.toHaveBeenCalled();
    expect(JSON.stringify(page.props.risks)).not.toMatch(/issueStatement|riskCause|potentialImpact|RatingRationale|beingPrepared/);
  });

  it('opens each My row on the analyst page for a viewer who may review assessments, and on the participant page otherwise', async () => {
    type ListRoute = { default: (props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) => Promise<{ props: { children: Array<{ props: Record<string, unknown> }> } }> };
    mocks.parseMyRiskAssessmentQuery.mockReturnValue({ q: '', sort: 'approvalDate:desc', page: 1, pageSize: 25 });
    mocks.listMyRiskAssessments.mockResolvedValue({ data: { records: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } }, error: null });
    const path = '../../../app/(app)/app/assessments/page';
    const route = await import(/* @vite-ignore */ path) as ListRoute;

    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    expect((await route.default({ searchParams: Promise.resolve({}) })).props.children[1]?.props.opensAnalystPage).toBe(true);
    mocks.canViewerReviewAssessments.mockResolvedValue(false);
    expect((await route.default({ searchParams: Promise.resolve({}) })).props.children[1]?.props.opensAnalystPage).toBe(false);
  });
});

/* UL-11 (D-23, WR-304; 17-UI-SPEC §14.1): the client list carries a rating only once released, which is when it shows one. */
describe('the My list carries the overall rating only once released (UL-11)', () => {
  it('hands the client list a null rating for every stage before release', async () => {
    const { myRiskAssessmentListItem } = await import('@/features/assessments/assessment-schema');
    const served = {
      documentId: 'assessment-1', assessmentNumber: 'ASM-0001', assessmentStatus: 'in-review', summary: null,
      overallRating: 'High', generatedDate: '2026-08-30T00:00:00.000Z', generatedBy: null,
      approvalDate: null, requestTitle: 'Customer portal', riskCount: 2, highestResidualRating: null,
      stage: 'released-for-response', parts: ['risk-owner'], ownRiskCount: 1, roundNumber: 1, awaitingYourResponse: true, roundOpenedAt: '2026-11-07T01:00:00.000Z', yourResponseDraft: false,
      pendingDecideCount: 0, pendingApproveCount: 0, openContestPointCount: 0, viewerAnsweredPointCount: 0,
    } as Parameters<typeof myRiskAssessmentListItem>[0];
    for (const stage of ['released-for-response', 'with-security-analyst'] as const) {
      expect(myRiskAssessmentListItem({ ...served, stage }).overallRating).toBeNull();
    }
    expect(myRiskAssessmentListItem({ ...served, stage: 'released', approvalDate: '2026-09-01T00:00:00.000Z' }).overallRating).toBe('High');
  });

  /* 17.2-14 (D-16; ruling 7): the client list carries the contest counts and the approver's count it renders, nothing more. */
  it('hands the client list the contest counts and the executive approver’s count, when served', async () => {
    const { myRiskAssessmentListItem } = await import('@/features/assessments/assessment-schema');
    const served = {
      documentId: 'assessment-1', assessmentNumber: 'ASM-0001', requestTitle: 'Customer portal', stage: 'awaiting-acceptance', parts: ['executive-approver'],
      ownRiskCount: 0, roundNumber: 1, awaitingYourResponse: false, overallRating: null, approvalDate: null, pendingDecideCount: 0, pendingApproveCount: 1,
      openContestPointCount: 2, viewerAnsweredPointCount: 1, executiveApproverRiskCount: 3, pendingRedecideCount: 0, acceptanceRound: { number: 1, submittedAt: '2026-11-07T01:00:00.000Z' },
    } as Parameters<typeof myRiskAssessmentListItem>[0];
    const item = myRiskAssessmentListItem(served);
    expect(item).toMatchObject({ openContestPointCount: 2, viewerAnsweredPointCount: 1, executiveApproverRiskCount: 3 });
    expect(item).not.toHaveProperty('acceptanceRound');
    expect(item).not.toHaveProperty('pendingRedecideCount');
    const { executiveApproverRiskCount: _count, ...withoutCount } = served;
    expect(myRiskAssessmentListItem(withoutCount)).not.toHaveProperty('executiveApproverRiskCount');
  });
});
