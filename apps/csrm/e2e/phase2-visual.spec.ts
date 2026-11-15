import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { release } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import frozen from './phase2-visual.manifest.json';
import { expectFocusVisible } from './helpers/focus';
import { signInAs } from './helpers/navigation';

type Manifest = typeof frozen;
type Cell = { id: string; state: string; viewport: { width: number; height: number }; colorPreference: 'light' | 'dark' };
type PixelResult = { equal: boolean; differingPixels: number; dimensionsMatch: boolean };
type ImageRecord = { id: string; cell: Cell; image: string; sha256: string; fontsReady: boolean; stable: boolean; colorScheme: string; route: string };
// Keep the pure Node verifier shared with the CLI without adding a declaration file to the task scope.
let verifier: {
  loadManifest(root: string): Manifest;
  cellsFor(manifest: Manifest): Cell[];
  safeId(id: string): string;
  liveInputs(root: string, manifest: Manifest): Record<string, string | null>;
  validateInputs(manifest: Manifest, inputs: Record<string, string | null>, mode: string): void;
  treeDigest(root: string): string;
  runDirectory(root: string, id: string, mode: string): string;
  verifyBefore(root: string, id: string): { directory: string };
  verifyAfter(root: string, before: string, after: string): unknown;
  comparePng(before: Buffer, after: Buffer): PixelResult;
  sha256(bytes: Buffer): string;
};

const root = resolve(__dirname, '../../..');
const manifest = frozen;
const cells: Cell[] = manifest.states.flatMap((state) => manifest.viewports.flatMap((viewport) => (['light', 'dark'] as const).map((colorPreference) => ({
  id: `${state.id}-${viewport.width}x${viewport.height}-${colorPreference}`, state: state.id, viewport, colorPreference,
}))));
const records: ImageRecord[] = [];
const differences: { id: string; result: PixelResult }[] = [];
let mode: 'before' | 'after';
let runId: string;
let directory: string;
let beforeRun: string | undefined;
let beforeDirectory: string | undefined;
let inputs: Record<string, string | null>;
let initialTree: string;
let browserVersion: string;
let gitHead: string;

// All settings apply to both dimensions, under the existing desktop project.
test.use({ deviceScaleFactor: manifest.deviceScaleFactor, locale: manifest.environment.locale,
  timezoneId: manifest.environment.timezoneId, contextOptions: { reducedMotion: 'reduce' }, colorScheme: 'light' });
test.describe.configure({ mode: 'serial', retries: 0 });
// The ordinary E2E suite leaves this capture alone; it runs only when a mode is requested.
test.skip(!process.env.PHASE2_VISUAL_MODE, 'Phase 2 visual capture runs only with PHASE2_VISUAL_MODE=before|after');

async function ready(page: Page, selectors: string[]) {
  await expect(page.locator('main')).toBeVisible();
  for (const selector of selectors) await expect(page.locator(selector).first()).toBeVisible();
  await expect(page.locator('[data-slot="skeleton"], [aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(async () => { await document.fonts.ready; });
  expect(await page.evaluate(() => document.fonts.status)).toBe('loaded');
  await page.evaluate(async () => {
    let previous = ''; let stable = 0;
    for (let frame = 0; frame < 120; frame += 1) {
      await new Promise<void>((done) => requestAnimationFrame(() => done()));
      const geometry = Array.from(document.querySelectorAll('main *, header *, [role="alertdialog"] *'))
        .filter((element) => element.getClientRects().length)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return [element.tagName, element.textContent, rect.x, rect.y, rect.width, rect.height];
        });
      const current = JSON.stringify(geometry);
      stable = current === previous ? stable + 1 : 0; previous = current;
      if (stable >= 3) return;
    }
    throw new Error('VISUAL_READINESS_DID_NOT_STABILIZE');
  });
}

test.beforeAll(async ({ browser, browserName }, info) => {
  const moduleUrl = pathToFileURL(join(root, 'scripts/lms/verify-visual-evidence.mjs')).href;
  verifier = await import(moduleUrl);
  expect(verifier.loadManifest(root)).toEqual(manifest);
  expect(verifier.cellsFor(manifest)).toEqual(cells);
  expect(info.project.name).toBe(manifest.browser.project);
  if (process.env.PHASE2_VISUAL_MODE !== 'before' && process.env.PHASE2_VISUAL_MODE !== 'after') {
    throw new Error('Set PHASE2_VISUAL_MODE=before|after');
  }
  mode = process.env.PHASE2_VISUAL_MODE;
  runId = verifier.safeId(process.env.PHASE2_VISUAL_RUN ?? new Date().toISOString().replace(/[^0-9TZ]/g, ''));
  browserVersion = browser.version();
  expect(browserName).toBe(manifest.browser.name);
  expect(browserVersion).toBe(manifest.browser.version);
  expect({ os: process.platform, architecture: process.arch, release: release() }).toEqual(manifest.platform);
  expect(info.project.use.headless ?? true).toBe(manifest.browser.headless);
  inputs = verifier.liveInputs(root, manifest);
  verifier.validateInputs(manifest, inputs, mode);
  if (mode === 'after') {
    beforeRun = verifier.safeId(process.env.PHASE2_VISUAL_BEFORE ?? '');
    beforeDirectory = verifier.verifyBefore(root, beforeRun).directory;
  }
  initialTree = verifier.treeDigest(root);
  gitHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  directory = verifier.runDirectory(root, runId, mode);
  // Reserve the run itself atomically. A failed/partial run is immutable too; choose a fresh ID.
  const runRoot = resolve(directory, '../..');
  mkdirSync(resolve(runRoot, '..'), { recursive: true });
  mkdirSync(runRoot);
  mkdirSync(directory, { recursive: true });
});

for (const cell of cells) {
  test(`phase2 visual ${cell.id}`, async ({ page }) => {
    const state = manifest.states.find((entry) => entry.id === cell.state);
    if (!state) throw new Error(`Unknown visual state: ${cell.state}`);
    if (state.actor !== 'Requestor' && state.actor !== 'Security Analyst') throw new Error('Unknown visual actor');
    await page.setViewportSize(cell.viewport);
    await page.emulateMedia({ colorScheme: cell.colorPreference, reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date(manifest.environment.fixedBrowserTime));
    await signInAs(page, state.actor);
    await page.goto(state.route);
    await page.addStyleTag({ content: manifest.readiness.motionCss });
    // These actions and selectors mirror the conformance spec's seeded detail and non-mutating confirmation.
    const action = 'action' in state ? state.action : undefined;
    if (action) {
      await page.getByRole('main').getByRole('link', { name: manifest.fixtures.questionnaireTitle, exact: true })
        .filter({ visible: true }).first().click();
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
    await ready(page, state.ready);
    expect(await page.evaluate(() => window.devicePixelRatio)).toBe(1);
    expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(cell.colorPreference === 'dark');
    await expect(page.locator('html')).toHaveCSS('color-scheme', manifest.expectedRenderedColorScheme);
    await page.mouse.move(0, 0);
    const image = `${cell.id}.png`;
    const png = await page.screenshot({ path: join(directory, image), animations: 'disabled', caret: 'hide', scale: 'css', fullPage: false,
      mask: manifest.readiness.masks.map((selector: string) => page.locator(selector)) });
    records.push({ id: cell.id, cell, image, sha256: verifier.sha256(png), fontsReady: true, stable: true, colorScheme: 'light', route: new URL(page.url()).pathname });
    if (beforeDirectory) differences.push({ id: cell.id, result: verifier.comparePng(readFileSync(join(beforeDirectory, image)), png) });
  });
}

test.afterAll(() => {
  if (records.length !== cells.length) return; // Incomplete captures never receive a completed run record.
  expect(verifier.liveInputs(root, manifest)).toEqual(inputs);
  expect(verifier.treeDigest(root)).toBe(initialTree);
  const command = `PHASE2_VISUAL_MODE=${mode} PHASE2_VISUAL_RUN=${runId}${beforeRun ? ` PHASE2_VISUAL_BEFORE=${beforeRun}` : ''} pnpm --dir apps/csrm exec playwright test e2e/phase2-visual.spec.ts --project=desktop`;
  writeFileSync(join(directory, 'run.json'), JSON.stringify({ mode, runId, beforeRun, gitHead, treeDigest: initialTree, command,
    manifestDigest: manifest.manifestDigest, inputDigests: inputs, browserName: manifest.browser.name, browserVersion,
    platform: manifest.platform, environment: manifest.environment, cells: records }, null, 2), { flag: 'wx' });
  if (mode === 'after' && beforeRun) {
    writeFileSync(join(directory, 'diff.json'), JSON.stringify({ beforeRun, afterRun: runId, manifestDigest: manifest.manifestDigest, tolerance: 0, cells: differences }, null, 2), { flag: 'wx' });
    verifier.verifyAfter(root, beforeRun, runId);
  }
});
