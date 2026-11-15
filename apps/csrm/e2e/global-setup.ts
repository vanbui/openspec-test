import { chromium, expect } from '@playwright/test';

import { webOrigin } from './harness-urls';

/*
 * The harness is ready when its servers answer, not when they answer quickly. Their readiness URLs prove only that
 * each listens: the first real page after a start still pays for its server modules, Strapi's first reads and the
 * fresh database's first pages, all at once. On a laptop that cost reached past the 15 s settle budget (the LMS Step 0
 * attempt 3: the analyst Home still loading, 85 skeletons, in whichever test ran first, and never on a repeat in the
 * same harness). No test should measure the harness's own start, so before the first test this signs in as the
 * Security Analyst, whose Home makes the widest set of reads, and waits for that Home to settle.
 *
 * It waits far longer than the settle budget, and fails the run with its own message when even that is not enough, so a
 * Home that never settles is reported as that and never hidden. It reads only: signing in and opening Home change no
 * record a test reads.
 */
const warmUpBudgetMs = 180_000;

export default async function globalSetup(): Promise<void> {
  const started = Date.now();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: webOrigin });
    // The sign-in signInAs uses (e2e/helpers/navigation.ts), with the warm-up's budget in place of the settle budget.
    const response = await page.goto('/sign-in?returnTo=/app', { timeout: warmUpBudgetMs });
    if (!response?.ok()) throw new Error(`HARNESS_WARM_UP_SIGN_IN_UNAVAILABLE:${response?.status() ?? 'no-response'}`);
    await page.mouse.move(0, 0);
    await page.getByRole('button', { name: 'Continue as Security Analyst', exact: true }).click({ timeout: warmUpBudgetMs });
    await expect(page.getByRole('heading', { level: 1, name: 'Home', exact: true }), 'HARNESS_WARM_UP: signed in to Home').toBeVisible({ timeout: warmUpBudgetMs });
    await expect(page.getByRole('banner').getByText('Security Analyst', { exact: true }), 'HARNESS_WARM_UP: signed in as the Security Analyst').toBeVisible({ timeout: warmUpBudgetMs });
    await expect(page.locator('[data-slot="kpi-tile"]'), 'HARNESS_WARM_UP: the analyst Home shows its KPI tiles').toHaveCount(4, { timeout: warmUpBudgetMs });
    await expect(page.locator('[data-slot="skeleton"], [aria-busy="true"]'), 'HARNESS_WARM_UP: the analyst Home settles').toHaveCount(0, { timeout: warmUpBudgetMs });
  } finally {
    await browser.close();
  }
  console.log(`[harness] warm-up: the analyst Home settled ${Date.now() - started} ms after the servers answered.`);
}
