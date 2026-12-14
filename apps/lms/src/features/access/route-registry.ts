import { placementCapabilities } from '@/features/admin/placement/schema';
import type { EffectiveAccess } from './access-schema';
import { hasStudentNavigation, type MembershipResult } from './membership-schema';

export const previewCapability = { menuPath: 'Tests:Test Insights', operation: 'GET:/api/v1/lms/online_tests/{testId}/preview' } as const;

export const markingCapability = { menuPath: 'Marking:Marking', operation: 'GET:/api/v1/lms/writing_submissions/counts' } as const;
export const markingDetailCapability = { menuPath: 'Marking:Marking Workspace', operation: 'GET:/api/v1/lms/writing_submissions/{submissionId}' } as const;
export const markingSaveCapability = { menuPath: 'Marking:Marking Workspace', operation: 'PUT:/api/v1/lms/writing_submissions/{submissionId}/marking' } as const;

export const routeRegistry = [
  { label: 'Dashboard', href: '/dashboard', menuPath: 'Dashboard:Dashboard', operation: 'GET:/api/v1/me/access' },
  { label: 'My classes', href: '/classes', menuPath: 'Classes:My Classes', operation: 'GET:/api/v1/lms/classes' },
  { label: 'Marking', href: '/marking', ...markingCapability },
  { label: 'Homework', href: '/homework', menuPath: 'Homework:Homework', operation: 'GET:/api/v1/lms/writing_homeworks', studentOnly: true },
  { label: 'Online tests', href: '/tests', menuPath: 'Tests:Online Tests', operation: 'GET:/api/v1/lms/online_tests', studentOnly: true },
  { label: 'Practice', href: '/practice', menuPath: 'Practice:Practice', operation: 'GET:/api/v1/lms/question_sets', studentOnly: true },
  { label: 'Progress', href: '/progress', menuPath: 'Progress:Progress', operation: 'GET:/api/v1/lms/progress/mastery', studentOnly: true },
  { label: 'Profile', href: '/profile', menuPath: 'Profile:Profile', operation: 'GET:/api/v1/lms/me/profile' },
] as const;

export const announcementCapability = { menuPath: 'Classes:Announcements', operation: 'GET:/api/v1/lms/announcements' } as const;

/** Integration seams only: no future route, href or control is published. */
export const futureCapabilities = [
  { menuPath: 'Classes:Materials', operation: 'GET:/api/v1/lms/materials', studentOnly: false },
  { menuPath: 'Homework:Submission', operation: 'POST:/api/v1/lms/writing_submissions', studentOnly: true },
  { menuPath: 'Submissions:Submission Details', operation: 'GET:/api/v1/lms/writing_submissions', studentOnly: false },
  { menuPath: 'Marking:Marking Workspace', operation: 'PUT:/api/v1/lms/writing_submissions/{submissionId}/marking', studentOnly: false },
] as const;

export function hasCapability(access: EffectiveAccess, capability: { menuPath: string; operation: string }): boolean {
  return access.functions.some(fn => fn.menuPath === capability.menuPath) && access.operations.includes(capability.operation);
}

export function studentCapabilityEligible(access: EffectiveAccess, membership: MembershipResult, capability: { menuPath: string; operation: string }): boolean {
  return hasStudentNavigation(membership) && hasCapability(access, capability);
}

/** P10: a Tutor without Student enrolment. Student-only pages and reads are labelled or skipped for them (UX only). */
export function isTutorWithoutEnrolment(access: EffectiveAccess, membership: MembershipResult): boolean {
  return hasCapability(access, markingCapability) && !hasStudentNavigation(membership);
}

/** The Tutor reads that back the Students and Tests navigation (Phase 17; no new grant, P18-01). */
export const gradebookNavigationCapability = { menuPath: 'Classes:Gradebook', operation: 'GET:/api/v1/lms/classes/{classId}/gradebook' } as const;
export const insightsNavigationCapability = { menuPath: 'Tests:Test Insights', operation: 'GET:/api/v1/lms/online_tests/{testId}/insights' } as const;

/** Phase 19 timetable reads (lms-phase-19-timetable-attendance items 3 to 6). */
export const timetableCapability = { menuPath: 'Timetable:My Week', operation: 'GET:/api/v1/lms/sessions' } as const;
export const rollCapability = { menuPath: 'Timetable:Roll', operation: 'GET:/api/v1/lms/sessions/{sessionId}/roll' } as const;
export const attendanceCapability = { menuPath: 'Timetable:My Attendance', operation: 'GET:/api/v1/lms/attendance' } as const;
// lms-phase-20-families-consent item 13: the Parent Role's two Functions.
export const familyCapability = { menuPath: 'Family:My Children', operation: 'GET:/api/v1/lms/me/children' } as const;
export const consentsCapability = { menuPath: 'Family:Consents', operation: 'GET:/api/v1/lms/children/{studentId}/consents' } as const;

/**
 * Phase 21 Admin reads (UI21-02). Each Admin destination needs its exact Function and read operation; Strapi still
 * rechecks Role, grant and record on every request. Only destinations whose pages exist are published.
 */
export const adminTimetableCapability = { menuPath: 'Admin:Timetable', operation: 'GET:/api/v1/lms/admin/sessions' } as const;
export const adminEnrolmentsCapability = { menuPath: 'Admin:Enrolments', operation: 'GET:/api/v1/lms/admin/enrolments' } as const;
export const adminEnrolmentDetailCapability = { menuPath: 'Admin:Enrolments', operation: 'GET:/api/v1/lms/admin/enrolments/{enrolmentId}' } as const;
/** Approval class choices come only from the approved Admin class read, under its own Function. */
export const adminClassesCapability = { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/classes' } as const;
/** Term and subject-level choices for a waitlist approval come from the approved references read (Admin:Classes). */
export const adminReferencesCapability = { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/references' } as const;
export const adminPeopleCapability = { menuPath: 'Admin:People', operation: 'GET:/api/v1/lms/admin/people' } as const;
export const adminPersonCapability = { menuPath: 'Admin:People', operation: 'GET:/api/v1/lms/admin/people/{personId}' } as const;
export const adminPeopleWriteCapability = (kind: 'profile' | 'grant' | 'revoke') => ({ menuPath: 'Admin:People', operation: kind === 'profile'
  ? 'PUT:/api/v1/lms/admin/people/{personId}/learner_profile' : `POST:/api/v1/lms/admin/people/{personId}/tutor_role${kind === 'revoke' ? '/revoke' : ''}` });
const adminEnrolmentWrites = { approve: 'approve', reject: 'reject', contact: 'family_contact', place: 'place', bookTrial: 'trial', completeTrial: 'trial_outcome', withdraw: 'withdraw', reenrol: 'reenrol', transfer: 'transfer', passwordSetup: 'password_setup' } as const;
export type AdminEnrolmentWrite = keyof typeof adminEnrolmentWrites;
/** Each decision needs its own exact operation; the queue read alone never shows a control. */
export const adminEnrolmentWriteCapability = (kind: AdminEnrolmentWrite) =>
  ({ menuPath: 'Admin:Enrolments', operation: `POST:/api/v1/lms/admin/enrolments/{enrolmentId}/${adminEnrolmentWrites[kind]}` }) as const;
/** Any Admin Function at all: the person is centre staff, so birthright Student entries do not apply without membership. */
export function hasAdminFunction(access: EffectiveAccess): boolean {
  return access.functions.some(fn => fn.menuPath.startsWith('Admin:'));
}

export const adminAuditCapability = { menuPath: 'Admin:Audit', operation: 'GET:/api/v1/lms/admin/audit_events' } as const;
export const adminImportCapability = { menuPath: 'Admin:Data:Import', operation: 'POST:/api/v1/lms/admin/imports/preview' } as const;
export const adminExportCapabilities = ['roster', 'gradebook', 'results'].map(kind => ({ menuPath: 'Admin:Data:Export', operation: `POST:/api/v1/lms/admin/exports/${kind}` }));
/** Export grants open the implemented Data destination. */
export const exportDestinationReady = true;
export function exportGranted(access: EffectiveAccess): boolean { return adminExportCapabilities.some(cap => hasCapability(access, cap)); }
export function dataPermissions(access: EffectiveAccess) {
  return { imports: hasCapability(access, adminImportCapability), exports: exportDestinationReady && exportGranted(access) };
}
export function hasAdminData(access: EffectiveAccess): boolean { const can = dataPermissions(access); return can.imports || can.exports; }

export type NavigationGroup = 'top' | 'family' | 'work' | 'learn' | 'teach' | 'admin';
export type NavigationHref = '/dashboard' | '/children' | '/marking' | '/todo' | '/results' | '/classes' | '/timetable' | '/attendance' | '/practice' | '/progress' | '/students' | '/teaching/tests'
  | '/admin/data' | '/admin/placement' | '/admin/enrolments' | '/admin/people' | '/admin/classes' | '/admin/timetable' | '/admin/audit';
export type NavigationEntry = { label: string; href: NavigationHref; group: NavigationGroup };
export const navigationGroupLabels: Record<Exclude<NavigationGroup, 'top'>, string> = { family: 'Family', work: 'Work', learn: 'Learn', teach: 'Teach', admin: 'Admin' };

const capabilityOf = (href: (typeof routeRegistry)[number]['href']) => routeRegistry.find(route => route.href === href)!;

/** A Student who may read their own homework or tests (To do and Results; P18-05). UX only: each page checks again. */
export function hasStudentWork(access: EffectiveAccess, membership: MembershipResult): boolean {
  return studentCapabilityEligible(access, membership, capabilityOf('/homework')) || studentCapabilityEligible(access, membership, capabilityOf('/tests'));
}
/** The Tutor Students and Tests pages read the Phase 17 gradebook. */
export function hasTutorDirectory(access: EffectiveAccess): boolean {
  return hasCapability(access, markingCapability) && hasCapability(access, gradebookNavigationCapability) && hasCapability(access, capabilityOf('/classes'));
}
export function hasTutorTests(access: EffectiveAccess): boolean {
  return hasTutorDirectory(access) && (hasCapability(access, previewCapability) || hasCapability(access, insightsNavigationCapability));
}

/** Role navigation (NAV-01, NAV-02; REPORT.md §6). A person with both roles sees the union, Home and the class list once. */
export function navigationFor(access: EffectiveAccess, membership: MembershipResult = { status: 'unavailable' }): NavigationEntry[] {
  const student = hasStudentNavigation(membership);
  const tutor = hasCapability(access, markingCapability);
  const entries: (NavigationEntry | false)[] = [
    hasCapability(access, capabilityOf('/dashboard')) && { label: 'Home', href: '/dashboard', group: 'top' },
    tutor && { label: 'Marking', href: '/marking', group: 'top' },
    // UI20-01: a Parent's children, before the person's other groups (the union rule).
    hasCapability(access, familyCapability) && { label: 'My children', href: '/children', group: 'family' },
    hasStudentWork(access, membership) && { label: 'To do', href: '/todo', group: 'work' },
    hasStudentWork(access, membership) && { label: 'Results', href: '/results', group: 'work' },
    // A Parent with no enrolment or Tutor role has no classes of their own (UI20-01).
    // An Administrator without membership has no classes of their own either (UI21-02).
    hasCapability(access, capabilityOf('/classes')) && (student || tutor || (!hasCapability(access, familyCapability) && !hasAdminFunction(access))) && (tutor && !student
      ? { label: 'Classes', href: '/classes', group: 'teach' } : { label: 'My classes', href: '/classes', group: 'learn' }),
    // UI19-01: Timetable once, in Learn for anyone with Student navigation, otherwise in Teach.
    // A Parent holds the Student birthright too; Timetable needs Student navigation or the Tutor role (UI20-01).
    hasCapability(access, timetableCapability) && (student || tutor) && (tutor && !student
      ? { label: 'Timetable', href: '/timetable', group: 'teach' } : { label: 'Timetable', href: '/timetable', group: 'learn' }),
    studentCapabilityEligible(access, membership, attendanceCapability) && { label: 'Attendance', href: '/attendance', group: 'learn' },
    studentCapabilityEligible(access, membership, capabilityOf('/practice')) && { label: 'Practice', href: '/practice', group: 'learn' },
    studentCapabilityEligible(access, membership, capabilityOf('/progress')) && { label: 'Progress', href: '/progress', group: 'learn' },
    hasTutorDirectory(access) && { label: 'Students', href: '/students', group: 'teach' },
    hasTutorTests(access) && { label: 'Tests', href: '/teaching/tests', group: 'teach' },
    // UI21-02: the Admin group comes last, after the person's own groups.
    hasCapability(access, adminEnrolmentsCapability) && { label: 'Enrolments', href: '/admin/enrolments', group: 'admin' },
    hasCapability(access, adminPeopleCapability) && { label: 'People', href: '/admin/people', group: 'admin' },
    hasCapability(access, adminClassesCapability) && { label: 'Admin classes', href: '/admin/classes', group: 'admin' },
    hasCapability(access, placementCapabilities.list) && { label: 'Placement', href: '/admin/placement', group: 'admin' },
    hasCapability(access, adminTimetableCapability) && { label: 'Admin timetable', href: '/admin/timetable', group: 'admin' },
    hasAdminData(access) && { label: 'Data', href: '/admin/data', group: 'admin' },
    hasCapability(access, adminAuditCapability) && { label: 'Audit', href: '/admin/audit', group: 'admin' },
  ];
  return entries.filter((entry): entry is NavigationEntry => entry !== false);
}

const id = '[a-z0-9]{24}';
const matchers: Record<NavigationHref, RegExp> = {
  '/admin/data': /^\/admin\/data(?:\/import(?:\/[a-z0-9]{24})?|\/export)?$/,
  '/admin/audit': /^\/admin\/audit$/,
  '/admin/placement': /^\/admin\/placement$/,
  '/dashboard': /^\/dashboard$/,
  '/children': new RegExp(`^/children(?:/${id}(?:/(?:timetable|work|results|attendance|progress|consents))?)?$`),
  '/marking': new RegExp(`^/marking(?:/${id})?$`),
  '/todo': new RegExp(`^/(?:todo|homework|tests)$|^/(?:homework|submissions)/${id}$|^/tests/${id}(?:/(?:result|analysis))?$`),
  '/results': /^\/results$/,
  '/students': new RegExp(`^/students(?:/${id})?$`),
  '/teaching/tests': new RegExp(`^/teaching/tests$|^/tests/${id}/(?:preview|insights)$`),
  '/classes': new RegExp(`^/classes(?:/.+)?$|^/announcements(?:/${id})?$|^/(?:materials|recordings|homework-videos)/${id}$|^/tests/${id}/(?:preview|insights)$`),
  '/timetable': new RegExp(`^/timetable(?:/sessions/${id}/roll)?$`),
  '/attendance': /^\/attendance$/,
  '/practice': new RegExp(`^/practice(?:/${id})?$`),
  '/progress': /^\/progress(?:\/mastery)?$/,
  '/admin/timetable': new RegExp(`^/admin/timetable(?:/sessions/${id}/roll)?$`),
  '/admin/classes': new RegExp(`^/admin/classes(?:/new|/${id}(?:/(?:edit|roster))?)?$`),
  '/admin/people': new RegExp(`^/admin/people(?:/${id}(?:/edit)?)?$`),
  '/admin/enrolments': new RegExp(`^/admin/enrolments(?:/${id})?$`),
};
/** Specific owners first: Tutor test pages belong to Tests when that entry is present, otherwise to the class list. */
const precedence: NavigationHref[] = ['/admin/data', '/admin/audit', '/admin/placement', '/admin/timetable', '/admin/classes', '/admin/people', '/admin/enrolments', '/children', '/teaching/tests', '/students', '/results', '/todo', '/marking', '/timetable', '/attendance', '/practice', '/progress', '/classes', '/dashboard'];

/** The one entry the pathname belongs to among the entries shown, or none (UI18-03). */
export function currentHref(pathname: string, entries: readonly NavigationEntry[]): NavigationHref | undefined {
  const shown = new Set(entries.map(entry => entry.href));
  return precedence.find(href => shown.has(href) && matchers[href].test(pathname));
}

/** Whether the pathname lies inside one entry's area, regardless of which other entries are shown. */
export function isCurrentRoute(pathname: string, href: NavigationHref): boolean {
  return matchers[href].test(pathname);
}

export const adminFamilyCapability = { menuPath: 'Admin:People', operation: 'GET:/api/v1/lms/admin/people/{personId}/family' } as const;
export const adminHistoryCapability = { menuPath: 'Admin:People', operation: 'GET:/api/v1/lms/admin/people/{personId}/history' } as const;
export const adminFamilyWriteCapability = (kind: 'link' | 'revoke' | 'consent') => ({ menuPath: 'Admin:People', operation: kind === 'revoke'
  ? 'POST:/api/v1/lms/admin/guardian_links/{linkId}/revoke' : `POST:/api/v1/lms/admin/people/{personId}/${kind === 'link' ? 'guardians' : 'consents'}` });

export const adminClassCapability = { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/classes/{classId}' } as const;
export const adminClassWriteCapability = (kind: 'create' | 'update') => ({ menuPath: 'Admin:Classes', operation: kind === 'create' ? 'POST:/api/v1/lms/admin/classes' : 'PUT:/api/v1/lms/admin/classes/{classId}' });

export const adminClassTutorsCapability = { menuPath: 'Admin:Classes', operation: 'PUT:/api/v1/lms/admin/classes/{classId}/tutors' } as const;
export const adminRosterCapability = { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/classes/{classId}/roster' } as const;
