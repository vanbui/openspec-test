import 'server-only';

import type { TransportResult } from '../../lib/api/transport/server-client';
import { can, type Capability } from '../../lib/capabilities/capability-adapter';
import { listConfigurationChanges, listRoleHolders } from '../access-review/access-review-service';
import type { AdministrationHomeSectionState } from '../access-review/administration-home-section';
import { countMyRiskAssessments, getMyAssessmentRatingSummary, listMyReleasedAssessments, listMyRiskAssessments } from '../assessments/assessment-service';
import type { MyRiskAssessmentSummary } from '../assessments/assessment-server-schema';
import type { MyRequestListQuery } from '../requests/request-domain';
import { DEFAULT_MY_RISKS_QUERY } from '../my-risks/my-risks-domain';
import { listMyRisks } from '../my-risks/my-risks-service';
import { getMyRequestStatusSummary, listMyRequests } from '../requests/request-service';
import type { ContractResponseParser } from '../assessments/assessment-service';
import { treatmentWork, type AwaitedAcceptanceRound, type AwaitedResponseList, type RequestorHomeReleased, type RequestorHomeSection, type RequestorHomeState, type TreatmentWorkList, type WithOthersLists } from './requestor-home-presentation';

export type { RequestorHomeSection, RequestorHomeState } from './requestor-home-presentation';

/** The Home composes already parsed service results; it parses no transport response itself. */
export const responseParserModule = {
  modulePath: 'features/home/requestor-home-service.ts',
  mode: 'no-direct-response-parser' as const,
  parsers: [] as const satisfies readonly ContractResponseParser[],
  reason: 'The Requestor Home composes the request and assessment services’ parsed results and makes no direct transport response parse.',
};

/*
 * The first page of the Requestor's own requests, newest first (D-19, D-20), read once per holder. Ten is the
 * most any section shows: Needs your action shows ten, With others five (Phase 17 D-08: the requests with other
 * participants, then those with the Security Analyst).
 */
const firstPage = { q: '', status: undefined, notes: undefined, sort: 'updatedAt:desc', page: 1, pageSize: 10 } as const satisfies Omit<MyRequestListQuery, 'holder'>;

/*
 * Plan 17-18 (D-28; 17-UI-SPEC §14.2): the responses awaited from the viewer, the first ten of the full My list with
 * awaiting=me, whose total the footer's list states (X-10). Plan 17.1-16 (D-50; 17.1-UI-SPEC §11.2): awaiting=me is
 * filters[awaiting]=any, so the same page holds the decisions waiting for the viewer, the oldest assessments first.
 */
const awaitedPage = {
  q: '', status: undefined, overallRating: undefined, approvedFrom: undefined, approvedTo: undefined,
  part: undefined, stage: undefined, awaiting: 'me', sort: 'generatedDate:asc', page: 1, pageSize: 10,
} as const;

/*
 * 17.1-UI-SPEC §11.2 line 2: the open acceptance round of an assessment whose round waits on the viewer. Since 17.2-07
 * (17.2-PLAN-CHECK ruling 7) the My list serves it on the item, its submittedAt the round's opening, so Home makes no
 * per-item round read (17.2-14); absent or null, line 2 is left out and nothing else changes.
 */
function awaitedAcceptanceRound(record: MyRiskAssessmentSummary): AwaitedAcceptanceRound | null {
  if (record.awaitingYourResponse || record.pendingDecideCount + record.pendingApproveCount === 0) return null;
  return record.acceptanceRound ? { number: record.acceptanceRound.number, openedAt: record.acceptanceRound.submittedAt } : null;
}

function sectionOf<T>(result: TransportResult<T>): RequestorHomeSection<T> {
  return result.error || !result.data ? { status: 'unavailable' } : { status: 'ready', data: result.data };
}

function refused(results: readonly TransportResult<unknown>[]): boolean {
  return results.some((result) => result.error?.status === 403);
}

/**
 * The Requestor Home's reads (D-19 to D-21): the Requestor's own requests held by them and by the Security
 * Analyst from GET /v1/my_requests, and their newest released assessments with the counts by overall rating.
 * Every read is owner-scoped by Strapi, and none is an analyst read (T-11-01, T-11-52). The four run in
 * parallel and settle on their own: a refusal of any read is the permission state, every read failing is the
 * page error, and otherwise each section is ready or unavailable by itself.
 *
 * Plan 17-18 (D-28) adds the responses awaited from the viewer, read from the full My list with awaiting=me, which
 * lead Needs your action, and how many assessments the viewer takes part in, an enhancement like the summary. Plan
 * 17.1-16 (D-50) widens that read to the decisions waiting for the viewer, and reads each one's open acceptance round
 * after it (line 2), so a failed round read never fails the section.
 *
 * A fifth read in the same batch, the status summary, gives the count of requests with new notes (D-24). It is
 * an enhancement, not a section: it joins neither the refusal check nor the page error, and its failure, refusal
 * or rejection (caught on its own, so it never rejects the batch) leaves the new-notes row absent and changes
 * nothing else (13-UI-SPEC §12.3).
 */
export async function getRequestorHome(granted: ReadonlySet<Capability> = new Set()): Promise<RequestorHomeState> {
  // Phase 22 (22-19; D-24): the Administration section's two reads, made only for a viewer holding access-review:read.
  const administrationRead = can('access-review:read', granted) ? readAdministration() : Promise.resolve(undefined);
  try {
    const [needsAction, awaited, withParticipants, withAnalyst, released, ratings, summary, participations, myRisks] = await Promise.all([
      listMyRequests({ ...firstPage, holder: 'requestor' }),
      listMyRiskAssessments(awaitedPage),
      listMyRequests({ ...firstPage, holder: 'participants' }),
      listMyRequests({ ...firstPage, holder: 'analyst' }),
      listMyReleasedAssessments({ q: '', status: undefined, overallRating: undefined, approvedFrom: undefined, approvedTo: undefined, sort: 'approvalDate:desc', page: 1, pageSize: 10 }),
      getMyAssessmentRatingSummary(),
      getMyRequestStatusSummary().catch(() => null),
      // 17-18 (UI-D13): whether the viewer takes part in any assessment; an enhancement like the summary, never a section.
      countMyRiskAssessments({}).catch(() => null),
      // Phase 20 (20-19; D-20): the treatments and reviews that need the viewer; an enhancement, never a section.
      listMyRisks({ ...DEFAULT_MY_RISKS_QUERY, show: 'needs-you', pageSize: 25 }).catch(() => null),
    ]);

    if (refused([needsAction, awaited, withParticipants, withAnalyst, released, ratings])) return { kind: 'permission-denied' };
    const administration = await administrationRead;

    const releasedSection: RequestorHomeSection<RequestorHomeReleased> = released.error || !released.data || ratings.error || !ratings.data
      ? { status: 'unavailable' }
      : {
        status: 'ready',
        data: {
          records: released.data.records,
          total: released.data.pagination.total,
          ratings: { Low: ratings.data.Low, Moderate: ratings.data.Moderate, High: ratings.data.High, Critical: ratings.data.Critical },
        },
      };
    // With others is one section over two reads: it is ready only when both are (Phase 17 D-08).
    const withOthers: RequestorHomeSection<WithOthersLists> = withParticipants.error || !withParticipants.data || withAnalyst.error || !withAnalyst.data
      ? { status: 'unavailable' }
      : { status: 'ready', data: { participants: withParticipants.data, analyst: withAnalyst.data } };
    const rounds = awaited.error || !awaited.data ? [] : awaited.data.records.map(awaitedAcceptanceRound);
    const awaitedResponses: RequestorHomeSection<AwaitedResponseList> = awaited.error || !awaited.data
      ? { status: 'unavailable' }
      : {
        status: 'ready',
        data: {
          // D-23: Home keeps only what its lines render, the round's number, its opening instant and the draft flag, and
          // (17.1-16) whether the response is awaited, the counts of the viewer's acts and their acceptance round.
          records: awaited.data.records.map(({ documentId, assessmentNumber, requestTitle, roundNumber, roundOpenedAt, yourResponseDraft, awaitingYourResponse, pendingDecideCount, pendingApproveCount, pendingRedecideCount }, index) => ({
            documentId, assessmentNumber, requestTitle, roundNumber, roundOpenedAt, yourResponseDraft, awaitingYourResponse, pendingDecideCount, pendingApproveCount, pendingRedecideCount: pendingRedecideCount ?? 0, acceptanceRound: rounds[index] ?? null,
          })),
          total: awaited.data.pagination.total,
        },
      };
    const sections = { needsAction: sectionOf(needsAction), withAnalyst: withOthers, released: releasedSection };
    const withUnreadNotes = summary && !summary.error && summary.data ? summary.data.withUnreadNotes : 0;
    const participationTotal = participations && participations.error === null ? participations.data : null;
    /*
     * D-23: Home keeps only what its lines render. A failed or refused read leaves the items absent; it joins neither
     * the refusal check nor the page error, so a count that fails to load is absent rather than wrong (D-29).
     */
    const treatments: TreatmentWorkList | null = myRisks && myRisks.error === null
      ? {
        items: treatmentWork(myRisks.data.items).map(({ id, riskNumber, tracking, decisionReview, nextStep, assessment }) => ({ id, riskNumber, tracking, decisionReview, nextStep, assessment })),
        listTotal: myRisks.data.pagination.total,
      }
      : null;

    // Needs your action is one section over two reads, as With others is: it fails when either does (17-18).
    const failedSections = [sections.needsAction.status === 'unavailable' || awaitedResponses.status === 'unavailable', withOthers.status === 'unavailable', releasedSection.status === 'unavailable'];
    return failedSections.every(Boolean)
      ? { kind: 'error' }
      : { kind: 'ready', home: { ...sections, awaitedResponses, participations: participationTotal, withUnreadNotes, treatments, ...(administration ? { administration } : {}) } };
  } catch {
    return { kind: 'error' };
  }
}

/*
 * Phase 22 (22-19; D-24; 22-UI-SPEC §3): the Admin's Administration section. The review notes' total is the role
 * holders read with notes=any, the figure its link's list shows (X-10); the newest change is the change log's first
 * row. Each read settles on its own; either failing fails this section alone, never Home (11 §5.4).
 */
async function readAdministration(): Promise<AdministrationHomeSectionState> {
  const [notes, changes] = await Promise.all([
    listRoleHolders({ role: 'any-explicit', status: 'any', notes: 'any', page: 1, pageSize: 10 }).catch(() => null),
    listConfigurationChanges({ page: 1, pageSize: 10 }).catch(() => null),
  ]);
  if (!notes || notes.error || !changes || changes.error) return { status: 'unavailable' };
  return { status: 'ready', data: { reviewNotes: notes.data.meta.pagination.total, lastChange: changes.data.data[0] ?? null } };
}
