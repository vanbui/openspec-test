import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { journeyEnabled, protocolBase, seed, signIn, startApiFixture, state } from './fixtures';

/*
 * Phase 19 (SCH-01 to SCH-05; UI19-01 to UI19-09; success criteria 1 to 5): the week view with a cancelled, a moved
 * and a make-up session, the Tutor roll on a phone, and the Student's attendance, against the API fixture. Tutor
 * Analyst (class B) is refused class A's roll with the same 404 as a missing session.
 */
type Scenario = 'normal' | 'conflict' | 'failure' | 'empty';
let scenario: Scenario = 'normal';
let server: Server | undefined;
const hour = 60 * 60 * 1000, day = 24 * hour;
const id = (c: string) => c.repeat(24);
const open = id('o'), cancelled = id('x'), moved = id('v'), makeUp = id('u'), foreign = id('f');
const students = Array.from({ length: 20 }, (_, index) => ({ documentId: `s${'abcdefghijklmnopqrst'[index]}`.repeat(12), displayName: `Student ${String(index + 1).padStart(2, '0')}` }));
const rollPuts: unknown[] = [];

/** Sessions relative to the real clock, because the app renders with the real clock. */
function sessions() {
  const now = Date.now();
  const row = (documentId: string, classId: string, start: number, over: Record<string, unknown> = {}) => ({ documentId,
    class: { documentId: classId, name: seed.names[classId], subjectLevelName: null },
    startsAt: new Date(start).toISOString(), endsAt: new Date(start + hour).toISOString(), status: 'SCHEDULED', kind: 'REGULAR',
    campus: { documentId: id('c'), name: 'North campus' }, room: '4', onlineLink: null, makeUpForStartsAt: null, originalStartsAt: null, changeNote: null, ...over });
  return [
    row(open, seed.classA, now - 10 * 60 * 1000, { campus: null, room: null, onlineLink: 'https://meet.example.test/maths-a' }),
    row(cancelled, seed.classA, now + day, { status: 'CANCELLED', changeNote: 'Staff training day' }),
    row(moved, seed.classA, now + 2 * day, { originalStartsAt: new Date(now + 2 * day - 3 * hour).toISOString(), changeNote: 'Room change' }),
    row(makeUp, seed.classA, now + 3 * day, { kind: 'MAKE_UP', makeUpForStartsAt: new Date(now + day).toISOString() }),
    row(foreign, seed.classB, now + day + 2 * hour),
  ];
}
const linkedTo = (actor: string) => actor === 'tutor' || actor === 'student-one' ? seed.classA : actor === 'tutor-analyst' || actor === 'student-two' ? seed.classB : undefined;
let saved: Record<string, { status: string; absenceReason: string | null; note: string | null; recordedAt: string }> = {};
let savedAt: string | null = null;

test.beforeAll(async () => {
  if (!journeyEnabled) throw new Error('Timetable requires LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1.');
  server = await startApiFixture(async ({ actor, url, request, json }) => {
    const tutor = actor === 'tutor' || actor === 'tutor-analyst';
    const student = actor === 'student-one' || actor === 'student-two';
    if (url.pathname === '/api/v1/me/access') {
      json({ data: { displayName: 'Timetable fixture person', functions: [
        { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'My Classes', menuPath: 'Classes:My Classes' }, { name: 'My Week', menuPath: 'Timetable:My Week' },
        ...(student ? [{ name: 'My Attendance', menuPath: 'Timetable:My Attendance' }] : []),
        ...(tutor ? [{ name: 'Marking', menuPath: 'Marking:Marking' }, { name: 'Roll', menuPath: 'Timetable:Roll' }] : []),
      ], operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules',
        'GET:/api/v1/lms/sessions', ...(student ? ['GET:/api/v1/lms/attendance'] : []),
        ...(tutor ? ['GET:/api/v1/lms/writing_submissions/counts', 'GET:/api/v1/lms/sessions/{sessionId}/roll', 'PUT:/api/v1/lms/sessions/{sessionId}/roll'] : [])] } });
      return true;
    }
    if (url.pathname === '/api/v1/lms/sessions') {
      if (scenario === 'failure') { json({}, 503); return true; }
      const from = Date.parse(`${url.searchParams.get('from')}T00:00:00+11:00`), to = Date.parse(`${url.searchParams.get('to')}T23:59:59+11:00`);
      const classId = linkedTo(actor);
      json({ data: scenario === 'empty' ? [] : sessions().filter(row => row.class.documentId === classId && Date.parse(row.startsAt) >= from && Date.parse(row.startsAt) <= to) });
      return true;
    }
    const roll = /^\/api\/v1\/lms\/sessions\/([a-z0-9]{24})\/roll$/.exec(url.pathname);
    if (roll) {
      const session = sessions().find(row => row.documentId === roll[1]);
      if (actor !== 'tutor' || !session || session.class.documentId !== seed.classA) { json({ error: { status: 403, message: 'Forbidden' } }, 403); return true; }
      if (request.method === 'PUT') {
        const body = await new Promise<string>(resolve => { let text = ''; request.on('data', chunk => { text += chunk; }); request.on('end', () => resolve(text)); });
        const { data } = JSON.parse(body) as { data: { expectedUpdatedAt: string | null; entries: { studentId: string; status: string; absenceReason?: string | null; note?: string | null }[] } };
        rollPuts.push(data);
        if (scenario === 'conflict' || data.expectedUpdatedAt !== savedAt) { json({ data: null, error: { status: 409, name: 'ConflictError', message: "This roll can't be changed now.", details: { code: 'ROLL_CHANGED' } } }, 409); return true; }
        savedAt = new Date().toISOString();
        for (const entry of data.entries) saved[entry.studentId] = { status: entry.status, absenceReason: entry.absenceReason ?? null, note: entry.note ?? null, recordedAt: savedAt };
      }
      json({ data: { session, rollOpen: session.status === 'SCHEDULED', updatedAt: savedAt,
        entries: students.map(person => ({ student: person, attendance: saved[person.documentId] ?? null })) } });
      return true;
    }
    if (url.pathname === '/api/v1/lms/attendance') {
      if (actor !== 'student-one') { json({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, counts: { present: 0, late: 0, absent: 0, excused: 0, notRecorded: 0 } } }); return true; }
      const at = (offset: number) => new Date(Date.now() - offset * day).toISOString();
      const end = (offset: number) => new Date(Date.now() - offset * day + hour).toISOString();
      json({ data: [
        { sessionId: id('p'), startsAt: at(7), endsAt: end(7), class: { documentId: seed.classA, name: seed.names[seed.classA] }, status: 'ABSENT', absenceReason: 'SICK' },
        { sessionId: id('q'), startsAt: at(14), endsAt: end(14), class: { documentId: seed.classA, name: seed.names[seed.classA] }, status: 'PRESENT', absenceReason: null },
      ], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 2 }, counts: { present: 1, late: 0, absent: 1, excused: 0, notRecorded: 1 } } });
      return true;
    }
    if (url.pathname === '/api/v1/lms/writing_submissions/counts') { json({ data: { submitted: 0, unreleased: 0, released: 0, toMark: 0, readyToPublish: 0 } }); return true; }
    return false;
  });
});
test.beforeEach(async ({ request }) => {
  scenario = 'normal'; state.requests = []; state.disabled.clear(); state.appDisabled = false; saved = {}; savedAt = null; rollPuts.length = 0;
  await request.post(`${protocolBase}/control/refresh?fail=no`);
});
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });

const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
const openNav = async (page: Page) => {
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  return page.getByRole('navigation', { name: 'Main navigation' }).filter({ visible: true });
};

test('a Student sees the week with a cancelled, a moved and a make-up session (SC1 to SC3)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await signIn(page, 'student-one', '/dashboard');
  const nav = await openNav(page);
  await nav.getByRole('link', { name: 'Timetable', exact: true }).click();
  await expect(page).toHaveURL(/\/timetable$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Timetable' })).toBeVisible();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 2 }).first()).toHaveText(/^Today · /);
  await expect(main.getByRole('link', { name: /Join online session/ })).toHaveAttribute('href', 'https://meet.example.test/maths-a');
  // The rest of the week may fall into next week; read the next week too when needed.
  const all = async () => (await main.innerText()) + (await (async () => {
    await page.getByRole('link', { name: 'Next week' }).click(); await expect(page).toHaveURL(/week=/);
    const text = await page.getByRole('main').innerText(); await page.goto('/timetable'); return text;
  })());
  const text = await all();
  expect(text).toContain('Cancelled');
  expect(text).toContain('Staff training day');
  expect(text).toContain('Moved');
  expect(text).toMatch(/Moved from \w+day \d{1,2}:\d{2} [ap]m/);
  expect(text).toContain('Make-up');
  expect(text).toMatch(/Make-up for \w+day \d{1,2} \w+/);
  expect(text).not.toContain('Year 6 English B');
  await axe(page);
  await inventoryGate(page, 'timetable');
  await expect((await openNav(page)).locator('[aria-current="page"]')).toHaveText('Timetable');
  expect(errors).toEqual([]);
});

test('Home shows the next class and the changes to the timetable (SC2, UI19-09)', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  const next = page.getByRole('region', { name: 'Next class' });
  await expect(next.getByRole('link', { name: seed.names[seed.classA] })).toBeVisible();
  const changes = page.getByRole('region', { name: 'Changes to your timetable' });
  await expect(changes).toContainText('Cancelled');
  await expect(changes).toContainText('Make-up');
  await expect(changes.getByRole('link', { name: 'Full timetable' })).toHaveAttribute('href', '/timetable');
});

test('the week view has honest empty and failure states, and refuses a week that is not a Monday', async ({ page }) => {
  await signIn(page, 'student-one', '/timetable');
  scenario = 'empty';
  await page.goto('/timetable');
  await expect(page.getByText('No sessions this week.')).toBeVisible();
  scenario = 'failure';
  await page.goto('/timetable');
  await expect(page.getByText("We couldn't load your timetable. Try again.")).toBeVisible();
  scenario = 'normal';
  expect((await page.goto('/timetable?week=2026-12-02'))?.status()).toBe(404);
});

test('a Tutor takes the roll for 20 Students on a phone in under a minute (SC4)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The roll timing is a phone check (375 px).');
  await signIn(page, 'tutor', '/timetable');
  const started = Date.now();
  await page.getByRole('link', { name: /^Take the roll for/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Roll' })).toBeVisible();
  await expect(page.getByRole('radiogroup')).toHaveCount(20);
  await page.getByRole('button', { name: 'Mark everyone present' }).click();
  await page.getByRole('radiogroup', { name: /Student 03/ }).getByRole('radio', { name: 'Absent' }).click();
  await page.getByLabel('Reason').first().selectOption('SICK');
  await page.getByRole('radiogroup', { name: /Student 11/ }).getByRole('radio', { name: 'Late' }).click();
  await page.getByRole('radiogroup', { name: /Student 17/ }).getByRole('radio', { name: 'Excused' }).click();
  await page.getByLabel('Reason').nth(1).selectOption('APPOINTMENT');
  await page.getByRole('button', { name: 'Save roll' }).click();
  await expect(page.getByText(/^Roll saved/)).toBeVisible();
  expect(Date.now() - started).toBeLessThan(60_000);
  const body = rollPuts.at(-1) as { entries: { status: string; absenceReason: string | null }[] };
  expect(body.entries).toHaveLength(20);
  expect(body.entries.filter(entry => entry.status === 'PRESENT')).toHaveLength(17);
  expect(body.entries.filter(entry => entry.status !== 'PRESENT').map(entry => [entry.status, entry.absenceReason])).toEqual([['ABSENT', 'SICK'], ['LATE', null], ['EXCUSED', 'APPOINTMENT']]);
  // Every target is at least 44 px tall at 375 px.
  for (const radio of await page.getByRole('radiogroup', { name: /Student 01/ }).getByRole('radio').all()) expect((await radio.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await axe(page);
  await inventoryGate(page, 'roll');
});

test('a roll someone else changed is never overwritten', async ({ page }) => {
  await signIn(page, 'tutor', `/timetable/sessions/${open}/roll`);
  scenario = 'conflict';
  await page.getByRole('radiogroup', { name: /Student 01/ }).getByRole('radio', { name: 'Present' }).click();
  await page.getByRole('button', { name: 'Save roll' }).click();
  await expect(page.getByText('Someone else changed this roll. Reload to see their changes.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload roll' })).toBeVisible();
});

test('a cancelled session has a closed, read-only roll', async ({ page }) => {
  await signIn(page, 'tutor', `/timetable/sessions/${cancelled}/roll`);
  await expect(page.getByText('The roll for this session is closed.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save roll' })).toHaveCount(0);
});

test('Tutor Analyst and Students cannot open Tutor One’s roll', async ({ page }) => {
  await signIn(page, 'tutor-analyst', '/timetable');
  await expect(page.getByRole('main')).not.toContainText(seed.names[seed.classA]);
  expect((await page.goto(`/timetable/sessions/${open}/roll`))?.status()).toBe(404);
  await expect(page.getByText(/Student 0\d/)).toHaveCount(0);
});

test('a Student reads their own attendance on its page and on the class page (SC5)', async ({ page }) => {
  await signIn(page, 'student-one', '/attendance');
  await expect(page.getByRole('heading', { level: 1, name: 'Attendance' })).toBeVisible();
  await expect(page.getByText('Present 1 · Late 0 · Absent 1 · Excused 0 · Not recorded 1')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Attendance' }).getByText('Absent – Sick')).toBeVisible();
  await axe(page);
  await inventoryGate(page, 'attendance');
  await page.goto(`/classes/${seed.classA}`);
  const section = page.getByRole('region', { name: 'Your attendance' });
  await expect(section).toContainText('Attended 1 of 2 sessions');
  await expect(section.getByRole('link', { name: 'All attendance' })).toHaveAttribute('href', `/attendance?classId=${seed.classA}`);
  await expect(page.getByRole('region', { name: 'Sessions' })).toContainText(seed.names[seed.classA]);
});

// Phase evidence only: runs when LMS_PHASE_SCREENSHOT_DIR names an absolute evidence directory.
test('screenshots: Phase 19 timetable, roll and attendance', async ({ page }, info) => {
  const directory = process.env.LMS_PHASE_SCREENSHOT_DIR;
  test.skip(!directory, 'Set LMS_PHASE_SCREENSHOT_DIR to capture phase evidence.');
  const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await signIn(page, 'student-one', '/timetable');
  for (const [name, path] of [['student-timetable', '/timetable'], ['student-attendance', '/attendance'], ['student-home', '/dashboard']] as const) {
    await page.goto(path); await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__${name}.png`, fullPage: true, animations: 'disabled' });
  }
  await page.context().clearCookies();
  await signIn(page, 'tutor', `/timetable/sessions/${open}/roll`);
  await page.getByRole('button', { name: 'Mark everyone present' }).click();
  await page.screenshot({ path: `${directory}/${theme}__${info.project.name}__tutor-roll.png`, fullPage: true, animations: 'disabled' });
  expect(errors).toEqual([]);
});
