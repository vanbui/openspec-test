import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { isMobile, journeyEnabled, openNavigation, seed, signIn, useApiFixture } from './fixtures';

// WCAG 2.2 AA in the production build of the theme under test, with no rule or colour-contrast
// exclusion. Run once per theme build (default EdBright, then IDAMBOX_LMS_THEME=bproton).
const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function audit(page: Page, label: string) {
  // Measure the settled page: entry animations change opacity and therefore measured contrast.
  await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'));
  const result = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(result.violations.map(violation => `${label}: ${violation.id} ${violation.nodes.map(node => node.target.join(" ")).join(", ")}`)).toEqual([]);
  // A run that silently checks nothing would pass; prove the contrast rule ran.
  expect([...result.passes, ...result.incomplete, ...result.inapplicable].some(rule => rule.id === 'color-contrast')).toBe(true);
}

async function expectLandmarks(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('banner')).toHaveCount(1);
}

useApiFixture();
test('sign-in has no WCAG 2.2 AA violations', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.locator('h1')).toHaveCount(1);
  await audit(page, 'sign-in');
});

test.describe('authenticated accessibility', () => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC protocol and journey API fixtures.');

  for (const [label, path] of [['dashboard', '/dashboard'], ['profile', '/profile'], ['classes', '/classes'], ['class detail', `/classes/${seed.classA}`], ['class unavailable', `/classes/${seed.classB}`]] as const) {
    test(`${label} has no WCAG 2.2 AA violations`, async ({ page }) => {
      await signIn(page, 'student-one', path);
      await expectLandmarks(page);
      await audit(page, label);
    });
  }

  test('open account menu and open drawer have no violations', async ({ page }) => {
    await signIn(page, 'student-one');
    await page.getByRole('button', { name: 'Account', exact: true }).click();
    await expect(page.getByRole('menu', { name: 'Account' })).toBeVisible();
    await audit(page, 'account menu');
    await page.keyboard.press('Escape');
    if (isMobile(page)) {
      await openNavigation(page);
      await expect(page.getByRole('dialog', { name: 'Menu', exact: true })).toBeVisible();
      await audit(page, 'drawer');
    }
  });

  test('keyboard: skip link, visible focus, current page and link focus', async ({ page }) => {
    await signIn(page, 'student-one', '/classes');
    await page.reload();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    const outline = await skip.evaluate(element => { const style = getComputedStyle(element); return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) }; });
    expect(outline.style).toBe('solid');
    expect(outline.width).toBeGreaterThanOrEqual(2);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    const nav = await openNavigation(page);
    await expect(nav.locator('[aria-current="page"]')).toHaveText('My Classes');
    // Every focusable control in the page shows a solid focus indicator of at least 2px.
    if (isMobile(page)) await page.keyboard.press('Escape');
    const missing: string[] = [];
    for (let index = 0; index < 12; index++) {
      await page.keyboard.press('Tab');
      const state = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body) return null;
        const style = getComputedStyle(element);
        return { name: element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 40) ?? element.tagName, ok: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
      });
      if (state && !state.ok) missing.push(state.name);
    }
    expect(missing).toEqual([]);
  });

  test('the seven measured pairs and adjacent-surface focus meet AA in the built theme', async ({ page }) => {
    await signIn(page, 'student-one');
    const ratios = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d')!;
      const root = getComputedStyle(document.documentElement);
      const luminance = (value: string) => {
        ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#ff00ff'; ctx.fillStyle = value.trim(); ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255)
          .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
      };
      const ratio = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
      const token = (name: string) => root.getPropertyValue(`--${name}`);
      const pairs = [['foreground', 'surface'], ['primary-foreground', 'primary'], ['info', 'info-bg'], ['success', 'success-bg'],
        ['warning', 'warning-bg'], ['destructive', 'destructive-bg'], ['focus-ring', 'surface']];
      const measured = pairs.map(([fg, bg]) => ({ pair: `${fg}/${bg}`, ratio: ratio(token(fg!), token(bg!)), minimum: fg === 'focus-ring' ? 3 : 4.5 }));
      // Focus indicators against the surfaces they actually sit on: the page and the navigation.
      const sidebar = document.querySelector('.lms-sidebar');
      const adjacent = [
        { pair: 'focus-ring/background', ratio: ratio(token('focus-ring'), getComputedStyle(document.body).backgroundColor), minimum: 3 },
        ...(sidebar && getComputedStyle(sidebar).display !== 'none' ? [{ pair: 'sidebar-focus-ring/sidebar', ratio: ratio(token('sidebar-focus-ring') || token('focus-ring'), getComputedStyle(sidebar).backgroundColor), minimum: 3 }] : []),
      ];
      return [...measured, ...adjacent];
    });
    for (const entry of ratios) expect(entry.ratio, entry.pair).toBeGreaterThanOrEqual(entry.minimum);
    expect(ratios.length).toBeGreaterThanOrEqual(8);
  });
});
