import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { StatePanel } from '@/features/shell/state-panel';
import { ClassFailure } from '../classes/page-data';
import { createClassService } from '../classes/service';
import type { Reference } from '../classes/schema';
import { createAdminTimetableService } from './service';
import { TimetableView, type WeekQuery } from './timetable-view';
import { timetableHref, timetableCapability, rollCapability, type TimetableWrite } from './schema';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability } from '@/features/access/route-registry';
import { weekRange } from '@/features/timetable/timetable-model';
const options = () => ({ baseUrl: process.env.LMS_API_BASE_URL });
const checkSession = (status: string, path: string) => { if (status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(path)}`); };
async function classChoices(path: string): Promise<Reference[] | 'unavailable'> {
  const rows: Reference[] = [];
  for (let page = 1; page <= 10000; page++) {
    const result = await createClassService(options()).list({ page, pageSize: 100 }); checkSession(result.status, path);
    if (result.status !== 'available') return 'unavailable';
    rows.push(...result.data.data.map(row => ({ documentId: row.documentId, name: row.className })));
    if (!result.data.pagination.hasMore) return new Set(rows.map(row => row.documentId)).size === rows.length ? rows : 'unavailable';
    if (!result.data.data.length) return 'unavailable';
  }
  return 'unavailable';
}
export async function AdminWeek({ query }: { query: WeekQuery }) {
  const path = timetableHref(query);
  const [sessions, classes, campuses, periods, access] = await Promise.all([
    createAdminTimetableService(options()).sessions({ ...weekRange(query.week), ...(query.classId ? { classId: query.classId } : {}), ...(query.campusId ? { campusId: query.campusId } : {}) }),
    classChoices(path), createClassService(options()).references('campuses'), createClassService(options()).references('academicPeriods'), getShellAccess(),
  ]);
  checkSession(sessions.status, path); checkSession(campuses.status, path);
  if (sessions.status === 'not-found') notFound();
  if (sessions.status === 'refused' || sessions.status === 'expired') return <ClassFailure result={sessions} title="Admin timetable" path={path} label="timetable" retry="Retry timetable" />;
  async function retry() { 'use server'; return <AdminWeek query={query} />; }
  return <><PageHeader title="Admin timetable" /><TimetableView canRoll={access.status === 'available' && hasCapability(access.access, rollCapability('read')) && hasCapability(access.access, rollCapability('correct'))} query={query} now={new Date().toISOString()} permissions={access.status === 'available' ? (['generate', 'cancel', 'move', 'make-up'] as TimetableWrite[]).filter(kind => hasCapability(access.access, timetableCapability(kind))) : []} periods={periods.status === 'available' ? periods.data : 'unavailable'} classes={classes} campuses={campuses.status === 'available' ? campuses.data : 'unavailable'} rows={sessions.status === 'available' ? sessions.data : undefined}>
    {sessions.status !== 'available' && <StatePanel message="Timetable is unavailable. Try again." retryLabel="Retry timetable" retry={retry} rateLimited={sessions.status === 'rate-limited'} retryAt={sessions.status === 'rate-limited' ? sessions.retryAt : undefined} />}
  </TimetableView></>;
}
