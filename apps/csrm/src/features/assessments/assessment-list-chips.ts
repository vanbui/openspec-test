import 'server-only';

import type { DataTableFilter } from '@/components/csrm/data-table';
import { statusLabel } from '@/components/csrm/status-badge';
import { formatRequestDate } from '@/features/requests/request-domain';
import { ageBandLabel } from '@/features/reports/metrics-format';
import { requestStageLabel } from '@/features/reports/metrics-status-presentation';
import { partLabel } from '@/features/responses/response-domain';

import type { AssessmentCollectionQuery, AssessmentRequestReviewQuery, MyRiskAssessmentQuery } from './assessment-service';

/*
 * The filter chips of the review queue and both risk assessment lists (section 4 DataTable), as each list renders them,
 * for their header's Export (Phase 19 X-30), so the dialog names the filters exactly as the chips do. Server-only: the
 * lists keep their own chips, because a module shared with them lands in chunks every route loads (19-11's route
 * budgets); list-export-placement.test.tsx renders each list and proves its chips equal these.
 */

/* The Assigned to filter's words: the queue's unassigned reads Not picked up (Voice). */
const assigneeFilterLabels: Readonly<Record<NonNullable<AssessmentRequestReviewQuery['assignee']>, string>> = { me: 'Me', unassigned: 'Not picked up' };

type ReviewQueueChipQuery = Pick<AssessmentRequestReviewQuery, 'q' | 'status' | 'assignee' | 'notes'> & Partial<Pick<AssessmentRequestReviewQuery, 'assessmentType' | 'division' | 'businessUnit' | 'informationSystem' | 'informationAsset' | 'stage' | 'ageBand'>>;
type CollectionChipQuery = Pick<AssessmentCollectionQuery, 'q' | 'status' | 'overallRating' | 'approvedFrom' | 'approvedTo'> & Partial<Pick<AssessmentCollectionQuery, 'peer' | 'assigned' | 'contestPoints' | 'assessmentType' | 'division' | 'businessUnit'>>;

/* 20-21 (D-22; 20-UI-SPEC §10): the request's type, division and business unit chips, as the lists show them. */
const assessmentTypeLabels = { Project: 'Project', BAU: 'BAU', Other: 'Other', none: 'Not set' } as const;
function scopeChips(query: Partial<Pick<AssessmentCollectionQuery, 'assessmentType' | 'division' | 'businessUnit'>>): DataTableFilter[] {
  return [
    ...(query.assessmentType ? [{ id: 'assessmentType', label: 'Assessment type', value: assessmentTypeLabels[query.assessmentType] }] : []),
    ...(query.division ? [{ id: 'division', label: 'Division', value: query.division }] : []),
    ...(query.businessUnit ? [{ id: 'businessUnit', label: 'Business unit', value: query.businessUnit }] : []),
  ];
}

/**
 * The review queue's chips: the search, the status by the shared mapping, who holds a request and new notes
 * (13-UI-SPEC §2.2). The queue is not a chip: it has its own line above the list.
 */
export function reviewQueueFilterChips(query: ReviewQueueChipQuery, labels: { informationSystem?: string; informationAsset?: string } = {}): DataTableFilter[] {
  return [
    ...(query.q ? [{ id: 'q', label: 'Search', value: query.q }] : []),
    ...(query.status ? [{ id: 'status', label: 'Status', value: statusLabel('request', query.status) }] : []),
    ...(query.assignee ? [{ id: 'assignee', label: 'Assigned to', value: assigneeFilterLabels[query.assignee] }] : []),
    ...(query.notes ? [{ id: 'notes', label: 'Notes', value: 'New notes' }] : []),
    // 21-07 (ruling 12; 21-UI-SPEC §7): the current stage and the working days in it, as the queue's chips read them.
    ...(query.stage ? [{ id: 'stage', label: 'Stage', value: requestStageLabel(query.stage) }] : []),
    ...(query.ageBand ? [{ id: 'ageBand', label: 'Time in stage', value: ageBandLabel(query.ageBand) }] : []),
    ...scopeChips(query),
    ...(query.informationSystem ? [{ id: 'informationSystem', label: 'Information system', value: labels.informationSystem ?? query.informationSystem }] : []),
    ...(query.informationAsset ? [{ id: 'informationAsset', label: 'Information asset', value: labels.informationAsset ?? query.informationAsset }] : []),
  ];
}

/**
 * A risk assessment list's chips: the search, the status by the shared mapping (approved reads Released), the overall
 * rating and the released date range, which has no visible control and shows only as its two chips (UI-SPEC §7.2,
 * UI-D30).
 */
export function assessmentCollectionFilterChips(query: CollectionChipQuery): DataTableFilter[] {
  return [
    ...(query.q ? [{ id: 'q', label: 'Search', value: query.q }] : []),
    ...(query.status ? [{ id: 'status', label: 'Status', value: statusLabel('assessment', query.status) }] : []),
    ...(query.overallRating ? [{ id: 'overallRating', label: 'Overall rating', value: query.overallRating }] : []),
    ...(query.approvedFrom ? [{ id: 'approvedFrom', label: 'Released from (UTC)', value: formatRequestDate(query.approvedFrom) ?? query.approvedFrom }] : []),
    ...(query.approvedTo ? [{ id: 'approvedTo', label: 'Released to (UTC)', value: formatRequestDate(query.approvedTo) ?? query.approvedTo }] : []),
    // 17.2-14 (ruling 21; 17.2-UI-SPEC §11 and pilot amendment 4): the analyst list's assigned=me and contestPoints=open.
    ...(query.assigned ? [{ id: 'assigned', label: 'Assigned to', value: 'Me' }] : []),
    ...(query.contestPoints ? [{ id: 'contestPoints', label: 'Contest points', value: 'Open' }] : []),
    // 17.1-UI-SPEC §11.3 (17.1-16): the analyst list's peer=me, which has no control and shows only as its chip.
    ...(query.peer ? [{ id: 'peer', label: 'Peer approval', value: 'Asked of you' }] : []),
    ...scopeChips(query),
  ];
}

/*
 * 17.1-UI-SPEC §11.1 (17.1-16): Waiting for you's chips. awaiting=me, the sidebar's and Home's link, waits on both a
 * response and a decision, so it shows both chips; each of the other values shows its own. The list renders the same.
 */
const awaitingChipValues = { response: 'Awaiting your response', decision: 'Awaiting your decision' } as const;
function awaitingChips(awaiting: MyRiskAssessmentQuery['awaiting']): DataTableFilter[] {
  const kinds = awaiting === 'me' ? (['response', 'decision'] as const) : awaiting ? [awaiting] : [];
  return kinds.map((kind) => ({ id: `awaiting-${kind}`, label: 'Waiting for you', value: awaitingChipValues[kind] }));
}

/**
 * My risk assessments' chips (17-UI-SPEC §14.1; 17-18): the collection's, then the viewer's part, the stage by the one
 * status mapping, and (17.1-16) what waits for the viewer, in the order the list's selects stand.
 */
export function myRiskAssessmentFilterChips(query: CollectionChipQuery & Pick<MyRiskAssessmentQuery, 'part' | 'stage' | 'awaiting'>): DataTableFilter[] {
  return [
    ...assessmentCollectionFilterChips(query),
    ...(query.part ? [{ id: 'part', label: 'Part', value: partLabel([query.part]) }] : []),
    ...(query.stage ? [{ id: 'stage', label: 'Stage', value: statusLabel('stage', query.stage) }] : []),
    ...awaitingChips(query.awaiting),
  ];
}
