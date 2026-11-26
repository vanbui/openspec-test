import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, test, type Browser, type Page } from '@playwright/test';

import { median, percentile } from '../src/lib/testing/performance-metrics';
import { signInAs } from './helpers/navigation';
import { createRiskTableAssessment, type RiskTableAssessment } from './helpers/risk-table-fixtures';

/*
 * The risk grid's lag (18-05; D-04, D-27; research Answer 2 and Pitfalls 2 and 3; F-B22): the production build at
 * 1440 × 900, in the desktop project only (outside the mobile project's testMatch).
 *
 * Before the page loads, an init script records Event Timing entries (`event`, 16 ms threshold, buffered) and Long
 * Animation Frames (`long-animation-frame`, buffered) into `window.__riskTableMetrics`. Each sample, in a fresh page, runs
 * research's keyboard script on the grid, awaiting each key's visible effect so that presentation is included, then
 * wheels the grid to its last row one animation frame per step. Interactions are grouped by `interactionId` (each one's
 * longest entry). Event Timing omits an interaction under 16 ms, so a sample counts its key presses: the page's
 * `performance.eventCounts` for `keydown` must rise by exactly the presses sent, or the run fails as
 * PERFORMANCE_ACCOUNTING_INCOMPLETE rather than pass vacuously (Pitfall 2); an omitted interaction is counted at 16 ms,
 * its upper bound. A warm-up edit loads the editor's chunk first (Pitfall 3).
 *
 * Each fixture takes three samples and holds the median of the per-sample 75th percentile and of the per-sample maximum
 * to its thresholds, and the median of the scroll's longest frame and of its count of frames over 50 ms:
 * - 150 risks, comfortable density: p75 at most 100 ms, max at most 200 ms; no frame over 100 ms; at most 2 over 50 ms;
 * - 1,000 risks, compact density: p75 at most 200 ms, max at most 500 ms; no frame over 200 ms.
 *
 * Two modes: with RISK_TABLE_LAG_MODE=measure (18-05 Task 2 only), a fixture passes once its record is complete,
 * whatever it breached, so a miss reaches the spike's checkpoint as evidence; otherwise every threshold is asserted.
 * The 1,000-risk fixture runs only with RISK_TABLE_LAG_1000=1, so the full suite runs the 150-risk fixture alone. Each
 * fixture writes `apps/csrm/.tmp/performance/risk-table-<fixture>.json` (ignored): the raw entries, each sample's figures,
 * their medians, the thresholds, the breaches and `complete`. Records are the run's own (D-29), never a shared seed.
 */

test.use({ trace: 'off' });

const MODE: 'measure' | 'assert' = process.env.RISK_TABLE_LAG_MODE === 'measure' ? 'measure' : 'assert';
const RUN_1000 = process.env.RISK_TABLE_LAG_1000 === '1';
const SAMPLES = 3;
const VIEWPORT = { width: 1440, height: 900 } as const;
/* An interaction Event Timing omitted lasted under 16 ms; it is counted at that bound. */
const OMITTED_INTERACTION_MS = 16;
const SCROLL_STEP_PX = 400;
const MAX_SCROLL_STEPS = 2_000;

type Thresholds = { interactionP75Ms: number; interactionMaxMs: number; longFrameMaxMs: number; framesOver50Max?: number };
type LagFixture = { key: '150' | '1000'; risks: number; density: 'default' | 'compact'; thresholds: Thresholds };

const FIXTURES: readonly LagFixture[] = [
  { key: '150', risks: 150, density: 'default', thresholds: { interactionP75Ms: 100, interactionMaxMs: 200, longFrameMaxMs: 100, framesOver50Max: 2 } },
  { key: '1000', risks: 1_000, density: 'compact', thresholds: { interactionP75Ms: 200, interactionMaxMs: 500, longFrameMaxMs: 200 } },
];

type EventEntry = { name: string; interactionId: number; startTime: number; duration: number; processingStart: number; processingEnd: number };
type FrameEntry = { startTime: number; duration: number; blockingDuration: number };
type MetricsStore = { events: EventEntry[]; frames: FrameEntry[]; supported: { event: boolean; frames: boolean } };

type Sample = {
  sample: number;
  presses: number;
  expectedKeydowns: number;
  keydownDelta: number;
  recordedInteractions: number;
  interactionP75Ms: number;
  interactionMaxMs: number;
  scrollSteps: number;
  scrollReachedEnd: boolean;
  longFrameMaxMs: number;
  framesOver50: number;
  framesOver100: number;
  framesOver200: number;
  keyFramesOver50: number;
  complete: boolean;
  incomplete: string[];
  interactions: { interactionId: number; name: string; durationMs: number }[];
  scrollFrames: FrameEntry[];
  rawEvents: EventEntry[];
};

type Breach = { threshold: keyof Thresholds; limit: number; measured: number };

/** The grid's focus position and state, as the page holds it; awaited after each key so presentation is measured. */
type Expected = {
  row?: number;
  rowAbove?: number;
  column?: number;
  selected?: number;
  editorEndsWith?: string;
  announce?: string;
};

async function awaitGrid(page: Page, expected: Expected, step: string): Promise<{ row: number; column: number }> {
  const handle = await page.waitForFunction((want) => {
    const grid = document.querySelector('[role="grid"]');
    const element = document.activeElement as HTMLElement | null;
    if (!grid || !element || !grid.contains(element)) return false;
    if (want.editorEndsWith !== undefined) {
      const editing = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
      return editing && element.value.endsWith(want.editorEndsWith) ? { row: -1, column: -1 } : false;
    }
    const cell = element.closest<HTMLElement>('[data-grid-cell]');
    if (!cell || cell !== element) return false;
    const row = Number(cell.closest('tr')?.getAttribute('aria-rowindex'));
    const column = cell.parentElement ? Array.from(cell.parentElement.children).indexOf(cell) : -1;
    if (want.row !== undefined && row !== want.row) return false;
    if (want.rowAbove !== undefined && !(row > want.rowAbove)) return false;
    if (want.column !== undefined && column !== want.column) return false;
    if (want.selected !== undefined && grid.querySelectorAll('[aria-selected="true"]').length !== want.selected) return false;
    if (want.announce !== undefined && !(document.querySelector('[data-slot="risk-table-announcer"]')?.textContent ?? '').startsWith(want.announce)) return false;
    return { row, column };
  }, expected, { polling: 'raf', timeout: 30_000 }).catch(async () => {
    // The page's state when the step's effect did not appear, so a failed sample says what it saw.
    const seen = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      const cell = element?.closest<HTMLElement>('[data-grid-cell]');
      return {
        focus: element ? `${element.tagName}${cell ? ` row ${cell.closest('tr')?.getAttribute('aria-rowindex')} ${cell.dataset.columnId}` : ''}` : null,
        selected: document.querySelectorAll('[role="grid"] [aria-selected="true"]').length,
        announcer: document.querySelector('[data-slot="risk-table-announcer"]')?.textContent ?? null,
      };
    }).catch(() => null);
    throw new Error(`PERFORMANCE_ACCOUNTING_INCOMPLETE: ${step} showed no visible effect (expected ${JSON.stringify(expected)}; saw ${JSON.stringify(seen)})`);
  });
  return (await handle.jsonValue()) as { row: number; column: number };
}

const keydownsOf = (key: string) => key.split('+').length;

/** One measured sample in a fresh page: research Answer 2's keyboard script, then the wheel to the last row. */
async function measureSample(browser: Browser, fixture: LagFixture, assessment: RiskTableAssessment, sampleNumber: number): Promise<Sample> {
  const context = await browser.newContext({ viewport: VIEWPORT });
  try {
    await context.addInitScript(() => {
      const store: MetricsStore = { events: [], frames: [], supported: { event: false, frames: false } };
      (window as unknown as { __riskTableMetrics: MetricsStore }).__riskTableMetrics = store;
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as PerformanceEventTiming[]) {
            store.events.push({
              name: entry.name,
              interactionId: (entry as PerformanceEventTiming & { interactionId?: number }).interactionId ?? 0,
              startTime: entry.startTime,
              duration: entry.duration,
              processingStart: entry.processingStart,
              processingEnd: entry.processingEnd,
            });
          }
        }).observe({ type: 'event', durationThreshold: 16, buffered: true } as PerformanceObserverInit);
        store.supported.event = true;
      } catch {
        // No Event Timing: the sample is incomplete and fails its accounting.
      }
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { blockingDuration?: number })[]) {
            store.frames.push({ startTime: entry.startTime, duration: entry.duration, blockingDuration: entry.blockingDuration ?? 0 });
          }
        }).observe({ type: 'long-animation-frame', buffered: true });
        store.supported.frames = true;
      } catch {
        // No Long Animation Frames: the sample is incomplete and fails its accounting.
      }
    });
    const page = await context.newPage();
    await signInAs(page, 'Security Analyst');
    await page.goto(`/app/review/assessments/${encodeURIComponent(assessment.documentId)}/risks`);
    const grid = page.getByRole('main').getByRole('grid', { name: 'Risks' });
    await expect(grid).toBeVisible({ timeout: 120_000 });
    await expect(grid.locator('tbody tr')).toHaveCount(assessment.riskNumbers.length, { timeout: 120_000 });
    const toggle = page.getByRole('main').getByRole('button', { name: /^Use (compact|default) density$/ });
    if (fixture.density === 'compact') {
      await page.getByRole('main').getByRole('button', { name: 'Use compact density' }).click();
      await expect(toggle).toHaveText(/Use default density/);
    }

    const lastRow = assessment.riskNumbers.length + 1;
    const lastColumn = (await grid.getByRole('columnheader').count()) - 1;
    // The last control shown in the grid's toolbar row, just before the grid in tab order (§2.2; 18-UI-REVIEW U-03).
    const lastControl = page.getByRole('main').getByRole('region', { name: 'Risks controls' }).locator(':scope > div').first().getByRole('button').filter({ visible: true }).last();
    await lastControl.focus();
    await page.keyboard.press('Tab');
    await awaitGrid(page, { row: 2, column: 0 }, 'Tab into the grid');

    let presses = 0;
    let keydowns = 0;
    let modifierFree = 0;
    const press = async (key: string, expected: Expected, step = key) => {
      await page.keyboard.press(key);
      presses += 1;
      keydowns += keydownsOf(key);
      modifierFree += 1;
      return awaitGrid(page, expected, step);
    };
    const type = async (text: string) => {
      for (const character of text) {
        await page.keyboard.press(character);
        presses += 1;
        keydowns += 1;
        modifierFree += 1;
      }
      await awaitGrid(page, { editorEndsWith: text }, `typing ${text}`);
    };

    const mark = () => page.evaluate(() => ({ now: performance.now(), keydowns: performance.eventCounts.get('keydown') ?? 0 }));
    const start = await mark();

    // Warm-up: one Enter and Escape on the Risk statement, so the editor's chunk is loaded before measuring (Pitfall 3).
    await press('ArrowRight', { row: 2, column: 1 });
    await press('Enter', { editorEndsWith: '' }, 'Enter (warm-up)');
    await press('Escape', { row: 2, column: 1 }, 'Escape (warm-up)');

    let row = 2;
    let column = 1;
    for (let index = 0; index < 20; index += 1) ({ row } = await press('ArrowDown', { row: row + 1, column }));
    for (let index = 0; index < 8; index += 1) ({ column } = await press('ArrowRight', { row, column: column + 1 }));
    for (let index = 0; index < 3; index += 1) ({ row } = await press('PageDown', { rowAbove: row, column }));
    await press('Control+End', { row: lastRow, column: lastColumn });
    await press('Control+Home', { row: 2, column: 0 });
    ({ row, column } = await press('ArrowRight', { row: 2, column: 1 }));

    // Ten edits: Enter, type, Enter (which commits and moves down).
    for (let index = 0; index < 10; index += 1) {
      await press('Enter', { editorEndsWith: '' }, `Enter (edit ${index + 1})`);
      await type(`e${index}`);
      ({ row } = await press('Enter', { row: row + 1, column }, `Enter (commit ${index + 1})`));
    }

    // Shift+ArrowDown ×9, then a value committed with Ctrl+Enter into the range (SC1's fill); Ctrl+Z; Ctrl+Y.
    for (let index = 0; index < 9; index += 1) await press('Shift+ArrowDown', { row, column, selected: index + 2 });
    await press('Enter', { editorEndsWith: '' }, 'Enter (fill)');
    await type('f');
    // The fill's own effect: the editor closes and focus returns to the range's anchor. The live region is shared, and a
    // range announcement debounced from the last Shift+ArrowDown can land after the fill's, so it is not the signal here.
    await press('Control+Enter', { row, column }, 'Control+Enter (fill)');
    await press('Control+z', { row, column, announce: 'Undid ' });
    await press('Control+y', { row, column, announce: 'Redid ' });
    const keysEnd = await mark();

    // The scroll: the wheel over the grid, one animation frame per step, until the last row is visible.
    const scroller = page.getByRole('main').locator('[data-slot="data-grid-scroller"]');
    await scroller.evaluate((element) => { element.scrollTop = 0; });
    await page.evaluate(() => new Promise((settle) => requestAnimationFrame(() => settle(null))));
    const box = await scroller.boundingBox();
    if (!box) throw new Error('PERFORMANCE_ACCOUNTING_INCOMPLETE: the grid has no box to scroll');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const scrollStart = await mark();
    let scrollSteps = 0;
    let scrollReachedEnd = false;
    while (scrollSteps < MAX_SCROLL_STEPS) {
      await page.mouse.wheel(0, SCROLL_STEP_PX);
      scrollSteps += 1;
      scrollReachedEnd = await page.evaluate(() => new Promise<boolean>((settle) => requestAnimationFrame(() => {
        const region = document.querySelector('[data-slot="data-grid-scroller"]');
        const last = region?.querySelector('tbody tr:last-child');
        settle(Boolean(region && last && last.getBoundingClientRect().bottom <= region.getBoundingClientRect().bottom + 1));
      })));
      if (scrollReachedEnd) break;
    }
    const scrollEnd = await mark();
    // Let the observers deliver the last entries before they are read.
    await page.evaluate(() => new Promise((settle) => setTimeout(settle, 250)));
    const store = await page.evaluate(() => (window as unknown as { __riskTableMetrics: MetricsStore }).__riskTableMetrics);

    const keyEvents = store.events.filter((entry) => entry.interactionId > 0 && entry.startTime >= start.now && entry.startTime <= keysEnd.now);
    const byInteraction = new Map<number, { name: string; durationMs: number }>();
    for (const entry of keyEvents) {
      const current = byInteraction.get(entry.interactionId);
      if (!current || entry.duration > current.durationMs) byInteraction.set(entry.interactionId, { name: entry.name, durationMs: entry.duration });
    }
    const interactions = [...byInteraction.entries()].map(([interactionId, value]) => ({ interactionId, ...value }));
    const durations = interactions.map((entry) => entry.durationMs);
    while (durations.length < modifierFree) durations.push(OMITTED_INTERACTION_MS);
    const scrollFrames = store.frames.filter((frame) => frame.startTime >= scrollStart.now && frame.startTime <= scrollEnd.now);
    const keyFrames = store.frames.filter((frame) => frame.startTime >= start.now && frame.startTime <= keysEnd.now);

    const keydownDelta = keysEnd.keydowns - start.keydowns;
    const incomplete: string[] = [];
    if (!store.supported.event) incomplete.push('Event Timing is unavailable');
    if (!store.supported.frames) incomplete.push('Long Animation Frames are unavailable');
    if (keydownDelta !== keydowns) incomplete.push(`keydown count rose by ${keydownDelta}, not the ${keydowns} sent`);
    if (!scrollReachedEnd) incomplete.push(`the wheel did not reach the last row in ${scrollSteps} steps`);

    return {
      sample: sampleNumber,
      presses,
      expectedKeydowns: keydowns,
      keydownDelta,
      recordedInteractions: interactions.length,
      interactionP75Ms: percentile(durations, 75),
      interactionMaxMs: Math.max(...durations),
      scrollSteps,
      scrollReachedEnd,
      longFrameMaxMs: Math.max(0, ...scrollFrames.map((frame) => frame.duration)),
      framesOver50: scrollFrames.filter((frame) => frame.duration > 50).length,
      framesOver100: scrollFrames.filter((frame) => frame.duration > 100).length,
      framesOver200: scrollFrames.filter((frame) => frame.duration > 200).length,
      keyFramesOver50: keyFrames.filter((frame) => frame.duration > 50).length,
      complete: incomplete.length === 0,
      incomplete,
      interactions,
      scrollFrames,
      rawEvents: store.events.filter((entry) => entry.startTime >= start.now && entry.startTime <= scrollEnd.now),
    };
  } finally {
    await context.close();
  }
}

function breachesOf(summary: { interactionP75Ms: number; interactionMaxMs: number; longFrameMaxMs: number; framesOver50: number }, thresholds: Thresholds): Breach[] {
  const breaches: Breach[] = [];
  if (summary.interactionP75Ms > thresholds.interactionP75Ms) breaches.push({ threshold: 'interactionP75Ms', limit: thresholds.interactionP75Ms, measured: summary.interactionP75Ms });
  if (summary.interactionMaxMs > thresholds.interactionMaxMs) breaches.push({ threshold: 'interactionMaxMs', limit: thresholds.interactionMaxMs, measured: summary.interactionMaxMs });
  if (summary.longFrameMaxMs > thresholds.longFrameMaxMs) breaches.push({ threshold: 'longFrameMaxMs', limit: thresholds.longFrameMaxMs, measured: summary.longFrameMaxMs });
  if (thresholds.framesOver50Max !== undefined && summary.framesOver50 > thresholds.framesOver50Max) {
    breaches.push({ threshold: 'framesOver50Max', limit: thresholds.framesOver50Max, measured: summary.framesOver50 });
  }
  return breaches;
}

function writeRecord(fixture: LagFixture, record: Record<string, unknown>): string {
  const directory = resolve(test.info().project.testDir, '..', '.tmp', 'performance');
  mkdirSync(directory, { recursive: true });
  const file = resolve(directory, `risk-table-${fixture.key}.json`);
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return file;
}

for (const fixture of FIXTURES.filter((candidate) => candidate.key === '150' || RUN_1000)) {
  test.describe(`the risk grid's lag at ${fixture.risks} risks`, () => {
    let assessment: RiskTableAssessment;

    test.beforeAll(async ({ playwright }) => {
      test.setTimeout(1_800_000);
      const api = await playwright.request.newContext();
      try {
        assessment = await createRiskTableAssessment(api, { risks: fixture.risks, title: `Risk table lag ${fixture.key} ${Date.now().toString(36)}` });
      } finally {
        await api.dispose();
      }
    });

    test(`${fixture.risks} risks at 1440 in ${fixture.density === 'compact' ? 'compact' : 'comfortable'} density stay within the lag thresholds`, async ({ browser, browserName }) => {
      test.setTimeout(1_200_000);
      const samples: Sample[] = [];
      for (let index = 0; index < SAMPLES; index += 1) samples.push(await measureSample(browser, fixture, assessment, index + 1));
      const summary = {
        interactionP75Ms: median(samples.map((sample) => sample.interactionP75Ms)),
        interactionMaxMs: median(samples.map((sample) => sample.interactionMaxMs)),
        longFrameMaxMs: median(samples.map((sample) => sample.longFrameMaxMs)),
        framesOver50: median(samples.map((sample) => sample.framesOver50)),
      };
      const complete = samples.every((sample) => sample.complete);
      const breaches = breachesOf(summary, fixture.thresholds);
      const file = writeRecord(fixture, {
        fixture: fixture.key,
        risks: assessment.riskNumbers.length,
        assessmentNumber: assessment.assessmentNumber,
        density: fixture.density,
        viewport: VIEWPORT,
        mode: MODE,
        browser: `${browserName} ${browser.version()}`,
        measuredAt: new Date().toISOString(),
        omittedInteractionMs: OMITTED_INTERACTION_MS,
        thresholds: fixture.thresholds,
        summary,
        perSample: samples.map(({ interactions: _interactions, scrollFrames: _scrollFrames, rawEvents: _rawEvents, ...figures }) => figures),
        breaches,
        complete,
        samples,
      });
      test.info().annotations.push({ type: 'risk-table-lag', description: `${file} ${JSON.stringify({ summary, breaches, complete })}` });

      const incomplete = samples.flatMap((sample) => sample.incomplete.map((reason) => `sample ${sample.sample}: ${reason}`));
      expect(incomplete, `PERFORMANCE_ACCOUNTING_INCOMPLETE:${fixture.key}`).toEqual([]);
      if (MODE === 'assert') expect(breaches, `the risk grid's lag at ${fixture.risks} risks`).toEqual([]);
    });
  });
}
