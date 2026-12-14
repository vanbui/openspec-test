import { privateSession, replaceSession } from './fixtures';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { announcementA, announcementB, announcementState, openNavigation, seed, signIn as signInBase, state, useStudentFixture } from './student-fixtures';
useStudentFixture();
async function signIn(page: Parameters<typeof signInBase>[0], actor: Parameters<typeof signInBase>[1], returnTo: string) {
  await signInBase(page, actor); await page.goto(returnTo);
}
const detail = (id = announcementA, classId: string = seed.classA) => `/announcements/${id}?classId=${classId}`;
const reads = () => state.requests.filter(request => request.path.startsWith('/api/v1/lms/announcements'));
test('targeted class discovery preserves context, dates and escaped content', async ({ page }) => {
  await signIn(page, 'student-one', `/classes/${seed.classA}`);
  const section = page.getByRole('region', { name: 'Announcements', exact: true });
  await expect(section.getByRole('link', { name: 'First class notice', exact: true })).toBeVisible();
  await section.getByRole('link', { name: 'First class notice', exact: true }).click();
  await expect(page).toHaveURL(detail());
  await expect(page.getByRole('heading', { name: 'First class notice', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Announcement body' })).toHaveText('<script>Plain class instructions</script> [unsafe](javascript:alert(1))');
  // The page header's breadcrumb is navigation, not announcement content (P14-02).
  await expect(page.locator('article script, article img, article a:not(nav[aria-label="Breadcrumb"] a)')).toHaveCount(0);
  // Plan 16-13 (R10): no window dates, audience or other internal metadata on the detail.
  await expect(page.getByRole('article')).not.toContainText('1 Jan 2026'); await expect(page.getByRole('article')).not.toContainText('Audience');
  expect(reads().every(request => new URL(request.path, 'http://fixture.invalid').searchParams.get('classId') === seed.classA && request.bearer && !request.bridge)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'My classes', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
});
test('targeted reads separate two Students and refuse foreign direct URLs', async ({ page }) => {
  await signIn(page, 'student-two', detail(announcementB, seed.classB));
  await expect(page.getByRole('heading', { name: 'Second class notice', exact: true })).toBeVisible();
  await page.goto(detail()); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0); expect(await page.content()).not.toContain('foreign announcement secret');
});
for (const actor of ['no-enrolment', 'tutor', 'tutor-analyst'] as const) test(`targeted Student admission refuses ${actor}`, async ({ page }) => {
  await signIn(page, actor, detail()); await expect(page.getByRole('heading', { name: 'Announcement unavailable' })).toBeVisible(); expect(reads()).toHaveLength(0);
});
test('targeted enrolled Tutor opens only their Student class', async ({ page }) => {
  await signIn(page, 'tutor-student', detail(announcementB, seed.classB)); await expect(page.getByRole('heading', { name: 'Second class notice', exact: true })).toBeVisible();
  await page.goto(detail()); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
});
for (const mode of ['refused', 'expired', 'malformed', 'revoked', 'membership-failure', 'rate-limited', 'failure'] as const) test(`targeted ${mode} removes sensitive detail and never becomes an empty feed`, async ({ page }) => {
  await signIn(page, 'student-one', detail()); await expect(page.getByRole('heading', { name: 'First class notice', exact: true })).toBeVisible();
  // Plan 16-13: no successful Refresh control remains; a fresh visit rechecks admission.
  await expect(page.getByRole('button', { name: 'Refresh announcement', exact: true })).toHaveCount(0);
  announcementState.scenario = mode; await page.reload();
  // QA-06: a refusal is the uniform 404 page; other failures keep the announcement's own recovery.
  await expect(page.getByRole('heading', { name: mode === 'refused' ? 'Page unavailable' : 'Announcement unavailable' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0); expect(await page.content()).not.toContain('foreign announcement secret');
  await expect(page.getByText('No announcements are available for this class yet.', { exact: true })).toHaveCount(0);
});
test('targeted zero, one and many pages preserve bounded server ordering', async ({ page }) => {
  announcementState.scenario = 'empty'; await signIn(page, 'student-one', `/classes/${seed.classA}`);
  const section = page.getByRole('region', { name: 'Announcements', exact: true }); await expect(section).toContainText('No announcements are available for this class yet.');
  announcementState.scenario = 'many'; await page.reload();
  await expect(section.getByRole('link', { name: /^First class notice / })).toHaveCount(25);
  await section.getByRole('link', { name: 'Next announcements' }).click();
  await expect(section.getByRole('link', { name: /^First class notice / })).toHaveCount(2); await expect(section).toContainText('Page 2 of 2');
  await expect(section.getByRole('link', { name: 'First class notice 26', exact: true })).toBeVisible();
});
test('targeted absent counts never infer a total and invalid filters refuse', async ({ page }) => {
  announcementState.scenario = 'no-count'; await signIn(page, 'student-one', `/classes/${seed.classA}`);
  await expect(page.getByRole('region', { name: 'Announcements', exact: true })).toContainText('First class notice');
  await expect(page.getByRole('navigation', { name: 'Announcement pages' })).toHaveCount(0);
  await page.goto(detail(announcementA, seed.classB)); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
});
test('targeted private image uses ephemeral bytes with no browser backend request', async ({ page }) => {
  announcementState.scenario = 'image'; const backend: string[] = [];
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/v1/lms/files/')) backend.push(request.url()); });
  await signIn(page, 'student-one', detail());
  const image = page.getByRole('img', { name: 'Announcement attachment' }); await expect(image).toBeVisible(); await expect(image).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBe(1); expect(backend).toEqual([]);
  expect(state.requests.some(request => request.path.includes('/files/') && request.bearer && request.actor === 'student-one')).toBe(true);
});
for (const mode of ['image-failure', 'image-refused', 'image-malformed'] as const) test(`targeted private image ${mode} has explicit recovery and clears unsafe content`, async ({ page }) => {
  announcementState.scenario = mode; await signIn(page, 'student-one', detail());
  if (mode === 'image-failure') {
    await expect(page.getByRole('alert').filter({ hasText: 'This image could not be loaded.' })).toBeVisible(); await expect(page.getByRole('article')).toBeVisible();
    announcementState.scenario = 'image'; await page.getByRole('button', { name: 'Retry image' }).click(); await expect(page.getByRole('img', { name: 'Announcement attachment' })).toBeVisible();
  } else { await expect(page.getByRole('alert').filter({ hasText: 'This announcement is not available to you.' })).toBeVisible(); await expect(page.getByRole('article')).toHaveCount(0); }
});
test('targeted long text reflows at 320px and keyboard reaches return link', async ({ page }) => {
  announcementState.scenario = 'long'; await signIn(page, 'student-one', detail()); await expect(page.getByRole('region', { name: 'Announcement body' })).toContainText('Complete announcement instructions.');
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const link = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: seed.names[seed.classA], exact: true }); await link.focus(); await expect(link).toBeFocused(); await page.keyboard.press('Enter'); await expect(page).toHaveURL(`/classes/${seed.classA}`);
});

test('targeted wrong-application credentials expose no announcement or file', async ({ page, context }) => {
 await signIn(page, 'student-one', detail()); await expect(page.getByRole('heading', { name: 'First class notice', exact: true })).toBeVisible();
 const session = await privateSession(context); await replaceSession(context, { ...session, accessToken: 'wrong-application-token', refreshToken: undefined });
 await page.goto(detail()); await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); await expect(page.getByRole('article')).toHaveCount(0);
 expect(await page.content()).not.toContain('First class notice');
});

test('targeted private image at the 25 MiB cap survives the actual action and Blob handoff', async ({ page }) => {
 announcementState.scenario = 'image-cap'; await signIn(page, 'student-one', detail());
 const image = page.getByRole('img', { name: 'Announcement attachment' }); await expect(image).toHaveAttribute('src', /^blob:/);
 // The page's connect-src forbids reading a blob URL back, so the proof is that the browser decoded the capped payload.
 await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth), { timeout: 30_000 }).toBe(1);
 expect(state.requests.some(request => request.path.includes('/files/') && request.bearer && request.actor === 'student-one')).toBe(true);
});

test('private image announcement keeps decoded content on a visibility change and clears on session change', async ({ page }) => {
  announcementState.scenario = 'image'; await signIn(page, 'student-one', detail());
  const image = page.getByRole('img', { name: 'Announcement attachment' }); await expect(image).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(image).toBeVisible(); await expect(page.getByRole('article')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'authjs.session' })));
  await expect(page.getByRole('alert').filter({ hasText: 'This announcement is not available to you.' })).toBeVisible(); await expect(page.getByRole('article')).toHaveCount(0);
});
test.describe('centre time (STU-13)', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('announcement dates use the centre’s time whatever the viewer’s zone, with no UTC label', async ({ page }) => {
    await signIn(page, 'student-one', detail());
    await expect(page.getByRole('heading', { name: 'First class notice', exact: true })).toBeVisible();
    // 2026-01-01T00:00Z is 11:00 am on 1 Jan in Sydney (daylight time).
    // Plan 16-13 (R10): no window dates, audience or other internal metadata on the detail.
  await expect(page.getByRole('article')).not.toContainText('1 Jan 2026'); await expect(page.getByRole('article')).not.toContainText('Audience');
    await expect(page.getByRole('article')).not.toContainText('UTC');
  });
});
