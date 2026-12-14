import 'server-only';
import { adminFamilyCapability, adminHistoryCapability, adminFamilyWriteCapability } from '@/features/access/route-registry';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { currentSession } from '@/lib/auth/session-adapter';
import { hasCapability, adminPeopleWriteCapability } from '@/features/access/route-registry';
import { createAdminEnrolmentService } from '../enrolments/service';
import { createPeopleService } from './service';
import type { PeoplePermissions } from './schema';
export const peopleService = () => createPeopleService({ baseUrl: process.env.LMS_API_BASE_URL });
export async function peoplePermissions(email?: string): Promise<PeoplePermissions & { selfEmail?: string }> {
  const [shell, session] = await Promise.all([getShellAccess(), currentSession()]);
  const can = (kind: 'profile' | 'grant' | 'revoke') => shell.status === 'available' && hasCapability(shell.access, adminPeopleWriteCapability(kind));
  return { profile: can('profile'), grant: can('grant'), revoke: can('revoke'), self: Boolean(email && session?.email && email.toLowerCase() === session.email.toLowerCase()), selfEmail: session?.email };
}
export function checkPeopleSession(status: string, returnTo: string) {
  if (status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(returnTo)}`);
}
export async function peopleCampuses(returnTo: string) {
  const result = await createAdminEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL }).filterOptions('campuses');
  checkPeopleSession(result.status, returnTo);
  return result.status === 'available' ? result.data : 'unavailable' as const;
}

export async function familyPermissions() {
  const [shell, session] = await Promise.all([getShellAccess(), currentSession()]);
  const can = (cap: { menuPath: string; operation: string }) => shell.status === 'available' && hasCapability(shell.access, cap);
  return { link: can(adminFamilyWriteCapability('link')), revoke: can(adminFamilyWriteCapability('revoke')), consent: can(adminFamilyWriteCapability('consent')),
    family: can(adminFamilyCapability), history: can(adminHistoryCapability), selfEmail: session?.email };
}
