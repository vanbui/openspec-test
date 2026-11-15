import { expect, test } from '@playwright/test';
import { createCompleteDraftRequest } from '../helpers/requests';
import { expectRequestorShell, signIn } from './lib/keycloak';
import { contextOptions, persona, requiredSecret, resolveTarget, runId } from './lib/targets';

/*
 * Showcase scenario 5 (SCEN-05): Jane, a Requestor, cannot reach another Requestor's restricted record or the analyst
 * and admin areas, even by typing the URL. Sam creates the record in this run (03-CONTEXT D-09). Every refusal comes
 * from the server: the pages read Strapi with Jane's own token, so navigation is never what stops the request.
 */
const target = resolveTarget(process.env);
const password = requiredSecret(process.env, 'SHOWCASE_PERSONA_PASSWORD');
const jane = persona('jane.doe');
const sam = persona('sam.reyes');

test('Access refused @browser-only: a Requestor cannot open another Requestor\'s record or the admin area by direct URL', async ({ browser }) => {
  const title = `Supplier onboarding portal ${runId()}`;
  let samsRecord = '';

  await test.step(`${sam.displayName} saves a draft request of their own`, async () => {
    const context = await browser.newContext(contextOptions(target));
    const page = await context.newPage();
    await signIn(page, target, sam.username, password);
    const { documentId } = await createCompleteDraftRequest(page, { title, assessmentType: 'Project', businessCriticality: 'Moderate', dueDate: null });
    samsRecord = `/app/requests/${encodeURIComponent(documentId)}`;
    // The owner does reach the URL, so the refusal below is about who asks, not a broken link.
    await page.goto(samsRecord);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await context.close();
  });

  const context = await browser.newContext(contextOptions(target));
  const page = await context.newPage();
  await test.step(`${jane.displayName} signs in as a Requestor`, async () => {
    await signIn(page, target, jane.username, password);
    await expectRequestorShell(page);
    await expect(page.getByRole('link', { name: /Risk register/ }), 'navigation offers no analyst area').toHaveCount(0);
  });

  await test.step(`Typing the URL of ${sam.displayName}'s request finds nothing`, async () => {
    await page.goto(samsRecord);
    // Not found rather than forbidden, so the refusal does not even confirm the record exists.
    await expect(page.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible();
    await expect(page.getByText(title)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Request actions' })).toHaveCount(0);
  });

  for (const [area, route] of [['the analyst review queue', '/app/review/requests'], ['the admin area', '/app/admin/risk-types']] as const) {
    await test.step(`Typing the URL of ${area} is refused`, async () => {
      await page.goto(route);
      await expect(page.locator('[data-state-kind="permission"]')).toBeVisible();
      await expect(page.locator('table')).toHaveCount(0);
      await expect(page.getByText(title)).toHaveCount(0);
    });
  }

  await test.step(`${jane.displayName} still reaches their own requests`, async () => {
    await page.goto('/app/requests');
    await expect(page.getByRole('heading', { name: 'My requests', exact: true })).toBeVisible();
    await expect(page.getByText(title)).toHaveCount(0);
  });
  await context.close();
});
