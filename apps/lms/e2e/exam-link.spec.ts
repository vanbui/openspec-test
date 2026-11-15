import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createServer, type Server } from 'node:http';
import { testDefinition, attemptId } from '../src/features/tests/test-data';
import { realApi, startRealBackend } from './real-backend';

const real = process.env.LMS_E2E_REAL_BACKEND === '1';
const token = 'e'.repeat(43);
const path = '/exam/' + token;
const invalid = 'This link is not valid or has expired';
const player = (page: Page) => page.getByRole('region', { name: 'Online test player', exact: true });
const start = (page: Page) => page.getByRole('button', { name: 'Start / Resume test', exact: true });
// Capability URLs must not be retained in trace archives.
test.use({ trace: 'off' });
async function noSignedInLinks(page: Page) {
  expect(await page.locator('a[href]').count()).toBe(0);
}
async function accessible(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
if (!real) {
  test.describe('exam fixture backend', () => {
    let server: Server;
    let dead = false;
    let attempt: { documentId: string; attemptStatus: 'IN_PROGRESS'; startedAt: string; elapsedSeconds: number; answers: { question: { documentId: string }; selectedOptionIndices: number[] }[] } | null = null;
    let scenario: 'normal' | 'expired-clock' | 'slow-save' | 'failed-save' = 'normal';
    let requests: { path: string; method: string; tokenOnly: boolean; body?: unknown }[] = [];
    test.beforeAll(async () => {
      const base = new URL(process.env.LMS_API_BASE_URL ?? 'http://127.0.0.1:3902/api');
      if (base.hostname !== '127.0.0.1' || !base.port || base.pathname !== '/api') throw new Error('Exam fixture needs an isolated loopback API.');
      server = createServer(async (request, response) => {
        const pathname = request.url ?? '';
        const method = request.method ?? 'GET';
        const row: (typeof requests)[number] = { path: pathname, method, tokenOnly: request.headers['x-lms-exam-token'] === token && !request.headers.authorization && !request.headers.cookie && !request.headers['x-lms-dev-identity'] };
        requests.push(row);
        const json = (data: unknown, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(data)); };
        if (!row.tokenOnly || dead || !['/api/v1/lms/exam/session', '/api/v1/lms/exam/attempt', '/api/v1/lms/exam/attempt/submit'].includes(pathname)) return json({}, 404);
        if (method === 'GET' && pathname.endsWith('/session')) return json({ data: { test: testDefinition, attempt, expiresAt: '2027-11-15T09:00:00Z' } });
        let raw = ''; for await (const chunk of request) raw += String(chunk);
        const body = JSON.parse(raw) as { data: { answers?: { questionId: string; selectedOptionIndices: number[] }[] } }; row.body = body;
        if (method === 'POST' && pathname.endsWith('/attempt')) {
          if (JSON.stringify(body) !== JSON.stringify({ data: {} })) return json({}, 400);
          attempt ??= { documentId: attemptId, attemptStatus: 'IN_PROGRESS', startedAt: new Date(Date.now() - 150_000).toISOString(), elapsedSeconds: scenario === 'expired-clock' ? 601 : 150, answers: [] };
          return json({ data: attempt });
        }
        if (method === 'PUT' && attempt && body.data.answers) {
          if (scenario === 'failed-save') return json({}, 503);
          if (scenario === 'slow-save') await new Promise(done => setTimeout(done, 1200));
          attempt.answers = body.data.answers.map(answer => ({ question: { documentId: answer.questionId }, selectedOptionIndices: answer.selectedOptionIndices }));
          return json({ data: attempt });
        }
        if (method === 'POST' && pathname.endsWith('/submit') && attempt) {
          if (JSON.stringify(body) !== JSON.stringify({ data: {} })) return json({}, 400);
          dead = true; return json({ data: { attemptStatus: 'SUBMITTED', submittedAt: new Date().toISOString() } });
        }
        return json({}, 400);
      });
      await new Promise<void>(done => server.listen(Number(base.port), base.hostname, done));
    });
    test.afterAll(async () => { if (server) { server.closeAllConnections(); await new Promise<void>(done => server.close(() => done())); } });
    test.beforeEach(() => { dead = false; attempt = null; requests = []; scenario = 'normal'; });
    test('read-only intro, response headers, zero cookies and no signed-in navigation', async ({ page, context }) => {
      const response = await page.goto(path); expect(response?.status()).toBe(200);
      const headers = response!.headers();
      expect(headers['referrer-policy']).toBe('no-referrer'); expect(headers['cache-control']).toContain('no-store'); expect(headers['x-robots-tag']).toBe('noindex'); expect(headers['set-cookie']).toBeUndefined();
      await expect(start(page)).toBeEnabled(); expect(attempt).toBeNull(); expect(requests.every(row => row.method === 'GET' && row.tokenOnly)).toBe(true);
      await noSignedInLinks(page); await accessible(page); expect(await context.cookies()).toEqual([]);
    });
    test('start, serialized autosave, reload resume, server timer and confirmation-only submit', async ({ page, context }) => {
      await page.goto(path); await start(page).focus(); await page.keyboard.press('Enter'); await expect(player(page)).toBeVisible();
      await expect(page.getByRole('timer')).toContainText('07:');
      await accessible(page); await noSignedInLinks(page);
      scenario = 'slow-save';
      await page.getByRole('radio', { name: 'One', exact: true }).check(); await page.getByRole('button', { name: 'Save answers now', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Saving answers' })).toBeVisible();
      await page.getByRole('radio', { name: 'Two', exact: true }).check();
      await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
      expect(requests.filter(row => row.method === 'PUT').map(row => row.body)).toEqual([0, 1].map(option => ({ data: { answers: [{ questionId: 'q'.repeat(24), selectedOptionIndices: [option] }, { questionId: 'r'.repeat(24), selectedOptionIndices: [] }] } })));
      scenario = 'normal'; await page.reload(); await expect(player(page)).toBeVisible(); await expect(page.getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
      expect(requests.filter(row => row.method === 'POST')).toHaveLength(1);
      await page.getByRole('radio', { name: 'One', exact: true }).check();
      await page.getByRole('button', { name: 'Submit test', exact: true }).click(); await page.getByRole('button', { name: 'Confirm submit', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Test submitted', exact: true })).toBeVisible();
      expect(requests.at(-2)?.method).toBe('PUT'); expect(requests.at(-1)?.body).toEqual({ data: {} });
      expect(await page.content()).not.toMatch(/Score:|correctOption|isCorrect|pointsAwarded|View your result/);
      await expect(player(page)).toHaveCount(0); await noSignedInLinks(page); await accessible(page);
      expect(requests.every(row => row.tokenOnly && !row.path.includes(token))).toBe(true); expect(await context.cookies()).toEqual([]);
      await page.reload(); await expect(page.getByRole('heading', { name: invalid, exact: true })).toBeVisible();
    });
    test('failed saves retain selections and prevent submit until PUT is acknowledged', async ({ page }) => {
      await page.goto(path); await start(page).click(); await expect(player(page)).toBeVisible(); scenario = 'failed-save';
      await page.getByRole('radio', { name: 'One', exact: true }).check();
      await expect(page.getByRole('status').filter({ hasText: 'Unsaved changes' })).toBeVisible();
      await page.getByRole('button', { name: 'Submit test', exact: true }).click(); await page.getByRole('button', { name: 'Confirm submit', exact: true }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'Could not save your latest answers' })).toBeVisible();
      await expect(page.getByRole('radio', { name: 'One', exact: true })).toBeChecked(); expect(dead).toBe(false);
      expect(requests.some(row => row.path.endsWith('/submit'))).toBe(false);
      scenario = 'normal'; await page.getByRole('button', { name: 'Retry save', exact: true }).click(); await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
    });
    test('server-expired clock freezes editing and ends only in confirmation', async ({ page }) => {
      scenario = 'expired-clock'; await page.goto(path); await start(page).click();
      await expect(page.getByRole('heading', { name: 'Test submitted', exact: true })).toBeVisible();
      expect(requests.filter(row => row.method === 'POST').map(row => row.body)).toEqual([{ data: {} }, { data: {} }]);
      await noSignedInLinks(page);
    });
    test('invalid, unknown, expired and submitted links use the same accessible state', async ({ page, context }) => {
      for (const target of ['/exam/invalid', '/exam/' + 'u'.repeat(43), path]) {
        dead = true; const response = await page.goto(target);
        await expect(page.getByRole('heading', { name: invalid, exact: true })).toBeVisible();
        expect(response!.headers()['referrer-policy']).toBe('no-referrer'); expect(response!.headers()['x-robots-tag']).toBe('noindex'); expect(response!.headers()['cache-control']).toContain('no-store');
        await noSignedInLinks(page); await accessible(page);
      }
      expect(await context.cookies()).toEqual([]);
    });
    test('stale signed-in cookies do not cause session reads, refresh, redirects or credential crossover', async ({ page, context }) => {
      await context.addCookies([{ name: 'lms.authjs.session-token', value: 'expired-fixture', domain: 'localhost', path: '/' }]);
      const before = await context.cookies(); const response = await page.goto(path); await expect(start(page)).toBeEnabled();
      expect(response!.headers()['set-cookie']).toBeUndefined(); await start(page).click(); await expect(player(page)).toBeVisible();
      expect(await context.cookies()).toEqual(before); expect(requests.every(row => row.tokenOnly)).toBe(true); await noSignedInLinks(page);
    });
  });
} else {
  let runtime: Awaited<ReturnType<typeof startRealBackend>>;
  test.beforeEach(async ({}, info) => { info.setTimeout(660_000); runtime = await startRealBackend(); });
  test.afterEach(async () => { await runtime?.close(); });
  test('real Strapi service-issued link opens one test, denies a second and dies after submit', async ({ page, request, context }) => {
    const { token: issued, testId, otherTestId } = await runtime.prepareExamLink();
    const api = `${realApi}/api`;
    const headers = { 'x-lms-exam-token': issued };
    const initial = await request.get(api + '/v1/lms/exam/session', { headers }); expect(initial.status()).toBe(200);
    const session = await initial.json() as { data: { test: { documentId: string } } };
    expect(session.data.test.documentId).toBe(testId);
    // The token is no login: a bearer route refuses it, and no input can name the second test.
    expect((await request.get(api + '/v1/lms/online_tests/' + otherTestId, { headers })).status()).toBe(401);
    expect((await request.post(api + '/v1/lms/exam/attempt', { headers, data: { data: { testId: otherTestId } } })).status()).toBe(400);
    await page.goto('/exam/' + issued);
    if (await start(page).isVisible()) await start(page).click();
    await expect(player(page)).toBeVisible(); await noSignedInLinks(page); await accessible(page);
    await page.getByRole('radio').first().check();
    await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
    await page.getByRole('button', { name: 'Submit test', exact: true }).click(); await page.getByRole('button', { name: 'Confirm submit', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Test submitted', exact: true })).toBeVisible();
    expect(await page.content()).not.toMatch(/Score:|correctOption|isCorrect|pointsAwarded|Withheld exam explanation|View your result/);
    expect((await request.get(api + '/v1/lms/exam/session', { headers })).status()).toBe(404);
    await page.reload(); await expect(page.getByRole('heading', { name: invalid, exact: true })).toBeVisible(); expect(await context.cookies()).toEqual([]);
  });
}
