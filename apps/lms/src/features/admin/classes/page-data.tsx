import 'server-only';
import { currentSession } from '@/lib/auth/session-adapter';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignOutControl } from '@/components/shell/account-menu';
import { ClassReadRecovery } from './read-recovery';
import { PageHeader } from '@/components/page/page-header';
import { UnavailableSection } from '@/features/shell/states';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, adminClassCapability, adminClassWriteCapability, adminClassTutorsCapability, adminRosterCapability, adminPeopleCapability, adminEnrolmentDetailCapability, adminEnrolmentsCapability } from '@/features/access/route-registry';
import type { Failure } from '@/features/shell/result';
import type { ClassPermissions, ClassReferences } from './schema';
import { createClassService } from './service';
export const classService = () => createClassService({ baseUrl: process.env.LMS_API_BASE_URL });
export async function classPermissions(path = '/admin/classes'): Promise<ClassPermissions> {
  const shell = await getShellAccess(); checkClassSession(shell.status, path);
  const can = (cap: { menuPath: string; operation: string }) => shell.status === 'available' && hasCapability(shell.access, cap);
  return { create: can(adminClassWriteCapability('create')), update: can(adminClassWriteCapability('update')), detail: can(adminClassCapability) };
}
export function checkClassSession(status: string, path: string) { if (status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(path)}`); }
export async function classReferences(path: string): Promise<ClassReferences> {
  const kinds = ['campuses', 'academicPeriods', 'subjectLevels'] as const;
  const results = await Promise.all(kinds.map(kind => classService().references(kind)));
  results.forEach(result => checkClassSession(result.status, path));
  return Object.fromEntries(kinds.map((kind, i) => [kind, results[i]!.status === 'available' ? results[i]!.data : 'unavailable'])) as ClassReferences;
}
export function ClassFailure({ result, title, path, label, retry }: { result: Failure; title: string; path: string; label: string; retry: string }) {
  checkClassSession(result.status, path);
  if (result.status === 'refused') return <><PageHeader title="Access unavailable" /><UnavailableSection message="Your account does not have access to this page. If you expected access, contact your learning centre." action={<><Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link><SignOutControl /></>} /></>;
  return <><PageHeader title={title} /><ClassReadRecovery label={label} retry={retry} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} rateLimited={result.status === 'rate-limited'} /></>;
}

export async function classJobPermissions() {
  const [shell, session] = await Promise.all([getShellAccess(), currentSession()]);
  const can = (cap: { menuPath: string; operation: string }) => shell.status === 'available' && hasCapability(shell.access, cap);
  return { tutors: can(adminClassTutorsCapability), roster: can(adminRosterCapability), people: can(adminPeopleCapability), review: can(adminEnrolmentDetailCapability), enrolments: can(adminEnrolmentsCapability), selfName: shell.status === 'available' ? shell.access.displayName : undefined, selfEmail: session?.email };
}
