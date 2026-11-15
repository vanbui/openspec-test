// Signs each Demo persona in through a real browser and checks the part their CSRM shell shows, then that the same
// Keycloak session opens LMS. This proves sign-in
// and Role resolution, not authorisation: navigation is not security, and the Access refused scenario tests that.
// Run through `node docker/showcase/showcase.mjs verify`. The browser comes from apps/csrm.
import { createRequire } from 'node:module';
import path from 'node:path';

/** What a part must and must not be offered, as links in the signed-in shell. */
export const PARTS = Object.freeze({
  Requestor: { offered: 'My requests', refused: 'Risk register' },
  'Security Analyst': { offered: 'Risk register', refused: null },
});

/** What LMS's signed-in shell offers every person: each is a Student there, its birthright Role. */
export const LMS_OFFERED = 'My Classes';

export async function verifySignIn({ root, domain, personas, password, screenshotDir }) {
  const { chromium } = createRequire(path.join(root, 'apps/csrm/package.json'))('@playwright/test');
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const persona of personas) {
      const part = persona.roles.includes('Security Analyst') ? 'Security Analyst' : 'Requestor';
      // The edge's certificate comes from its internal CA, which this browser has not been told to trust.
      const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const failures = [];
      page.on('pageerror', error => failures.push(error.message));
      await page.goto(`https://csrm.${domain}/`);
      await page.getByRole('button', { name: /IdamBox sign-in/ }).click();
      await page.waitForURL(url => url.hostname === `auth.${domain}`);
      await page.fill('#username', persona.username);
      await page.fill('#password', password);
      await page.click('#kc-login');
      await page.waitForURL(url => url.hostname === `csrm.${domain}` && !url.pathname.startsWith('/sign-in'), { timeout: 30000 });
      await page.waitForLoadState('networkidle');
      const links = await page.getByRole('link').allTextContents();
      if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, `${persona.username}.png`) });
      const expected = PARTS[part];
      if (!links.some(link => link.includes(expected.offered))) failures.push(`${expected.offered} was not offered`);
      if (expected.refused && links.some(link => link.includes(expected.refused))) failures.push(`${expected.refused} was offered`);
      const url = new URL(page.url()).pathname;
      // Keycloak already holds this person's session, so LMS asks for no password.
      await page.goto(`https://lms.${domain}/dashboard`);
      await page.getByRole('button', { name: 'Continue to sign in' }).click();
      await page.waitForURL(to => to.hostname === `lms.${domain}` && to.pathname === '/dashboard', { timeout: 30000 });
      await page.waitForLoadState('networkidle');
      const lmsLinks = await page.getByRole('link').allTextContents();
      if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, `${persona.username}-lms.png`) });
      if (!lmsLinks.some(link => link.includes(LMS_OFFERED))) failures.push(`LMS did not offer ${LMS_OFFERED}`);
      results.push({ username: persona.username, part, url, lms: new URL(page.url()).pathname, failures });
      await context.close();
    }
  } finally { await browser.close(); }
  return results;
}
