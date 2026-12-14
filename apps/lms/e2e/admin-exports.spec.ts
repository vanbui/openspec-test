import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { csvRows, headers } from './fixtures/admin-exports';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { startRealBackend } from './real-backend';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.setTimeout(1_800_000);
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
async function responsiveState(page: Page, label: string) {
  const ready = async () => {
    const control = page.locator('main').getByRole('link').first();
    await control.focus();
    await expect(control).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(control).toBeFocused();
  };
  await inventoryGate(page, label, { ready });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  try { await inventoryGate(page, `${label} at 200 percent text`, { ready }); }
  finally { await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); }
}

for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} explicitly selects and downloads exports`, async ({ page, context }) => {
  const fixture = await runtime.prepareAdminEnrolments();
  await runtime.session(context, actor);
  let posts = 0;
  page.on('request', request => { if (request.method() === 'POST' && request.headers()['next-action']) posts++; });
  await page.goto('/admin/data/export');
  await expect(page.getByRole('heading', { name: 'Export data', exact: true })).toBeVisible();
  await inventoryGate(page, 'Export selection');
  expect(posts).toBe(0);
  await page.getByLabel('Class', { exact: true }).selectOption(fixture.classId);
  await page.getByRole('button', { name: 'Apply class', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`classId=${fixture.classId}`));
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue(fixture.classId);
  await expect(page.getByRole('link', { name: 'Back to class', exact: true })).toHaveAttribute('href', `/admin/classes/${fixture.classId}`);
  expect(posts).toBe(0);
  await page.getByLabel('Class', { exact: true }).selectOption(fixture.secondClassId);
  await page.getByRole('button', { name: 'Apply class', exact: true }).click();
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue(fixture.secondClassId);
  await responsiveState(page, 'Second campus export selection');
  const secondDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV', exact: true }).press('Enter');
  const secondFile = await secondDownload;
  expect(await secondFile.failure()).toBeNull();
  expect(csvRows(await readFile((await secondFile.path())!, 'utf8'))).toEqual([headers.roster]);
  await page.goBack();
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue(fixture.classId);
  for (const kind of ['Roster', 'Gradebook', 'Results']) for (const format of ['CSV', 'XLSX']) {
    await page.getByRole('radio', { name: kind, exact: true }).check();
    if (kind === 'Results') {
      await page.getByLabel('Academic period', { exact: true }).selectOption(fixture.academicPeriodId);
      await expect(page.getByLabel('Academic period', { exact: true }).locator('option')).toHaveCount(2);
    }
    await page.getByRole('radio', { name: format, exact: true }).check();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: `Download ${format}`, exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`^lms-${kind.toLowerCase()}-[a-f0-9-]+\\.${format.toLowerCase()}$`));
    expect(await file.failure()).toBeNull();
    await expect(page.getByRole('status')).toContainText('Download prepared. Your browser will handle saving the file.');
  }
  expect(posts).toBe(7);
  const bodies: string[] = []; let dropped = false;
  await page.route(/\/admin\/data\/export(?:\?.*)?$/, async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const result = await route.fetch(); expect(result.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Download XLSX', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry download', exact: true })).toBeVisible();
  await expect(page.getByLabel('Class', { exact: true })).toBeDisabled();
  await responsiveState(page, 'Unknown export outcome');
  const retriedDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Retry download', exact: true }).click();
  expect(await (await retriedDownload).failure()).toBeNull();
  expect(bodies).toHaveLength(2);
  const normalize = (body: string) => body.replace(/----WebKitFormBoundary[A-Za-z0-9]+/g, 'BOUNDARY');
  expect(normalize(bodies[1]!)).toBe(normalize(bodies[0]!));
  bodies.length = 0;
  await page.unroute(/\/admin\/data\/export(?:\?.*)?$/);
  await expect(page.getByRole('status')).toContainText('Download prepared. Your browser will handle saving the file.');
  await page.getByRole('button', { name: 'Download XLSX', exact: true }).focus();
  await expect(page.getByRole('button', { name: 'Download XLSX', exact: true })).toBeFocused();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await inventoryGate(page, 'Export at 200 percent text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'Back to class', exact: true }).click();
  await expect(page).toHaveURL(`/admin/classes/${fixture.classId}`);
  await responsiveState(page, 'Class return context');
  await page.goBack();
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue(fixture.classId);
  await page.getByRole('link', { name: 'Back to Data', exact: true }).click();
  await expect(page).toHaveURL('/admin/data');
  await responsiveState(page, 'Data return context');
  await page.getByRole('link', { name: 'Export data', exact: true }).click();
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue('');

  const rowsFixture = await runtime.prepareAdminExportRows();
  for (const [index, count] of [0, 1, 3].entries()) {
    const classId = rowsFixture.rowClassIds[index]!;
    await page.goto(`/admin/data/export?classId=${classId}&kind=results`);
    await page.getByLabel('Academic period', { exact: true }).selectOption(rowsFixture.academicPeriodId);
    await page.getByText('About this download', { exact: true }).click();
    if (!count) await expect(page.getByText('For an empty selection:', { exact: false })).toBeVisible();
    if (count === 3) await expect(page.getByLabel('Class', { exact: true }).locator('option:checked')).toContainText(rowsFixture.longTitle);
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV', exact: true }).press('Enter');
    const file = await event;
    expect(await file.failure()).toBeNull();
    const rows = csvRows(await readFile((await file.path())!, 'utf8'));
    expect(rows[0]).toEqual(headers.results);
    expect(rows).toHaveLength(count + 1);
    const violations: string[] = [];
    for (const row of rows.slice(1)) {
      if (row[headers.results.indexOf('feedback')] !== rowsFixture.feedback) violations.push('Released feedback changed');
      if (count === 3 && row[headers.results.indexOf('className')] !== rowsFixture.longTitle) violations.push('Long class title changed');
    }
    expect(violations).toEqual([]);
    await responsiveState(page, `Export ${count} rows with released feedback`);
  }

  await page.getByRole('link', { name: 'Back to class', exact: true }).click();
  await expect(page.getByRole('heading', { name: rowsFixture.longTitle, exact: true })).toBeVisible();
  await responsiveState(page, 'Long class title return context');

  await runtime.adminControl('rosterOnlyAdminExports');
  await page.goto(`/admin/data/export?classId=${fixture.classId}&kind=results`);
  await expect(page.getByRole('radio', { name: 'Roster', exact: true })).toBeChecked();
  await expect(page.getByRole('group', { name: 'Export kind', exact: true }).getByRole('radio')).toHaveCount(1);
  await expect(page.getByRole('radio', { name: 'Gradebook', exact: true })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Results', exact: true })).toHaveCount(0);
  const allowed = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV', exact: true }).press('Enter');
  expect(await (await allowed).failure()).toBeNull();
  await responsiveState(page, 'Exact roster grant');
  const eventsBeforeRefusal = (await runtime.exportEvidence()).events.length;
  const refusedFiles: string[] = [];
  const onDownload = (file: { suggestedFilename(): string }) => { refusedFiles.push(file.suggestedFilename()); };
  page.on('download', onDownload);
  for (const kind of ['gradebook', 'results'] as const) {
    // A retained request is untrusted input; the real page action must recheck its exact operation.
    await page.evaluate(request => sessionStorage.setItem('lms:pending-export', JSON.stringify(request)), {
      kind, input: { requestId: randomUUID(), classId: fixture.classId, format: 'CSV', ...(kind === 'results' ? { academicPeriodId: fixture.academicPeriodId } : {}) },
    });
    await page.reload();
    await page.getByRole('button', { name: 'Retry download', exact: true }).press('Enter');
    // Next's route announcer is also role=alert, so target the refusal text itself.
    await expect(page.getByText('Your account no longer has access to this export.', { exact: true })).toBeVisible();
    await responsiveState(page, `Exact grant ${kind} action refusal`);
    expect((await runtime.exportEvidence()).events).toHaveLength(eventsBeforeRefusal);
    await page.evaluate(() => sessionStorage.removeItem('lms:pending-export'));
  }
  page.off('download', onDownload);
  expect(refusedFiles).toEqual([]);
  await page.goto(`/admin/data/export?classId=${'z'.repeat(24)}`);
  await expect(page.getByText('This class or academic period is no longer available. Review your selection.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
  await responsiveState(page, 'Missing export class');
  await runtime.session(context, 'student');
  await page.goto('/admin/data/export');
  await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
  await inventoryGate(page, 'Student export refusal');
  await runtime.session(context, actor);
  await runtime.adminControl('restrictAdmin');
  await page.goto('/admin/data/export');
  await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
  await inventoryGate(page, 'Missing export grant');
});
