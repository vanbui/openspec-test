import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type APIRequestContext, type FileChooser, type Locator, type Page } from '@playwright/test';

import { strapiHealthUrl } from './harness-urls';
import { escapeRegExp, expectReadsAsFabricated, type RawMethod } from './helpers/journey-guards';
import { expectCaptureIdentity, expectCaptureWiring, waitForCapturedMail } from './helpers/mail-capture';
import { signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { closeActors, expectAccessible, isoDateFromToday, keptToastWith, newActorPage } from './helpers/response-journey';
import { strapiRequest, type Persona } from './helpers/strapi-api';

/*
 * Phase 20's phase spec (plan 20-23; D-30; SC1, SC3 to SC6; 20-UI-SPEC §2 to §7, §11, §13, §14, §17): what the post-demo
 * journey does not prove, on 20-14's fixtures, which the start-up run reconciles to today and reminds about at every
 * Strapi start (TREATMENT_REMINDER_FIXTURE): Maya is the risk owner and Morgan Lee the treatment owner of a treatment due
 * in three days, one overdue by two and one due in thirty, and Maya owns an accepted risk whose review is due in three
 * days, a decision that has waited eight days and the history fixture. Every test runs in the desktop project; the
 * owner-view test runs at 1440 and at 375 through page.setViewportSize (ruling 7). Reminders are named by their sentence
 * and record number only, never by an unread count. The tests run in this file's order, the date changes of SC5 last.
 */

const FIXTURE = {
  trackingAssessmentNumber: 'ASM-E2E-P20-TRACK-001',
  trackingRequestTitle: 'Phase 20 treatment reminders',
  due: 'RSK-E2E-P20-DUE3-001',
  overdue: 'RSK-E2E-P20-OVERDUE2-001',
  later: 'RSK-E2E-P20-LATER30-001',
  review: 'RSK-E2E-P20-REVIEW3-001',
  waiting: 'RSK-E2E-P20-WAITING-001',
  waitingAssessmentNumber: 'ASM-E2E-P20-WAITING-001',
  history: 'RSK-E2E-P20-HISTORY-001',
} as const;

const MORGANS = [FIXTURE.due, FIXTURE.overdue, FIXTURE.later] as const;
const MAYAS = [FIXTURE.due, FIXTURE.overdue, FIXTURE.later, FIXTURE.review, FIXTURE.waiting, FIXTURE.history] as const;
const MORGAN_EMAIL = 'morgan.lee@idambox.com';
const MAYA_EMAIL = 'maya.requestor@idambox.com';
const attachmentFixtures = join(__dirname, '..', '..', 'backend', 'tests', 'fixtures', 'attachments');
/* The presses and fills fail within 15 s rather than waiting out the test's budget. */
const ACT = { timeout: 15_000 } as const;

/* A calendar date as the tracking surfaces and the reminder email write it (X-3: `12 Mar 2027`; UTC). */
const shortDate = (iso: string) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

const main = (page: Page) => page.getByRole('main');

/**
 * Presses `button` until `target` shows: straight after a navigation the page may not have hydrated, so a lost press is
 * pressed again, and a press that landed is never repeated (TE-04).
 */
async function pressUntilVisible(button: Locator, target: Locator, message: string): Promise<void> {
  await expect(async () => {
    if (!(await target.isVisible())) await button.click({ timeout: 2_000 });
    await expect(target).toBeVisible({ timeout: 3_000 });
  }, message).toPass({ timeout: 30_000 });
}

/** A list's authoritative total, as DataTable writes it (`{n} results` or the list's own noun). */
async function listTotal(page: Page, noun: RegExp = /results?/): Promise<number> {
  const output = main(page).locator('output').filter({ hasText: new RegExp(`^[\\d,]+ ${noun.source}$`) }).first();
  await expect(output, 'the list shows its total').toBeVisible();
  const total = Number.parseInt(((await output.textContent()) ?? '').replace(/,/g, ''), 10);
  expect(Number.isSafeInteger(total), 'the total is a whole number').toBe(true);
  return total;
}

/** A link's figure, as the figure cells and Used in rows write it. */
async function figureOf(link: Locator): Promise<number> {
  const text = ((await link.textContent(ACT)) ?? '').replace(/,/g, '');
  const value = Number.parseInt(text.match(/(\d+)\s*$/)?.[1] ?? text.match(/^\s*(\d+)/)?.[1] ?? '', 10);
  expect(Number.isSafeInteger(value) && value > 0, `the figure “${text.trim()}” is a non-zero count`).toBe(true);
  return value;
}

/** The row of My risks and treatments for `riskNumber`: the table's row from 768px, otherwise its card (§2.2, §2.3). */
function myRiskRow(page: Page, riskNumber: string): Locator {
  const link = page.getByRole('link', { name: riskNumber, exact: true });
  return (page.viewportSize()?.width ?? 1440) < 768
    ? main(page).getByRole('list', { name: 'My risks and treatments', exact: true }).getByRole('listitem').filter({ has: link })
    : main(page).getByRole('table', { name: 'My risks and treatments', exact: true }).getByRole('row').filter({ has: link });
}

type MyRisk = { id: string; riskNumber: string | null; tracking: { dueState: string; resolveDate: string | null } | null };

/*
 * The number every 20-14 fixture risk begins with. The specs before this file in a full run give Maya and Morgan Lee
 * risks of their own in the same database, so a list is searched by it wherever a test reads only the fixtures.
 */
const FIXTURE_SEARCH = 'RSK-E2E-P20';

/**
 * The person's own fixture risks as the API lists them, open and closed (D-21), searched by FIXTURE_SEARCH: the risks
 * other specs gave them never fill the page or join a comparison of the fixtures.
 */
async function myRisks(api: APIRequestContext, identity: Persona): Promise<MyRisk[]> {
  const items: MyRisk[] = [];
  for (const show of ['open', 'closed'] as const) {
    const list = await strapiRequest(api, { identity, method: 'GET', path: `/v1/my_risks?show=${show}&q=${encodeURIComponent(FIXTURE_SEARCH)}&pageSize=100` });
    expect(list.status, `${identity} reads their ${show} risks`).toBe(200);
    items.push(...((list.json as { data?: MyRisk[] } | null)?.data ?? []));
  }
  return items;
}

/** A fixture risk's id, as its treatment owner or risk owner lists it. */
async function riskIdOf(api: APIRequestContext, identity: Persona, riskNumber: string): Promise<string> {
  const id = (await myRisks(api, identity)).find((item) => item.riskNumber === riskNumber)?.id;
  expect(typeof id, `${identity} lists ${riskNumber}`).toBe('string');
  return id as string;
}

/**
 * A fixture risk's resolve date as the API serves it. 20-review E2E-09: the start-up run dates the fixtures, and reminds
 * about them, at Strapi's start, which a UTC midnight may separate from the test; so a test reads the date it expects
 * back from the fixture, never from today.
 */
function fixtureResolveDate(items: readonly MyRisk[], riskNumber: string): string {
  const date = items.find((item) => item.riskNumber === riskNumber)?.tracking?.resolveDate;
  expect(date, `${riskNumber}’s resolve date, as dated at Strapi’s start`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  return date as string;
}

type ServedNotification = { kind: string; sentence: string; recordNumber: string; notifiedAt: string };

/**
 * Every notification the person holds (19.1's list, newest first), read in pages of 50 to the last: in a full run the
 * specs before this file notify the same people, so a start-up reminder may sit on any page.
 */
async function notificationsOf(api: APIRequestContext, identity: Persona): Promise<ServedNotification[]> {
  const all: ServedNotification[] = [];
  for (let page = 1; page <= 40; page += 1) {
    const read = await strapiRequest(api, { identity, method: 'GET', path: `/v1/notifications?view=all&pageSize=50&page=${page}` });
    expect(read.status, `${identity} reads their notifications`).toBe(200);
    const items = (read.json as { data?: ServedNotification[] } | null)?.data ?? [];
    all.push(...items);
    if (items.length < 50) return all;
  }
  throw new Error(`NOTIFICATIONS_UNREAD_TO_THE_END:${identity}`);
}

/**
 * The item of `sentence`, about `recordNumber`, in the person's notification centre (All), paged through with the
 * centre's own Next page: the list is newest first, and in a full run newer notifications from the specs before this
 * file may push a start-up reminder off the first page. A press that lands before hydration is pressed again; a repeated
 * press asks for the same next page, so none is skipped.
 */
async function findInNotificationCentre(page: Page, sentence: string, recordNumber: string, message: string): Promise<Locator> {
  await page.goto('/app/notifications');
  await expect(page.getByRole('heading', { level: 1, name: 'Notifications', exact: true })).toBeVisible();
  const list = main(page).getByRole('list', { name: 'All notifications', exact: true });
  const pageOf = (pageNumber: number) => main(page).locator('output').filter({ hasText: new RegExp(`^Page ${pageNumber} of \\d+$`) });
  for (let pageNumber = 1; pageNumber <= 40; pageNumber += 1) {
    await expect(pageOf(pageNumber), `${message}: the notification centre shows page ${pageNumber}`).toBeVisible();
    await expect(list).toBeVisible();
    const item = list.getByRole('listitem').filter({ hasText: sentence }).filter({ hasText: recordNumber });
    if (await item.count() > 0) return item;
    const pages = Number.parseInt(((await pageOf(pageNumber).textContent()) ?? '').match(/of (\d+)$/)?.[1] ?? '', 10);
    if (!(pageNumber < pages)) break;
    await pressUntilVisible(main(page).getByRole('button', { name: 'Next page', exact: true }), pageOf(pageNumber + 1), `${message}: page ${pageNumber + 1} opens`);
  }
  throw new Error(`${message}: NOTIFICATION_MISSING:${recordNumber}`);
}

/** Opens the owner page of `riskNumber` from the person's own list, searched by its number. */
async function openOwnerPage(page: Page, riskNumber: string): Promise<void> {
  await page.goto(`/app/my-risks?q=${encodeURIComponent(riskNumber)}`);
  await expect(page.getByRole('heading', { level: 1, name: 'My risks and treatments', exact: true })).toBeVisible();
  await myRiskRow(page, riskNumber).getByRole('link', { name: riskNumber, exact: true }).click(ACT);
  await expect(page.getByRole('heading', { level: 1, name: riskNumber, exact: true })).toBeVisible();
}

/** The analyst's alert row for `identifier` on the alert list, paged through (analyst-insights.spec.ts's reader). */
async function findAlertRow(page: Page, identifier: string): Promise<Locator> {
  const table = page.getByRole('table', { name: 'Alerts' });
  for (let pageNumber = 1; pageNumber <= 20; pageNumber += 1) {
    await expect(page.getByText(new RegExp(`^Page ${pageNumber} of \\d+$`)), `ALERTS_PAGE_${pageNumber}_RENDERED`).toBeVisible();
    await expect(table).toBeVisible();
    const row = table.getByRole('row').filter({ has: page.getByRole('link', { name: identifier, exact: true }) });
    if (await row.count() > 0) return row.first();
    const next = page.getByRole('button', { name: 'Next page' });
    if (await next.isDisabled()) break;
    await next.click(ACT);
  }
  throw new Error(`ALERT_FIXTURE_ROW_MISSING:${identifier}`);
}

/** The Change resolve date sheet (§4.4): a new date and a reason, applied from the owner page as the risk owner. */
async function changeResolveDate(page: Page, riskNumber: string, date: string, reason: string, line: string): Promise<void> {
  const sheet = page.getByRole('dialog', { name: `Change the resolve date for ${riskNumber}`, exact: true });
  await pressUntilVisible(page.locator('#treatment').getByRole('button', { name: 'Change resolve date', exact: true }), sheet, `${riskNumber}: the date sheet opens`);
  await sheet.getByLabel('New resolve date', { exact: true }).fill(date, ACT);
  await sheet.getByLabel('Reason for the change', { exact: true }).fill(reason, ACT);
  await expect(sheet.getByText(line, { exact: true }), `${riskNumber}: the sheet says “${line}”`).toBeVisible();
  await expectAccessible(page, `${riskNumber}: the date sheet`);
  await sheet.getByRole('button', { name: 'Change resolve date', exact: true }).click(ACT);
  await expect(sheet).toBeHidden();
  await expect(keptToastWith(page, `Resolve date for ${riskNumber} moved to ${shortDate(date)}.`), `${riskNumber}: the date is moved`).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  const health = await request.get(strapiHealthUrl);
  if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
});

/*
 * SC1 (D-22, D-23; 20-UI-SPEC §6.1, §9.3, §10): View: Project and View: BAU hold only their type, each total equal to
 * its rows; the analyst Home's By assessment type figure and the exposure report's by-type Total each open the register
 * with exactly as many Risks.
 */
test('P20_SC1: the type views hold only their type, and the by-type figures equal the register', async ({ page }) => {
  await signInAs(page, 'Security Analyst');
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [view, pillText] of [['Project', 'View: Project'], ['BAU', 'View: BAU']] as const) {
    await page.goto('/app/risks?pageSize=50');
    const pill = main(page).getByRole('button', { name: /^View: / });
    await expect(pill).toHaveText(/View: Standard/);
    const item = page.getByRole('menuitemradio', { name: view, exact: true });
    await pressUntilVisible(pill, item, `SC1: the views menu opens for ${view}`);
    await item.click(ACT);
    await expect(page, `SC1: View: ${view} writes its type into the address`).toHaveURL(new RegExp(`assessmentType=${view}`));
    await expect(pill).toHaveText(new RegExp(escapeRegExp(pillText)));
    await expect(page.getByText(`Assessment type: ${view}`, { exact: true }), `SC1: View: ${view}’s chip`).toBeVisible();
    const total = await listTotal(page);
    const table = page.getByRole('table', { name: 'Risk Register results' });
    const rows = table.locator('tbody tr');
    /*
     * 20-review E2E-08: neither view may be proved on an empty list. View: Project holds the released fixtures (20-14);
     * View: BAU holds the Phase 7 risks under assessment and the seeded released BAU risk, the register's whole scope.
     */
    expect(total, `SC1: View: ${view} holds Risks, so its rows prove the filter`).toBeGreaterThan(0);
    await expect(rows, `SC1: View: ${view} shows its ${total} Risks, as many as its rows`).toHaveCount(Math.min(total, 50));
    const headers = await table.getByRole('columnheader').allTextContents();
    const typeColumn = headers.findIndex((header) => header.includes('Assessment type'));
    expect(typeColumn, `SC1: View: ${view} shows the Assessment type column`).toBeGreaterThanOrEqual(0);
    const types = await rows.evaluateAll((records, column) => records.map((record) => record.querySelectorAll('td, th')[column]?.textContent?.trim() ?? ''), typeColumn);
    expect(new Set(types), `SC1: every row of View: ${view} is a ${view} Risk`).toEqual(new Set([view]));
  }
  // The analyst Home's Risk exposure: By assessment type, Project, All ratings.
  await page.goto('/app');
  const exposure = page.getByRole('region', { name: 'Risk exposure', exact: true });
  await expect(exposure.getByRole('heading', { level: 3, name: 'By assessment type', exact: true })).toBeVisible();
  const byType = exposure.getByRole('table', { name: 'Released open Risks by assessment type' });
  const homeFigure = byType.locator('a[href*="assessmentType=Project"]:not([href*="residualRating"])');
  await expect(homeFigure, 'SC1: the Home’s Project figure links to the register').toHaveCount(1);
  const homeCount = await figureOf(homeFigure);
  await homeFigure.click(ACT);
  await expect(page).toHaveURL(/\/app\/risks\?.*assessmentType=Project/);
  expect(await listTotal(page), 'SC1: the Home’s Project figure equals the register it opens (X-10)').toBe(homeCount);

  // The exposure report's Residual rating by assessment type: Project's Total.
  await page.goto('/app/reports/risk-exposure');
  const section = page.locator('[data-slot="report-section"]').filter({ has: page.getByRole('heading', { name: 'Residual rating by assessment type', exact: true }) });
  // The section draws its table from 768px and its cards below; the figure is read where it shows.
  const reportFigures = section.locator('a[href*="assessmentType=Project"]:not([href*="residualRating"])').filter({ visible: true });
  await expect(reportFigures.first(), 'SC1: the report’s Project Total links to the register').toBeVisible();
  const reportHrefs = new Set(await reportFigures.evaluateAll((links) => links.map((link) => link.getAttribute('href'))));
  expect(reportHrefs.size, 'SC1: the report’s Project Total is one figure').toBe(1);
  const reportFigure = reportFigures.first();
  const reportCount = await figureOf(reportFigure);
  expect(reportCount, 'SC1: the report and the Home count the same Project Risks').toBe(homeCount);
  await reportFigure.click(ACT);
  await expect(page).toHaveURL(/\/app\/risks\?.*assessmentType=Project/);
  expect(await listTotal(page), 'SC1: the report’s Project Total equals the register it opens (X-10)').toBe(reportCount);
});

/*
 * SC3 (D-20, D-21; 20-UI-SPEC §2): Maya, the fixtures' risk owner, sees her risks with their treatments, the review due
 * and the decision waiting; Morgan Lee, a treatment owner on no assessment of his own, sees only his three treatments,
 * each with its resolve date, and none of Maya's. At 1440 and at 375. 20-review E2E-03: that Maya sees nothing of the
 * post-demo journey is proved in the journey itself (PD20-07), after its risks exist: this file runs before it.
 *
 * In a full run the specs before this file (contest-points.spec.ts) name Morgan on risks of their own in the same
 * database, so each list is searched by the fixtures' number (FIXTURE_SEARCH), which matches every fixture risk, Maya's
 * included: Morgan's search holds exactly his three treatments, and so never one of Maya's.
 */
test('P20_SC3: Maya and Morgan Lee each see only their own risks and treatments @journey', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const maya = (await myRisks(request, 'Maya')).map((item) => item.riskNumber);
  for (const number of MAYAS) expect(maya, `SC3: Maya’s API list holds ${number}`).toContain(number);
  const morgan = (await myRisks(request, 'Morgan')).map((item) => item.riskNumber);
  expect([...morgan].sort(), 'SC3: Morgan’s API list of the fixtures holds exactly his three treatments').toEqual([...MORGANS].sort());

  const viewport = { width: 1440, height: 900 };
  const mayaPage = await newActorPage(browser, viewport);
  const morganPage = await newActorPage(browser, viewport);
  try {
    await signInAs(mayaPage, 'Secondary Requestor');
    await signInAsPersona(morganPage, 'Chief Operating Officer');
    for (const width of [1440, 375] as const) {
      const size = { width, height: width === 375 ? 812 : 900 };
      await mayaPage.setViewportSize(size);
      await morganPage.setViewportSize(size);

      await morganPage.goto(`/app/my-risks?q=${encodeURIComponent(FIXTURE_SEARCH)}`);
      await expect(morganPage.getByRole('heading', { level: 1, name: 'My risks and treatments', exact: true })).toBeVisible();
      expect(await listTotal(morganPage, /risks?/), `SC3 at ${width}: Morgan’s list of the fixtures counts his three treatments`).toBe(3);
      for (const number of MORGANS) {
        const row = myRiskRow(morganPage, number);
        await expect(row, `SC3 at ${width}: Morgan lists ${number}`).toHaveCount(1);
        await expect(row, `SC3 at ${width}: ${number} reads Treatment owner`).toContainText('Treatment owner');
        await expect(row, `SC3 at ${width}: ${number} reads its resolve date`).toContainText(/Resolve by \d{1,2} \S+ \d{4}|Overdue by \d+ days?/);
      }
      for (const number of [FIXTURE.review, FIXTURE.waiting, FIXTURE.history]) {
        await expect(main(morganPage).getByRole('link', { name: number, exact: true }), `SC3 at ${width}: Morgan never sees Maya’s ${number}`).toHaveCount(0);
      }
      await expectAccessible(morganPage, `SC3 Morgan’s My risks and treatments`);

      await mayaPage.goto(`/app/my-risks?q=${encodeURIComponent(FIXTURE_SEARCH)}`);
      await expect(mayaPage.getByRole('heading', { level: 1, name: 'My risks and treatments', exact: true })).toBeVisible();
      for (const number of MAYAS) await expect(myRiskRow(mayaPage, number), `SC3 at ${width}: Maya lists ${number}`).toHaveCount(1);
      await expect(myRiskRow(mayaPage, FIXTURE.due), `SC3 at ${width}: Maya’s treated risk reads Risk owner`).toContainText('Risk owner');
      await expect(myRiskRow(mayaPage, FIXTURE.review), `SC3 at ${width}: the review due`).toContainText('Review acceptance');
      if (width === 1440) await expect(myRiskRow(mayaPage, FIXTURE.review), 'SC3 at 1440: the review is due soon').toContainText('Due soon');
      await expect(myRiskRow(mayaPage, FIXTURE.waiting), `SC3 at ${width}: the decision waiting`).toContainText('Decide');
      await expectAccessible(mayaPage, `SC3 Maya’s My risks and treatments`);
    }
  } finally {
    await closeActors([mayaPage, morganPage]);
  }
});

/*
 * SC4 (D-24; 20-UI-SPEC §11.1): the seeded Customer portal system's Used in rows each open a list whose total equals the
 * figure: its requests in the review queue and its open Risks by residual rating in the register.
 */
test('P20_SC4: a system’s Used in rows open lists whose totals equal them', async ({ page }) => {
  await signInAs(page, 'Security Analyst');
  await page.setViewportSize({ width: 1440, height: 900 });
  const open = async () => {
    await page.goto(`/app/admin/information-systems?q=${encodeURIComponent('Customer portal')}`);
    await page.getByRole('table').getByRole('link', { name: 'Customer portal', exact: true }).click(ACT);
    const usedIn = page.locator('section[aria-labelledby="used-in"]');
    await expect(usedIn.getByRole('heading', { level: 2, name: 'Used in' })).toBeVisible();
    return usedIn;
  };
  let usedIn = await open();
  await expectAccessible(page, 'SC4 the system’s Used in');
  const requests = usedIn.locator('a[href^="/app/review/requests?"]');
  if (await requests.count() > 0) {
    const requestCount = await figureOf(requests.first());
    await requests.first().click(ACT);
    await expect(page).toHaveURL(/\/app\/review\/requests\?.*informationSystem=/);
    expect(await listTotal(page, /(results?|requests?)/), 'SC4: the Requests figure equals the review queue it opens').toBe(requestCount);
    usedIn = await open();
  } else {
    // A zero is plain text, never a link (11 §8.1 rule 3).
    await expect(usedIn, 'SC4: the system’s Requests row reads 0 requests').toContainText('0 requests');
  }

  const figures = usedIn.locator('a[href^="/app/risks?"]');
  const count = await figures.count();
  expect(count, 'SC4: the system has open Risks to open').toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    if (index > 0) usedIn = await open();
    const figure = usedIn.locator('a[href^="/app/risks?"]').nth(index);
    const value = await figureOf(figure);
    await figure.click(ACT);
    await expect(page).toHaveURL(/\/app\/risks\?/);
    expect(await listTotal(page), `SC4: Used in’s Risk figure ${index + 1} equals the register it opens`).toBe(value);
  }
});

/*
 * SC6 (D-13, D-21; 20-UI-SPEC §3.3, Y1): Morgan, the treatment owner, has no date, plan or owner control and is refused
 * them by the API; a risk-field update is refused; completion without a statement is 400; Riley, who has no part, reads
 * the fixture risk as missing by every route; and Maya's division suggestions never hold another Requestor's value.
 */
test('P20_SC6: the treatment owner cannot change the treatment, others cannot reach it, and suggestions stay their own', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const dueId = await riskIdOf(request, 'Morgan', FIXTURE.due);
  const risk = `/v1/risks/${encodeURIComponent(dueId)}`;
  const morgan = await newActorPage(browser, { width: 1440, height: 900 });
  const jane = await newActorPage(browser, { width: 1440, height: 900 });
  try {
    await signInAsPersona(morgan, 'Chief Operating Officer');
    await openOwnerPage(morgan, FIXTURE.due);
    const treatment = morgan.locator('#treatment');
    await expect(treatment.getByRole('radio', { name: 'In progress', exact: true }), 'SC6: Morgan may set progress').toBeVisible();

    /*
     * Morgan adds evidence, so Riley's refusal of a download names a file that exists. 20-review E2E-06, E2E-11: the files
     * already on the risk are counted first, so an upload lost on a retry can never pass on an earlier attempt's file; and
     * the file is chosen through `Choose files`, whose chooser only a hydrated page opens, so the field's handler is there
     * when the file arrives. A lost press is pressed again; a press that opened the chooser is never repeated.
     */
    const evidence = morgan.locator('#evidence');
    const evidenceIds = async () => {
      const files = await strapiRequest(request, { identity: 'Morgan', method: 'GET', path: `${risk}/evidence` });
      expect(files.status, 'SC6: Morgan reads the evidence').toBe(200);
      return ((files.json as { data?: { id?: unknown }[] } | null)?.data ?? []).map((file) => String(file.id));
    };
    const filesBefore = await evidenceIds();
    const evidenceRows = evidence.locator('[data-slot="evidence-list"] tbody tr').filter({ hasText: 'vendor-security-pack.pdf' });
    const rowsBefore = await evidenceRows.count();
    let chooser: FileChooser | undefined;
    await expect(async () => {
      const opened = morgan.waitForEvent('filechooser', { timeout: 3_000 });
      opened.catch(() => undefined);
      await evidence.getByRole('button', { name: 'Choose files', exact: true }).click({ timeout: 2_000 });
      chooser = await opened;
    }, 'SC6: Morgan’s Choose files opens the file chooser').toPass({ timeout: 30_000 });
    await chooser!.setFiles(join(attachmentFixtures, 'vendor-security-pack.pdf'));
    await expect(evidenceRows, 'SC6: Morgan’s evidence is added, one more file than before').toHaveCount(rowsBefore + 1);
    let added: string[] = [];
    await expect.poll(async () => {
      added = (await evidenceIds()).filter((id) => !filesBefore.includes(id));
      return added.length;
    }, { message: 'SC6: the server holds exactly one new evidence file', timeout: 15_000 }).toBe(1);
    const evidenceId = added[0]!;
    // Hydrated now, so a control the client alone could add would show here.
    for (const name of ['Change resolve date', 'Change plan', 'Change treatment owner']) {
      await expect(main(morgan).getByRole('button', { name, exact: true }), `SC6: Morgan has no ${name}`).toHaveCount(0);
    }
    await expectAccessible(morgan, 'SC6 Morgan’s owner page');

    const resolveDate = fixtureResolveDate(await myRisks(request, 'Morgan'), FIXTURE.due);
    const moved = await strapiRequest(request, { identity: 'Morgan', method: 'PATCH', path: `${risk}/treatment`, body: { field: 'treatmentResolveDate', value: isoDateFromToday(40), reason: 'A date change the treatment owner may not make.', base: { value: resolveDate } } });
    expect([moved.status, moved.reason], 'SC6: Morgan’s date change is 403 TREATMENT_FIELD_NOT_PERMITTED').toEqual([403, 'TREATMENT_FIELD_NOT_PERMITTED']);
    const planned = await strapiRequest(request, { identity: 'Morgan', method: 'PATCH', path: `${risk}/treatment`, body: { field: 'treatmentPlan', value: 'A plan the treatment owner may not write.', reason: 'A plan change the treatment owner may not make.', base: { value: 'Deliver the agreed control.' } } });
    expect([planned.status, planned.reason], 'SC6: Morgan’s plan change is 403 TREATMENT_FIELD_NOT_PERMITTED').toEqual([403, 'TREATMENT_FIELD_NOT_PERMITTED']);
    const field = await strapiRequest(request, { identity: 'Morgan', method: 'PATCH', path: risk, body: { riskStatement: 'A risk field the treatment owner may not change.' } });
    expect(field.status, 'SC6: Morgan’s risk-field update is 403').toBe(403);
    const blank = await strapiRequest(request, { identity: 'Morgan', method: 'POST', path: `${risk}/treatment/completion`, body: { evidenceStatement: '   ', base: { progress: 'Not Started' } } });
    expect([blank.status, blank.reason], 'SC6: completion without a statement is 400 TREATMENT_EVIDENCE_REQUIRED').toEqual([400, 'TREATMENT_EVIDENCE_REQUIRED']);

    /*
     * 20-review E2E-02: Riley holds every one of these grants (the Requestor birthright) and no part on the risk, so each is
     * record scope's 404, in status and body exactly a fabricated id's: a 404 that named a reason, or the risk, would say
     * the risk exists (TE-11).
     */
    const riley: ReadonlyArray<{ method: RawMethod; path: string; body?: unknown }> = [
      { method: 'GET', path: `/v1/my_risks/${encodeURIComponent(dueId)}` },
      { method: 'GET', path: `/v1/my_risks/${encodeURIComponent(dueId)}/history` },
      { method: 'PUT', path: `${risk}/treatment/progress`, body: { progress: 'In Progress', base: { progress: 'Not Started' } } },
      { method: 'POST', path: `${risk}/treatment/notes`, body: { text: 'A note Riley may not add.' } },
      { method: 'POST', path: `${risk}/treatment/completion`, body: { evidenceStatement: 'A completion Riley may not record.', base: { progress: 'Not Started' } } },
      { method: 'GET', path: `${risk}/evidence` },
      { method: 'GET', path: `${risk}/evidence/${encodeURIComponent(evidenceId)}/content` },
    ];
    for (const call of riley) {
      const named = call.path.replace(dueId, '{risk}').replace(evidenceId, '{evidence}');
      await expectReadsAsFabricated(request, 'Riley', call.method, call.path, [dueId, evidenceId], call.body, 404, `SC6: Riley ${call.method} ${named}`);
    }

    // F-W20: a value on Jane's own draft is suggested to her and never to Maya.
    const division = `PD20 Division ${Date.now().toString(36)}`;
    await signInAs(jane, 'Requestor');
    await jane.goto('/app/requests/new');
    const title = jane.getByRole('textbox', { name: 'Request title' });
    await expect(title).toBeVisible();
    await title.fill(`PD20 suggestions ${division}`, ACT);
    await jane.getByRole('textbox', { name: 'Description' }).fill('A draft that holds a run-unique division.', ACT);
    await jane.getByLabel('Division', { exact: true }).fill(division, ACT);
    await jane.getByRole('button', { name: 'Save draft' }).click(ACT);
    await expect(jane).toHaveURL(/\/app\/requests\/(?!new$)[^/]+$/);
    const suggestions = async (identity: Persona) => {
      const read = await strapiRequest(request, { identity, method: 'GET', path: '/v1/request_field_suggestions?field=division&q=PD20' });
      expect(read.status, `SC6: ${identity} reads division suggestions`).toBe(200);
      return ((read.json as { data?: unknown[] } | null)?.data ?? []).map(String);
    };
    expect(await suggestions('Jane'), 'SC6: Jane is offered the division on her own draft').toContain(division);
    expect(await suggestions('Maya'), 'SC6: Maya is never offered another Requestor’s division (D-22)').not.toContain(division);
  } finally {
    await closeActors([morgan, jane]);
  }
});

/*
 * SC5 (D-25 to D-28; 20-UI-SPEC §13, §14): the due-in-three-days reminder reaches Morgan in his notification centre and
 * the capture mailbox, its email holding the number and the link and nothing else of the risk; the overdue treatment reads
 * Overdue in the register, on the analyst Home, in Alerts and in a register export, and escalated once each to the
 * Second Security Analyst and Maya; Maya's reasoned date change clears it to In progress; a date moved into the lead
 * reminds Morgan at once in the app and the mailbox; and the decision waiting eight days reminded Maya both ways.
 */
test('P20_SC5: reminders, Overdue everywhere, escalation, and a date change that clears or reminds', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const since = new Date();
  // 20-review E2E-13: the capture mailbox's wiring (mail-capture.ts), checked before any email is waited for.
  expectCaptureWiring('SC5');

  /*
   * 20-review E2E-06: SC5 moves two fixture dates, and Strapi reconciles the fixtures only when it starts. So its starting
   * state is asserted first: on a retry against the same server it fails here, naming the cause, never later on a symptom.
   */
  const mayas = await myRisks(request, 'Maya');
  const stateOf = (riskNumber: string) => mayas.find((item) => item.riskNumber === riskNumber)?.tracking?.dueState;
  const restart = 'Strapi reconciles the fixtures only at start, and an earlier attempt of SC5 against this server moved it';
  // 20-review E2E-09: the due date the email names is the fixture's, as dated at Strapi's start.
  const dueOn = shortDate(fixtureResolveDate(mayas, FIXTURE.due));
  expect(stateOf(FIXTURE.overdue), `SC5 precondition: ${FIXTURE.overdue} is overdue (${restart})`).toBe('overdue');
  expect(stateOf(FIXTURE.later), `SC5 precondition: ${FIXTURE.later} is due later (${restart})`).toBe('later');
  const laterReminders = (await notificationsOf(request, 'Morgan')).filter((note) => note.kind === 'treatment-due-soon' && note.recordNumber === FIXTURE.later);
  expect(laterReminders, `SC5 precondition: Morgan holds no reminder for ${FIXTURE.later} yet (${restart})`).toHaveLength(0);

  // The start-up run reminded Morgan before this test began: the email is the one sent with that notification.
  const morganNotes = await notificationsOf(request, 'Morgan');
  const dueSoon = morganNotes.filter((note) => note.kind === 'treatment-due-soon' && note.recordNumber === FIXTURE.due);
  expect(dueSoon, 'SC5: Morgan holds one due-soon reminder for the treatment due in three days').toHaveLength(1);
  expect(dueSoon[0]!.sentence, 'SC5: the reminder’s sentence').toMatch(/^A treatment you own is due on .+: /);
  const reminded = new Date(Date.parse(dueSoon[0]!.notifiedAt) - 60_000);
  const mail = await waitForCapturedMail((entry) => entry.to === MORGAN_EMAIL && entry.subject === `CSRM: treatment due ${dueOn} - ${FIXTURE.due}`, { since: reminded, message: 'SC5: the due-soon email reached the capture mailbox' });
  expectCaptureIdentity(mail, 'SC5: the due-soon email');
  expect(mail.text, 'SC5: the email names the risk number').toContain(FIXTURE.due);
  // 20-review E2E-07: the link opens the reminded risk's own owner page, at its treatment, and no other record.
  const dueId = await riskIdOf(request, 'Morgan', FIXTURE.due);
  expect(mail.text, 'SC5: the email links the reminded risk').toMatch(new RegExp(`https?://\\S+/app/my-risks/${escapeRegExp(encodeURIComponent(dueId))}#treatment(?=\\s|$)`));
  for (const withheld of [FIXTURE.trackingRequestTitle, 'Phase 20 reminder fixture', 'Deliver the agreed control.', 'High', 'Morgan', 'Maya']) {
    expect(mail.text, `SC5: the email holds no “${withheld}”`).not.toContain(withheld);
    expect(mail.subject).not.toContain(withheld);
  }
  expect(mail.html, 'SC5: the email is plain text only').toBe('');

  const morgan = await newActorPage(browser, { width: 1440, height: 900 });
  const analyst = await newActorPage(browser, { width: 1440, height: 900 });
  const maya = await newActorPage(browser, { width: 1440, height: 900 });
  try {
    await signInAsPersona(morgan, 'Chief Operating Officer');
    const reminder = await findInNotificationCentre(morgan, dueSoon[0]!.sentence, FIXTURE.due, 'SC5: Morgan’s notification centre');
    await expect(reminder, 'SC5: Morgan’s notification centre shows the reminder').toHaveCount(1);
    await expect(reminder, 'SC5: Morgan’s notification centre shows the reminder').toBeVisible();

    // Overdue in the register, on the analyst Home, in Alerts and in a register export, before anyone moves its date.
    await signInAs(analyst, 'Second Security Analyst');
    await analyst.goto(`/app/risks?q=${encodeURIComponent(FIXTURE.overdue)}`);
    const registerRow = analyst.getByRole('table', { name: 'Risk Register results' }).getByRole('row').filter({ has: analyst.getByRole('link', { name: FIXTURE.overdue, exact: true }) });
    await expect(registerRow, 'SC5: the register reads Overdue').toContainText('Overdue');
    const exportButton = analyst.getByRole('button', { name: 'Export Risk register' });
    const dialog = analyst.getByRole('dialog', { name: 'Export Risk register' });
    await pressUntilVisible(exportButton, dialog, 'SC5: the register export opens');
    await dialog.getByRole('radio', { name: 'CSV (.csv)' }).check(ACT);
    const download = analyst.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Export file' }).click(ACT);
    const csv = readFileSync(await (await download).path(), 'utf8');
    const line = csv.split(/\r?\n/).find((row) => row.includes(FIXTURE.overdue));
    expect(line, 'SC5: the export holds the overdue risk').toBeTruthy();
    expect(line, 'SC5: the export reads Overdue').toContain('Overdue');

    await analyst.goto('/app');
    await expect(analyst.getByRole('region', { name: 'Treatments due', exact: true }).getByRole('link', { name: new RegExp(`^${escapeRegExp(FIXTURE.overdue)}\\b`) }).first(), 'SC5: the analyst Home’s Treatments due lists it').toBeVisible();
    await analyst.goto('/app/alerts?kind=risk-treatment-overdue&pageSize=50');
    const alert = await findAlertRow(analyst, FIXTURE.overdue);
    await expect(alert.locator('[data-slot="badge"][data-urgency="overdue"]'), 'SC5: Alerts read Overdue').toHaveText('Urgency: Overdue');

    for (const identity of ['Sam', 'Maya'] as const) {
      const escalations = (await notificationsOf(request, identity)).filter((note) => note.kind === 'treatment-overdue-escalated' && note.recordNumber === FIXTURE.overdue);
      expect(escalations, `SC5: ${identity} holds one escalation of the overdue treatment`).toHaveLength(1);
      expect(escalations[0]!.sentence, `SC5: ${identity}’s escalation sentence`).toMatch(/was due on .+ and isn’t complete: /);
    }

    // Maya, the risk owner, moves the overdue date with a reason; Overdue clears to the treatment's progress.
    await signInAs(maya, 'Secondary Requestor');
    await openOwnerPage(maya, FIXTURE.overdue);
    await changeResolveDate(maya, FIXTURE.overdue, isoDateFromToday(20), 'The supplier’s delivery moved; the new date is agreed.', 'Moving the date clears Overdue, and the treatment shows In progress again.');
    await expect(maya.locator('#treatment [data-slot="treatment-status-line"]'), 'SC5: the treatment reads In progress').toContainText('In progress');
    await expect(maya.locator('#treatment [data-slot="treatment-status-line"]')).not.toContainText('Overdue');

    // Maya moves the thirty-day date into the lead; Morgan is reminded at once in the app and by email.
    const intoLead = isoDateFromToday(5);
    await openOwnerPage(maya, FIXTURE.later);
    await changeResolveDate(maya, FIXTURE.later, intoLead, 'The work is ready sooner; the date moves forward.', 'The treatment owner is reminded today.');
    let leadSentence = '';
    await expect.poll(async () => {
      const notes = (await notificationsOf(request, 'Morgan')).filter((note) => note.kind === 'treatment-due-soon' && note.recordNumber === FIXTURE.later);
      leadSentence = notes[0]?.sentence ?? '';
      return notes.length;
    }, { message: 'SC5: Morgan is reminded of the moved date in the app', timeout: 15_000 }).toBe(1);
    const lead = await waitForCapturedMail((entry) => entry.to === MORGAN_EMAIL && entry.subject === `CSRM: treatment due ${shortDate(intoLead)} - ${FIXTURE.later}`, { since, message: 'SC5: the moved date’s reminder reached the capture mailbox' });
    expectCaptureIdentity(lead, 'SC5: the moved date’s email');
    expect(lead.text).toContain(FIXTURE.later);
    expect(leadSentence, 'SC5: the moved date’s reminder sentence').toMatch(/^A treatment you own is due on .+: /);
    const leadReminder = await findInNotificationCentre(morgan, leadSentence, FIXTURE.later, 'SC5: Morgan’s notification centre, the moved date');
    await expect(leadReminder, 'SC5: Morgan’s notification centre shows the moved date’s reminder').toHaveCount(1);
    await expect(leadReminder, 'SC5: Morgan’s notification centre shows the moved date’s reminder').toBeVisible();

    // The decision that has waited eight days reminded Maya in the app and by email.
    const waiting = (await notificationsOf(request, 'Maya')).filter((note) => note.kind === 'decision-waiting' && note.recordNumber === FIXTURE.waitingAssessmentNumber);
    expect(waiting, 'SC5: Maya holds the decision-waiting reminder').toHaveLength(1);
    expect(waiting[0]!.sentence).toMatch(/^A decision has waited for you for \d+ days: /);
    const waitedSince = new Date(Date.parse(waiting[0]!.notifiedAt) - 60_000);
    const waited = await waitForCapturedMail((entry) => entry.to === MAYA_EMAIL && entry.subject === `CSRM: decision waiting - ${FIXTURE.waitingAssessmentNumber}`, { since: waitedSince, message: 'SC5: the decision-waiting email reached the capture mailbox' });
    expectCaptureIdentity(waited, 'SC5: the decision-waiting email');
    expect(waited.text).toContain(FIXTURE.waitingAssessmentNumber);
    expect(waited.text).not.toContain('Phase 20 decision waiting');
  } finally {
    await closeActors([morgan, analyst, maya]);
  }
});
