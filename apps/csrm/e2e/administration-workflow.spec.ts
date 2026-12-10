import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import { strapiHealthUrl, strapiOrigin } from './harness-urls';
import { attachCspCollector, expectNoCspViolations } from './helpers/csp';
import { expectFocusVisible } from './helpers/focus';
import { primaryViewport, signInAs } from './helpers/navigation';
import { settleElementWidth } from './helpers/settle';
import { personaIdentities, strapiRequest, type StrapiResult } from './helpers/strapi-api';

const viewports = [375, 768, 1280, 1440] as const;

/*
 * Record names unique to this run and this project. The CSV journey runs in both projects against one
 * database, so each pass creates its own records and its preview reads Create 1, Update 1 and
 * Unchanged 1 every time (D-14).
 */
function recordSuffix(): string {
  return `dylan-test-${process.pid}-${test.info().project.name}`;
}

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const geometry = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  expect(geometry.scrollWidth, label).toBeLessThanOrEqual(geometry.viewportWidth);
}

/**
 * D-29: a table's scroller is a named, focusable region exactly while the table is wider than it.
 * `data-overflow` has to follow the measured width (it flips once the page hydrates), so neither
 * branch can pass vacuously. Returns the attribute's value.
 */
async function expectRegionFollowsOverflow(page: Page, tableName: string, message: string): Promise<'true' | 'false'> {
  const table = page.getByRole('table', { name: tableName, exact: true });
  await expect(table, `${message}: ${tableName} is shown`).toBeVisible();
  const scroller = page.locator('[data-overflow]').filter({ has: table });
  await expect(scroller, `${message}: one scroller holds ${tableName}`).toHaveCount(1);
  // Right after a viewport change the table can still be reflowing: measure the settled width.
  await settleElementWidth(scroller);
  const overflows = await scroller.evaluate((element) => element.scrollWidth > element.clientWidth);
  await expect(scroller, `${message}: data-overflow follows the measured width`).toHaveAttribute('data-overflow', String(overflows));
  const region = page.getByRole('region', { name: `${tableName}, scrolls horizontally`, exact: true });
  if (overflows) {
    await expect(region, `${message}: the overflowing scroller is the named region`).toHaveAttribute('tabindex', '0');
    await region.focus();
    await expect(region, `${message}: the region takes keyboard focus`).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => region.evaluate((element) => element.scrollLeft), { message: `${message}: ArrowRight scrolls the region` }).toBeGreaterThan(0);
  } else {
    await expect(region, `${message}: a table that fits exposes no region`).toHaveCount(0);
    await expect(scroller, `${message}: a table that fits is no tab stop`).not.toHaveAttribute('tabindex');
  }
  return overflows ? 'true' : 'false';
}

async function expectNoSeriousAxeViolations(page: Page): Promise<void> {
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
}

/*
 * Opens the navigation where this width shows it: the sidebar from 1024px is already on screen, and
 * below 1024px the Menu sheet holds it. Returns whether the sheet was opened.
 */
async function showNavigation(page: Page): Promise<boolean> {
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (!(await menu.isVisible())) return false;
  await menu.click();
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
  return true;
}

async function establishAnalystBaseline(
  page: Page,
  request: APIRequestContext,
  viewport: { width: number; height: number } = { width: 375, height: 812 },
): Promise<void> {
  const health = await request.get(strapiHealthUrl);
  if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await signInAs(page, 'Security Analyst');
  await showNavigation(page);
  await expect(
    page.getByRole('navigation').getByText('Reference data', { exact: true }),
    'Expected the Reference data navigation section to be visible',
  ).toBeVisible();
}

/*
 * Phase 22 (22-04; D-02): reference data is the Admin's to write, so every create, edit and import below is the Admin's
 * call through the API, asserting the server facts the form or the import asserted; Bob opens the forms and the import
 * and reads every record in the browser. 22-18 restores these journeys as the Admin in the browser.
 */

/** The Admin's JSON reference write, which must answer `status`; returns the record's documentId. */
async function adminWrite(request: APIRequestContext, method: 'POST' | 'PATCH', path: string, body: Record<string, unknown>, status: number): Promise<string> {
  const result: StrapiResult = await strapiRequest(request, { identity: 'Admin', method, path, body });
  expect(result.status, `the Admin's ${method} ${path}`).toBe(status);
  return (result.json as { data: { documentId: string } }).data.documentId;
}

/*
 * The documentId of the Control numbered `controlNumber`, read by the Admin from the Control library. The query names a
 * sort, so it is the Administration list query the Admin holds and not the analysts' picker (selector-query.ts).
 */
async function controlIdByNumber(request: APIRequestContext, controlNumber: string): Promise<string> {
  for (let pageNumber = 1; pageNumber <= 30; pageNumber += 1) {
    const query = `q=${encodeURIComponent(controlNumber)}&sort=controlNumber%3Aasc&page=${pageNumber}&pageSize=100`;
    const result = await strapiRequest(request, { identity: 'Admin', method: 'GET', path: `/v1/controls?${query}` });
    expect(result.status, 'the Admin reads the Control library').toBe(200);
    const rows = (result.json as { data: { documentId: string; controlNumber: string }[] }).data;
    const match = rows.find((row) => row.controlNumber.trim() === controlNumber);
    if (match) return match.documentId;
    if (rows.length < 100) break;
  }
  throw new Error(`CONTROL_NOT_FOUND:${controlNumber}`);
}

type ImportResponse = { status: number; json: unknown; headers: Record<string, string> };

/*
 * A multipart import call as the Admin, with only `x-csrm-dev-identity`, as strapi-api.ts's strapiRequest sends JSON
 * (with an `authorization` header the development identity is never resolved). Temporary: 22-18 deletes it when it
 * restores the import journey as the Admin in the browser.
 */
async function adminImportCall(request: APIRequestContext, path: string, fields: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>): Promise<ImportResponse> {
  if (!path.startsWith('/')) throw new Error(`ADMIN_IMPORT_PATH_INVALID:${path}`);
  const response = await request.fetch(`${strapiOrigin}/api${path}`, {
    method: 'POST',
    headers: { 'x-csrm-dev-identity': personaIdentities.Admin },
    multipart: fields,
    failOnStatusCode: false,
    maxRetries: 1,
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status(), json, headers: response.headers() };
}

/** The error report's file name, from its Content-Disposition's ASCII filename. */
function attachmentName(response: ImportResponse): string {
  return /filename="?([^";]+)"?/.exec(response.headers['content-disposition'] ?? '')?.[1] ?? '';
}

async function expectDeniedWithoutDisclosure(page: Page, routes: string[], forbidden: RegExp): Promise<void> {
  for (const route of routes) {
    await page.goto(route);
    // Since 06.6 the denial renders through the shared PermissionDeniedState.
    await expect(page.getByRole('alert').filter({ hasText: /don.t have access/i })).toContainText(/don.t have access to Administration records/i);
    await expect(page.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
    await expect(page.getByRole('search')).toHaveCount(0);
    await expect(page.getByText(/\d+ results/i)).toHaveCount(0);
    await expect(page.getByText(forbidden)).toHaveCount(0);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  }
}

async function signOutAndEstablishRequestorBaseline(page: Page): Promise<void> {
  await page.context().clearCookies();
  await signInAs(page, 'Requestor');
  // Read the navigation on screen (the sheet below 1024px), so the absent group is proved at every width.
  const sheetOpened = await showNavigation(page);
  const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
  await expect(navigation.getByRole('link', { name: 'My Requests' }), 'the Requestor navigation is on screen').toBeVisible();
  await expect(navigation.getByText('Reference data', { exact: true })).toHaveCount(0);
  if (sheetOpened) {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
  }
}

test.describe.serial('@administration-risk-types Risk Type administration', () => {
  test('the Admin creates and edits a reusable Risk Type through the API, Bob reads it, and Jane learns no record facts', async ({ page, request }) => {
    test.setTimeout(180_000);
    const suffix = recordSuffix();
    await establishAnalystBaseline(page, request);

    await page.getByRole('link', { name: 'Risk Types', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Risk Types' })).toBeVisible();
    await page.getByRole('link', { name: 'Create Risk Type' }).click();
    const name = `Credential misuse ${suffix}`;
    // Bob's form offers the controls by label; the Admin creates the Risk Type with the first of them.
    await page.getByRole('combobox', { name: 'Applicable controls', exact: true }).click();
    const firstControl = page.getByRole('option').first();
    await expect(firstControl).toBeVisible();
    const chosenControl = (await firstControl.innerText()).trim();
    expect(chosenControl, 'the first control option reads by its label').not.toBe('');
    const chosenControlId = await controlIdByNumber(request, chosenControl.split(' · ')[0]!.trim());
    const riskTypeId = await adminWrite(request, 'POST', '/v1/risk_types', {
      name, description: 'Reusable definition created by the isolated administration journey.', applicableControls: [chosenControlId],
    }, 201);
    await adminWrite(request, 'PATCH', `/v1/risk_types/${encodeURIComponent(riskTypeId)}`, { description: 'Reusable definition edited and persisted by the administration journey.' }, 200);
    await page.goto(`/app/admin/risk-types/${encodeURIComponent(riskTypeId)}`);
    await expect(page.getByText('Reusable definition edited and persisted by the administration journey.')).toBeVisible();
    // ADMIN05_SELECTED_CONTROL_LABELLED: after a reload the saved control reads by its label, never its id (D-36).
    const selectedControls = page.getByRole('group', { name: 'Selected applicable controls', exact: true });
    await expect(selectedControls.getByText(chosenControl, { exact: true }), 'ADMIN05_SELECTED_CONTROL_LABELLED: the saved control keeps its label').toBeVisible();
    await expect(selectedControls.getByText('Control not found', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Edit Risk Type' }).click();
    // ADMIN05_PICKER_FINDS_APP13 (10-23 walkthrough fix 2): the control picker's server search finds APP-13,
    // whose over-long description used to fail every picker page holding it.
    await page.getByRole('combobox', { name: 'Applicable controls', exact: true }).fill('APP-13');
    await page.getByRole('button', { name: 'Search controls', exact: true }).click();
    await expect(page.getByRole('option', { name: 'APP-13 · Correction of personal information', exact: true }),
      'ADMIN05_PICKER_FINDS_APP13: the picker search loads APP-13').toBeVisible();
    await page.getByLabel('Description').fill('Unsaved dialog evidence');
    await page.getByRole('link', { name: 'Return to Risk Types' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Discard unsaved changes?' })).toBeVisible();

    await signOutAndEstablishRequestorBaseline(page);
    await expectDeniedWithoutDisclosure(page, [
      '/app/admin/risk-types', '/app/admin/risk-types/new',
      '/app/admin/risk-types/not-a-record', '/app/admin/risk-types/import',
    ], new RegExp(name, 'i'));
  });
});

test.describe.serial('@administration-controls Control administration', () => {
  test('Bob searches the authoritative Control library and reads the Admin’s persisted edit', async ({ page, request }) => {
    test.setTimeout(600_000);
    const suffix = recordSuffix();
    await establishAnalystBaseline(page, request);
    await page.getByRole('link', { name: 'Controls', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Controls' })).toBeVisible();
    await expect(page.getByText('2,646 results', { exact: true })).toBeVisible();
    const firstRow = page.locator('tbody tr').first();
    const existingControlNumber = (await firstRow.locator('td').nth(0).innerText()).trim();
    const existingFramework = (await firstRow.locator('td').nth(2).innerText()).trim();
    expect(existingControlNumber).not.toBe('');
    expect(existingFramework).not.toBe('');
    await page.getByRole('searchbox', { name: 'Search Controls' }).fill(existingControlNumber);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(existingControlNumber)}`));
    await expect(page.getByText('2,646 results', { exact: true })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Framework' }).fill(existingFramework);
    await expect(page).toHaveURL(/framework=/);

    for (const width of viewports) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/app/admin/controls');
      await expectNoHorizontalOverflow(page, `Controls has no page overflow at ${width}px`);
      if (width >= 768) {
        const overflow = await expectRegionFollowsOverflow(page, 'Controls results', `Controls at ${width}px`);
        test.info().annotations.push({ type: 'Controls results data-overflow', description: `${width}px: ${overflow}` });
      }
    }
    await expectFocusVisible(page.getByRole('link', { name: 'Create Control' }));
    await expectNoSeriousAxeViolations(page);

    // ADMIN05_CONTROL_LABELS: each control number shows once in its row, APP-11 reads its complete
    // title (D-36, D-44), and 5.1 reads its Annex A control name (D-46).
    const controlsTable = page.getByRole('table', { name: 'Controls results', exact: true });
    const controlRow = (controlNumber: string): Locator => controlsTable.locator('tbody tr')
      .filter({ has: page.locator('td:first-child').getByText(controlNumber, { exact: true }) });
    await page.goto('/app/admin/controls?q=APP-11');
    const privacyRow = controlRow('APP-11');
    await expect(privacyRow, 'ADMIN05_CONTROL_LABELS: APP-11 is found').toHaveCount(1);
    await expect(privacyRow.getByRole('cell').nth(1), 'ADMIN05_CONTROL_LABELS: APP-11 reads its complete title').toHaveText('Security of personal information');
    await expect(privacyRow.getByText('Security of personal information', { exact: true }), 'ADMIN05_CONTROL_LABELS: the title shows once').toHaveCount(1);
    await expect(privacyRow.getByRole('cell').filter({ hasText: 'APP-11' }), 'ADMIN05_CONTROL_LABELS: APP-11 shows once in its row').toHaveCount(1);
    await page.goto('/app/admin/controls?q=5.1');
    const annexRow = controlRow('5.1');
    await expect(annexRow, 'ADMIN05_CONTROL_LABELS: 5.1 is found').toHaveCount(1);
    await expect(annexRow.getByRole('cell', { name: '5.1', exact: true }), 'ADMIN05_CONTROL_LABELS: 5.1 shows once in its row').toHaveCount(1);
    await expect(annexRow.getByRole('cell').nth(1), 'ADMIN05_CONTROL_LABELS: 5.1 reads its Annex A name').toHaveText('Policies for information security');

    // ADMIN05_CONTROL_TITLES_LOADED (D-46): paragraph-level requirements read by a descriptive title, not by
    // their number or the empty-name fallback.
    for (const titledNumber of ['CPS-234-15', 'PSPF-001']) {
      await page.goto(`/app/admin/controls?q=${titledNumber}`);
      const titledRow = controlRow(titledNumber);
      await expect(titledRow, `ADMIN05_CONTROL_TITLES_LOADED: ${titledNumber} is found`).toHaveCount(1);
      const titledName = titledRow.getByRole('cell').nth(1);
      await expect(titledName, `ADMIN05_CONTROL_TITLES_LOADED: ${titledNumber} has a name`).not.toHaveText(/^\s*$/);
      await expect(titledName, `ADMIN05_CONTROL_TITLES_LOADED: ${titledNumber} is not Not provided`).not.toHaveText('Not provided');
      await expect(titledName, `ADMIN05_CONTROL_TITLES_LOADED: ${titledNumber} is not named by its number`).not.toHaveText(new RegExp(`^\\s*${titledNumber}`));
    }

    // ADMIN05_APP13_LOADS (10-23 walkthrough fix 2): APP-13's seeded description was 100,973 characters against
    // the contract's 10,000, so every Controls page holding it failed to load. Searching APP-13 now loads it.
    await page.goto('/app/admin/controls?q=APP-13');
    const app13Row = controlRow('APP-13');
    await expect(app13Row, 'ADMIN05_APP13_LOADS: APP-13 is found').toHaveCount(1);
    await expect(app13Row.getByRole('cell').nth(1), 'ADMIN05_APP13_LOADS: APP-13 reads its title').toHaveText('Correction of personal information');
    await expect(page.getByText('We couldn’t load Controls'), 'ADMIN05_APP13_LOADS: the Controls list loads').toHaveCount(0);

    /*
     * ADMIN05_CONTROL_TITLES_WRAP (B3, 10-23 walkthrough fix 7): at 1440 a long control title wraps inside its
     * Name cell instead of forcing the table wider than its scroller, so Name, Type and Reference are in view
     * without scrolling. The CPS 230 page held the pilot's case; the Privacy Act page carries the longest
     * framework name. The longest title on the page is measured, so the proof does not pin a title's wording.
     */
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const search of ['CPS-230', 'APP-1']) {
      await page.goto(`/app/admin/controls?q=${search}`);
      const rows = controlsTable.locator('tbody tr');
      await expect(rows.first(), `ADMIN05_CONTROL_TITLES_WRAP: ${search} lists controls`).toBeVisible();
      const scroller = page.locator('[data-overflow]').filter({ has: controlsTable });
      await settleElementWidth(scroller);
      const fit = await scroller.evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }));
      test.info().annotations.push({ type: 'ADMIN05_CONTROL_TITLES_WRAP widths', description: `${search} at 1440px: table ${fit.scrollWidth}px, region ${fit.clientWidth}px` });
      expect(fit.scrollWidth, `ADMIN05_CONTROL_TITLES_WRAP: the ${search} table is no wider than its region at 1440px`).toBeLessThanOrEqual(fit.clientWidth);
      await expect(scroller, `ADMIN05_CONTROL_TITLES_WRAP: the ${search} table does not scroll at 1440px`).toHaveAttribute('data-overflow', 'false');
      const scrollerBox = await scroller.boundingBox();
      const headers = controlsTable.getByRole('columnheader');
      for (const [index, header] of [[1, 'Name'], [3, 'Type'], [4, 'Reference']] as const) {
        const box = await headers.nth(index).boundingBox();
        expect(box && scrollerBox && box.x + box.width <= scrollerBox.x + scrollerBox.width + 1,
          `ADMIN05_CONTROL_TITLES_WRAP: ${header} is in view without scrolling on ${search} at 1440px`).toBe(true);
      }
      if (search !== 'CPS-230') continue;
      const longest = await controlsTable.evaluate((table) => {
        const cells = Array.from(table.querySelectorAll('tbody tr'), (row) => row.querySelectorAll('td')[1]!);
        const cell = cells.reduce((a, b) => ((b.textContent ?? '').length > (a.textContent ?? '').length ? b : a));
        const text = cell.firstElementChild ?? cell;
        const range = document.createRange();
        range.selectNodeContents(text);
        const lineRects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0);
        return {
          title: (cell.textContent ?? '').trim(),
          lines: new Set(lineRects.map((rect) => Math.round(rect.top))).size,
          lineHeight: lineRects[0]?.height ?? 0,
          textHeight: range.getBoundingClientRect().height,
          cellHeight: cell.getBoundingClientRect().height,
          cellWidth: cell.getBoundingClientRect().width,
        };
      });
      test.info().annotations.push({ type: 'ADMIN05_CONTROL_TITLES_WRAP longest title', description: `${longest.title}: ${longest.lines} lines, cell ${Math.round(longest.cellWidth)}x${Math.round(longest.cellHeight)}px, text ${Math.round(longest.textHeight)}px, line ${Math.round(longest.lineHeight)}px` });
      expect(longest.lines, `ADMIN05_CONTROL_TITLES_WRAP: "${longest.title}" wraps at 1440px`).toBeGreaterThan(1);
      expect(longest.textHeight, `ADMIN05_CONTROL_TITLES_WRAP: "${longest.title}" is taller than one line in its Name cell`).toBeGreaterThan(longest.lineHeight * 1.5);
    }

    const controlNumber = `ZZ-${suffix}`;
    await page.getByRole('link', { name: 'Create Control' }).click();
    await expect(page).toHaveURL(/\/app\/admin\/controls\/new$/);
    await expect(page.getByRole('textbox', { name: 'Control number', exact: true })).toBeVisible();
    const controlId = await adminWrite(request, 'POST', '/v1/controls', { controlNumber, name: `Acceptance Control ${suffix}`, framework: 'CSRM Acceptance' }, 201);
    await adminWrite(request, 'PATCH', `/v1/controls/${encodeURIComponent(controlId)}`, { controlReference: 'acceptance/edit/reload' }, 200);
    await page.goto(`/app/admin/controls/${encodeURIComponent(controlId)}`);
    await expect(page.getByRole('textbox', { name: 'Control reference' })).toHaveValue('acceptance/edit/reload');
    await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);

    await page.setViewportSize({ width: 375, height: 812 });
    await signOutAndEstablishRequestorBaseline(page);
    await expectDeniedWithoutDisclosure(page, [
      '/app/admin/controls', '/app/admin/controls/new',
      '/app/admin/controls/not-a-record', '/app/admin/controls/import',
    ], new RegExp(controlNumber, 'i'));
  });
});

test.describe.serial('@administration-systems-assets Information System and Asset administration', () => {
  test('the Admin maintains both inventories through the API and Bob reads them with responsive and accessible presentation', async ({ page, request }) => {
    test.setTimeout(600_000);
    const suffix = recordSuffix();
    await establishAnalystBaseline(page, request);
    let systemId = '';

    for (const record of [
      { route: 'information-systems', collection: 'information_systems', singular: 'Information System', name: `Portal ${suffix}` },
      { route: 'information-assets', collection: 'information_assets', singular: 'Information Asset', name: `Records ${suffix}` },
    ]) {
      await page.goto(`/app/admin/${record.route}/new`);
      await expect(page.getByLabel('Name')).toBeVisible();
      const values: Record<string, unknown> = { name: record.name, description: `Created ${record.singular} for the isolated journey.` };
      if (record.route === 'information-systems') {
        // UAT-053: the system gets an owner through the owner search and a business criticality.
        await page.getByRole('combobox', { name: 'Owner', exact: true }).fill('Jane');
        // IN-409: the owner search lists each user once, so a duplicated result row fails here.
        const janeDoe = page.getByRole('option', { name: 'Jane Doe', exact: true });
        await expect(janeDoe, 'the owner search lists Jane Doe once').toHaveCount(1);
        const people = await strapiRequest(request, { identity: 'Admin', method: 'GET', path: '/v1/users?search=Jane' });
        expect(people.status, 'the Admin searches the people').toBe(200);
        const jane = (people.json as { data: { documentId: string; displayName: string }[] }).data.filter((person) => person.displayName === 'Jane Doe');
        expect(jane, 'the people search names Jane Doe once').toHaveLength(1);
        Object.assign(values, { businessCriticality: 'High', owner: jane[0]!.documentId });
      }
      const recordId = await adminWrite(request, 'POST', `/v1/${record.collection}`, values, 201);
      if (record.route === 'information-systems') systemId = recordId;
      const persistedDescription = `Edited ${record.singular} and verified after reload.`;
      await adminWrite(request, 'PATCH', `/v1/${record.collection}/${encodeURIComponent(recordId)}`, { description: persistedDescription }, 200);
      await page.goto(`/app/admin/${record.route}/${encodeURIComponent(recordId)}`);
      await expect(page.getByText(persistedDescription)).toBeVisible();
      if (record.route === 'information-systems') {
        // After a reload the owner reads from the served record: a name, never an id (UAT-053).
        const selectedOwner = page.getByText(/^Selected owner: /);
        await expect(selectedOwner, 'ADMIN05_SYSTEM_OWNER_NAME: the served owner name seeds the form').toHaveText('Selected owner: Jane Doe');
        await expect(selectedOwner).not.toHaveText(/Selected owner: [A-Za-z0-9_-]{20,}$/);
      }
      await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
    }

    for (const width of viewports) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/app/admin/information-systems');
      await expectNoHorizontalOverflow(page, `Information Systems has no page overflow at ${width}px`);
      if (width >= 768) {
        const overflow = await expectRegionFollowsOverflow(page, 'Information Systems results', `Information Systems at ${width}px`);
        test.info().annotations.push({ type: 'Information Systems results data-overflow', description: `${width}px: ${overflow}` });
      }
    }

    // ADMIN05_SYSTEM_OWNER_COLUMNS: at 1440 the oversight columns follow Name and are in view without
    // scrolling; any overflow stays inside the labelled table region (UI-SPEC §16.4, UI-D23).
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/app/admin/information-systems?q=${encodeURIComponent(`Portal ${suffix}`)}`);
    const systemsTable = page.getByRole('table', { name: 'Information Systems results', exact: true });
    await expect(systemsTable).toBeVisible();
    const systemHeaders = systemsTable.getByRole('columnheader');
    await expect(systemHeaders, 'ADMIN05_SYSTEM_OWNER_COLUMNS: header order').toHaveText([
      // 20-21 (20-UI-SPEC §11.1): the usage counts close the row.
      'Name', 'Owner', 'Business criticality', 'Type', 'Environment', 'Deployment model', 'Lifecycle', 'Internet-facing', 'Requests', 'Open risks',
    ]);
    const systemsScroller = page.locator('[data-overflow]').filter({ has: systemsTable });
    const scrollerBox = await systemsScroller.boundingBox();
    expect(scrollerBox, 'ADMIN05_SYSTEM_OWNER_COLUMNS: the table region is laid out').not.toBeNull();
    for (const [index, header] of ['Name', 'Owner', 'Business criticality'].entries()) {
      const cell = systemHeaders.nth(index);
      await expect(cell, `ADMIN05_SYSTEM_OWNER_COLUMNS: ${header} is fully in view at 1440px`).toBeInViewport({ ratio: 1 });
      const box = await cell.boundingBox();
      expect(box && scrollerBox && box.x + box.width <= scrollerBox.x + scrollerBox.width + 1,
        `ADMIN05_SYSTEM_OWNER_COLUMNS: ${header} sits inside the table region without scrolling`).toBe(true);
    }
    await expect(systemsTable.getByRole('button', { name: 'Sort by Owner' })).toHaveCount(0);
    await expect(systemsTable.getByRole('button', { name: 'Sort by Business criticality' })).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'ADMIN05_SYSTEM_OWNER_COLUMNS: no page overflow at 1440px');
    const systemRow = systemsTable.locator('tbody tr', { hasText: `Portal ${suffix}` });
    await expect(systemRow.getByRole('cell').nth(1), 'ADMIN05_SYSTEM_OWNER_COLUMNS: the owner reads by name').toHaveText('Jane Doe');
    await expect(systemRow.getByRole('cell').nth(2), 'ADMIN05_SYSTEM_OWNER_COLUMNS: the criticality reads as entered').toHaveText('High');

    /*
     * ADMIN05_LONG_TEXT_BOUNDED (WR-309): a 255-character Business criticality is capped at the long-text maximum
     * and clamps to two lines, so it cannot push Type and the later columns out of view at 1440. The full text
     * stays in the DOM.
     */
    const longCriticality = `High for payments, customer onboarding and partner settlement ${suffix} `.repeat(6).slice(0, 255).trim();
    await adminWrite(request, 'PATCH', `/v1/information_systems/${encodeURIComponent(systemId)}`, { businessCriticality: longCriticality }, 200);
    await page.goto(`/app/admin/information-systems?q=${encodeURIComponent(`Portal ${suffix}`)}`);
    const longRow = systemsTable.locator('tbody tr', { hasText: `Portal ${suffix}` });
    const criticalityCell = longRow.getByRole('cell').nth(2);
    await expect(criticalityCell, 'ADMIN05_LONG_TEXT_BOUNDED: the whole criticality stays in the DOM').toHaveText(longCriticality);
    await settleElementWidth(systemsScroller);
    const bounded = await criticalityCell.evaluate((cell) => {
      const text = cell.firstElementChild as HTMLElement;
      // The clamped element's own line box (a text Range measures only the glyphs, which are shorter).
      return {
        cellWidth: cell.getBoundingClientRect().width,
        textHeight: text.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(getComputedStyle(text).lineHeight),
        rootFont: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
    expect(Number.isFinite(bounded.lineHeight), 'ADMIN05_LONG_TEXT_BOUNDED: the criticality text has a measurable line height').toBe(true);
    test.info().annotations.push({ type: 'ADMIN05_LONG_TEXT_BOUNDED', description: `criticality cell ${Math.round(bounded.cellWidth)}px wide, text ${Math.round(bounded.textHeight)}px (line ${Math.round(bounded.lineHeight)}px)` });
    expect(bounded.cellWidth, 'ADMIN05_LONG_TEXT_BOUNDED: the criticality column is no wider than 28rem and its padding').toBeLessThanOrEqual(28 * bounded.rootFont + 48);
    expect(bounded.textHeight, 'ADMIN05_LONG_TEXT_BOUNDED: the criticality clamps to two lines').toBeLessThanOrEqual(bounded.lineHeight * 2 + 1);
    const longScrollerBox = await systemsScroller.boundingBox();
    const typeBox = await systemHeaders.nth(3).boundingBox();
    expect(typeBox && longScrollerBox && typeBox.x + typeBox.width <= longScrollerBox.x + longScrollerBox.width + 1,
      'ADMIN05_LONG_TEXT_BOUNDED: Type stays in view without scrolling beside a long criticality at 1440px').toBe(true);
    await expectNoHorizontalOverflow(page, 'ADMIN05_LONG_TEXT_BOUNDED: no page overflow at 1440px');

    await expectFocusVisible(page.getByRole('link', { name: 'Create Information System' }));
    await expectNoSeriousAxeViolations(page);

    await signOutAndEstablishRequestorBaseline(page);
    await expectDeniedWithoutDisclosure(page, [
      '/app/admin/information-systems', '/app/admin/information-systems/new',
      '/app/admin/information-systems/not-a-record', '/app/admin/information-systems/import',
      '/app/admin/information-assets', '/app/admin/information-assets/new',
      '/app/admin/information-assets/not-a-record', '/app/admin/information-assets/import',
    ], new RegExp(`Portal ${suffix}|Records ${suffix}`, 'i'));
  });
});

test.describe.serial('@administration-imports CSV administration imports', () => {
  test('Bob confirms a five-way preview and receives safe persisted results @journey', async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const suffix = recordSuffix();
    // The import runs at the project's width: its preview is a table at 1440 and cards at 375.
    const primary = primaryViewport(testInfo);
    // Every document the journey loads, for both actors, runs under the production CSP with no violation (D-19).
    await attachCspCollector(page);
    await establishAnalystBaseline(page, request, primary);
    const updateName = `CSV Update ${suffix}`;
    const unchangedName = `CSV Unchanged ${suffix}`;
    for (const [name, description] of [[updateName, 'original row'], [unchangedName, 'existing value']] as const) {
      await adminWrite(request, 'POST', '/v1/risk_types', { name, description }, 201);
    }
    await page.goto('/app/admin/risk-types/import');
    // 19-UI-SPEC §5.1, §10: the title names no format, and the description says a workbook imports too.
    await expect(page.getByRole('heading', { level: 1, name: 'Import Risk Types', exact: true })).toBeVisible();
    await expect(page.getByText('Import a CSV or Excel file. You review every row before anything is created or updated.')).toBeVisible();

    for (const width of viewports) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoHorizontalOverflow(page, `Risk Type import has no page overflow at ${width}px`);
      // The Guidance table renders at every width, so its region follows its overflow from 375px.
      await expectRegionFollowsOverflow(page, 'Risk Type columns in the file', `Risk Type import Guidance at ${width}px`);
    }

    // Every import page fits 375px: the template pill names no collection (UI-SPEC section 11
    // addendum) and the column guidance scrolls only inside its own labelled region.
    await page.setViewportSize({ width: 375, height: 812 });
    for (const collection of [
      { route: 'risk-types', plural: 'Risk Types', label: 'Risk Type' },
      { route: 'controls', plural: 'Controls', label: 'Control' },
      { route: 'information-systems', plural: 'Information Systems', label: 'Information System' },
      { route: 'information-assets', plural: 'Information Assets', label: 'Information Asset' },
    ] as const) {
      await page.goto(`/app/admin/${collection.route}/import`);
      await expect(page.getByRole('heading', { level: 1, name: `Import ${collection.plural}`, exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page, `${collection.plural} import has no page overflow at 375px`);
      const template = page.getByRole('button', { name: 'Download CSV template', exact: true });
      await expect(template, `${collection.plural} import offers the CSV template`).toBeVisible();
      const templateBox = await template.boundingBox();
      expect((templateBox?.x ?? 0) + (templateBox?.width ?? Number.POSITIVE_INFINITY), `${collection.plural} template button stays inside 375px`).toBeLessThanOrEqual(375);
      const overflow = await expectRegionFollowsOverflow(page, `${collection.label} columns in the file`, `${collection.plural} import Guidance at 375px`);
      if (overflow === 'true') {
        await expect(page.getByRole('region', { name: `${collection.label} columns in the file, scrolls horizontally`, exact: true }), `${collection.plural} Guidance region keeps focus while it scrolls`).toBeFocused();
      }
      // The 2026-09-24 baseline found axe scrollable-region-focusable on three of these pages at 375.
      await expectNoSeriousAxeViolations(page);
      test.info().annotations.push({ type: 'CSV columns data-overflow at 375', description: `${collection.route}: ${overflow}` });
    }
    await page.setViewportSize(primary);
    await page.goto('/app/admin/risk-types/import');
    await expect(page.getByRole('heading', { level: 1, name: 'Import Risk Types', exact: true })).toBeVisible();
    await expectFocusVisible(page.getByRole('button', { name: 'Choose file' }));
    await expectNoSeriousAxeViolations(page);

    const csv = [
      'name,description',
      `CSV Create ${suffix},new row`,
      `${updateName},updated row`,
      `${unchangedName},existing value`,
      ',missing required name',
      `Ambiguous ${suffix},normalized collision one`,
      ` ambiguous ${suffix} ,normalized collision two`,
    ].join('\r\n');
    // The Admin previews, confirms and reports the file through the API; Bob reads the imported record.
    const file = { name: `risk-types-${suffix}.csv`, mimeType: 'text/csv', buffer: Buffer.from(csv) };
    const preview = await adminImportCall(request, '/v1/risk_types/import/preview', { file });
    expect(preview.status, 'the Admin’s preview is served').toBe(200);
    const previewData = (preview.json as { data: { previewDigest: string; summary: Record<string, number>; rows: { state: string; naturalKey: string | null }[] } }).data;
    // The sixth state (D-30) is counted too: nothing here matches a stored name only by capitals or spacing.
    expect(previewData.summary, 'the five-way preview').toEqual({ create: 1, update: 1, unchanged: 1, rejected: 1, ambiguous: 2, similar: 0 });
    expect(previewData.rows.find((row) => row.naturalKey === `CSV Create ${suffix}`)?.state, 'the create row is previewed').toBe('create');
    expect(previewData.rows.find((row) => row.naturalKey === unchangedName)?.state, 'the unchanged row is previewed').toBe('unchanged');
    // D-32: the error report is Strapi's file, named for its collection and the local date.
    const previewReport = await adminImportCall(request, '/v1/risk_types/import/error_report', { file, previewDigest: previewData.previewDigest });
    expect(previewReport.status, 'the preview’s error report is served').toBe(200);
    expect(attachmentName(previewReport)).toMatch(/^risk-types-import-issues-\d{4}-\d{2}-\d{2}\.csv$/);
    const committed = await adminImportCall(request, '/v1/risk_types/import', { file, previewDigest: previewData.previewDigest, confirmed: 'true' });
    expect(committed.status, 'the import is applied with its rejected rows').toBe(200);
    const resultData = (committed.json as { data: { resultToken: string; summary: Record<string, number>; rows: { documentId?: string }[] } }).data;
    expect(resultData.summary, 'the persisted results').toEqual({ create: 1, update: 1, unchanged: 1, rejected: 1, ambiguous: 2, skipped: 0 });
    expect(resultData.rows.filter((row) => row.documentId !== undefined), 'two rows name the record they wrote').toHaveLength(2);
    const resultReport = await adminImportCall(request, '/v1/risk_types/import/error_report', { file, resultToken: resultData.resultToken });
    expect(resultReport.status, 'the result’s error report is served').toBe(200);
    expect(attachmentName(resultReport)).toMatch(/^risk-types-import-issues-\d{4}-\d{2}-\d{2}\.csv$/);

    const ambiguousOnly = [
      'name,description',
      `Zero write ${suffix},first`,
      ` zero write ${suffix} ,second`,
    ].join('\r\n');
    const ambiguousPreview = await adminImportCall(request, '/v1/risk_types/import/preview', { file: { name: `ambiguous-${suffix}.csv`, mimeType: 'text/csv', buffer: Buffer.from(ambiguousOnly) } });
    expect(ambiguousPreview.status, 'the Admin’s preview is served').toBe(200);
    const ambiguousSummary = (ambiguousPreview.json as { data: { summary: Record<string, number> } }).data.summary;
    expect(ambiguousSummary.ambiguous, 'Ambiguous (2)').toBe(2);
    expect(ambiguousSummary.create + ambiguousSummary.update + ambiguousSummary.similar, 'no rows are ready to import').toBe(0);
    await page.goto(`/app/admin/risk-types?q=${encodeURIComponent(`CSV Create ${suffix}`)}`);
    await expect(page.getByText(`CSV Create ${suffix}`, { exact: true }).filter({ visible: true }).first(), 'Bob reads the imported Risk Type').toBeVisible();

    await signOutAndEstablishRequestorBaseline(page);
    await expectDeniedWithoutDisclosure(page, [
      '/app/admin/risk-types/import', '/app/admin/controls/import',
      '/app/admin/information-systems/import', '/app/admin/information-assets/import',
    ], new RegExp(`CSV Create ${suffix}|Zero write ${suffix}`, 'i'));
    await expectNoCspViolations(page, 'the CSV import journey');
  });
});

/*
 * 20-21 Task 3 (D-24; 20-UI-SPEC §11.1 and §17; SC4): the seeded Customer portal system shows Used in after its fields,
 * with its requests and its open risks by residual rating, and a figure opens the register list whose total equals it.
 */
test.describe('@administration-used-in Used in', () => {
  test('USED_IN: a seeded system shows Used in, and a figure opens a list whose total equals it', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/app/admin/information-systems?q=${encodeURIComponent('Customer portal')}`);
    await page.getByRole('table').getByRole('link', { name: 'Customer portal', exact: true }).click();

    const usedIn = page.locator('section[aria-labelledby="used-in"]');
    await expect(usedIn.getByRole('heading', { level: 2, name: 'Used in' })).toBeVisible();
    await expect(usedIn.getByRole('heading', { level: 3, name: 'Requests' })).toBeVisible();
    await expect(usedIn.getByText('Drafts aren’t counted.')).toBeVisible();
    await expect(usedIn.getByRole('heading', { level: 3, name: 'Open risks by residual rating' })).toBeVisible();

    const figure = usedIn.locator('a[href^="/app/risks?"]').first();
    await expect(figure, 'the seeded system has a Risk figure to open').toBeVisible();
    const count = Number.parseInt((await figure.textContent())?.match(/(\d+)\s*$/)?.[1] ?? '', 10);
    expect(Number.isSafeInteger(count) && count > 0, 'the figure is a non-zero count').toBe(true);
    await figure.click();
    await expect(page).toHaveURL(/\/app\/risks\?/);
    const label = await page.getByText(/^\d+ results?$/).textContent();
    expect(Number.parseInt(label ?? '', 10), 'the list opened by the figure holds exactly its Risks (X-10)').toBe(count);
  });
});
