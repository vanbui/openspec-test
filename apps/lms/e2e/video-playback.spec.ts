import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { actorName, privateSession, replaceSession } from './fixtures';
import { playbackState, recordingA, recordingB, videoA, videoB, seed, signIn, state, useStudentFixture } from './student-fixtures';
useStudentFixture();

test.beforeEach(async ({ page, request }) => {
  await page.addInitScript(() => {
    const violations: string[] = []; Object.assign(window, { playbackPolicyViolations: violations });
    document.addEventListener('securitypolicyviolation', event => violations.push(event.violatedDirective));
  });
  // All media requests terminate at the existing local fixture. Never route.fetch a provider URL.
  await page.route('https://vod.vimeocdn.com/**', async route => {
    const token = [...state.requests].reverse().find(row => row.actor === 'student-one' || row.actor === 'student-two')?.bearer;
    expect(token).toBeTruthy();
    const response = await request.get(`${process.env.LMS_API_BASE_URL!.replace(/\/api$/, '')}/api/playback-fixture`, { headers: { authorization: `Bearer ${token}` } });
    expect(response.status()).toBe(200);
    await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'content-length': String((await response.body()).length) }, body: await response.body() });
  });
});
test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => (window as unknown as { playbackPolicyViolations?: string[] }).playbackPolicyViolations ?? [])).toEqual([]);
});
for (const resource of [
  { name: 'recording', route: 'recordings', id: recordingA, foreign: recordingB, title: 'Own class recording', player: 'Class recording player' },
  { name: 'homework video', route: 'homework-videos', id: videoA, foreign: videoB, title: 'Own homework video', player: 'Homework video player' },
]) {
  const path = `/${resource.route}/${resource.id}?classId=${seed.classA}&moduleId=${'m'.repeat(24)}`;
  test(`${resource.name} has native controls, current admission and expected missing-alternatives guidance`, async ({ page }) => {
    await signIn(page, 'student-one'); await page.goto(path);
    const region = page.getByRole('article', { name: `${resource.name} content` });
    await expect(region.getByRole('heading', { name: resource.title, exact: true })).toBeVisible();
    const video = region.getByLabel(resource.player);
    await expect(video).toHaveAttribute('controls', ''); await expect(video).not.toHaveAttribute('autoplay'); await expect(video).not.toHaveAttribute('loop');
    await expect(region.getByRole('note')).toHaveText('An accessible version is not available for this video yet. Ask your tutor for an accessible version.');
    await expect(region.locator('time')).toHaveCount(1); await expect(region).not.toContainText('2026-11-01T');
    // Native controls retain the browser's keyboard handling. These checks prove transport/control behavior, not an accessible asset release.
    await video.focus(); await page.keyboard.press('Space');
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).paused)).toBe(false);
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
    await page.keyboard.press('Space'); await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).paused)).toBe(true);
    await video.press('ArrowRight'); await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
    await region.getByRole('button', { name: 'Refresh playback access' }).click();
    await expect(region.getByLabel(resource.player)).toBeVisible();
    expect(state.requests.filter(row => row.path.includes(resource.name === 'recording' ? '/homework_videos/' : '/class_recordings/'))).toHaveLength(0);
    for (const row of state.requests) if (row.bearer) expect(await page.content()).not.toContain(row.bearer);
  });
  for (const failure of ['refused', 'expired', 'revoked', 'malformed', 'unsafe'] as const) test(`${resource.name} ${failure} refresh removes all earlier private content`, async ({ page }) => {
    await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.getByRole('heading', { name: resource.title, exact: true })).toBeVisible();
    playbackState.scenario = failure; await page.getByRole('button', { name: 'Refresh playback access' }).click();
    await expect(page.getByRole('alert').filter({ hasText: "This page isn't available." })).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0); await expect(page.getByText('Private video description', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: resource.title, exact: true })).toHaveCount(0);
  });
  test(`${resource.name} deep link survives fresh sign-in with class and module context`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(url => url.pathname === '/sign-in' && url.searchParams.get('returnTo') === path);
    await page.getByRole('button', { name: 'Continue to sign in', exact: true }).click();
    await page.getByRole('link', { name: actorName('student-one'), exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname + url.search === path);
    await expect(page.locator('video')).toBeVisible();
  });
  test(`${resource.name} retries transport failures with fresh controls and handles pending uploads`, async ({ page }) => {
    await signIn(page, 'student-one'); await page.goto(path); await expect(page.locator('video')).toBeVisible();
    playbackState.scenario = 'failure'; await page.getByRole('button', { name: 'Refresh playback access' }).click();
    await expect(page.getByRole('alert').filter({ hasText: `We couldn't play this ${resource.name}. Try again later.` })).toBeVisible(); await expect(page.locator('video')).toHaveCount(0);
    playbackState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry playback' }).click(); await expect(page.locator('video')).toBeVisible();
    playbackState.scenario = 'pending'; await page.getByRole('button', { name: 'Refresh playback access' }).click();
    await expect(page.getByRole('article')).toContainText(`This ${resource.name} isn't ready yet.`); await expect(page.locator('video')).toHaveCount(0);
  });
  test(`${resource.name} is isolated between two Students, Tutor-only, unenrolled and wrong application actors`, async ({ page, context }) => {
    await signIn(page, 'student-two'); expect((await page.goto(path))?.status()).toBe(404); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible(); await expect(page.locator('video')).toHaveCount(0);
    await page.goto(`/${resource.route}/${resource.foreign}?classId=${seed.classB}`); await expect(page.locator('video')).toBeVisible();
    for (const actor of ['tutor', 'no-enrolment'] as const) { await signIn(page, actor); await page.goto(path); await expect(page.locator('video')).toHaveCount(0); await expect(page.getByText('Private video description', { exact: true })).toHaveCount(0); }
    await signIn(page, 'student-one'); const session = await privateSession(context); await replaceSession(context, { ...session, accessToken: 'wrong-application-token', refreshToken: undefined });
    await page.goto(path); await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); await expect(page.locator('video')).toHaveCount(0);
  });
  test(`${resource.name} long titles reflow, zoom, return context and structural accessibility`, async ({ page }) => {
    playbackState.scenario = 'long'; await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.locator('video')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: seed.names[seed.classA], exact: true })).toHaveAttribute('href', `/classes/${seed.classA}`);
    await page.setViewportSize({ width: 320, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await expect(page.getByRole('button', { name: 'Refresh playback access' })).toBeVisible();
    const report = await new AxeBuilder({ page }).analyze();
    expect(report.violations.filter(row => row.id !== 'video-caption')).toEqual([]);
    // Missing caption/transcript evidence is explicitly blocked from the asset-release result; it is not an axe pass.
    await expect(page.getByRole('note')).toContainText('An accessible version is not available');
  });
}
test('class discovery keeps media identities and links the admitted module test', async ({ page }) => {
  await signIn(page, 'student-one'); await page.goto(`/classes/${seed.classA}`);
  const modules = page.getByRole('region', { name: 'Modules', exact: true });
  await expect(modules.getByRole('link', { name: 'Open class recording', exact: true })).toHaveAttribute('href', `/recordings/${recordingA}?classId=${seed.classA}&moduleId=${'m'.repeat(24)}`);
  await expect(modules.getByRole('link', { name: 'Open homework video', exact: true })).toHaveAttribute('href', `/homework-videos/${videoA}?classId=${seed.classA}&moduleId=${'m'.repeat(24)}`);
  await expect(modules.getByRole('link', { name: 'Start test: Open online test', exact: true })).toHaveAttribute('href', `/tests/${'t'.repeat(24)}`);
});
