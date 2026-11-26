import { expect, test, type Browser, type Locator, type Page, type Request, type TestInfo } from '@playwright/test';

import { webOrigin } from './harness-urls';
import { showPrimaryNavigation, signInAs } from './helpers/navigation';
import {
  addNote,
  analystPath,
  expectNoHorizontalOverflow,
  expectNoneNewOnNextRender,
  expectNoSeriousViolations,
  expectStrapiHealthy,
  generateQuestionnaire,
  noteWith,
  requestorPath,
  shownListTotal,
  switchTo,
  toastWith,
} from './helpers/request-collaboration';
import {
  acceptanceRecordsOf,
  completeRiskForRelease,
  confirmRemainingToastText,
  decideEveryRisk,
  expectDecisionRecorded,
  markReviewedAndSubmit,
  openRiskSheet,
  releaseAndCloseAssessment,
  riskNumbersOf,
  type AcceptanceRecords,
} from './helpers/assessment-release';
import { escapeRegExp, notificationControl } from './helpers/journey-guards';
import { createSubmittedRequest } from './helpers/requests';

/*
 * Phase 19.1 (NOTIFY-01; D-40): the in-app notification centre's journeys. The spec runs in the desktop project; a case
 * at 375 sets its own viewport before its first step, because `playwright.config.ts` is a fixed input of lms's frozen
 * visual evidence (plan check iteration 6, W4). Every test carries `@journey`.
 *
 * Playwright runs serially against a database that already holds other specs' notifications for these personas, so
 * every journey creates its own records, titled `{purpose} {project} {stamp}`, opens them with `?q={requestNumber}`,
 * finds its notifications by that unique title in the sentence, and reads each persona's count from the control's name
 * at the start of the step, asserting only changes from that reading, never an absolute count (pilot ruling 2026-10-18,
 * C-B6).
 */

/** The control's exact name for `unread` (UI-SPEC §1.1). */
const controlName = (unread: number) => (unread === 0 ? 'Notifications' : `Notifications, ${unread} unread`);

/**
 * The signed-in persona's unread count, from the control's name after a full load of Home. The layout's summary read
 * streams into the document with the response, but React may reveal a streamed boundary a moment after the load event
 * (it paces reveals), so the count is read only once neither of the control's two boundaries is still pending.
 */
async function unreadAtStart(page: Page): Promise<number> {
  await page.goto('/app');
  return unreadShown(page);
}

/** The count the control names now, on whatever page is open. */
async function unreadShown(page: Page): Promise<number> {
  const control = notificationControl(page);
  await expect(control).toBeVisible();
  // A boundary still pending holds React's `<template id="B:…">` placeholder where its content will go.
  await expect(control.locator('template'), 'the count has streamed into the control').toHaveCount(0);
  const label = ((await control.locator('.sr-only').first().textContent()) ?? '').trim();
  const match = /^Notifications(?:, (\d+) unread)?$/.exec(label);
  if (!match) throw new Error(`NOTIFICATION_CONTROL_NAME_UNREADABLE:${label}`);
  return match[1] ? Number(match[1]) : 0;
}

/** A per-run title: the purpose, the project and a stamp, as request-pick-up.spec.ts names its records. */
const runTitle = (purpose: string, testInfo: TestInfo) => `${purpose} ${testInfo.project.name} ${Date.now().toString(36)}`;

/** Opens the request from the analyst's queue, found by its number (`?q=`). */
async function openFromReviewQueue(page: Page, requestNumber: string, title: string): Promise<void> {
  await page.goto(`/app/review/requests?q=${encodeURIComponent(requestNumber)}`);
  await page.getByRole('main').getByRole('link', { name: requestNumber, exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
}

/** Bob assigns the open request to the Second Security Analyst through the assignment block's picker (Phase 13). */
async function assignToSecondAnalyst(page: Page, requestNumber: string): Promise<void> {
  const section = page.getByRole('region', { name: 'Assignment' });
  await section.getByRole('button', { name: `Assign ${requestNumber}`, exact: true }).click();
  const picker = page.getByRole('dialog', { name: `Assign ${requestNumber}` });
  await picker.getByRole('combobox', { name: 'Search Security Analysts' }).fill('Sam');
  await picker.getByRole('option', { name: 'Sam Analyst', exact: true }).click();
  await picker.getByRole('button', { name: 'Assign to Sam Analyst' }).click();
  await expect(picker).toHaveCount(0);
  await expect(section.getByText('Assigned to Sam Analyst', { exact: true })).toBeVisible();
}

/**
 * Jane submits a request titled for this run, and Bob assigns it to the Second Security Analyst. The counts are read at
 * the start of the step: Bob's (the actor) does not move, the assignee's rises by one.
 */
async function bobAssignsJanesRequest(page: Page, purpose: string, testInfo: TestInfo, label: string) {
  const title = runTitle(purpose, testInfo);
  await switchTo(page, 'Requestor');
  const submitted = await createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'Moderate', dueDate: null });

  await switchTo(page, 'Second Security Analyst');
  const s0 = await unreadAtStart(page);
  await switchTo(page, 'Security Analyst');
  const b0 = await unreadAtStart(page);

  await openFromReviewQueue(page, submitted.requestNumber, title);
  await assignToSecondAnalyst(page, submitted.requestNumber);

  /* TE-01: the settled count, never the name the pending control shares with a count of 0. */
  await page.goto('/app');
  expect(await unreadShown(page), `${label}: the actor is not told`).toBe(b0);

  await switchTo(page, 'Second Security Analyst');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: the assignee’s count rises by one`).toHaveAccessibleName(controlName(s0 + 1));
  return { ...submitted, title, s0 };
}

/*
 * NOTIFY-01 success criterion 1 (D-19; UI-SPEC §4.5): the assignee sees the count, opens the panel and lands on the
 * request in one step; the count clears at once, and the person who acted sees nothing.
 */
async function assigneeToldActorNot(page: Page, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC1_ASSIGNEE_TOLD_ACTOR_NOT at ${width}`;
  const { requestNumber, documentId, title, s0 } = await bobAssignsJanesRequest(page, `Assignee told at ${width}`, testInfo, label);

  const control = notificationControl(page);
  await expect(control, `${label}: the control is closed before it opens`).toHaveAttribute('aria-expanded', 'false');
  await control.click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await expect(panel, `${label}: the ${width === 375 ? 'sheet' : 'popover'} opens`).toBeVisible();
  /*
   * TE-02: the full-screen sheet is modal, so while it is open the header is hidden from assistive technology and the
   * control has no role to find it by; the popover is not modal, so the control stays in the header, expanded.
   */
  if (width === 375) {
    await expect(page.getByRole('banner'), `${label}: the modal sheet hides the header`).toHaveCount(0);
    await expect(page.locator('.header-notifications'), `${label}: the control is expanded behind the sheet`).toHaveAttribute('aria-expanded', 'true');
  } else {
    await expect(control, `${label}: the control is expanded beside the popover`).toHaveAttribute('aria-expanded', 'true');
  }
  const newest = panel.getByRole('list', { name: 'Latest notifications' }).getByRole('listitem').first();
  const link = newest.getByRole('link');
  await expect(link, `${label}: the newest item is this run’s assignment, in the server’s words`).toContainText(`Bob Doe assigned you a request: ${requestNumber} · ${title}`);
  await expect(link).toHaveAttribute('href', analystPath(documentId));

  await link.click();
  await expect(page, `${label}: one step lands on the request`).toHaveURL(new RegExp(`${analystPath(documentId)}$`));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await expect(panel, `${label}: the panel closed`).toHaveCount(0);
  await expect(notificationControl(page), `${label}: the count clears at once`).toHaveAccessibleName(controlName(s0));
  await expect(notificationControl(page), `${label}: the header holds the control again, closed`).toHaveAttribute('aria-expanded', 'false');
}

test('NOTIFY01_SC1_ASSIGNEE_TOLD_ACTOR_NOT @journey: at 1440 the assignee opens the request from the popover in one step and the actor is not told', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await assigneeToldActorNot(page, testInfo, 1440);
});

test('NOTIFY01_SC1_ASSIGNEE_TOLD_ACTOR_NOT @journey: at 375 the assignee opens the request from the sheet in one step and the actor is not told', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await assigneeToldActorNot(page, testInfo, 375);
});

/** Presses Tab until `target` holds focus, at most `limit` times. */
async function tabTo(page: Page, target: Locator, limit: number): Promise<void> {
  for (let presses = 0; presses < limit && !(await target.evaluate((element) => element === document.activeElement)); presses += 1) {
    await page.keyboard.press('Tab');
  }
}

/*
 * NOTIFY-01 success criterion 5 (D-26, D-29; UI-SPEC §4.1, §4.4; Accessibility contract): by keyboard alone, from the
 * skip link to the control; Enter opens the popover at 1440 or the full-screen sheet at 375 with focus on its title, and
 * Escape returns focus to the control; reopened, Tab reaches this run's notification and Enter lands on its record. The
 * open popover and the open sheet have zero serious or critical axe violations, and the sheet scrolls no page sideways.
 */
async function keyboardPath(page: Page, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC5_KEYBOARD at ${width}`;
  const frame = width === 375 ? 'sheet' : 'popover';
  // The persona's own newest notification, made for this run (as in success criterion 1).
  const { documentId, title } = await bobAssignsJanesRequest(page, `Keyboard path at ${width}`, testInfo, label);

  const control = notificationControl(page);
  await page.getByRole('link', { name: 'Skip to main content' }).focus();
  await tabTo(page, control, 80);
  await expect(control, `${label}: Tab from the skip link reaches the control`).toBeFocused();

  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await expect(panel, `${label}: Enter opens the ${frame}`).toBeVisible();
  const heading = panel.getByRole('heading', { level: 2, name: 'Notifications' });
  await expect(heading, `${label}: focus moves to the ${frame}’s title`).toBeFocused();
  const item = panel.getByRole('listitem').filter({ hasText: title }).getByRole('link');
  await expect(item, `${label}: this run’s notification is listed`).toBeVisible();
  // UI-06: the frame's box and its axe scan are read once its entrance (the drawer slide or the popover's fade) settles.
  await panel.evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished.then(() => undefined, () => undefined)));
  });

  if (width === 375) {
    const box = await panel.boundingBox();
    expect(box, `${label}: the sheet fills the viewport`).toMatchObject({ x: 0, y: 0, width: 375, height: 812 });
    await expect(panel.getByRole('button', { name: 'Close', exact: true }), `${label}: the sheet has Close`).toBeVisible();
    await expectNoHorizontalOverflow(page, `${label} (sheet open)`);
  }
  await expectNoSeriousViolations(page, `the open ${frame} at ${width}px`);

  await page.keyboard.press('Escape');
  await expect(panel, `${label}: Escape closes the ${frame}`).toHaveCount(0);
  await expect(control, `${label}: focus returns to the control`).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(heading).toBeFocused();
  await expect(item).toBeVisible();
  await tabTo(page, item, 20);
  await expect(item, `${label}: Tab reaches this run’s notification`).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page, `${label}: Enter lands on its record`).toHaveURL(new RegExp(`${analystPath(documentId)}$`));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
}

test('NOTIFY01_SC5_KEYBOARD @journey: at 1440 the popover works by keyboard alone with no serious axe violation', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await keyboardPath(page, testInfo, 1440);
});

test('NOTIFY01_SC5_KEYBOARD @journey: at 375 the full-screen sheet works by keyboard alone with no serious axe violation', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await keyboardPath(page, testInfo, 375);
});

/*
 * Phase 19.1 (X-33; UI-SPEC §1.3; pilot rulings on 19.1-07 and on 19.1-10 decision 8): at 320, the narrowest width the
 * direction supports, the phone header holds Menu, Search, Notifications with a `99+` capsule and the role tag with no
 * horizontal scroll, and the capsule overlaps nothing but its own control. A count above 99 cannot be assumed on the
 * shared database, so the run makes one: Bob adds 100 notes to Jane's request, and each tells her once (D-16). The
 * clean-up is Jane reading the thread, which also reads those notifications (D-22), so no later spec finds them.
 */
test('NOTIFY01_PHONE_HEADER_320 @journey: at 320 a 99+ capsule overlaps nothing and the page has no horizontal scroll', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  const label = 'NOTIFY01_PHONE_HEADER_320';
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  const title = runTitle('Capsule at 320', testInfo);
  await switchTo(page, 'Requestor');
  const { requestNumber, documentId } = await createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'Moderate', dueDate: null });
  const j0 = await unreadAtStart(page);

  await switchTo(page, 'Security Analyst');
  await page.goto(analystPath(documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  const notes = 100;
  for (let index = 1; index <= notes; index += 1) await addNote(page, requestNumber, `Note ${index} of ${notes} on ${title}`, 'shortcut');

  await switchTo(page, 'Requestor');
  await page.setViewportSize({ width: 320, height: 640 });
  const n = await unreadAtStart(page);
  expect(n, `${label}: Jane is told of each of the ${notes} notes`).toBe(j0 + notes);
  const control = notificationControl(page);
  await expect(control, `${label}: the name keeps the exact count`).toHaveAccessibleName(controlName(n));
  await expect(control.locator('.notification-count'), `${label}: the capsule caps at 99+`).toHaveText('99+');
  await expectNoHorizontalOverflow(page, `${label} (header)`);

  /* Every visible box in the header other than the capsule's own control and what contains it, against the capsule's. */
  const overlaps = await page.getByRole('banner').evaluate((banner) => {
    const control = banner.querySelector('.header-notifications');
    const capsule = control?.querySelector('.notification-count');
    if (!control || !capsule) return ['the control or its capsule is missing'];
    const box = capsule.getBoundingClientRect();
    const found: string[] = [];
    if (box.left < 0 || box.right > document.documentElement.clientWidth) found.push('the capsule leaves the viewport');
    const header = banner.getBoundingClientRect();
    if (box.top < header.top || box.bottom > header.bottom) found.push('the capsule leaves the header');
    for (const element of banner.querySelectorAll('*')) {
      if (element.contains(capsule) || control.contains(element)) continue;
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden' || style.display === 'none' || style.clipPath !== 'none' || Number(style.opacity) === 0) continue;
      const other = element.getBoundingClientRect();
      if (other.width === 0 || other.height === 0) continue;
      const overlapX = Math.min(box.right, other.right) - Math.max(box.left, other.left);
      const overlapY = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
      if (overlapX > 0 && overlapY > 0) found.push(`${element.tagName.toLowerCase()}.${[...element.classList].join('.')}`);
    }
    return found;
  });
  expect(overlaps, `${label}: the 99+ capsule overlaps nothing but its own control`).toEqual([]);

  // Clean-up for the shared database: Jane reads the thread, which reads this run's notifications too (D-22).
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(requestorPath(documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await expect(noteWith(page, requestNumber, `Note ${notes} of ${notes} on ${title}`)).toBeVisible();
  /* The thread reads through its newest note once its first unread loaded note is seen (§9.2), so each loaded note is brought into view. */
  const loaded = page.getByRole('list', { name: `Notes on ${requestNumber}` }).getByRole('article');
  for (let index = 0, count = await loaded.count(); index < count; index += 1) await loaded.nth(index).scrollIntoViewIfNeeded();
  await expect(control, `${label} (clean-up): the note read is recorded`).toHaveAccessibleName(controlName(j0));
  await expectNoneNewOnNextRender(page, requestNumber, `${label} (clean-up)`);
});

/** `Marked {n} notification(s) as read` or `as unread`, with the singular for one (UI-SPEC §6.1). */
const markedToast = (n: number, read: boolean) => `Marked ${n} ${n === 1 ? 'notification' : 'notifications'} as ${read ? 'read' : 'unread'}`;

/**
 * Jane submits a request titled for this run; Bob releases a questionnaire on it and adds a note to it. Jane's count is
 * read once her request is submitted, and rises by exactly the two notifications this run made for her.
 */
async function bobReleasesAndNotesOnJanesRequest(page: Page, purpose: string, testInfo: TestInfo, label: string) {
  const title = runTitle(purpose, testInfo);
  await switchTo(page, 'Requestor');
  const submitted = await createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'Moderate', dueDate: null });
  const j0 = await unreadAtStart(page);

  await switchTo(page, 'Security Analyst');
  await page.goto(analystPath(submitted.documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  const questionnaireHref = await generateQuestionnaire(page, label);
  await page.goto(questionnaireHref);
  await page.getByRole('region', { name: 'Questionnaire governance' }).getByRole('button', { name: 'Release questionnaire' }).click();
  const release = page.getByRole('alertdialog', { name: 'Release this questionnaire?' });
  await release.getByRole('button', { name: 'Release questionnaire' }).click();
  await expect(release).toBeHidden();
  await expect(page.getByText('Awaiting questionnaire submission', { exact: true }).first()).toBeVisible();

  await page.goto(analystPath(submitted.documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  const bobsNote = `Bob’s note on ${title}`;
  await addNote(page, submitted.requestNumber, bobsNote, 'button');

  await switchTo(page, 'Requestor');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: Jane is told of the release and the note`).toHaveAccessibleName(controlName(j0 + 2));
  // Jane's notification of the release opens her own page of this run's questionnaire (D-17).
  const questionnairePath = questionnaireHref.replace('/app/review/questionnaires/', '/app/questionnaires/');
  return { ...submitted, title, j0, questionnairePath, bobsNote };
}

/*
 * NOTIFY-01 success criterion 3 (D-19, D-29; UI-SPEC §4.4, §6.1; UI-D13, UI-D18): from the panel, Mark all as read
 * clears exactly what Jane saw, the capsule leaves at once, focus moves to the panel title, and the X-14 toast names the
 * count read from the control just before; Undo restores exactly that count. Below 768px the full-screen sheet is modal,
 * which makes everything outside it inert, the toaster included, so Mark all as read closes the sheet first and focus
 * returns to the control; then the toast's Undo is reached by keyboard (Alt+T, then Tab) and pressed with the pointer,
 * whose hit test proves nothing covers it (19.1-09 decision 5; UI-SPEC §4.4 amendment, 2026-10-26). Either way the
 * toast's 5-second timer is paused, by focus or hover inside the toaster, before any slower check (TE-10).
 */
async function markAllAndUndo(page: Page, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC3_MARK_ALL_AND_UNDO at ${width}`;
  const { title, questionnairePath, bobsNote, requestNumber, documentId } = await bobReleasesAndNotesOnJanesRequest(page, `Mark all at ${width}`, testInfo, label);

  /*
   * The count is read from the control just before the panel opens: the full-screen sheet is modal, so while it is open
   * the header is hidden from assistive technology and the control has no accessible role. The panel's own figure
   * shows the same one count.
   */
  const control = notificationControl(page);
  const capsule = page.locator('.header-notifications .notification-count');
  const n = await unreadShown(page);
  expect(n, `${label}: the count includes this run’s two notifications`).toBeGreaterThanOrEqual(2);
  await control.click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await expect(panel, `${label}: the ${width === 375 ? 'sheet' : 'popover'} opens`).toBeVisible();
  const list = panel.getByRole('list', { name: 'Latest notifications' });
  /*
   * The note's notification names the request by this run's title. The release's names the questionnaire by its own
   * number and title (D-16), which no run sets, so it is found by its destination, this run's questionnaire.
   */
  await expect(list.getByRole('listitem').filter({ hasText: title }), `${label}: the note’s notification carries this run’s title`).toHaveCount(1);
  await expect(list.locator(`a[href="${questionnairePath}"]`), `${label}: the release’s notification opens this run’s questionnaire`).toHaveCount(1);

  await expect(panel.getByRole('link', { name: `${n} unread notifications`, exact: true }), `${label}: the panel shows the same count`).toBeVisible();
  await expect(capsule).toHaveCount(1);
  await panel.getByRole('button', { name: 'Mark all as read', exact: true }).click();

  await expect(capsule, `${label}: the capsule leaves at once`).toHaveCount(0);
  if (width === 375) {
    await expect(panel, `${label}: below 768px Mark all as read closes the sheet first`).toHaveCount(0);
    await expect(control, `${label}: focus returns to the control`).toBeFocused();
  } else {
    await expect(panel.getByText('No unread notifications', { exact: true }), `${label}: every item shows read`).toBeVisible();
    await expect(panel.getByRole('heading', { level: 2, name: 'Notifications' }), `${label}: UI-D13, focus moves to the panel title`).toBeFocused();
    await expect(panel.getByRole('button', { name: 'Mark all as read', exact: true }), `${label}: UI-D17, the button leaves`).toHaveCount(0);
  }
  const marked = toastWith(page, markedToast(n, true));
  await expect(marked, `${label}: the toast names the count read just before`).toBeVisible();
  const undo = marked.getByRole('button', { name: 'Undo', exact: true });
  // TE-10: focus (375) or hover (1440) inside the toaster pauses its 5-second timer before the slower checks.
  if (width === 375) await reachToastAction(page, undo, label);
  else await marked.hover();

  await expect(control, `${label}: the control’s name has no count`).toHaveAccessibleName('Notifications');
  await undo.click();

  await expect(control, `${label}: Undo restores exactly that count`).toHaveAccessibleName(controlName(n));
  await expect(toastWith(page, markedToast(n, false)), `${label}: Undo confirms what it marked unread`).toBeVisible();

  /*
   * Clean-up for the shared database: reading a notification never moves the note read state (D-22), so Jane reads
   * Bob's note in her thread, and no later spec finds a note this journey left new to her (request-notes.spec.ts counts
   * the requests with new notes on her Home).
   */
  await page.goto(requestorPath(documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await noteWith(page, requestNumber, bobsNote).scrollIntoViewIfNeeded();
  // The silent read also reads the note's notification (D-22), so the count drops once it is recorded, before any reload.
  await expect(control, `${label} (clean-up): the note read is recorded`).toHaveAccessibleName(controlName(n - 1));
  await expectNoneNewOnNextRender(page, requestNumber, `${label} (clean-up)`);
}

test('NOTIFY01_SC3_MARK_ALL_AND_UNDO @journey: at 1440 Mark all as read in the popover clears exactly what Jane saw, and Undo restores it', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await markAllAndUndo(page, testInfo, 1440);
});

test('NOTIFY01_SC3_MARK_ALL_AND_UNDO @journey: at 375 Mark all as read in the sheet clears exactly what Jane saw, and Undo restores it', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await markAllAndUndo(page, testInfo, 375);
});

/** Whether a request is a Server Action: Next posts each with a `next-action` header. */
const isServerAction = (request: Request) => request.method() === 'POST' && request.headers()['next-action'] !== undefined;

/**
 * The summary reads among these Server Actions: a response carrying an unread count and its asOf, and no list or mark.
 * The browser can stop receiving an action's response stream once React has its answer (net::ERR_ABORTED after the 200;
 * 19.1-10's Task 2 verify), which leaves no body to read. Such an action is then known by its request: the summary read
 * is the only Server Action the shell sends with no argument (`[]`); every list, mark and time-zone action carries one.
 */
async function summaryReads(actions: readonly Request[]): Promise<Request[]> {
  const found = await Promise.all(actions.map(async (request) => {
    const response = await request.response();
    const body = response ? await response.text().catch(() => '') : '';
    if (body === '') return request.postData() === '[]' ? request : null;
    return body.includes('"unread":') && body.includes('"asOf":') && !body.includes('"items"') && !body.includes('"changed"') ? request : null;
  }));
  return found.filter((request): request is Request => request !== null);
}

/*
 * NOTIFY-01 success criterion 3 (D-24, D-25; UI-SPEC §1.2; Orchestrator Confirmation): the count stays exact without
 * polling. Jane, in a browser context of her own, posts a note on the request Bob picked up. Bob's control keeps its
 * count, and no summary read leaves his page, until he follows a sidebar link: then it is read once and names the note.
 * He opens the request with `?q=` and scrolls the thread, and Phase 13's silent note read brings the count back without a
 * reload. Only changes from the count read at the start are asserted (C-B6). C-I3: Next runs Server Actions one at a time,
 * so the navigation re-read holds the action queue while it runs; the run records for how long.
 */
async function countExactWithoutPolling(page: Page, browser: Browser, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC3_COUNT_EXACT_WITHOUT_POLLING at ${width}`;
  const viewport = width === 375 ? { width: 375, height: 812 } : { width: 1440, height: 900 };
  const title = runTitle(`Count without polling at ${width}`, testInfo);
  const janesNote = `Jane’s note on ${title}`;

  const janeContext = await browser.newContext({ baseURL: webOrigin, viewport });
  try {
    const jane = await janeContext.newPage();
    await signInAs(jane, 'Requestor');
    const { requestNumber, documentId } = await createSubmittedRequest(jane, { title, assessmentType: 'Project', businessCriticality: 'Moderate', dueDate: null });

    await switchTo(page, 'Security Analyst');
    const before = await unreadAtStart(page);
    await openFromReviewQueue(page, requestNumber, title);
    const assignment = page.getByRole('region', { name: 'Assignment' });
    await assignment.getByRole('button', { name: `Pick up ${requestNumber}`, exact: true }).click();
    await expect(assignment.getByText('Assigned to Bob Doe', { exact: true }), `${label}: Bob picks it up`).toBeVisible();

    await page.goto(`/app/review/requests?q=${encodeURIComponent(requestNumber)}`);
    const b0 = await unreadShown(page);
    expect(b0, `${label}: the actor is not told`).toBe(before);
    const actions: Request[] = [];
    page.on('request', (request) => {
      if (isServerAction(request)) actions.push(request);
    });

    await jane.goto(requestorPath(documentId));
    await expect(jane.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    await addNote(jane, requestNumber, janesNote, 'button');

    await expect(notificationControl(page), `${label}: Bob’s count holds until he navigates`).toHaveAccessibleName(controlName(b0));
    expect(await summaryReads(actions), `${label}: nothing reads the count while Bob does nothing (no timer, no polling)`).toEqual([]);

    const navigation = await showPrimaryNavigation(page);
    await navigation.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
    await expect(notificationControl(page), `${label}: after a sidebar link the count names Jane’s note`).toHaveAccessibleName(controlName(b0 + 1));
    /*
     * The read's request and its streamed answer reach the test a moment after the count they carry shows, so the check
     * waits for them to arrive, then holds that there is exactly one (the Task 2 verify run of 19.1-10 read the list too early).
     */
    await expect.poll(async () => (await summaryReads(actions)).length, { message: `${label}: one read for the navigation`, timeout: 15_000 }).toBe(1);
    const reads = await summaryReads(actions);
    expect(reads, `${label}: one read for the navigation`).toHaveLength(1);
    // A stream the browser stopped receiving has no end time; its answer had arrived by the response's start.
    const timing = reads[0]!.timing();
    const held = Math.round(timing.responseEnd >= 0 ? timing.responseEnd : timing.responseStart);
    const record = `${label}: the navigation re-read held the Server Action queue for ${held} ms`;
    testInfo.annotations.push({ type: 'C-I3', description: record });
    console.log(`C-I3 ${record}`);

    await openFromReviewQueue(page, requestNumber, title);
    await page.evaluate(() => { (window as Window & { notificationCentreNoReload?: boolean }).notificationCentreNoReload = true; });
    await noteWith(page, requestNumber, janesNote).scrollIntoViewIfNeeded();
    await expect(notificationControl(page), `${label}: reading the note in the thread brings the count back`).toHaveAccessibleName(controlName(b0));
    expect(
      await page.evaluate(() => (window as Window & { notificationCentreNoReload?: boolean }).notificationCentreNoReload),
      `${label}: without a reload`,
    ).toBe(true);
  } finally {
    await janeContext.close();
  }
}

test('NOTIFY01_SC3_COUNT_EXACT_WITHOUT_POLLING @journey: at 1440 the count follows a navigation and a silent note read, without polling', async ({ page, browser }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await countExactWithoutPolling(page, browser, testInfo, 1440);
});

test('NOTIFY01_SC3_COUNT_EXACT_WITHOUT_POLLING @journey: at 375 the count follows a navigation and a silent note read, without polling', async ({ page, browser }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await countExactWithoutPolling(page, browser, testInfo, 375);
});

/** A record's number and title as its page header shows them: the level-one heading and the line beneath it. */
async function pageHeaderRecord(page: Page): Promise<{ number: string; title: string }> {
  const header = page.locator('.page-header').first();
  const title = ((await header.getByRole('heading', { level: 1 }).textContent()) ?? '').trim();
  const number = ((await header.locator('p').first().textContent()) ?? '').trim();
  expect(title, 'the record’s title').not.toBe('');
  expect(number, 'the record’s number').not.toBe('');
  return { number, title };
}

/** Bob releases the questionnaire whose analyst page `questionnaireHref` is, from its governance region. */
async function releaseQuestionnaire(page: Page, questionnaireHref: string): Promise<void> {
  await page.goto(questionnaireHref);
  await page.getByRole('region', { name: 'Questionnaire governance' }).getByRole('button', { name: 'Release questionnaire' }).click();
  const release = page.getByRole('alertdialog', { name: 'Release this questionnaire?' });
  await release.getByRole('button', { name: 'Release questionnaire' }).click();
  await expect(release).toBeHidden();
  await expect(page.getByText('Awaiting questionnaire submission', { exact: true }).first()).toBeVisible();
}

/**
 * Jane submits a request titled for this run, and Bob opens it from his queue. The questionnaire he generates on it is
 * named by its own number and title (D-16), read from its analyst page.
 */
async function janesRequestWithQuestionnaire(page: Page, purpose: string, testInfo: TestInfo) {
  const title = runTitle(purpose, testInfo);
  await switchTo(page, 'Requestor');
  const submitted = await createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'Moderate', dueDate: null });
  await switchTo(page, 'Security Analyst');
  await openFromReviewQueue(page, submitted.requestNumber, title);
  return { ...submitted, title };
}

/** Opens the panel and returns it once its list, or its first-use state, has rendered. */
async function openPanel(page: Page): Promise<Locator> {
  await notificationControl(page).click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('list', { name: 'Latest notifications' }).or(panel.getByText('No notifications yet', { exact: true }))).toBeVisible();
  return panel;
}

/**
 * Opens this run's notification from the panel in one step (D-19): its item is the one link to the destination, in the
 * server's exact words; it lands on the record and the count drops back by one at once.
 */
async function openNotificationFromPanel(page: Page, destination: { href: string } | { prefix: string }, sentence: string, before: number, label: string): Promise<void> {
  const panel = await openPanel(page);
  const link = 'href' in destination
    ? panel.locator(`a[href="${destination.href}"]`)
    : panel.locator(`a[href^="${destination.prefix}"]`);
  await expect(link, `${label}: exactly one item opens this run’s record`).toHaveCount(1);
  await expect(link.locator('.notification-item-sentence'), `${label}: in the server’s words`).toHaveText(sentence);
  const href = (await link.getAttribute('href'))!;
  await link.click();
  await expect(page, `${label}: one step lands on the record`).toHaveURL(new RegExp(`${escapeRegExp(href)}$`));
  await expect(panel, `${label}: the panel closed`).toHaveCount(0);
  await expect(notificationControl(page), `${label}: opening reads it at once`).toHaveAccessibleName(controlName(before));
}

/** Jane answers the deterministic questionnaire the generated request asks (the Phase 12 seven questions) and submits it. */
async function answerAndSubmitQuestionnaire(page: Page): Promise<void> {
  await page.getByRole('textbox', { name: /^What security outcomes matter most/ }).fill('Customer records must stay confidential and the service available.');
  await page.getByRole('group', { name: /^Is the stated business criticality/ }).getByRole('radio', { name: 'Moderate', exact: true }).check();
  await page.getByRole('group', { name: /^Is an external provider involved\?/ }).getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('textbox', { name: /^What does the external provider do\?/ }).fill('The hosting partner operates the platform.');
  await page.getByRole('textbox', { name: /^How is .* protected\?/ }).fill('Access is limited to the platform team over an encrypted channel.');
  await page.getByRole('group', { name: /^Has recovery been tested\?/ }).getByRole('radio', { name: 'Not sure', exact: true }).check();
  await page.getByRole('button', { name: 'Submit questionnaire' }).click();
  await page.getByRole('alertdialog', { name: 'Submit this questionnaire?' }).getByRole('button', { name: 'Submit questionnaire' }).click();
  await expect(page.getByText('Questionnaire submitted.')).toBeVisible();
}

/**
 * The assigned analyst generates the assessment draft from the submitted questionnaire, completes each Risk with Jane as
 * its risk owner and a recommendation, confirms the AI proposals, marks the assessment reviewed and submits the final
 * assessment (Phase 17.1, 17.1-UI-SPEC §2; D-69): acceptance round 1 asks Jane to decide every risk.
 */
async function draftsAndSubmitsAssessment(page: Page, documentId: string, label: string): Promise<AcceptanceRecords & { riskCount: number }> {
  await page.goto(analystPath(documentId));
  await page.getByRole('button', { name: 'Generate assessment draft' }).click();
  const open = page.getByRole('link', { name: 'Open assessment draft' });
  await expect(open, `${label}: the draft is generated`).toBeVisible({ timeout: 60_000 });
  await page.goto(String(await open.getAttribute('href')));
  const records = await acceptanceRecordsOf(page);
  // 18-16 (D-06): the assessment's risks are counted on its Risks route and each is completed in its sheet.
  const numbers = await riskNumbersOf(page, records.assessmentId);
  expect(numbers.length, `${label}: the draft holds risks`).toBeGreaterThan(0);
  const riskCount = numbers.length;
  for (let index = 0; index < riskCount; index += 1) await completeRiskForRelease(page, index, 'Accept');
  // The assessment details' remaining AI-proposed fields, confirmed on the Overview, where that section stays (18-16).
  const detailsRemaining = page.getByRole('button', { name: /^Confirm remaining \(\d+\) in the assessment details$/ });
  for (let pass = 0; pass < 12 && await detailsRemaining.count() > 0; pass += 1) {
    const name = String(await detailsRemaining.first().getAttribute('aria-label'));
    await detailsRemaining.first().click();
    await expectDecisionRecorded(page, confirmRemainingToastText(name), name);
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  // Each risk's remaining AI-proposed fields, confirmed in its own sheet.
  for (const riskNumber of numbers) {
    const sheet = await openRiskSheet(page, { assessmentDocumentId: records.assessmentId, riskNumber });
    // The sheet reads its risk on open; its form, with any Confirm remaining, shows once that read lands.
    await expect(sheet.getByRole('textbox', { name: 'Risk statement' }), `${label}: ${riskNumber}'s form is in the sheet`).toBeVisible();
    const confirmRemaining = sheet.getByRole('button', { name: /^Confirm remaining \(\d+\)/ });
    for (let pass = 0; pass < 12 && await confirmRemaining.count() > 0; pass += 1) {
      const confirm = confirmRemaining.first();
      const name = String(await confirm.getAttribute('aria-label'));
      await confirm.click();
      await expectDecisionRecorded(page, confirmRemainingToastText(name), name);
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
  }
  await markReviewedAndSubmit(page, records);
  return { ...records, riskCount };
}

/*
 * NOTIFY-01 success criterion 2 (D-11, D-16, D-17, D-19, D-20; UI-SPEC §3.2): each side of the flow is told when work
 * waits for it, in the server's words, naming its record by number and title, and opens it in one step. Bob assigns
 * Jane's request to the Second Security Analyst and releases its questionnaire: Jane is told and opens it, and her
 * submission tells the assigned analyst. Jane's note reaches the assignee and the assignee's reply reaches Jane, each
 * opening at the note. Phase 17.1 (D-69): the assignee's submission of the final assessment asks Jane to decide her
 * risks, which she opens in one step and records; the assignee's release and close then tells Jane, who opens her released
 * assessment in one step. Counts are read at the start of each step (C-B6), and every note this journey posts is read in
 * its thread, so no later spec finds it new.
 */
async function releasesSubmissionAndNotes(page: Page, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC2_RELEASES_SUBMISSION_AND_NOTES at ${width}`;
  const { requestNumber, documentId, title } = await janesRequestWithQuestionnaire(page, `Releases and notes at ${width}`, testInfo);
  await assignToSecondAnalyst(page, requestNumber);
  const questionnaireHref = await generateQuestionnaire(page, label);
  await page.goto(questionnaireHref);
  const questionnaire = await pageHeaderRecord(page);
  const questionnaireId = questionnaireHref.split('/').at(-1)!;
  const janesQuestionnaire = `/app/questionnaires/${questionnaireId}`;

  await switchTo(page, 'Requestor');
  const j0 = await unreadAtStart(page);
  await switchTo(page, 'Security Analyst');
  await releaseQuestionnaire(page, questionnaireHref);
  await switchTo(page, 'Second Security Analyst');
  const s0 = await unreadAtStart(page);

  // The release tells Jane, who opens her questionnaire in one step and submits it.
  await switchTo(page, 'Requestor');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: Jane is told of the release`).toHaveAccessibleName(controlName(j0 + 1));
  await openNotificationFromPanel(
    page,
    { href: janesQuestionnaire },
    `A Security Analyst released a questionnaire for you to answer: ${questionnaire.number} · ${questionnaire.title}`,
    j0,
    `${label} (questionnaire released)`,
  );
  await answerAndSubmitQuestionnaire(page);

  // The submission tells the assigned analyst, who opens the answers in one step.
  await switchTo(page, 'Second Security Analyst');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: the assignee is told of the submission`).toHaveAccessibleName(controlName(s0 + 1));
  await openNotificationFromPanel(
    page,
    { href: questionnaireHref },
    `Jane Doe submitted answers to a questionnaire: ${questionnaire.number} · ${questionnaire.title}`,
    s0,
    `${label} (questionnaire submitted)`,
  );

  // Jane's note reaches the assignee, who opens it at the note and replies.
  await switchTo(page, 'Requestor');
  await page.goto(requestorPath(documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  const janesNote = `Jane’s note on ${title}`;
  await addNote(page, requestNumber, janesNote, 'button');
  await switchTo(page, 'Second Security Analyst');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: the assignee is told of Jane’s note`).toHaveAccessibleName(controlName(s0 + 1));
  await openNotificationFromPanel(
    page,
    { prefix: `${analystPath(documentId)}#note-` },
    `Jane Doe added a note to a request: ${requestNumber} · ${title}`,
    s0,
    `${label} (Jane’s note)`,
  );
  const samsReply = `Sam’s reply on ${title}`;
  await addNote(page, requestNumber, samsReply, 'button');
  await expectNoneNewOnNextRender(page, requestNumber, `${label} (clean-up, the assignee)`);

  // The assignee's reply reaches Jane, who opens it at the note.
  await switchTo(page, 'Requestor');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: Jane is told of the reply`).toHaveAccessibleName(controlName(j0 + 1));
  await openNotificationFromPanel(
    page,
    { prefix: `${requestorPath(documentId)}#note-` },
    `Sam Analyst added a note to a request: ${requestNumber} · ${title}`,
    j0,
    `${label} (the assignee’s reply)`,
  );
  await expect(noteWith(page, requestNumber, samsReply)).toBeVisible();
  await expectNoneNewOnNextRender(page, requestNumber, `${label} (clean-up, Jane)`);

  // The assignee submits the final assessment, which asks Jane to decide every risk; she opens her decisions in one step.
  await switchTo(page, 'Second Security Analyst');
  const records = await draftsAndSubmitsAssessment(page, documentId, label);
  const assessmentPath = `/app/assessments/${encodeURIComponent(records.assessmentId)}`;
  await switchTo(page, 'Requestor');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: Jane is asked to decide`).toHaveAccessibleName(controlName(j0 + 1));
  await openNotificationFromPanel(
    page,
    { href: `${assessmentPath}#your-decisions` },
    `A Security Analyst asked you to decide ${records.riskCount} ${records.riskCount === 1 ? 'risk' : 'risks'}: ${records.assessmentNumber} · ${title}`,
    j0,
    `${label} (decisions requested)`,
  );
  await decideEveryRisk(page, records);

  // The assignee's release and close tells Jane, who opens her released assessment in one step.
  await switchTo(page, 'Second Security Analyst');
  await releaseAndCloseAssessment(page, records);
  await switchTo(page, 'Requestor');
  await page.goto('/app');
  await expect(notificationControl(page), `${label}: Jane is told of the release`).toHaveAccessibleName(controlName(j0 + 1));
  await openNotificationFromPanel(
    page,
    { href: assessmentPath },
    `A Security Analyst released a risk assessment and closed its request: ${records.assessmentNumber} · ${title}`,
    j0,
    `${label} (assessment released)`,
  );
}

test('NOTIFY01_SC2_RELEASES_SUBMISSION_AND_NOTES @journey: at 1440 the questionnaire and assessment releases, the submission and each side of a note are told and open in one step', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await releasesSubmissionAndNotes(page, testInfo, 1440);
});

test('NOTIFY01_SC2_RELEASES_SUBMISSION_AND_NOTES @journey: at 375 the questionnaire and assessment releases, the submission and each side of a note are told and open in one step', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await releasesSubmissionAndNotes(page, testInfo, 375);
});

/*
 * NOTIFY-01 success criterion 3, acting on the work (D-20, D-40; TE-05): Jane reaches this run's released questionnaire
 * from My Questionnaires with `?q=`, never through its notification, so nothing reads it before she acts. Submitting
 * reads her notification of the release in the submission's own transaction, so the header's count drops by exactly
 * that one on the render the submission brings, with no panel opened and no reload, and her Notifications page keeps the
 * item, shown read. The rule itself is proven in Strapi (`notification-events.integration.test.ts`); this is its UI.
 */
async function actingOnTheWorkClearsIt(page: Page, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC3_ACTING_ON_THE_WORK_CLEARS_IT at ${width}`;
  await janesRequestWithQuestionnaire(page, `Acting clears at ${width}`, testInfo);
  const questionnaireHref = await generateQuestionnaire(page, label);
  await page.goto(questionnaireHref);
  const questionnaire = await pageHeaderRecord(page);
  const janesQuestionnaire = `/app/questionnaires/${questionnaireHref.split('/').at(-1)!}`;

  await switchTo(page, 'Requestor');
  const j0 = await unreadAtStart(page);
  await switchTo(page, 'Security Analyst');
  await releaseQuestionnaire(page, questionnaireHref);

  await switchTo(page, 'Requestor');
  await page.goto(`/app/questionnaires?q=${encodeURIComponent(questionnaire.number)}`);
  await expect(page.getByRole('heading', { level: 1, name: 'My questionnaires', exact: true })).toBeVisible();
  expect(await unreadShown(page), `${label}: Jane is told of the release`).toBe(j0 + 1);
  await page.getByRole('main').locator(`a[href="${janesQuestionnaire}"]`).filter({ visible: true }).first().click();
  await expect(page, `${label}: My Questionnaires opens this run’s questionnaire`).toHaveURL(new RegExp(`${escapeRegExp(janesQuestionnaire)}$`));
  expect(await unreadShown(page), `${label}: reaching the work another way reads nothing`).toBe(j0 + 1);

  await page.evaluate(() => { (window as Window & { notificationCentreNoReload?: boolean }).notificationCentreNoReload = true; });
  await answerAndSubmitQuestionnaire(page);
  await expect.poll(() => unreadShown(page), { message: `${label}: submitting reads the release’s notification, and the count drops by exactly that one on the next render` }).toBe(j0);
  expect(
    await page.evaluate(() => (window as Window & { notificationCentreNoReload?: boolean }).notificationCentreNoReload),
    `${label}: without a reload`,
  ).toBe(true);

  await page.goto('/app/notifications');
  const main = page.getByRole('main');
  await expect(main.getByRole('list', { name: 'All notifications' })).toBeVisible();
  await expect(main.locator(`a[href="${janesQuestionnaire}"]`), `${label}: the release’s notification stays in her history`).toHaveCount(1);
  await expect(main.locator('li[data-unread]').locator(`a[href="${janesQuestionnaire}"]`), `${label}: shown read`).toHaveCount(0);
}

test('NOTIFY01_SC3_ACTING_ON_THE_WORK_CLEARS_IT @journey: at 1440 submitting a questionnaire reached from My Questionnaires reads its release notification and the count drops by one', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await actingOnTheWorkClearsIt(page, testInfo, 1440);
});

test('NOTIFY01_SC3_ACTING_ON_THE_WORK_CLEARS_IT @journey: at 375 submitting a questionnaire reached from My Questionnaires reads its release notification and the count drops by one', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await actingOnTheWorkClearsIt(page, testInfo, 375);
});

/** Presses Alt+T, the toaster's shortcut (X-14), then Tab until `action` holds focus. */
async function reachToastAction(page: Page, action: Locator, label: string): Promise<void> {
  await expect(action).toBeVisible();
  await page.keyboard.press('Alt+T');
  for (let step = 0; step < 8 && !(await action.evaluate((element) => element === document.activeElement)); step += 1) {
    await page.keyboard.press('Tab');
  }
  await expect(action, `${label}: Alt+T, then Tab, reaches Undo`).toBeFocused();
}

/*
 * F1 (19.1-UI-REVIEW; X-34, UI-SPEC §5.3): from 768px each row ends with its mark control in a column of one width, so
 * the chevron of a read row (`Mark as unread`) and of an unread row (`Mark as read`) line up, at 1440 and at 768.
 */
async function expectChevronsInLine(page: Page, read: Locator, unread: Locator, label: string): Promise<void> {
  await expect(read.getByRole('button', { name: 'Mark as unread', exact: true }), `${label}: a read row`).toBeVisible();
  await expect(unread.getByRole('button', { name: 'Mark as read', exact: true }), `${label}: an unread row`).toBeVisible();
  const ends = (item: Locator) => item.evaluate((element) => ({
    chevron: element.querySelector('.notification-item-chevron')?.getBoundingClientRect().right ?? Number.NaN,
    pill: element.querySelector('button')?.getBoundingClientRect().width ?? Number.NaN,
  }));
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }]) {
    await page.setViewportSize(viewport);
    const [a, b] = [await ends(read), await ends(unread)];
    expect(
      Math.abs(a.chevron - b.chevron),
      `${label}: at ${viewport.width} the chevrons line up (a read row's ends at ${a.chevron}px beside its ${a.pill}px pill, an unread row's at ${b.chevron}px beside its ${b.pill}px pill)`,
    ).toBeLessThan(0.5);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

/*
 * F6 (19.1-UI-REVIEW; UI-SPEC §5.3 below 768px, "one §4 card per notification … at 16px padding"): at 375 the card's
 * block link is padded 16px on every side.
 */
async function expectPhoneCardPadding(item: Locator, label: string): Promise<void> {
  const padding = await item.evaluate((element) => {
    const link = element.querySelector('.notification-item-link');
    if (!link) return null;
    const style = getComputedStyle(link);
    return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
  });
  expect(padding, `${label}: the phone card's link is padded 16px on every side (top, end, bottom, start)`).toEqual(['16px', '16px', '16px', '16px']);
}

/*
 * NOTIFY-01 success criterion 3 on the Notifications page (D-14, D-27, D-29; UI-SPEC §5, §6.1; UI-D13, UI-D18): the
 * panel's unread figure opens the Unread view, whose total equals the header count. Mark as read and Mark as unread
 * change the item and the count at once and confirm politely; a marked item stays in place until the view is loaded
 * again. Mark all as read on the page moves focus to the heading, leaves the items in place shown read, and its Undo,
 * reached by keyboard (Alt+T), restores exactly that count. The page in All and Unread has no serious axe violation.
 */
async function pageMarksAndUnreadView(page: Page, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC3_PAGE_MARKS_AND_UNREAD_VIEW at ${width}`;
  const { title, questionnairePath, bobsNote, requestNumber, documentId } = await bobReleasesAndNotesOnJanesRequest(page, `Page marks at ${width}`, testInfo, label);
  const control = notificationControl(page);
  const main = page.getByRole('main');
  const heading = main.getByRole('heading', { level: 1, name: 'Notifications', exact: true });

  // D-29: every figure opens its records. The panel's unread figure opens the Unread view.
  const n = await unreadShown(page);
  const panel = await openPanel(page);
  await panel.getByRole('link', { name: `${n} unread notifications`, exact: true }).click();
  await expect(page, `${label}: the unread figure opens the Unread view`).toHaveURL(/\/app\/notifications\?view=unread$/);
  await expect(heading).toBeVisible();
  await expect(page).toHaveTitle('Notifications | IdamBox CSRM');
  await expect(main.getByRole('radio', { name: 'Unread', exact: true })).toBeChecked();
  const list = main.getByRole('list', { name: 'Unread notifications' });
  await expect(list).toBeVisible();
  expect(await shownListTotal(page), `${label}: D-14, the Unread view’s total equals the header count`).toBe(n);
  /*
   * The panel closes as its figure opens the page, and leaves by its exit motion (globals.css, sheet-motion.ts). Axe
   * measures contrast through the panel's still-changing opacity, so a scan in that moment reads its fading text as low
   * contrast. The scan waits until the panel has gone, as openNotificationFromPanel does after an item.
   */
  await expect(panel, `${label}: the panel has closed before the scan`).toHaveCount(0);
  await expectNoSeriousViolations(page, `the Notifications page, Unread view, at ${width}px`);
  if (width === 375) await expectNoHorizontalOverflow(page, `${label} (Unread view)`);

  const noteItem = list.getByRole('listitem').filter({ hasText: title });
  const releaseItem = list.getByRole('listitem').filter({ has: page.locator(`a[href="${questionnairePath}"]`) });
  await expect(noteItem, `${label}: this run’s note is listed once`).toHaveCount(1);
  await expect(releaseItem, `${label}: this run’s release is listed once`).toHaveCount(1);

  const markRead = noteItem.getByRole('button', { name: 'Mark as read', exact: true });
  await expect(markRead, `${label}: the mark is described by its sentence`).toHaveAccessibleDescription(`Bob Doe added a note to a request: ${requestNumber} · ${title}`);
  await markRead.click();
  await expect(control, `${label}: Mark as read lowers the count at once`).toHaveAccessibleName(controlName(n - 1));
  await expect(noteItem.getByRole('status'), `${label}: Mark as read confirms politely`).toHaveText('Marked as read');
  const markUnread = noteItem.getByRole('button', { name: 'Mark as unread', exact: true });
  await expect(markUnread, `${label}: the read item stays in the Unread view`).toBeVisible();
  await markUnread.click();
  await expect(control, `${label}: Mark as unread raises it again`).toHaveAccessibleName(controlName(n));
  await expect(noteItem.getByRole('status')).toHaveText('Marked as unread');
  await noteItem.getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(control).toHaveAccessibleName(controlName(n - 1));
  await expect(noteItem.getByRole('status')).toHaveText('Marked as read');

  await page.reload();
  await expect(list).toBeVisible();
  await expect(noteItem, `${label}: loaded again, the Unread view leaves the read item out`).toHaveCount(0);
  expect(await shownListTotal(page), `${label}: D-14, the total still equals the header count`).toBe(n - 1);

  // Mark all as read on the page, and its Undo by keyboard (X-14).
  const before = await unreadShown(page);
  await main.getByRole('button', { name: 'Mark all as read', exact: true }).click();
  await expect(control, `${label}: Mark all as read clears the count at once`).toHaveAccessibleName('Notifications');
  await expect(heading, `${label}: UI-D13, focus moves to the page heading`).toBeFocused();
  await expect(main.getByRole('button', { name: 'Mark all as read', exact: true }), `${label}: UI-D17, the button leaves`).toHaveCount(0);
  await expect(releaseItem.getByRole('button', { name: 'Mark as unread', exact: true }), `${label}: the items stay in place, shown read`).toBeVisible();
  const marked = toastWith(page, markedToast(before, true));
  await expect(marked, `${label}: the toast names the count read just before`).toBeVisible();
  const undo = marked.getByRole('button', { name: 'Undo', exact: true });
  await reachToastAction(page, undo, label);
  await page.keyboard.press('Enter');
  await expect(control, `${label}: Undo restores exactly that count`).toHaveAccessibleName(controlName(before));
  await expect(toastWith(page, markedToast(before, false)), `${label}: Undo confirms what it marked unread`).toBeVisible();

  await main.getByRole('radio', { name: 'All', exact: true }).click();
  await expect(page, `${label}: All has no view parameter`).toHaveURL(/\/app\/notifications$/);
  await expect(main.getByRole('list', { name: 'All notifications' })).toBeVisible();
  const allNote = main.getByRole('list', { name: 'All notifications' }).getByRole('listitem').filter({ hasText: title });
  await expect(allNote, `${label}: All keeps the read note`).toHaveCount(1);
  await expectNoSeriousViolations(page, `the Notifications page, All view, at ${width}px`);
  if (width === 375) await expectNoHorizontalOverflow(page, `${label} (All view)`);
  const allRelease = main.getByRole('list', { name: 'All notifications' }).getByRole('listitem').filter({ has: page.locator(`a[href="${questionnairePath}"]`) });
  if (width === 1440) await expectChevronsInLine(page, allNote, allRelease, label);
  if (width === 375) await expectPhoneCardPadding(allNote, label);

  /*
   * Clean-up for the shared database (D-22): reading a notification never moves the note read state, so Jane reads Bob's
   * note in her thread and no later spec finds it new. She first marks its notification unread on the page, so the silent
   * read's own count drop shows the note read is recorded before any reload (as 19.1-09's journey waits).
   */
  await allNote.getByRole('button', { name: 'Mark as unread', exact: true }).click();
  await expect(control, `${label} (clean-up): the note’s notification is unread again`).toHaveAccessibleName(controlName(before + 1));
  await page.goto(requestorPath(documentId));
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await noteWith(page, requestNumber, bobsNote).scrollIntoViewIfNeeded();
  await expect(control, `${label} (clean-up): the note read is recorded`).toHaveAccessibleName(controlName(before));
  await expectNoneNewOnNextRender(page, requestNumber, `${label} (clean-up)`);
}

test('NOTIFY01_SC3_PAGE_MARKS_AND_UNREAD_VIEW @journey: at 1440 the Notifications page marks in place, its Unread view matches the count, and Mark all as read undoes by keyboard', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await pageMarksAndUnreadView(page, testInfo, 1440);
});

test('NOTIFY01_SC3_PAGE_MARKS_AND_UNREAD_VIEW @journey: at 375 the Notifications page marks in place, its Unread view matches the count, and Mark all as read undoes by keyboard', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await pageMarksAndUnreadView(page, testInfo, 375);
});

/** What Maya must never see of this run: its request number and title, the questionnaire's number and its page. */
type RunTraces = { texts: readonly string[]; hrefs: readonly string[] };

/**
 * Maya, an unrelated Requestor signed in throughout (T-19.1-30): her count stays at the reading taken at the start, and
 * her header, panel and Notifications page show no sentence, number, title or link of this run's records.
 */
async function expectMayaUntouched(maya: Page, m0: number, traces: RunTraces, label: string): Promise<void> {
  /* TE-01: the settled count, so a count-only leak shows even when Maya started at 0. */
  await maya.goto('/app');
  expect(await unreadShown(maya), `${label}: Maya’s count does not move`).toBe(m0);
  /* The header is read before the panel opens: below 768px the open sheet is modal and hides the header's landmark. */
  const surfaces: [string, () => Promise<Locator>][] = [['header', async () => maya.getByRole('banner')], ['panel', () => openPanel(maya)]];
  let panel: Locator | null = null;
  for (const [surface, open] of surfaces) {
    const region = await open();
    if (surface === 'panel') panel = region;
    const text = (await region.textContent()) ?? '';
    for (const trace of traces.texts) expect(text.includes(trace), `${label}: Maya’s ${surface} shows nothing of ${trace}`).toBe(false);
    for (const href of traces.hrefs) await expect(region.locator(`a[href="${href}"]`), `${label}: Maya’s ${surface} links nowhere into ${href}`).toHaveCount(0);
  }
  await maya.keyboard.press('Escape');
  await expect(panel!).toHaveCount(0);
  await maya.goto('/app/notifications');
  const main = maya.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Notifications', exact: true })).toBeVisible();
  await expect(main.getByRole('list', { name: 'All notifications' }).or(main.getByRole('heading', { name: 'No notifications yet', exact: true }))).toBeVisible();
  const pageText = (await main.textContent()) ?? '';
  for (const trace of traces.texts) expect(pageText.includes(trace), `${label}: Maya’s page shows nothing of ${trace}`).toBe(false);
  for (const href of traces.hrefs) await expect(main.locator(`a[href="${href}"]`), `${label}: Maya’s page links nowhere into ${href}`).toHaveCount(0);
}

/**
 * How many of Jane's items, in the panel and on the page (All), open `href`, and how many of them are unread. A release
 * after a return leaves the earlier release in her history as read (D-21), beside exactly one new unread item.
 */
async function janesItemsOpening(page: Page, href: string, expected: { all: number; unread: number }, label: string): Promise<void> {
  await page.goto('/app');
  const panel = await openPanel(page);
  await expect(panel.locator(`a[href="${href}"]`), `${label}: in Jane’s panel`).toHaveCount(expected.all);
  await expect(panel.locator('li[data-unread]').locator(`a[href="${href}"]`), `${label}: unread in Jane’s panel`).toHaveCount(expected.unread);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await page.goto('/app/notifications');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Notifications', exact: true })).toBeVisible();
  await expect(main.getByRole('list', { name: 'All notifications' })).toBeVisible();
  await expect(main.locator(`a[href="${href}"]`), `${label}: on Jane’s page`).toHaveCount(expected.all);
  await expect(main.locator('li[data-unread]').locator(`a[href="${href}"]`), `${label}: unread on Jane’s page`).toHaveCount(expected.unread);
}

/*
 * NOTIFY-01 success criterion 4 (D-13, D-15, D-21; T-19.1-30): a notification about a record the person can no longer
 * read leaves them. Bob returns this run's released questionnaire to analyst review while Jane's notification of it is
 * still unread: it leaves her panel and page, and her count is one less than the reading taken before the return.
 * Releasing again leaves exactly one item naming the questionnaire, and her count one more than before. Maya, signed in
 * throughout in a browser of her own, keeps her count and sees nothing of this run at any step. The API's refusals
 * (Maya's 404, the service identity's 403) are proven in Strapi (19.1-04), not here.
 */
async function lostAccessAndUnrelatedRequestor(page: Page, browser: Browser, testInfo: TestInfo, width: 1440 | 375): Promise<void> {
  const label = `NOTIFY01_SC4_LOST_ACCESS_AND_UNRELATED_REQUESTOR at ${width}`;
  const viewport = width === 375 ? { width: 375, height: 812 } : { width: 1440, height: 900 };
  const mayaContext = await browser.newContext({ baseURL: webOrigin, viewport });
  try {
    const maya = await mayaContext.newPage();
    await signInAs(maya, 'Secondary Requestor');
    const m0 = await unreadAtStart(maya);

    const { requestNumber, title } = await janesRequestWithQuestionnaire(page, `Lost access at ${width}`, testInfo);
    const questionnaireHref = await generateQuestionnaire(page, label);
    await page.goto(questionnaireHref);
    const questionnaire = await pageHeaderRecord(page);
    const janesQuestionnaire = `/app/questionnaires/${questionnaireHref.split('/').at(-1)!}`;
    /* The questionnaire's title is the generator's, which may not be this run's own, so it is a trace only when it names the run. */
    const traces: RunTraces = {
      texts: [requestNumber, title, questionnaire.number, ...(questionnaire.title.includes(title) ? [questionnaire.title] : [])],
      hrefs: [janesQuestionnaire, questionnaireHref],
    };

    await switchTo(page, 'Requestor');
    const j0 = await unreadAtStart(page);
    await switchTo(page, 'Security Analyst');
    await releaseQuestionnaire(page, questionnaireHref);
    await switchTo(page, 'Requestor');
    await page.goto('/app');
    await expect(notificationControl(page), `${label}: Jane is told of the release`).toHaveAccessibleName(controlName(j0 + 1));
    await janesItemsOpening(page, janesQuestionnaire, { all: 1, unread: 1 }, `${label}: the release is listed once`);
    await expectMayaUntouched(maya, m0, traces, `${label} (after the release)`);

    // The return reads it (D-21) and takes it out of what Jane can read (D-13), while it is still unread.
    await page.goto('/app');
    const beforeReturn = await unreadShown(page);
    await switchTo(page, 'Security Analyst');
    await page.goto(questionnaireHref);
    await page.getByRole('region', { name: 'Questionnaire governance' }).getByRole('button', { name: 'Return to analyst review' }).click();
    const returnDialog = page.getByRole('alertdialog', { name: 'Return questionnaire to analyst review?' });
    await returnDialog.getByLabel('Reason').fill(`Revising the questions for ${title}.`);
    await returnDialog.getByRole('button', { name: 'Return to analyst review' }).click();
    await expect(returnDialog).toBeHidden();
    await expect(page.getByRole('region', { name: 'Questionnaire governance' }).getByRole('button', { name: 'Release questionnaire' })).toBeVisible();
    await switchTo(page, 'Requestor');
    await page.goto('/app');
    // TE-01: the settled count, which the pending control's name cannot stand in for when it is 0.
    expect(await unreadShown(page), `${label}: Jane’s count is one less than before the return`).toBe(beforeReturn - 1);
    await janesItemsOpening(page, janesQuestionnaire, { all: 0, unread: 0 }, `${label}: the returned questionnaire’s notification leaves`);
    await expectMayaUntouched(maya, m0, traces, `${label} (after the return)`);

    // Released again: exactly one item names the questionnaire, and the count is one more than before.
    await page.goto('/app');
    const beforeRelease = await unreadShown(page);
    await switchTo(page, 'Security Analyst');
    await releaseQuestionnaire(page, questionnaireHref);
    await switchTo(page, 'Requestor');
    await page.goto('/app');
    await expect(notificationControl(page), `${label}: Jane’s count is one more than before the release`).toHaveAccessibleName(controlName(beforeRelease + 1));
    await janesItemsOpening(page, janesQuestionnaire, { all: 2, unread: 1 }, `${label}: released again, exactly one new item names it beside the read history`);
    await expectMayaUntouched(maya, m0, traces, `${label} (after the release again)`);

    // Jane opens the new one from her Notifications page in one step, which reads it.
    const item = page.getByRole('main').locator('li[data-unread]').locator(`a[href="${janesQuestionnaire}"]`);
    await expect(item.locator('.notification-item-sentence')).toHaveText(`A Security Analyst released a questionnaire for you to answer: ${questionnaire.number} · ${questionnaire.title}`);
    await item.click();
    await expect(page, `${label}: the page opens the questionnaire in one step`).toHaveURL(new RegExp(`${escapeRegExp(janesQuestionnaire)}$`));
    await expect(notificationControl(page), `${label}: opening reads it`).toHaveAccessibleName(controlName(beforeRelease));
  } finally {
    await mayaContext.close();
  }
}

test('NOTIFY01_SC4_LOST_ACCESS_AND_UNRELATED_REQUESTOR @journey: at 1440 a questionnaire returned to review leaves Jane, a release again shows it once, and Maya sees nothing', async ({ page, browser }, testInfo) => {
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectStrapiHealthy(page);
  await lostAccessAndUnrelatedRequestor(page, browser, testInfo, 1440);
});

test('NOTIFY01_SC4_LOST_ACCESS_AND_UNRELATED_REQUESTOR @journey: at 375 a questionnaire returned to review leaves Jane, a release again shows it once, and Maya sees nothing', async ({ page, browser }, testInfo) => {
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStrapiHealthy(page);
  await lostAccessAndUnrelatedRequestor(page, browser, testInfo, 375);
});
