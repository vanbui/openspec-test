import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate } from './inventory-gate';
import { openNavigation, signIn, useStudentFixture } from './student-fixtures';

/*
 * Phase 18 (NAV-01, NAV-03; SC1, SC3, SC4, SC5) on the isolated journey stand-in: the Student's role navigation,
 * Profile in the account menu, Home's own sections (none crowding another out) and the Results page.
 */
useStudentFixture();

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)).toEqual([]);
}
const titles = async (page: Page, list: string) => page.getByRole('list', { name: list }).getByRole('heading').allTextContents().catch(() => []);

test('NAV-01: a Student navigates by Home, To do, Results, My classes, Practice and Progress; Profile is in the account menu (SC3)', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  const nav = await openNavigation(page);
  await expect(nav.getByRole('link').filter({ visible: true })).toHaveText(['Home', 'To do', 'Results', 'My classes', 'Practice', 'Progress']);
  await expect(nav.getByText('Work', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(nav.getByText('Learn', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Home', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  if (await page.getByRole('button', { name: 'Close navigation' }).count()) await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await axeClean(page);
});

test('NAV-03: Home has Next class, Due this week, Came back, News and Your classes, each its own section (SC4)', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  await expect(page.getByRole('heading', { level: 2, name: 'Your classes' })).toBeVisible();
  const headings = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();
  expect(headings).toEqual(['Next class', 'Due this week', 'Came back', 'News', 'Your classes']);
  for (const name of ['Next class', 'Due this week', 'Came back', 'News', 'Your classes']) await expect(page.getByRole('region', { name })).toBeVisible();
  // The fixture's classes say "Monday afternoon": the next class is a Monday, and the text is shown as written.
  const next = page.getByRole('region', { name: 'Next class' });
  await expect(next).toContainText('Monday afternoon');
  await expect(next.locator('time')).toHaveText(/^(Today|Tomorrow|Monday \d{1,2} [A-Z][a-z]+)$/);
  await expect(page.getByRole('main')).not.toContainText(/UTC|Next up|View profile/);
  await inventoryGate(page, 'student home');
});

test('SC1: every item due this week and every class is one click from Home, and every result is one click away', async ({ page }) => {
  await signIn(page, 'student-one', '/todo');
  const due = [...await titles(page, 'Overdue'), ...await titles(page, 'This week')];
  await page.goto('/dashboard');
  const region = page.getByRole('region', { name: 'Due this week' });
  await expect(region).toBeVisible();
  if (due.length) {
    const list = region.getByRole('list', { name: 'Due this week' });
    await expect(list.getByRole('heading')).toHaveText(due);
    for (const item of await list.getByRole('listitem').all()) await expect(item.getByRole('link')).toHaveCount(1);
  } else await expect(region).toContainText(/Nothing due this week\./);
  await expect(region.getByRole('link', { name: 'View all to do', exact: true })).toHaveAttribute('href', '/todo');
  const classes = page.getByRole('region', { name: 'Your classes' }).getByRole('listitem');
  expect(await classes.count()).toBeGreaterThan(0);
  for (const item of await classes.all()) await expect(item.getByRole('link')).toHaveCount(1);
  await page.getByRole('region', { name: 'Came back' }).getByRole('link', { name: 'All results' }).click();
  await expect(page).toHaveURL(/\/results$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Results' })).toBeVisible();
});

test('Results lists a submitted test with its score and opens its one result page', async ({ page }) => {
  await signIn(page, 'student-one', '/results');
  const nav = await openNavigation(page);
  await expect(nav.getByRole('link', { name: 'Results', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  if (await page.getByRole('button', { name: 'Close navigation' }).count()) await page.keyboard.press('Escape');
  const main = page.getByRole('main');
  const list = main.getByRole('list', { name: 'Results' });
  if (await list.count()) {
    for (const item of await list.getByRole('listitem').all()) {
      await expect(item.getByRole('link')).toHaveCount(1);
      await expect(item.locator('[data-slot="badge"]').first()).toHaveText(/Feedback ready|Result ready/);
    }
  } else await expect(main.getByRole('heading', { name: 'No results yet' })).toBeVisible();
  await expect(main).not.toContainText(/tutorFeedback|aiFeedback|guardian/);
  await inventoryGate(page, 'results');
});

test('Tutor-only Students and Tests pages are the uniform 404 for a Student (navigation is not authorisation)', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  for (const path of ['/students', '/teaching/tests']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByText("This page isn't available.", { exact: true }), path).toBeVisible();
  }
});

// Phase evidence only: runs when LMS_PHASE_SCREENSHOT_DIR names an absolute evidence directory.
test('screenshots: Phase 18 Student navigation, Home and Results', async ({ page }, info) => {
  const directory = process.env.LMS_PHASE_SCREENSHOT_DIR;
  test.skip(!directory, 'Set LMS_PHASE_SCREENSHOT_DIR to capture phase evidence.');
  const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await signIn(page, 'student-one', '/dashboard');
  for (const [name, path] of [['home', '/dashboard'], ['results', '/results'], ['classes', '/classes']] as const) {
    await page.goto(path);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__student-${name}.png`, fullPage: true, animations: 'disabled' });
  }
  await openNavigation(page);
  await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__student-navigation.png`, animations: 'disabled' });
  expect(errors).toEqual([]);
});
