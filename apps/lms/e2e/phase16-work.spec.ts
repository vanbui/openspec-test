import { expect, test, type Page } from '@playwright/test';
import { inventoryGate } from './inventory-gate';
import { onlineTestA, onlineTestState, seed, signIn, useStudentFixture } from './student-fixtures';

// Phase 16 plan 07 (STU-18, STU-25; R1, R2): one own-state presenter on the tests list and the class modules.
useStudentFixture();

const testRow = (page: Page) => page.getByRole('main').getByRole('article').filter({ hasText: 'Own assigned test' });
/** Rows with no known work start closed below 768px (UI16-07); open them as a reader would. */
async function openModules(page: Page) {
  const closed = page.getByRole('main').locator('[data-slot="secondary-details"]:not([open])');
  await expect(page.getByRole('main').locator('[data-slot="secondary-details"]').first()).toBeAttached();
  await expect(async () => {
    for (let left = await closed.count(); left > 0; left--) await closed.first().locator('summary').click();
    await expect(closed).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}
const moduleRow = (page: Page) => page.getByRole('main').getByRole('article').filter({ hasText: 'Open online test' });

test('a not-started open test shows its own state, separate availability and one Start action, with no write on read', async ({ page }) => {
  await signIn(page, 'student-one', '/tests');
  await expect(testRow(page)).toContainText('Not started');
  await expect(testRow(page)).toContainText('Open');
  await expect(testRow(page).getByRole('link', { name: 'Start test: Own assigned test', exact: true })).toHaveAttribute('href', `/tests/${onlineTestA}`);
  await inventoryGate(page, 'tests own state');
  await page.goto(`/classes/${seed.classA}`);
  await expect(moduleRow(page)).toContainText('Not started');
  await expect(moduleRow(page).getByRole('link', { name: 'Start test: Open online test', exact: true })).toHaveAttribute('href', `/tests/${onlineTestA}`);
  await inventoryGate(page, 'class modules own state');
  expect(onlineTestState.writes).toEqual([]);
  expect(onlineTestState.attempts.size).toBe(0);
});

test('an in-progress test resumes the same attempt from the list and the class page', async ({ page }) => {
  await signIn(page, 'student-one', `/tests/${onlineTestA}`);
  await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  const attempts = onlineTestState.attempts.size;
  await page.goto('/tests');
  await expect(testRow(page)).toContainText('In progress');
  await expect(testRow(page).getByRole('link', { name: 'Resume test: Own assigned test', exact: true })).toHaveAttribute('href', `/tests/${onlineTestA}`);
  await page.goto(`/classes/${seed.classA}`);
  await expect(moduleRow(page)).toContainText('In progress');
  await expect(moduleRow(page).getByRole('link', { name: 'Resume test: Open online test', exact: true })).toBeVisible();
  expect(onlineTestState.attempts.size).toBe(attempts);
});

test('a submitted test shows its stored score and one result destination, never Start', async ({ page }) => {
  onlineTestState.scenario = 'submitted';
  await signIn(page, 'student-one', '/tests');
  await expect(testRow(page)).toContainText('Submitted');
  await expect(testRow(page)).toContainText('0%');
  await expect(testRow(page).getByRole('link')).toHaveCount(1);
  await expect(testRow(page).getByRole('link', { name: 'View result: Own assigned test', exact: true })).toHaveAttribute('href', `/tests/${onlineTestA}/result`);
});

test('a missed test is closed with no Start action anywhere', async ({ page }) => {
  onlineTestState.scenario = 'missed';
  await signIn(page, 'student-one', '/tests');
  await expect(testRow(page)).toContainText('Missed');
  await expect(testRow(page)).toContainText('Closed');
  await expect(testRow(page).getByRole('link')).toHaveCount(0);
  await page.goto(`/classes/${seed.classA}`);
  await openModules(page);
  await expect(moduleRow(page)).toContainText('Missed');
  await expect(moduleRow(page).getByRole('link')).toHaveCount(0);
  await inventoryGate(page, 'class modules missed');
});

test('an unavailable own-state read never guesses a module test action', async ({ page }) => {
  onlineTestState.scenario = 'failure';
  await signIn(page, 'student-one', `/classes/${seed.classA}`);
  await openModules(page);
  await expect(moduleRow(page)).toContainText('Test status unavailable');
  await expect(moduleRow(page).getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('article').filter({ hasText: 'Reading guide' }).getByRole('link')).toHaveCount(1);
});

test('below 768px the first module with work starts open, and the reader’s toggle is kept', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'student-one', `/classes/${seed.classA}`);
  const details = page.getByRole('main').locator('[data-slot="secondary-details"]').first();
  await expect(details).toHaveAttribute('open', '');
  const summary = details.locator('summary');
  await summary.focus(); await page.keyboard.press('Enter');
  await expect(details).not.toHaveAttribute('open', '');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(details).not.toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Space');
  await expect(details).toHaveAttribute('open', '');
});
