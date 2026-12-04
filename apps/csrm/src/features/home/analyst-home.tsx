import { PermissionDeniedState } from '@/components/states/states';
import { AnalystDashboard, AnalystDashboardSkeleton, ownRequestsPlacement } from '@/features/analyst-dashboard/analyst-dashboard';
import { analystDashboardCopy, analystHomePermissionAction, assessmentNoun, emptyAnalystDashboard, queueRow } from '@/features/analyst-dashboard/analyst-dashboard-presentation';
import { countAnalystAssessments } from '@/features/assessments/assessment-service';
import { getAnalystDashboard, type AnalystDashboard as AnalystDashboardData } from '@/features/analyst-dashboard/analyst-dashboard-service';
import { getMyRequestStatusSummary } from '@/features/requests/request-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { E2eUiStateBoundary, resolveE2eAnalystDashboardPartial, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';
import { myRisksSummary } from '../my-risks/my-risks-service';
import { OwnRequestsPanel, type OwnRequestHolderCounts } from './own-requests-panel';
import type { RequestorHomeSection } from './requestor-home-presentation';

type AnalystHomeContentProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The guarded partial fixture: Top alerts alone is unavailable, exactly as a failed alert page leaves it. */
function withFailedTopAlerts(dashboard: AnalystDashboardData): AnalystDashboardData {
  return { ...dashboard, units: { ...dashboard.units, topAlerts: { status: 'unavailable' } } };
}

/*
 * Plan 17.1-16 (D-50, UI-D14; 17.1-UI-SPEC §11.3): Assigned to you ends with the assessments whose peer approval is asked
 * of the viewer, the total of the Risk assessments list with peer=me, which the row opens (X-10). 17.1-UI-SPEC amendment 8
 * (ruling 37): a peer ask is exceptional, so the row renders only when its figure is above zero, unlike the other rows.
 */
const peerApprovalsForYou = { key: 'peer-approvals-for-you', label: 'Peer approvals for you', href: '/app/review/assessments?peer=me' } as const;

/*
 * Phase 17.2 (17.2-14; D-16; X-10; 17.2-UI-SPEC §11 and pilot amendment 1; rulings 3 and 15): Assigned to you then ends
 * with the viewer's assessments that hold an open contest point, the total of the list with assigned=me and
 * contestPoints=open, which the row opens. An open point is exceptional, so the row renders only above zero.
 */
const assessmentsWithOpenContestPoints = {
  key: 'assessments-with-open-contest-points',
  label: 'Assessments with open contest points',
  href: '/app/review/assessments?assigned=me&contestPoints=open',
} as const;

/** A row's figure: the list's total, or null when the read is refused, fails or throws. */
async function listFigure(filters: Parameters<typeof countAnalystAssessments>[0]): Promise<number | null> {
  try {
    const result = await countAnalystAssessments(filters);
    return result.error === null ? result.data : null;
  } catch {
    return null;
  }
}

const peerApprovalsFigure = () => listFigure({ peer: 'me' });
const openContestPointsFigure = () => listFigure({ assigned: 'me', contestPoints: 'open' });

/** The empty fixture's own requests: zero rows, never the counts the read returned. */
const noOwnRequests: RequestorHomeSection<OwnRequestHolderCounts> = { status: 'ready', data: { requestor: 0, participants: 0, analyst: 0, none: 0 } };

/**
 * The analyst Home: the review summary (DASH-01, D-16, D-18), ending with the analyst's own requests (D-18 item 7).
 * Home chooses it for `assessment:review`, and it keeps its own capability check before any read, so it never
 * renders analyst data on its own say-so (T-11-14). Both checks are presentation only: Strapi authorises every
 * read itself, and a refused read renders the same state. The own requests come from the caller's owner-scoped
 * status summary, read beside the review summary; that read fails on its own.
 */
export async function AnalystHomeContent({ searchParams }: AnalystHomeContentProps) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('assessment:review', granted)) return <PermissionDeniedState action={analystHomePermissionAction} area={analystDashboardCopy.area} />;

  const [state, summary, peerApprovals, openContestPoints, myRisks] = await Promise.all([
    getAnalystDashboard(),
    getMyRequestStatusSummary(),
    peerApprovalsFigure(),
    openContestPointsFigure(),
    // Phase 20 (20-19; 20-UI-SPEC §9.3): the treatments and reviews that need the analyst; absent on failure, never wrong.
    can('my-risks:read', granted) ? myRisksSummary().catch(() => null) : Promise.resolve(null),
  ]);
  const myRisksNeedingYou = myRisks && myRisks.error === null ? myRisks.data.needsYou : null;
  // A refusal or a failed summary is authoritative: no fixture can stand in for it.
  if (state.kind !== 'ready') return <AnalystDashboard state={state} />;
  const ownRequests: RequestorHomeSection<OwnRequestHolderCounts> = summary.error || !summary.data
    ? { status: 'unavailable' }
    : { status: 'ready', data: summary.data.byHolder };

  // The guarded presentation fixtures resolve only after the real, authorised reads succeed (D-23).
  const params = await searchParams;
  const fixtureState = resolveE2eUiState(params);
  const failTopAlerts = resolveE2eAnalystDashboardPartial(params);
  if (fixtureState === 'loading') return <E2eUiStateBoundary state={fixtureState}><AnalystDashboardSkeleton /></E2eUiStateBoundary>;
  if (fixtureState === 'error') return <E2eUiStateBoundary state={fixtureState}><AnalystDashboard state={{ kind: 'error' }} /></E2eUiStateBoundary>;
  if (fixtureState === 'permission') {
    return <E2eUiStateBoundary state={fixtureState}><AnalystDashboard state={{ kind: 'permission-denied' }} /></E2eUiStateBoundary>;
  }

  // The empty fixture renders safe empty data, never the figures the reads returned.
  const empty = fixtureState === 'empty';
  const shown = empty ? emptyAnalystDashboard(state.dashboard.dueSoonWindowDays) : state.dashboard;
  // Amendment 8 (and 17.2-UI-SPEC pilot amendment 1): a zero, the empty fixture or a refused or failed read leaves a row out.
  const exceptionalRow = (row: { key: string; label: string; href: string }, figure: number | null) => (
    empty || figure === null || figure === 0 ? [] : [queueRow(row.key, row.label, figure, row.href, assessmentNoun)]
  );
  const assignedRows = [...exceptionalRow(peerApprovalsForYou, peerApprovals), ...exceptionalRow(assessmentsWithOpenContestPoints, openContestPoints)];
  const dashboard = (
    <AnalystDashboard
      assignedRows={assignedRows}
      ownRequests={<OwnRequestsPanel canCreate={can('assessment-request:create', granted)} className={ownRequestsPlacement} myRisksNeedingYou={empty ? null : myRisksNeedingYou} state={empty ? noOwnRequests : ownRequests} />}
      state={{ kind: 'ready', dashboard: failTopAlerts ? withFailedTopAlerts(shown) : shown }}
    />
  );
  return fixtureState ? <E2eUiStateBoundary state={fixtureState}>{dashboard}</E2eUiStateBoundary> : dashboard;
}
