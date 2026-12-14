import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { announcementCapability, hasCapability, hasStudentWork, markingCapability, routeRegistry, studentCapabilityEligible, familyCapability, adminEnrolmentsCapability, hasAdminFunction } from '@/features/access/route-registry';
import { createAdminEnrolmentService } from '@/features/admin/enrolments/service';
import { adminQueues, HOME_QUEUE_SIZE, type AdminQueueKind } from '@/features/admin/enrolments/model';
import type { AdminEnrolmentPage } from '@/features/admin/enrolments/schema';
import { hasStudentNavigation } from '@/features/access/membership-schema';
import { createAnnouncementService, type AnnouncementPage } from '@/features/announcements/announcement-service';
import { getMarkingCounts } from '@/features/marking/marking-service';
import { getWorkInventory, type WorkInventory } from '@/features/work/work-service';
import { selectNews, NEWS_LIMIT, type NewsItem } from './next-up';
import { getClasses, type ClassesModel } from '@/features/classes/classes-service';
import { currentClasses } from './dashboard-model';
import type { Result } from '@/features/shell/result';

/** Home reads at most this many classes (P18-20); more says so rather than reading every page on each visit. */
export const HOME_CLASS_LIMIT = 25;
export type HomeRole = { student: boolean; tutor: boolean; parent?: boolean; admin?: boolean };
export type DashboardModel = {
  greeting: string;
  intro: string;
  role: HomeRole;
  classes: Result<ClassesModel> | undefined;
  dashboardAllowed: boolean;
};

const classIdOf = (href: string | undefined) => {
  const id = href?.startsWith('/classes/') ? href.slice('/classes/'.length) : undefined;
  return id && /^[a-z0-9]{24}$/.test(id) ? id : undefined;
};
const expired = () => redirect('/sign-in?reason=session-ended&returnTo=%2Fdashboard');

export const getDashboard = cache(async (): Promise<Result<DashboardModel>> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return shell.status === 'unavailable' ? { status: 'unavailable', reason: 'service' } : shell;
  const dashboardAllowed = hasCapability(shell.access, routeRegistry[0]);
  if (!dashboardAllowed) return { status: 'refused' };
  const student = hasStudentNavigation(shell.membership), tutor = hasCapability(shell.access, markingCapability);
  // UI20-02: a Parent holds the Student birthright too; their Home lists classes only when they are also enrolled or a Tutor.
  const parent = hasCapability(shell.access, familyCapability);
  // UI21-02: an Administrator without membership has no classes of their own either.
  const admin = hasAdminFunction(shell.access);
  const classesAllowed = hasCapability(shell.access, routeRegistry[1]) && (student || tutor || (!parent && !admin));
  const classes = classesAllowed ? await getClasses(1, HOME_CLASS_LIMIT) : undefined;
  if (classes?.status === 'expired') expired();
  const name = shell.access.displayName.trim();
  const role = { student, tutor, ...(parent ? { parent } : {}), ...(admin ? { admin } : {}) };
  return { status: 'available', data: {
    greeting: name ? `Welcome back, ${name}` : 'Welcome back',
    intro: admin && !student && !tutor && !parent ? 'Here’s the centre’s enrolment work.' : role.tutor && !role.student ? 'Here’s your teaching day.' : parent && !student ? 'Here’s how your children are going.' : 'Here’s your week.',
    role, dashboardAllowed, classes,
  } };
});


/** The Student's own work, read once and shared by Due this week, Came back and Results. */
export const getStudentWork = cache(async (): Promise<WorkInventory | undefined> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasStudentWork(shell.access, shell.membership)) return undefined;
  return getWorkInventory();
});

export type NewsModel = { applicable: boolean; items: NewsItem[]; total: number; incomplete: boolean };
type SourceOutcome<T> = { data?: T; failed: boolean };
const NOT_APPLICABLE = new Set(['refused', 'for-students', 'unenrolled', 'membership-unavailable', 'not-found']);
function outcome<T>(result: { status: string; data?: T }): SourceOutcome<T> {
  if (result.status === 'available') return { data: result.data, failed: false };
  if (result.status === 'expired') expired();
  return { failed: !NOT_APPLICABLE.has(result.status) };
}

/** News (P18-11): each current class's announcements, read only with the Student announcement capability. */
export const getNews = cache(async (): Promise<NewsModel> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !studentCapabilityEligible(shell.access, shell.membership, announcementCapability)) return { applicable: false, items: [], total: 0, incomplete: false };
  const classes = await getClasses(1, HOME_CLASS_LIMIT);
  if (classes.status === 'expired') expired();
  const rows = classes.status === 'available' ? currentClasses(classes.data.classes).current.flatMap(row => { const id = classIdOf(row.href); return id ? [{ id, title: row.title }] : []; }) : [];
  const service = createAnnouncementService({ baseUrl: process.env.LMS_API_BASE_URL });
  const results = await Promise.all(rows.map(row => service.list(row.id).then(outcome<AnnouncementPage>)));
  const items = selectNews(rows.flatMap((row, index) => { const page = results[index]?.data; return page ? [{ classId: row.id, classTitle: row.title, rows: page.rows }] : []; }), new Date());
  return { applicable: true, items: items.slice(0, NEWS_LIMIT), total: items.length,
    incomplete: (classes.status !== 'available' && classes.status !== 'refused') || results.some(result => result.failed) };
});

export type ToMarkModel = { applicable: boolean; classes: { classId: string; title: string; count?: number }[]; totals?: { toMark: number; readyToPublish: number } };
/** Tutor Home "Marking" (P18-18): the queue's two figures across all tutored classes, then To mark per current class. */
export const getToMark = cache(async (): Promise<ToMarkModel> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasCapability(shell.access, markingCapability) || !hasCapability(shell.access, routeRegistry[1])) return { applicable: false, classes: [] };
  const [classes, totals] = await Promise.all([getClasses(1, HOME_CLASS_LIMIT), getMarkingCounts({})]);
  if (classes.status === 'expired' || totals.status === 'expired') expired();
  const totalFigures = totals.status === 'available' ? { toMark: totals.data.toMark, readyToPublish: totals.data.readyToPublish } : undefined;
  if (classes.status !== 'available') return { applicable: true, classes: [], ...(totalFigures ? { totals: totalFigures } : {}) };
  const rows = currentClasses(classes.data.classes).current.flatMap(row => { const id = classIdOf(row.href); return id ? [{ classId: id, title: row.title }] : []; });
  const counts = await Promise.all(rows.map(row => getMarkingCounts({ classId: row.classId })));
  // A refused count means the class is not one this actor tutors (an enrolled Tutor's own classes): leave it out.
  const withCounts = rows.flatMap((row, index) => { const result = counts[index];
    if (result.status === 'refused' || result.status === 'not-found') return [];
    if (result.status === 'expired') expired();
    return [{ ...row, ...(result.status === 'available' ? { count: result.data.toMark } : {}) }]; });
  return { applicable: true, classes: withCounts, ...(totalFigures ? { totals: totalFigures } : {}) };
});

export type AdminQueueModel = { applicable: false } | { applicable: true; result: Result<AdminEnrolmentPage> };
/**
 * Admin Home (UI21-03): pending decisions and outstanding family contact, each its own approved list read with five
 * rows and the server's total. A person without the enrolment read issues neither request.
 */
export const getAdminQueue = cache(async (kind: AdminQueueKind): Promise<AdminQueueModel> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasCapability(shell.access, adminEnrolmentsCapability)) return { applicable: false };
  const result = await createAdminEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL }).list({ ...adminQueues[kind].query, page: 1, pageSize: HOME_QUEUE_SIZE });
  if (result.status === 'expired') expired();
  return { applicable: true, result };
});
