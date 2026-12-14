import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { journeyEnabled, protocolBase, seed, signIn, startApiFixture, state } from './fixtures';

/*
 * Phase 17 (TUT-08, TUT-09, TUT-13, TUT-14; UI17-01 to UI17-07, UI17-17 to UI17-19): the Tutor gradebook, the
 * roster for one column, the Tutor Student page, the Tutor homework page and the named Insights, against the API
 * fixture. Tutor Analyst (class B) is refused class A's records with the same 404 as a missing record.
 */
const homeworkId = 'h'.repeat(24), testId = 't'.repeat(24), offlineId = 'o'.repeat(24), moduleId = 'm'.repeat(24);
const one = 'c'.repeat(24), aaron = 'd'.repeat(24), submissionId = 's'.repeat(24);
type Scenario = 'normal' | 'failure' | 'empty';
let scenario: Scenario = 'normal';
let server: Server | undefined;
const columns = [
  { columnId: homeworkId, kind: 'WRITING_HOMEWORK', title: 'Recount', moduleId, dueAt: '2026-01-10T00:00:00.000Z', maxPoints: 4 },
  { columnId: testId, kind: 'ONLINE_TEST', title: 'Fractions quiz', moduleId, dueAt: '2026-01-12T00:00:00.000Z', maxPoints: 5 },
  { columnId: offlineId, kind: 'OFFLINE_TEST', title: 'Paper test', moduleId, dueAt: null, maxPoints: null },
];
const cells = (student: string) => student === one ? [
  { columnId: homeworkId, state: 'PUBLISHED', submissionId, finalScore: 3, releasedAt: '2026-01-11T00:00:00.000Z' },
  { columnId: testId, state: 'SUBMITTED', score: 80, submittedAt: '2026-01-12T00:00:00.000Z' },
  { columnId: offlineId, state: 'OFFLINE' },
] : [{ columnId: homeworkId, state: 'NOT_SUBMITTED' }, { columnId: testId, state: 'IN_PROGRESS' }, { columnId: offlineId, state: 'OFFLINE' }];
const tutorFunctions = [{ name: 'Marking', menuPath: 'Marking:Marking' }, { name: 'Class gradebook', menuPath: 'Classes:Gradebook' }, { name: 'Test Insights', menuPath: 'Tests:Test Insights' }];
const tutorOperations = ['GET:/api/v1/lms/writing_submissions/counts', 'GET:/api/v1/lms/classes/{classId}/gradebook', 'GET:/api/v1/lms/tutor/students/{studentId}',
  'GET:/api/v1/lms/online_tests/{testId}/insights', 'GET:/api/v1/lms/online_tests/{testId}/score_stats', 'GET:/api/v1/lms/online_tests/{testId}/kp_cohort',
  'GET:/api/v1/lms/online_tests/{testId}/preview', 'GET:/api/v1/lms/writing_homeworks', 'GET:/api/v1/lms/writing_homeworks/{homeworkId}', 'GET:/api/v1/lms/announcements', 'GET:/api/v1/lms/materials'];

test.beforeAll(async () => {
  if (!journeyEnabled) throw new Error('Tutor workspace requires LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.');
  server = await startApiFixture(({ actor, url, json }) => {
    const tutor = actor === 'tutor' || actor === 'tutor-analyst';
    const linked = actor === 'tutor';
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: 'Workspace fixture person', functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'My Classes', menuPath: 'Classes:My Classes' }, ...(tutor ? tutorFunctions : []),
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules', ...(tutor ? tutorOperations : [])] } });
      return true;
    }
    const refuse = () => { json({ error: { status: 403, message: 'Forbidden' } }, 403); return true; };
    if (url.pathname === `/api/v1/lms/classes/${seed.classA}/gradebook`) {
      if (!linked) return refuse();
      if (scenario === 'failure') { json({}, 503); return true; }
      const columnId = url.searchParams.get('columnId');
      const students = scenario === 'empty' ? [] : [{ documentId: aaron, displayName: 'Aaron Extra' }, { documentId: one, displayName: 'Student One' }];
      const page = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const rows = students.slice((page - 1) * pageSize, page * pageSize).map(student => ({ student,
        cells: cells(student.documentId).filter(cell => !columnId || cell.columnId === columnId) }));
      json({ data: { class: { documentId: seed.classA, name: seed.names[seed.classA] }, columns: scenario === 'empty' ? [] : columns, rows },
        meta: { pagination: { page, pageSize, pageCount: Math.ceil(students.length / pageSize), total: students.length } } });
      return true;
    }
    if (/^\/api\/v1\/lms\/classes\/[a-z0-9]{24}\/gradebook$/.test(url.pathname)) return refuse();
    if (url.pathname.startsWith('/api/v1/lms/tutor/students/')) {
      if (!linked || !url.pathname.endsWith(one)) return refuse();
      json({ data: { student: { documentId: one, displayName: 'Student One' },
        classes: [{ class: { documentId: seed.classA, name: seed.names[seed.classA], subjectLevel: { documentId: 'l'.repeat(24), displayName: 'Year 5 Mathematics' } }, columns, cells: cells(one) }],
        testResults: [{ subjectLevel: { documentId: 'l'.repeat(24), displayName: 'Year 5 Mathematics' }, results: [{ testId, title: 'Fractions quiz', score: 80, submittedAt: '2026-01-12T00:00:00.000Z' }] }] } });
      return true;
    }
    if (url.pathname === `/api/v1/lms/online_tests/${testId}/insights`) {
      if (!linked) return refuse();
      json({ data: { test: { documentId: testId, title: 'Fractions quiz', class: { documentId: seed.classA, name: seed.names[seed.classA] }, questionCount: 2, maxPoints: 5 },
        summary: { submitted: 1, notSubmitted: 1, meanScore: 80, medianScore: 80 },
        distribution: Array.from({ length: 10 }, (_, index) => ({ from: index * 10, to: index * 10 + 10, count: index === 8 ? 1 : 0 })),
        // The server orders the lowest score first and no score last.
        students: [{ student: { documentId: one, displayName: 'Student One' }, state: 'SUBMITTED', score: 80, submittedAt: '2026-01-12T00:00:00.000Z' },
          { student: { documentId: aaron, displayName: 'Aaron Extra' }, state: 'IN_PROGRESS', score: null, submittedAt: null }],
        questions: [{ questionId: 'q'.repeat(24), order: 1, stem: 'Which fraction is larger?', knowledgePoints: [{ title: 'Comparing fractions', code: 'F1' }], correct: 1, incorrect: 0, unanswered: 0 },
          { questionId: 'r'.repeat(24), order: 2, stem: 'Add the fractions.', knowledgePoints: [], correct: 0, incorrect: 0, unanswered: 1 }] } });
      return true;
    }
    if (/^\/api\/v1\/lms\/online_tests\/[^/]+\/(?:score_stats|kp_cohort)$/.test(url.pathname)) {
      if (!linked) return refuse();
      json({ data: url.pathname.endsWith('score_stats') ? [{ count: 1, meanScore: 80, minScore: 80, maxScore: 80 }] : [] }); return true;
    }
    if (url.pathname === `/api/v1/lms/writing_homeworks/${homeworkId}`) {
      if (!linked) return refuse();
      json({ data: { documentId: homeworkId, title: 'Recount', promptText: 'Recount your weekend.', dueDate: '2026-01-10T00:00:00.000Z',
        criteria: [{ documentId: 'k'.repeat(24), name: 'Ideas', tiers: [{ points: 0, description: 'Missing' }, { points: 4, description: 'Developed' }] }] } });
      return true;
    }
    if (url.pathname === '/api/v1/lms/writing_submissions/counts') { json({ data: { submitted: 3, unreleased: 3, released: 0, toMark: 2, readyToPublish: 1 } }); return true; }
    if (url.pathname === '/api/v1/lms/announcements' || url.pathname === '/api/v1/lms/materials') {
      json({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } }); return true;
    }
    return false;
  });
});
test.beforeEach(async ({ request }) => {
  scenario = 'normal'; state.requests = []; state.disabled.clear(); state.appDisabled = false;
  await request.post(`${protocolBase}/control/refresh?fail=no`);
});
test.afterEach(() => {
  // Every Tutor read is a bearer GET; nothing is written and no Student-only read is made.
  const reads = state.requests.filter(row => row.path.startsWith('/api/v1/lms/'));
  expect(reads.every(row => row.method === 'GET' && row.bearer && !row.bridge)).toBe(true);
  expect(reads.filter(row => /\/result|\/progress\/|\/attempts/.test(row.path))).toEqual([]);
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });

const axe = async (page: import('@playwright/test').Page) => expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);

test('a Tutor finds who has not submitted from the class page, then the whole gradebook (SC1, SC2)', async ({ page }) => {
  await signIn(page, 'tutor', `/classes/${seed.classA}`);
  await expect(page.getByRole('heading', { name: 'Students', exact: true })).toBeVisible();
  await expect(page.getByText('2 Students', { exact: true })).toBeVisible();
  await page.getByLabel("Who hasn't submitted").selectOption(homeworkId);
  await page.getByRole('button', { name: 'Show Students' }).click();
  await expect(page).toHaveURL(`/classes/${seed.classA}/gradebook?column=${homeworkId}`);
  await expect(page.getByRole('heading', { name: 'Students for Recount', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Not done (1)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Aaron Extra: Not submitted' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Student One: 3 out of 4' })).toBeVisible();
  await axe(page);
  await inventoryGate(page, 'gradebook column');
  await page.getByRole('link', { name: 'Show the whole gradebook' }).click();
  const table = page.getByRole('table', { name: /gradebook/ });
  await expect(table.getByRole('columnheader', { name: /Recount/ })).toBeVisible();
  await expect(table.getByRole('rowheader', { name: 'Student One' })).toBeVisible();
  await expect(table.getByText('80%', { exact: true })).toBeVisible();
  await expect(table.getByText('In progress', { exact: true })).toBeVisible();
  await expect(table.getByText('Offline', { exact: true })).toHaveCount(2);
  await axe(page);
  await inventoryGate(page, 'gradebook');
});

test('the gradebook shows honest empty and failure states', async ({ page }) => {
  await signIn(page, 'tutor', `/classes/${seed.classA}`);
  scenario = 'empty';
  await page.goto(`/classes/${seed.classA}/gradebook`);
  await expect(page.getByText('No Students in this class yet.')).toBeVisible();
  scenario = 'failure';
  await page.goto(`/classes/${seed.classA}/gradebook`);
  await expect(page.getByText("We couldn't load the gradebook. Try again.")).toBeVisible();
  await expect(page.getByRole('link', { name: 'Retry gradebook' })).toBeVisible();
});

test("a Tutor follows one Student across their work in the shared class (TUT-09)", async ({ page }) => {
  await signIn(page, 'tutor', `/students/${one}`);
  await expect(page.getByRole('heading', { name: 'Student One', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: seed.names[seed.classA], level: 2 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Recount: 3 out of 4' })).toHaveAttribute('href', `/marking/${submissionId}`);
  await expect(page.getByRole('table', { name: /Year 5 Mathematics/ }).getByText('80%')).toBeVisible();
  await expect(page.getByText(/practice|mastery/i)).toHaveCount(0);
  await axe(page);
  await inventoryGate(page, 'tutor student');
});

test('a Tutor reads their class homework and opens its submissions (TUT-14)', async ({ page }) => {
  await signIn(page, 'tutor', `/classes/${seed.classA}/homework/${homeworkId}`);
  await expect(page.getByRole('heading', { name: 'Recount', level: 1 })).toBeVisible();
  await expect(page.getByText('Recount your weekend.')).toBeVisible();
  await expect(page.getByText('4 points: Developed')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View submissions' })).toHaveAttribute('href', `/marking?classId=${seed.classA}&homeworkId=${homeworkId}`);
  await axe(page);
  await inventoryGate(page, 'tutor homework');
});

test('Insights name the test and show its distribution, Students and questions (SC6)', async ({ page }) => {
  await signIn(page, 'tutor', `/tests/${testId}/insights`);
  await expect(page.getByRole('heading', { name: 'Fractions quiz', level: 1 })).toBeVisible();
  await expect(page.getByText(`Test insights · ${seed.names[seed.classA]}`)).toBeVisible();
  await expect(page.getByText('1 of 2')).toBeVisible();
  await expect(page.getByRole('img', { name: /Score distribution for Fractions quiz/ })).toBeVisible();
  const students = page.getByRole('table', { name: 'Students, lowest score first' });
  await expect(students.getByRole('rowheader').first()).toHaveText('Student One');
  const questions = page.getByRole('table', { name: 'Correct, incorrect and unanswered per question' });
  await expect(questions.getByRole('rowheader', { name: '1. Which fraction is larger?' })).toBeVisible();
  await expect(questions.getByText('100%')).toBeVisible();
  await axe(page);
});

test('Tutor Analyst cannot open Tutor One’s gradebook, Student, homework or insights (SC7)', async ({ page }) => {
  await signIn(page, 'tutor-analyst', '/dashboard');
  for (const path of [`/classes/${seed.classA}/gradebook`, `/students/${one}`, `/classes/${seed.classA}/homework/${homeworkId}`, `/tests/${testId}/insights`]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByText(/Student One|Aaron Extra|Recount your weekend|Fractions quiz/)).toHaveCount(0);
  }
});

/* Phase 18 (NAV-02, NAV-04; SC2, SC3, SC5): the Tutor's role navigation, Home and the Students and Tests pages. */
const openNav = async (page: import('@playwright/test').Page) => {
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  return page.getByRole('navigation', { name: 'Main navigation' }).filter({ visible: true });
};

test('NAV-02: a Tutor navigates by Home, Marking, Classes, Students and Tests; Profile is not a navigation entry', async ({ page }) => {
  await signIn(page, 'tutor', '/dashboard');
  const nav = await openNav(page);
  await expect(nav.getByRole('link')).toHaveText(['Home', 'Marking', 'Classes', 'Students', 'Tests']);
  await expect(nav.getByText('Teach', { exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Profile', exact: true })).toHaveCount(0);
});

test('NAV-04: Tutor Home shows Today, Marking figures and Students to follow up, each linking on', async ({ page }) => {
  await signIn(page, 'tutor', '/dashboard');
  await expect(page.getByRole('heading', { level: 2, name: 'Students to follow up' })).toBeVisible();
  expect(await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents()).toEqual(['Today', 'Marking', 'Students to follow up', 'Your classes']);
  await expect(page.getByRole('region', { name: 'Today' })).toContainText(/No classes today\.|Monday afternoon/);
  await expect(page.getByRole('region', { name: 'Today' })).toContainText('Based on each class’s usual day.');
  const marking = page.getByRole('region', { name: 'Marking' });
  await expect(marking.getByRole('link', { name: '2 to mark', exact: true })).toHaveAttribute('href', '/marking?state=to-mark');
  await expect(marking.getByRole('link', { name: '1 ready to publish', exact: true })).toHaveAttribute('href', '/marking?state=ready-to-publish');
  const followUp = page.getByRole('region', { name: 'Students to follow up' });
  // Aaron's recount was due 10 January and is not submitted; an in-progress test is not a reason.
  await expect(followUp.getByRole('link', { name: 'Aaron Extra', exact: true })).toHaveAttribute('href', `/students/${aaron}?classId=${seed.classA}`);
  await expect(followUp).toContainText('1 overdue homework');
  await expect(followUp.getByRole('link', { name: 'Student One', exact: true })).toHaveCount(0);
  await inventoryGate(page, 'tutor home');
});

test('SC2: Home, then Students, then the Student page: two clicks', async ({ page }) => {
  await signIn(page, 'tutor', '/dashboard');
  const nav = await openNav(page);
  await nav.getByRole('link', { name: 'Students', exact: true }).click();
  await expect(page).toHaveURL(/\/students$/);
  const list = page.getByRole('list', { name: 'Students' });
  await expect(list.getByRole('heading')).toHaveText(['Aaron Extra', 'Student One']);
  await expect(list.getByRole('listitem').first()).toContainText('1 overdue homework');
  await inventoryGate(page, 'tutor students');
  await list.getByRole('link', { name: 'Student One', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/students/${one}\\?classId=${seed.classA}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Student One' })).toBeVisible();
  const current = (await openNav(page)).locator('[aria-current="page"]');
  await expect(current).toHaveText('Students');
});

test('Students filters by name and by follow-up without script', async ({ page }) => {
  await signIn(page, 'tutor', '/students');
  await page.goto('/students?followUp=1');
  await expect(page.getByRole('list', { name: 'Students' }).getByRole('heading')).toHaveText(['Aaron Extra']);
  await expect(page.getByLabel('Needs follow-up only')).toBeChecked();
  await page.goto('/students?q=one');
  await expect(page.getByRole('list', { name: 'Students' }).getByRole('heading')).toHaveText(['Student One']);
  await page.goto('/students?q=nobody');
  await expect(page.getByRole('heading', { name: 'No Students match' })).toBeVisible();
});

test('Tests lists each class’s tests with Preview and Insights; offline tests have no links', async ({ page }) => {
  await signIn(page, 'tutor', '/teaching/tests');
  await expect(page.getByRole('heading', { level: 2, name: seed.names[seed.classA] })).toBeVisible();
  const list = page.getByRole('list', { name: `Tests in ${seed.names[seed.classA]}` });
  await expect(list.getByRole('heading')).toHaveText(['Fractions quiz', 'Paper test']);
  await expect(list.getByRole('link', { name: 'Preview: Fractions quiz' })).toHaveAttribute('href', `/tests/${testId}/preview`);
  await expect(list.getByRole('link', { name: 'Insights: Fractions quiz' })).toHaveAttribute('href', `/tests/${testId}/insights`);
  await expect(list.getByRole('listitem').nth(1).getByRole('link')).toHaveCount(0);
  await inventoryGate(page, 'tutor tests');
  await list.getByRole('link', { name: 'Insights: Fractions quiz' }).click();
  await expect((await openNav(page)).locator('[aria-current="page"]')).toHaveText('Tests');
});

test('Tutor Analyst sees none of Tutor One’s Students or tests on Home, Students or Tests', async ({ page }) => {
  await signIn(page, 'tutor-analyst', '/dashboard');
  await expect(page.getByRole('heading', { level: 2, name: 'Students to follow up' })).toBeVisible();
  for (const path of ['/dashboard', '/students', '/teaching/tests']) {
    await page.goto(path);
    await expect(page.getByRole('main').getByText(/Student One|Aaron Extra|Fractions quiz|Paper test/)).toHaveCount(0);
  }
});

// Phase evidence only: runs when LMS_PHASE_SCREENSHOT_DIR names an absolute evidence directory.
test('screenshots: Phase 18 Tutor navigation, Home, Students and Tests', async ({ page }, info) => {
  const directory = process.env.LMS_PHASE_SCREENSHOT_DIR;
  test.skip(!directory, 'Set LMS_PHASE_SCREENSHOT_DIR to capture phase evidence.');
  const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await signIn(page, 'tutor', '/dashboard');
  for (const [name, path] of [['home', '/dashboard'], ['students', '/students'], ['tests', '/teaching/tests']] as const) {
    await page.goto(path);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__tutor-${name}.png`, fullPage: true, animations: 'disabled' });
  }
  await openNav(page);
  await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__tutor-navigation.png`, animations: 'disabled' });
  expect(errors).toEqual([]);
});
