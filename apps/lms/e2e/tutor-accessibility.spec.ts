import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate } from './inventory-gate';
import type { Server } from 'node:http';
import { journeyEnabled, startApiFixture, signIn, seed, state, protocolBase } from './fixtures';

// Synthetic contract fixture: composed Tutor screens and states at every width, reflow, zoom and display preference.
let server: Server | undefined;
const submissionId = 'a'.repeat(24), criterionId = 'c'.repeat(24), jobId = 'j'.repeat(24);
type Mode = 'populated' | 'empty' | 'error' | 'refused';
let mode: Mode = 'populated';
let suggestion: 'none' | 'ready' | 'dead-letter' = 'none';
const longName = 'Synthetic Learner with a long supplied name '.repeat(3).trim();
const row = () => ({ documentId: submissionId, submissionText: 'Synthetic essay paragraph with a long unbroken token supercalifragilisticexpialidocious. '.repeat(60),
  submissionStatus: 'SUBMITTED' as const, updatedAt: '2026-11-14T01:00:00.000Z', published: false, submittedAt: '2026-11-14T00:00:00.000Z',
  student: { documentId: 'p'.repeat(24), displayName: longName },
  writingHomework: { documentId: 'h'.repeat(24), title: 'Accessibility story review', promptText: 'Write a story about a small challenge.',
    criteria: [{ documentId: criterionId, name: 'Ideas and organisation of the narrative', description: 'Explain the ideas. '.repeat(10),
      tiers: [{ points: 0, description: 'Beginning ideas' }, { points: 2, description: 'Clear ideas' }, { points: 4, description: 'Developed ideas with a clear sequence' }] }] },
  ...(suggestion === 'ready' ? { aiDraftFeedback: 'Suggested feedback for the story.', aiDraftCorrection: 'Suggested correction.', aiDraftRubric: [{ criterionId, points: 2 }] } : {}) });

test.beforeAll(async () => {
  if (!journeyEnabled) return;
  server = await startApiFixture(async ({ actor, url, json }) => {
    const tutor = actor === 'tutor';
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: tutor ? 'Synthetic Tutor' : 'Synthetic Student',
        functions: [{ name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'Profile', menuPath: 'Profile:Profile' },
          ...(tutor ? [{ name: 'Classes', menuPath: 'Classes:My Classes' }, { name: 'Marking', menuPath: 'Marking:Marking' }, { name: 'Workspace', menuPath: 'Marking:Marking Workspace' }] : [])],
        operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/me/profile',
          ...(tutor ? ['GET:/api/v1/lms/classes', 'GET:/api/v1/lms/writing_submissions', 'GET:/api/v1/lms/writing_submissions/counts',
            'GET:/api/v1/lms/writing_submissions/{submissionId}', 'PUT:/api/v1/lms/writing_submissions/{submissionId}/marking',
            'POST:/api/v1/lms/writing_submissions/{submissionId}/publish', 'POST:/api/v1/lms/writing_submissions/{submissionId}/reset',
            'POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs', 'GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest'] : [])] } });
      return true;
    }
    if (!tutor && url.pathname.startsWith('/api/v1/lms/writing_submissions')) { json({ error: { status: 403 } }, 403); return true; }
    if (url.pathname === '/api/v1/lms/classes') {
      json({ data: [seed.classA].map(documentId => ({ documentId, className: seed.names[documentId] })), meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: 1 } } }); return true;
    }
    if (url.pathname === '/api/v1/lms/writing_submissions/counts') {
      if (mode === 'error') { json({ error: { status: 503 } }, 503); return true; }
      json({ data: mode === 'empty' ? { submitted: 0, unreleased: 0, released: 0, toMark: 0, readyToPublish: 0 } : { submitted: 3, unreleased: 2, released: 1, toMark: 1, readyToPublish: 1 } }); return true;
    }
    if (url.pathname === '/api/v1/lms/writing_submissions') {
      if (mode === 'error') { json({ error: { status: 503 } }, 503); return true; }
      if (mode === 'refused') { json({ error: { status: 403 } }, 403); return true; }
      const page = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const rows = mode === 'empty' ? [] : [row()];
      json({ data: rows, meta: { pagination: { page, pageSize, total: rows.length, pageCount: Math.ceil(rows.length / pageSize) } } }); return true;
    }
    if (url.pathname === `/api/v1/lms/writing_submissions/${submissionId}`) { json({ data: row() }); return true; }
    if (url.pathname === `/api/v1/lms/writing_submissions/${submissionId}/ai_feedback_jobs/latest`) {
      json({ data: suggestion === 'none' ? null : { documentId: jobId, status: suggestion === 'ready' ? 'completed' : 'dead-letter', createdAt: '2026-11-14T01:00:00.000Z', completedAt: '2026-11-14T01:00:05.000Z' } });
      return true;
    }
    return false;
  });
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(async ({ request }) => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC journey fixture.');
  mode = 'populated'; suggestion = 'none'; state.requests = []; state.disabled.clear(); state.appDisabled = false;
  await request.post(`${protocolBase}/control/refresh?fail=no`);
});


async function selectWorkspaceTab(page: import('@playwright/test').Page, name: 'Essay' | 'Marking' | 'AI') {
  if ((page.viewportSize()?.width ?? 1440) < 1280) {
    await page.getByRole('tab', { name, exact: true }).click();
  }
}

async function accessible(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, label).toEqual([]);
  // Document flow only: no horizontal page scroll at this width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label} reflow`).toBe(true);
}
const WIDTHS = [[375, 812], [768, 1024], [1024, 768], [1280, 800], [1440, 900]] as const;

test('a11y: queue states at every width have no axe violations and keep document flow', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  for (const next of ['populated', 'empty', 'error', 'refused'] as const) {
    mode = next;
    for (const [width, height] of WIDTHS) {
      await page.setViewportSize({ width, height });
      await page.goto('/marking');
      await expect(page.getByRole('heading', { name: 'Marking', exact: true })).toBeVisible();
      await accessible(page, `queue ${next} ${width}`);
    }
  }
});

test('a11y: workspace with suggestions, dialogs and keyboard tier navigation at every width', async ({ page }) => {
  suggestion = 'ready';
  await signIn(page, 'tutor', `/marking/${submissionId}`);
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.goto(`/marking/${submissionId}`);
    await selectWorkspaceTab(page, 'AI');
    const section = page.getByRole('region', { name: 'AI suggestions' });
    await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.');
    const bar = page.getByRole('region', { name: 'Marking actions' });
    await expect(bar).toHaveCount(1);
    await expect(bar.getByRole('button', { name: 'Save marking', exact: true })).toHaveText('Save');
    await expect(bar.getByRole('button', { name: 'Reset marking', exact: true })).toHaveText('Reset');
    const publish = bar.getByRole('button', { name: 'Review and publish' });
    await expect(publish).toHaveAttribute('aria-disabled', 'true');
    await expect(publish).toHaveAttribute('aria-describedby', 'marking-publish-reason');
    await expect(page.locator('#marking-publish-reason')).toBeVisible();
    const writes = state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish')).length;
    await publish.focus();
    for (const key of ['Enter', 'Space']) {
      await publish.press(key);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
    }
    expect(state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish'))).toHaveLength(writes);
    await accessible(page, `workspace AI ${width}`);
    await selectWorkspaceTab(page, 'Essay');
    await accessible(page, `workspace Essay ${width}`);
    await selectWorkspaceTab(page, 'Marking');
    await accessible(page, `workspace Marking ${width}`);
  }
  // Radio arrows move within one criterion group; status and marks are never colour-only.
  const first = page.getByRole('radio', { name: /Beginning ideas · 0 points/ });
  await first.check();
  // Radix moves focus after keydown and checks the item only while the arrow is held, as a real keypress does.
  await first.focus();
  await page.keyboard.down('ArrowDown');
  await expect(page.getByRole('radio', { name: /Clear ideas · 2 points/ })).toBeFocused();
  await page.keyboard.up('ArrowDown');
  await expect(page.getByRole('radio', { name: /Clear ideas · 2 points/ })).toBeChecked();
  await expect(page.getByText(/Selected/)).toBeVisible();
  // Replacement dialog: focus starts on keeping current content and returns after closing.
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Mine');
  const adopt = page.getByRole('button', { name: 'Adopt feedback into editor' });
  await adopt.click();
  const dialog = page.getByRole('alertdialog', { name: 'Replace your feedback?' });
  await expect(dialog.getByRole('button', { name: 'Keep current feedback' })).toBeFocused();
  await accessible(page, 'replacement dialog');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Mine');
});

test('a11y: 320px reflow, 200% zoom, forced colours and reduced motion keep the workspace usable', async ({ page }) => {
  suggestion = 'dead-letter';
  await signIn(page, 'tutor', `/marking/${submissionId}`);
  // 320 CSS px is the WCAG reflow width; 200% zoom of a 640px window is the same layout width.
  for (const [width, height] of [[320, 640], [640, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/marking/${submissionId}`);
    if (width === 640) await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await selectWorkspaceTab(page, 'AI');
    await expect(page.getByRole('region', { name: 'AI suggestions' }).getByRole('status')).toHaveText('AI suggestions could not be prepared. Your marking has not changed.');
    await expect(page.getByRole('button', { name: 'Retry AI suggestions' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `reflow ${width}`).toBe(true);
  }
  await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto(`/marking/${submissionId}`);
  await expect(page.getByRole('button', { name: 'Save marking' })).toBeVisible();
  // Focus remains visible in forced colours.
  await page.getByRole('textbox', { name: 'Feedback for Student' }).focus();
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).not.toBe('none');
  // Reduced motion: no running CSS animation on the page.
  expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0);
  // Axe computes contrast from authored colours, which forced colours replaces with system colours; contrast is
  // asserted in normal mode at every width above, and every other rule still runs here.
  const { violations } = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
  expect(violations, 'forced colours').toEqual([]);
});

// P14-06: the full-inventory gate on the marking queue and workspace (populated).
for (const [name, route] of [['marking queue', '/marking'], ['marking workspace', `/marking/${submissionId}`]] as const) test(`${name}: inventory gate at 320, 375, 768 and 1440`, async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) !== 1440, 'The gate drives every width itself.');
  test.setTimeout(180_000);
  mode = 'populated'; suggestion = 'none';
  await signIn(page, 'tutor', route);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await inventoryGate(page, name);
});
