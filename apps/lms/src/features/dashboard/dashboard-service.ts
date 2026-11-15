import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, routeRegistry } from '@/features/access/route-registry';
import { getClasses, type ClassesModel } from '@/features/classes/classes-service';
import type { Result } from '@/features/shell/result';

export type DashboardModel = {
  greeting: string;
  profileAllowed: boolean;
  classes: Result<ClassesModel> | undefined;
  dashboardAllowed: boolean;
};

export const getDashboard = cache(async (): Promise<Result<DashboardModel>> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return shell.status === 'unavailable' ? { status: 'unavailable', reason: 'service' } : shell;
  const dashboardAllowed = hasCapability(shell.access, routeRegistry[0]);
  if (!dashboardAllowed) return { status: 'refused' };
  const classesAllowed = dashboardAllowed && hasCapability(shell.access, routeRegistry[1]);
  const classes = classesAllowed ? await getClasses(1, 6) : undefined;
  if (classes?.status === 'expired') redirect('/sign-in?reason=session-ended');
  const name = shell.access.displayName.trim();
  return { status: 'available', data: {
    greeting: name ? `Welcome back, ${name}` : 'Welcome back',
    profileAllowed: hasCapability(shell.access, routeRegistry.find(route => route.href === '/profile')!), dashboardAllowed, classes,
  } };
});
