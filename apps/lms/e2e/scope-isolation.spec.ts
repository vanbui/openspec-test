import { expect, test, type Browser, type Page, type Response } from '@playwright/test';
import { actorEmail, journeyEnabled, privateSession, protocolBase, replaceSession, secrets, seed, sessionName, signIn, state, useApiFixture } from './fixtures';

// Record isolation in the production build: independent people, foreign records, other
// applications' credentials, disabled people or application and the development bridge.
useApiFixture();
test.describe('scope isolation', () => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC protocol and journey API fixtures.');

  async function contexts(browser: Browser, page: Page) {
    const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
    return [await browser.newContext({ viewport }), await browser.newContext({ viewport })] as const;
  }

  async function expectRefusedBody(page: Page, response: Response | null, hidden: string[]) {
    const main = page.getByRole('main');
    for (const value of [...hidden, ...secrets]) await expect(main).not.toContainText(value);
    const body = await response!.text();
    for (const value of [...hidden, ...secrets]) expect(body).not.toContain(value);
    expect(body).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\./);
  }

  /** Once the refusal has rendered, no further navigation happens: the page does not loop. */
  async function expectSettled(page: Page) {
    let navigations = 0;
    const count = (frame: unknown) => { if (frame === page.mainFrame()) navigations++; };
    page.on('framenavigated', count);
    await page.waitForTimeout(2000);
    page.off('framenavigated', count);
    expect(navigations).toBe(0);
  }

  test('two Students in different classes cannot read each other’s class or modules', async ({ browser, page: projectPage }) => {
    const [first, second] = await contexts(browser, projectPage);
    try {
      const one = await first.newPage(); const two = await second.newPage();
      await signIn(one, 'student-one'); await signIn(two, 'student-two');
      for (const [page, actor, own, foreign] of [[one, 'student-one', seed.classA, seed.classB], [two, 'student-two', seed.classB, seed.classA]] as const) {
        await page.goto(`/classes/${own}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(seed.names[own]!);
        state.requests = [];
        const response = await page.goto(`/classes/${foreign}`);
        await expect(page.getByRole('heading', { name: 'Class unavailable' })).toBeVisible();
        await expectRefusedBody(page, response, [seed.names[foreign]!]);
        expect(state.requests.some(request => request.path.startsWith('/api/v1/lms/modules'))).toBe(false);
        expect(state.requests.every(request => request.actor === actor)).toBe(true);
        // A foreign class and an identifier that does not exist read identically.
        const unknown = await page.goto(`/classes/${'f'.repeat(24)}`);
        await expect(page.getByRole('heading', { name: 'Class unavailable' })).toBeVisible();
        expect((await unknown!.text()).replace(/f{24}/g, '')).not.toContain(foreign);
      }
    } finally { await first.close(); await second.close(); }
  });

  test('simultaneous people never share a cached page, session or response', async ({ browser, page: projectPage }) => {
    const [first, second] = await contexts(browser, projectPage);
    try {
      const one = await first.newPage(); const two = await second.newPage();
      await signIn(one, 'student-one', '/profile'); await signIn(two, 'student-two', '/profile');
      state.requests = [];
      const [a, b] = await Promise.all([one.goto('/profile'), two.goto('/profile')]);
      for (const response of [a, b]) expect(response!.headers()['cache-control']).toContain('no-store');
      expect(await a!.text()).toContain(actorEmail('student-one'));
      expect(await a!.text()).not.toContain(actorEmail('student-two'));
      expect(await b!.text()).toContain(actorEmail('student-two'));
      expect(await b!.text()).not.toContain(actorEmail('student-one'));
      const bearers = new Map<string, string>();
      for (const request of state.requests) {
        expect(request.actor).toBeDefined();
        const prior = bearers.get(request.bearer!);
        expect(prior === undefined || prior === request.actor).toBe(true);
        bearers.set(request.bearer!, request.actor!);
      }
      expect(new Set(state.requests.map(request => request.actor))).toEqual(new Set(['student-one', 'student-two']));
      expect((await privateSession(first))!.email).toBe(actorEmail('student-one'));
      expect((await privateSession(second))!.email).toBe(actorEmail('student-two'));
    } finally { await first.close(); await second.close(); }
  });

  test('a linked Tutor and a dual-application Tutor read only their own links', async ({ browser, page: projectPage }) => {
    const [first, second] = await contexts(browser, projectPage);
    try {
      const tutor = await first.newPage(); const analyst = await second.newPage();
      // The dual-application person's CSRM session cookie on another origin stays untouched and unused.
      await second.addCookies([{ name: 'authjs.session-token', value: 'csrm-context-sentinel', url: 'http://localhost:3000', httpOnly: true }]);
      await signIn(tutor, 'tutor'); await signIn(analyst, 'tutor-analyst');
      for (const [page, own, foreign] of [[tutor, seed.classA, seed.classB], [analyst, seed.classB, seed.classA]] as const) {
        await page.goto('/classes');
        await expect(page.getByRole('main').getByRole('link', { name: new RegExp(seed.names[own]!) })).toHaveCount(1);
        await expect(page.getByRole('main')).not.toContainText(seed.names[foreign]!);
        const response = await page.goto(`/classes/${foreign}`);
        await expect(page.getByRole('heading', { name: 'Class unavailable' })).toBeVisible();
        await expectRefusedBody(page, response, [seed.names[foreign]!]);
      }
      expect((await second.cookies('http://localhost:3000')).find(cookie => cookie.name === 'authjs.session-token')?.value).toBe('csrm-context-sentinel');
      expect(state.requests.every(request => !request.bearer?.includes('csrm-context-sentinel'))).toBe(true);
    } finally { await first.close(); await second.close(); }
  });

  test('another application’s signed token is refused without private content', async ({ page, context }) => {
    await signIn(page, 'student-one');
    const foreign = await (await context.request.post(`${protocolBase}/control/foreign-token?actor=student-one`)).json() as { accessToken: string };
    await replaceSession(context, { ...await privateSession(context), accessToken: foreign.accessToken, accessTokenExpiresAt: Date.now() + 300_000 });
    state.requests = [];
    for (const path of ['/dashboard', '/classes', `/classes/${seed.classA}`]) {
      const response = await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible();
      await expectRefusedBody(page, response, [seed.names[seed.classA]!]);
    }
    expect(state.requests.length).toBeGreaterThan(0);
    expect(state.requests.every(request => request.actor === undefined)).toBe(true);
  });

  for (const refusal of ['disabled person', 'disabled application'] as const) {
    test(`${refusal} is refused on every route without confirming records`, async ({ page }) => {
      await signIn(page, 'student-one');
      if (refusal === 'disabled person') state.disabled.add('student-one'); else state.appDisabled = true;
      for (const path of ['/dashboard', '/profile', '/classes', `/classes/${seed.classA}`, `/classes/${seed.classB}`]) {
        const response = await page.goto(path);
        await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible();
        await expectRefusedBody(page, response, [seed.names[seed.classA]!, seed.names[seed.classB]!, '0400000000']);
      }
      await expect(page.getByRole('button', { name: 'Sign out', exact: true }).first()).toBeVisible();
    });
  }

  test('a forged development identity is ignored by the production build', async ({ browser }) => {
    const context = await browser.newContext({ extraHTTPHeaders: { 'x-lms-dev-identity': actorEmail('student-two') } });
    try {
      await context.addCookies([{ name: 'lms-development-actor', value: 'student-two', url: 'http://localhost:3001', httpOnly: true }]);
      const page = await context.newPage();
      await page.goto('/dashboard');
      await expect(page).toHaveURL(/\/sign-in/);
      await expect(page.getByRole('region', { name: 'Development identities' })).toHaveCount(0);
      await signIn(page, 'student-one', '/profile');
      await expect(page.getByRole('main')).toContainText(actorEmail('student-one'));
      await expect(page.getByRole('main')).not.toContainText(actorEmail('student-two'));
      expect(state.requests.length).toBeGreaterThan(0);
      expect(state.requests.every(request => !request.bridge && request.actor === 'student-one')).toBe(true);
    } finally { await context.close(); }
  });

  test('sign-out removes the private session and body without a redirect loop', async ({ page, context }) => {
    await signIn(page, 'student-one', '/profile');
    await page.getByRole('button', { name: 'Account', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
    await page.waitForURL(/\/sign-in/);
    expect((await context.cookies()).some(cookie => cookie.name.startsWith(sessionName))).toBe(false);
    const response = await page.goto('/profile');
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    await expectSettled(page);
    expect(await response!.text()).not.toContain(actorEmail('student-one'));
  });

  test('a failed refresh ends the session once and keeps the class body private', async ({ page, context }) => {
    await signIn(page, 'student-one');
    await replaceSession(context, { ...await privateSession(context), accessTokenExpiresAt: 1 });
    await context.request.post(`${protocolBase}/control/refresh?fail=yes`);
    const response = await page.goto(`/classes/${seed.classA}`);
    await expect(page.getByText('Your session has ended. Sign in again to continue.')).toBeVisible();
    await expectSettled(page);
    expect(await privateSession(context)).toBeNull();
    await expectRefusedBody(page, response, [seed.names[seed.classA]!, actorEmail('student-one')]);
  });
});
