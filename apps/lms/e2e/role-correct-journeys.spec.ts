import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { journeyEnabled, protocolBase, seed, signIn, startApiFixture, state } from './fixtures';

/*
 * Phase 10 acceptance criterion 1 (UIX-01/02): each development identity opens every module item on its own
 * class page, across every module page, and lands on a route meant for its role. Items a Tutor cannot open are
 * labelled text, never links. Destination content is covered by each destination's own spec; this spec owns the
 * item ledger, the routing and the absence of Student-only dead ends for Tutors.
 */
const id = (letter: string, n = 1) => letter.repeat(23) + String(n);
type Actor = 'student-one' | 'student-two' | 'tutor' | 'tutor-analyst';
const own: Record<Actor, { classId: string; role: 'student' | 'tutor' }> = {
  'student-one': { classId: seed.classA, role: 'student' },
  'student-two': { classId: seed.classB, role: 'student' },
  tutor: { classId: seed.classA, role: 'tutor' },
  'tutor-analyst': { classId: seed.classB, role: 'tutor' },
};
const tutors = ['tutor', 'tutor-analyst', 'tutor-student'];
const students = ['student-one', 'student-two', 'tutor-student'];

/** Two module pages with every resource type, duplicate and non-ASCII titles. */
function modulePage(classId: string, page: number) {
  const k = classId === seed.classA ? 'a' : 'b';
  return page === 1
    ? [{ documentId: id('m', 1), title: 'Week 1', description: 'Lesson one', moduleType: 'LESSON',
      onlineTests: [{ documentId: id('t', 1), title: 'Quiz été' }],
      materials: [{ documentId: id(k === 'a' ? 'c' : 'd', 1), title: 'Reading guide' }, { documentId: id(k === 'a' ? 'c' : 'd', 2), title: 'Reading guide' }],
      classRecordings: [{ documentId: id('r', 1), title: 'Lesson recording' }] }]
    : [{ documentId: id('m', 2), title: 'Week 2', description: 'Lesson two', moduleType: 'TEST',
      homeworkVideos: [{ documentId: id('v', 1), title: 'Walkthrough' }],
      writingHomeworks: [{ documentId: id('h', 1), title: 'A small challenge' }] }];
}

let server: Server | undefined;
test.beforeAll(async () => {
  if (!journeyEnabled) throw new Error('Role journeys require LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.');
  server = await startApiFixture(({ actor, url, json }) => {
    const tutor = tutors.includes(actor), student = students.includes(actor);
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: actor, functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'Classes', menuPath: 'Classes:My Classes' }, { name: 'Profile', menuPath: 'Profile:Profile' },
        ...(tutor ? [{ name: 'Preview', menuPath: 'Tests:Test Insights' }, { name: 'Marking', menuPath: 'Marking:Marking' }] : []),
        ...(student ? [{ name: 'Tests', menuPath: 'Tests:Online Tests' }] : []),
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/me/profile', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules',
        ...(tutor ? ['GET:/api/v1/lms/online_tests/{testId}/preview', 'GET:/api/v1/lms/online_tests/{testId}/score_stats', 'GET:/api/v1/lms/online_tests/{testId}/kp_cohort', 'GET:/api/v1/lms/writing_submissions/counts'] : []),
        ...(student ? ['GET:/api/v1/lms/online_tests'] : []),
      ] } });
      return true;
    }
    // lms-phase-16-student-clarity item 1: a Student's module test row joins the own-state test list by id.
    if (url.pathname === '/api/v1/lms/online_tests' && student) {
      const page = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const rows = page === 1 ? [{ documentId: id('t', 1), title: 'Quiz été', testType: 'MODULE', deliveryMode: 'ONLINE', ownAttempt: { state: 'NOT_STARTED' } }] : [];
      json({ data: rows, meta: { pagination: { page, pageSize, pageCount: 1, total: 1 } } });
      return true;
    }
    if (url.pathname === '/api/v1/lms/modules') {
      const classId = url.searchParams.get('classId') ?? '';
      const owned = Object.values(own).some(value => value.classId === classId);
      if (!owned) return false;
      const page = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const rows = [...modulePage(classId, 1), ...modulePage(classId, 2)];
      json({ data: rows.slice((page - 1) * pageSize, page * pageSize), meta: { pagination: { page, pageSize, pageCount: Math.ceil(rows.length / pageSize), total: rows.length } } });
      return true;
    }
    return false;
  });
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(async ({ request }) => { state.requests = []; state.disabled.clear(); state.appDisabled = false; await request.post(`${protocolBase}/control/refresh?fail=no`); });

/** The routes each role may be sent to from a class page. */
const studentRoute = /^\/(?:tests\/[a-z0-9]{24}|materials\/[a-z0-9]{24}|recordings\/[a-z0-9]{24}|homework-videos\/[a-z0-9]{24}|homework\/[a-z0-9]{24})$/;
// TUT-14 (Phase 17): Tutors also open their class materials and the Tutor homework page.
const tutorRoute = /^\/(?:tests\/[a-z0-9]{24}\/(?:preview|insights)|materials\/[a-z0-9]{24}|recordings\/[a-z0-9]{24}|homework-videos\/[a-z0-9]{24}|classes\/[a-z0-9]{24}\/homework\/[a-z0-9]{24})$/;
const deadEnds = /You are not enrolled|Learner details|not enrolled in a class/i;

/** UI16-07: below 768px modules with nothing to do start closed; open each one as a reader would before reading rows. */
async function openModules(page: Page) {
  const section = page.locator('section[aria-labelledby="modules-title"]');
  await expect(section.locator('[data-slot="secondary-details"]').first()).toBeAttached();
  const closed = section.locator('[data-slot="secondary-details"]:not([open])');
  await expect(async () => {
    for (let left = await closed.count(); left > 0; left--) await closed.first().locator('summary').click();
    await expect(closed).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}

async function ledger(page: Page, classId: string) {
  const items: { kind: 'link' | 'note'; text: string; href?: string; pageNumber: number }[] = [];
  // Every module is collected and put in authored order before display paging (STU-15), so both fit on page 1.
  for (const pageNumber of [1]) {
    await page.goto(`/classes/${classId}?page=${pageNumber}&pageSize=25`);
    await openModules(page);
    const modules = page.getByRole('region', { name: 'Modules' }).or(page.locator('section[aria-labelledby="modules-title"]'));
    await expect(modules.getByRole('heading', { level: 3 }).first()).toBeVisible();
    for (const link of await modules.locator('ul ul li a').all()) items.push({ kind: 'link', text: (await link.textContent()) ?? '', href: (await link.getAttribute('href')) ?? '', pageNumber });
    for (const note of await modules.locator('[data-resource-note]').all()) {
      // P13-13: a labelled non-link is a work item whose heading is the title and whose note says why.
      const title = await note.locator('xpath=ancestor::article[1]').getByRole('heading').textContent();
      items.push({ kind: 'note', text: `${title} ${await note.textContent()}`, pageNumber });
    }
  }
  return items;
}

for (const actor of Object.keys(own) as Actor[]) {
  test(`${actor}: every module item on their own class opens a page meant for their role`, async ({ page }) => {
    const { classId, role } = own[actor];
    await signIn(page, actor, '/classes');
    const items = await ledger(page, classId);
    // Ledger: 1 test, 2 materials and 1 recording in Week 1; 1 video and 1 homework in Week 2.
    const links = items.filter(item => item.kind === 'link'), notes = items.filter(item => item.kind === 'note');
    if (role === 'student') {
      expect(links.map(item => item.text)).toEqual(['Start test', 'Reading guide', 'Reading guide', 'Lesson recording', 'Walkthrough', 'A small challenge']);
      expect(notes).toEqual([]);
    } else {
      // TUT-14 (superseding P10-01/02): every item is a link meant for the Tutor; none is a labelled non-link.
      expect(links.map(item => item.text)).toEqual(['Insights: Quiz été', 'Preview: Quiz été', 'Reading guide', 'Reading guide', 'Lesson recording', 'Walkthrough', 'A small challenge']);
      expect(notes).toEqual([]);
      expect(links.find(item => item.text === 'A small challenge')?.href).toMatch(/^\/classes\/[a-z0-9]{24}\/homework\/[a-z0-9]{24}$/);
    }
    for (const item of links) {
      await page.goto(`/classes/${classId}?page=${item.pageNumber}&pageSize=25`);
      await openModules(page);
      await page.locator(`section[aria-labelledby="modules-title"] a[href="${item.href}"]`).first().click();
      await page.waitForURL(url => url.pathname === new URL(item.href!, 'http://x').pathname);
      expect(new URL(page.url()).pathname).toMatch(role === 'student' ? studentRoute : tutorRoute);
      await expect(page.locator('h1').first()).toBeVisible();
      if (role === 'tutor') expect(await page.locator('main').textContent()).not.toMatch(deadEnds);
    }
    if (role === 'tutor') {
      // A Tutor's class page reads its own class materials and announcements (TUT-14), and nothing of another class.
      expect(state.requests.filter(request => request.actor === actor && /\/lms\/(?:materials|announcements)\?/.test(request.path)
        && !request.path.includes(`classId=${classId}`))).toEqual([]);
    }
  });
}

test('a Tutor class page and Profile are accessible, labelled and free of learner wording at every width', async ({ page }) => {
  await signIn(page, 'tutor', '/classes');
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/classes/${seed.classA}`);
    await openModules(page);
    await expect(page.locator('section[aria-labelledby="modules-title"] a').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`tutor-class-${width}.png`), fullPage: true });
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Identity' })).toBeVisible();
    expect(await page.locator('main').textContent()).not.toMatch(/learner/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`tutor-profile-${width}.png`), fullPage: true });
  }
  expect(state.requests.some(request => request.actor === 'tutor' && request.path.startsWith('/api/v1/lms/me/profile'))).toBe(false);
});

test('an enrolled Student keeps learner details on Profile', async ({ page }) => {
  await signIn(page, 'student-one', '/profile');
  await expect(page.getByRole('heading', { name: 'Learner details' })).toBeVisible();
});
