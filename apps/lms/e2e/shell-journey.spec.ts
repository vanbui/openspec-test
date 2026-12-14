import { expect, test, type Page } from '@playwright/test';
import { actorEmail, journeyEnabled, openNavigation, privateSession, replaceSession, secrets, seed, signIn, state, useApiFixture } from './fixtures';

// Production build, real authorization-code sign-in through the local protocol fixture, and the
// application's own server client against the isolated API stand-in (fixtures.ts).
useApiFixture();
test.describe('signed-in shell journeys', () => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC protocol and journey API fixtures.');

  async function expectNoSecrets(page: Page) {
    const main = page.getByRole('main');
    for (const secret of secrets) await expect(main).not.toContainText(secret);
  }

  async function openClass(page: Page, classId: string) {
    await page.goto('/classes');
    const card = page.getByRole('main').getByRole('link', { name: new RegExp(seed.names[classId]!) });
    await expect(card).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/classes/${classId}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(seed.names[classId]!);
    await expect(page.getByRole('heading', { name: `${seed.names[classId]} module`, exact: true })).toBeVisible();
    const meeting = page.getByRole('link', { name: 'Join class' });
    await expect(meeting).toHaveAttribute('href', `https://meeting.example.test/${classId === seed.classA ? 'a' : 'b'}`);
    await expect(meeting).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(meeting).toHaveAttribute('target', '_blank');
    await expectNoSecrets(page);
  }

  test('Student signs in, refreshes, and reads dashboard, profile, classes and one class', async ({ page, context }) => {
    await signIn(page, 'student-one');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back');
    // Phase 18: Next class links to the class too, so count the class list itself.
    await expect(page.getByRole('region', { name: 'Your classes' }).getByRole('link', { name: new RegExp(seed.names[seed.classA]!) })).toHaveCount(1);
    await expect(page.getByRole('main')).not.toContainText(seed.names[seed.classB]!);

    // Every private read carried this person's LMS bearer, never the development bridge.
    expect(state.requests.length).toBeGreaterThan(0);
    expect(state.requests.every(request => request.actor === 'student-one' && !request.bridge)).toBe(true);

    // An expired access token is refreshed server-side and the next reads use the new token.
    const session = await privateSession(context);
    const prior = session!.accessToken as string;
    await replaceSession(context, { ...session, accessTokenExpiresAt: 1 });
    state.requests = [];
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
    const refreshed = (await privateSession(context))!.accessToken as string;
    expect(refreshed).not.toBe(prior);
    expect(state.requests.length).toBeGreaterThan(0);
    expect(state.requests.every(request => request.bearer === refreshed && request.actor === 'student-one')).toBe(true);
    await expect(page.getByRole('main')).toContainText(actorEmail('student-one'));
    await expect(page.getByText('0400000000')).toBeVisible();

    const nav = await openNavigation(page);
    await expect(nav.getByRole('link')).toHaveText(['Home', 'My classes']);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
    await nav.getByRole('link', { name: 'My classes', exact: true }).click();
    await expect(page).toHaveURL(/\/classes$/);
    await openClass(page, seed.classA);
    // The browser never sees the private session or access token.
    const browserSession = await (await context.request.get('/api/auth/session')).json();
    expect(Object.keys(browserSession.user).sort()).toEqual(['email', 'name']);
    expect(JSON.stringify(browserSession)).not.toContain(refreshed);
  });

  test('Tutor without Student membership reads linked classes and a useful dashboard', async ({ page }) => {
    await signIn(page, 'tutor');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back');
    await expect(page.getByText('We couldn’t check your enrolment. Some navigation is unavailable.')).toHaveCount(0);
    const nav = await openNavigation(page);
    await expect(nav.getByRole('link')).toHaveText(['Home', 'My classes']);
    if (await page.getByRole('button', { name: 'Close navigation' }).count()) await page.keyboard.press('Escape');
    await openClass(page, seed.classA);
    // QA-06 (Phase 15): a class the Tutor does not teach is the uniform document 404.
    expect((await page.goto(`/classes/${seed.classB}`))?.status()).toBe(404);
    await expect(page.getByText("This page isn't available.", { exact: true })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText(seed.names[seed.classB]!);
    expect(state.requests.every(request => request.actor === 'tutor')).toBe(true);
  });

  test('a person who is both Tutor and Student sees the union without a role switch', async ({ page }) => {
    await signIn(page, 'tutor-student');
    await page.goto('/classes');
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: new RegExp(seed.names[seed.classA]!) })).toHaveCount(1);
    await expect(main.getByRole('link', { name: new RegExp(seed.names[seed.classB]!) })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /switch role/i })).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: /role/i })).toHaveCount(0);
    await openClass(page, seed.classA);
    await openClass(page, seed.classB);
    expect(state.requests.every(request => request.actor === 'tutor-student')).toBe(true);
  });

  test('no enrolment still gives a useful dashboard, identity and an honest no-classes state', async ({ page }) => {
    await signIn(page, 'no-enrolment');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back');
    await expect(page.getByRole('heading', { name: 'No classes yet' })).toBeVisible();
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: 'Identity', exact: true })).toBeVisible();
    await expect(page.getByRole('main')).toContainText(actorEmail('no-enrolment'));
    await page.goto('/classes');
    await expect(page.getByRole('heading', { name: 'No classes yet' })).toBeVisible();
    await expectNoSecrets(page);
  });
});
