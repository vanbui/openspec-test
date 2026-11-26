import { expect, test, type Page } from '@playwright/test';
import { isMobile, journeyEnabled, openNavigation, seed, signIn, useApiFixture } from './fixtures';

// Reflow, zoom, motion and forced colours in the production build of the theme under test.
// The desktop (1440x900) and mobile (375x812) projects each run every test.
const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
const pages = ['/dashboard', '/profile', '/classes', `/classes/${seed.classA}`];
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

useApiFixture();
test.describe('responsive shell', () => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC protocol and journey API fixtures.');

  test('project viewport: every page fits, shows one h1 and the right navigation', async ({ page }) => {
    await signIn(page, 'student-one');
    for (const path of pages) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await noOverflow(page), path).toBe(true);
      await expect(page.getByRole('button', { name: 'Menu', exact: true })).toHaveCount(isMobile(page) ? 1 : 0);
    }
  });

  test('320 px reflow without horizontal scrolling, drawer included', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/sign-in');
    expect(await noOverflow(page)).toBe(true);
    await signIn(page, 'student-one');
    for (const path of pages) { await page.goto(path); expect(await noOverflow(page), path).toBe(true); }
    await openNavigation(page);
    const dialog = page.getByRole('dialog', { name: 'Menu', exact: true });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  });

  test('200% zoom and text resize keep content and controls usable', async ({ page }) => {
    // 200% zoom of a 1280 px window is a 640 px CSS viewport; text resize doubles the root size.
    await page.setViewportSize({ width: 640, height: 800 });
    await signIn(page, 'student-one');
    for (const path of pages) {
      await page.goto(path);
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      expect(await noOverflow(page), path).toBe(true);
      const clipped = await page.evaluate(() => [...document.querySelectorAll('main h1, main h2, main p, main a, main button')]
        // Visually hidden status text (LoadingState's sr-only message) is clipped by design.
        .filter(element => !element.classList.contains('sr-only') && element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX === 'hidden').length);
      expect(clipped, path).toBe(0);
    }
  });

  test('desktop resize closes the drawer and restores the page', async ({ page }) => {
    test.skip(!isMobile(page), 'Starts from the mobile drawer.');
    await signIn(page, 'student-one', '/profile');
    await openNavigation(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByRole('dialog', { name: 'Menu', exact: true })).toHaveCount(0);
    expect(await page.locator('.lms-shell').evaluate(element => (element as HTMLElement).inert)).toBe(false);
    expect(await page.locator('body').evaluate(element => getComputedStyle(element).overflow)).not.toBe('hidden');
  });

  test('reduced motion: the drawer appears without animation', async ({ page }) => {
    test.skip(!isMobile(page), 'Mobile drawer.');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page, 'student-one');
    await openNavigation(page);
    const running = await page.locator('.lms-sheet').evaluate(element => element.getAnimations({ subtree: true })
      .filter(animation => (animation.effect?.getComputedTiming().duration as number) > 0 && animation.playState === 'running').length);
    expect(running).toBe(0);
  });

  test('forced colours keep the current page and focus visible', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await signIn(page, 'student-one', '/classes');
    const nav = await openNavigation(page);
    const current = nav.locator('[aria-current="page"]');
    await expect(current).toHaveText('My Classes');
    // Reach it by keyboard so the browser applies :focus-visible.
    for (let index = 0; index < 20 && !(await current.evaluate(element => element === document.activeElement)); index++) await page.keyboard.press('Tab');
    await expect(current).toBeFocused();
    const style = await current.evaluate(element => { const computed = getComputedStyle(element); return { outline: computed.outlineStyle, width: parseFloat(computed.outlineWidth), border: computed.borderInlineStartStyle }; });
    expect(style.outline).not.toBe('none');
    expect(style.width).toBeGreaterThanOrEqual(2);
    expect(style.border).not.toBe('none');
  });
});
