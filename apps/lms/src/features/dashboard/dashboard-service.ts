import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { announcementCapability, hasCapability, markingCapability, routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { createAnnouncementService, type AnnouncementPage } from '@/features/announcements/announcement-service';
import { getMarkingCounts } from '@/features/marking/marking-service';
import { getTestList, type TestList } from '@/features/tests/test-service';
import { getHomeworkListPage, type WritingList } from '@/features/writing/writing-service';
import { selectNextUp, type NextUpItem } from './next-up';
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

export type NextUpModel = { items: NextUpItem[]; incomplete: boolean; applicable: boolean };
type SourceOutcome<T> = { data?: T; failed: boolean };
const NOT_APPLICABLE = new Set(['refused', 'for-students', 'unenrolled', 'membership-unavailable', 'not-found']);
function outcome<T>(result: { status: string; data?: T }): SourceOutcome<T> {
  if (result.status === 'available') return { data: result.data, failed: false };
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Fdashboard');
  return { failed: !NOT_APPLICABLE.has(result.status) };
}
function classIdOf(href: string | undefined) {
  const id = href?.startsWith('/classes/') ? href.slice('/classes/'.length) : undefined;
  return id && /^[a-z0-9]{24}$/.test(id) ? id : undefined;
}

/** Each source is read only with its own capability; one failed source never hides the others (P13-05). */
export const getNextUp = cache(async (): Promise<NextUpModel> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return { items: [], incomplete: false, applicable: false };
  const eligible = (href: string) => studentCapabilityEligible(shell.access, shell.membership, routeRegistry.find(route => route.href === href)!);
  const homework = eligible('/homework'), tests = eligible('/tests');
  const announcements = studentCapabilityEligible(shell.access, shell.membership, announcementCapability);
  if (!homework && !tests && !announcements) return { items: [], incomplete: false, applicable: false };
  const classes = announcements ? await getClasses(1, 6) : undefined;
  const classRows = classes?.status === 'available' ? classes.data.classes.flatMap(row => { const id = classIdOf(row.href); return id ? [{ id, title: row.title }] : []; }) : [];
  const service = createAnnouncementService({ baseUrl: process.env.LMS_API_BASE_URL });
  const [homeworkResult, testResult, ...announcementResults] = await Promise.all([
    homework ? getHomeworkListPage({}).then(outcome<WritingList>) : Promise.resolve({ failed: false } as SourceOutcome<WritingList>),
    tests ? getTestList({}).then(result => outcome<TestList>(result)) : Promise.resolve({ failed: false } as SourceOutcome<TestList>),
    ...classRows.map(row => service.list(row.id).then(outcome<AnnouncementPage>)),
  ]);
  const items = selectNextUp({
    homeworks: homeworkResult.data?.homeworks,
    tests: testResult.data?.tests,
    announcements: classRows.flatMap((row, index) => { const rows = announcementResults[index]?.data?.rows; return rows ? [{ classId: row.id, classTitle: row.title, rows }] : []; }),
  }, new Date());
  const classesFailed = !!classes && classes.status !== 'available' && classes.status !== 'refused';
  return { items, applicable: true, incomplete: homeworkResult.failed || testResult.failed || classesFailed || announcementResults.some(result => result.failed) };
});

export type ToMarkModel = { applicable: boolean; classes: { classId: string; title: string; count?: number }[]; total?: number };
/** A Tutor's "To mark" per linked class: the unpublished count from the existing counts read (P13-06). */
export const getToMark = cache(async (): Promise<ToMarkModel> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasCapability(shell.access, markingCapability) || !hasCapability(shell.access, routeRegistry[1])) return { applicable: false, classes: [] };
  const classes = await getClasses(1, 6);
  if (classes.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Fdashboard');
  if (classes.status !== 'available') return { applicable: true, classes: [] };
  const rows = classes.data.classes.flatMap(row => { const id = classIdOf(row.href); return id ? [{ classId: id, title: row.title }] : []; });
  const counts = await Promise.all(rows.map(row => getMarkingCounts({ classId: row.classId })));
  // A refused count means the class is not one this actor tutors (an enrolled Tutor's own classes): leave it out.
  const withCounts = rows.flatMap((row, index) => { const result = counts[index];
    if (result.status === 'refused' || result.status === 'not-found') return [];
    if (result.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Fdashboard');
    return [{ ...row, ...(result.status === 'available' ? { count: result.data.unreleased } : {}) }]; });
  const total = withCounts.every(row => row.count !== undefined) ? withCounts.reduce((sum, row) => sum + row.count!, 0) : undefined;
  return { applicable: true, classes: withCounts, ...(total !== undefined && withCounts.length > 0 ? { total } : {}) };
});
