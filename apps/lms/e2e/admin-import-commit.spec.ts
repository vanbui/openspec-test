import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';
import { adminImportJob } from './fixtures/admin-imports';

// Synthetic CSV still stays out of traces, screenshots and video.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.setTimeout(900_000);
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} explicitly confirms real imports and reviews safe created results`, async ({ page, context, request }, testInfo) => {
  const fixture = await runtime.prepareAdminEnrolments();
  await runtime.session(context, actor);
  // Exactly 50 runs once per persona/theme, only on desktop. inventoryGate covers
  // all four widths in this same journey; mobile retains the small Student job.
  const studentCount = testInfo.project.name === 'desktop' ? 50 : 1;
  for (const kind of ['STUDENTS', 'FAMILIES', 'CLASSES'] as const) {
    const before = await runtime.importDomainCounts();
    await page.goto('/admin/data/import');
    await page.getByRole('radio', { name: kind === 'STUDENTS' ? 'Students' : kind === 'FAMILIES' ? 'Families' : 'Classes', exact: true }).check();
    await page.getByLabel('CSV file', { exact: true }).setInputFiles(adminImportJob(kind, fixture, studentCount));
    await page.getByRole('button', { name: 'Preview import', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/data\/import\/[a-z0-9]{24}$/);
    const previewId = new URL(page.url()).pathname.split('/').at(-1)!;
    const other = actor === 'adminOne' ? 'adminTwo' : 'adminOne';
    const ownerHeaders = { authorization: `Bearer ${runtime.credentials[actor]}` };
    const foreignHeaders = { authorization: `Bearer ${runtime.credentials[other]}` };
    // Refuse a foreign READY preview, before committed-preview hiding could mask ownership.
    expect((await request.get(`${realApi}/api/v1/lms/admin/imports/${previewId}`, { headers: foreignHeaders })).status()).toBe(404);
    const owned = await request.get(`${realApi}/api/v1/lms/admin/imports/${previewId}`, { headers: ownerHeaders });
    expect(owned.status()).toBe(200);
    const { data: preview } = await owned.json() as { data: { updatedAt: string; digest: string; counts: { creates: number } } };
    expect(preview.counts.creates).toBe(kind === 'STUDENTS' ? studentCount : kind === 'FAMILIES' ? 2 : 1);
    expect((await request.post(`${realApi}/api/v1/lms/admin/imports/${previewId}/commit`, {
      headers: foreignHeaders, data: { data: { requestId: randomUUID(), expectedUpdatedAt: preview.updatedAt, digest: preview.digest } },
    })).status()).toBe(404);
    expect(await runtime.importDomainCounts()).toEqual(before);
    const commit = page.getByRole('button', { name: 'Commit import', exact: true });
    await commit.click();
    const dialog = page.getByRole('alertdialog', { name: 'Commit import', exact: true });
    await expect(dialog).toBeVisible();
    expect(await runtime.importDomainCounts()).toEqual(before);
    await dialog.getByRole('button', { name: 'Keep preview only' }).click();
    await expect(commit).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    const creates = kind === 'FAMILIES' ? 3 : kind === 'STUDENTS' ? studentCount : 1;
    const create = dialog.getByRole('button', { name: `Create ${creates} records`, exact: true });
    if (kind === 'FAMILIES') {
      const consent = dialog.getByLabel("I have evidence of the family's consent choices and privacy notice acknowledgement.", { exact: true });
      await expect(consent).not.toBeChecked(); await expect(create).toBeDisabled();
      await consent.check();
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await inventoryGate(page, `${kind} commit confirmation`);
    // Lose only the action response after the real backend accepted the Students commit.
    // Recovery must work from Import CSV because the committed preview read now returns 404.
    let responseLost = false;
    if (kind === 'STUDENTS') await page.route('**/admin/data/import/**', async route => {
      if (responseLost || route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.continue();
      responseLost = true;
      await route.fetch();
      await route.abort('failed');
    });
    await create.click();
    if (kind === 'STUDENTS') {
      await expect(dialog.getByRole('alert')).toContainText("We couldn't confirm whether records were created.");
      const committed = await runtime.importDomainCounts();
      expect(committed['imports:pending-unprovisioned-applicants']! - before['imports:pending-unprovisioned-applicants']!).toBe(studentCount);
      expect(committed['imports:committed:enrolment']! - before['imports:committed:enrolment']!).toBe(studentCount);
      expect(committed['imports:committed:import-preview']! - before['imports:committed:import-preview']!).toBe(1);
      await inventoryGate(page, 'Unknown import commit outcome');
      await page.unroute('**/admin/data/import/**');
      await page.goto('/admin/data/import');
      const recovery = page.getByRole('region', { name: 'Import commit recovery', exact: true });
      await expect(recovery.getByRole('alert')).toContainText("We couldn't confirm whether records were created.");
      await recovery.getByRole('button', { name: 'Retry import commit', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Import complete', exact: true })).toBeVisible();
      expect(await runtime.importDomainCounts()).toEqual(committed);
    }
    const result = page.getByRole('region', { name: 'Import result', exact: true });
    await expect(result.getByRole('heading', { name: 'Import complete', exact: true })).toBeVisible();
    await expect(result.getByRole('status')).toHaveText(`${creates} records created.`);
    await expect(page.getByRole('button', { name: 'Commit import', exact: true })).toHaveCount(0);
    await expect(result.getByRole('link', { name: kind === 'CLASSES' ? 'Review classes' : 'Review pending enrolments', exact: true })).toBeVisible();
    const after = await runtime.importDomainCounts();
    const applicants = kind === 'FAMILIES' ? 2 : kind === 'STUDENTS' ? studentCount : 0;
    expect(after['api::lms-enrolment.lms-enrolment']! - before['api::lms-enrolment.lms-enrolment']!).toBe(applicants);
    expect(after['imports:pending-unprovisioned-applicants']! - before['imports:pending-unprovisioned-applicants']!).toBe(applicants);
    expect(after['imports:family-without-child-email']! - before['imports:family-without-child-email']!).toBe(kind === 'FAMILIES' ? 2 : 0);
    for (const [target, count] of [['enrolment', applicants], ['class', kind === 'CLASSES' ? 1 : 0], ['import-preview', 1]] as const)
      expect(after[`imports:committed:${target}`]! - before[`imports:committed:${target}`]!).toBe(count);
    expect(after['api::lms-family-enrolment.lms-family-enrolment']! - before['api::lms-family-enrolment.lms-family-enrolment']!).toBe(kind === 'FAMILIES' ? 1 : 0);
    expect(after['api::lms-class.lms-class']! - before['api::lms-class.lms-class']!).toBe(kind === 'CLASSES' ? 1 : 0);
    for (const key of ['api::idambox-user.idambox-user', 'api::role.role', 'api::idambox-user.idambox-user:roles', 'api::lms-class.lms-class:students', 'api::lms-guardian-link.lms-guardian-link', 'api::lms-learner-consent.lms-learner-consent', 'api::lms-learner-profile.lms-learner-profile']) expect(after[key]).toBe(before[key]);
    expect(after['api::lms-class.lms-class:tutors']! - before['api::lms-class.lms-class:tutors']!).toBe(kind === 'CLASSES' ? 1 : 0);
    await inventoryGate(page, `${kind} import complete`);
    if (kind === 'FAMILIES') {
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await inventoryGate(page, 'Family import complete at 200 percent text');
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    }
    expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
    // The integrated read hides committed private previews; the existing document gate keeps a real 404.
    expect((await request.get(`${realApi}/api/v1/lms/admin/imports/${previewId}`, { headers: { authorization: `Bearer ${runtime.credentials[other]}` } })).status()).toBe(404);
  }
  // Exact-operation removal leaves owned preview reads admitted while hiding commit on a fresh document.
  await page.goto('/admin/data/import');
  await page.getByRole('radio', { name: 'Students', exact: true }).check();
  await page.getByLabel('CSV file', { exact: true }).setInputFiles(adminImportJob('STUDENTS', fixture));
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/data\/import\/[a-z0-9]{24}$/);
  await runtime.adminControl('readOnlyAdminImports');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Review import', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Commit import', exact: true })).toHaveCount(0);
});
