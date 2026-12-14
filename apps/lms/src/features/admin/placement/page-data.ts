import 'server-only';
import { canAssignPlacement, knownSelf } from './model';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, adminEnrolmentDetailCapability, adminEnrolmentsCapability } from '@/features/access/route-registry';
import { currentSession } from '@/lib/auth/session-adapter';
import { createAdminEnrolmentService } from '../enrolments/service';
import { createPlacementService } from './service';
import { placementCapabilities, placementHref, type AssignmentQuery, type PlacementPermissions } from './schema';
export async function getPlacementPage(query: AssignmentQuery, testPage: number) {
  const [shell, session] = await Promise.all([getShellAccess(), currentSession()]);
  const canRead = (capability: { menuPath: string; operation: string }) => shell.status === 'available' && hasCapability(shell.access, capability);
  const can: PlacementPermissions = { assign: canRead(placementCapabilities.assign), send: canRead(placementCapabilities.send), revoke: canRead(placementCapabilities.revoke), tests: canRead(placementCapabilities.tests), enrolments: canRead(adminEnrolmentsCapability), detail: canRead(adminEnrolmentDetailCapability) };
  const service = createPlacementService({ baseUrl: process.env.LMS_API_BASE_URL });
  const [assignments, enrolment] = await Promise.all([service.list(query), query.enrolmentId ? createAdminEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(query.enrolmentId) : undefined]);
  const tests = enrolment?.status === 'available' && canAssignPlacement(enrolment.data) && enrolment.data.subjectLevel && can.assign
    ? await service.tests({ subjectLevelId: enrolment.data.subjectLevel.documentId, page: testPage, pageSize: 25 }) : undefined;
  if ([shell, assignments, enrolment, tests].some(result => result?.status === 'expired')) redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(placementHref(query, testPage))}`);
  // Email equality is a known-self UX check only. The service enforces both identity comparisons under locks.
  const self = enrolment?.status === 'available' && knownSelf(enrolment.data, session?.email);
  return { assignments, enrolment, tests, can, self, canComplete: canRead(placementCapabilities.complete) };
}
export type PlacementPageModel = Awaited<ReturnType<typeof getPlacementPage>>;
