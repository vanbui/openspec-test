/*
 * Phase 9 (QA-02, P9-04, P9-05): every page.tsx under src/app, with the actor that reaches it, the states checked,
 * and the Playwright specs that run axe on it. Each screen's spec owns the fixture API shaped for that screen, so the
 * sweep is those specs run in both themes and both viewport projects, not a second copy of their fixtures.
 * route-inventory.test.ts fails when a page has no entry, an entry has no page, or a covering spec runs no axe.
 */
export type LmsRouteState = 'populated' | 'empty' | 'error' | 'refused' | 'partial' | 'scanned';
export type LmsRunMode = 'journey' | 'enrol' | 'auth';
export type LmsRouteEntry = Readonly<{
  route: string;
  actor: 'public' | 'student' | 'tutor' | 'exam';
  /** 'redirect' routes render nothing of their own; their redirect is asserted instead of an axe scan. */
  kind: 'rendered' | 'redirect';
  states: readonly LmsRouteState[];
  coveredBy: readonly string[];
  mode: LmsRunMode;
}>;

const standard = ['populated', 'empty', 'refused', 'error'] as const;
const detail = ['populated', 'refused', 'error'] as const;
const student = (route: string, states: readonly LmsRouteState[] = standard): LmsRouteEntry =>
  ({ route, actor: 'student', kind: 'rendered', states, coveredBy: ['student-accessibility.spec.ts'], mode: 'journey' });

export const LMS_ROUTE_INVENTORY: readonly LmsRouteEntry[] = [
  { route: '/', actor: 'public', kind: 'redirect', states: [], coveredBy: ['auth.spec.ts'], mode: 'auth' },
  { route: '/sign-in', actor: 'public', kind: 'rendered', states: ['populated', 'error'], coveredBy: ['accessibility.spec.ts', 'enrol.spec.ts', 'public-frame.spec.ts'], mode: 'journey' },
  { route: '/enrol', actor: 'public', kind: 'rendered', states: ['populated', 'empty', 'error'], coveredBy: ['enrol.spec.ts', 'public-frame.spec.ts'], mode: 'enrol' },
  { route: '/exam/[token]', actor: 'exam', kind: 'rendered', states: ['populated', 'refused', 'error'], coveredBy: ['exam-link.spec.ts', 'public-frame.spec.ts'], mode: 'journey' },
  { route: '/dashboard', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'accessibility.spec.ts'], mode: 'journey' },
  { route: '/profile', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'accessibility.spec.ts', 'role-correct-journeys.spec.ts'], mode: 'journey' },
  { route: '/classes', actor: 'student', kind: 'rendered', states: standard, coveredBy: ['student-accessibility.spec.ts', 'accessibility.spec.ts'], mode: 'journey' },
  student('/classes/[classId]'),
  student('/homework'),
  student('/homework/[homeworkId]', [...detail, 'partial']),
  student('/submissions/[submissionId]', detail),
  student('/tests'),
  { route: '/tests/[testId]', actor: 'student', kind: 'rendered', states: detail, coveredBy: ['student-accessibility.spec.ts', 'online-test-player.spec.ts'], mode: 'journey' },
  student('/tests/[testId]/result', [...detail, 'partial']),
  student('/tests/[testId]/analysis', [...detail, 'partial']),
  { route: '/tests/[testId]/preview', actor: 'tutor', kind: 'rendered', states: detail, coveredBy: ['tutor-tests.spec.ts'], mode: 'journey' },
  { route: '/tests/[testId]/insights', actor: 'tutor', kind: 'rendered', states: ['populated', 'empty', 'refused', 'error'], coveredBy: ['tutor-tests.spec.ts'], mode: 'journey' },
  student('/practice'),
  student('/practice/[subjectId]'),
  student('/progress', [...standard, 'partial']),
  student('/progress/mastery'),
  student('/announcements/[announcementId]', detail),
  student('/materials/[materialId]', [...detail, 'scanned']),
  student('/recordings/[recordingId]'),
  student('/homework-videos/[videoId]'),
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
