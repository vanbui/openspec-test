import { expect, test, type Page } from '@playwright/test';
import { seed } from './fixtures';
import { announcementA, homeworkA, materialA, signIn, useStudentFixture } from './student-fixtures';

/*
 * Phase 14 (UIX-13, UIX-14, UIX-16): the drawer below 1024px, breadcrumbs on detail routes, one title link per class
 * card, and the compact PDF toolbar. The full-inventory axe, overflow and target gate is inventory-gate.ts.
 */
useStudentFixture();
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

test('SC1: below 1024px the sidebar gives way to the Menu drawer; from 1024px the sidebar is shown', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await signIn(page, 'student-one', '/dashboard');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Menu', exact: true });
  await expect(drawer.getByRole('link', { name: 'To do', exact: true })).toBeVisible();
  await drawer.getByRole('link', { name: 'My classes', exact: true }).click();
  await expect(page).toHaveURL(/\/classes$/);
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'My classes' })).toBeFocused();
  for (const [width, menu] of [[375, true], [768, true], [1023, true], [1024, false], [1440, false]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toHaveCount(menu ? 1 : 0);
    await expect(page.getByRole('complementary', { name: 'IdamBox LMS navigation' })).toBeVisible({ visible: !menu });
    await noOverflow(page);
  }
});

test('SC1: detail routes show a breadcrumb above the title', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  for (const [path, trail] of [
    [`/classes/${seed.classA}`, ['My classes']],
    [`/homework/${homeworkA}`, ['Homework']],
    [`/materials/${materialA}?classId=${seed.classA}`, ['My classes', seed.names[seed.classA]]],
    // Phase 16 (16-13): an announcement's trail starts at All announcements.
    [`/announcements/${announcementA}?classId=${seed.classA}`, ['Announcements', seed.names[seed.classA]]],
    ['/progress/mastery', ['Progress']],
  ] as const) {
    await page.goto(path);
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumbs.getByRole('link')).toHaveText([...trail]);
    await expect(crumbs.locator('[aria-current="page"]')).toHaveCount(1);
    // The breadcrumb sits in the page header, before the one h1.
    expect(await page.evaluate(() => {
      const nav = document.querySelector('main nav[aria-label="Breadcrumb"]'), h1 = document.querySelector('main h1');
      return !!nav && !!h1 && !!(nav.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);
  }
});

test('SC4: a class card has one link, named by the title, covering the card', async ({ page }) => {
  await signIn(page, 'student-one', '/classes');
  const card = page.getByRole('main').getByRole('listitem').first();
  const links = card.getByRole('link');
  await expect(links).toHaveCount(1);
  const name = await links.first().textContent();
  await expect(links.first()).toHaveAccessibleName(name!.trim());
  // Clicking the metadata, not the title, still opens the class (the stretched hit area).
  const box = (await card.locator('dl').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  expect(await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('a')?.classList.contains('lms-stretched-link') ?? false, [x, y])).toBe(true);
  await page.mouse.click(x, y);
  await expect(page).toHaveURL(new RegExp(`/classes/[a-z0-9]{24}$`));
});

test('SC2: on a phone the PDF toolbar is compact, with zoom in a menu and one reload action', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'student-one'); await page.goto(`/materials/${materialA}?classId=${seed.classA}`);
  const toolbar = page.getByRole('toolbar', { name: 'PDF controls' });
  await expect(toolbar).toContainText('1 /');
  await expect(toolbar.getByRole('button', { name: 'More PDF options', exact: true })).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Zoom in', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Reload|Refresh)/ })).toHaveCount(1);
  await expect(page.getByText('Page text', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'PDF page text' })).toHaveCount(0);
  // The toolbar is at most two rows of 44px controls at 375px (the audit found three rows of full-size pills).
  const rows = await toolbar.evaluate(node => new Set([...node.children].filter(child => child.getBoundingClientRect().width > 0).map(child => Math.round(child.getBoundingClientRect().top))).size);
  expect(rows).toBeLessThanOrEqual(2);
  await noOverflow(page);
});

// Phase evidence only: runs when LMS_PHASE_SCREENSHOT_DIR names an absolute evidence directory.
test('screenshots: Phase 14 navigation, media and polish', async ({ page }, info) => {
  const directory = process.env.LMS_PHASE_SCREENSHOT_DIR;
  test.skip(!directory || info.project.name !== 'desktop', 'Set LMS_PHASE_SCREENSHOT_DIR to capture phase evidence (desktop project drives every width).');
  test.setTimeout(240_000);
  const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
  await signIn(page, 'student-one', '/dashboard');
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 768 ? 812 : 1024 });
    for (const [name, path] of [['dashboard', '/dashboard'], ['classes', '/classes'], ['class', `/classes/${seed.classA}`], ['homework-detail', `/homework/${homeworkA}`], ['material', `/materials/${materialA}?classId=${seed.classA}`], ['profile', '/profile']] as const) {
      await page.goto(path);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      if (name === 'material') await expect(page.getByText('Page text', { exact: true })).toBeVisible({ timeout: 30_000 });
      await page.screenshot({ path: `${directory}/${theme}__${width}__student-${name}.png`, fullPage: true, animations: 'disabled' });
    }
  }
});
