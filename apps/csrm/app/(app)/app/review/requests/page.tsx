import { Suspense } from 'react';

import { AssessmentRequestList, AssessmentRequestListHeader, AssessmentRequestListSkeleton } from '@/features/assessments/assessment-list';
import { reviewQueueFilterChips } from '@/features/assessments/assessment-list-chips';
import { listAssessmentRequests, parseAssessmentRequestReviewQuery } from '@/features/assessments/assessment-service';
import { readQueueInventoryLabels } from '@/features/requests/request-service';
import { searchRiskRegisterRelationsAction } from '@/features/risks/risk-actions';
import { exportReviewRequestsAction } from '@/features/exports/export-actions';
import { ListExportButton } from '@/features/exports/list-export-button';
import { COLUMN_CHOICE_LISTS } from '@/components/csrm/column-choice-storage';
import { E2eUiStateBoundary, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';
import { pageHeadings, routeTitle } from '@/config/navigation/page-headings';
import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';
import { can } from '@/lib/capabilities/capability-adapter';
import { viewerCapabilities } from '@/lib/capabilities/viewer-capabilities';

export const metadata = { title: routeTitle(pageHeadings.reviewRequests) };

/*
 * The queue renders its header here, after the read, above every state (the Export placement pattern, the pilot's
 * ruling of 2026-10-16). Export shows only when the read returned the queue, no E2E presentation fixture replaced it,
 * and the session holds assessment-requests:export; the server refuses every other export (D-16).
 */
export async function AssessmentRequestListContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = parseAssessmentRequestReviewQuery(params);
  if (!(await canViewerReviewAssessments())) return <><AssessmentRequestListHeader /><AssessmentRequestList requests={[]} query={query} state="permission" /></>;
  // 20-21 (D-24): the queue and the names of the Information system and asset it filters by read together.
  const [result, inventoryLabels] = await Promise.all([listAssessmentRequests(query), readQueueInventoryLabels(query)]);
  if (result.error?.status === 403) return <><AssessmentRequestListHeader /><AssessmentRequestList requests={[]} query={query} state="permission" /></>;
  // 21-07 (21-UI-SPEC §11 Z1): the refused read's status and reason, so a refused filter value reads as the filtered error.
  if (result.error) return <><AssessmentRequestListHeader /><AssessmentRequestList refusal={{ status: result.error.status, reason: result.error.reason }} requests={[]} query={query} state="error" /></>;
  const fixtureState = resolveE2eUiState(params);
  if (fixtureState === 'loading') return <><AssessmentRequestListHeader /><E2eUiStateBoundary state={fixtureState}><AssessmentRequestListSkeleton /></E2eUiStateBoundary></>;
  const substituted = Boolean(fixtureState && fixtureState !== 'populated');
  const exportButton = !substituted && can('assessment-requests:export', await viewerCapabilities())
    ? <ListExportButton columnChoiceKey={COLUMN_CHOICE_LISTS.requests} action={exportReviewRequestsAction} chips={reviewQueueFilterChips(query, inventoryLabels)} heading={pageHeadings.reviewRequests} pagination={result.data.pagination} query={query} view="requests" />
    : undefined;
  const list = <AssessmentRequestList pagination={substituted ? { page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 } : result.data?.pagination} query={query} requests={substituted ? [] : result.data?.records ?? []} searchInventory={searchRiskRegisterRelationsAction} selectedLabels={inventoryLabels} state={fixtureState === 'empty' || fixtureState === 'populated' ? undefined : fixtureState} viewer={result.data?.viewer ?? null} />;
  return <><AssessmentRequestListHeader action={exportButton} />{fixtureState ? <E2eUiStateBoundary state={fixtureState}>{list}</E2eUiStateBoundary> : list}</>;
}

export default function AssessmentRequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<><AssessmentRequestListHeader /><AssessmentRequestListSkeleton /></>}><AssessmentRequestListContent searchParams={searchParams} /></Suspense>;
}
