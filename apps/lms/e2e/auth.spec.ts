import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { encode, decode } from 'next-auth/jwt';

const mode = process.env.LMS_E2E_AUTH_MODE;
const sessionName = 'lms.authjs.session-token';
test('public sign-in preserves theme, reflow and disabled production bridge', async ({ page }) => {
  await page.goto('/sign-in');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', process.env.IDAMBOX_LMS_THEME ?? 'edbright');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (!mode) {
    await expect(page.getByText('Sign-in is unavailable. Please try again later.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Development identities' })).toHaveCount(0);
  }
});
async function signIn(page: Page, actor = 'Student One', returnTo = '/dashboard') {
  await page.goto(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
  await page.getByRole('button', { name: 'Continue to sign in', exact: true }).click();
  await page.getByRole('link', { name: actor, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${returnTo.replaceAll('/', '\\/')}$`));
}
async function privateSession(context: BrowserContext) {
  const cookies = (await context.cookies()).filter((cookie) => cookie.name === sessionName || cookie.name.startsWith(`${sessionName}.`)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return decode({ token: cookies.map((cookie) => cookie.value).join(''), secret: process.env.LMS_AUTH_SECRET!, salt: sessionName });
}
async function replaceSession(context: BrowserContext, token: Record<string, unknown>) {
  await context.clearCookies({ name: new RegExp(`^lms\\.authjs\\.session-token`) });
  const value = await encode({ token, secret: process.env.LMS_AUTH_SECRET!, salt: sessionName, maxAge: 28800 });
  const chunks = value.match(/.{1,3936}/g)!;
  await context.addCookies(chunks.map((value, index) => ({ name: chunks.length === 1 ? sessionName : `${sessionName}.${index}`, value, url: 'http://localhost:3001', httpOnly: true, sameSite: 'Lax' as const })));
}

test.describe('isolated OIDC journeys', () => {
  test.skip(mode !== 'oidc', 'Requires the isolated local protocol fixture.');
  test('handoff, safe browser session and private refresh', async ({ page, context }) => {
    await signIn(page);
    const session = await context.request.get('/api/auth/session');
    const browser = await session.json();
    expect(browser.user.name).toBe('Student One');
    expect(Object.keys(browser).sort()).toEqual(['expires', 'user']);
    expect(Object.keys(browser.user).sort()).toEqual(['email', 'name']);
    const token = await privateSession(context);
    const prior = token!.accessToken;
    await replaceSession(context, { ...token, accessTokenExpiresAt: 1 });
    await page.goto('/');
    await expect(page).toHaveURL(/\/dashboard$/);
    expect((await privateSession(context))?.accessToken).not.toBe(prior);
    expect((await context.cookies()).find((cookie) => cookie.name.startsWith(sessionName))?.httpOnly).toBe(true);
  });
  test('failed refresh clears chunks and returns once without exposing a private render', async ({ page, context }) => {
    await signIn(page);
    await replaceSession(context, { ...await privateSession(context), accessTokenExpiresAt: 1, padding: 'x'.repeat(9000) });
    await context.request.post('http://127.0.0.1:3901/control/refresh?fail=yes');
    try {
      await page.goto('/classes/class-one');
      await expect(page.getByText('Your session has ended. Sign in again to continue.')).toBeVisible();
      expect(await privateSession(context)).toBeNull();
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    } finally { await context.request.post('http://127.0.0.1:3901/control/refresh?fail=no'); }
  });
  test('hostile returns fall back and independent people and app cookies stay isolated', async ({ browser }) => {
    const first = await browser.newContext(); const second = await browser.newContext();
    try {
      await first.addCookies([{ name: 'authjs.session-token', value: 'csrm-context-sentinel', url: 'http://localhost:3000', httpOnly: true }]);
      const one = await first.newPage(); const two = await second.newPage();
      await one.goto('/sign-in?returnTo=https%3A%2F%2Fevil.test');
      await one.getByRole('button', { name: 'Continue to sign in', exact: true }).click();
      await one.getByRole('link', { name: 'Student One', exact: true }).click();
      await expect(one).toHaveURL(/\/dashboard$/);
      await signIn(two, 'Student Two', '/profile');
      expect((await privateSession(first))?.email).not.toBe((await privateSession(second))?.email);
      expect((await first.cookies()).find((cookie) => cookie.name === 'authjs.session-token')?.value).toBe('csrm-context-sentinel');
      expect((await second.cookies()).some((cookie) => cookie.name === 'authjs.session-token')).toBe(false);
      const publicSession = await first.request.get('/api/auth/session');
      expect(await publicSession.text()).not.toContain('csrm-context-sentinel');
    } finally { await first.close(); await second.close(); }
  });
  test('protocol sign-out removes a chunked session', async ({ page, context }) => {
    await signIn(page);
    await replaceSession(context, { ...await privateSession(context), padding: 'x'.repeat(9000) });
    const csrf = await (await context.request.get('/api/auth/csrf')).json();
    await context.request.post('/api/auth/signout', { form: { csrfToken: csrf.csrfToken, callbackUrl: '/sign-in' } });
    expect(await privateSession(context)).toBeNull();
    // Account server-action realm sign-out is additionally covered by socket-free tests;
    // the account control is introduced by the later shell plan.
  });
});

test('permitted development chooser selects fixed people only', async ({ page }) => {
  test.skip(mode !== 'development', 'Requires the attested development runtime.');
  await page.goto('/sign-in');
  await expect(page.getByRole('region', { name: 'Development identities' })).toBeVisible();
  await page.getByRole('button', { name: 'Student Two', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
