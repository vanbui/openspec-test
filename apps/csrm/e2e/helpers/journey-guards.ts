import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import { strapiRequest, type Persona } from './strapi-api';

/*
 * The negative cases every step of the post-demo journey re-proves (Phase 17, plan 17-19; D-24, D-32, D-37; SC5, SC6):
 * Maya, an unrelated Requestor, gets the missing record's answer in the UI and the API at every stage; Riley, a
 * nominated risk owner, reads nothing before release for response and may respond only on their own risks, and only
 * while the round is open and they have not submitted; Bob, the Security Analyst, takes no part and so has no response
 * of his own. Each helper is called after every step that changes the assessment's stage.
 */

/** The records a guard checks: the assessment, its request's title and two of its active Risks. */
export type GuardedRecords = {
  assessmentId: string;
  assessmentNumber: string;
  requestTitle: string;
  /** An active Risk of the assessment that Riley owns. */
  riskId: string;
  /** An active Risk Riley does not own (one of Jane's), on which Riley may not respond. */
  notRileysRiskId: string;
};

/**
 * The assessment's stage, as far as the guards need it. `released-for-response` is checked while the round is open,
 * before and after Riley submits (`rileyHasSubmitted`).
 */
export type GuardedStage = 'not-shared' | 'released-for-response' | 'with-security-analyst' | 'released';

/** A person the UI guard checks: the name its messages use and the label the header's banner shows for them. */
export type GuardedPerson = { name: string; banner: string };

const maya: GuardedPerson = { name: 'Maya', banner: 'Secondary Requestor' };

/** Riley Chen, 17-02's Payroll Manager persona. */
export const rileyChen: GuardedPerson = { name: 'Riley', banner: 'Payroll Manager' };

/**
 * A documentId no record holds, in Strapi's own shape (24 lowercase letters and digits): a refusal of a record that
 * exists must read exactly as this id's answer, so it never reveals that the record exists (TE-11).
 */
const missingId = 'e2emissingrecord00000000';

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The in-shell not-found page (11 §2.4; 17-UI-SPEC §6.5), with nothing of the record on it. */
async function expectInShellNotFound(page: Page, person: GuardedPerson, records: GuardedRecords, label: string): Promise<void> {
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Page not found', exact: true }), `${label}: the in-shell not-found page`).toBeVisible();
  await expect(main.getByText('The page you asked for doesn’t exist or has moved.', { exact: true }), `${label}: the not-found copy`).toBeVisible();
  await expect(page.getByRole('banner').getByText(person.banner, { exact: true }), `${label}: the shell is kept`).toBeVisible();
  for (const fact of [records.assessmentNumber, records.requestTitle]) {
    await expect(page.locator('body'), `${label}: nothing of the record shows`).not.toContainText(fact);
  }
}

/* The header's notification control, whatever its count (19.1 UI-SPEC §1.1). */
function notificationControl(page: Page): Locator {
  return page.getByRole('banner').getByRole('button', { name: /^Notifications(, [1-9]\d* unread)?$/ });
}

/**
 * Opens the header's notification panel and returns it. Straight after a navigation the header may not have hydrated
 * yet, so a lost click is clicked again, and a click that landed is never repeated (TE-04; Ctrl+K's pattern below).
 */
export async function openNotificationPanel(page: Page): Promise<Locator> {
  const control = notificationControl(page);
  await expect(async () => {
    if ((await control.getAttribute('aria-expanded')) !== 'true') await control.click();
    await expect(control).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
  }).toPass();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await expect(panel).toBeVisible();
  return panel;
}

/* The header's quick-find control (Phase 11 D-49), found while the header is hidden behind an open dialog too. */
function quickFindControl(page: Page): Locator {
  return page.getByRole('banner', { includeHidden: true }).getByRole('button', { name: /^Search\b/, includeHidden: true });
}

/**
 * `person` sees nothing of the assessment (D-24; 17-UI-SPEC §6.5): the in-shell not-found page on the assessment and on
 * its report, and no row for it in their My risk assessments, on Home, in their notifications or in quick find.
 */
export async function expectNotFoundFor(page: Page, person: GuardedPerson, records: GuardedRecords, label: string): Promise<void> {
  const who = person.name;
  const path = `/app/assessments/${encodeURIComponent(records.assessmentId)}`;
  await page.goto(path);
  await expectInShellNotFound(page, person, records, `${label}: ${who} on the assessment`);
  await page.goto(`${path}/report`);
  await expectInShellNotFound(page, person, records, `${label}: ${who} on the report`);

  const main = page.getByRole('main');
  await page.goto(`/app/assessments?q=${encodeURIComponent(records.assessmentNumber)}`);
  await expect(main.getByRole('heading', { level: 1, name: 'My risk assessments', exact: true })).toBeVisible();
  await expect(main.getByRole('searchbox', { name: 'Search risk assessments' })).toHaveValue(records.assessmentNumber);
  // The search chip repeats the term, so the list is read by its rows: none opens the assessment.
  await expect(main.getByText('No risk assessments match these filters', { exact: true }), `${label}: ${who}’s My risk assessments finds nothing`).toBeVisible();
  await expect(main.locator(`a[href^="/app/assessments/${encodeURIComponent(records.assessmentId)}"]`), `${label}: ${who}’s My risk assessments has no row for it`).toHaveCount(0);

  await page.goto('/app');
  await expect(main.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
  for (const fact of [records.assessmentNumber, records.requestTitle]) {
    await expect(main, `${label}: ${who}’s Home shows nothing of it`).not.toContainText(fact);
  }

  const panel = await openNotificationPanel(page);
  await expect(panel.getByRole('list', { name: 'Latest notifications' }).or(panel.getByText('No notifications yet', { exact: true }))).toBeVisible();
  await expect(panel.locator(`a[href^="${path}"]`), `${label}: no notification of ${who}’s opens it`).toHaveCount(0);
  await expect(panel, `${label}: no notification of ${who}’s names it`).not.toContainText(records.assessmentNumber);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  /*
   * Quick find opens with Ctrl+K. Straight after a navigation the header may not have hydrated yet, so a lost press is
   * pressed again, and a press that landed is never repeated (quick-find.spec.ts's pattern).
   */
  await expect(async () => {
    if ((await quickFindControl(page).getAttribute('aria-expanded')) !== 'true') await page.keyboard.press('Control+K');
    await expect(quickFindControl(page)).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
  }).toPass();
  const search = page.getByRole('dialog', { name: 'Search' });
  await search.getByRole('combobox', { name: 'Search by number or title' }).fill(records.assessmentNumber);
  await expect(search.getByText(`No matches for “${records.assessmentNumber}”`, { exact: true }), `${label}: ${who}’s quick find finds nothing`).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
}

/** Maya, an unrelated Requestor, sees nothing of the assessment at any stage (D-24). */
export async function expectNotFoundForMaya(page: Page, records: GuardedRecords, label: string): Promise<void> {
  await expectNotFoundFor(page, maya, records, label);
}

/** The savedAt a person's own response carries now, read as Strapi serves it. */
function savedAtOf(json: unknown): string | null {
  const body = (typeof json === 'object' && json !== null && 'data' in json ? (json as { data: unknown }).data : json) as { savedAt?: unknown } | null;
  return typeof body?.savedAt === 'string' ? body.savedAt : null;
}

/**
 * `identity`'s GET of `path` is the missing record's 404, and its body is exactly a fabricated id's at the same path
 * (TE-11): a refusal that named a reason or the record would reveal that the record exists. `ids` are the real ids in
 * `path`, each replaced by the fabricated one.
 */
async function expectMissingRecord(api: APIRequestContext, identity: Persona, path: string, ids: readonly string[], message: string): Promise<void> {
  const refused = await strapiRequest(api, { identity, method: 'GET', path });
  const fabricated = ids.reduce((current, id) => current.split(encodeURIComponent(id)).join(missingId), path);
  const missing = await strapiRequest(api, { identity, method: 'GET', path: fabricated });
  expect(missing.status, `${message}: the fabricated id is the missing record’s 404`).toBe(404);
  expect(refused.status, `${message} is the missing record’s 404`).toBe(404);
  expect(refused.json, `${message} reads exactly as a missing id’s 404`).toEqual(missing.json);
}

/**
 * Riley's save of a draft that comments on `riskId` is refused with `[status, reason]`, and writes nothing: his own
 * response's savedAt is unchanged.
 */
async function expectRileysSaveRefused(api: APIRequestContext, assessment: string, riskId: string, refusal: [number, string], message: string): Promise<void> {
  const before = await strapiRequest(api, { identity: 'Riley', method: 'GET', path: `${assessment}/my_response` });
  expect(before.status, `${message}: Riley reads their own response`).toBe(200);
  const expectedSavedAt = savedAtOf(before.json);
  const save = await strapiRequest(api, {
    identity: 'Riley',
    method: 'PUT',
    path: `${assessment}/my_response`,
    body: {
      expectedSavedAt,
      draft: { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId, controls: [], comment: 'A comment the guard expects to be refused.' }] },
    },
  });
  expect([save.status, save.reason], `${message} is ${refusal[0]} ${refusal[1]}`).toEqual(refusal);
  const after = await strapiRequest(api, { identity: 'Riley', method: 'GET', path: `${assessment}/my_response` });
  expect(savedAtOf(after.json), `${message}: the refused save wrote nothing`).toBe(expectedSavedAt);
}

/**
 * The API half of every negative (D-24, D-32, D-37), each request sent as the named persona with only the development
 * identity header, so each answer comes from record scope:
 * - Maya gets 404 on the assessment, its Risks, a Risk's control implementations, its rounds and her own response,
 *   each body exactly a fabricated id's;
 * - Riley gets the same 404 on the assessment and on a response before release for response, and can read it after;
 *   while the round is open and before Riley submits, a save naming a Risk Riley does not own is 403
 *   RESPONSE_NOT_PERMITTED; once Riley has submitted, a save on Riley's own Risk is 409 RESPONSE_ALREADY_SUBMITTED; with
 *   the Security Analyst (no round open) it is 409 RESPONSE_ROUND_NOT_OPEN; none of them writes anything;
 * - Bob, a Security Analyst who takes no part, gets 403 NOT_A_PARTICIPANT on `my_response`: the analyst can neither
 *   respond nor accept for a participant.
 */
export async function expectApiRefusals(
  api: APIRequestContext,
  records: GuardedRecords,
  stage: GuardedStage,
  label: string,
  options: { rileyHasSubmitted?: boolean } = {},
): Promise<void> {
  const assessment = `/v1/risk_assessments/${encodeURIComponent(records.assessmentId)}`;
  const ids = [records.assessmentId, records.riskId];
  const mayaPaths = [
    assessment,
    `${assessment}/risks`,
    `/v1/risks/${encodeURIComponent(records.riskId)}/control_implementations`,
    `${assessment}/response_rounds`,
    `${assessment}/my_response`,
  ];
  for (const path of mayaPaths) {
    await expectMissingRecord(api, 'Maya', path, ids, `${label}: Maya GET ${path.replace(records.assessmentId, '{assessment}').replace(records.riskId, '{risk}')}`);
  }

  const bob = await strapiRequest(api, { identity: 'Bob', method: 'GET', path: `${assessment}/my_response` });
  expect([bob.status, bob.reason], `${label}: Bob takes no part, so my_response is 403 NOT_A_PARTICIPANT`).toEqual([403, 'NOT_A_PARTICIPANT']);

  if (stage === 'not-shared') {
    await expectMissingRecord(api, 'Riley', assessment, ids, `${label}: Riley reads nothing before release for response: GET {assessment}`);
    await expectMissingRecord(api, 'Riley', `${assessment}/my_response`, ids, `${label}: Riley has no response before release for response: GET {assessment}/my_response`);
    return;
  }
  const rileyRead = await strapiRequest(api, { identity: 'Riley', method: 'GET', path: assessment });
  expect(rileyRead.status, `${label}: Riley, a nominated risk owner, reads the assessment once it is shared`).toBe(200);

  if (stage === 'released-for-response' && !options.rileyHasSubmitted) {
    await expectRileysSaveRefused(api, assessment, records.notRileysRiskId, [403, 'RESPONSE_NOT_PERMITTED'], `${label}: Riley’s save naming Jane’s risk`);
  } else if (stage === 'released-for-response') {
    await expectRileysSaveRefused(api, assessment, records.riskId, [409, 'RESPONSE_ALREADY_SUBMITTED'], `${label}: Riley’s save on their own risk after submitting`);
  } else if (stage === 'with-security-analyst') {
    await expectRileysSaveRefused(api, assessment, records.riskId, [409, 'RESPONSE_ROUND_NOT_OPEN'], `${label}: Riley’s save with no round open`);
  }
}

export { escapeRegExp };
