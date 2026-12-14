import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seed } from './fixtures';
import { signIn, useStudentFixture } from './student-fixtures';

// Phase 13 SC1 and SC3 on the isolated journey stand-in (Student). The Tutor side (To mark, tile filter, class
// context) is in tutor-marking.spec.ts, which owns the marking fixture.
useStudentFixture();

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}
async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)).toEqual([]);
}

// Phase 18 (NAV-03, LUAT-031) replaced the one shared Next up list with sections that never crowd each other out.
test('SC1: the Student dashboard leads with this week’s work and results, above the classes', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  await expect(page.getByRole('region', { name: 'Due this week' })).toBeVisible();
  for (const list of await page.getByRole('main').getByRole('list', { name: /^(Due this week|Came back|News)$/ }).all()) {
    for (const item of await list.getByRole('listitem').all()) {
      await expect(item.getByRole('link')).toHaveCount(1);
      await expect(item.locator('[data-slot="badge"]').first()).toBeVisible();
    }
  }
  const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(headings.indexOf('Due this week')).toBeLessThan(headings.indexOf('Your classes'));
  expect(headings.indexOf('Came back')).toBeLessThan(headings.indexOf('Your classes'));
  await noOverflow(page);
  await axeClean(page);
});

test('SC3: homework, online tests and class modules share the list pattern with no empty fields', async ({ page }) => {
  await signIn(page, 'student-one', '/homework');
  const homework = page.getByRole('list', { name: 'Writing homework' }).getByRole('listitem').first();
  await expect(homework).toContainText('Writing homework');
  await expect(homework.locator('[data-slot="badge"]').first()).toBeVisible();
  await expect(homework.getByRole('link')).toHaveCount(1);
  await noOverflow(page); await axeClean(page);

  await page.goto('/tests');
  const tests = page.getByRole('list', { name: 'Assigned tests' }).getByRole('listitem');
  await expect(tests.first()).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('Not provided');
  await expect(page.getByRole('main')).not.toContainText(/\d+ seconds/);
  await expect(tests.first().locator('[data-slot="badge"]').first()).toBeVisible();
  await noOverflow(page); await axeClean(page);

  await page.goto(`/classes/${seed.classA}`);
  const moduleItems = page.getByRole('list', { name: /: items$/ }).first().getByRole('listitem');
  await expect(moduleItems.first()).toBeVisible();
  for (const item of await moduleItems.all()) await expect(item.locator('[data-slot="work-item"]')).toHaveAttribute('data-kind', /.+/);
  await expect(page.getByRole('main')).not.toContainText('Not provided');
  await noOverflow(page); await axeClean(page);
});

// Phase evidence only: runs when LMS_PHASE_SCREENSHOT_DIR names an absolute evidence directory.
test('screenshots: Phase 13 dashboard, lists and progress', async ({ page }, info) => {
  const directory = process.env.LMS_PHASE_SCREENSHOT_DIR;
  test.skip(!directory, 'Set LMS_PHASE_SCREENSHOT_DIR to capture phase evidence.');
  const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
  await signIn(page, 'student-one', '/dashboard');
  for (const [name, path] of [['dashboard', '/dashboard'], ['homework', '/homework'], ['tests', '/tests'], ['class', `/classes/${seed.classA}`], ['progress', '/progress']] as const) {
    await page.goto(path);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__student-${name}.png`, fullPage: true, animations: 'disabled' });
  }
});
