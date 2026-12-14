import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { adminEnrolmentWriteCapability, hasCapability } from '@/features/access/route-registry';
import type { Result } from '@/features/shell/result';
import { lifecycleActions } from './lifecycle';
import { lifecycleKinds, type LifecycleKind, type LifecycleOptions } from './schema';
import { canDecide } from './model';
import { createAdminEnrolmentService } from './service';
import type { EnrolmentFilterOptions, AdminEnrolmentDetail, AdminEnrolmentPage, ClassOption, EnrolmentQuery, WaitlistReferences } from './schema';

const service = () => createAdminEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL });
const ended = (returnTo: string) => redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(returnTo)}`);

export async function getEnrolmentQueue(query: EnrolmentQuery, returnTo: string): Promise<Result<AdminEnrolmentPage>> {
  const result = await service().list(query);
  if (result.status === 'expired') ended(returnTo);
  return result;
}

export async function getEnrolmentFilterOptions(returnTo: string): Promise<EnrolmentFilterOptions> {
  const reader = service();
  const kinds = ['campuses', 'classes', 'academicPeriods'] as const;
  const results = await Promise.all(kinds.map(kind => reader.filterOptions(kind)));
  if (results.some(result => result.status === 'expired')) ended(returnTo);
  return Object.fromEntries(kinds.map((kind, index) => {
    const result = results[index]!;
    return [kind, result.status === 'available' ? result.data : 'unavailable'];
  })) as EnrolmentFilterOptions;
}

export type EnrolmentDetailModel = { enrolment: AdminEnrolmentDetail; classes: ClassOption[] | 'unavailable'; references: WaitlistReferences | 'unavailable'; options: LifecycleOptions; can: { approve: boolean; reject: boolean; contact: boolean } & Partial<Record<LifecycleKind, boolean>> };
/** The detail, the exact write grants for its controls, and class choices only when an approval is possible. */
export const getEnrolmentDetail = cache(async (enrolmentId: string, timetableDate?: string): Promise<Result<EnrolmentDetailModel>> => {
  const returnTo = `/admin/enrolments/${enrolmentId}`;
  const reader = service();
  const result = await reader.detail(enrolmentId);
  if (result.status === 'expired') ended(returnTo);
  if (result.status !== 'available') return result;
  const shell = await getShellAccess();
  const access = shell.status === 'available' ? shell.access : undefined;
  const can: EnrolmentDetailModel['can'] = {
    ...Object.fromEntries(lifecycleKinds.map(kind => [kind, Boolean(access && hasCapability(access, adminEnrolmentWriteCapability(kind)))])),
    approve: Boolean(access && hasCapability(access, adminEnrolmentWriteCapability('approve'))),
    reject: Boolean(access && hasCapability(access, adminEnrolmentWriteCapability('reject'))),
    contact: Boolean(access && hasCapability(access, adminEnrolmentWriteCapability('contact'))),
  };
  let classes: ClassOption[] | 'unavailable' = [];
  let references: WaitlistReferences | 'unavailable' = { academicPeriods: [], subjectLevels: [] };
  if (can.approve && canDecide(result.data)) {
    const options = await reader.classOptions(result.data);
    if (options.status === 'expired') ended(returnTo);
    classes = options.status === 'available' ? options.data : 'unavailable';
    const [periods, levels] = await Promise.all([reader.references('academicPeriods'), reader.references('subjectLevels')]);
    if (periods.status === 'expired' || levels.status === 'expired') ended(returnTo);
    references = periods.status === 'available' && levels.status === 'available' ? { academicPeriods: periods.data, subjectLevels: levels.data } : 'unavailable';
  }
  const active = lifecycleActions(result.data).filter(kind => can[kind]);
  let options: LifecycleOptions = { targets: [], sessions: [] };
  if (active.length) {
    const [targets, sessions] = await Promise.all([
      active.some(kind => ['place', 'bookTrial', 'transfer', 'reenrol'].includes(kind)) ? reader.targetClasses() : Promise.resolve({ status: 'available' as const, data: [] }),
      active.some(kind => ['bookTrial', 'completeTrial'].includes(kind)) ? reader.sessions(timetableDate) : Promise.resolve({ status: 'available' as const, data: [] }),
    ]);
    if (targets.status === 'expired' || sessions.status === 'expired') ended(returnTo);
    options = { targets: targets.status === 'available' ? targets.data : 'unavailable', sessions: sessions.status === 'available' ? sessions.data : 'unavailable' };
  }
  return { status: 'available', data: { enrolment: result.data, classes, references, can, options } };
});
