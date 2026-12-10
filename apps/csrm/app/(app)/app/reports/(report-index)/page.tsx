import { Suspense, type ReactNode } from 'react';

import { PermissionDeniedState } from '@/components/states/states';
import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { LeadershipView, leadershipToday, readLeadershipReports } from '@/features/reports/leadership-view';
import { LeadershipViewSkeleton } from '@/features/reports/leadership-view-skeleton';
import { PrintButton } from '@/features/reports/print-button';
import { ReportIndex, ReportIndexAsAt, ReportIndexSkeleton, ReportPrintNote } from '@/features/reports/report-index';
import { listReportDefinitions } from '@/features/reports/report-service';
import { ReportsPageHeader } from '@/features/reports/reports-page-header';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { E2eUiStateBoundary, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';
import { readViewerTimeZone } from '@/lib/time/viewer-time-zone';

export const metadata = { title: 'Reports | IdamBox CSRM' };

type ReportsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Every report the leadership view composes (21-17; D-19), read when the served definitions are not known. */
const leadershipReportKeys = ['risk-trend', 'risk-exposure', 'cycle-times', 'ai-assistance'] as const;

/**
 * The analyst report index (DASH-02, D-13), led since Phase 21 (21-17; D-19; 21-UI-SPEC §3) by the leadership view. The
 * capability check comes before any read, so a Requestor, a risk owner or an Admin sees the permission state and issues
 * no analyst read (D-16, D-17, D-25). The check is presentation only: Strapi authorises every read itself, and its 403
 * renders the same state. The leadership view reads the served reports it composes, each section failing alone; the
 * page error shows only when every read fails (07 D-34). The header renders here, after the reads (the report page's
 * pattern), so `Print` shows only on a page the reads produced (X-73; pilot amendment 6), never on the permission state,
 * an error or a presentation fixture.
 */
export async function ReportIndexContent({ searchParams }: ReportsPageProps) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('assessment:review', granted)) return <IndexPage><PermissionDeniedState area="reports" /></IndexPage>;

  const result = await listReportDefinitions();
  if (result.error?.status === 403) return <IndexPage><PermissionDeniedState area="reports" /></IndexPage>;

  // The guarded presentation fixture resolves only after a successful, authorised read.
  const fixtureState = result.error ? undefined : resolveE2eUiState(await searchParams);
  if (fixtureState === 'loading') return <IndexPage><E2eUiStateBoundary state={fixtureState}><ReportIndexSkeleton leadership={<LeadershipViewSkeleton />} /></E2eUiStateBoundary></IndexPage>;
  if (fixtureState === 'error') return <IndexPage><E2eUiStateBoundary state={fixtureState}><RetryableErrorState noun="reports" /></E2eUiStateBoundary></IndexPage>;
  if (fixtureState === 'permission') return <IndexPage><E2eUiStateBoundary state={fixtureState}><PermissionDeniedState area="reports" /></E2eUiStateBoundary></IndexPage>;
  if (fixtureState === 'empty') return <IndexPage><E2eUiStateBoundary state={fixtureState}><ReportIndex definitions={[]} /></E2eUiStateBoundary></IndexPage>;

  // Only the reports the server serves are read; without the served list, each is read and Strapi authorises it.
  const reads = await readLeadershipReports(result.error ? leadershipReportKeys : result.data.map((definition) => definition.key));
  const today = leadershipToday(reads);
  if (result.error && today === null) return <IndexPage><RetryableErrorState noun="reports" /></IndexPage>;

  const index = (
    <div className="space-y-8" data-slot="report-index-page">
      {today ? <ReportIndexAsAt today={today} /> : null}
      <LeadershipView reads={reads} />
      <ReportIndex definitions={result.error ? null : result.data} />
    </div>
  );
  /*
   * 21-UI-SPEC §3.4 (X-73): the header, the as-at line and the leadership view print as one A4 document, closed by the
   * note. With no leadership figure read (no served report, or every read failed) there is nothing to print, so no Print.
   */
  return (
    <div data-report-document="" data-slot="report-index-document">
      <ReportsPageHeader action={today ? <PrintButton /> : undefined} />
      {fixtureState ? <E2eUiStateBoundary state={fixtureState}>{index}</E2eUiStateBoundary> : index}
      {today ? <ReportPrintNote printedAt={new Date().toISOString()} timeZone={await readViewerTimeZone()} today={today} /> : null}
    </div>
  );
}

/** Every state but the page the reads produced: the plain header, without `Print`. */
function IndexPage({ children }: { children: ReactNode }) {
  return (
    <>
      <ReportsPageHeader />
      {children}
    </>
  );
}

export default function ReportsPage({ searchParams }: ReportsPageProps) {
  return (
    <Suspense fallback={<><ReportsPageHeader /><ReportIndexSkeleton leadership={<LeadershipViewSkeleton />} /></>}>
      <ReportIndexContent searchParams={searchParams} />
    </Suspense>
  );
}
