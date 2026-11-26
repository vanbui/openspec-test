import type { EffectiveAccess } from './access-schema';
import { hasStudentNavigation, type MembershipResult } from './membership-schema';

export const previewCapability = { menuPath: 'Tests:Test Insights', operation: 'GET:/api/v1/lms/online_tests/{testId}/preview' } as const;

export const markingCapability = { menuPath: 'Marking:Marking', operation: 'GET:/api/v1/lms/writing_submissions/counts' } as const;
export const markingDetailCapability = { menuPath: 'Marking:Marking Workspace', operation: 'GET:/api/v1/lms/writing_submissions/{submissionId}' } as const;
export const markingSaveCapability = { menuPath: 'Marking:Marking Workspace', operation: 'PUT:/api/v1/lms/writing_submissions/{submissionId}/marking' } as const;

export const routeRegistry = [
  { label: 'Dashboard', href: '/dashboard', menuPath: 'Dashboard:Dashboard', operation: 'GET:/api/v1/me/access' },
  { label: 'My Classes', href: '/classes', menuPath: 'Classes:My Classes', operation: 'GET:/api/v1/lms/classes' },
  { label: 'Marking', href: '/marking', ...markingCapability },
  { label: 'Homework', href: '/homework', menuPath: 'Homework:Homework', operation: 'GET:/api/v1/lms/writing_homeworks', studentOnly: true },
  { label: 'Online tests', href: '/tests', menuPath: 'Tests:Online Tests', operation: 'GET:/api/v1/lms/online_tests', studentOnly: true },
  { label: 'Practice', href: '/practice', menuPath: 'Practice:Practice', operation: 'GET:/api/v1/lms/question_sets', studentOnly: true },
  { label: 'Progress', href: '/progress', menuPath: 'Progress:Progress', operation: 'GET:/api/v1/lms/progress/mastery', studentOnly: true },
  { label: 'Profile', href: '/profile', menuPath: 'Profile:Profile', operation: 'GET:/api/v1/lms/me/profile' },
] as const;
export type NavigationEntry = (typeof routeRegistry)[number];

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

export function navigationFor(access: EffectiveAccess, membership: MembershipResult = { status: 'unavailable' }): NavigationEntry[] {
  return routeRegistry.filter(route => 'studentOnly' in route ? studentCapabilityEligible(access, membership, route) : hasCapability(access, route));
}

export function isCurrentRoute(pathname: string, href: string): boolean {
  return pathname === href || (href === '/marking' && /^\/marking\/[a-z0-9]{24}$/.test(pathname)) || (href === '/tests' && /^\/tests\/[a-z0-9]{24}(?:\/(?:result|analysis))?$/.test(pathname)) || (href === '/progress' && pathname === '/progress/mastery') || (href === '/practice' && /^\/practice\/[a-z0-9]{24}$/.test(pathname)) || (href === '/classes' && (pathname.startsWith('/classes/') || /^\/tests\/[a-z0-9]{24}\/(?:preview|insights)$/.test(pathname) || /^\/(?:announcements|materials|recordings|homework-videos)\/[a-z0-9]{24}$/.test(pathname)))
    || (href === '/homework' && (/^\/homework\/[a-z0-9]{24}$/.test(pathname) || /^\/submissions\/[a-z0-9]{24}$/.test(pathname)));
}
