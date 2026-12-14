import { createServer, type Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { journeyEnabled, privateSession, protocolBase, replaceSession, secrets, signIn } from './fixtures';

// Shell state matrix in the production build of the theme under test (UI-SPEC "Copywriting" and
// "State matrix"). A scenario API resolves the signed-in person through the protocol fixture's
// introspection, so every state is served to a real OIDC session.
type Scenario = 'normal' | 'zero' | 'many' | 'long' | 'slow' | 'rate-valid' | 'rate-invalid' | 'membership-malformed'
  | 'access-failure' | 'profile-failed' | 'modules-failed' | 'classes-malformed';
let scenario: Scenario = 'normal';
let server: Server | undefined;
const classId = 'c'.repeat(24);
const longName = 'An exceptionally long class name for wrapping '.repeat(6).trim();

async function actorFor(token: string | undefined) {
  if (!token) return undefined;
  const body = await (await fetch(`${protocolBase}/control/introspect`, { method: 'POST', body: token })).json() as { active: boolean; actor?: string };
  return body.active ? body.actor : undefined;
}

test.beforeAll(async () => {
  if (!journeyEnabled) return;
  const base = new URL(process.env.LMS_API_BASE_URL ?? '');
  if (base.hostname !== '127.0.0.1' || ['3001', '3901', ''].includes(base.port)) throw new Error('States fixture requires an isolated loopback API base.');
  server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Type', 'application/json');
    const json = (data: unknown, status = 200) => { response.writeHead(status); response.end(JSON.stringify(data)); };
    const actor = await actorFor(request.headers.authorization?.replace(/^Bearer /, ''));
    if (!actor) return json({}, 403);
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/api/v1/me/access') {
      if (scenario === 'access-failure') return json({ private: 'guardian secret' }, 503);
      return json({ data: { displayName: 'Student One', functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'My Classes', menuPath: 'Classes:My Classes' }, { name: 'Profile', menuPath: 'Profile:Profile' },
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/me/profile', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules'] } });
    }
    if (url.pathname === '/api/v1/lms/me/membership') return scenario === 'membership-malformed' ? json({ data: { hasStudentEnrolment: 'yes' } }) : json({ data: { hasStudentEnrolment: true } });
    if (url.pathname === '/api/v1/lms/me/profile') return scenario === 'profile-failed' ? json({ private: 'guardian secret' }, 503) : json({ data: { contactPhone: '0400000000', points: 3 } });
    const row = (id: string, index = 0) => ({ documentId: id, className: scenario === 'long' ? longName : `State class ${index + 1}`, classDayTime: 'Tuesday morning', subjectLevel: { displayName: 'Science · Year 4' }, academicPeriod: { name: 'Term 2' }, description: 'State class description', zoomLink: 'https://meeting.example.test/state' });
    if (url.pathname.startsWith('/api/v1/lms/classes')) {
      if (scenario === 'slow') await new Promise(resolve => setTimeout(resolve, 2500));
      if (scenario === 'rate-valid' || scenario === 'rate-invalid') {
        response.setHeader('Retry-After', scenario === 'rate-valid' ? '120' : 'soon');
        return json({ error: { status: 429 } }, 429);
      }
      if (scenario === 'classes-malformed') return json({ data: [{ documentId: 42 }], meta: {} });
      if (url.pathname !== '/api/v1/lms/classes') {
        const target = url.pathname.split('/').pop() ?? '';
        if (target === classId) return json({ data: row(classId) });
        // The many-classes list serves its own rows; anything else is an unknown class.
        return scenario === 'many' && /^d{3,}\d+$/.test(target) && target.length === 24 ? json({ data: row(target, Number(target.replace(/^d+/, '')) - 1) }) : json({ error: { status: 404 } }, 404);
      }
      const page = Number(url.searchParams.get('page') ?? 1); const pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const total = scenario === 'zero' ? 0 : scenario === 'many' ? 30 : 1;
      const count = Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize));
      const data = Array.from({ length: count }, (_, index) => row(total === 1 ? classId : String((page - 1) * pageSize + index + 1).padStart(24, 'd'), (page - 1) * pageSize + index));
      return json({ data, meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } });
    }
    if (url.pathname === '/api/v1/lms/modules') {
      if (scenario === 'modules-failed') return json({ private: 'private material' }, 503);
      return json({ data: [{ documentId: 'm'.repeat(24), title: 'State module', description: 'Module summary', moduleType: 'LESSON' }], meta: { pagination: { page: Number(url.searchParams.get('page') ?? 1), pageSize: Number(url.searchParams.get('pageSize') ?? 25), pageCount: 1, total: 1 } } });
    }
    return json({}, 404);
  });
  await new Promise<void>((resolve, reject) => { server!.once('error', reject); server!.listen(Number(base.port), base.hostname, resolve); });
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(() => { scenario = 'normal'; });

async function expectPrivateFree(page: Page) {
  for (const secret of secrets) await expect(page.getByRole('main')).not.toContainText(secret);
}
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test.describe('shell state matrix', () => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC protocol and journey API fixtures.');

  for (const state of ['zero', 'normal', 'many'] as const) {
    test(`classes ${state === 'normal' ? 'one' : state} state on dashboard and My classes`, async ({ page }) => {
      scenario = state; await signIn(page, 'student-one');
      // Phase 18 (P18-20): Home lists up to 25 current classes in Your classes; Next class links to one of them as well.
      const homeCards = page.getByRole('region', { name: 'Your classes' }).getByRole('link', { name: /State class/ });
      await expect(homeCards).toHaveCount(state === 'zero' ? 0 : state === 'many' ? 25 : 1);
      const cards = page.getByRole('main').getByRole('link', { name: /State class/ });
      if (state === 'zero') await expect(page.getByRole('heading', { name: 'No classes yet' })).toBeVisible();
      await page.goto('/classes');
      await expect(cards).toHaveCount(state === 'zero' ? 0 : state === 'many' ? 25 : 1);
      await expect(page.getByRole('navigation', { name: 'Pagination' })).toHaveCount(state === 'many' ? 1 : 0);
      if (state === 'many') {
        await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible();
        await page.goto('/classes?page=9');
        await expect(page.getByText('This page of classes is unavailable. Return to the first page to continue.')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'No classes yet' })).toHaveCount(0);
      }
      expect(await noOverflow(page)).toBe(true);
    });
  }

  test('scroll position is restored when returning to a long class list', async ({ page }) => {
    scenario = 'many'; await signIn(page, 'student-one');
    await page.goto('/classes');
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 500 });
    const target = page.getByRole('main').getByRole('link', { name: 'State class 20', exact: true });
    await target.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    expect(before).toBeGreaterThan(200);
    await target.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('State class 20');
    await page.goBack();
    await expect(page).toHaveURL(/\/classes$/);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 50);
  });

  test('long names wrap without overflow at 1440, 375 and 320 px', async ({ page }) => {
    scenario = 'long'; await signIn(page, 'student-one');
    for (const width of [1440, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/dashboard', '/classes', `/classes/${classId}`]) {
        await page.goto(path);
        await expect(page.getByRole('main')).toContainText(longName);
        expect(await noOverflow(page), `${path} at ${width}px`).toBe(true);
      }
    }
  });

  test('loading shows one bounded, announced placeholder region before content', async ({ page }) => {
    await signIn(page, 'student-one');
    scenario = 'slow';
    await page.goto('/classes', { waitUntil: 'commit' });
    const region = page.locator('section[aria-busy="true"]');
    await expect(region).toHaveCount(1);
    await expect(region.getByRole('status')).toHaveText('Loading classes…');
    expect(await region.locator('[aria-hidden="true"]').count()).toBeGreaterThan(0);
    await expect(page.getByRole('main').getByRole('link', { name: /State class/ })).toHaveCount(1, { timeout: 10_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'No classes yet' })).toHaveCount(0);
  });

  test('429 with a valid Retry-After shows the wait time and withholds retry', async ({ page }) => {
    await signIn(page, 'student-one'); scenario = 'rate-valid';
    await page.goto('/classes');
    await expect(page.getByText('Please wait before trying again.', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Try again after /)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry page' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'No classes yet' })).toHaveCount(0);
  });

  test('429 without a valid Retry-After offers a manual retry only', async ({ page }) => {
    await signIn(page, 'student-one'); scenario = 'rate-invalid';
    await page.goto('/classes');
    await expect(page.getByText('Please wait a moment, then try again.', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Try again after /)).toHaveCount(0);
    const retry = page.getByRole('button', { name: 'Retry page' });
    await expect(retry).toBeVisible();
    scenario = 'normal'; await retry.click();
    await expect(page.getByRole('main').getByRole('link', { name: /State class/ })).toHaveCount(1);
  });

  test('a malformed membership answer is an enrolment failure, not an access failure', async ({ page }) => {
    scenario = 'membership-malformed'; await signIn(page, 'student-one', '/profile');
    await expect(page.getByText('We couldn’t check your enrolment. Some navigation is unavailable.')).toBeVisible();
    await expect(page.getByText('We couldn’t check your LMS access. Please try again.')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
  });

  test('an access failure withholds every page body and offers retry and sign-out', async ({ page }) => {
    await signIn(page, 'student-one'); scenario = 'access-failure';
    for (const path of ['/dashboard', '/profile', '/classes']) {
      await page.goto(path);
      await expect(page.getByText('We couldn’t check your LMS access. Please try again.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Retry access' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toHaveCount(0);
      await expectPrivateFree(page);
    }
    await expect(page.getByRole('button', { name: 'Sign out', exact: true }).first()).toBeVisible();
  });

  test('partial: identity and the class header survive independent failures', async ({ page }) => {
    scenario = 'profile-failed'; await signIn(page, 'student-one', '/profile');
    await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
    await expect(page.getByText('We couldn’t load your learner details. Please try again.')).toBeVisible();
    scenario = 'modules-failed'; await page.goto(`/classes/${classId}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('State class 1');
    await expect(page.getByText("We couldn't load your modules. Try again.")).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No modules yet' })).toHaveCount(0);
    await expectPrivateFree(page);
  });

  test('a section retry after the access token expires reloads through the refresh, not sign-out', async ({ page, context }) => {
    scenario = 'profile-failed'; await signIn(page, 'student-one', '/profile');
    const retry = page.getByRole('button', { name: 'Retry learner details' });
    await expect(retry).toBeVisible();
    // The server action skips the proxy refresh; an expired access token with a live refresh token must not end the session.
    const token = (await privateSession(context))!;
    // Background link prefetches would refresh the session before the retry; block them so only the action meets it.
    await page.route('**/*', route => route.request().headers()['next-router-prefetch'] ? route.abort() : route.fallback());
    await replaceSession(context, { ...token, accessTokenExpiresAt: Math.floor(Date.now() / 1000) - 60 });
    scenario = 'normal';
    const visited: string[] = [];
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname); });
    page.on('request', request => { if (request.isNavigationRequest() || request.headers().rsc) visited.push(new URL(request.url()).pathname); });
    await retry.click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('heading', { name: 'Learner details', exact: true })).toBeVisible();
    await expect(page.getByText('We couldn’t load your learner details. Please try again.')).toHaveCount(0);
    // The session was never ended: no navigation reached sign-in. Concurrent requests after the action can race the
    // fixture's single-use refresh tokens, so the rotated cookie itself is asserted by the journey refresh test.
    expect(visited.filter(path => path.startsWith('/sign-in'))).toEqual([]);
    await expectPrivateFree(page);
  });

  test('a malformed classes response is a failure, never an empty list', async ({ page }) => {
    await signIn(page, 'student-one'); scenario = 'classes-malformed';
    await page.goto('/classes');
    await expect(page.getByText('We couldn’t load your classes. Please try again.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No classes yet' })).toHaveCount(0);
  });

  test('unknown and malformed class identifiers read as the uniform unavailable page (QA-06)', async ({ page }) => {
    await signIn(page, 'student-one');
    for (const id of ['e'.repeat(24), 'not-a-class']) {
      expect((await page.goto(`/classes/${id}`))?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
      await expect(page.getByText("This page isn't available.", { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'View my classes' })).toBeVisible();
    }
  });
});
