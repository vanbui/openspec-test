import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { createSubmittedRequest } from './helpers/requests';
import { strapiRequest, type Persona } from './helpers/strapi-api';

/*
 * Phase 21 (21-18; D-17, D-25, D-27, D-28; 21-UI-SPEC §13): the phase spec. It proves SC1 to SC4 in the browser on the
 * time-relative fixture apps/backend/src/bootstrap/seed-management-metrics.ts reconciles at each Strapi start, whose
 * keys it repeats by value: the fixture's requests (`RAR-E2E-P21-…`) and Risks (`RSK-E2E-P21-…`) sit in their own
 * division, so a report, the register and its heat map scoped to it read the fixture alone. Every other spec shares the
 * database (F-W24), so a figure that reads the whole team (Home's failed runs, the leadership view's matrices) is
 * compared with the list it opens and never with a number. Each test runs in the desktop project at 1440 and again at
 * 375 × 812 through page.setViewportSize, with axe on every page it opens at each width.
 */
const fixture = {
  division: 'Phase 21 Metrics',
  requestPrefix: 'RAR-E2E-P21-',
  slowestIntake: { requestNumber: 'RAR-E2E-P21-REL-08', title: 'Phase 21 metrics contact centre telephony' },
  // Released in the window with the Critical residual position Likely × Severe, the fixture's only Risk there.
  criticalResidual: 'RSK-E2E-P21-REL-01',
  // Released with no residual position: off the residual scale, Not rated.
  notOnScale: 'RSK-E2E-P21-REL-08',
  // The open response round over 10 working days.
  responseOverTen: 'RAR-E2E-P21-RESPONSE-001',
  // Unassigned in drafting, with a failed attempt 1 and a completed attempt 2 of one job two days ago.
  drafting: 'RAR-E2E-P21-DRAFTING-001',
} as const;

const scope = `division=${encodeURIComponent(fixture.division)}`;

const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
] as const;

/** The AI runs' drill-down, the risk trend, the heat map and the queue, read through Strapi (D-02, D-25). */
const analystReads = [
  '/v1/reports/risk-trend',
  '/v1/reports/cycle-times',
  '/v1/reports/ai-assistance',
  '/v1/reports/cycle-times/records?stage=intake&period=6',
  '/v1/reports/ai-assistance/records?outcome=failed',
  '/v1/risk_heat_map?stage=released',
  '/v1/dashboard/summary',
] as const;

/** The first day of the month three months ago, as a trend point (`YYYY-MM`). */
function pastPoint(): string {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1));
  return month.toISOString().slice(0, 7);
}

/** The refused report URLs (21-UI-SPEC §11 Z1): the index, a report and a drill-down. */
const refusedRoutes = ['/app/reports', '/app/reports/cycle-times', `/app/reports/risk-trend/records?point=${pastPoint()}&rating=High`] as const;

/** axe at WCAG 2.2 AA, no serious or critical violation, once the route's title has arrived. */
async function expectAxeClean(page: Page, surface: string): Promise<void> {
  const label = `${surface} at ${page.viewportSize()?.width ?? 0}px`;
  await expect.poll(() => page.title(), { message: `axe on ${label}: the page has its title`, timeout: 10_000 }).not.toBe('');
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical');
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`), `axe on ${label}`).toEqual([]);
  await expect.poll(
    () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    { message: `${label} has no page-level horizontal scroll` },
  ).toBe(true);
}

/** The whole number a figure link's name begins with (every figure name begins with the visible figure, 11 §8.1). */
async function figureOf(link: Locator): Promise<number> {
  const name = (await link.getAttribute('aria-label')) ?? (await link.textContent()) ?? '';
  const value = Number.parseInt((/^([\d,]+)/.exec(name)?.[1] ?? '').replace(/,/g, ''), 10);
  expect(Number.isSafeInteger(value), `the link's name begins with a whole number, not "${name}"`).toBe(true);
  return value;
}

/** The figure a Review queue row names: "{label}: {n} {record noun}". */
async function queueRowValue(row: Locator): Promise<number> {
  const name = (await row.getAttribute('aria-label')) ?? '';
  const value = Number.parseInt((/: ([\d,]+) /.exec(name)?.[1] ?? '').replace(/,/g, ''), 10);
  expect(Number.isSafeInteger(value), `the queue row names a whole number, not "${name}"`).toBe(true);
  return value;
}

/** A register's or a queue's authoritative total ("12 results"). */
async function resultTotal(page: Page): Promise<number> {
  const label = page.getByRole('main').getByText(/^[\d,]+ results?$/).first();
  await expect(label, 'the list shows its result total').toBeVisible();
  return Number.parseInt(((await label.textContent()) ?? '').replace(/,/g, ''), 10);
}

/** A drill-down's total line: `{n} {records} make up this figure.` (§2.4). */
async function drillDownTotal(page: Page): Promise<number> {
  const line = page.locator('[data-slot="drill-down-total"]');
  await expect(line, 'the drill-down states its total').toHaveText(/^[\d,]+ .+ make up this figure\.$/);
  return Number.parseInt(((await line.textContent()) ?? '').replace(/,/g, ''), 10);
}

/** Bob, the Security Analyst, at `size`. */
async function analystAt(page: Page, size: (typeof sizes)[number]): Promise<void> {
  await page.setViewportSize(size);
  await signInAs(page, 'Security Analyst');
}

test('SC1: the risk trend draws four panels, a past month opens its Risks and now opens the register, each list equal to its figure', async ({ page }) => {
  test.setTimeout(300_000);
  for (const size of sizes) {
    await analystAt(page, size);
    const at = `at ${size.width}px`;
    await page.goto(`/app/reports/risk-trend?${scope}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Risk trend', exact: true })).toBeVisible();
    const trend = page.getByRole('region', { name: 'Open released risks by residual rating', exact: true });
    await expect(trend, `the trend section ${at}`).toBeVisible();
    await expect(trend.getByRole('table', { name: /: open released Risks by residual rating at the end of each month$/ }), `the trend table ${at}`).toHaveCount(1);
    if (size.width >= 768) {
      // Four panels, Critical to Low, each with its `{n} now` link named from the visible figure (pilot amendment 12).
      const panels = trend.locator('[data-slot="risk-trend-panel"]');
      expect(await panels.count(), 'four rating panels at least').toBeGreaterThanOrEqual(4);
      for (const [index, rating] of (['Critical', 'High', 'Moderate', 'Low'] as const).entries()) {
        const header = panels.nth(index).getByRole('heading', { level: 3 });
        await expect(header.getByRole('link', { name: new RegExp(`^[\\d,]+ now: ${rating} Risks?, released and open$`) }), `the ${rating} panel's now link`).toHaveCount(1);
      }
    } else {
      // Below @md each panel is a phone tile with its sparkline; the table follows in its own scrolling region.
      expect(await trend.locator('[data-slot="risk-trend-tiles"] [data-slot="kpi-tile"]').count(), 'four phone tiles at least').toBeGreaterThanOrEqual(4);
    }
    await expectAxeClean(page, 'the risk trend report');

    // A past month's cell opens §5.1 with a total equal to the cell.
    const past = trend.getByRole('table').getByRole('link', { name: /^[\d,]+ Risks?: (Critical|High|Moderate|Low|Not rated) at the end of [A-Z][a-z]+ \d{4}$/ }).first();
    await expect(past, `a past month's figure ${at}`).toBeVisible();
    const pastName = (await past.getAttribute('aria-label')) ?? '';
    const [, rating, month] = /: (.+) at the end of (.+)$/.exec(pastName) ?? [];
    const pastFigure = await figureOf(past);
    await past.click();
    await expect(page).toHaveURL(/\/app\/reports\/risk-trend\/records\?/);
    await expect(page.getByRole('heading', { level: 1, name: `${rating} at the end of ${month}`, exact: true }), `the trend point's title ${at}`).toBeVisible();
    expect(await drillDownTotal(page), `${pastName} equals the Risks it opens ${at}`).toBe(pastFigure);
    if (size.width >= 768) await expect(page.getByRole('table', { name: `${rating} at the end of ${month}`, exact: true }).locator('tbody tr')).toHaveCount(Math.min(pastFigure, 25));
    else await expect(page.locator('[data-slot="drill-down-card"]')).toHaveCount(Math.min(pastFigure, 25));
    await expectAxeClean(page, 'a trend point');

    // `{n} now` opens the register's released open Risks of that rating, equal to the figure.
    await page.goto(`/app/reports/risk-trend?${scope}`);
    const now = page.getByRole('region', { name: 'Open released risks by residual rating', exact: true })
      .getByRole('link', { name: /^[1-9][\d,]* now: (Critical|High|Moderate|Low) Risks?, released and open$/ }).filter({ visible: true }).first();
    await expect(now, `a current figure above zero ${at}`).toBeVisible();
    const nowFigure = await figureOf(now);
    await now.click();
    await expect(page).toHaveURL(/\/app\/risks\?.*stage=released/);
    expect(await resultTotal(page), `the now figure equals the register list ${at}`).toBe(nowFigure);
    await page.context().clearCookies();
  }
});

test('SC2: both matrices name each count, icon and band, a cell opens an equal register list, and the register heat map does the same', async ({ page }) => {
  test.setTimeout(300_000);
  for (const size of sizes) {
    await analystAt(page, size);
    const at = `at ${size.width}px`;
    await page.goto('/app/reports');
    await expect(page.getByRole('main').getByRole('heading', { level: 2, name: 'Leadership view', exact: true })).toBeVisible();
    const matrix = page.getByRole('region', { name: 'Leadership view', exact: true }).getByRole('region', { name: 'Risk matrix', exact: true });
    for (const side of ['Inherent', 'Residual'] as const) {
      const table = matrix.getByRole('table', { name: new RegExp(`^${side} risk matrix: `) });
      await expect(table, `the ${side.toLowerCase()} matrix ${at}`).toHaveCount(1);
      const links = table.getByRole('link');
      const count = await links.count();
      for (let index = 0; index < count; index += 1) {
        const link = links.nth(index);
        const name = (await link.getAttribute('aria-label')) ?? '';
        const [, band] = /^[\d,]+ Risks?: likelihood .+, consequence .+, (Low|Moderate|High|Critical)$/.exec(name) ?? [];
        expect(band, `${side} cell named with its count and band: "${name}"`).toBeTruthy();
        // The cell holds the count, the band's icon and its label (the label kept for assistive technology at 375).
        const cell = link.locator('xpath=ancestor::td[1]');
        await expect(cell.locator('[data-slot="risk-matrix-band"] svg'), `${name}: the band's icon`).toHaveCount(1);
        await expect(cell.locator('[data-slot="risk-matrix-band-label"]'), `${name}: the band's label`).toHaveText(band ?? '');
      }
    }
    const keys = matrix.getByText(/^Consequence: 1 .+ · 2 .+ · 3 .+ · 4 .+ · 5 .+$/);
    if (size.width < 768) {
      // The compact form's keys under each matrix.
      await expect(keys.filter({ visible: true }), 'the consequence key under each compact matrix').toHaveCount(2);
      await expect(matrix.locator('[data-slot="risk-matrix-bands"]').filter({ visible: true }), 'the Bands key under each compact matrix').toHaveCount(2);
    } else {
      await expect(keys.filter({ visible: true }), 'no compact key at 1440').toHaveCount(0);
    }
    await expectAxeClean(page, 'the leadership view');

    const cell = matrix.getByRole('table', { name: /^Residual risk matrix: / }).getByRole('link').first();
    const cellFigure = await figureOf(cell);
    await cell.click();
    await expect(page).toHaveURL(/\/app\/risks\?.*residualLikelihood=/);
    expect(await resultTotal(page), `the leadership matrix cell equals the register list ${at}`).toBe(cellFigure);

    // The register's heat map over the fixture's division: its matched total is the table's, and its cells open equal lists.
    const filters = `state=open&stage=released&${scope}`;
    await page.goto(`/app/risks?${filters}`);
    const tableTotal = await resultTotal(page);
    await page.goto(`/app/risks?display=heat-map&${filters}`);
    const heatMap = page.locator('[data-slot="risk-register-heat-map"]');
    await expect(heatMap, `the heat map ${at}`).toBeVisible();
    await expect(heatMap.locator('p').first().locator('span').nth(1), 'the heat map states the matched total').toHaveText(`${tableTotal} ${tableTotal === 1 ? 'Risk' : 'Risks'}`);
    const residual = heatMap.getByRole('table', { name: /^Residual risk matrix: / });
    await expect(heatMap.getByRole('table', { name: /^Inherent risk matrix: / })).toHaveCount(1);
    const critical = residual.getByRole('link', { name: /^[\d,]+ Risks?: likelihood Likely, consequence Severe, Critical$/ });
    await expect(critical, `the fixture's Critical residual position ${at}`).toHaveCount(1);
    await expect(residual.getByText('Critical', { exact: true }).first()).toBeAttached();
    await expectAxeClean(page, 'the register heat map');
    const criticalFigure = await figureOf(critical);
    await critical.click();
    await expect(page).toHaveURL(/\/app\/risks\?.*display=table/);
    await expect(page).toHaveURL(/residualLikelihood=Likely/);
    expect(await resultTotal(page), `the heat map cell equals the register list ${at}`).toBe(criticalFigure);
    await expect(page.getByRole('main').getByRole('link', { name: fixture.criticalResidual, exact: true }).filter({ visible: true }), `${fixture.criticalResidual} is in the cell's list`).toHaveCount(1);

    // The Risk with no residual position is off the residual scale, its axis link equal to its list.
    await page.goto(`/app/risks?display=heat-map&${filters}`);
    const offScale = page.locator('[data-slot="risk-register-heat-map"]').locator('[data-slot="risk-matrix-off-scale"]');
    await expect(offScale.getByText(/^[\d,]+ Risks? not on the scale$/), `the off-scale line ${at}`).toHaveCount(1);
    const axis = offScale.getByRole('link', { name: /^[\d,]+ Risks? with the residual likelihood not on the scale$/ });
    const axisFigure = await figureOf(axis);
    await axis.click();
    await expect(page).toHaveURL(/residualLikelihood=not-on-scale/);
    expect(await resultTotal(page), `the off-scale axis equals the register list ${at}`).toBe(axisFigure);
    await expect(page.getByRole('main').getByRole('link', { name: fixture.notOnScale, exact: true }).filter({ visible: true }), `${fixture.notOnScale} is off the scale`).toHaveCount(1);
    await page.context().clearCookies();
  }
});

test('SC3: a median opens its episodes slowest first, a slowest item opens its request, and an ageing cell opens an equal queue with In stage', async ({ page }) => {
  test.setTimeout(300_000);
  for (const size of sizes) {
    await analystAt(page, size);
    const at = `at ${size.width}px`;
    await page.goto(`/app/reports/cycle-times?${scope}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Cycle times', exact: true })).toBeVisible();
    await expectAxeClean(page, 'the cycle times report');

    // The intake median opens the intake episodes, slowest first, as many as the link names.
    const stages = page.getByRole('region', { name: 'Time in each stage', exact: true });
    const median = stages.getByRole('link', { name: /^[\d.]+ days? median in Intake: view [\d,]+ episodes?, slowest first$/ });
    await expect(median, `the intake median ${at}`).toHaveCount(1);
    const medianName = (await median.getAttribute('aria-label')) ?? '';
    const episodes = Number.parseInt((/view ([\d,]+) episode/.exec(medianName)?.[1] ?? '').replace(/,/g, ''), 10);
    expect(episodes, 'a 90th percentile needs ten episodes').toBeGreaterThanOrEqual(10);
    await median.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Intake: time in stage', exact: true })).toBeVisible();
    expect(await drillDownTotal(page), `${medianName} equals its episodes ${at}`).toBe(episodes);
    let days: number[];
    if (size.width >= 768) {
      const table = page.getByRole('table', { name: 'Intake: time in stage', exact: true });
      const headers = await table.getByRole('columnheader').allTextContents();
      const column = headers.findIndex((header) => header.trim().startsWith('Days'));
      expect(column, 'the Days column').toBeGreaterThanOrEqual(0);
      days = (await table.locator('tbody tr').evaluateAll((rows, index) => rows.map((row) => row.querySelectorAll('th, td')[index]?.textContent ?? ''), column))
        .map((text) => Number.parseFloat(text));
    } else {
      // A card leads with its record link, then its figure (`{d} days`), the last element of its first line.
      days = (await page.locator('[data-slot="drill-down-card"]').evaluateAll((cards) => cards.map((card) => card.querySelector('div')?.lastElementChild?.textContent ?? '')))
        .map((text) => Number.parseFloat(/^([\d.]+) days?$/.exec(text.trim())?.[1] ?? 'NaN'));
    }
    expect(days.length, 'the episodes are listed').toBeGreaterThan(0);
    expect(days.every((value) => Number.isFinite(value)), `every episode shows its days: ${days.join(', ')}`).toBe(true);
    expect(days, 'slowest first').toEqual([...days].sort((left, right) => right - left));
    await expectAxeClean(page, 'the intake episodes');

    // The slowest intake item opens its request.
    await page.goto(`/app/reports/cycle-times?${scope}`);
    const slowest = page.getByRole('region', { name: 'Slowest items', exact: true });
    const item = slowest.getByRole('link', { name: `${fixture.slowestIntake.requestNumber} · ${fixture.slowestIntake.title}`, exact: true });
    await expect(item, `the slowest intake item ${at}`).toHaveCount(1);
    await item.click();
    await expect(page).toHaveURL(/\/app\/review\/requests\/[^/?]+$/);
    await expect(page.getByRole('main').getByText(fixture.slowestIntake.requestNumber).first(), 'the request it opens').toBeVisible();

    // A Queue ageing cell opens the review queue by stage and band, equal to the cell, with the In stage column.
    await page.goto(`/app/reports/cycle-times?${scope}`);
    const ageing = page.getByRole('region', { name: 'Queue ageing', exact: true });
    const over = ageing.getByRole('link', { name: /^[\d,]+ open requests? in Response round, Over 10 working days$/ }).filter({ visible: true });
    await expect(over, `the response round's over 10 cell ${at}`).toHaveCount(1);
    const overFigure = await figureOf(over);
    await over.click();
    await expect(page).toHaveURL(/\/app\/review\/requests\?.*ageBand=over-10/);
    await expect(page).toHaveURL(/stage=response/);
    expect(await resultTotal(page), `the ageing cell equals the queue ${at}`).toBe(overFigure);
    await expect(page.getByRole('main').getByRole('link', { name: fixture.responseOverTen, exact: true }).filter({ visible: true }), `${fixture.responseOverTen} is in the queue`).toHaveCount(1);
    if (size.width >= 768) await expect(page.getByRole('columnheader', { name: /In stage$/ }), 'the In stage column').toBeVisible();
    else await expect(page.getByRole('main').getByText(/ · \d+ working days? in stage$/).first(), 'the card states its time in stage').toBeVisible();
    await expectAxeClean(page, 'the review queue by stage and band');
    await page.context().clearCookies();
  }
});

test('SC4 @journey: Home’s failed AI runs open an equal runs list with Completed on retry, and the Requestor reads her request’s time with the Security Analyst', async ({ page }) => {
  test.setTimeout(300_000);
  /*
   * Phase 21 code review LW-10: Jane raises a request of this run's own, so the shared fixture is never changed and the
   * pick-up below is asserted strictly: her new request is unassigned until Bob picks it up, whatever ran before.
   */
  await page.setViewportSize(sizes[0]);
  await signInAs(page, 'Requestor');
  const raised = await createSubmittedRequest(page, { title: `Phase 21 metrics pick-up ${Date.now().toString(36)}`, assessmentType: 'BAU', businessCriticality: 'Low', dueDate: null });
  await page.context().clearCookies();
  for (const [index, size] of sizes.entries()) {
    await analystAt(page, size);
    const at = `at ${size.width}px`;
    const failed = page.getByRole('region', { name: 'Review queue', exact: true }).getByRole('link', { name: /^Failed in the last 7 days: [\d,]+ AI runs?$/ });
    await expect(failed, `Home's failed runs row ${at}`).toHaveCount(1);
    const failedFigure = await queueRowValue(failed);
    expect(failedFigure, 'the fixture’s failed runs are in the window').toBeGreaterThanOrEqual(1);
    await failed.click();
    await expect(page.getByRole('heading', { level: 1, name: 'AI runs', exact: true })).toBeVisible();
    expect(await drillDownTotal(page), `Failed in the last 7 days equals the runs list ${at}`).toBe(failedFigure);
    await expectAxeClean(page, 'the failed AI runs');
    // The retried job's failed attempt is marked Completed on retry; the list is read whole, fifty to a page.
    const url = new URL(page.url());
    url.searchParams.set('pageSize', '50');
    await page.goto(`${url.pathname}${url.search}`);
    const records = size.width >= 768 ? page.getByRole('table', { name: 'AI runs', exact: true }).locator('tbody tr') : page.locator('[data-slot="drill-down-card"]');
    let retried = records.filter({ hasText: fixture.drafting });
    for (let pageNumber = 1; pageNumber <= 10 && (await retried.count()) === 0; pageNumber += 1) {
      const next = page.getByRole('button', { name: 'Next page' });
      if ((await next.count()) === 0 || await next.isDisabled()) break;
      await next.click();
      await expect(page.locator('[data-slot="drill-down-total"]')).toBeVisible();
      retried = records.filter({ hasText: fixture.drafting });
    }
    await expect(retried, `the retried job's failed attempt ${at}`).toHaveCount(1);
    await expect(retried.getByText('Completed on retry', { exact: true }), `${fixture.drafting}'s failed attempt completed on retry ${at}`).toBeVisible();

    if (index === 0) {
      // Bob picks up Jane's new request, which nobody holds yet, so it is the Requestor's newest request with an analyst.
      await page.goto(`/app/review/requests?queue=all&q=${raised.requestNumber}`);
      await page.getByRole('main').getByRole('link', { name: raised.requestNumber, exact: true }).filter({ visible: true }).first().click();
      const assignment = page.getByRole('region', { name: 'Assignment' });
      const pickUp = assignment.getByRole('button', { name: `Pick up ${raised.requestNumber}`, exact: true });
      const held = assignment.getByText('Assigned to Bob Doe', { exact: true });
      await expect(pickUp, `${raised.requestNumber} can be picked up`).toBeVisible();
      await expect(held, `${raised.requestNumber} is not held before the pick-up`).toHaveCount(0);
      await pickUp.click();
      await expect(held, `Bob holds ${raised.requestNumber}`).toBeVisible();
    }

    // Jane's Home: the request's time with the Security Analyst, from its stage history, entered today (21-UI-SPEC §9).
    await page.context().clearCookies();
    await signInAs(page, 'Requestor');
    await expect(page.getByRole('main').getByText(new RegExp(`^${raised.requestNumber} · With the Security Analyst since today\\b`)), `Jane reads the time with the Security Analyst ${at}`).toBeVisible();
    await expectAxeClean(page, 'the Requestor’s Home');
    await page.context().clearCookies();
  }
});

test('Maya and the Payroll Manager are refused every report, drill-down and heat map read, and their Home stays personal', async ({ page, request }) => {
  test.setTimeout(300_000);
  const people = [
    { label: 'Maya', persona: 'Maya' as Persona, signIn: (current: Page) => signInAs(current, 'Secondary Requestor') },
    { label: 'Riley', persona: 'Riley' as Persona, signIn: (current: Page) => signInAsPersona(current, 'Payroll Manager') },
  ];
  for (const person of people) {
    for (const size of sizes) {
      await page.setViewportSize(size);
      await person.signIn(page);
      const at = `${person.label} at ${size.width}px`;
      // Home holds only personal figures: no review queue, ageing, failed runs or leadership figure.
      const main = page.getByRole('main');
      for (const unit of ['Review queue', 'Queue ageing', 'Reviews due', 'Leadership view']) {
        await expect(main.getByRole('heading', { name: unit, exact: true }), `${at}: no ${unit} on Home`).toHaveCount(0);
      }
      await expect(main.getByText(/Failed in the last 7 days/), `${at}: no failed runs figure on Home`).toHaveCount(0);
      for (const url of refusedRoutes) {
        await page.goto(url);
        const alert = page.getByRole('main').getByRole('alert');
        await expect(alert.getByRole('heading', { name: 'You don’t have access to reports', exact: true }), `${at} is refused ${url}`).toBeVisible();
        await expect(page.getByRole('table'), `${at} sees no table on ${url}`).toHaveCount(0);
        await expect(page.locator('[data-slot="drill-down-total"], [data-slot="risk-trend-chart"], [data-slot="risk-matrix"]'), `${at} sees no figure on ${url}`).toHaveCount(0);
        await expect(page.getByText(fixture.requestPrefix), `${at} sees no fixture record on ${url}`).toHaveCount(0);
      }
      await expectAxeClean(page, `${person.label}'s refused drill-down`);
      await page.context().clearCookies();
    }
    // Strapi refuses the reads themselves, never only the navigation (D-02, D-25).
    for (const path of analystReads) {
      const refused = await strapiRequest(request, { identity: person.persona, method: 'GET', path });
      expect(refused.status, `${person.label} is refused ${path}`).toBe(403);
      expect(JSON.stringify(refused.json ?? ''), `${person.label}'s refusal of ${path} discloses no record`).not.toContain('RSK-E2E-P21');
    }
  }
  // The same reads answer the Security Analyst, so each refusal is the grant's and not a broken route.
  for (const path of analystReads) {
    const read = await strapiRequest(request, { identity: 'Bob', method: 'GET', path });
    expect(read.status, `Bob reads ${path}`).toBe(200);
  }
});
