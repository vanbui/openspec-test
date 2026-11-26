import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Browser, type Page, type Response } from '@playwright/test';
import { findBudgetBreaches, summariseRouteSamples, type Budget, type RouteSample, type RouteSummary } from '../src/lib/testing/performance-metrics';
import { realBackendEnabled, startRealBackend } from './real-backend';

/*
 * Phase 9 (QA-03, P9-06): the LMS production-build performance baseline, with the CSRM Phase 8 method
 * (docs/performance/phase-08-baseline.md, apps/csrm/e2e/performance.spec.ts). For each key route, five samples, each in
 * a fresh browser context at 1440×900 with the HTTP cache disabled over CDP, measure against real Strapi seeded by the
 * journey runtime:
 * - first-load JavaScript and CSS: the `/_next/static/` scripts and stylesheets the route's own document references
 *   (its HTML tags and the chunks its inline RSC payload names), delivered (encoded, gzip from `next start`) and decoded.
 *   What the router prefetches after hydration is another route's code and is never budgeted;
 * - TTFB, DOMContentLoaded and load from the navigation entry, and the buffered LCP candidate at settle time.
 * Every referenced script and stylesheet must have a counted response with non-zero delivered bytes
 * (PERFORMANCE_ACCOUNTING_INCOMPLETE otherwise); a `nomodule` polyfill is never downloaded and is left out. Zero CSP
 * violations. Medians come from src/lib/testing/performance-metrics.ts and are held to each route's budget.
 * Desktop project only; trace off. Run: LMS_E2E_PERFORMANCE=1 LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1.
 * Each run writes apps/lms/.tmp/performance/baseline-desktop.json (ignored).
 */
test.skip(!realBackendEnabled || process.env.LMS_E2E_PERFORMANCE !== '1', 'Requires LMS_E2E_PERFORMANCE=1 in real-backend mode.');
test.use({ trace: 'off' });
test.describe.configure({ mode: 'serial' });

const SAMPLES = 5;
/** CSRM's ceilings (08-RESEARCH A8, D-24). A route earns an override only by the same rule: 1.5 × its measured median, rounded up. */
const PERFORMANCE_BUDGETS: Budget = { deliveredJsBytes: 300_000, ttfbMs: 500, lcpMs: 2_500 };
const ROUTE_BUDGET_OVERRIDES: Record<string, Partial<Budget>> = {};

type Actor = 'student' | 'tutor';
type KeyRoute = { route: string; actor: Actor; path: () => string };
type Asset = { url: string; kind: 'js' | 'css'; deliveredBytes: number; decodedBytes: number };

let runtime: Awaited<ReturnType<typeof startRealBackend>>;
let ids: { classId: string; homeworkId: string; testId: string; submissionId: string; tutorSubmissionId: string };

const KEY_ROUTES: readonly KeyRoute[] = [
  { route: '/dashboard', actor: 'student', path: () => '/dashboard' },
  { route: '/classes', actor: 'student', path: () => '/classes' },
  { route: '/classes/[classId]', actor: 'student', path: () => `/classes/${ids.classId}` },
  { route: '/homework', actor: 'student', path: () => '/homework' },
  { route: '/homework/[homeworkId]', actor: 'student', path: () => `/homework/${ids.homeworkId}` },
  { route: '/submissions/[submissionId]', actor: 'student', path: () => `/submissions/${ids.submissionId}` },
  { route: '/tests', actor: 'student', path: () => '/tests' },
  { route: '/tests/[testId]', actor: 'student', path: () => `/tests/${ids.testId}` },
  { route: '/progress', actor: 'student', path: () => '/progress' },
  { route: '/marking', actor: 'tutor', path: () => '/marking' },
  { route: '/marking/[submissionId]', actor: 'tutor', path: () => `/marking/${ids.tutorSubmissionId}` },
];

test.beforeAll(async ({}, info) => {
  info.setTimeout(900_000);
  runtime = await startRealBackend();
  const detail = await runtime.prepareTestDetail();
  const closure = await runtime.prepareClosure();
  ids = { classId: closure.classId, homeworkId: closure.homeworkId, testId: detail.testId, submissionId: runtime.submissionId, tutorSubmissionId: runtime.tutorSubmissionId };
});
test.afterAll(async () => { await runtime?.close(); });

const pathOf = (value: string) => { const url = new URL(value); return `${url.pathname}${url.search}`; };
const assetKind = (value: string): Asset['kind'] | undefined => {
  const { pathname } = new URL(value);
  if (!pathname.startsWith('/_next/static/')) return undefined;
  return pathname.endsWith('.js') ? 'js' : pathname.endsWith('.css') ? 'css' : undefined;
};
async function referencedAssets(page: Page): Promise<string[]> {
  return page.evaluate(() => [
    ...Array.from(document.scripts).filter(script => !script.noModule).map(script => script.src),
    ...Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'), link => link.href),
  ].flatMap(value => {
    if (!value) return [];
    const url = new URL(value);
    return url.pathname.startsWith('/_next/static/') ? [`${url.pathname}${url.search}`] : [];
  }));
}

async function measureSample(browser: Browser, entry: KeyRoute): Promise<{ sample: RouteSample; prefetchJsBytes: number }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript(() => {
      const target = window as Window & { __lmsLcp?: number; __lmsCsp?: string[] };
      target.__lmsCsp = [];
      document.addEventListener('securitypolicyviolation', event => { target.__lmsCsp!.push(`${event.violatedDirective} ${event.blockedURI}`); });
      try {
        new PerformanceObserver(list => { const latest = list.getEntries().at(-1); if (latest) target.__lmsLcp = latest.startTime; })
          .observe({ type: 'largest-contentful-paint', buffered: true });
      } catch { /* No LCP support: the sample records null. */ }
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await runtime.session(context, entry.actor);
    // Sign-in lands on the dashboard; the page then leaves for about:blank so no late request of it is counted.
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.goto('about:blank');
    const responses: Response[] = [];
    const keep = (response: Response) => { if (assetKind(response.url())) responses.push(response); };
    page.on('response', keep);

    const path = entry.path();
    const documentResponse = await page.goto(path, { waitUntil: 'load' });
    expect(documentResponse?.status(), `${entry.route} answers 200`).toBe(200);
    // Settled and populated: the route itself, its heading, nothing loading, and no refusal, failure or sign-in page.
    await expect(page).toHaveURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByRole('main')).not.toContainText(/couldn’t load|Access unavailable|not available to you|Sign in to/);

    await expect.poll(async () => {
      const seen = new Set(responses.map(response => pathOf(response.url())));
      return (await referencedAssets(page)).filter(url => !seen.has(url));
    }, { message: `PERFORMANCE_ACCOUNTING_INCOMPLETE:${entry.route}: a referenced asset has no counted response` }).toEqual([]);
    page.off('response', keep);

    const assets: Asset[] = [];
    for (const response of responses) {
      if (await response.finished()) throw new Error(`PERFORMANCE_ACCOUNTING_INCOMPLETE:${entry.route}: ${pathOf(response.url())} failed`);
      const sizes = await response.request().sizes();
      assets.push({ url: pathOf(response.url()), kind: assetKind(response.url())!, deliveredBytes: sizes.responseBodySize, decodedBytes: (await response.body()).byteLength });
    }
    const zero = assets.filter(asset => asset.deliveredBytes <= 0).map(asset => asset.url);
    if (zero.length) throw new Error(`PERFORMANCE_ACCOUNTING_INCOMPLETE:${entry.route}: zero delivered bytes for ${zero.join(', ')}`);

    await expect.poll(() => page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).loadEventEnd)).toBeGreaterThan(0);
    const timings = await page.evaluate(() => {
      const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      return { ttfbMs: navigation.responseStart, domContentLoadedMs: navigation.domContentLoadedEventEnd, loadMs: navigation.loadEventEnd,
        lcpMs: (window as Window & { __lmsLcp?: number }).__lmsLcp ?? null };
    });
    expect(await page.evaluate(() => (window as Window & { __lmsCsp?: string[] }).__lmsCsp ?? []), `${entry.route} has no CSP violation`).toEqual([]);

    const html = await documentResponse!.text();
    const byDocument = (asset: Asset) => html.includes(asset.url.split('?')[0].split('/').at(-1)!);
    const firstLoad = assets.filter(byDocument);
    const scripts = firstLoad.filter(asset => asset.kind === 'js');
    const sum = (list: readonly Asset[], read: (asset: Asset) => number) => list.reduce((total, asset) => total + read(asset), 0);
    return {
      prefetchJsBytes: sum(assets.filter(asset => !byDocument(asset) && asset.kind === 'js'), asset => asset.deliveredBytes),
      sample: { route: entry.route, actor: entry.actor, deliveredJsBytes: sum(scripts, asset => asset.deliveredBytes),
        decodedJsBytes: sum(scripts, asset => asset.decodedBytes), deliveredCssBytes: sum(firstLoad.filter(asset => asset.kind === 'css'), asset => asset.deliveredBytes),
        scriptCount: scripts.length, ...timings, assetUrls: firstLoad.map(asset => asset.url) },
    };
  } finally {
    await context.close();
  }
}

const recorded: (RouteSummary & { budget: Budget; browserVersion: string; measuredAt: string; prefetchJsBytes: number[] })[] = [];
test.afterAll(() => {
  const directory = resolve(__dirname, '..', '.tmp', 'performance');
  mkdirSync(directory, { recursive: true });
  writeFileSync(resolve(directory, 'baseline-desktop.json'), `${JSON.stringify(recorded, null, 2)}\n`);
});

for (const entry of KEY_ROUTES) {
  test(`${entry.route} as the ${entry.actor} stays within its performance budget`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'desktop', 'The baseline is measured at 1440×900 only.');
    test.setTimeout(300_000);
    const samples: RouteSample[] = [];
    const prefetch: number[] = [];
    for (let index = 0; index < SAMPLES; index += 1) {
      const measured = await measureSample(browser, entry);
      samples.push(measured.sample); prefetch.push(measured.prefetchJsBytes);
    }
    const summary = summariseRouteSamples(samples);
    const budget = { ...PERFORMANCE_BUDGETS, ...ROUTE_BUDGET_OVERRIDES[entry.route] };
    recorded.push({ ...summary, budget, browserVersion: browser.version(), measuredAt: new Date().toISOString(), prefetchJsBytes: prefetch });
    const { assetUrls, ...printed } = summary;
    expect(findBudgetBreaches(summary, budget), JSON.stringify({ ...printed, assetCount: assetUrls.length })).toEqual([]);
  });
}
