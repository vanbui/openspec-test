import { expect, test, type Page, type Request } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

import manifest from '../../csrm/e2e/phase2-visual.manifest.json';
import { expectFocusVisible } from '../../csrm/e2e/helpers/focus';
import { signInAs } from '../../csrm/e2e/helpers/navigation';

type Cell = { id: string; state: string; viewport: { width: number; height: number }; colorPreference: 'light' | 'dark' };
type Font = { family: string; weight: string; style: string; status: string };
type Capture = { image: string; sha256: string; render: number; context: string; fonts: Font[]; stable: boolean; assetsReady: boolean; networkErrors: string[]; abortedSameOrigin: string[] };
type RecordCell = { id: string; cell: Cell; actor: string; sourceRoute: string; route: string; browserVersion: string; seedClock: string; captures: Capture[] };
type Runner = {
  contained(root: string, path: string): string;
  ignoredDirectory(root: string, path: string): string;
  readJson(path: string): { manifest: typeof manifest; seed: { clock: string } };
  assertSame(expected: unknown, actual: unknown, label: string): void;
  sha256(bytes: Buffer): string;
};
const root = resolve(__dirname, '../../..');
const directory = process.env.P5_VISUAL_DIRECTORY;
const cells: Cell[] = manifest.states.flatMap((state) => manifest.viewports.flatMap((viewport) =>
  (['light', 'dark'] as const).map((colorPreference) => ({ id: `${state.id}-${viewport.width}x${viewport.height}-${colorPreference}`, state: state.id, viewport, colorPreference }))));
const records: RecordCell[] = [];
let runner: Runner;
let sha256: (bytes: Buffer) => string;

test.skip(!directory, 'Run only through scripts/lms/capture-phase5-csrm-visual.mjs');
test.describe.configure({ mode: 'serial', retries: 0 });
test.setTimeout(180_000);

test.beforeAll(async ({ browser, browserName }, info) => {
  if (!directory) throw new Error('Capture output missing');
  // The runner writes this CommonJS guard from its own checks; Playwright's loader cannot import the ES module runner.
  runner = createRequire(__filename)(join(directory, 'guard.cjs')) as Runner;
  ({ sha256 } = runner);
  runner.ignoredDirectory(root, directory);
  const contract = runner.readJson(runner.contained(root, join(directory, 'contract.json')));
  runner.assertSame(contract.manifest, manifest, 'Frozen capture manifest');
  expect(contract.seed.clock).toBe(manifest.environment.fixedBrowserTime);
  expect(process.env.P5_SEED_CLOCK).toBe(contract.seed.clock);
  expect(browserName).toBe(manifest.browser.name);
  expect(browser.version()).toBe(manifest.browser.version);
  expect(info.project.name).toBe(manifest.browser.project);
  expect(info.project.use.headless).toBe(true);
});

async function settled(page: Page, selectors: string[]): Promise<Font[]> {
  await expect(page.locator('main')).toBeVisible();
  for (const selector of selectors) await expect(page.locator(selector).first()).toBeVisible();
  await expect(page.locator('[data-slot="skeleton"], [aria-busy="true"]')).toHaveCount(0);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    if (document.fonts.status !== 'loaded') throw new Error('FONTS_NOT_READY');
    const faces = Array.from(document.fonts);
    if (faces.some((font) => font.status === 'error')) throw new Error('FONT_LOAD_FAILED');
    const loaded = faces.filter((font) => font.status === 'loaded');
    // CSRM lists its latin-ext and vietnamese subsets first and next/font adds local fallback faces, so a stack holds
    // faces that never load. The face that renders text is the first family's face whose unicode-range covers every
    // character at the element's weight and style; that face must be loaded. A stack with no covering web face fails.
    const unquote = (family: string) => family.trim().replaceAll(/["']/g, '');
    const ranges = (face: FontFace) => face.unicodeRange.split(',').map((part) => {
      const [low, high = low] = part.trim().replace(/^U\+/i, '').split('-');
      return [parseInt(low.replaceAll('?', '0'), 16), parseInt(high.replaceAll('?', 'F'), 16)];
    });
    const covers = (face: FontFace, text: string) => Array.from(text).every((character) => {
      const code = character.codePointAt(0)!;
      return /\s/.test(character) || ranges(face).some(([low, high]) => code >= low && code <= high);
    });
    const weightMatches = (face: FontFace, weight: string) => {
      const [low, high = low] = face.weight.split(' ').map(Number);
      return Number(weight) >= low && Number(weight) <= high;
    };
    for (const element of document.querySelectorAll('body, main *, header *, [role="alertdialog"] *')) {
      // Only the element's own text nodes render in its font; descendants carry their own computed fonts.
      const text = Array.from(element.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').trim();
      if (!element.getClientRects().length || !text) continue;
      // Hidden and screen-reader-only text (clipped to at most 1x1) is never painted, so its face need not load.
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const box = element.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const style = getComputedStyle(element);
      const where = `${element.tagName.toLowerCase()} "${text.slice(0, 40)}" in ${style.fontStyle} ${style.fontWeight} ${style.fontFamily}`;
      let rendering: FontFace | undefined;
      for (const family of style.fontFamily.split(',').map(unquote)) {
        rendering = faces.find((face) => unquote(face.family) === family && face.style === style.fontStyle
          && weightMatches(face, style.fontWeight) && covers(face, text));
        if (rendering) break;
      }
      if (!rendering) throw new Error(`VISIBLE_FONT_MISSING: ${where}`);
      if (rendering.status !== 'loaded') throw new Error(`VISIBLE_FONT_UNAVAILABLE: ${where} (${rendering.family} ${rendering.status})`);
    }
    if (!loaded.length) throw new Error('NO_LOADED_WEBFONTS');
    for (const image of document.images) {
      await image.decode();
      if (!image.complete || image.naturalWidth === 0) throw new Error('IMAGE_NOT_READY');
    }
    let previous = ''; let stable = 0;
    for (let frame = 0; frame < 120; frame++) {
      await new Promise<void>((done) => requestAnimationFrame(() => done()));
      const geometry = Array.from(document.querySelectorAll('main *, header *, [role="alertdialog"] *'))
        .filter((element) => element.getClientRects().length)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return [element.tagName, element.textContent, rect.x, rect.y, rect.width, rect.height];
        });
      const current = JSON.stringify(geometry);
      stable = current === previous ? stable + 1 : 0; previous = current;
      if (stable >= 3) return loaded.map(({ family, weight, style, status }) => ({ family, weight, style, status }));
    }
    throw new Error('LAYOUT_DID_NOT_STABILIZE');
  });
  return fonts;
}

async function openState(page: Page, state: (typeof manifest.states)[number]) {
  if (state.actor !== 'Requestor' && state.actor !== 'Security Analyst') throw new Error('Unknown actor');
  await signInAs(page, state.actor);
  await page.goto(state.route);
  await page.addStyleTag({ content: manifest.readiness.motionCss });
  const action = 'action' in state ? state.action : undefined;
  if (action) {
    await page.getByRole('main').getByRole('link', { name: manifest.fixtures.questionnaireTitle, exact: true }).filter({ visible: true }).first().click();
    await page.waitForURL((url) => new RegExp(manifest.fixtures.detailPathPattern).test(url.pathname));
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: manifest.fixtures.questionnaireTitle, exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByText(manifest.fixtures.questionnaireNumber, { exact: true }).first()).toBeVisible();
    await page.addStyleTag({ content: manifest.readiness.motionCss });
    const triggers = page.getByRole('main').getByRole('button', { name: /^Delete question:/ }).filter({ visible: true }).and(page.locator(':enabled'));
    await expect(triggers.first()).toBeVisible();
    if (action !== 'questionnaire-detail') {
      await triggers.first().click();
      const dialog = page.getByRole('alertdialog', { name: 'Delete this question?' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Delete question', exact: true })).toBeVisible();
      if (action === 'questionnaire-dialog-focus') await expectFocusVisible(dialog.getByRole('button', { name: 'Delete question', exact: true }), 'confirmation Delete question');
    }
  }
  if (state.id === 'requestor-shell') await expect(page.getByRole('region', { name: 'Needs your action', exact: true })).toBeVisible();
  if (state.id === 'analyst-shell') await expect(page.locator('[data-slot="kpi-tile"] [data-slot="kpi-tile-value"]:visible')).toHaveCount(4);
  if (state.id === 'form') await expect(page.getByRole('heading', { level: 1, name: 'New request', exact: true })).toBeVisible();
  if (state.id === 'empty') await expect(page.locator('[data-ui-state="empty"]').getByRole('heading').first()).toBeVisible();
  if (state.id === 'refusal') {
    await expect(page.locator('[data-ui-state]')).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.locator('a[href*="/app/review/assessments/"], a[href*="/app/review/questionnaires/"], a[href*="/app/admin/controls/"]')).toHaveCount(0);
  }
  await expect(page.getByRole('banner', { includeHidden: true }).getByText(state.actor, { exact: true })).toBeVisible();
}

for (const cell of cells) {
  test(`CSRM token regression ${cell.id}`, async ({ browser }) => {
    if (!directory) throw new Error('Capture output missing');
    const state = manifest.states.find((entry) => entry.id === cell.state);
    if (!state) throw new Error('Unknown state');
    const baseURL = process.env.CSRM_E2E_WEB_ORIGIN;
    if (!baseURL || new URL(baseURL).hostname !== '127.0.0.1') throw new Error('Local harness URL missing');
    const captures: Capture[] = [];
    let resolvedRoute = '';
    for (const render of [1, 2]) {
      const context = await browser.newContext({ baseURL, viewport: cell.viewport, deviceScaleFactor: manifest.deviceScaleFactor,
        locale: manifest.environment.locale, timezoneId: manifest.environment.timezoneId, reducedMotion: 'reduce',
        colorScheme: cell.colorPreference, serviceWorkers: 'block' });
      const networkErrors: string[] = [];
      const aborted: string[] = [];
      const pending = new Set<Request>();
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== baseURL) { networkErrors.push('UNEXPECTED_NETWORK_ORIGIN'); await route.abort(); }
        else await route.continue();
      });
      context.on('request', (request) => pending.add(request));
      context.on('requestfinished', (request) => pending.delete(request));
      context.on('requestfailed', (request) => {
        pending.delete(request);
        const url = new URL(request.url());
        // Navigation cancels same-origin prefetches and superseded loads; the browser reports them as aborted. They
        // are recorded, not failed. Any other failure, or any aborted request from another origin, fails the cell.
        if (request.failure()?.errorText === 'net::ERR_ABORTED' && url.origin === baseURL) aborted.push(`${request.resourceType()}:${url.pathname}`);
        else networkErrors.push(`REQUEST_FAILED:${request.failure()?.errorText ?? 'unknown'}:${url.pathname}`);
      });
      context.on('response', (response) => {
        // The refusal cell exercises a real forbidden document/RSC response.
        const url = new URL(response.url());
        const expectedRefusal = state.id === 'refusal' && response.status() === 403 && url.pathname === '/app/review/questionnaires';
        if (response.status() >= 400 && !expectedRefusal) networkErrors.push(`HTTP_${response.status()}:${url.pathname}`);
      });
      try {
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date(manifest.environment.fixedBrowserTime));
        await openState(page, state);
        const fonts = await settled(page, state.ready);
        await expect.poll(() => pending.size).toBe(0);
        expect(networkErrors).toEqual([]);
        expect(await page.evaluate(() => devicePixelRatio)).toBe(1);
        expect(await page.evaluate(() => navigator.language)).toBe(manifest.environment.locale);
        expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(manifest.environment.timezoneId);
        expect(await page.evaluate(() => new Date().toISOString())).toBe(manifest.environment.fixedBrowserTime);
        expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(cell.colorPreference === 'dark');
        expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
        await expect(page.locator('html')).toHaveCSS('color-scheme', manifest.expectedRenderedColorScheme);
        const url = new URL(page.url());
        const route = `${url.pathname}${url.search}`;
        if (resolvedRoute) expect(route).toBe(resolvedRoute);
        resolvedRoute = route;
        await page.mouse.move(0, 0);
        await settled(page, state.ready);
        const image = `${cell.id}-${render}.png`;
        const png = await page.screenshot({ path: runner.contained(root, join(directory, image)), animations: 'disabled', caret: 'hide', scale: 'css', fullPage: false });
        expect(networkErrors).toEqual([]);
        captures.push({ image, sha256: sha256(png), render, context: randomUUID(), fonts, assetsReady: true, stable: true, networkErrors, abortedSameOrigin: aborted });
      } finally { await context.close(); }
    }
    records.push({ id: cell.id, cell, actor: state.actor, sourceRoute: state.route, route: resolvedRoute,
      browserVersion: browser.version(), seedClock: manifest.environment.fixedBrowserTime, captures });
    writeFileSync(runner.contained(root, join(directory, `${cell.id}.json`)), JSON.stringify(records.at(-1), null, 2), { flag: 'wx', mode: 0o600 });
    const bytesEqual = readFileSync(join(directory, captures[0].image)).equals(readFileSync(join(directory, captures[1].image)));
    writeFileSync(runner.contained(root, join(directory, `${cell.id}.stability.json`)), JSON.stringify({ id: cell.id,
      firstHash: captures[0].sha256, secondHash: captures[1].sha256, bytesEqual }), { flag: 'wx', mode: 0o600 });
    expect(bytesEqual).toBe(true);
  });
}

test.afterAll(() => {
  if (!directory || records.length !== cells.length) return;
  writeFileSync(runner.contained(root, join(directory, 'cells.json')), JSON.stringify(records, null, 2), { flag: 'wx', mode: 0o600 });
});
