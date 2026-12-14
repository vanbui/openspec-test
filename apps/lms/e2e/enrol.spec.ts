import { createServer, type Server } from 'node:http';
import { isIP } from 'node:net';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Explicit isolated runner only: LMS_E2E_ENROL_FIXTURE=1 with an isolated loopback LMS_API_BASE_URL.
// The page's Strapi calls are server side, so a loopback fixture stands in for the public operations.
const enabled = process.env.LMS_E2E_ENROL_FIXTURE === '1';
const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const north = 'a'.repeat(24), south = 'b'.repeat(24);
type Scenario = 'normal' | 'no-campuses' | 'reads-failed' | 'submit-429' | 'submit-503';
let scenario: Scenario = 'normal';
let server: Server | undefined;
let requests: { url: string; method: string; authorization?: string; devIdentity?: string; forwarded?: string | string[]; body?: unknown }[] = [];

test.beforeAll(async () => {
  if (!enabled) return;
  const base = new URL(process.env.LMS_API_BASE_URL ?? '');
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || !base.port || base.port === '3001' || base.pathname !== '/api') {
    throw new Error('Enrolment fixture requires an isolated loopback API base.');
  }
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', chunk => chunks.push(chunk));
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => {
        response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', ...headers });
        response.end(JSON.stringify(data));
      };
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      requests.push({ url: url.pathname + url.search, method: request.method ?? '', authorization: request.headers.authorization,
        devIdentity: request.headers['x-lms-dev-identity'] as string | undefined, forwarded: request.headers['x-forwarded-for'], body: raw ? JSON.parse(raw) : undefined });
      if (url.pathname === '/api/v1/lms/public/campuses') {
        if (scenario === 'reads-failed') return json({}, 503);
        const data = scenario === 'no-campuses' ? [] : [{ documentId: north, name: 'North campus' }, { documentId: south, name: 'South campus' }];
        return json({ data, meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: data.length } } });
      }
      if (url.pathname === '/api/v1/lms/public/classes') {
        return json({ data: [{ documentId: 'c'.repeat(24), className: 'Year 6 Mathematics', campus: north },
          { documentId: 'd'.repeat(24), className: 'Year 7 English', campus: north }] });
      }
      // lms-phase-20-families-consent item 4: the web form posts to the family operation.
      if ((url.pathname === '/api/v1/lms/enrolments' || url.pathname === '/api/v1/lms/family_enrolments') && request.method === 'POST') {
        if (scenario === 'submit-429') return json({ error: { status: 429 } }, 429, { 'Retry-After': '60' });
        if (scenario === 'submit-503') return json({ error: { status: 503 } }, 503);
        return json({ accepted: true });
      }
      return json({}, 404);
    });
  });
  await new Promise<void>((resolve, reject) => { server!.once('error', reject); server!.listen(Number(base.port), base.hostname, resolve); });
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(({}, testInfo) => {
  testInfo.skip(!enabled, 'Requires LMS_E2E_ENROL_FIXTURE=1 and an isolated LMS_API_BASE_URL.');
  scenario = 'normal';
  requests = [];
});

async function audit(page: Page, label: string) {
  await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'));
  const result = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(result.violations.map(violation => `${label}: ${violation.id} ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)).toEqual([]);
  expect([...result.passes, ...result.incomplete, ...result.inapplicable].some(rule => rule.id === 'color-contrast')).toBe(true);
}

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

/** Every fixture request carries exactly one valid client address, never a chain. */
function expectOneAddressEach() {
  expect(requests.length).toBeGreaterThan(0);
  for (const entry of requests) {
    expect(typeof entry.forwarded).toBe('string');
    expect(entry.forwarded as string).not.toContain(',');
    expect(isIP(entry.forwarded as string)).not.toBe(0);
  }
}

const guardian = (page: Page) => page.getByRole('group', { name: 'Your details' });
const child = (page: Page, n: number) => page.getByRole('group', { name: new RegExp(`^Child ${n}`) });
/** UI20-11: the guardian, the campus, one child and the privacy notice. */
async function fillRequired(page: Page) {
  await guardian(page).getByLabel(/^First name/).fill('Ada');
  await guardian(page).getByLabel(/^Last name/).fill('Lovelace');
  await guardian(page).getByRole('textbox', { name: /^Email/ }).fill('ada@example.test');
  await page.getByLabel(/^Campus/).selectOption({ label: 'North campus' });
  await child(page, 1).getByLabel(/^First name/).fill('Byron');
  await child(page, 1).getByLabel(/^Last name/).fill('Lovelace');
  await child(page, 1).getByLabel(/^Date of birth/).fill('2016-12-10');
  await child(page, 1).getByLabel(/^Year level/).selectOption('Y4');
  await page.getByLabel(/I have read the privacy notice/).check();
}

test('a visitor without a session enrols at a chosen campus', async ({ page, context }) => {
  const errors = watchConsole(page);
  await page.goto('/enrol');
  await expect(page).toHaveURL(/\/enrol$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.getByRole('heading', { level: 1, name: 'Enrol at a learning centre' })).toBeVisible();
  await expect(page.getByText('Choose a campus to see its classes.')).toBeVisible();
  await audit(page, 'enrol');
  await page.getByLabel(/^Campus/).selectOption({ label: 'North campus' });
  await expect(page.getByRole('listitem').filter({ hasText: 'Year 6 Mathematics' })).toBeVisible();
  await page.getByLabel(/^Campus/).selectOption({ label: 'South campus' });
  await expect(page.getByText(/no open classes listed yet/)).toBeVisible();
  await fillRequired(page);
  await page.getByRole('button', { name: 'Send enrolment' }).click();
  await expect(page.getByRole('heading', { name: 'We have received the enrolment for Byron Lovelace.' })).toBeVisible();
  // The reply address is the guardian's own, named back to them; nothing else they typed is shown.
  await expect(page.getByText('The centre will contact you at ada@example.test.')).toBeVisible();
  await audit(page, 'enrol confirmation');
  const submitted = requests.filter(entry => entry.url === '/api/v1/lms/family_enrolments');
  expect(submitted).toHaveLength(1);
  expect(submitted[0]!.body).toEqual({ data: { guardian: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.test', relationship: 'PARENT' }, campus: north,
    privacyNoticeVersion: '2026-11-28', children: [{ firstName: 'Byron', lastName: 'Lovelace', dateOfBirth: '2016-12-10', yearLevel: 'Y4',
      consents: { AI_MARKING: false, MEDIA: false, COMMUNICATION: false } }] } });
  for (const entry of requests) { expect(entry.authorization).toBeUndefined(); expect(entry.devIdentity).toBeUndefined(); }
  expectOneAddressEach();
  expect((await context.cookies()).filter(cookie => !cookie.name.startsWith('__next'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('field errors name the problem, keep input and focus the error summary', async ({ page }) => {
  await page.goto('/enrol');
  await guardian(page).getByLabel(/^Last name/).fill('Lovelace');
  await guardian(page).getByRole('textbox', { name: /^Email/ }).fill('not-an-email');
  await page.getByRole('button', { name: 'Send enrolment' }).click();
  const summary = page.getByText('Check these details:');
  await expect(summary).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enter your first name.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enter a valid email address.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Choose a campus.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Confirm that you have read the privacy notice.' })).toBeVisible();
  await expect(page.locator(':focus')).toContainText('Check these details:');
  await expect(guardian(page).getByLabel(/^Last name/)).toHaveValue('Lovelace');
  expect(requests.filter(entry => entry.url.endsWith('enrolments'))).toHaveLength(0);
  await audit(page, 'enrol errors');
});

test('a rate-limited or failed submit keeps the details and explains calmly', async ({ page }) => {
  await page.goto('/enrol');
  await fillRequired(page);
  scenario = 'submit-429';
  await page.getByRole('button', { name: 'Send enrolment' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Too many attempts. Please try again later.' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Too many attempts' })).toHaveCount(0);
  await expect(guardian(page).getByLabel(/^First name/)).toHaveValue('Ada');
  await expect(page.getByLabel(/^Campus/)).toHaveValue(north);
  scenario = 'submit-503';
  await page.getByRole('button', { name: 'Send enrolment' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your details are still here' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Your details are still here' })).toHaveCount(0);
  await expect(guardian(page).getByLabel(/^Last name/)).toHaveValue('Lovelace');
  await audit(page, 'enrol submit unavailable');
  expectOneAddressEach();
});

test('a forwarded chain from the browser forwards no client address', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '198.51.100.1, 203.0.113.3' });
  await page.goto('/enrol');
  await expect(page.getByLabel(/^Campus/)).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  for (const entry of requests) expect(entry.forwarded).toBeUndefined();
});

test('closed and unavailable enrolment states are deliberate', async ({ page }) => {
  scenario = 'no-campuses';
  await page.goto('/enrol');
  await expect(page.getByText('Enrolment is not open at any campus right now.')).toBeVisible();
  scenario = 'reads-failed';
  await page.goto('/enrol');
  await expect(page.getByRole('status').filter({ hasText: 'Enrolment is unavailable right now.' })).toBeVisible();
  await expect(page.getByRole('status').getByRole('link', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Enrolment is unavailable' })).toHaveCount(0);
  await audit(page, 'enrol unavailable');
});

test('sign-in links to enrolment and the page has no horizontal scroll', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Enrol here' }).click();
  await expect(page).toHaveURL(/\/enrol$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('one family form enrols two children, one without an email (Phase 20 SC3)', async ({ page }) => {
  await page.goto('/enrol');
  await fillRequired(page);
  await child(page, 1).getByLabel(/AI-assisted marking/).check();
  await page.getByRole('button', { name: 'Add another child' }).click();
  await child(page, 2).getByLabel(/^First name/).fill('Annabella');
  await child(page, 2).getByLabel(/^Last name/).fill('Lovelace');
  await child(page, 2).getByLabel(/^Date of birth/).fill('2019-03-04');
  await child(page, 2).getByLabel(/^Year level/).selectOption('Y1');
  await child(page, 2).getByLabel(/Child's own email/).fill('annabella@example.test');
  await audit(page, 'enrol two children');
  await page.getByRole('button', { name: 'Send enrolment' }).click();
  await expect(page.getByRole('heading', { name: 'We have received the enrolment for Byron Lovelace and Annabella Lovelace.' })).toBeVisible();
  const submitted = requests.filter(entry => entry.url === '/api/v1/lms/family_enrolments');
  expect(submitted).toHaveLength(1);
  const children = (submitted[0]!.body as { data: { children: { firstName: string; email?: string; consents: Record<string, boolean> }[] } }).data.children;
  expect(children.map(row => [row.firstName, row.email, row.consents.AI_MARKING])).toEqual([['Byron', undefined, true], ['Annabella', 'annabella@example.test', false]]);
});

test('removing a child moves focus to the previous child (UI20-11)', async ({ page }) => {
  await page.goto('/enrol');
  await page.getByRole('button', { name: 'Add another child' }).click();
  await page.getByRole('button', { name: 'Remove child 2' }).click();
  await expect(page.getByRole('group', { name: /^Child 2/ })).toHaveCount(0);
  await expect(page.locator(':focus')).toHaveText(/^Child 1/);
});

test('the privacy notice states the retention periods (UI20-12)', async ({ page }) => {
  await page.goto('/enrol/privacy');
  await expect(page.getByRole('heading', { level: 1, name: "How we use and keep your family's information" })).toBeVisible();
  await expect(page.getByText(/24 months, then deleted automatically/)).toBeVisible();
  await audit(page, 'privacy notice');
});
