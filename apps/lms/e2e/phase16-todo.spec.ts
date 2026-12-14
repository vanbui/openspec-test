import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { inventoryGate } from './inventory-gate';
import { homeworkA, onlineTestState, signIn, useStudentFixture, writingState } from './student-fixtures';

// Phase 16 plan 08 (STU-18, STU-19, STU-25; R3, R4) on the isolated journey stand-in.
useStudentFixture();

test('To do groups complete own work with its verified class, canonical homework links and the shared test state', async ({ page }) => {
  await signIn(page, 'student-one', '/todo');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'To do', exact: true, level: 1 })).toBeVisible();
  await expect(main.getByText(/^\d+ items? to do$/)).toBeVisible();
  for (const title of ['Overdue', 'This week', 'Later']) await expect(main.getByRole('heading', { name: new RegExp(`^${title} \\(\\d+\\)$`), level: 2 })).toBeVisible();
  const homework = main.getByRole('article').filter({ hasText: 'First own homework' });
  await expect(homework).toContainText('Writing homework');
  await expect(homework.getByRole('link')).toHaveAttribute('href', `/homework/${homeworkA}`);
  const test = main.getByRole('article').filter({ hasText: 'Own assigned test' });
  await expect(test).toContainText('Not started');
  await expect(main).not.toContainText('Missed');
  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations).toEqual([]);
  await inventoryGate(page, 'todo populated');
});

test('To do never claims all caught up when a source failed, and shows the quiet empty state only when complete', async ({ page }) => {
  onlineTestState.scenario = 'failure';
  await signIn(page, 'student-one', '/todo');
  const main = page.getByRole('main');
  await expect(main).toContainText("Some of your work couldn't be loaded. Please try again.");
  await expect(main.getByRole('link', { name: 'Retry to do', exact: true })).toBeVisible();
  await expect(main).not.toContainText("You're all caught up");
  await expect(main.getByText(/items? to do$/)).toHaveCount(0);
  await inventoryGate(page, 'todo incomplete');
  onlineTestState.scenario = 'empty'; writingState.scenario = 'empty';
  await page.reload();
  await expect(main.getByRole('heading', { name: "You're all caught up", exact: true })).toBeVisible();
  await inventoryGate(page, 'todo empty');
});

test('a submitted test leaves To do and shows its result destination on the tests list', async ({ page }) => {
  onlineTestState.scenario = 'submitted';
  await signIn(page, 'student-one', '/todo');
  await expect(page.getByRole('main')).not.toContainText('Own assigned test');
  await page.goto('/tests');
  const row = page.getByRole('main').getByRole('article').filter({ hasText: 'Own assigned test' });
  await expect(row).toContainText('Submitted');
  await expect(row.getByRole('link', { name: /View result/ })).toHaveAttribute('href', /\/result$/);
});

test('the dashboard Due this week links to the complete To do', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  await expect(page.getByRole('main').getByRole('link', { name: 'View all to do', exact: true })).toHaveAttribute('href', '/todo');
});
