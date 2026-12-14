import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { privateSession, replaceSession } from './fixtures';
import { materialA, mediaState, seed, signIn, state, useStudentFixture } from './student-fixtures';
import { privatePdfFixture } from './private-pdf-fixture';
import { realApi, realBackendEnabled, startRealBackend } from './real-backend';
const path = `/materials/${materialA}?classId=${seed.classA}`;

/** Observe the actual authorized Blob handoff without fetching a blob: URL under connect-src self. */
async function observeBytes(page: Page) {
  await page.addInitScript(() => {
    const observed: { size: number; digest: string; mime: string; url: string }[] = [];
    const revoked: string[] = [];
    Object.assign(window, { privateMediaBytes: observed, privateMediaRevoked: revoked });
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = object => {
      const url = create(object);
      if (object instanceof Blob) void object.arrayBuffer().then(async bytes => {
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        observed.push({ size: bytes.byteLength, digest: Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join(''), mime: object.type, url });
      });
      return url;
    };
    URL.revokeObjectURL = url => { revoked.push(url); revoke(url); };
  });
}
async function expectExactBytes(page: Page, bytes: Buffer) {
  const digest = createHash('sha256').update(bytes).digest('hex');
  await expect.poll(() => page.evaluate(() => (window as unknown as { privateMediaBytes: { digest: string; size: number; mime: string }[] }).privateMediaBytes), { timeout: 60_000 }).toEqual(expect.arrayContaining([expect.objectContaining({ digest, size: bytes.length, mime: 'application/pdf' })]));
}

if (!realBackendEnabled) {
  useStudentFixture();
  test('private PDF opens scoped metadata, locally delivered worker, page text and controls', async ({ page }) => {
    const external: string[] = [], violations: string[] = [];
    page.on('request', request => { const url = new URL(request.url()); if (!['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol !== 'blob:') external.push(url.href); });
    await page.addInitScript(() => { const errors: string[] = []; Object.assign(window, { privateMediaCsp: errors }); document.addEventListener('securitypolicyviolation', event => errors.push(event.violatedDirective)); });
    await signIn(page, 'student-one'); const worker = page.waitForResponse(response => response.url().includes('pdf.worker') && response.status() === 200);
    await page.goto(path); await expect(page.getByRole('heading', { name: 'Private class material', exact: true })).toBeVisible();
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1'); await worker;
    await expect(page.getByRole('button', { name: 'Previous page', exact: true })).toBeDisabled();
    await page.getByLabel('Page', { exact: true }).fill('0'); await page.getByRole('button', { name: 'Go to page', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter a whole page number' })).toBeVisible();
    await page.getByLabel('Page', { exact: true }).fill('1'); await page.getByRole('button', { name: 'Go to page', exact: true }).click();
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 2');
    await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled();
    await page.getByLabel('Page', { exact: true }).fill('1'); await page.getByRole('button', { name: 'Go to page', exact: true }).click();
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
    // P14-03: zoom sits in the toolbar from 640px and in the "More PDF options" menu below it.
    if ((page.viewportSize()?.width ?? 0) >= 640) {
      for (let index = 0; index < 4; index++) await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeDisabled();
      await page.getByRole('button', { name: 'Fit page width', exact: true }).click();
    } else {
      await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toHaveCount(0);
      for (let index = 0; index < 4; index++) { await page.getByRole('button', { name: 'More PDF options', exact: true }).click(); await page.getByRole('menuitem', { name: 'Zoom in', exact: true }).click(); }
      await page.getByRole('button', { name: 'More PDF options', exact: true }).click();
      await expect(page.getByRole('menuitem', { name: 'Zoom in', exact: true })).toHaveAttribute('data-disabled', '');
      await page.getByRole('menuitem', { name: 'Fit page width', exact: true }).click();
    }
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
    // The page text is a closed disclosure; opening it shows the text alternative.
    await expect(page.getByRole('region', { name: 'PDF page text' })).toHaveCount(0);
    await page.getByText('Page text', { exact: true }).click();
    await expect(page.getByRole('region', { name: 'PDF page text' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Reload|Refresh)/ })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(external).toEqual([]); violations.push(...await page.evaluate(() => (window as unknown as { privateMediaCsp: string[] }).privateMediaCsp)); expect(violations).toEqual([]);
    expect(state.requests.some(request => request.path.includes('/files/') && request.bearer && request.actor === 'student-one')).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    for (const width of [320, 375, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  });
  test('private PDF at 25 MiB preserves every byte through the built action and disposes its URL', async ({ page }) => {
    mediaState.scenario = 'cap'; await observeBytes(page); await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1', { timeout: 60_000 });
    await expectExactBytes(page, privatePdfFixture({ atCap: true }));
    await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'authjs.session' })));
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { privateMediaRevoked: string[] }).privateMediaRevoked.length)).toBeGreaterThan(0);
  });
  test('private PDF foreign direct material and wrong-application credentials expose no content', async ({ page, context }) => {
    await signIn(page, 'student-two'); await page.goto(path); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    await signIn(page, 'student-one'); const session = await privateSession(context); await replaceSession(context, { ...session, accessToken: 'wrong-application-token', refreshToken: undefined });
    await page.goto(path); await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0); expect(await page.content()).not.toContain('Authorized material description');
  });
  for (const scenario of ['refused', 'expired', 'revoked', 'malformed', 'mime', 'oversize'] as const) test(`private PDF ${scenario} clears earlier content`, async ({ page }) => {
    await signIn(page, 'student-one'); await page.goto(path); await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
    mediaState.scenario = scenario;
    await page.getByRole('button', { name: 'Reload material', exact: true }).click();
    // QA-06: a refusal is the uniform 404 page; other failures keep the material's own recovery.
    await expect(page.getByRole('heading', { name: scenario === 'refused' || scenario === 'revoked' ? 'Page unavailable' : 'Material unavailable' })).toBeVisible();
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Open PDF/ })).toHaveCount(0); expect(await page.content()).not.toContain('foreign material secret');
  });
  test('private PDF session expiry offers sign-in and a fresh admitted read', async ({ page }) => {
    await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
    mediaState.scenario = 'expired'; await page.getByRole('button', { name: 'Reload material', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Sign in again', exact: true })).toBeVisible();
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    mediaState.scenario = 'normal'; await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
  });
  test('private scanned PDF blocks with accessibility guidance rather than an empty success', async ({ page }) => {
    mediaState.scenario = 'scan'; await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.getByRole('alert').filter({ hasText: 'An accessible version of this document isn’t available yet' })).toBeVisible();
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: seed.names[seed.classA], exact: true })).toBeVisible();
  });
  test('private corrupt PDF has explicit retry and authorized fallback', async ({ page }) => {
    mediaState.scenario = 'corrupt'; await signIn(page, 'student-one'); await page.goto(path);
    await expect(page.getByRole('button', { name: 'Retry PDF', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Open PDF/ })).toHaveAttribute('href', /^blob:/);
    mediaState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry PDF', exact: true }).click();
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
  });
  test('private pending PDF cancellation discards a late handoff and retry reauthorizes', async ({ page }) => {
    mediaState.scenario = 'slow'; await observeBytes(page); await signIn(page, 'student-one');
    const lateAction = page.waitForResponse(response => response.request().method() === 'POST' && !!response.request().headers()['next-action']);
    await page.goto(path);
    await page.getByRole('button', { name: 'Cancel PDF loading', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Retry PDF', exact: true })).toBeVisible();
    await lateAction;
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { privateMediaBytes: unknown[] }).privateMediaBytes)).toEqual([]);
    mediaState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry PDF', exact: true }).click(); await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
  });
} else {
  let runtime: Awaited<ReturnType<typeof startRealBackend>>;
  test.beforeAll(async ({}, info) => { info.setTimeout(660_000); runtime = await startRealBackend(); });
  test.afterAll(async () => { await runtime?.close(); });
  test.setTimeout(660_000);
  test('real media 25 MiB actual Strapi admission, exact action bytes, foreign credentials and revocation', async ({ page, context, request }) => {
    const bytes = privatePdfFixture({ atCap: true }); const media = await runtime.prepareMedia(bytes);
    const materialPath = `/materials/${media.materialId}?classId=${media.classId}`;
    const filePath = `${realApi}/api/v1/lms/files/${media.fileId}`;
    for (const actor of ['foreign', 'foreignTutor', 'csrm'] as const) { const denied = await request.get(filePath, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } }); expect([401, 403, 404]).toContain(denied.status()); expect((await denied.body()).length).toBeLessThan(bytes.length); expect(await denied.text()).not.toContain('Private material page'); }
    const admitted = await request.get(filePath, { headers: { authorization: `Bearer ${runtime.credentials.student}` } }); expect(admitted.status()).toBe(200); expect(Buffer.compare(await admitted.body(), bytes)).toBe(0);
    await observeBytes(page); await runtime.session(context, 'foreign'); await page.goto(materialPath);
    await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0); expect(await page.content()).not.toContain('Authorized material description');
    await runtime.session(context); await page.goto('/classes'); await page.goto(materialPath);
    await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1', { timeout: 60_000 }); await expectExactBytes(page, bytes);
    await runtime.session(context, 'csrm'); await page.goto(materialPath); await expect(page.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0);
    await runtime.session(context); await page.goto(materialPath); await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
    await runtime.transition('revoke'); const refused = await request.get(filePath, { headers: { authorization: `Bearer ${runtime.credentials.student}` } }); expect([401, 403, 404]).toContain(refused.status());
    await page.reload(); await expect(page.locator('section[aria-label="PDF page text"]')).toHaveCount(0); await expect(page.getByRole('link', { name: /^Open PDF/ })).toHaveCount(0); expect(await page.content()).not.toContain('Authorized material description');
  });
}
