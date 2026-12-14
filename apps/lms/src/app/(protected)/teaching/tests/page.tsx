import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { WorkList } from '@/components/page/work-list';
import { LocalTime } from '@/components/page/local-time';
import { EmptyState, FailureNotice } from '@/features/shell/states';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, hasTutorTests, insightsNavigationCapability, previewCapability } from '@/features/access/route-registry';
import { getTutorRosters } from '@/features/tutor/roster-service';
import { classTests } from '@/features/tutor/roster-model';

/** Tests (P18-22, UI18-18): every test across the Tutor's current classes, grouped by class, with Preview and Insights. */
export default async function TeachingTestsPage() {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasTutorTests(shell.access)) notFound();
  const rosters = await getTutorRosters('/teaching/tests');
  if (!rosters.applicable) notFound();
  const preview = hasCapability(shell.access, previewCapability), insights = hasCapability(shell.access, insightsNavigationCapability);
  const groups = classTests(rosters.rosters).filter(group => group.tests.length > 0);
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader title="Tests" lead="Tests in your classes this term, with preview and insights." headingTabIndex={-1} />
    {rosters.failedClasses > 0 && <FailureNotice message={`We couldn’t load ${rosters.failedClasses} of your classes. Please try again.`}><Link className="lms-inline-link" href="/teaching/tests" prefetch={false}>Retry tests</Link></FailureNotice>}
    {rosters.truncated && <p className="lms-metadata">Showing tests in 25 of your classes.</p>}
    {groups.length === 0 ? rosters.failedClasses === 0 && !rosters.truncated && <EmptyState title="No tests yet" message="Your classes have no online tests yet." />
      : groups.map(group => <section key={group.classId} aria-labelledby={`tests-${group.classId}`} className="grid gap-3">
        <h2 id={`tests-${group.classId}`} className="lms-section-title">{group.className}</h2>
        <WorkList label={`Tests in ${group.className}`} headingLevel={3} items={group.tests.map(test => {
          const online = test.kind === 'ONLINE_TEST';
          // The kind label already says "Online test"; an offline test says so in its note instead (WR-07).
          return { key: test.columnId, kind: 'test' as const, title: test.title, ...(online ? {} : { note: 'Offline test: no preview or insights.' }),
            due: test.dueAt ? <LocalTime value={test.dueAt} prefix="Due" /> : 'No due date',
            meta: online ? [
              ...(preview ? [<Link key="p" className="lms-inline-link relative z-10" href={`/tests/${test.columnId}/preview`} aria-label={`Preview: ${test.title}`}>Preview</Link>] : []),
              ...(insights ? [<Link key="i" className="lms-inline-link relative z-10" href={`/tests/${test.columnId}/insights`} aria-label={`Insights: ${test.title}`}>Insights</Link>] : []),
            ] : [] };
        })} />
      </section>)}
  </div>;
}
