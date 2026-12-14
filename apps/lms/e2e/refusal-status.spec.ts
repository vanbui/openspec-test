import { expect, test } from '@playwright/test';
import {
  announcementB, homeworkA, homeworkB, materialB, onlineTestB, recordingA, recordingB, seed, signIn, useStudentFixture, videoB,
} from './student-fixtures';

useStudentFixture();

/** QA-06 (LUAT-002): refused and missing protected pages answer 404 with one uniform message and no record details. */
const unknown = 'x'.repeat(24);
const refused = [
  `/classes/${seed.classB}`,
  `/homework/${homeworkB}`,
  `/recordings/${recordingB}?classId=${seed.classB}`,
  `/homework-videos/${videoB}?classId=${seed.classB}`,
  `/materials/${materialB}?classId=${seed.classB}`,
  `/announcements/${announcementB}?classId=${seed.classB}`,
  `/tests/${onlineTestB}`,
  `/tests/${onlineTestB}/result`,
  `/submissions/${unknown}`,
  `/homework/${unknown}`,
  `/tests/${unknown}`,
  '/marking',
  `/marking/${unknown}`,
];

test('refused and missing pages are document 404s with the uniform message', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  for (const path of refused) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByText("This page isn't available.", { exact: true }), path).toBeVisible();
    // Nothing about the other class's record reaches the page.
    const html = await page.content();
    for (const secret of [seed.names[seed.classB], 'Second own', 'Open class recording']) expect(html, `${path}: ${secret}`).not.toContain(secret);
  }
});

test('a request with an HTML Accept header gets the same 404 without running scripts', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  const response = await page.request.get(`/homework/${homeworkB}`, { headers: { accept: 'text/html' } });
  expect(response.status()).toBe(404);
  expect(await response.text()).toContain('This page isn');
});

test('admitted pages still answer 200', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  for (const path of [`/classes/${seed.classA}`, `/homework/${homeworkA}`, `/recordings/${recordingA}?classId=${seed.classA}`]) {
    expect((await page.goto(path))?.status(), path).toBe(200);
  }
});

test('the product icon loads as a real icon and every page links it (LUAT-057)', async ({ page }) => {
  const response = await page.request.get('/favicon.ico');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/image\/(x-icon|vnd\.microsoft\.icon)/);
  const bytes = await response.body();
  // ICONDIR: reserved 0, type 1 (icon), one image; its entry points at an embedded PNG.
  expect([...bytes.subarray(0, 6)]).toEqual([0, 0, 1, 0, 1, 0]);
  const offset = bytes.readUInt32LE(18);
  expect([...bytes.subarray(offset, offset + 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await page.goto('/sign-in');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /\/favicon\.ico/);
});
