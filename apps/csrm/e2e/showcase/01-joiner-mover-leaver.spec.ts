import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { findPerson, runPerson, withPerson, type HrPerson } from './lib/hr-snapshot';
import { expectRequestorShell, setPasswordFromLink, signIn, submitSignIn } from './lib/keycloak';
import { findSetPasswordLink } from './lib/mailpit';
import { operatorFor } from './lib/operator';
import { contextOptions, resolveTarget, runId, runPassword } from './lib/targets';

/*
 * Showcase scenarios 1 to 3 (SCEN-01, SCEN-02, SCEN-03): one fictitious person created for this run joins through HR,
 * moves department and leaves. The three run in order and share the person and their browser session, so the Leaver
 * shows the same signed-in session being refused. Nothing here needs a reset first (03-CONTEXT D-05).
 */
test.describe.configure({ mode: 'serial' });

const target = resolveTarget(process.env);
const operator = operatorFor(target);
const person = runPerson(runId());
const password = runPassword();
const ENTERPRISE = 'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User';
let context: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext(contextOptions(target));
  page = await context.newPage();
});
test.afterAll(async () => { await context?.close(); });

/** HR publishes a complete snapshot with this person's row, then midPoint's HR live sync runs at once. */
function publish(change: Partial<HrPerson>): void {
  const current = operator.readHrSnapshot();
  operator.publishHrSnapshot(withPerson(current, { ...(findPerson(current, person.employeeNumber) ?? person), ...change }));
  operator.runHrLiveSync();
}

test('Joiner: an HR record becomes an IdamBox User, who sets a password from email and signs in', async () => {
  test.info().annotations.push({ type: 'person', description: `${person.username} (${person.employeeNumber})` });

  await test.step(`HR adds ${person.givenName} ${person.familyName} to the Identity Source`, () => publish({}));

  await test.step('midPoint provisions the IdamBox User over SCIM', async () => {
    await expect.poll(() => operator.findUser(person.username)?.active ?? null, { timeout: 180_000, intervals: [2_000] }).toBe(true);
  });

  let link: string | null = null;
  await test.step('Keycloak sends the set-password email, which Mailpit keeps', async () => {
    const mailbox = await context.newPage();
    await expect.poll(async () => (link = await findSetPasswordLink(mailbox, target, person.email)), { timeout: 120_000, intervals: [2_000] })
      .not.toBeNull();
    await mailbox.close();
  });

  await test.step('The joiner sets their password from the link', () => setPasswordFromLink(page, link!, password));

  await test.step('First sign-in lands in the Requestor shell', async () => {
    await signIn(page, target, person.username, password);
    await expectRequestorShell(page);
  });
});

test('Mover: an HR change of department reaches the IdamBox User, and the session carries on', async () => {
  const move = { department: 'Risk and Compliance', jobTitle: 'Risk Analyst' };

  await test.step(`HR moves the person to ${move.department}`, () => publish(move));

  await test.step('The IdamBox User shows the new department and job title', async () => {
    await expect.poll(() => {
      const user = operator.findUser(person.username);
      return user && { department: user[ENTERPRISE]?.department, jobTitle: user.title, active: user.active };
    }, { timeout: 180_000, intervals: [2_000] }).toEqual({ ...move, active: true });
  });

  await test.step('The person is still signed in to CSRM', async () => {
    await page.reload();
    await expectRequestorShell(page);
  });
});

test('Leaver: HR ends the person, their session is refused and they can no longer sign in', async ({ browser }) => {
  await test.step('HR marks the person terminated', () => publish({ status: 'terminated' }));

  await test.step('The IdamBox User is deactivated', async () => {
    await expect.poll(() => operator.findUser(person.username)?.active ?? null, { timeout: 180_000, intervals: [2_000] }).toBe(false);
  });

  await test.step('The open CSRM session is refused', async () => {
    await expect(async () => {
      await page.reload();
      await expect(page.getByText('Your access is unavailable', { exact: false }).first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 120_000, intervals: [3_000] });
    await expect(page.getByRole('link', { name: /My requests/ })).toHaveCount(0);
  });

  await test.step('A new sign-in is refused by Keycloak', async () => {
    // The Keycloak account is disabled by a backend job a moment after the deactivation, so the attempt repeats. Each
    // attempt starts from a fresh browser: an attempt that got in before the job ran leaves a session behind, and CSRM
    // then shows that session instead of its sign-in button.
    await expect(async () => {
      const fresh = await browser.newContext(contextOptions(target));
      try {
        const attempt = await fresh.newPage();
        await submitSignIn(attempt, target, person.username, password);
        await expect(attempt.getByText(/Account is disabled/i)).toBeVisible({ timeout: 5_000 });
        expect(new URL(attempt.url()).origin).toBe(target.auth);
      } finally {
        await fresh.close();
      }
    }).toPass({ timeout: 120_000, intervals: [3_000] });
  });
});
