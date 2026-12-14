import 'server-only';
import { cache } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import { getMembership } from '@/features/access/membership-service';
import { hasStudentNavigation } from '@/features/access/membership-schema';
import { hasCapability, rollCapability } from '@/features/access/route-registry';
import { getTutorRosters } from '@/features/tutor/roster-service';

/**
 * Which sessions offer "Take the roll" (UX only; Strapi decides the roll itself). A Tutor without Student enrolment
 * reads only tutored classes' sessions, so all of them; a person with both roles reads their own classes too, so only
 * the classes they tutor.
 */
export const rollTargets = cache(async (returnTo: string): Promise<ReadonlySet<string> | 'all' | undefined> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasCapability(shell.access, rollCapability)) return undefined;
  if (!hasStudentNavigation(await getMembership())) return 'all';
  const rosters = await getTutorRosters(returnTo);
  return rosters.applicable ? new Set(rosters.rosters.map(roster => roster.classId)) : undefined;
});
