import { createServer, type Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';

// Explicit isolated runner only. The application receives this same API base at launch.
// Browser routing cannot intercept a Server Component's private Strapi requests.
const enabled = process.env.LMS_E2E_SHELL_FIXTURE === '1' && process.env.LMS_E2E_AUTH_MODE === 'development';
let server: Server | undefined;
type Scenario = 'normal' | 'refused' | 'failure' | 'membership-unavailable' | 'membership-not-granted' | 'membership-refused' | 'profile-refused'
  | 'zero' | 'one' | 'many' | 'long' | 'unsafe-meeting' | 'modules-failed' | 'modules-zero' | 'modules-many'
  | 'classes-403' | 'classes-404' | 'classes-429' | 'classes-failed' | 'profile-absent' | 'profile-denied' | 'profile-failed';
let scenario: Scenario = 'normal';
const firstClassId = 'a'.repeat(24);
const secondClassId = 'b'.repeat(24);
const longName = 'Long class name '.repeat(20).trim();
const longSchedule = 'Monday afternoon and Wednesday evening '.repeat(15).trim();
let fixtureRequests: string[] = [];

async function signIn(page: Page, name = 'Student One') {
  await page.goto('/sign-in?returnTo=%2Fprofile');
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
}

test.beforeAll(async () => {
  if (!enabled) return;
  const base = new URL(process.env.LMS_API_BASE_URL ?? '');
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || !base.port || base.port === '3001' || base.pathname !== '/api' || base.search || base.hash || base.username || base.password) throw new Error('Shell fixture requires an isolated loopback API base.');
  server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Type', 'application/json');
    const json = (data: unknown, status = 200) => { response.writeHead(status); response.end(JSON.stringify(data)); };
    fixtureRequests.push(request.url ?? '');
    const email = request.headers['x-lms-dev-identity'];
    if (typeof email !== 'string') return json({}, 403);
    if (request.url === '/api/v1/me/access?application=lms') {
      if (scenario === 'refused') return json({}, 403);
      if (scenario === 'failure') return json({}, 503);
      return json({ data: {
        displayName: `Access name for ${email}`,
        functions: [
          { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' },
          { name: 'My Classes', menuPath: 'Classes:My Classes' },
          { name: 'Profile', menuPath: 'Profile:Profile' },
          { name: 'Unknown', menuPath: 'https://foreign.example.test' },
          { name: 'Homework', menuPath: 'Homework:Homework' },
        ],
        operations: ['GET:/api/v1/me/access', ...(scenario === 'membership-not-granted' ? [] : ['GET:/api/v1/lms/me/membership']), 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules', 'GET:/api/v1/lms/writing_homeworks', ...(scenario === 'profile-refused' ? [] : ['GET:/api/v1/lms/me/profile'])],
      } });
    }
    if (request.url === '/api/v1/lms/me/membership') {
      if (scenario === 'membership-refused') return json({}, 403);
      return scenario === 'membership-unavailable' ? json({}, 503) : json({ data: { hasStudentEnrolment: email.includes('student.') || email.includes('tutor-student') } });
    }
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/api/v1/lms/me/profile') {
      if (scenario === 'profile-absent') return json({}, 404);
      if (scenario === 'profile-denied') return json({ private: 'guardian secret' }, 403);
      if (scenario === 'profile-failed') return json({ private: 'guardian secret' }, 503);
      return json({ data: { contactPhone: '0400000000', points: 0, guardianName: 'guardian secret' } });
    }
    const second = email.includes('student.two');
    const union = email.includes('tutor-student');
    const noEnrolment = email.includes('no-enrolment');
    const ownId = second ? secondClassId : firstClassId;
    const classRow = (documentId = ownId) => ({ documentId, className: scenario === 'long' ? longName : documentId === firstClassId ? 'First own class' : 'Second own class', classDayTime: scenario === 'long' ? longSchedule : 'Monday afternoon', subjectLevel: { displayName: 'Mathematics · Year 5' }, academicPeriod: { name: 'Term 1' }, description: '<script>plain class text</script>\nSecond paragraph', zoomLink: scenario === 'unsafe-meeting' ? 'javascript:alert(1)' : 'https://meeting.example.test/join', students: [{ displayName: 'roster secret' }] });
    if (url.pathname === '/api/v1/lms/classes' || url.pathname.startsWith('/api/v1/lms/classes/')) {
      if (scenario.startsWith('classes-')) {
        const status = scenario === 'classes-403' ? 403 : scenario === 'classes-404' ? 404 : scenario === 'classes-429' ? 429 : 503;
        if (status === 429) response.setHeader('Retry-After', '0');
        return json({ private: 'foreign class secret' }, status);
      }
      if (url.pathname !== '/api/v1/lms/classes') {
        const target = url.pathname.split('/').pop();
        if (noEnrolment || (target !== ownId && !(union && target === secondClassId))) return json({ private: 'foreign class secret' }, 404);
        return json({ data: classRow(target) });
      }
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const total = noEnrolment || scenario === 'zero' ? 0 : scenario === 'many' ? 27 : union ? 2 : 1;
      const data = Array.from({ length: Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize)) }, (_, index) => classRow(union && index === 1 ? secondClassId : total > 2 ? String((page - 1) * pageSize + index + 1).padStart(24, 'c') : ownId));
      return json({ data, meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } });
    }
    if (url.pathname === '/api/v1/lms/modules') {
      if (scenario === 'modules-failed') return json({ private: 'module secret' }, 503);
      if (url.searchParams.get('classId') !== ownId && !(union && url.searchParams.get('classId') === secondClassId)) return json({}, 404);
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const total = scenario === 'modules-zero' ? 0 : scenario === 'modules-many' ? 27 : 1;
      return json({ data: Array.from({ length: Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize)) }, (_, i) => ({ documentId: ((page - 1) * pageSize + i + 1).toString(36).padStart(24, '0'), title: `Module ${(page - 1) * pageSize + i + 1}`, description: '<b>plain module text</b>', moduleType: 'LESSON', materials: [{ title: 'private material' }] })), meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } });
    }
    return json({}, 404);
  });
  await new Promise<void>((resolve, reject) => { server!.once('error', reject); server!.listen(Number(base.port), base.hostname, resolve); });
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(() => { scenario = 'normal'; fixtureRequests = []; });


test.describe('navigation', () => {
  test.skip(!enabled, 'Requires the attested development runtime and isolated shell API fixture.');
  test('profile identity, allowlisted destinations and current state', async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
    await expect(page.getByText('Your name and email come from your organisation’s sign-in.', { exact: false })).toBeVisible();
    await expect(page.getByText('lms.student.one@idambox.com', { exact: true })).toBeVisible();
    const mobile = (page.viewportSize()?.width ?? 0) < 1024;
    if (mobile) await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    // Phase 18 (NAV-01): role navigation; Profile lives in the account menu, so no entry is current on /profile.
    await expect(nav.getByRole('link')).toHaveText(['Home', 'To do', 'Results', 'My classes']);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Profile', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'To do', exact: true })).toHaveCount(1);
    await expect(page.locator('a[href^="https://foreign"]')).toHaveCount(0);
  });

  test('keyboard skip, account menu and focus return', async ({ page }) => {
    await signIn(page);
    await page.reload();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    const account = page.getByRole('button', { name: 'Account', exact: true });
    await account.click();
    await expect(page.getByRole('menu', { name: 'Account' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Profile', exact: true })).toBeFocused();
    await expect(page.getByRole('menuitem', { name: 'Profile', exact: true })).toHaveAttribute('href', '/profile');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Sign out', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(account).toBeFocused();
  });

  test('mobile drawer traps focus, dismisses and moves focus after navigation', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'Mobile drawer.');
    await signIn(page);
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    const dialog = page.getByRole('dialog', { name: 'Menu', exact: true });
    await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    // The inert background leaves the accessibility tree, so read the trigger's state through CSS.
    await expect(page.locator('.lms-mobile-menu')).toHaveAttribute('aria-expanded', 'true');
    expect(await page.locator('.lms-shell').evaluate(element => (element as HTMLElement).inert)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('link', { name: 'My classes', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(menu).toBeFocused();
    await menu.click();
    await page.locator('.lms-sheet-overlay').click({ position: { x: 350, y: 24 } });
    await expect(menu).toBeFocused();
    await menu.click();
    await dialog.getByRole('link', { name: 'My classes', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'My classes', exact: true })).toBeFocused();
    await menu.click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.lms-sidebar [aria-current="page"]')).toBeFocused();
    expect(await page.locator('.lms-shell').evaluate(element => (element as HTMLElement).inert)).toBe(false);
    expect(await page.locator('body').evaluate(element => getComputedStyle(element).overflow)).not.toBe('hidden');
  });

  for (const name of ['Tutor One', 'No enrolment fixture', 'Tutor and Student fixture']) {
    test(`common navigation survives membership for ${name}`, async ({ page }) => {
      await signIn(page, name);
      if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link')).toHaveText(name === 'Tutor and Student fixture' ? ['Home', 'To do', 'Results', 'My classes'] : ['Home', 'My classes']);
    });
  }

  test('membership unavailability preserves verified common navigation and identity', async ({ page }) => {
    scenario = 'membership-unavailable';
    await signIn(page, 'Tutor One');
    await expect(page.getByText('We couldn’t check your enrolment. Some navigation is unavailable.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry enrolment check' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
    scenario = 'normal';
    await page.getByRole('button', { name: 'Retry enrolment check' }).click();
    await expect(page.getByText('We couldn’t check your enrolment. Some navigation is unavailable.')).toHaveCount(0);
  });

  // The membership read is granted through Profile; without that grant it is not applicable, never a failure.
  for (const fault of ['membership-not-granted', 'membership-refused'] as const) {
    test(`${fault} shows no enrolment notice and keeps common navigation`, async ({ page }) => {
      scenario = fault; fixtureRequests = [];
      await signIn(page, 'Tutor One');
      await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
      await expect(page.getByText('We couldn’t check your enrolment. Some navigation is unavailable.')).toHaveCount(0);
      if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link')).toHaveText(['Home', 'My classes']);
      expect(fixtureRequests.some(url => url.startsWith('/api/v1/lms/me/membership'))).toBe(fault === 'membership-refused');
    });
  }

  for (const fault of ['refused', 'failure', 'profile-refused'] as const) {
    test(`${fault} renders safe recovery without private profile payload`, async ({ page }) => {
      scenario = fault;
      await signIn(page);
      await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toHaveCount(0);
      // Phase 18 (NAV-01): inside the shell, Sign out lives in the Account menu.
      await expect(page.getByRole('button', { name: fault === 'profile-refused' ? 'Account' : 'Sign out', exact: true }).first()).toBeVisible();
      if (fault === 'failure') {
        await expect(page.getByText('We couldn’t check your LMS access. Please try again.')).toBeVisible();
        scenario = 'normal';
        await page.getByRole('button', { name: 'Retry access' }).click();
        await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
      } else await expect(page.getByRole('heading', { name: fault === 'profile-refused' ? 'Page unavailable' : 'Access unavailable', exact: true })).toBeVisible();
      if (fault === 'refused') {
        const response = await page.reload();
        expect(await response!.text()).not.toContain('lms.student.one@idambox.com');
      }
    });
  }

  test('two users retain separate supplied identities and narrow layouts reflow', async ({ browser }) => {
    const first = await browser.newContext({ viewport: { width: 320, height: 812 } });
    const second = await browser.newContext({ viewport: { width: 320, height: 812 } });
    try {
      const one = await first.newPage(); const two = await second.newPage();
      await signIn(one); await signIn(two, 'Student Two');
      await expect(one.getByRole('main')).toContainText('lms.student.one@idambox.com');
      await expect(one.getByRole('main')).not.toContainText('lms.student.two@idambox.com');
      await expect(two.getByRole('main')).toContainText('lms.student.two@idambox.com');
      for (const page of [one, two]) expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally { await first.close(); await second.close(); }
  });
});

test.describe('scoped shell journeys', () => {
  test.skip(!enabled, 'Requires the attested development runtime and isolated shell API fixture.');

  test('authorized detail, escaped descriptions, safe external meeting and summary-only modules', async ({ page }) => {
    await signIn(page);
    await page.goto('/classes');
    const card = page.getByRole('main').getByRole('link', { name: /First own class/ });
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Join class' })).toHaveCount(0);
    await card.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('First own class');
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('My classes');
    await expect(page.getByText('<script>plain class text</script>', { exact: false })).toBeVisible();
    // Phase 16 collapses module bodies on phones; the escaped text is still rendered there.
    const moduleText = page.getByText('<b>plain module text</b>', { exact: true });
    if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(moduleText).toBeVisible(); else await expect(moduleText).toHaveCount(1);
    const meeting = page.getByRole('link', { name: 'Join class' });
    await expect(meeting).toHaveAttribute('href', 'https://meeting.example.test/join');
    await expect(meeting).toHaveAttribute('target', '_blank');
    await expect(meeting).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByText('Opens in a new tab')).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText(/roster secret|guardian secret|private material|foreign class secret/);
    expect(fixtureRequests.some(path => path.includes('/modules?') && path.includes('classId=' + firstClassId))).toBe(true);
    if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Main navigation' }).locator('[aria-current="page"]')).toHaveText('My classes');
  });

  for (const name of ['Tutor One', 'Tutor and Student fixture', 'No enrolment fixture']) {
    test(`scoped class union for ${name}`, async ({ page }) => {
      await signIn(page, name);
      await page.goto('/classes');
      if (name === 'No enrolment fixture') {
        await expect(page.getByRole('heading', { name: 'No classes yet' })).toBeVisible();
        await page.goto('/classes/' + firstClassId);
        await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
      } else {
        await expect(page.getByRole('main').getByRole('link', { name: /own class/ })).toHaveCount(name === 'Tutor and Student fixture' ? 2 : 1);
        await page.goto('/classes/' + (name === 'Tutor and Student fixture' ? secondClassId : firstClassId));
        await expect(page.getByRole('link', { name: 'Join class' })).toBeVisible();
      }
    });
  }

  test('two independent users cannot read each other’s class URLs or modules', async ({ browser, page: projectPage }) => {
    const viewport = projectPage.viewportSize() ?? { width: 1440, height: 900 };
    const first = await browser.newContext({ viewport }); const second = await browser.newContext({ viewport });
    try {
      const one = await first.newPage(); const two = await second.newPage();
      await signIn(one); await signIn(two, 'Student Two');
      for (const [page, ownId, foreignId, ownName, foreignName] of [
        [one, firstClassId, secondClassId, 'First own class', 'Second own class'],
        [two, secondClassId, firstClassId, 'Second own class', 'First own class'],
      ] as const) {
        await page.goto('/classes/' + ownId);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(ownName);
        fixtureRequests = [];
        const response = await page.goto('/classes/' + foreignId);
        await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
        await expect(page.getByRole('main')).not.toContainText(foreignName);
        expect(await response!.text()).not.toMatch(/foreign class secret|roster secret|private material/);
        expect(fixtureRequests.some(path => path.includes('/modules?'))).toBe(false);
      }
    } finally { await first.close(); await second.close(); }
  });

  test('malformed class identifier stays generic and makes no detail request', async ({ page }) => {
    await signIn(page); fixtureRequests = [];
    await page.goto('/classes/invalid');
    await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
    expect(fixtureRequests.some(path => path.includes('/classes/') || path.includes('/modules?'))).toBe(false);
  });

  for (const state of ['zero', 'one', 'many'] as const) {
    test(`dashboard and classes ${state} state`, async ({ page }) => {
      scenario = state;
      await signIn(page); await page.goto('/dashboard');
      // P18-20: Home lists up to 25 current classes (HOME_CLASS_LIMIT) in Your classes; Up next names one again.
      const expected = state === 'zero' ? 0 : state === 'one' ? 1 : 25;
      await expect(page.getByRole('region', { name: 'Your classes' }).getByRole('link', { name: /own class/ })).toHaveCount(expected);
      if (state === 'zero') await expect(page.getByRole('heading', { name: 'No classes yet' })).toBeVisible();
      expect(fixtureRequests).toContain('/api/v1/lms/classes?page=1&pageSize=25');
      await page.goto('/classes');
      await expect(page.getByRole('main').getByRole('link', { name: /own class/ })).toHaveCount(expected);
      await expect(page.getByRole('navigation', { name: 'Pagination' })).toHaveCount(state === 'many' ? 1 : 0);
      if (state === 'many') {
        await page.getByRole('link', { name: 'Next page' }).click();
        await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();
        await expect(page.getByRole('main').getByRole('link', { name: /own class/ })).toHaveCount(2);
        await page.getByRole('link', { name: 'Previous page' }).click();
        await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible();
        await page.goto('/classes?page=99');
        await expect(page.getByText('This page of classes is unavailable. Return to the first page to continue.')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'No classes yet' })).toHaveCount(0);
        await page.getByRole('link', { name: 'Back to first page' }).click();
        await expect(page).toHaveURL(/\/classes$/);
      }
    });
  }

  test('long names and schedules wrap at desktop and narrow mobile widths', async ({ page }) => {
    scenario = 'long'; await signIn(page);
    for (const width of [1440, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/dashboard', '/classes', '/classes/' + firstClassId]) {
        await page.goto(path);
        await expect(page.getByRole('main')).toContainText(longName);
        await expect(page.getByRole('main')).toContainText(longSchedule);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    }
  });

  test('unsafe meeting link omitted; module failure retries independently with header retained', async ({ page }) => {
    scenario = 'unsafe-meeting'; await signIn(page); await page.goto('/classes/' + firstClassId);
    await expect(page.getByRole('link', { name: 'Join class' })).toHaveCount(0);
    await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
    await expect(page.getByText('Meeting link not available', { exact: true })).toBeVisible();
    scenario = 'modules-failed'; await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('First own class');
    await expect(page.getByText("We couldn't load your modules. Try again.")).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No modules yet' })).toHaveCount(0);
    scenario = 'normal'; await page.getByRole('button', { name: 'Retry modules' }).click();
    await expect(page.getByRole('heading', { name: 'Module 1', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  for (const state of ['modules-zero', 'normal', 'modules-many'] as const) {
    test(`module ${state} state and pagination`, async ({ page }) => {
      scenario = state; await signIn(page); await page.goto('/classes/' + firstClassId);
      if (state === 'modules-zero') await expect(page.getByRole('heading', { name: 'No modules yet' })).toBeVisible();
      else await expect(page.getByRole('heading', { name: /^Module \d+$/ })).toHaveCount(state === 'modules-many' ? 25 : 1);
      if (state === 'modules-many') {
        await page.getByRole('link', { name: 'Next page' }).click();
        await expect(page.getByRole('heading', { name: 'Module 26', exact: true })).toBeVisible();
        await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();
      }
    });
  }

  for (const fault of ['classes-403', 'classes-404', 'classes-429', 'classes-failed'] as const) {
    test(`${fault} preserves refusal and recovery without private content`, async ({ page }) => {
      await signIn(page); scenario = fault;
      await page.goto('/dashboard');
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back');
      // Phase 18 (NAV-01): Profile is reached from the account menu, not a Home link.
      await page.getByRole('button', { name: 'Account', exact: true }).click();
      await expect(page.getByRole('menuitem', { name: 'Profile', exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('heading', { name: 'No classes yet' })).toHaveCount(0);
      for (const path of ['/classes', '/classes/' + firstClassId]) {
        await page.goto(path);
        await expect(page.getByRole('main')).not.toContainText(/First own class|foreign class secret|No classes yet|No modules yet/);
        // QA-06: a refused or missing class is the uniform 404 page; a refused list keeps its Access unavailable section.
        if (fault === 'classes-403' && path === '/classes') await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible();
        else if (fault === 'classes-403' || (fault === 'classes-404' && path !== '/classes')) await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
        else if (fault === 'classes-429') await expect(page.getByRole('button', { name: 'Retry page' })).toBeVisible();
        else await expect(page.getByText('We couldn’t load your classes. Please try again.')).toBeVisible();
      }
    });
  }

  for (const fault of ['profile-absent', 'profile-denied', 'profile-failed'] as const) {
    test(`${fault} retains identity and distinct learner state`, async ({ page }) => {
      scenario = fault; await signIn(page);
      await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
      await expect(page.getByRole('main')).toContainText('lms.student.one@idambox.com');
      if (fault === 'profile-absent') await expect(page.getByRole('heading', { name: 'No learner details' })).toBeVisible();
      else {
        await expect(page.getByRole('heading', { name: 'No learner details' })).toHaveCount(0);
        if (fault === 'profile-denied') await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible();
        else {
          await expect(page.getByText('We couldn’t load your learner details. Please try again.')).toBeVisible();
          scenario = 'normal'; await page.getByRole('button', { name: 'Retry learner details' }).click();
          await expect(page.getByText('0400000000')).toBeVisible();
        }
      }
      await expect(page.getByRole('main')).not.toContainText('guardian secret');
    });
  }
});
