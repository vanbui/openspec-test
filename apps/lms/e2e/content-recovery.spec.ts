import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { journeyEnabled, protocolBase, seed, signIn, startApiFixture, state } from './fixtures';

/*
 * Phase 10 (UIX-03, P10-05..P10-08): content opened without its class context, refused content and Student-only
 * URLs opened by a Tutor each get one working next step; Retry appears only for transient failures.
 */
const materialId = 'c'.repeat(24), announcementId = 'n'.repeat(24), homeworkId = 'h'.repeat(24);
let detailStatus = 200;
let server: Server | undefined;

test.beforeAll(async () => {
  if (!journeyEnabled) throw new Error('Content recovery requires LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.');
  server = await startApiFixture(({ actor, url, json }) => {
    const tutor = actor === 'tutor';
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: actor, functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'Classes', menuPath: 'Classes:My Classes' },
        { name: 'Materials', menuPath: 'Classes:Materials' }, { name: 'Announcements', menuPath: 'Classes:Announcements' },
        { name: 'Homework', menuPath: 'Homework:Homework' },
        ...(tutor ? [{ name: 'Marking', menuPath: 'Marking:Marking' }] : []),
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules',
        'GET:/api/v1/lms/materials', 'GET:/api/v1/lms/materials/{materialId}', 'GET:/api/v1/lms/announcements', 'GET:/api/v1/lms/announcements/{announcementId}',
        'GET:/api/v1/lms/writing_homeworks', 'GET:/api/v1/lms/writing_homeworks/{homeworkId}',
        ...(tutor ? ['GET:/api/v1/lms/writing_submissions/counts'] : []),
      ] } });
      return true;
    }
    if (url.pathname === `/api/v1/lms/materials/${materialId}` || url.pathname === `/api/v1/lms/announcements/${announcementId}`) {
      json({ error: { status: detailStatus } }, detailStatus === 200 ? 404 : detailStatus);
      return true;
    }
    return false;
  });
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(async ({ request }) => { state.requests = []; detailStatus = 200; await request.post(`${protocolBase}/control/refresh?fail=no`); });

const contentReads = () => state.requests.filter(request => /\/lms\/(?:materials|announcements)\//.test(request.path));

test('a material or announcement URL without its class says to open it from the class, with no request and no Retry', async ({ page }) => {
  await signIn(page, 'student-one', '/classes');
  for (const path of [`/materials/${materialId}`, `/materials/${materialId}?classId=not-an-id`, `/announcements/${announcementId}`, `/announcements/${announcementId}?classId=${seed.classA}&classId=${seed.classB}`]) {
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: 'Open this from your class' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'View my classes' })).toHaveAttribute('href', '/classes');
      await expect(page.getByRole('button', { name: /Retry/ })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    }
  }
  await page.screenshot({ path: test.info().outputPath('missing-context-1440.png'), fullPage: true });
  expect(contentReads()).toEqual([]);
});

test('Retry appears for an outage and never for a refusal', async ({ page }) => {
  await signIn(page, 'student-one', '/classes');
  for (const [status, retryable] of [[503, true], [500, true], [403, false], [404, false]] as const) {
    detailStatus = status;
    const response = await page.goto(`/materials/${materialId}?classId=${seed.classA}`);
    // QA-06: a refusal is the uniform 404 page; an outage keeps the material's own recovery and Retry.
    expect(response?.status()).toBe(retryable ? 200 : 404);
    await expect(page.getByRole('heading', { level: 1, name: retryable ? 'Material unavailable' : 'Page unavailable' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry material' })).toHaveCount(retryable ? 1 : 0);
    await expect(page.getByRole('link', { name: retryable ? 'View my classes' : 'Return to your dashboard' })).toBeVisible();
  }
});

test('a Tutor on Student-only URLs is pointed back to their class or to Marking, never to enrolment', async ({ page }) => {
  await signIn(page, 'tutor', '/classes');
  // P17-19: a Tutor now reads class materials through the API, so a material this fixture refuses is the uniform
  // 404 (QA-06), not a Student-only recovery.
  await page.goto(`/materials/${materialId}?classId=${seed.classA}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Page unavailable' })).toBeVisible();
  await page.goto(`/announcements/${announcementId}?classId=${seed.classA}`);
  await expect(page.getByRole('link', { name: 'View my classes' })).toHaveAttribute('href', '/classes');
  await page.goto(`/homework/${homeworkId}`);
  await expect(page.getByText('This page is for Students.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open marking' })).toHaveAttribute('href', '/marking');
  for (const path of [`/materials/${materialId}?classId=${seed.classA}`, `/homework/${homeworkId}`]) {
    await page.goto(path);
    expect(await page.locator('main').textContent()).not.toMatch(/enrol|not available to you/i);
    await expect(page.getByRole('button', { name: /Retry/ })).toHaveCount(0);
  }
});
