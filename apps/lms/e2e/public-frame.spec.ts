import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate } from './inventory-gate';
import { journeyEnabled, useApiFixture } from './fixtures';

/*
 * Phase 10 (UIX-03, UIX-08): sign-in, enrol, the exam page and the root not-found share one PublicFrame: the brand
 * lockup with "IdamBox LMS", a skip link that moves focus to the single main landmark, and one h1.
 */
useApiFixture();
test.beforeAll(() => { if (!journeyEnabled) throw new Error('Public frame checks require LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.'); });

const surfaces = [
  { name: 'sign-in', path: '/sign-in', heading: 'Sign in' },
  { name: 'enrol', path: '/enrol', heading: 'Enrol at a learning centre' },
  { name: 'privacy-notice', path: '/enrol/privacy', heading: "How we use and keep your family's information" },
  { name: 'exam', path: `/exam/${'x'.repeat(43)}`, heading: undefined },
  { name: 'not-found', path: '/this-page-does-not-exist', heading: 'Page not found' },
] as const;

for (const surface of surfaces) {
  test(`${surface.name} uses the public frame with a working skip link at every width`, async ({ page }) => {
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto(surface.path);
      if (surface.name === 'not-found') expect(response?.status()).toBe(404);
      await expect(page.getByRole('banner')).toContainText('IdamBox LMS');
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.locator('#main-content')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
      if (surface.heading) await expect(page.getByRole('heading', { level: 1, name: surface.heading })).toBeVisible();
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to main content' });
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport();
      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
      await page.screenshot({ path: test.info().outputPath(`${surface.name}-${width}.png`), fullPage: true });
    }
  });
}

test('the not-found page offers a working way back and no framework default text', async ({ page }) => {
  await page.goto('/no/such/route');
  await expect(page.getByText('This page could not be found')).toHaveCount(0);
  await page.getByRole('link', { name: 'Go to sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
});

// P14-06: the full-inventory gate on each public surface, run once per theme from the desktop project.
for (const surface of surfaces) test(`${surface.name}: inventory gate at 320, 375, 768 and 1440`, async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) !== 1440, 'The gate drives every width itself.');
  await page.goto(surface.path);
  await expect(page.locator('h1')).toHaveCount(1);
  await inventoryGate(page, surface.name);
});
