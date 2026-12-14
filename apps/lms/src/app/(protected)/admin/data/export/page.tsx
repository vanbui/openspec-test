import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { SignOutControl } from '@/components/shell/account-menu';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability } from '@/features/access/route-registry';
import { StatePanel } from '@/features/shell/state-panel';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { ExportForm } from '@/features/admin/exports/export-form';
import { exportContextSchema, exportKindSchema } from '@/features/admin/exports/schema';
import { exportOptions } from '@/features/admin/exports/service';

type Query = Record<string, string | string[] | undefined>;
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const raw = await searchParams;
  const query = exportContextSchema.safeParse(raw);
  const access = await getShellAccess();
  const kinds = access.status === 'available' ? exportKindSchema.options.filter(kind => hasCapability(access.access, { menuPath: 'Admin:Data:Export', operation: `POST:/api/v1/lms/admin/exports/${kind}` })) : [];
  const back = <Link className="lms-inline-link" href="/admin/data">Back to Data</Link>;
  const retry = async () => { 'use server'; return <Page searchParams={Promise.resolve(raw)} />; };
  if (access.status === 'unavailable' || access.status === 'rate-limited') return <StatePanel title="Export data" message="We couldn't load export options. Please try again." retryLabel="Retry export options" retry={retry} rateLimited={access.status === 'rate-limited'} retryAt={access.status === 'rate-limited' ? access.retryAt : undefined} />;
  if (!kinds.length) return <><PageHeader title="Access unavailable" /><UnavailableSection message="Your account does not have access to this page. If you expected access, contact your learning centre." action={<><Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link><SignOutControl /></>} /></>;
  if (!query.success) return <><PageHeader title="Export data" />{back}<UnavailableSection message="This export selection is unavailable. Return to Data and choose a class again." /></>;
  const options = await exportOptions({ baseUrl: process.env.LMS_API_BASE_URL }, query.data.classId);
  if (options.status === 'unavailable' || options.status === 'rate-limited') return <StatePanel title="Export data" message="We couldn't load export options. Please try again." retryLabel="Retry export options" retry={retry} rateLimited={options.status === 'rate-limited'} retryAt={options.status === 'rate-limited' ? options.retryAt : undefined}>{back}</StatePanel>;
  return <><PageHeader title="Export data" back={{ href: '/admin/data', label: 'Back to Data' }} />{options.status !== 'available' ? <UnavailableSection message={options.status === 'not-found' ? 'This class or academic period is no longer available. Review your selection.' : options.status === 'expired' ? 'Your session has ended. Sign in again to review the export.' : 'Your account does not have access to the required class references.'} action={<SignOutControl />} /> : !options.data.length ? <EmptyState message="No eligible classes are available. Ask the centre to check the setup." /> : <><ExportForm key={`${query.data.classId ?? ''}:${query.data.kind ?? ''}`} classes={options.data} classId={query.data.classId} initialKind={query.data.kind} kinds={kinds} />{query.data.classId && <Link className="lms-inline-link" href={`/admin/classes/${query.data.classId}`}>Back to class</Link>}</>}</>;
}
