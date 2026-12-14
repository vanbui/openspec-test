import { expect, type Page } from '@playwright/test';

/**
 * The development personas that are not one of `navigation.ts`'s sign-in roles. Phase 17 (D-67): `Payroll Manager` is
 * Riley Chen, a first-line risk owner who is not the Requestor, holding the Requestor's capabilities only. Phase 17.1
 * (D-61): `Chief Operating Officer` is Morgan Lee, an executive approver to name on High and Critical risks, also
 * holding the Requestor's capabilities only. Phase 22 (D-26): `Admin` is Avery Quinn, who holds the Admin role and the
 * Requestor birthright.
 */
export type SignInPersona = 'Payroll Manager' | 'Chief Operating Officer' | 'Admin';

/*
 * Signs in as a development persona exactly as `signInAs` (`navigation.ts`, lms's fixed input, left unchanged) signs
 * in as a role, and proves the application shell (D-15): the level-one Home heading and the persona's label in the
 * banner. Never the URL: '/sign-in?returnTo=/app' also ends in '/app', so a URL match passes on a click that never
 * left sign-in.
 */
export async function signInAsPersona(page: Page, label: SignInPersona): Promise<void> {
  const response = await page.goto('/sign-in?returnTo=/app');
  if (!response?.ok()) throw new Error(`AUTH_FIXTURE_SIGN_IN_UNAVAILABLE:${response?.status() ?? 'no-response'}`);

  // The pointer is parked first, so a sign-in button lifted by hover holds still for the click (as `signInAs` does).
  await page.mouse.move(0, 0);
  await page.getByRole('button', { name: `Continue as ${label}`, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home', exact: true }), `SIGN_IN_SHELL:${label}`).toBeVisible();
  await expect(page.getByRole('banner').getByText(label, { exact: true }), `SIGN_IN_ROLE:${label}`).toBeVisible();
}
