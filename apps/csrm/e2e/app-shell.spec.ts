import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { signInAs } from './helpers/navigation';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// The locked not-found copy (UI-SPEC section 9.3), shared by the root and the in-shell fallback.
const notFound = {
  heading: 'Page not found',
  lead: 'The page you asked for doesn’t exist or has moved.',
  action: 'Go to Home',
  title: 'Page not found | IdamBox CSRM',
};

const viewports = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
] as const;

async function signInAsSecurityAnalyst(page: Page): Promise<void> {
  await page.goto('/sign-in?returnTo=/app');
  await page.getByRole('button', { name: 'Continue as Security Analyst' }).click();
  /*
   * Assert the shell, not the URL: '/sign-in?returnTo=/app' also ends in '/app',
   * so a URL check alone reports a click that never left sign-in as a success (D-15).
   */
  await expect(page.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
  await expect(page.getByRole('banner').getByText('Security Analyst', { exact: true })).toBeVisible();
}

for (const viewport of viewports) {
  test(`keeps the authorised shell responsive at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signInAsSecurityAnalyst(page);

    const mobileTrigger = page.getByRole('button', { name: 'Menu', exact: true });
    const isMobile = viewport.width < 1024;

    if (isMobile) {
      await expect(mobileTrigger).toBeVisible();
      await mobileTrigger.click();
      await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeHidden();
    } else {
      await expect(mobileTrigger).toBeHidden();
      await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
    }

    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('returns keyboard focus to the menu trigger after closing the mobile sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAsSecurityAnalyst(page);

  const trigger = page.getByRole('button', { name: 'Menu', exact: true });
  await trigger.click();
  await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

/*
 * Phase 19.1 (D-24; UI-SPEC §1.1; X-33): the header's notification control follows Search and precedes the role tag.
 * The shared database holds other specs' notifications for every persona, so the control is checked by its form, never
 * by a count (pilot ruling 2026-10-18, C-B6): its name is `Notifications`, optionally followed by `, {n} unread`, and a
 * capsule, when shown, reads 1 to 99 or `99+` and is hidden from assistive technology.
 */
const notificationsName = /^Notifications(, [1-9]\d* unread)?$/;

async function expectNotificationControlForm(page: Page, label: string): Promise<void> {
  const control = page.getByRole('banner').getByRole('button', { name: notificationsName });
  await expect(control, `${label}: the notification control`).toBeVisible();
  /*
   * TE-11: the capsule is looked for only once the count has streamed in. A boundary still pending holds React's
   * `<template id="B:…">` placeholder, and a capsule counted then is always absent, which would skip its checks.
   */
  await expect(control.locator('template'), `${label}: the count has streamed into the control`).toHaveCount(0);
  const capsule = control.locator('.notification-count');
  if (await capsule.count()) {
    await expect(capsule, `${label}: the capsule's figure`).toHaveText(/^([1-9]\d?|99\+)$/);
    await expect(capsule, `${label}: the capsule is hidden from assistive technology`).toHaveAttribute('aria-hidden', 'true');
  }
}

test('NOTIFY01_HEADER_ORDER: at 1440 the notification control sits between Search and the role tag, and Tab reaches the header in order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsSecurityAnalyst(page);
  await expectNotificationControlForm(page, 'NOTIFY01_HEADER_ORDER at 1440');

  // The DOM order: the header title, Search, Notifications, the role tag.
  const order = await page.getByRole('banner').evaluate((banner) => {
    const at = (selector: string) => banner.querySelector(selector);
    const nodes = [at('.header-title'), at('.header-search'), at('.header-notifications'), at('.header-role')];
    if (nodes.some((node) => node === null)) return 'missing';
    return nodes.every((node, index) => index === 0 || Boolean(nodes[index - 1]!.compareDocumentPosition(node!) & Node.DOCUMENT_POSITION_FOLLOWING)) ? 'in order' : 'out of order';
  });
  expect(order, 'NOTIFY01_HEADER_ORDER: title, Search, Notifications, role tag').toBe('in order');

  // From the skip link, Tab passes the sidebar and reaches Search first in the header, then Notifications.
  await page.getByRole('link', { name: 'Skip to main content' }).focus();
  const inBanner = () => page.evaluate(() => Boolean(document.activeElement?.closest('header')));
  let presses = 0;
  while (!(await inBanner()) && presses < 60) {
    await page.keyboard.press('Tab');
    presses += 1;
  }
  await expect(page.getByRole('banner').getByRole('button', { name: /^Search\b/ }), 'NOTIFY01_HEADER_ORDER: the first header stop is Search').toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('banner').getByRole('button', { name: notificationsName }), 'NOTIFY01_HEADER_ORDER: the next stop is Notifications').toBeFocused();
});

/*
 * Phase 19.1 (X-33, UI-D4; UI-SPEC §1.3; Phase 13 D-31; pilot rulings 2026-10-18): at 375 the phone header holds Menu,
 * Search, Notifications and the role tag inside the viewport with no horizontal scroll. The three controls are circles
 * at the touch-target size, and every role tag shows its full text with no ellipsis; the Second Security Analyst's,
 * too long for one line beside three circles, wraps onto two. This spec runs in the desktop project, so each case sets
 * its own 375 viewport first (playwright.config.ts is unchanged). The control is matched by form, never by a count.
 */
const developmentRoles = ['Requestor', 'Secondary Requestor', 'Security Analyst', 'Second Security Analyst'] as const;

for (const role of developmentRoles) {
  test(`NOTIFY01_PHONE_HEADER: at 375 the ${role}’s header fits Menu, Search, Notifications and the whole role tag`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, role);
    await expectNotificationControlForm(page, `NOTIFY01_PHONE_HEADER as the ${role}`);

    const banner = page.getByRole('banner');
    const controls = {
      Menu: banner.getByRole('button', { name: 'Menu', exact: true }),
      Search: banner.getByRole('button', { name: /^Search\b/ }),
      Notifications: banner.getByRole('button', { name: notificationsName }),
    };
    for (const [name, control] of Object.entries(controls)) {
      await expect(control, `${name} at 375 as the ${role}`).toBeVisible();
      const shape = await control.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return {
          width: Math.round(box.width),
          height: Math.round(box.height),
          round: parseFloat(getComputedStyle(element).borderTopLeftRadius) >= box.height / 2,
          inside: box.left >= 0 && box.right <= window.innerWidth,
        };
      });
      expect(shape, `${name} is a touch-target circle inside the viewport at 375 as the ${role}`).toEqual({ width: 44, height: 44, round: true, inside: true });
    }

    // DOM order: Menu, Search, Notifications, the role tag.
    const order = await banner.evaluate((header) => {
      const nodes = [header.querySelector('.mobile-trigger'), header.querySelector('.header-search'), header.querySelector('.header-notifications'), header.querySelector('.header-role')];
      if (nodes.some((node) => node === null)) return 'missing';
      return nodes.every((node, index) => index === 0 || Boolean(nodes[index - 1]!.compareDocumentPosition(node!) & Node.DOCUMENT_POSITION_FOLLOWING)) ? 'in order' : 'out of order';
    });
    expect(order, `NOTIFY01_PHONE_HEADER: Menu, Search, Notifications, role tag as the ${role}`).toBe('in order');

    // The whole tag is shown, inside the viewport, with no ellipsis; the longest wraps rather than truncates.
    const tag = banner.getByText(role, { exact: true });
    await expect(tag).toHaveText(role);
    const measured = await tag.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const lineHeight = parseFloat(style.lineHeight);
      const content = box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth);
      return {
        width: Math.round(box.width),
        lines: Math.round(content / lineHeight),
        noEllipsis: element.scrollWidth === element.clientWidth && style.textOverflow !== 'ellipsis',
        inside: box.left >= 0 && box.right <= window.innerWidth && box.top >= 0,
      };
    });
    console.log(`NOTIFY01_PHONE_HEADER_WIDTH ${role}: role tag ${measured.width}px on ${measured.lines} line(s)`);
    test.info().annotations.push({ type: 'role-tag-375', description: `${role}: ${measured.width}px on ${measured.lines} line(s)` });
    expect(measured.noEllipsis, `NOTIFY01_PHONE_HEADER: the ${role} tag shows its full text with no ellipsis`).toBe(true);
    expect(measured.inside, `NOTIFY01_PHONE_HEADER: the ${role} tag is inside the viewport`).toBe(true);
    if (role === 'Second Security Analyst') expect(measured.lines, 'NOTIFY01_PHONE_HEADER: the Second Security Analyst tag wraps onto two lines').toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `NOTIFY01_PHONE_HEADER: no horizontal scroll as the ${role}`).toBeLessThanOrEqual(375);
  });
}

async function expectAccessibleWithoutOverflow(page: Page, surface: string): Promise<void> {
  const scan = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(scan.violations, `${surface} has no axe violations`).toEqual([]);
  await expect.poll(
    () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    { message: `${surface} has no horizontal overflow` },
  ).toBe(true);
}

test('an unmatched URL renders the root not-found card, outside the shell, with a 404', async ({ page }) => {
  for (const width of [1440, 375] as const) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    const response = await page.goto('/app/this-route-does-not-exist');
    expect(response?.status(), `the unmatched URL answers 404 at ${width}px`).toBe(404);

    const card = page.locator('main.sign-in > section.sign-in-card');
    await expect(card.getByRole('heading', { level: 1, name: notFound.heading, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 }), `one level-one heading at ${width}px`).toHaveCount(1);
    await expect(card.getByText(notFound.lead, { exact: true })).toBeVisible();
    await expect(card.getByRole('link', { name: notFound.action, exact: true })).toHaveAttribute('href', '/app');
    await expect(page).toHaveTitle(notFound.title);
    // The root fallback renders in the root layout: no banner, sidebar or navigation.
    await expect(page.getByRole('banner')).toHaveCount(0);
    await expect(page.locator('.sidebar, .header')).toHaveCount(0);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expectAccessibleWithoutOverflow(page, `the root not-found at ${width}px`);
  }
});

test('a notFound() inside the shell renders the same copy in the shell', async ({ page }) => {
  await signInAsSecurityAnalyst(page);

  for (const width of [1440, 375] as const) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    // An unknown Administration collection raises notFound() in the page and its metadata.
    await page.goto('/app/admin/not-a-collection');

    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: notFound.heading, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 }), `one level-one heading at ${width}px`).toHaveCount(1);
    await expect(main.getByText(notFound.lead, { exact: true })).toBeVisible();
    await expect(main.getByRole('link', { name: notFound.action, exact: true })).toHaveAttribute('href', '/app');
    await expect(page).toHaveTitle(notFound.title);
    // The shell stays: the banner names the role, and the framework's default 404 is gone.
    await expect(page.getByRole('banner').getByText('Security Analyst', { exact: true })).toBeVisible();
    await expect(page.getByText(/could not be found/i)).toHaveCount(0);
    await expect(page.locator('[data-slot="skeleton"], [aria-busy="true"], [role="status"][aria-label^="Loading"]')).toHaveCount(0);
    await expectAccessibleWithoutOverflow(page, `the in-shell not-found at ${width}px`);
  }
});

/*
 * D-31 (UI-SPEC §17, UI-D26): the second human Security Analyst signs in through the development sign-in and reads
 * the analyst's shell. This spec is not in the mobile project's allowlist, so the test proves both widths itself:
 * at 1440 the analyst navigation's Assessment work section, at 375 the header's Menu, Search and role tag with no
 * horizontal scroll (the automated half of the header backstop). At 375 the page is no wider than 375 and the whole
 * tag, `Second Security Analyst`, is shown inside the screen, wrapped rather than cut (IN-403); axe runs at each
 * width (WR-606).
 */
test('REQ08_SECOND_ANALYST_SIGN_IN: the Second Security Analyst signs in and reads the analyst shell at 1440 and 375', async ({ page }) => {
  const role = 'Second Security Analyst';
  await signInAs(page, role);

  for (const width of [1440, 375] as const) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await page.goto('/app');
    await expect(page.getByRole('heading', { level: 1, name: 'Home', exact: true }), `REQ08_SECOND_ANALYST_SIGN_IN: Home at ${width}px`).toBeVisible();
    const banner = page.getByRole('banner');
    await expect(banner.getByText(role, { exact: true }), `REQ08_SECOND_ANALYST_SIGN_IN: the role tag at ${width}px`).toBeVisible();

    if (width === 1440) {
      const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
      await expect(
        navigation.getByRole('group', { name: 'Assessment work', exact: true }),
        'REQ08_SECOND_ANALYST_SIGN_IN: the analyst navigation at 1440',
      ).toBeVisible();
    } else {
      await expect(banner.getByRole('button', { name: 'Menu', exact: true }), 'REQ08_SECOND_ANALYST_SIGN_IN: Menu at 375').toBeVisible();
      await expect(banner.getByRole('button', { name: /^Search\b/ }), 'REQ08_SECOND_ANALYST_SIGN_IN: the search icon at 375').toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), 'REQ08_SECOND_ANALYST_SIGN_IN: the page is no wider than 375').toBeLessThanOrEqual(375);
      // The tag is shown whole, inside the screen: neither cut off (either way) nor pushed past an edge.
      const tag = banner.getByText(role, { exact: true });
      await expect(tag).toHaveText(role);
      await expect.poll(
        () => tag.evaluate((element) => {
          const box = element.getBoundingClientRect();
          return {
            wholeAcross: element.scrollWidth <= element.clientWidth,
            wholeDown: element.scrollHeight <= element.clientHeight,
            onScreen: box.left >= 0 && box.right <= window.innerWidth && box.top >= 0,
          };
        }),
        { message: 'REQ08_SECOND_ANALYST_SIGN_IN: the role tag is whole and on screen at 375' },
      ).toEqual({ wholeAcross: true, wholeDown: true, onScreen: true });
    }
    await expectAccessibleWithoutOverflow(page, `REQ08_SECOND_ANALYST_SIGN_IN: the Second Security Analyst’s Home at ${width}px`);
  }
});
