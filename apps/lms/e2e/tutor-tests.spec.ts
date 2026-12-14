import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate } from './inventory-gate';
import { journeyEnabled, openNavigation, protocolBase, seed, signIn, startApiFixture, state } from './fixtures';
import { privateImageFixture } from './private-image-fixture';

const testId = 't'.repeat(24), foreignId = 'u'.repeat(24), entranceId = 'e'.repeat(24), fileId = 'f'.repeat(24);
const path = `/tests/${testId}/preview`;
type Scenario = 'normal' | 'empty' | 'partial' | 'failure' | 'conflict' | 'refused' | 'expired' | 'media-failure' | 'media-expired' | 'malformed' | 'score-failure' | 'kp-failure' | 'zero' | 'null' | 'long';
let scenario: Scenario = 'normal';
let server: Server | undefined;
let capability = true;
const question = () => ({ documentId: 'q'.repeat(24), body: 'Preview prompt \\(x^2\\). <script>window.previewUnsafe=1</script> [unsafe](javascript:alert(1))', answerMode: 'SINGLE', passage: { documentId: 'p'.repeat(24) }, options: [{ text: 'One', isCorrect: true }, { text: 'Two', isCorrect: false }], explanation: 'Scoped answer explanation' });

test.beforeAll(async () => {
  if (!journeyEnabled) throw new Error('Tutor preview requires LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.');
  server = await startApiFixture(({ actor, url, request, response, json }) => {
    const tutor = ['tutor', 'tutor-student', 'tutor-analyst'].includes(actor);
    const linked = ['tutor', 'tutor-student'].includes(actor);
    const enrolled = ['student-one', 'student-two', 'tutor-student'].includes(actor);
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: 'Preview fixture person', functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'Classes', menuPath: 'Classes:My Classes' },
        ...(tutor && capability ? [{ name: 'Preview', menuPath: 'Tests:Test Insights' }] : []),
        ...(enrolled ? [{ name: 'Tests', menuPath: 'Tests:Online Tests' }] : []),
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules',
        ...(tutor && capability ? ['GET:/api/v1/lms/online_tests/{testId}/preview', 'GET:/api/v1/lms/online_tests/{testId}/score_stats', 'GET:/api/v1/lms/online_tests/{testId}/kp_cohort', 'GET:/api/v1/lms/files/{fileId}'] : []),
        ...(enrolled ? ['GET:/api/v1/lms/online_tests'] : []),
      ] } }); return true;
    }
    if (url.pathname === '/api/v1/lms/modules' && url.searchParams.get('classId') === seed.classA && linked) {
      json({ data: [{ documentId: 'm'.repeat(24), title: 'Scoped module', onlineTests: [{ documentId: testId, title: 'Module preview fixture' }] }], meta: { pagination: { page: Number(url.searchParams.get('page') ?? 1), pageSize: Number(url.searchParams.get('pageSize') ?? 25), pageCount: 1, total: 1 } } }); return true;
    }
    if (/^\/api\/v1\/lms\/online_tests\/[^/]+\/(?:score_stats|kp_cohort)$/.test(url.pathname)) {
      if (request.method !== 'GET' || url.search) { json({}, 400); return true; }
      const requested = url.pathname.split('/')[5];
      if (!linked || !capability || requested !== testId || scenario === 'refused') { json({}, 403); return true; }
      if (scenario === 'expired') { json({}, 401); return true; }
      const score = url.pathname.endsWith('/score_stats');
      if (scenario === 'failure' || (score && scenario === 'score-failure') || (!score && scenario === 'kp-failure')) { json({}, 503); return true; }
      if (scenario === 'malformed') { json({ data: score ? [] : [{ knowledgePointId: 'k'.repeat(24), correct: 5, total: 1, mastery: 5 }] }); return true; }
      json({ data: score ? [{ count: scenario === 'empty' ? 0 : 2, meanScore: scenario === 'empty' || scenario === 'null' ? null : scenario === 'zero' ? 0 : 25, minScore: scenario === 'empty' ? null : 0, maxScore: scenario === 'empty' ? null : scenario === 'zero' ? 0 : 50 }]
        : scenario === 'empty' ? [] : Array.from({ length: scenario === 'long' ? 20 : 1 }, (_, index) => ({ knowledgePointId: index.toString(36).padStart(24, 'k'), knowledgePoint: { title: `Topic ${index + 1}`, code: `KP-${index + 1}`, subject: { documentId: 's'.repeat(24), name: 'Mathematics' } }, correct: scenario === 'zero' || scenario === 'null' ? 0 : 1, total: scenario === 'null' ? 0 : 4, mastery: scenario === 'null' ? null : scenario === 'zero' ? 0 : 0.25 })) }); return true;
    }
    if (/^\/api\/v1\/lms\/online_tests\/[^/]+\/preview$/.test(url.pathname)) {
      if (request.method !== 'GET') { json({}, 405); return true; }
      const requested = url.pathname.split('/')[5];
      if (!linked || !capability || requested === foreignId || scenario === 'refused') { json({ private: 'Foreign answer key' }, 403); return true; }
      if (requested === entranceId) { json({ private: 'Entrance answer key' }, 400); return true; }
      const statuses: Partial<Record<Scenario, number>> = { failure: 503, conflict: 409, expired: 401 };
      if (statuses[scenario]) { json({ private: 'Denied answer key' }, statuses[scenario]); return true; }
      const item = question();
      json({ data: { documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Module preview fixture', passages: [{ documentId: 'p'.repeat(24), body: 'Shared preview passage' }],
        questions: scenario === 'empty' ? [] : [{ ...item, ...(scenario === 'partial' ? { explanation: undefined, options: [{ text: 'One' }, { text: 'Two' }] } : {}), ...(scenario.startsWith('media-') ? { images: [{ documentId: fileId }] } : {}), ...(scenario === 'malformed' ? { attemptId: 'a'.repeat(24) } : {}) }],
      } }); return true;
    }
    if (url.pathname === `/api/v1/lms/files/${fileId}`) {
      if (!linked || !capability) json({}, 403);
      else if (scenario === 'media-expired') json({}, 401);
      else if (scenario === 'media-failure') json({}, 503);
      else { const bytes = privateImageFixture(); response.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': bytes.byteLength }); response.end(bytes); }
      return true;
    }
    return false;
  });
});
test.beforeEach(async ({ request }) => {
  scenario = 'normal'; capability = true; state.requests = []; state.disabled.clear(); state.appDisabled = false;
  await request.post(`${protocolBase}/control/refresh?fail=no`);
});
test.afterEach(() => {
  const reads = state.requests.filter(row => row.path.startsWith('/api/v1/lms/'));
  expect(reads.every(row => row.method === 'GET' && row.bearer && !row.bridge)).toBe(true);
  expect(reads.filter(row => /attempts|progress|\/result/.test(row.path))).toEqual([]);
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });

for (const actor of ['tutor', 'tutor-student'] as const) test(`preview discovery and keyboard reading for ${actor}`, async ({ page }) => {
  await signIn(page, actor, `/classes/${seed.classA}`);
  const link = page.getByRole('link', { name: 'Preview: Module preview fixture', exact: true });
  await link.focus(); await page.keyboard.press('Enter'); await expect(page).toHaveURL(path);
  await expect(page.getByText('Scoped answer explanation', { exact: true })).toBeVisible();
  await expect(page.getByText('Correct answer', { exact: true })).toBeVisible();
  const index = page.getByRole('link', { name: 'Question 1', exact: true });
  await index.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Question 1', exact: true })).toBeFocused();
  await expect(page.getByRole('timer')).toHaveCount(0); await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /start|submit|save/i })).toHaveCount(0);
  await expect(page.locator('.lms-math math')).toHaveCount(1);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  expect(await page.evaluate(() => 'previewUnsafe' in window)).toBe(false);
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'My classes', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  // Contrast is measured in normal colours; forced colours replace the palette the scan reads.
  await page.emulateMedia({ forcedColors: 'none' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
for (const mode of ['empty', 'partial', 'failure', 'conflict', 'refused', 'expired', 'malformed', 'media-failure', 'media-expired'] as const) test(`preview ${mode} keeps only admitted content`, async ({ page }) => {
  scenario = mode; await signIn(page, 'tutor', path);
  if (mode === 'empty') await expect(page.getByText('No questions are available in this test preview.')).toBeVisible();
  else if (mode === 'partial') { await expect(page.getByText('Correct answer unavailable', { exact: true })).toBeVisible(); await expect(page.getByText('No explanation is available for this question.')).toBeVisible(); }
  else if (mode === 'media-failure') {
    await expect(page.getByText('This image could not be loaded.')).toBeVisible();
    await expect(page.getByText('Scoped answer explanation', { exact: true })).toBeVisible();
    scenario = 'normal'; await page.getByRole('button', { name: 'Retry image', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Question image', exact: true })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('An accessible alternative is required');
  } else {
    if (mode === 'refused') await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
    else await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)').first()).toBeVisible();
    await expect(page.getByText('Scoped answer explanation', { exact: true })).toHaveCount(0);
  }
});
for (const [actor, id] of [['student-one', testId], ['tutor-analyst', testId], ['tutor', foreignId], ['tutor', entranceId]] as const) test(`preview refuses ${actor} for ${id}`, async ({ page }) => {
  await signIn(page, actor, `/tests/${id}/preview`);
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  await expect(page.getByText('Scoped answer explanation', { exact: true })).toHaveCount(0);
  expect(await page.content()).not.toMatch(/Foreign answer key|Entrance answer key/);
});
test('preview removes cached answers on session change and rechecks a revoked capability', async ({ page }) => {
  await signIn(page, 'tutor', path); await expect(page.getByText('Scoped answer explanation', { exact: true })).toBeVisible();
  // The listener exists only after hydration of the streamed section, so repeat the signal until it is observed.
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'authjs.session' })));
    await expect(page.getByText('Scoped answer explanation', { exact: true })).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  capability = false; await page.reload();
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
});

const insightsPath = `/tests/${testId}/insights`;
for (const actor of ['tutor', 'tutor-student'] as const) test(`insights contextual discovery and accessible exact evidence for ${actor}`, async ({ page }) => {
  await signIn(page, actor, `/classes/${seed.classA}`);
  const link = page.getByRole('link', { name: 'Insights: Module preview fixture', exact: true });
  await link.focus(); await page.keyboard.press('Enter'); await expect(page).toHaveURL(insightsPath);
  const table = page.getByRole('table', { name: 'Knowledge point evidence from the linked class' });
  await expect(table.getByRole('cell', { name: '25%', exact: true })).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: /^0%$/ })).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveCount(4);
  await expect(table.getByRole('rowheader', { name: 'Topic 1 (KP-1)', exact: true })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(/k{20}/);
  await expect(page.getByText(/including ungraded links/)).toBeVisible();
  await expect(page.getByRole('button', { name: /publish|save|submit|start/i })).toHaveCount(0);
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  await expect(table).toBeVisible();
  await page.emulateMedia({ forcedColors: 'none' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
for (const mode of ['empty', 'zero', 'null', 'long', 'score-failure', 'kp-failure', 'failure', 'malformed', 'refused', 'expired'] as const) test(`insights ${mode} admits only scoped aggregate evidence`, async ({ page }) => {
  scenario = mode; await signIn(page, 'tutor', insightsPath);
  if (mode === 'refused' || mode === 'expired') {
    // QA-06: a refusal is the uniform 404 page; an ended session keeps the insights page's own recovery.
    await expect(page.getByRole('heading', { name: mode === 'refused' ? 'Page unavailable' : 'Test insights unavailable' })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0); await expect(page.locator('dd')).toHaveCount(0);
  } else if (mode === 'empty') {
    await expect(page.getByText('No scored attempts yet.')).toBeVisible(); await expect(page.getByText('No knowledge point evidence yet.')).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible(); await expect(page.getByText('0%', { exact: true })).toHaveCount(0);
  } else if (mode === 'null') {
    await expect(page.getByText('Unavailable', { exact: true })).toBeVisible(); await expect(page.getByText('No answer evidence yet', { exact: true })).toBeVisible();
  } else if (mode === 'zero') {
    await expect(page.getByRole('table').getByRole('cell', { name: '0%', exact: true })).toBeVisible();
    await expect(page.locator('dd').filter({ hasText: /^0%$/ })).toHaveCount(3);
  } else if (mode === 'long') {
    await expect(page.getByRole('rowheader')).toHaveCount(20);
    for (const width of [320, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  } else {
    const failedScore = mode !== 'kp-failure';
    await expect(page.getByText(failedScore ? 'Score statistics could not be loaded.' : 'Knowledge point evidence could not be loaded.')).toBeVisible();
    if (mode === 'score-failure') await expect(page.getByRole('table').getByRole('cell', { name: '25%', exact: true })).toBeVisible();
    if (mode === 'kp-failure') await expect(page.locator('dd').filter({ hasText: /^25%$/ })).toBeVisible();
    if (mode === 'failure' || mode === 'malformed') await expect(page.getByText('Knowledge point evidence could not be loaded.')).toBeVisible();
    const other = state.requests.filter(row => row.path.endsWith(failedScore ? '/kp_cohort' : '/score_stats')).length;
    scenario = 'normal'; await page.getByRole('button', { name: failedScore ? 'Retry score statistics' : 'Retry knowledge point evidence', exact: true }).click();
    await expect(page.getByRole('heading', { name: failedScore ? 'Score statistics' : 'Knowledge point evidence', exact: true })).toBeFocused();
    expect(state.requests.filter(row => row.path.endsWith(failedScore ? '/kp_cohort' : '/score_stats')).length).toBe(other);
  }
});
for (const [actor, id] of [['student-one', testId], ['tutor-analyst', testId], ['tutor', foreignId], ['tutor', entranceId]] as const) test(`insights refuses ${actor} for ${id}`, async ({ page }) => {
  await signIn(page, actor, `/tests/${id}/insights`);
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0); await expect(page.locator('dd')).toHaveCount(0);
});
test('insights refresh clears both sections on refusal and never restores old evidence', async ({ page }) => {
  await signIn(page, 'tutor', insightsPath);
  await expect(page.getByRole('table').getByRole('cell', { name: '25%', exact: true })).toBeVisible();
  scenario = 'refused'; await page.getByRole('button', { name: 'Refresh test insights', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Test insights unavailable' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0); await expect(page.locator('dd')).toHaveCount(0);
});
test('insights clears evidence on session signals and rechecks a revoked capability', async ({ page }) => {
  await signIn(page, 'tutor', insightsPath);
  await expect(page.getByRole('table').getByRole('cell', { name: '25%', exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'authjs.session' })));
  await expect(page.getByRole('table')).toHaveCount(0);
  capability = false; await page.reload();
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  await expect(page.locator('dd')).toHaveCount(0);
});

// P14-06: the full-inventory gate on the Tutor preview and insights routes.
for (const [name, route, ready] of [
  ['preview', path, 'Scoped answer explanation'],
  ['insights', insightsPath, 'Knowledge point evidence from the linked class'],
] as const) test(`${name}: inventory gate at 320, 375, 768 and 1440`, async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) !== 1440, 'The gate drives every width itself.');
  test.setTimeout(120_000);
  scenario = 'normal';
  await signIn(page, 'tutor', route);
  await expect(name === 'preview' ? page.getByText(ready, { exact: true }) : page.getByRole('table', { name: ready })).toBeVisible();
  await inventoryGate(page, name);
});
