import { expect, type Page } from '@playwright/test';
import type { Target } from './targets';

const onHost = (origin: string) => (url: URL) => url.origin === origin;

/** Signs in from CSRM's front door through Keycloak, as a presenter would. Stops on Keycloak's own answer. */
export async function submitSignIn(page: Page, target: Target, username: string, password: string): Promise<void> {
  await page.goto(`${target.csrm}/`);
  await page.getByRole('button', { name: /IdamBox sign-in/ }).click();
  await page.waitForURL(onHost(target.auth));
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();
}

export async function signIn(page: Page, target: Target, username: string, password: string): Promise<void> {
  await submitSignIn(page, target, username, password);
  await page.waitForURL((url) => url.origin === target.csrm && !url.pathname.startsWith('/sign-in'), { timeout: 30_000 });
}

/** A Requestor's signed-in shell offers their own requests. */
export async function expectRequestorShell(page: Page): Promise<void> {
  await expect(page.getByRole('link', { name: /My requests/ }).first()).toBeVisible();
}

/** Keycloak's update-password page, reached from the link in the set-password email. */
export async function setPasswordFromLink(page: Page, actionUrl: string, password: string): Promise<void> {
  await page.goto(actionUrl);
  // Keycloak can first list the required actions and ask the person to go on.
  const proceed = page.getByRole('link', { name: /Click here to proceed/i });
  if (await proceed.isVisible().catch(() => false)) await proceed.click();
  await page.locator('#password-new').fill(password);
  await page.locator('#password-confirm').fill(password);
  await page.locator('input[type="submit"], button[type="submit"]').first().click();
  await expect(page.getByText(/Your account has been updated/i)).toBeVisible();
}
