import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';
import { adminImportJob } from './fixtures/admin-imports';

// CSV contents stay out of traces, screenshots and video.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
// Next's route announcer is also role="alert" after client navigation; read only the upload form's own message.
const uploadAlert = (page: Page) => page.locator('form', { has: page.getByLabel('CSV file', { exact: true }) }).getByRole('alert');
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.setTimeout(900_000);
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} reviews Data and templates, validates upload and retries the same real request`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminEnrolments();
  const before = await runtime.importDomainCounts();
  await runtime.session(context, actor);
  await page.goto('/admin/data');
  await expect(page.getByRole('heading', { name: 'Data', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Import CSV', exact: true })).toHaveAttribute('href', '/admin/data/import');
  await expect(page.getByRole('link', { name: 'Export data', exact: true })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Export data', exact: true })).toHaveAttribute('href', '/admin/data/export');
  await inventoryGate(page, 'Data hub');
  await page.getByRole('link', { name: 'Import CSV', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import CSV', exact: true })).toBeVisible();
  for (const label of ['Students', 'families', 'classes']) {
    const template = page.getByRole('link', { name: `Download ${label} template`, exact: true });
    await expect(template).toHaveAttribute('download', `${label.toLowerCase()}-template.csv`);
    await expect(template).toHaveAttribute('href', /^data:text\/csv;charset=utf-8,/);
  }
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await inventoryGate(page, 'Import upload instructions');
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(uploadAlert(page)).toHaveText('Choose an import kind and a CSV file to review.');
  await page.getByRole('radio', { name: 'Students', exact: true }).check();
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(uploadAlert(page)).toHaveText('Choose a CSV file.');
  const file = page.getByLabel('CSV file', { exact: true });
  await file.setInputFiles({ name: 'too-large.csv', mimeType: 'text/csv', buffer: Buffer.alloc(2 * 1024 * 1024 + 1, 65) });
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(uploadAlert(page)).toHaveText('The file is too large. Choose a CSV file up to 2 MiB.');
  await inventoryGate(page, 'Import file bound');
  await page.getByRole('button', { name: 'Remove selected file', exact: true }).click();
  const csv = `studentKey,firstName,lastName,email,campusId\r\nslice,Upload,Review,upload.${actor}@example.test,${fixture.secondCampusId}\r\n`;
  await file.setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  let dropped = false; const bodies: string[] = [];
  await page.route('**/admin/data/import', async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry this upload', exact: true })).toBeVisible();
  await expect(file).toBeDisabled();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await inventoryGate(page, 'Unknown upload outcome');
  await page.getByRole('button', { name: 'Retry this upload', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/data\/import\/[a-z0-9]{24}$/);
  expect(bodies).toHaveLength(2);
  // Browser multipart boundaries may change; compare the action's file, kind and request identity parts.
  const parts = (body: string) => body.replace(/----WebKitFormBoundary[A-Za-z0-9]+/g, 'BOUNDARY');
  const digest = (body: string) => createHash('sha256').update(parts(body)).digest('hex');
  expect(digest(bodies[1]!)).toBe(digest(bodies[0]!));
  bodies.length = 0;
  const previewId = new URL(page.url()).pathname.split('/').at(-1)!;
  const base = `${realApi}/api/v1/lms/admin/imports/${previewId}`;
  const own = await request.get(base, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } });
  expect(own.status()).toBe(200);
  expect((await own.json()).data.rows[0].values.campusId).toBe(fixture.secondCampusId);
  const other = actor === 'adminOne' ? 'adminTwo' : 'adminOne';
  expect((await request.get(base, { headers: { authorization: `Bearer ${runtime.credentials[other]}` } })).status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Review import', exact: true })).toBeVisible();
  const review = page.getByRole('region', { name: 'Import preview', exact: true });
  await expect(review.getByText('1 rows · 1 records to create · 0 errors')).toBeVisible();
  await expect(review.getByRole('region', { name: 'Preview rows' })).toContainText(fixture.secondCampusId);
  await expect(review.getByRole('button', { name: 'Commit import', exact: true })).toBeVisible();
  await inventoryGate(page, 'Owned import preview');
  const table = review.getByRole('region', { name: 'Preview rows' });
  await table.focus(); await expect(table).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await inventoryGate(page, 'Preview at 200 percent text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await runtime.session(context, other);
  const foreignDocument = await page.goto(`/admin/data/import/${previewId}`);
  expect(foreignDocument?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Preview unavailable', exact: true })).toBeVisible();
  await expect(page.getByText('upload.' + actor + '@example.test', { exact: true })).toHaveCount(0);
  await inventoryGate(page, 'Foreign preview unavailable');
  const missingDocument = await page.goto(`/admin/data/import/${'z'.repeat(24)}`);
  expect(missingDocument?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Preview unavailable', exact: true })).toBeVisible();
  await inventoryGate(page, 'Missing preview unavailable');
  await runtime.session(context, actor);
  await page.unroute('**/admin/data/import');
  await page.goto('/admin/data/import');
  await file.focus(); await expect(file).toBeFocused();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await inventoryGate(page, 'Import at 200 percent text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
  // Both remaining template jobs reuse this backend and persona; no extra long pagination journey.
  for (const kind of ['FAMILIES', 'CLASSES'] as const) {
    await page.goto('/admin/data/import');
    await page.getByRole('radio', { name: kind === 'FAMILIES' ? 'Families' : 'Classes', exact: true }).check();
    await file.setInputFiles(adminImportJob(kind, fixture));
    await page.getByRole('button', { name: 'Preview import', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/data\/import\/[a-z0-9]{24}$/);
    const job = page.getByRole('region', { name: 'Import preview', exact: true });
    await expect(job.getByRole('heading', { name: `${kind === 'FAMILIES' ? 'Families' : 'Classes'} · Ready`, exact: true })).toBeVisible();
    const rows = kind === 'FAMILIES' ? 2 : 1;
    await expect(job.getByText(`${rows} rows · ${rows} records to create · 0 errors`)).toBeVisible();
    const values = job.getByRole('region', { name: 'Preview rows' });
    await expect(values.getByText(fixture.secondCampusId, { exact: true })).toHaveCount(rows);
    if (kind === 'FAMILIES') {
      await expect(values.getByRole('row')).toHaveCount(3);
      for (const n of [1, 2]) {
        const row = page.locator(`#preview-row-${n}`);
        await expect(row.getByText('group-one', { exact: true })).toBeVisible();
        // The child key is the row key cell and also one of the listed values.
        await expect(row.getByRole('cell', { name: `child-${n}`, exact: true })).toBeVisible();
        await expect(row.getByRole('definition').filter({ hasText: new RegExp(`^child-${n}$`) })).toHaveCount(1);
        await expect(row.getByText('true', { exact: true })).toHaveCount(2);
        await expect(row.getByText('false', { exact: true })).toHaveCount(1);
      }
      await expect(job.getByText('Children in rows 1, 2 have no own email in this preview. They cannot be approved yet.')).toBeVisible();
    } else {
      await expect(values.getByText(fixture.tutorId, { exact: true })).toBeVisible();
      await expect(values.getByText('Synthetic description, with a quoted newline.\nSecond line remains visible.', { exact: true })).toBeVisible();
    }
    await expect(job.getByRole('button', { name: 'Commit import', exact: true })).toBeVisible();
    await inventoryGate(page, `${kind} real template preview`);
    expect(await runtime.importDomainCounts()).toEqual(before);
  }
  // The real TTL elapses on a disposable backend clock; no stored preview state is patched.
  await page.goto(`/admin/data/import/${previewId}`);
  await expect(review.getByRole('heading', { name: 'Review import', exact: true })).toBeVisible();
  await runtime.importPreviewClock(true);
  try {
    expect((await request.get(base, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } })).status()).toBe(404);
    expect((await page.goto(`/admin/data/import/${previewId}`))?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Preview unavailable', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Import preview', exact: true })).toHaveCount(0);
    await inventoryGate(page, 'Expired preview unavailable');
  } finally { await runtime.importPreviewClock(false); }
  // Retain the Function and owner GET while removing precisely the POST grant.
  await runtime.adminControl('readOnlyAdminImports');
  expect((await request.get(base, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } })).status()).toBe(200);
  const refused = await request.post(`${realApi}/api/v1/lms/admin/imports/preview`, {
    headers: { authorization: `Bearer ${runtime.credentials[actor]}` },
    multipart: { data: JSON.stringify({ requestId: '11111111-1111-4111-8111-111111111111', kind: 'STUDENTS' }),
      file: { name: 'refused.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) } },
  });
  expect(refused.status()).toBe(403);
  await page.goto('/admin/data/import');
  await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preview import', exact: true })).toHaveCount(0);
  // The following existing gate covers the same refused upload UI at every width.
  await runtime.adminControl('restrictAdmin');
  for (const route of ['/admin/data', '/admin/data/import', `/admin/data/import/${previewId}`]) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preview import', exact: true })).toHaveCount(0);
    await inventoryGate(page, `Restricted Data ${route}`);
  }
  expect((await request.get(base, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } })).status()).toBe(403);
  expect(await runtime.importDomainCounts()).toEqual(before);
  await runtime.session(context, 'student');
  for (const route of ['/admin/data', '/admin/data/import', `/admin/data/import/${previewId}`]) {
    await page.goto(route); await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await inventoryGate(page, `Student Data refusal ${route}`);
  }
});

// Page presentation slice: real owner reads and later-page diagnostics; no commit or domain writes.
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} can inspect every row of 50 and 500 row previews`, async ({ page, context }) => {
  const fixture = await runtime.prepareAdminEnrolments();
  const before = await runtime.importDomainCounts();
  await runtime.session(context, actor);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const total of [50, 500]) {
    const header = 'studentKey,firstName,lastName,email,campusId';
    const rows = Array.from({ length: total }, (_, index) => {
      const n = index + 1;
      return `page-${n},Synthetic,${'L'.repeat(120)},page.${actor}.${total}.${n}@example.test,${total === 500 && n === 450 ? 'z'.repeat(24) : fixture.secondCampusId}`;
    });
    await page.goto('/admin/data/import');
    await page.getByRole('radio', { name: 'Students', exact: true }).check();
    await page.getByLabel('CSV file', { exact: true }).setInputFiles({ name: 'preview-pages.csv', mimeType: 'text/csv', buffer: Buffer.from([header, ...rows].join('\r\n') + '\r\n') });
    await page.getByRole('button', { name: 'Preview import', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/data\/import\/[a-z0-9]{24}$/);
    const preview = page.getByRole('region', { name: 'Import preview', exact: true });
    const errors = total === 500 ? 1 : 0;
    await expect(preview.getByText(`${total} rows · ${total - errors} records to create · ${errors} errors`)).toBeVisible();
    await expect(preview.getByText('1–25 of ' + total + ' rows', { exact: true })).toBeVisible();
    if (errors) {
      await expect(preview.getByRole('alert')).toHaveText('This import has 1 errors. Fix the CSV and create a new preview.');
      await expect(preview.getByText('No errors on this page. The total above covers the whole file.')).toBeVisible();
    }
    await inventoryGate(page, `${total} row preview first page`);
    // A native GET changes only pageSize and resets to the first page, without personal query values.
    await page.getByLabel('Rows per page', { exact: true }).selectOption('50');
    await page.getByRole('button', { name: 'Apply page size' }).click();
    await expect(preview.getByText('1–50 of ' + total + ' rows', { exact: true })).toBeVisible();
    for (let position = 1; position <= Math.ceil(total / 50); position++) {
      const table = preview.getByRole('region', { name: 'Preview rows' });
      await expect(table.getByRole('row')).toHaveCount(51);
      await expect(table.getByRole('rowheader', { name: String((position - 1) * 50 + 1), exact: true })).toBeVisible();
      await expect(table.getByRole('rowheader', { name: String(position * 50), exact: true })).toBeVisible();
      const url = new URL(page.url());
      expect([...url.searchParams.keys()].every(key => ['page', 'pageSize'].includes(key))).toBe(true);
      if (position === 9 && total === 500) {
        await expect(preview.getByRole('link', { name: /Row 450:/ })).toBeVisible();
        await expect(page.locator('#preview-row-450')).toContainText('Needs correction');
        await inventoryGate(page, 'Later-page column diagnostics');
      }
      if (position * 50 < total) await preview.getByRole('link', { name: 'Next page', exact: true }).click();
    }
    if (total === 500) {
      const lastUrl = page.url();
      await page.goBack();
      const back = new URL(page.url());
      expect(back.searchParams.get('page')).toBe('9');
      expect(back.searchParams.get('pageSize')).toBe('50');
      await expect(page.getByLabel('Rows per page', { exact: true })).toHaveValue('50');
      await expect(preview.getByText('401–450 of 500 rows', { exact: true })).toBeVisible();
      await expect(preview.getByRole('link', { name: /Row 450:/ })).toBeVisible();
      await page.goForward();
      await expect(page).toHaveURL(lastUrl);
      await expect(preview.getByText('451–500 of 500 rows', { exact: true })).toBeVisible();
    }
    await expect(preview.getByRole('link', { name: 'Next page', exact: true })).toHaveCount(0);
    await inventoryGate(page, `${total} row preview last page`);
    if (total > 50) await preview.getByRole('link', { name: 'First page', exact: true }).click();
    // 100-row pages also read the server, with a clean page one retaining the global error.
    await page.getByLabel('Rows per page', { exact: true }).selectOption('100');
    await page.getByRole('button', { name: 'Apply page size' }).click();
    await expect(preview.getByText(`1–${Math.min(total, 100)} of ${total} rows`, { exact: true })).toBeVisible();
    await inventoryGate(page, `${total} row preview 100 per page`);
    const hundredUrl = new URL(page.url());
    await page.goBack();
    const backUrl = new URL(page.url());
    expect(backUrl.pathname).toBe(hundredUrl.pathname);
    expect(backUrl.searchParams.get('pageSize')).toBe('50');
    expect(backUrl.searchParams.get('page') ?? '1').toBe('1');
    await expect(page.getByLabel('Rows per page', { exact: true })).toHaveValue('50');
    await expect(preview.getByText(`1–50 of ${total} rows`, { exact: true })).toBeVisible();
    expect(await runtime.importDomainCounts()).toEqual(before);
  }
});
