/*
 * Phase 9 (QA-02, P9-04, P9-05): every page.tsx under src/app, with the actor that reaches it, the states checked,
 * and the Playwright specs that run axe on it. Each screen's spec owns the fixture API shaped for that screen, so the
 * sweep is those specs run in both themes and both viewport projects, not a second copy of their fixtures.
 * route-inventory.test.ts fails when a page has no entry, an entry has no page, or a covering spec runs no axe.
 */
export type LmsRouteState = 'populated' | 'empty' | 'error' | 'refused' | 'partial' | 'scanned' | 'confirmation' | 'stale' | 'unknown' | 'saved' | 'read-only' | 'invalid' | 'expired';
export type LmsRunMode = 'journey' | 'enrol' | 'auth';
export type LmsRouteEntry = Readonly<{
  route: string;
  actor: 'public' | 'student' | 'tutor' | 'parent' | 'admin' | 'exam';
  /** 'redirect' routes render nothing of their own; their redirect is asserted instead of an axe scan. */
  kind: 'rendered' | 'redirect';
  states: readonly LmsRouteState[];
  coveredBy: readonly string[];
  mode: LmsRunMode;
  /** Extra return-context journeys; coveredBy retains the route's owning specs. */
  additionalCoverage?: readonly string[];
}>;

const standard = ['populated', 'empty', 'refused', 'error'] as const;
const detail = ['populated', 'refused', 'error'] as const;
const student = (route: string, states: readonly LmsRouteState[] = standard): LmsRouteEntry =>
  ({ route, actor: 'student', kind: 'rendered', states, coveredBy: ['student-accessibility.spec.ts'], mode: 'journey' });

export const LMS_ROUTE_INVENTORY: readonly LmsRouteEntry[] = [
  { route: '/admin/data/import/[previewId]', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'partial', 'error', 'refused', 'read-only', 'invalid', 'expired', 'confirmation', 'stale', 'unknown', 'saved'], coveredBy: ['admin-import-preview.spec.ts', 'admin-import-commit.spec.ts'], mode: 'journey' },
  { route: '/admin/data', actor: 'admin', kind: 'rendered', states: ['populated', 'partial', 'refused', 'error'], coveredBy: ['admin-import-preview.spec.ts'], additionalCoverage: ['admin-exports.spec.ts'], mode: 'journey' },
  { route: '/admin/audit', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'partial', 'refused', 'error', 'invalid'], coveredBy: ['admin-audit.spec.ts'], additionalCoverage: ['admin-people-family.spec.ts'], mode: 'journey' },
  { route: '/admin/data/export', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'error', 'refused', 'invalid', 'unknown', 'saved', 'partial'], coveredBy: ['admin-exports.spec.ts'], mode: 'journey' },
  { route: '/admin/data/import', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error', 'unknown'], coveredBy: ['admin-import-preview.spec.ts', 'admin-import-commit.spec.ts'], mode: 'journey' },
  { route: '/', actor: 'public', kind: 'redirect', states: [], coveredBy: ['auth.spec.ts'], mode: 'auth' },
  { route: '/sign-in', actor: 'public', kind: 'rendered', states: ['populated', 'error'], coveredBy: ['accessibility.spec.ts', 'enrol.spec.ts', 'public-frame.spec.ts'], mode: 'journey' },
  { route: '/enrol', actor: 'public', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['enrol.spec.ts', 'public-frame.spec.ts'], mode: 'enrol' },
  // Phase 20 (UI20-12): the privacy notice the family form links to.
  { route: '/enrol/privacy', actor: 'public', kind: 'rendered', states: ['populated'], coveredBy: ['enrol.spec.ts', 'public-frame.spec.ts'], mode: 'enrol' },
  { route: '/exam/[token]', actor: 'exam', kind: 'rendered', states: ['populated', 'refused', 'error'], coveredBy: ['exam-link.spec.ts', 'public-frame.spec.ts', 'admin-placement.spec.ts'], mode: 'journey' },
  { route: '/dashboard', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'accessibility.spec.ts'], mode: 'journey' },
  { route: '/profile', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'accessibility.spec.ts', 'role-correct-journeys.spec.ts'], mode: 'journey' },
  { route: '/classes', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'accessibility.spec.ts'], mode: 'journey' },
  student('/classes/[classId]'),
  { route: '/todo', actor: 'student', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['student-accessibility.spec.ts', 'phase16-todo.spec.ts'], mode: 'journey' },
  // Phase 18 (P18-15): Results; refusal is the uniform 404 for a reader with no Student work capability.
  { route: '/results', actor: 'student', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['student-accessibility.spec.ts', 'phase18-student-home.spec.ts'], mode: 'journey' },
  student('/homework'),
  student('/homework/[homeworkId]', [...detail, 'partial']),
  // Plan 16-09: an owned link redirects to /homework/[homeworkId] after the server confirms ownership; foreign or forged ids are the uniform 404.
  { route: '/submissions/[submissionId]', actor: 'student', kind: 'redirect', states: [], coveredBy: ['phase16-writing.spec.ts', 'refusal-status.spec.ts'], mode: 'journey' },
  student('/tests'),
  { route: '/tests/[testId]', actor: 'student', kind: 'rendered', states: detail, coveredBy: ['student-accessibility.spec.ts', 'online-test-player.spec.ts'], mode: 'journey' },
  { route: '/tests/[testId]/result', actor: 'student', kind: 'rendered', states: [...detail, 'partial'], coveredBy: ['student-accessibility.spec.ts', 'phase16-result.spec.ts'], mode: 'journey' },
  // Plan 16-10: the old analysis link redirects to the one result after the own result is admitted; refusal is the uniform 404.
  { route: '/tests/[testId]/analysis', actor: 'student', kind: 'redirect', states: [], coveredBy: ['phase16-result.spec.ts', 'online-test-result.spec.ts'], mode: 'journey' },
  { route: '/tests/[testId]/preview', actor: 'tutor', kind: 'rendered', states: detail, coveredBy: ['tutor-tests.spec.ts'], mode: 'journey' },
  { route: '/tests/[testId]/insights', actor: 'tutor', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['tutor-tests.spec.ts'], mode: 'journey' },
  // Phase 17 Tutor pages (UI17-01).
  { route: '/classes/[classId]/gradebook', actor: 'tutor', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['tutor-workspace.spec.ts'], mode: 'journey' },
  { route: '/classes/[classId]/homework/[homeworkId]', actor: 'tutor', kind: 'rendered', states: ['populated', 'refused', 'error'], coveredBy: ['tutor-workspace.spec.ts'], mode: 'journey' },
  // Phase 18 Tutor pages (P18-21, P18-22).
  { route: '/students', actor: 'tutor', kind: 'rendered', states: ['populated', 'empty', 'refused'], coveredBy: ['tutor-workspace.spec.ts'], mode: 'journey' },
  { route: '/teaching/tests', actor: 'tutor', kind: 'rendered', states: ['populated', 'empty', 'refused'], coveredBy: ['tutor-workspace.spec.ts'], mode: 'journey' },
  { route: '/students/[studentId]', actor: 'tutor', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['tutor-workspace.spec.ts'], mode: 'journey' },
  { route: '/practice', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'phase16-practice.spec.ts'], mode: 'journey' },
  { route: '/practice/[subjectId]', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'phase16-practice.spec.ts'], mode: 'journey' },
  student('/progress', [...standard, 'partial']),
  student('/progress/mastery'),
  // Plan 16-13: all announcements from the Student's own classes; refusal is the uniform 404 (phase16-announcements.spec.ts).
  { route: '/announcements', actor: 'student', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['student-accessibility.spec.ts', 'phase16-announcements.spec.ts'], mode: 'journey' },
  { route: '/announcements/[announcementId]', actor: 'student', kind: 'rendered', states: detail, coveredBy: ['student-accessibility.spec.ts', 'phase16-announcements.spec.ts'], mode: 'journey' },
  student('/materials/[materialId]', [...detail, 'scanned']),
  student('/recordings/[recordingId]'),
  student('/homework-videos/[videoId]'),
  // Phase 19 timetable pages (UI19-01 to UI19-07).
  { route: '/timetable', actor: 'student', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['timetable.spec.ts'], mode: 'journey' },
  { route: '/timetable/sessions/[sessionId]/roll', actor: 'tutor', kind: 'rendered', states: ['populated', 'refused', 'error'], coveredBy: ['timetable.spec.ts'], mode: 'journey' },
  { route: '/attendance', actor: 'student', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['timetable.spec.ts'], mode: 'journey' },
  // Phase 20 Parent pages (UI20-03 to UI20-10); another family's child is the uniform 404.
  { route: '/children', actor: 'parent', kind: 'rendered', states: ['populated'], coveredBy: ['family.spec.ts'], mode: 'journey' },
  ...['', '/timetable', '/work', '/results', '/attendance', '/progress', '/consents'].map((tab): LmsRouteEntry =>
    ({ route: `/children/[studentId]${tab}`, actor: 'parent', kind: 'rendered', states: ['populated', 'refused'], coveredBy: ['family.spec.ts'], mode: 'journey' })),
  { route: '/admin/timetable/sessions/[sessionId]/roll', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error', 'confirmation', 'stale', 'unknown', 'saved', 'read-only'], coveredBy: ['admin-timetable.spec.ts'], mode: 'journey' },
  { route: '/admin/placement', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'partial', 'refused', 'error', 'confirmation', 'stale', 'unknown', 'saved', 'read-only'], coveredBy: ['admin-placement.spec.ts'], mode: 'journey' },
  { route: '/admin/timetable', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'partial', 'refused', 'error', 'confirmation', 'stale', 'unknown', 'saved'], coveredBy: ['admin-timetable.spec.ts'], mode: 'journey' },
  { route: '/admin/classes', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-classes.spec.ts'], mode: 'journey' },
  { route: '/admin/classes/[classId]/roster', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'partial', 'refused', 'error'], coveredBy: ['admin-classes.spec.ts'], mode: 'journey' },
  { route: '/admin/classes/new', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-classes.spec.ts'], mode: 'journey' },
  { route: '/admin/classes/[classId]', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'partial', 'refused', 'error'], coveredBy: ['admin-classes.spec.ts'], additionalCoverage: ['admin-exports.spec.ts'], mode: 'journey' },
  { route: '/admin/classes/[classId]/edit', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-classes.spec.ts'], mode: 'journey' },
  { route: '/admin/people', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-people-family.spec.ts'], mode: 'journey' },
  { route: '/admin/people/[personId]', actor: 'admin', kind: 'rendered', states: ['populated', 'refused', 'error'], coveredBy: ['admin-people-family.spec.ts'], mode: 'journey' },
  { route: '/admin/people/[personId]/family', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-people-family.spec.ts'], mode: 'journey' },
  { route: '/admin/people/[personId]/history', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-people-family.spec.ts'], additionalCoverage: ['admin-audit.spec.ts'], mode: 'journey' },
  { route: '/admin/people/[personId]/edit', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-people-family.spec.ts'], mode: 'journey' },
  // Phase 21 Admin enrolment pages (UI21-03, UI21-04); decisions and lifecycle specs own the real-backend gates.
  { route: '/admin/enrolments', actor: 'admin', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['admin-enrolment-decisions.spec.ts'], mode: 'journey' },
  { route: '/admin/enrolments/[enrolmentId]', actor: 'admin', kind: 'rendered', states: ['populated', 'refused', 'error'], coveredBy: ['admin-enrolment-decisions.spec.ts', 'admin-enrolment-lifecycle.spec.ts'], mode: 'journey' },
  { route: '/marking', actor: 'tutor', kind: 'rendered', states: standard, coveredBy: ['tutor-accessibility.spec.ts'], mode: 'journey' },
  { route: '/marking/[submissionId]', actor: 'tutor', kind: 'rendered', states: standard, coveredBy: ['tutor-accessibility.spec.ts'], mode: 'journey' },
];

/** The environment each run mode needs; the sweep runs every mode once per theme. */
export const LMS_RUN_MODE_ENV: Readonly<Record<LmsRunMode, Readonly<Record<string, string>>>> = {
  journey: { LMS_E2E_AUTH_MODE: 'oidc', LMS_E2E_JOURNEY_FIXTURE: '1' },
  enrol: { LMS_E2E_ENROL_FIXTURE: '1', LMS_API_BASE_URL: 'http://127.0.0.1:3905/api' },
  auth: {},
};

/** `src/app/(group)/a/[id]/page.tsx` → `/a/[id]`. */
export function routeOfPage(file: string): string {
  const relative = file.replace(/\\/g, '/').replace(/^.*?src\/app\//, '').replace(/(^|\/)page\.tsx$/, '');
  const segments = relative.split('/').filter(segment => segment && !/^\(.+\)$/.test(segment));
  return '/' + segments.join('/');
}
