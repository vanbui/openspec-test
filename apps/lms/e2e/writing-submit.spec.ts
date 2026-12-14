import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { homeworkA, signIn, useStudentFixture, writingState } from './student-fixtures';
useStudentFixture();
async function open(page: import('@playwright/test').Page, text = 'Latest confirmed writing.') {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await page.getByLabel('Your writing', { exact: true }).fill(text);
  await page.getByRole('button', { name: 'Submit writing', exact: true }).click();
}
async function confirm(page: import('@playwright/test').Page) {
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).click();
}
test('dirty submit confirms, saves latest text then submits once and reopens read-only', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('alertdialog')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep writing' }).click();
  // The draft saves by itself (STU-10); submitting still saves the latest text again, then submits once.
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect(writingState.writes.map(write => write.method)).toEqual(['PUT']);
  await page.getByRole('button', { name: 'Submit writing', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).dblclick();
  await expect(page.getByRole('status').filter({ hasText: /^Submitted$/ })).toBeVisible();
  expect(writingState.writes.map(write => write.method)).toEqual(['PUT', 'PUT', 'POST']);
  expect(writingState.writes[1].body).toEqual({ data: { submissionText: 'Latest confirmed writing.' } });
  expect(writingState.writes[2].body).toEqual({ data: {} });
  await expect(page.getByLabel('Your writing', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('Latest confirmed writing.');
});
test('failed flush retains text and prevents submit', async ({ page }) => {
  await open(page); writingState.scenario = 'save-failure'; await confirm(page);
  await expect(page.getByRole('button', { name: 'Retry save' })).toBeVisible();
  await expect(page.getByLabel('Your writing', { exact: true })).toHaveValue('Latest confirmed writing.');
  expect(writingState.writes.map(write => write.method)).toEqual(['PUT']);
  await expect(page.getByRole('status').filter({ hasText: /^Submitted$/ })).toHaveCount(0);
});
test('lost submit reconciles acknowledged server text and does not replay', async ({ page }) => {
  await open(page); writingState.scenario = 'lost-submit'; await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: /^Submitted$/ })).toBeVisible();
  expect(writingState.writes.map(write => write.method)).toEqual(['PUT', 'POST']);
});
test('unpersisted submit failure never claims success and retry requires confirmation', async ({ page }) => {
  await open(page); writingState.scenario = 'submit-failure'; await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: 'We could not confirm submission' })).toBeVisible();
  await expect(page.getByLabel('Your writing', { exact: true })).toHaveValue('Latest confirmed writing.');
  writingState.scenario = 'normal';
  await page.getByRole('button', { name: 'Submit writing', exact: true }).click(); await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: /^Submitted$/ })).toBeVisible();
});
for (const scenario of ['save-expired', 'submit-expired'] as const) {
  test(`session expiry during ${scenario} never replays a mutation`, async ({ page }) => {
    await open(page); writingState.scenario = scenario; await confirm(page);
    await expect(page).toHaveURL(/\/sign-in\?reason=session-ended/);
    expect(writingState.writes.map(write => write.method)).toEqual(scenario === 'save-expired' ? ['PUT'] : ['PUT', 'POST']);
  });
}
test('blank submit validates without transport', async ({ page }) => {
  await open(page, '  \n '); await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: 'Write something before you submit.' })).toBeVisible();
  expect(writingState.writes).toHaveLength(0);
});
test('revoked membership cannot submit confirmed writing', async ({ page }) => {
  await open(page); writingState.scenario = 'refused'; await confirm(page);
  await expect(page.getByRole('status').filter({ hasText: 'not available to you' })).toBeVisible();
  expect(writingState.writes).toHaveLength(0);
});
