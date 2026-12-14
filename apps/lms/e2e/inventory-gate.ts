import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/*
 * Phase 14 (UIX-16, acceptance criterion 2, P14-06): the full-inventory gate. Every rendered route in
 * route-inventory.ts is driven by a covering spec that calls inventoryGate() on it. At 320, 375, 768 and 1440 the
 * route must show no axe violations (WCAG 2.2 AA tags), no horizontal page overflow, every visible target at
 * least 24×24px (WCAG 2.5.8; links inside running text are exempt, as the criterion allows), and every form field
 * at least 44px tall (the 11-UI-SPEC field contract). Radio and checkbox glyphs are exempt because their whole
 * labelled row is the 44px target. Both themes come from running the covering specs once per IDAMBOX_LMS_THEME.
 */
export const GATE_WIDTHS = [320, 375, 768, 1440] as const;
export const GATE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

type Ready = (page: Page) => Promise<void>;
export type GateOptions = { ready?: Ready; disableRules?: string[] };

async function settle(page: Page) {
  await page.waitForFunction(() => document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).every(animation => animation.playState !== 'running'));
}

/** Visible targets under 24px and form fields under 44px, named for the failure message. */
export async function undersizedTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const describe = (node: Element) => `${node.tagName.toLowerCase()}${node.id ? '#' + node.id : ''} "${(node.getAttribute('aria-label') || node.textContent || '').trim().slice(0, 40)}"`;
    const visible = (node: Element) => {
      const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
      // Visually hidden (sr-only) and off-screen (an unfocused skip link) elements are not visible targets.
      return style.visibility !== 'hidden' && rect.width > 1 && rect.height > 1 && rect.bottom > 0 && rect.right > 0;
    };
    const inRunningText = (node: Element) => node.tagName === 'A' && !!node.closest('p, .lms-math, td, th, dd') && getComputedStyle(node).display === 'inline';
    const glyph = (node: Element) => node.matches('input[type="radio"], input[type="checkbox"], .lms-radio, .lms-checkbox, [role="radio"], [role="checkbox"]');
    const failures: string[] = [];
    for (const node of document.querySelectorAll('a[href], button, summary, select, textarea, input:not([type="hidden"]), [role="button"], [role="tab"], [role="menuitem"], [role="link"]')) {
      if (!visible(node) || inRunningText(node) || glyph(node) || node.closest('[inert], [aria-hidden="true"]')) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 24) failures.push(`${describe(node)} ${Math.round(rect.width)}×${Math.round(rect.height)} < 24px`);
      else if (node.matches('select, textarea, input') && rect.height < 44) failures.push(`${describe(node)} field ${Math.round(rect.height)}px < 44px`);
    }
    return failures;
  });
}

/** Runs the gate at every width on the current URL, restoring the starting viewport afterwards. */
export async function inventoryGate(page: Page, label: string, options: GateOptions = {}) {
  const start = page.viewportSize();
  // SecondaryDetails picks its open state once, at hydration, from the viewport. Resizing before that lets it close
  // under a later width while axe runs (an unnamed svg inside a closing disclosure), so wait for every one to hydrate
  // and for its mount effect to run before the first resize.
  await page.waitForFunction(() => [...document.querySelectorAll('details[data-slot="secondary-details"]')].every(node => Object.keys(node).some(key => key.startsWith('__reactFiber$'))));
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
  try {
    for (const width of GATE_WIDTHS) {
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await options.ready?.(page);
      await settle(page);
      const where = `${label} @${width}`;
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${where}: no horizontal overflow`).toBe(true);
      const builder = new AxeBuilder({ page }).withTags(GATE_TAGS);
      const report = await (options.disableRules?.length ? builder.disableRules(options.disableRules) : builder).analyze();
      expect(report.violations.map(rule => `${rule.id}: ${rule.nodes.map(node => node.target.join(' ')).join(', ')}`), `${where}: axe`).toEqual([]);
      expect(await undersizedTargets(page), `${where}: target sizes`).toEqual([]);
    }
  } finally {
    if (start) await page.setViewportSize(start);
  }
}
