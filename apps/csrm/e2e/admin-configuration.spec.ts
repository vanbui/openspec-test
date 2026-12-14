import { readFileSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import { openRiskSheet, sheetRiskForm } from './helpers/assessment-release';
import { signInAs, type SignInRole } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { createSubmittedRequest } from './helpers/requests';
import { pickUpRequest } from './helpers/response-journey';
import { createRiskTableAssessment, deleteOwnSavedViews } from './helpers/risk-table-fixtures';
import { strapiRequest } from './helpers/strapi-api';

/*
 * Phase 22 (22-25; D-27, D-28; ruling 30; 22-UI-SPEC §14): the phase spec. The Admin owns reference data and product
 * configuration, apart from the analysts' assessment work. Each test runs in the desktop project at 1440 and again at
 * 375 × 812 through page.setViewportSize, with axe on every new page it opens at each width. No test is a journey.
 *
 * Settings are shared by every later spec (one database, `workers: 1`), so each test that changes one reads it through
 * Strapi as the Admin first and writes the read value back through Strapi in its own `finally`, with the reason
 * `Playwright teardown`; never through the UI. The guard before the first test fails with
 * `PHASE22_DEFAULTS_NOT_HELD <key>` when a setting this spec changes is not at its seeded default, so a run killed
 * mid-test is named rather than inherited. Records the spec creates carry `Phase 22 E2E` and a run-unique suffix, and are
 * reinstated or retired in teardown. The teardown's own change log rows are expected: a row is found by its reason,
 * never by its position.
 */

const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
] as const;
type Size = (typeof sizes)[number];

const APPETITE_REASON = 'Risk Committee 2026-10-01, minute 4.2';
const TEARDOWN_REASON = 'Playwright teardown';

/* ---- Settings, read and restored through Strapi as the Admin (ruling 30; recorded planning decision (a)) ---- */

type SettingKey = 'risk-scale' | 'risk-appetite' | 'review-policy' | 'ai-data-policy' | 'record-retention';
type SettingRead = { key: SettingKey; value: Record<string, unknown>; version: number };

/** One setting as Strapi serves it to the Admin: its whole value and the version a write must name. */
async function adminSetting(request: APIRequestContext, key: SettingKey): Promise<SettingRead> {
  const read = await strapiRequest(request, { identity: 'Admin', method: 'GET', path: `/v1/configuration_settings/${key}` });
  expect(read.status, `the Admin reads ${key}`).toBe(200);
  const data = (read.json as { data?: { value?: unknown; version?: unknown } } | null)?.data;
  if (!data || typeof data.value !== 'object' || data.value === null || typeof data.version !== 'number') throw new Error(`PHASE22_SETTING_UNREADABLE ${key}`);
  return { key, value: data.value as Record<string, unknown>, version: data.version };
}

/** Writes a captured value back through Strapi, against the version now current; an equal value writes nothing. */
async function restoreSetting(request: APIRequestContext, key: SettingKey, captured: SettingRead): Promise<void> {
  const current = await adminSetting(request, key);
  const written = await strapiRequest(request, {
    identity: 'Admin',
    method: 'PUT',
    path: `/v1/configuration_settings/${key}`,
    body: { value: captured.value, expectedVersion: current.version, reason: TEARDOWN_REASON },
  });
  expect(written.status, `the teardown restores ${key}${written.reason ? ` (${written.reason})` : ''}`).toBe(200);
  expect(JSON.stringify((await adminSetting(request, key)).value), `${key} reads its captured value again`).toBe(JSON.stringify(captured.value));
}

/**
 * The seeded defaults of the fields this spec changes (configuration-settings.ts's defaults; decision 8's appetite;
 * deriveRating's bands; the empty ceiling of the Playwright harness).
 */
const defaultsHeld: Record<Exclude<SettingKey, 'record-retention'>, (value: Record<string, unknown>) => boolean> = {
  'risk-appetite': (value) => JSON.stringify(value.bands) === JSON.stringify({
    Low: { authority: 'risk-owner', treatmentExpected: false, reviewIntervalMonths: 12 },
    Moderate: { authority: 'risk-owner', treatmentExpected: false, reviewIntervalMonths: 12 },
    High: { authority: 'risk-owner-with-executive-approval', treatmentExpected: true, reviewIntervalMonths: 6 },
    Critical: { authority: 'executive-exception', treatmentExpected: true, reviewIntervalMonths: 3 },
  }),
  'risk-scale': (value) => JSON.stringify(value.bands) === JSON.stringify({ lowMax: 4, moderateMax: 9, highMax: 16 })
    && (value.likelihoodDescriptions as Record<string, unknown> | undefined)?.Likely === 'Will probably occur in most circumstances, about once a year.',
  'review-policy': (value) => value.peerApproval === 'critical',
  'ai-data-policy': (value) => value.ceiling === null && value.unclassifiedDefault === 'Internal',
};

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext();
  try {
    for (const [key, held] of Object.entries(defaultsHeld) as [Exclude<SettingKey, 'record-retention'>, (value: Record<string, unknown>) => boolean][]) {
      const { value } = await adminSetting(request, key);
      if (!held(value)) throw new Error(`PHASE22_DEFAULTS_NOT_HELD ${key}`);
    }
  } finally {
    await request.dispose();
  }
});

/* ---- Shared helpers ---- */

/** A suffix unique to this run and this test. */
function runStamp(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1_296).toString(36)}`;
}

/** axe at WCAG 2.2 AA, no serious or critical violation, once the route's title has arrived; no page-level scroll. */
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

async function asAdmin(page: Page, size: Size): Promise<void> {
  await page.context().clearCookies();
  await page.setViewportSize(size);
  await signInAsPersona(page, 'Admin');
}

async function asRole(page: Page, size: Size, role: SignInRole): Promise<void> {
  await page.context().clearCookies();
  await page.setViewportSize(size);
  await signInAs(page, role);
}

const isPhone = (size: Size) => size.width < 768;

/** A toast that is still on screen. */
function toast(page: Page, text: string | RegExp): Locator {
  return page.locator('[data-sonner-toast]:not([data-removed="true"])').filter({ hasText: text });
}

/** A §2 permission state: the alert headed by its title, and no table. */
async function expectPermissionState(page: Page, url: string, title: string, label: string): Promise<void> {
  await page.goto(url);
  const main = page.getByRole('main');
  await expect(main.getByRole('alert').getByRole('heading', { name: title, exact: true }), `${label} is refused ${url}`).toBeVisible();
  await expect(main.getByRole('table'), `${label} sees no table on ${url}`).toHaveCount(0);
}

/** The change log's entry whose text holds `text`: a table row from 768px, a card below it. */
function changeLogEntry(page: Page, size: Size, text: string): Locator {
  const main = page.getByRole('main');
  return isPhone(size)
    ? main.getByRole('list', { name: 'Change log', exact: true }).getByRole('listitem').filter({ hasText: text })
    : main.getByRole('table', { name: 'Change log', exact: true }).locator('tbody tr').filter({ hasText: text });
}

/** Opens a setting page through the configuration index's card, as the Admin does. */
async function openSetting(page: Page, name: string): Promise<void> {
  await page.goto('/app/admin/configuration');
  await expect(page.getByRole('heading', { level: 1, name: 'Configuration', exact: true })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: new RegExp(`^${name}\\b`) }).click();
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
}

/** `Review changes`, then the confirmation titled for the setting. */
async function reviewChanges(page: Page, settingName: string): Promise<Locator> {
  await page.getByRole('region', { name: 'Unsaved changes' }).getByRole('button', { name: 'Review changes', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Apply this change to ${settingName}?` });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Writes the reason and applies, then waits for the page to return to read mode with its toast. */
async function applyChange(page: Page, dialog: Locator, settingName: string, reason: string): Promise<void> {
  await dialog.getByRole('textbox', { name: 'Reason for this change', exact: true }).fill(reason);
  await dialog.getByRole('button', { name: 'Apply change', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(toast(page, `${settingName} updated.`), `${settingName} updated`).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: settingName, exact: true })).toBeFocused();
}

/**
 * Runs every teardown step, each on its own, so one failure never skips the rest (22 review R LW-04), then fails with
 * every step's error together.
 */
async function restoreEach(steps: readonly (readonly [string, () => Promise<void>])[]): Promise<void> {
  const failures: string[] = [];
  for (const [label, step] of steps) {
    try {
      await step();
    } catch (error) {
      failures.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length) throw new Error(`PHASE22_TEARDOWN_FAILED\n${failures.join('\n')}`);
}

/** Today's date as the change log shows it (en-AU, 'date' style), in the browser's zone and in UTC (format-instant.ts). */
async function changeLogDates(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const options = { day: 'numeric', month: 'short', year: 'numeric' } as const;
    const now = new Date();
    return [...new Set([new Intl.DateTimeFormat('en-AU', options).format(now), new Intl.DateTimeFormat('en-AU', { ...options, timeZone: 'UTC' }).format(now)])];
  });
}

/** A literal string as a regular expression's source. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---- Task 1: the appetite change, from the Admin's screen to the change log (SC2, SC3; D-10, D-12, D-14) ---- */

test.describe('Phase 22 appetite', () => {
  test('the Admin changes High’s review to 3 months with the committee’s reason, and the change log shows who, when, before, after and why', async ({ page, request }) => {
    test.setTimeout(600_000);
    const stamp = runStamp();
    for (const size of sizes) {
      const at = `at ${size.width}px`;
      // 22 review R LW-03: a reason unique to this run and width, so the row found is this change's and no earlier one's.
      const reason = `${APPETITE_REASON} (Phase 22 E2E ${stamp} ${size.width})`;
      const captured = await adminSetting(request, 'risk-appetite');
      try {
        await asAdmin(page, size);
        await openSetting(page, 'Risk appetite');
        await expectAxeClean(page, 'the appetite in read mode');

        await page.getByRole('button', { name: 'Edit appetite', exact: true }).click();
        const months = page.getByRole('spinbutton', { name: 'Review within for High', exact: true });
        await expect(months, `High's review interval is a field ${at}`).toHaveValue('6');
        await months.fill('3');
        await months.blur();
        await expect(page.getByRole('region', { name: 'Unsaved changes' }), `the bar counts the change ${at}`).toContainText('1 unsaved change');
        await expectAxeClean(page, 'the appetite in edit mode');

        const dialog = await reviewChanges(page, 'Risk appetite');
        const row = dialog.getByRole('table', { name: 'Apply this change to Risk appetite?' }).getByRole('row', { name: /^High: review within/ });
        await expect(row.getByRole('rowheader'), `the comparison names the field ${at}`).toHaveText('High: review within');
        await expect(row.getByRole('cell'), `Now 6 months, After this change 3 months ${at}`).toHaveText(['6 months', '3 months']);
        await expect(dialog.getByRole('columnheader', { name: 'Now', exact: true })).toBeVisible();
        await expect(dialog.getByRole('columnheader', { name: 'After this change', exact: true })).toBeVisible();
        await expectAxeClean(page, 'the appetite change confirmation');
        const appliedOn = await changeLogDates(page);
        await applyChange(page, dialog, 'Risk appetite', reason);
        await expect(page.getByRole('main').getByText(/^Changed .+ by Avery Quinn$/), `the meta line names the Admin ${at}`).toBeVisible();

        // The change log: the row found by the committee's reason names the Admin, the instant, the area, the subject, 6 and 3.
        await page.goto('/app/admin/change-log?area=configuration');
        await expect(page.getByRole('heading', { level: 1, name: 'Change log', exact: true })).toBeVisible();
        const entry = changeLogEntry(page, size, reason);
        await expect(entry, `the change log lists the appetite change by its reason, once ${at}`).toHaveCount(1);
        await expect(entry, `the row names the Admin ${at}`).toContainText('Avery Quinn');
        await expect(entry, `the row names the subject ${at}`).toContainText('Risk appetite');
        await expect(entry, `the row is an update ${at}`).toContainText('Updated');
        const dates = [...new Set([...appliedOn, ...(await changeLogDates(page))])];
        await expect(entry, `the row's instant is today's date (${dates.join(' or ')}) ${at}`).toContainText(new RegExp(dates.map(literal).join('|')));
        if (!isPhone(size)) {
          await expect(entry.getByRole('cell').nth(2), 'the row’s area').toHaveText('Configuration');
          // SC3 and 22-UI-SPEC §14 (22 verification gap 6): the confirmation's words, 6 months and 3 months.
          await expect(entry.getByRole('cell').nth(5), 'the row’s Before').toHaveText('High: review within: 6 months');
          await expect(entry.getByRole('cell').nth(6), 'the row’s After').toHaveText('High: review within: 3 months');
          await expect(entry.getByRole('cell').nth(7), 'the row’s reason').toHaveText(reason);
        }
        await expectAxeClean(page, 'the change log');

        // Details: the field whole, before and after.
        await entry.getByRole('button', { name: /^Details/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Change on / });
        await expect(sheet).toBeVisible();
        const field = sheet.getByRole('row', { name: /^High: review within/ });
        await expect(field.getByRole('rowheader'), `Details names the field as the confirmation does ${at}`).toHaveText('High: review within');
        await expect(field.getByRole('cell'), `Details shows the field whole ${at}`).toHaveText(['6 months', '3 months']);
        await expect(sheet.getByText(reason, { exact: true }), `Details shows the reason ${at}`).toBeVisible();
        await expect(sheet, `Details shows today's date ${at}`).toContainText(new RegExp(dates.map(literal).join('|')));
        await expect(sheet.getByText('Avery Quinn', { exact: true }), `Details names the Admin ${at}`).toBeVisible();
        await expectAxeClean(page, 'the change details');
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
      } finally {
        await restoreSetting(request, 'risk-appetite', captured);
      }
    }
  });
});

/* ---- Task 2: SC1, SC2, SC3 and G-20 (D-06, D-07, D-11, D-13, D-15, D-16, D-18, D-19, D-22, D-23) ---- */

/** Creates a Risk Type as the Admin through Strapi and returns its documentId. */
async function createRiskType(request: APIRequestContext, name: string): Promise<string> {
  const created = await strapiRequest(request, { identity: 'Admin', method: 'POST', path: '/v1/risk_types', body: { name, description: 'Created by the Phase 22 phase spec.' } });
  expect(created.status, `the Admin creates ${name}`).toBe(201);
  const id = (created.json as { data?: { documentId?: unknown } } | null)?.data?.documentId;
  if (typeof id !== 'string') throw new Error(`PHASE22_RISK_TYPE_UNREAD ${name}`);
  return id;
}

/** Reinstates a Risk Type through Strapi; reinstating an active one writes nothing. */
async function reinstateRiskType(request: APIRequestContext, id: string): Promise<void> {
  const reinstated = await strapiRequest(request, { identity: 'Admin', method: 'POST', path: `/v1/risk_types/${encodeURIComponent(id)}/reinstate`, body: {} });
  expect(reinstated.status, `the teardown reinstates the Risk Type${reinstated.reason ? ` (${reinstated.reason})` : ''}`).toBe(200);
}

/** Retires every division whose label is `label`, through Strapi as the Admin. */
async function retireDivision(request: APIRequestContext, label: string): Promise<void> {
  const listed = await strapiRequest(request, { identity: 'Admin', method: 'GET', path: '/v1/divisions' });
  expect(listed.status, 'the Admin reads the divisions').toBe(200);
  const divisions = ((listed.json as { data?: unknown[] } | null)?.data ?? []) as { id?: string; label?: string; isActive?: boolean }[];
  for (const division of divisions.filter((entry) => entry.label === label && entry.isActive && typeof entry.id === 'string')) {
    const retired = await strapiRequest(request, { identity: 'Admin', method: 'POST', path: `/v1/divisions/${encodeURIComponent(division.id!)}/retire`, body: {} });
    expect(retired.status, `the teardown retires ${label}${retired.reason ? ` (${retired.reason})` : ''}`).toBe(200);
  }
}

const RATED_NINE = { inherentLikelihood: 'Possible', highestInherentConsequence: 'Moderate', inherentRating: 'Moderate', residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate' } as const;

test.describe('Phase 22 reference data and configuration', () => {
  test('SC1: the Admin manages reference data and retires a Risk Type; Bob reads with Export only, and the retired type leaves his risk editor', async ({ page, request }) => {
    test.setTimeout(900_000);
    const stamp = runStamp();
    const typeName = `Phase 22 E2E Risk Type ${stamp}`;
    const typeId = await createRiskType(request, typeName);
    const fixture = await createRiskTableAssessment(request, {
      risks: 2,
      add: 2,
      withdrawDraftRisks: true,
      title: `Phase 22 E2E retired type ${stamp}`,
      fieldsFor: (index): Record<string, string> => (index === 0 ? { riskType: typeId } : {}),
    });
    const [first, second] = fixture.riskNumbers;
    if (!first || !second) throw new Error('PHASE22_FIXTURE_RISKS');
    // The assessment read serves its risks in no set order, so the risk holding the type is found by its selected type.
    let holder = first;
    let other = second;
    try {
      for (const size of sizes) {
        const at = `at ${size.width}px`;
        // Before the retire, the type is offered to a risk that does not hold it, so its absence after is no accident.
        await asRole(page, size, 'Security Analyst');
        let sheet = await openRiskSheet(page, { assessmentDocumentId: fixture.documentId, riskNumber: first });
        if ((await sheet.getByRole('combobox', { name: 'Risk type', exact: true }).locator('option:checked').textContent()) !== typeName) [holder, other] = [second, first];
        sheet = await openRiskSheet(page, { assessmentDocumentId: fixture.documentId, riskNumber: other });
        await expect(sheet.getByRole('combobox', { name: 'Risk type', exact: true }).locator('option', { hasText: typeName }), `the active type is offered ${at}`).toHaveCount(1);

        // The Admin: Create Control and Import on the list, Edit Control on a record, Retire on a Risk Type's row.
        await asAdmin(page, size);
        await page.goto('/app/admin/controls');
        await expect(page.getByRole('heading', { level: 1, name: 'Controls', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Create Control', exact: true }).filter({ visible: true }), `the Admin creates Controls ${at}`).toHaveCount(1);
        await expect(page.getByRole('link', { name: 'Import', exact: true }).filter({ visible: true }), `the Admin imports Controls ${at}`).toHaveCount(1);
        const controlHref = await page.getByRole('main').locator('a.record-link[href^="/app/admin/controls/"]').first().getAttribute('href');
        expect(controlHref, 'the list links a Control').toMatch(/^\/app\/admin\/controls\/[^/?#]+$/);
        await page.goto(controlHref!);
        await expect(page.getByRole('button', { name: 'Edit Control', exact: true }), `the Admin edits a Control ${at}`).toBeVisible();
        await page.goto(`/app/admin/risk-types?q=${encodeURIComponent(typeName)}`);
        const retire = page.getByRole('button', { name: `Retire ${typeName}`, exact: true }).filter({ visible: true });
        await expect(retire, `the Admin retires a Risk Type from its row ${at}`).toHaveCount(1);
        await retire.click();
        await expect(toast(page, `Retired “${typeName}”. It’s no longer offered for new risks.`), `the retire confirms ${at}`).toBeVisible();
        // The toast is optimistic: the retire is stored before the Admin signs out, or the sign-out would cut it off.
        await expect.poll(async () => {
          const offered = await strapiRequest(request, { identity: 'Bob', method: 'GET', path: '/v1/risk_types' });
          return ((offered.json as { data?: { documentId?: string }[] } | null)?.data ?? []).some((type) => type.documentId === typeId);
        }, { message: `the retire is stored ${at}` }).toBe(false);

        // Bob reads the Controls with Export only and the Admin's sentence, and is refused the change route.
        await asRole(page, size, 'Security Analyst');
        await page.goto('/app/admin/controls');
        await expect(page.getByRole('button', { name: 'Export Controls', exact: true }), `Bob exports Controls ${at}`).toBeVisible();
        await expect(page.getByRole('main').getByText('Maintained by the Admin. You can read and export it.'), `Bob reads why ${at}`).toBeVisible();
        await expect(page.getByRole('link', { name: 'Create Control', exact: true }), `Bob creates no Control ${at}`).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Import', exact: true }), `Bob imports nothing ${at}`).toHaveCount(0);
        await expectAxeClean(page, 'the read-only Controls list');
        await expectPermissionState(page, '/app/admin/controls/new', 'You don’t have permission to change Controls', `Bob ${at}`);

        // The retired type is not offered to another risk, and the risk that holds it reads `{name} (retired)`.
        sheet = await openRiskSheet(page, { assessmentDocumentId: fixture.documentId, riskNumber: other });
        await expect(sheet.getByRole('combobox', { name: 'Risk type', exact: true }).locator('option', { hasText: typeName }), `the retired type is not offered ${at}`).toHaveCount(0);
        sheet = await openRiskSheet(page, { assessmentDocumentId: fixture.documentId, riskNumber: holder });
        await expect(sheet.getByRole('combobox', { name: 'Risk type', exact: true }).locator('option:checked'), `the holder reads the retired type ${at}`).toHaveText(`${typeName} (retired)`);

        await reinstateRiskType(request, typeId);
      }
    } finally {
      await reinstateRiskType(request, typeId);
    }
  });

  test('SC2 and SC3: the Admin changes a description, a band boundary, peer review and a division; Bob and Jane meet them, and the change log lists each by its reason', async ({ page, request }) => {
    test.setTimeout(900_000);
    const stamp = runStamp();
    const fixture = await createRiskTableAssessment(request, { risks: 1, add: 1, withdrawDraftRisks: true, title: `Phase 22 E2E bands ${stamp}`, fieldsFor: () => ({ ...RATED_NINE }) });
    const [riskNumber] = fixture.riskNumbers;
    if (!riskNumber) throw new Error('PHASE22_FIXTURE_RISKS');
    const overview = `/app/review/assessments/${encodeURIComponent(fixture.documentId)}`;
    for (const size of sizes) {
      const at = `at ${size.width}px`;
      const scaleReason = `Phase 22 E2E scale ${stamp} ${size.width}`;
      const peerReason = `Phase 22 E2E peer review ${stamp} ${size.width}`;
      const division = `Phase 22 E2E Division ${stamp} ${size.width}`;
      const unit = `Phase 22 E2E Unit ${stamp} ${size.width}`;
      const likely = `Phase 22 E2E: expected about once a year (${stamp} ${size.width}).`;
      const scale = await adminSetting(request, 'risk-scale');
      const peer = await adminSetting(request, 'review-policy');
      try {
        // Before the band change Bob's readiness raises nothing that follows the bands.
        await asRole(page, size, 'Security Analyst');
        await page.goto(overview);
        await expect(page.getByRole('heading', { name: 'Review and submit' })).toBeVisible();
        await expect(page.getByText('Follows the current rating bands.'), `nothing follows the bands before the change ${at}`).toHaveCount(0);

        // The Admin: Likely's description and Moderate's highest score, 9 to 8; the preview shows 9 as High.
        await asAdmin(page, size);
        await openSetting(page, 'Scale and rating bands');
        await expectAxeClean(page, 'the scale in read mode');
        await page.getByRole('button', { name: 'Edit scale', exact: true }).click();
        const description = page.getByRole('textbox', { name: 'Likelihood Likely (4)', exact: true });
        await description.fill(likely);
        await description.blur();
        const moderate = page.getByRole('combobox', { name: 'Moderate: highest score', exact: true });
        await moderate.selectOption('8');
        await moderate.blur();
        const preview = page.locator('[data-slot="band-preview-matrix"]');
        await expect(preview.getByText('Preview', { exact: true }), `the matrix is a preview ${at}`).toBeVisible();
        await expect(preview.getByText('9, High', { exact: true }), `the preview shows score 9 as High ${at}`).toHaveCount(1);
        await expectAxeClean(page, 'the scale in edit mode');
        let dialog = await reviewChanges(page, 'Scale and rating bands');
        const comparison = dialog.getByRole('table', { name: 'Apply this change to Scale and rating bands?' });
        await expect(comparison.getByRole('row', { name: /^Moderate: highest score/ }).getByRole('cell'), `the boundary moves ${at}`).toHaveText(['9', '8']);
        await expect(comparison.getByRole('row', { name: /^Score 9/ }).getByRole('cell'), `score 9 changes band ${at}`).toHaveText(['Moderate', 'High']);
        await expect(comparison.getByRole('row', { name: /^Likelihood: Likely \(4\)/ }), `the description changes ${at}`).toContainText(likely);
        await expectAxeClean(page, 'the scale change confirmation');
        await applyChange(page, dialog, 'Scale and rating bands', scaleReason);

        // Peer review: any High or Critical residual risk.
        await openSetting(page, 'Peer review');
        await page.getByRole('button', { name: 'Edit peer review', exact: true }).click();
        await page.getByRole('radiogroup', { name: 'Peer approval is needed for' }).getByRole('radio', { name: 'Any High or Critical residual risk', exact: true }).click();
        dialog = await reviewChanges(page, 'Peer review');
        await expect(dialog.getByRole('row', { name: /^Peer approval is needed for/ }).getByRole('cell'), `the threshold changes ${at}`).toHaveText(['Any Critical residual risk', 'Any High or Critical residual risk']);
        await applyChange(page, dialog, 'Peer review', peerReason);
        await expect(page.getByRole('main').getByText('Any High or Critical residual risk', { exact: true }).first(), `peer review reads the new threshold ${at}`).toBeVisible();

        // A division with a business unit.
        await page.goto('/app/admin/divisions');
        await expect(page.getByRole('heading', { level: 1, name: 'Divisions and business units', exact: true })).toBeVisible();
        await expectAxeClean(page, 'the divisions');
        await page.getByRole('button', { name: 'Add division', exact: true }).first().click();
        const addDivision = page.getByRole('form', { name: 'Add division' });
        await addDivision.getByRole('textbox', { name: 'Division name', exact: true }).fill(division);
        await addDivision.getByRole('button', { name: 'Add division', exact: true }).click();
        await expect(toast(page, `Added “${division}”.`), `the division is added ${at}`).toBeVisible();
        const card = page.getByRole('listitem', { name: division, exact: true });
        await card.getByRole('button', { name: 'Add business unit', exact: true }).click();
        const addUnit = page.getByRole('form', { name: 'Add business unit' });
        await addUnit.getByRole('textbox', { name: 'Business unit name', exact: true }).fill(unit);
        await addUnit.getByRole('button', { name: 'Add business unit', exact: true }).click();
        await expect(toast(page, `Added “${unit}”.`), `the business unit is added ${at}`).toBeVisible();

        // SC3: the change log lists each change by its reason, and the division's by its subject.
        await page.goto('/app/admin/change-log?area=configuration');
        await expect(changeLogEntry(page, size, scaleReason), `the scale change by its reason ${at}`).toHaveCount(1);
        await expect(changeLogEntry(page, size, scaleReason)).toContainText('Avery Quinn');
        await expect(changeLogEntry(page, size, peerReason), `the peer review change by its reason ${at}`).toHaveCount(1);
        await expect(changeLogEntry(page, size, peerReason)).toContainText('Peer review');
        await page.goto('/app/admin/change-log?area=request-lists');
        await expect(changeLogEntry(page, size, division).first(), `the division's change ${at}`).toBeVisible();

        // Jane's request form offers the division, and its unit once it is chosen.
        await asRole(page, size, 'Requestor');
        await page.goto('/app/requests/new');
        const divisionSelect = page.getByRole('combobox', { name: 'Division', exact: true });
        await expect(divisionSelect.locator('option', { hasText: division }), `the request form offers ${division} ${at}`).toHaveCount(1);
        await divisionSelect.selectOption(division);
        await expect(page.getByRole('combobox', { name: 'Business unit', exact: true }).locator('option', { hasText: unit }), `the request form offers ${unit} ${at}`).toHaveCount(1);
        await expectAxeClean(page, 'the request form with its selects');

        // Bob: the matrix picker shows 9 as High, and readiness says the stored Moderate follows the current bands.
        await asRole(page, size, 'Security Analyst');
        const sheet = await openRiskSheet(page, { assessmentDocumentId: fixture.documentId, riskNumber });
        const form = sheetRiskForm(sheet);
        await form.getByRole('button', { name: /^Residual rating for / }).click();
        await expect(form.getByRole('radiogroup', { name: /^Residual rating for / }).getByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, High', exact: true }), `the picker shows 9 as High ${at}`).toHaveCount(1);
        await page.goto(overview);
        await expect(page.getByRole('heading', { name: 'Review and submit' })).toBeVisible();
        await expect(page.getByText('Follows the current rating bands.').first(), `Bob's readiness follows the bands ${at}`).toBeVisible();
      } finally {
        // 22 review R LW-04: each restored on its own; one failure never leaves the others changed.
        await restoreEach([
          ['the scale', () => restoreSetting(request, 'risk-scale', scale)],
          ['peer review', () => restoreSetting(request, 'review-policy', peer)],
          ['the division', () => retireDivision(request, division)],
        ]);
      }
    }
  });

  /* 22 review R MD-04 (SC2, D-27): a setting the Admin changes reaches the analyst's readiness, then is restored. */
  test('SC2: the Admin asks for peer approval on every assessment, and Bob’s readiness asks for it, following the peer review setting', async ({ page, request }) => {
    test.setTimeout(600_000);
    const stamp = runStamp();
    const fixture = await createRiskTableAssessment(request, { risks: 1, add: 1, withdrawDraftRisks: true, title: `Phase 22 E2E peer effect ${stamp}`, fieldsFor: () => ({ ...RATED_NINE }) });
    const overview = `/app/review/assessments/${encodeURIComponent(fixture.documentId)}`;
    const follows = 'Follows the current peer review setting.';
    for (const size of sizes) {
      const at = `at ${size.width}px`;
      const peer = await adminSetting(request, 'review-policy');
      try {
        // Before: a Moderate residual risk needs no peer approval at the seeded threshold, Critical.
        await asRole(page, size, 'Security Analyst');
        await page.goto(overview);
        await expect(page.getByRole('heading', { name: 'Review and submit' })).toBeVisible();
        await expect(page.getByText(follows), `nothing follows peer review before the change ${at}`).toHaveCount(0);

        await asAdmin(page, size);
        await openSetting(page, 'Peer review');
        await page.getByRole('button', { name: 'Edit peer review', exact: true }).click();
        await page.getByRole('radiogroup', { name: 'Peer approval is needed for' }).getByRole('radio', { name: 'Every assessment', exact: true }).click();
        const dialog = await reviewChanges(page, 'Peer review');
        await expect(dialog.getByRole('row', { name: /^Peer approval is needed for/ }).getByRole('cell'), `the threshold changes ${at}`).toHaveText(['Any Critical residual risk', 'Every assessment']);
        await applyChange(page, dialog, 'Peer review', `Phase 22 E2E peer effect ${stamp} ${size.width}`);

        // After: Bob's readiness lists Peer approval, outstanding, and says it follows the peer review setting.
        await asRole(page, size, 'Security Analyst');
        await page.goto(overview);
        await expect(page.getByRole('heading', { name: 'Review and submit' })).toBeVisible();
        await expect(page.getByText('Peer approval', { exact: true }).filter({ visible: true }).first(), `Bob's readiness asks for peer approval ${at}`).toBeVisible();
        await expect(page.getByText(follows).filter({ visible: true }).first(), `the item follows the peer review setting ${at}`).toBeVisible();
        await expectAxeClean(page, 'Bob’s readiness after the peer review change');
      } finally {
        await restoreSetting(request, 'review-policy', peer);
      }
      // Restored: the item is gone again.
      await asRole(page, size, 'Security Analyst');
      await page.goto(overview);
      await expect(page.getByRole('heading', { name: 'Review and submit' })).toBeVisible();
      await expect(page.getByText(follows), `nothing follows peer review once it is restored ${at}`).toHaveCount(0);
    }
  });

  test('SC3: Export Role holders downloads the role holders', async ({ page }) => {
    test.setTimeout(300_000);
    for (const size of sizes) {
      const at = `at ${size.width}px`;
      await asAdmin(page, size);
      await page.goto('/app/admin/role-holders');
      await expect(page.getByRole('heading', { level: 1, name: 'Role holders', exact: true })).toBeVisible();
      await expectAxeClean(page, 'the role holders');
      await page.getByRole('button', { name: 'Export Role holders', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Export Role holders' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('radio', { name: 'CSV (.csv)' }).click();
      const download = page.waitForEvent('download');
      await dialog.getByRole('button', { name: 'Export file' }).click();
      const file = await download;
      expect(file.suggestedFilename(), `the file is named for role holders ${at}`).toMatch(/^role-holders-\d{4}-\d{2}-\d{2}\.csv$/);
      const text = readFileSync(await file.path()).toString('utf8').replace(/^﻿/, '');
      expect(text.split(/\r?\n/)[0], `the file's header ${at}`).toBe('"Name","Username","Email","Status","Roles","Held since","Identity link","Review notes"');
      expect(text, `the file lists the Admin ${at}`).toContain('Avery Quinn');
      await expect(toast(page, `Exported ${file.suggestedFilename()}`)).toBeVisible();
    }
  });

  test('G-20: after the Admin lowers the ceiling, Bob starts the questionnaire without AI and Jane reads no AI paragraph', async ({ page, request }) => {
    test.setTimeout(900_000);
    const stamp = runStamp();
    const asset = `Phase 22 E2E Restricted asset ${stamp}`;
    const created = await strapiRequest(request, { identity: 'Admin', method: 'POST', path: '/v1/information_assets', body: { name: asset, description: 'Restricted records for the Phase 22 phase spec.', dataClassification: 'Restricted', containsPersonalData: true } });
    expect(created.status, `the Admin creates ${asset}`).toBe(201);
    // 22 review R LW-08: an asset within the lowered ceiling, so generation stays allowed and no manual start is offered.
    const internalAsset = `Phase 22 E2E Internal asset ${stamp}`;
    const internal = await strapiRequest(request, { identity: 'Admin', method: 'POST', path: '/v1/information_assets', body: { name: internalAsset, description: 'Internal records for the Phase 22 phase spec.', dataClassification: 'Internal', containsPersonalData: false } });
    expect(internal.status, `the Admin creates ${internalAsset}`).toBe(201);
    for (const size of sizes) {
      const at = `at ${size.width}px`;
      const title = `Phase 22 E2E manual start ${stamp} ${size.width}`;
      const allowedTitle = `Phase 22 E2E generation allowed ${stamp} ${size.width}`;
      const policy = await adminSetting(request, 'ai-data-policy');
      try {
        // The Admin lowers the ceiling to Internal.
        await asAdmin(page, size);
        await openSetting(page, 'AI data policy');
        await expectAxeClean(page, 'the AI data policy in read mode');
        await page.getByRole('button', { name: 'Edit AI policy', exact: true }).click();
        await page.getByRole('radiogroup', { name: 'Approved ceiling' }).getByRole('radio', { name: 'Internal', exact: true }).click();
        const dialog = await reviewChanges(page, 'AI data policy');
        await applyChange(page, dialog, 'AI data policy', `Phase 22 E2E ceiling ${stamp} ${size.width}`);

        // Jane raises a request naming the Restricted asset, and one naming the Internal asset; Bob picks both up.
        await asRole(page, size, 'Requestor');
        const raised = await createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'High', dueDate: null, informationAsset: asset });
        const allowed = await createSubmittedRequest(page, { title: allowedTitle, assessmentType: 'Project', businessCriticality: 'High', dueDate: null, informationAsset: internalAsset });
        await asRole(page, size, 'Security Analyst');
        await pickUpRequest(page, raised, title);
        await pickUpRequest(page, allowed, allowedTitle);
        const requestPath = `/app/review/requests/${encodeURIComponent(raised.documentId)}`;

        // R LW-08 (MANUAL_START_NOT_AVAILABLE): within the ceiling Bob is offered Generate, never a manual start.
        await page.goto(`/app/review/requests/${encodeURIComponent(allowed.documentId)}`);
        await expect(page.getByRole('heading', { level: 1, name: allowedTitle, exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Generate questionnaire', exact: true }), `generation is offered within the ceiling ${at}`).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start without AI', exact: true }), `no manual start within the ceiling ${at}`).toHaveCount(0);

        // R LW-08 (NOT_ASSIGNED_ANALYST): Sam reads who can start it, with no control of his own.
        await asRole(page, size, 'Second Security Analyst');
        await page.goto(requestPath);
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
        await expect(page.getByRole('main').getByText('Bob Doe, the assigned Security Analyst, can start it without AI.').first(), `Sam reads who can start the questionnaire ${at}`).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start without AI', exact: true }), `Sam has no manual start ${at}`).toHaveCount(0);
        await expectAxeClean(page, 'another analyst’s generation card');

        await asRole(page, size, 'Security Analyst');
        await page.goto(requestPath);
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
        await expect(page.getByRole('main').getByText('The Admin sets this limit in the AI data policy.').first(), `the policy alert names the Admin's policy ${at}`).toBeVisible();
        await expect(page.getByRole('button', { name: 'Generate questionnaire', exact: true }), `no generation above the ceiling ${at}`).toHaveCount(0);
        const start = page.getByRole('button', { name: 'Start without AI', exact: true });
        await expect(start, `Bob may start without AI ${at}`).toBeVisible();
        await expectAxeClean(page, 'the generation card with Start without AI');
        await start.click();
        const confirm = page.getByRole('alertdialog', { name: 'Start the questionnaire without AI?' });
        await expect(confirm).toBeVisible();
        await confirm.getByRole('button', { name: 'Start without AI', exact: true }).click();
        await expect(page).toHaveURL(/\/app\/review\/questionnaires\/[^/?#]+$/);
        const questionnaireId = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);
        await expect(toast(page, 'Started the questionnaire without AI. Add the first question.')).toBeVisible();
        await expect(page.getByRole('main').getByText(/^Started without AI by Bob Doe · /), `the editor says who started it ${at}`).toBeVisible();

        // Bob writes a question and releases the questionnaire.
        const question = `Who approves access to ${asset}?`;
        const governance = page.getByRole('region', { name: 'Questionnaire governance' });
        await governance.getByRole('button', { name: 'Add question', exact: true }).click();
        await governance.getByLabel('Question text').fill(question);
        const sectionTitle = governance.getByLabel('New section title');
        if (await sectionTitle.count()) await sectionTitle.fill('Access');
        await governance.getByRole('button', { name: 'Save question' }).click();
        await expect(governance.getByText(question, { exact: true }).first()).toBeVisible();
        await governance.getByRole('button', { name: 'Release questionnaire' }).click();
        const release = page.getByRole('alertdialog', { name: 'Release this questionnaire?' });
        await release.getByRole('button', { name: 'Release questionnaire' }).click();
        await expect(release).toBeHidden();

        // Jane's questionnaire carries no AI paragraph.
        await asRole(page, size, 'Requestor');
        await page.goto(`/app/questionnaires/${encodeURIComponent(questionnaireId)}`);
        await expect(page.getByRole('main').getByText(question).first(), `Jane reads Bob's question ${at}`).toBeVisible();
        await expect(page.getByText('A Security Analyst used AI to help write these questions and reviewed them before sending them to you.'), `no AI paragraph for Jane ${at}`).toHaveCount(0);
        await expectAxeClean(page, 'Jane’s questionnaire started without AI');

        // R LW-08: Jane answers and submits, so the assessment draft can start, again without AI.
        await page.getByRole('textbox', { name: new RegExp(`^${literal(question)}`) }).fill('The service owner approves each request.');
        await page.getByRole('button', { name: 'Submit questionnaire' }).click();
        await page.getByRole('alertdialog', { name: 'Submit this questionnaire?' }).getByRole('button', { name: 'Submit questionnaire' }).click();
        await expect(page.getByText('Questionnaire submitted.')).toBeVisible();

        // Sam reads who can start the draft, with no control of his own.
        await asRole(page, size, 'Second Security Analyst');
        await page.goto(requestPath);
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
        await expect(page.getByRole('main').getByText('Bob Doe, the assigned Security Analyst, can start it without AI.').first(), `Sam reads who can start the draft ${at}`).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start without AI', exact: true }), `Sam has no draft manual start ${at}`).toHaveCount(0);

        // Bob: no draft generation above the ceiling; he starts the draft without AI.
        await asRole(page, size, 'Security Analyst');
        await page.goto(requestPath);
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Generate assessment draft', exact: true }), `no draft generation above the ceiling ${at}`).toHaveCount(0);
        const startDraft = page.getByRole('button', { name: 'Start without AI', exact: true }).filter({ visible: true });
        await expect(startDraft, `Bob may start the draft without AI ${at}`).toHaveCount(1);
        await expectAxeClean(page, 'the draft card with Start without AI');
        await startDraft.click();
        const confirmDraft = page.getByRole('alertdialog', { name: 'Start the assessment draft without AI?' });
        await expect(confirmDraft).toBeVisible();
        await confirmDraft.getByRole('button', { name: 'Start without AI', exact: true }).click();
        await expect(page).toHaveURL(/\/app\/review\/assessments\/[^/?#]+/);
        const assessmentId = decodeURIComponent(new URL(page.url()).pathname.split('/')[4]!);
        await expect(toast(page, 'Started the assessment draft without AI. Add the first risk.')).toBeVisible();

        // R LW-08: the Admin is refused each analyst record route with its permission state, and reads none of the record.
        await asAdmin(page, size);
        for (const [url, refused, why] of [
          [requestPath, 'You don’t have permission to review this request', 'Reviewing requests is for Security Analysts.'],
          [`/app/review/questionnaires/${encodeURIComponent(questionnaireId)}`, 'You don’t have permission to review this questionnaire', 'Reviewing questionnaires is for Security Analysts.'],
          [`/app/review/assessments/${encodeURIComponent(assessmentId)}`, 'You don’t have permission to review this assessment', 'Reviewing assessments is for Security Analysts.'],
        ] as const) {
          await page.goto(url);
          const main = page.getByRole('main');
          await expect(main.getByText(refused, { exact: true }), `the Admin is refused ${url} ${at}`).toBeVisible();
          await expect(main.getByText(why), `the Admin reads the role refusal on ${url} ${at}`).toBeVisible();
          await expect(main.getByText(title), `the Admin reads no record on ${url} ${at}`).toHaveCount(0);
          await expect(main.getByText(question), `the Admin reads no question on ${url} ${at}`).toHaveCount(0);
          await expectAxeClean(page, `the Admin's refused ${url.split('/')[3]} record`);
        }
      } finally {
        await restoreSetting(request, 'ai-data-policy', policy);
      }
    }
  });
});

/* ---- Task 3: SC4, the Admin's sweep of every Phase 21 route, and axe on every new page (D-24, D-27; ruling 18) ---- */

/** The first day of the month three months ago, as a trend point (`YYYY-MM`). */
function pastPoint(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1)).toISOString().slice(0, 7);
}

/** The Phase 21 reads, through Strapi (management-metrics.spec.ts's `analystReads`; D-02, D-25). */
const analystReads = [
  '/v1/reports/risk-trend',
  '/v1/reports/cycle-times',
  '/v1/reports/ai-assistance',
  '/v1/reports/cycle-times/records?stage=intake&period=6',
  '/v1/reports/ai-assistance/records?outcome=failed',
  '/v1/risk_heat_map?stage=released',
  '/v1/dashboard/summary',
] as const;

const CONFIGURATION_REFUSED = 'You don’t have permission to change configuration';
const ACCESS_REVIEW_REFUSED = 'You don’t have permission to view the access review';
const REPORTS_REFUSED = 'You don’t have access to reports';
const REGISTER_REFUSED = 'You don’t have access to the Risk register';

/** Every Admin URL and the §2 title a person without its grant reads there. */
const adminUrls: readonly { url: string; title: (role: SignInRole) => string }[] = [
  ...['/app/admin/configuration', '/app/admin/configuration/risk-scale', '/app/admin/configuration/risk-appetite', '/app/admin/configuration/review-policy', '/app/admin/configuration/ai-data-policy', '/app/admin/configuration/record-retention', '/app/admin/divisions', '/app/admin/shared-views']
    .map((url) => ({ url, title: () => CONFIGURATION_REFUSED })),
  ...['/app/admin/role-holders', '/app/admin/change-log'].map((url) => ({ url, title: () => ACCESS_REVIEW_REFUSED })),
  { url: '/app/admin/controls/new', title: (role) => (role === 'Security Analyst' ? 'You don’t have permission to change Controls' : 'You don’t have permission to view reference data') },
];

/** The Phase 21 routes the Admin is refused, each with the permission state its route serves a person without the grant. */
const phase21Routes: readonly { url: string; title: string }[] = [
  { url: '/app/reports', title: REPORTS_REFUSED },
  { url: '/app/reports/risk-exposure', title: REPORTS_REFUSED },
  { url: '/app/reports/cycle-times', title: REPORTS_REFUSED },
  { url: '/app/reports/risk-trend', title: REPORTS_REFUSED },
  { url: '/app/reports/ai-assistance', title: REPORTS_REFUSED },
  { url: '/app/reports/cycle-times/records?stage=intake', title: REPORTS_REFUSED },
  { url: `/app/reports/risk-trend/records?point=${pastPoint()}&rating=High`, title: REPORTS_REFUSED },
  { url: '/app/risks', title: REGISTER_REFUSED },
  { url: '/app/risks?display=heat-map', title: REGISTER_REFUSED },
];

test.describe('Phase 22 permissions', () => {
  test('SC4: Bob, Jane and Maya are refused every Admin URL with its permission state', async ({ page }) => {
    test.setTimeout(600_000);
    const people: readonly { label: string; role: SignInRole }[] = [
      { label: 'Bob', role: 'Security Analyst' },
      { label: 'Jane', role: 'Requestor' },
      { label: 'Maya', role: 'Secondary Requestor' },
    ];
    for (const person of people) {
      for (const size of sizes) {
        await asRole(page, size, person.role);
        const label = `${person.label} at ${size.width}px`;
        for (const { url, title } of adminUrls) await expectPermissionState(page, url, title(person.role), label);
        await expectAxeClean(page, `${person.label}'s refused Admin route`);
      }
    }
  });

  test('SC4: the Admin is refused every Phase 21 route in the browser and every Phase 21 read in Strapi, and the Admin’s Home has no team figure', async ({ page, request }) => {
    test.setTimeout(600_000);
    for (const size of sizes) {
      await asAdmin(page, size);
      const at = `the Admin at ${size.width}px`;
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { name: 'Administration', exact: true }), `${at}: Home's Administration section`).toBeVisible();
      for (const unit of ['Review queue', 'Queue ageing', 'Reviews due', 'Leadership view']) {
        await expect(main.getByRole('heading', { name: unit, exact: true }), `${at}: no ${unit} on Home`).toHaveCount(0);
      }
      await expect(main.getByText(/Failed in the last 7 days/), `${at}: no failed runs figure on Home`).toHaveCount(0);
      await expectAxeClean(page, 'the Admin’s Home');
      for (const { url, title } of phase21Routes) {
        await expectPermissionState(page, url, title, at);
        await expect(page.locator('[data-slot="drill-down-total"], [data-slot="risk-trend-chart"], [data-slot="risk-matrix"], [data-slot="risk-register-heat-map"], [data-slot="kpi-tile"]'), `${at} sees no figure on ${url}`).toHaveCount(0);
      }
      await expectAxeClean(page, 'the Admin’s refused register heat map');
    }
    // Strapi refuses the reads themselves, never only the navigation; Bob reads each, so each refusal is the grant's.
    for (const path of analystReads) {
      const refused = await strapiRequest(request, { identity: 'Admin', method: 'GET', path });
      expect(refused.status, `the Admin is refused ${path}`).toBe(403);
      const read = await strapiRequest(request, { identity: 'Bob', method: 'GET', path });
      expect(read.status, `Bob reads ${path}`).toBe(200);
    }
  });

  test('axe finds no serious or critical violation on each new Admin page, in read and edit modes and in each confirmation', async ({ page }) => {
    test.setTimeout(900_000);
    /* One change per setting, enough to open its confirmation; each is discarded, so nothing is applied. */
    const edits: readonly { name: string; edit: string; change: (page: Page) => Promise<void> }[] = [
      { name: 'Scale and rating bands', edit: 'Edit scale', change: async (current) => { await current.getByRole('combobox', { name: 'Low: highest score', exact: true }).selectOption('3'); } },
      { name: 'Risk appetite', edit: 'Edit appetite', change: (current) => current.getByRole('spinbutton', { name: 'Review within for High', exact: true }).fill('3') },
      { name: 'Peer review', edit: 'Edit peer review', change: (current) => current.getByRole('radiogroup', { name: 'Peer approval is needed for' }).getByRole('radio', { name: 'Every assessment', exact: true }).click() },
      { name: 'AI data policy', edit: 'Edit AI policy', change: (current) => current.getByRole('radiogroup', { name: 'Approved ceiling' }).getByRole('radio', { name: 'Restricted', exact: true }).click() },
      {
        name: 'Records retention',
        edit: 'Edit retention',
        change: async (current) => {
          const years = current.getByRole('spinbutton', { name: 'Years to keep records', exact: true });
          await years.fill((await years.inputValue()) === '10' ? '9' : '10');
        },
      },
    ];
    for (const size of sizes) {
      await asAdmin(page, size);
      await page.goto('/app/admin/configuration');
      await expect(page.getByRole('heading', { level: 1, name: 'Configuration', exact: true })).toBeVisible();
      await expectAxeClean(page, 'the configuration index');
      for (const setting of edits) {
        await openSetting(page, setting.name);
        await expectAxeClean(page, `${setting.name} in read mode`);
        await page.getByRole('button', { name: setting.edit, exact: true }).click();
        await setting.change(page);
        await page.getByRole('main').getByRole('heading', { level: 1 }).click();
        await expectAxeClean(page, `${setting.name} in edit mode`);
        const dialog = await reviewChanges(page, setting.name);
        await expectAxeClean(page, `${setting.name}'s confirmation`);
        /*
         * With the mouse, the reason empty and focused (22 verification gap 5; P22-E8 deviation 9): the footer must hold
         * still under the press at 375 as at 1440, so the click lands and the confirmation closes with the edit kept.
         */
        await expect(dialog.getByRole('textbox', { name: 'Reason for this change', exact: true }), `${setting.name}'s reason is focused`).toBeFocused();
        await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click();
        await expect(dialog).toBeHidden();
        await page.getByRole('region', { name: 'Unsaved changes' }).getByRole('button', { name: 'Discard changes', exact: true }).click();
        await expect(page.getByRole('button', { name: setting.edit, exact: true }), `${setting.name} is back in read mode`).toBeVisible();
      }
      for (const [url, heading] of [
        ['/app/admin/divisions', 'Divisions and business units'],
        ['/app/admin/shared-views', 'Shared views'],
        ['/app/admin/role-holders', 'Role holders'],
        ['/app/admin/change-log', 'Change log'],
      ] as const) {
        await page.goto(url);
        await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
        await expectAxeClean(page, heading);
      }
      // A read-only reference list, as Bob reads it.
      await asRole(page, size, 'Security Analyst');
      await page.goto('/app/admin/risk-types');
      await expect(page.getByRole('heading', { level: 1, name: 'Risk Types', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Export Risk Types', exact: true })).toBeVisible();
      await expectAxeClean(page, 'the read-only Risk Types list');
    }
  });
});

/* ---- 22 review UI 2: the phone layouts at 375px, seen in the browser with axe (22-UI-REVIEW Pillar 5, fix 2) ---- */

const PHONE = sizes[1];

test.describe('Phase 22 phone layouts', () => {
  /*
   * Reduced motion, as the import journeys use it: a toast still fading in reads to axe at its passing opacity, so its
   * Undo action fails color-contrast for an instant; at rest it passes. Sonner drops its transitions under reduced motion.
   */
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('UI 2: at 375px the Admin adds, moves, renames and retires business units in the divisions editor', async ({ page, request }) => {
    test.setTimeout(300_000);
    const stamp = runStamp();
    const division = `Phase 22 E2E Phone Division ${stamp}`;
    const first = `Phase 22 E2E Phone Unit A ${stamp}`;
    const second = `Phase 22 E2E Phone Unit B ${stamp}`;
    const renamed = `Phase 22 E2E Phone Unit A renamed ${stamp}`;
    try {
      await asAdmin(page, PHONE);
      await page.goto('/app/admin/divisions');
      await expect(page.getByRole('heading', { level: 1, name: 'Divisions and business units', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Add division', exact: true }).first().click();
      const addDivision = page.getByRole('form', { name: 'Add division' });
      await addDivision.getByRole('textbox', { name: 'Division name', exact: true }).fill(division);
      await expectAxeClean(page, 'the add division form');
      await addDivision.getByRole('button', { name: 'Add division', exact: true }).click();
      await expect(toast(page, `Added “${division}”.`)).toBeVisible();
      const card = page.getByRole('listitem', { name: division, exact: true });
      for (const unit of [first, second]) {
        await card.getByRole('button', { name: 'Add business unit', exact: true }).click();
        const addUnit = page.getByRole('form', { name: 'Add business unit' });
        await addUnit.getByRole('textbox', { name: 'Business unit name', exact: true }).fill(unit);
        await addUnit.getByRole('button', { name: 'Add business unit', exact: true }).click();
        await expect(toast(page, `Added “${unit}”.`)).toBeVisible();
      }
      const units = card.getByRole('list', { name: `Business units in ${division}`, exact: true }).getByRole('listitem');
      await expect(units.first(), 'the first unit added is first').toContainText(first);
      await expectAxeClean(page, 'the division card with its units');

      // Move: the second unit up, kept after a fresh read.
      await card.getByRole('button', { name: `Move ${second} up`, exact: true }).click();
      await expect(units.first(), 'the moved unit is first').toContainText(second);
      // First now, the unit offers only Move down, enabled again once Strapi has answered.
      await expect(card.getByRole('button', { name: `Move ${second} up`, exact: true }), 'the first unit has no Move up').toHaveCount(0);
      await expect(card.getByRole('button', { name: `Move ${second} down`, exact: true }), 'the move has settled').not.toHaveAttribute('aria-disabled', 'true');
      await page.reload();
      await expect(units.first(), 'the move is stored').toContainText(second);

      // Rename: the in-place form, which waits for the server.
      await card.getByRole('button', { name: `Rename ${first}`, exact: true }).click();
      const renameForm = page.getByRole('form', { name: 'Save name' });
      await expect(renameForm).toBeVisible();
      await expectAxeClean(page, 'the rename form');
      await renameForm.getByRole('textbox', { name: 'Name', exact: true }).fill(renamed);
      await renameForm.getByRole('button', { name: 'Save name', exact: true }).click();
      await expect(toast(page, `Renamed to “${renamed}”.`)).toBeVisible();
      await expect(units.filter({ hasText: renamed }), 'the unit reads its new name').toHaveCount(1);

      // Retire: the unit leaves the active list.
      await card.getByRole('button', { name: `Retire ${second}`, exact: true }).click();
      await expect(toast(page, `Retired “${second}”. It’s no longer offered on requests.`)).toBeVisible();
      await expect(units.filter({ hasText: second }), 'the retired unit leaves the active list').toHaveCount(0);
      await expectAxeClean(page, 'the divisions after a retire');
    } finally {
      await retireDivision(request, division);
    }
  });

  test('UI 2: at 375px the Admin renames a shared view and stops sharing it from its card', async ({ page, request }) => {
    test.setTimeout(300_000);
    const stamp = runStamp();
    const name = `Phase 22 E2E Phone View ${stamp}`;
    const renamed = `Phase 22 E2E Phone View renamed ${stamp}`;
    const definition = { schemaVersion: 1, columns: [{ key: 'riskNumber' }], sort: [], filters: [] };
    const created = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: '/v1/saved_views', body: { viewKey: 'assessment-risks', name, visibility: 'analysts', definition } });
    expect(created.status, `Bob shares ${name}`).toBe(201);
    try {
      await asAdmin(page, PHONE);
      await page.goto('/app/admin/shared-views?page=1&pageSize=100');
      await expect(page.getByRole('heading', { level: 1, name: 'Shared views', exact: true })).toBeVisible();
      const cards = page.getByRole('main').getByRole('list', { name: 'Shared views', exact: true });
      const viewCard = cards.getByRole('listitem').filter({ hasText: name });
      await expect(viewCard, 'the shared view is a card at 375px').toHaveCount(1);
      await expectAxeClean(page, 'the shared views cards');

      await viewCard.getByRole('button', { name: `Rename ${name}`, exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Rename view' });
      await expect(dialog).toBeVisible();
      await expectAxeClean(page, 'the rename view dialog');
      await dialog.getByRole('textbox', { name: 'View name', exact: true }).fill(renamed);
      await dialog.getByRole('button', { name: 'Save view', exact: true }).click();
      await expect(toast(page, `Renamed the view to “${renamed}”.`)).toBeVisible();
      const renamedCard = cards.getByRole('listitem').filter({ hasText: renamed });
      await expect(renamedCard, 'the card reads the new name').toHaveCount(1);

      await renamedCard.getByRole('button', { name: `Stop sharing ${renamed}`, exact: true }).click();
      await expect(toast(page, `Stopped sharing “${renamed}”. It’s Bob Doe’s personal view again.`)).toBeVisible();
      await expect(cards.getByRole('listitem').filter({ hasText: renamed }), 'the view leaves the list').toHaveCount(0);
      await expectAxeClean(page, 'the shared views after stop sharing');
    } finally {
      await deleteOwnSavedViews(request, 'Bob', [name, renamed]);
    }
  });

  test('UI 2: at 375px the appetite’s band cards are edited in place, with the unsaved-changes bar', async ({ page }) => {
    test.setTimeout(300_000);
    await asAdmin(page, PHONE);
    await openSetting(page, 'Risk appetite');
    await page.getByRole('button', { name: 'Edit appetite', exact: true }).click();
    const bar = page.getByRole('region', { name: 'Unsaved changes' });
    await expect(bar, 'the bar shows from the start of edit mode').toContainText('0 unsaved changes');
    for (const band of ['Low', 'Moderate', 'High', 'Critical']) {
      await expect(page.getByRole('spinbutton', { name: `Review within for ${band}`, exact: true }), `${band}'s review interval is a field`).toBeVisible();
    }
    const months = page.getByRole('spinbutton', { name: 'Review within for High', exact: true });
    await months.fill((await months.inputValue()) === '3' ? '4' : '3');
    await months.blur();
    await expect(bar).toContainText('1 unsaved change');
    await expectAxeClean(page, 'the appetite’s band cards in edit mode');
    await bar.getByRole('button', { name: 'Discard changes', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Edit appetite', exact: true }), 'nothing was applied').toBeVisible();
  });

  test('UI 2: at 375px an information asset’s card carries its owner line', async ({ page, request }) => {
    test.setTimeout(300_000);
    const asset = `Phase 22 E2E Phone asset ${runStamp()}`;
    const created = await strapiRequest(request, { identity: 'Admin', method: 'POST', path: '/v1/information_assets', body: { name: asset, description: 'An asset for the Phase 22 phone layout.', dataClassification: 'Internal', containsPersonalData: false } });
    expect(created.status, `the Admin creates ${asset}`).toBe(201);
    await asAdmin(page, PHONE);
    await page.goto(`/app/admin/information-assets?q=${encodeURIComponent(asset)}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Information Assets', exact: true })).toBeVisible();
    const card = page.getByRole('main').getByRole('listitem').filter({ hasText: asset });
    await expect(card, 'the asset is a card at 375px').toHaveCount(1);
    await expect(card.getByText(/^Owner: .+ · Classification: Internal$/), 'the card carries the owner line').toBeVisible();
    await expectAxeClean(page, 'the information assets cards');
  });
});
