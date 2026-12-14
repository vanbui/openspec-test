import type { ReactNode } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import { AppShell } from '@/components/shell/app-shell';
import { hasCapability, routeRegistry } from '@/features/access/route-registry';
import { AccessRecovery, MembershipNotice } from './error';

export const dynamic = 'force-dynamic';

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const result = await getShellAccess();
  if (result.status !== 'available') {
    return <main className="lms-content"><AccessRecovery refused={result.status === 'refused'} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} /></main>;
  }
  return <AppShell navigation={result.navigation} profileAllowed={hasCapability(result.access, routeRegistry.find(route => route.href === '/profile')!)} name={result.session.displayName} email={result.session.email} notice={result.membership.status === 'unavailable' ? <MembershipNotice /> : undefined}>{children}</AppShell>;
}
