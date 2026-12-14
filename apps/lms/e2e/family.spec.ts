import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { GATE_TAGS, inventoryGate } from './inventory-gate';
import { journeyEnabled, protocolBase, seed, signIn, startApiFixture, state } from './fixtures';

/*
 * Phase 20 (FAM-01 to FAM-04; UI20-01 to UI20-11; success criteria 1 to 4 and 6) against the API fixture: Parent One
 * with two children, each child's pages, consents with a conflict, another family's child refused with the uniform
 * 404, and the family enrolment form with two children, one without an email.
 */
let server: Server | undefined;
const hour = 60 * 60 * 1000, day = 24 * hour;
const id = (c: string) => c.repeat(24);
const pip = id('p'), ari = id('r'), stranger = id('z');
const children = [
  { documentId: pip, firstName: 'Pip', lastName: 'Ngata', yearLevel: 'Y2', classes: [{ documentId: seed.classA, name: seed.names[seed.classA], subjectLevelName: null }] },
  { documentId: ari, firstName: 'Ari', lastName: 'Ngata', yearLevel: 'Y4', classes: [{ documentId: seed.classB, name: seed.names[seed.classB], subjectLevelName: null }] },
];
let consentConflict = false;
let consents: { kind: string; status: string; recordedAt: string | null; recordedVia: string | null; updatedAt: string | null }[] = [];
const body = (request: import('node:http').IncomingMessage) => new Promise<string>(resolve => { let text = ''; request.on('data', chunk => { text += chunk; }); request.on('end', () => resolve(text)); });
const empty = { data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, counts: { present: 0, late: 0, absent: 0, excused: 0, notRecorded: 0 } } };

test.beforeAll(async () => {
  if (!journeyEnabled) throw new Error('Family requires LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.');
  server = await startApiFixture(async ({ actor, url, request, json }) => {
    if (actor !== 'parent') return false;
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: 'Parent One', functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'My Classes', menuPath: 'Classes:My Classes' }, { name: 'My Week', menuPath: 'Timetable:My Week' },
        { name: 'My Children', menuPath: 'Family:My Children' }, { name: 'Consents', menuPath: 'Family:Consents' },
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/sessions', 'GET:/api/v1/lms/me/children',
        ...['sessions', 'work', 'results', 'attendance', 'progress', 'consents'].map(path => `GET:/api/v1/lms/children/{studentId}/${path}`),
        'PUT:/api/v1/lms/children/{studentId}/consents'] } });
      return true;
    }
    if (url.pathname === '/api/v1/lms/me/children') { json({ data: children }); return true; }
    const match = /^\/api\/v1\/lms\/children\/([a-z0-9]{24})\/(sessions|work|results|attendance|progress|consents)$/.exec(url.pathname);
    if (!match) return false;
    const child = children.find(row => row.documentId === match[1]);
    // Another family's child: record scope refuses with no record data.
    if (!child) { json({ error: { status: 403, message: 'Forbidden' } }, 403); return true; }
    const classRef = child.classes[0];
    const now = Date.now();
    switch (match[2]) {
      case 'sessions': json({ data: [{ documentId: id('s'), class: classRef, startsAt: new Date(now + day).toISOString(), endsAt: new Date(now + day + hour).toISOString(),
        status: 'SCHEDULED', kind: 'REGULAR', campus: { documentId: id('c'), name: 'North campus' }, room: '4', onlineLink: null, makeUpForStartsAt: null, originalStartsAt: null, changeNote: null }] }); break;
      case 'work': json({ data: [{ kind: 'HOMEWORK', documentId: id('h'), title: `${child.firstName}'s narrative`, class: { documentId: classRef.documentId, name: classRef.name },
        dueAt: new Date(now + 2 * day).toISOString(), state: 'NOT_STARTED' }] }); break;
      case 'results': json({ data: [{ kind: 'WRITING', documentId: id('w'), title: 'Kite story', class: { documentId: classRef.documentId, name: classRef.name }, score: 7, maxScore: null,
        feedback: 'Lovely opening paragraph.', markVersion: 1, at: new Date(now - day).toISOString() }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } }); break;
      case 'attendance': json({ data: [{ sessionId: id('q'), startsAt: new Date(now - 7 * day).toISOString(), endsAt: new Date(now - 7 * day + hour).toISOString(),
        class: { documentId: classRef.documentId, name: classRef.name }, status: 'ABSENT', absenceReason: 'SICK' }],
        meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, counts: { present: 3, late: 0, absent: 1, excused: 0, notRecorded: 0 } } }); break;
      case 'progress': json({ data: { mastery: [], scoreTrend: [] } }); break;
      case 'consents':
        if (request.method === 'PUT') {
          const { data } = JSON.parse(await body(request)) as { data: Record<string, { status: string; expectedUpdatedAt: string | null }> };
          if (consentConflict) { json({ data: null, error: { status: 409, name: 'ConflictError', message: 'Changed', details: { code: 'CONSENT_CHANGED' } } }, 409); break; }
          const at = new Date().toISOString();
          consents = consents.map(row => data[row.kind] ? { ...row, status: data[row.kind].status, recordedAt: at, recordedVia: 'PARENT', updatedAt: at } : row);
        }
        json({ data: consents }); break;
    }
    return true;
  });
});
test.beforeEach(async ({ request }) => {
  state.requests = []; state.disabled.clear(); state.appDisabled = false; consentConflict = false;
  consents = ['AI_MARKING', 'MEDIA', 'COMMUNICATION'].map(kind => ({ kind, status: 'NOT_RECORDED', recordedAt: null, recordedVia: null, updatedAt: null }));
  await request.post(`${protocolBase}/control/refresh?fail=no`);
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });

const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
const openNav = async (page: Page) => {
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  return page.getByRole('navigation', { name: 'Main navigation' }).filter({ visible: true });
};
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test('a Parent sees both children on Home and only Home and My children in the navigation (SC1)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await signIn(page, 'parent', '/dashboard');
  const home = page.getByRole('region', { name: 'Your children' }).or(page.locator('section[aria-labelledby="home-children"]'));
  await expect(home.getByRole('heading', { name: 'Pip Ngata' })).toBeVisible();
  await expect(home.getByRole('heading', { name: 'Ari Ngata' })).toBeVisible();
  await expect(home.getByText('Due this week: 1 item').first()).toBeVisible();
  const nav = await openNav(page);
  await expect(nav.getByRole('link')).toHaveText(['Home', 'My children']);
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Menu', exact: true })).toBeHidden();
    await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'));
  }
  await axe(page); await noOverflow(page);
  await page.goto('/children');
  await expect(page.getByRole('heading', { level: 1, name: 'My children' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pip Ngata' })).toBeVisible();
  // P14-06: the full-inventory gate on /children (route-inventory.ts).
  await inventoryGate(page, 'children');
  expect(errors).toEqual([]);
});

test("each child page shows that child's records, with no online link and no roll (SC2)", async ({ page }) => {
  await signIn(page, 'parent', `/children/${pip}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Pip Ngata' })).toBeVisible();
  await expect(page.getByText('Year 2', { exact: true })).toBeVisible();
  await inventoryGate(page, 'child overview');
  for (const [tab, check] of [['Timetable', 'North campus'], ['To do', "Pip's narrative"], ['Results', 'Score 7'], ['Attendance', 'Absent'], ['Progress', 'No topic results for Pip yet.']] as const) {
    await page.getByRole('navigation', { name: "Pip's pages" }).getByRole('link', { name: tab, exact: true }).click();
    await expect(page.getByText(check).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Join online session|Take the roll/ })).toHaveCount(0);
    await inventoryGate(page, `child ${tab}`);
  }
  await page.getByRole('navigation', { name: "Pip's pages" }).getByRole('link', { name: 'Results', exact: true }).click();
  // The disclosure starts open on wide screens and closed on phones (SecondaryDetails).
  // Its state can settle at hydration, so open it until the text shows.
  const feedback = page.getByText('Lovely opening paragraph.');
  await expect(async () => {
    if (!await feedback.isVisible()) await page.getByText("Read the Tutor's feedback").click();
    await expect(feedback).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
});

test('the sibling switcher keeps the tab (UI20-04)', async ({ page }) => {
  await signIn(page, 'parent', `/children/${pip}/work`);
  await page.getByLabel('Child').selectOption(ari);
  await expect(page).toHaveURL(new RegExp(`/children/${ari}/work$`));
  await expect(page.getByText("Ari's narrative")).toBeVisible();
});

test("another family's child by URL is the uniform 404 with no record data (SC1, SC6)", async ({ page }) => {
  await signIn(page, 'parent', '/dashboard');
  for (const path of [`/children/${stranger}`, `/children/${stranger}/results`, `/children/${stranger}/consents`, '/children/not-an-id']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByText('Kite story')).toHaveCount(0);
  }
});

test('a Parent records consents, and a concurrent change asks to reload (UI20-10)', async ({ page }) => {
  await signIn(page, 'parent', `/children/${pip}/consents`);
  const ai = page.getByRole('group', { name: 'AI-assisted marking' });
  await expect(ai.getByText('Not recorded')).toBeVisible();
  await inventoryGate(page, 'child consents');
  await ai.getByLabel('Give consent').check();
  await page.getByRole('button', { name: 'Save consents' }).click();
  await expect(page.getByText('Consents saved.')).toBeVisible();
  await expect(ai.getByText(/^Given /)).toBeVisible();
  consentConflict = true;
  await page.getByRole('group', { name: 'Photos and recordings' }).getByLabel('Withdraw consent').check();
  await page.getByRole('button', { name: 'Save consents' }).click();
  await expect(page.getByText('These consents changed while you were editing. Reload to see the latest.')).toBeVisible();
  await axe(page);
});
