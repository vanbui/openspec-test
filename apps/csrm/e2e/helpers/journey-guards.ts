import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import { strapiOrigin } from '../harness-urls';
import { personaIdentities, strapiRequest, type Persona } from './strapi-api';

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
  /**
   * Phase 20 (plan 20-23; D-21): the released Risk whose treatment the run tracks. Once set, Maya's not-found checks also
   * open its owner page and its register detail.
   */
  trackedRiskId?: string;
  /**
   * 20-review E2E-14: the tracked Risk's number, set with `trackedRiskId`. Every not-found check then also proves that
   * nothing of the Risk shows, and Maya's quick find is searched for it too.
   */
  trackedRiskNumber?: string;
};

/**
 * The assessment's stage, as far as the guards need it. `released-for-response` is checked while the round is open,
 * before and after Riley submits (`rileyHasSubmitted`). Phase 17.1 (plan 17.1-18): `awaiting-acceptance` is the stage of
 * the open acceptance round, and `released` is the released assessment, with its request closed under 17.1's flow.
 * Phase 17.2 (plan 17.2-15): `returned` is the assessment after a send back and before resubmission: no round is open and
 * the assessment is with the Security Analyst again. Phase 20 (plan 20-23): `tracking` is the released assessment once a
 * treatment on it is tracked after release; it reads as `released` for every earlier probe.
 */
export type GuardedStage = 'not-shared' | 'released-for-response' | 'with-security-analyst' | 'awaiting-acceptance' | 'returned' | 'released' | 'tracking';

/**
 * Phase 17.2 (plan 17.2-15): the contest probes' facts, set once the run has raised a point: a point's number and the
 * acceptance round the probes name.
 */
export type ContestProbe = { pointNumber: number; roundNumber: number };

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

/** The facts no page of `records` may show to a person refused it: the assessment's, and the tracked Risk's once set. */
const guardedFacts = (records: GuardedRecords): string[] => [records.assessmentNumber, records.requestTitle, ...(records.trackedRiskNumber ? [records.trackedRiskNumber] : [])];

/** The in-shell not-found page (11 §2.4; 17-UI-SPEC §6.5), with nothing of the record on it. */
async function expectInShellNotFound(page: Page, person: GuardedPerson, records: GuardedRecords, label: string): Promise<void> {
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Page not found', exact: true }), `${label}: the in-shell not-found page`).toBeVisible();
  await expect(main.getByText('The page you asked for doesn’t exist or has moved.', { exact: true }), `${label}: the not-found copy`).toBeVisible();
  await expect(page.getByRole('banner').getByText(person.banner, { exact: true }), `${label}: the shell is kept`).toBeVisible();
  for (const fact of guardedFacts(records)) {
    await expect(page.locator('body'), `${label}: nothing of the record shows`).not.toContainText(fact);
  }
}

/**
 * Phase 20 (20-23; D-21): `person`'s page at `path` reads exactly as the same page for a fabricated id, in the shell and
 * with nothing of the record on it. The register detail answers a Requestor with the register's own refusal before any
 * record is read (Phase 11), so the guard proves that answer is the same for the real Risk as for no Risk at all.
 */
async function expectPageAsFabricated(page: Page, person: GuardedPerson, records: GuardedRecords, path: string, fabricatedPath: string, label: string): Promise<void> {
  const main = page.getByRole('main');
  const settled = async () => {
    await expect(main.getByRole('heading', { level: 1 }), `${label}: the page has its heading`).toBeVisible();
    await expect(main.getByRole('status').filter({ hasText: /^Loading/ }), `${label}: the page has loaded`).toHaveCount(0);
    return (await main.innerText()).replace(/\s+/g, ' ').trim();
  };
  await page.goto(fabricatedPath);
  const fabricated = await settled();
  await page.goto(path);
  await expect.poll(settled, { message: `${label} reads exactly as a fabricated id’s page`, timeout: 15_000 }).toBe(fabricated);
  await expect(page.getByRole('banner').getByText(person.banner, { exact: true }), `${label}: the shell is kept`).toBeVisible();
  for (const fact of guardedFacts(records)) {
    await expect(page.locator('body'), `${label}: nothing of the record shows`).not.toContainText(fact);
  }
}

/* The header's notification control, whatever its count (19.1 UI-SPEC §1.1). */
export function notificationControl(page: Page): Locator {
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
  if (records.trackedRiskId) {
    // Phase 20 (20-23; D-21): the tracked Risk's owner page and its register detail are the not-found page too.
    const risk = encodeURIComponent(records.trackedRiskId);
    await page.goto(`/app/my-risks/${risk}`);
    await expectInShellNotFound(page, person, records, `${label}: ${who} on the tracked risk’s owner page`);
    await expectPageAsFabricated(page, person, records, `/app/risks/${risk}`, `/app/risks/${missingId}`, `${label}: ${who} on the tracked risk’s register detail`);
  }

  const main = page.getByRole('main');
  await page.goto(`/app/assessments?q=${encodeURIComponent(records.assessmentNumber)}`);
  await expect(main.getByRole('heading', { level: 1, name: 'My risk assessments', exact: true })).toBeVisible();
  await expect(main.getByRole('searchbox', { name: 'Search risk assessments' })).toHaveValue(records.assessmentNumber);
  // The search chip repeats the term, so the list is read by its rows: none opens the assessment.
  await expect(main.getByText('No risk assessments match these filters', { exact: true }), `${label}: ${who}’s My risk assessments finds nothing`).toBeVisible();
  await expect(main.locator(`a[href^="/app/assessments/${encodeURIComponent(records.assessmentId)}"]`), `${label}: ${who}’s My risk assessments has no row for it`).toHaveCount(0);

  await page.goto('/app');
  await expect(main.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
  for (const fact of guardedFacts(records)) {
    await expect(main, `${label}: ${who}’s Home shows nothing of it`).not.toContainText(fact);
  }

  const panel = await openNotificationPanel(page);
  await expect(panel.getByRole('list', { name: 'Latest notifications' }).or(panel.getByText('No notifications yet', { exact: true }))).toBeVisible();
  await expect(panel.locator(`a[href^="${path}"]`), `${label}: no notification of ${who}’s opens it`).toHaveCount(0);
  for (const number of [records.assessmentNumber, ...(records.trackedRiskNumber ? [records.trackedRiskNumber] : [])]) {
    await expect(panel, `${label}: no notification of ${who}’s names ${number}`).not.toContainText(number);
  }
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
  // E2E-14: the tracked Risk's number is searched too, once set.
  for (const number of [records.assessmentNumber, ...(records.trackedRiskNumber ? [records.trackedRiskNumber] : [])]) {
    await search.getByRole('combobox', { name: 'Search by number or title' }).fill(number);
    await expect(search.getByText(`No matches for “${number}”`, { exact: true }), `${label}: ${who}’s quick find finds nothing for ${number}`).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
}

/**
 * Maya, an unrelated Requestor, sees nothing of the assessment at any stage (D-24). Phase 17.2 (plan 17.2-15; 17.2-UI-SPEC
 * §9): its history route and its first contest point's address are the in-shell not-found page too, with no point sheet.
 */
export async function expectNotFoundForMaya(page: Page, records: GuardedRecords, label: string): Promise<void> {
  await expectNotFoundFor(page, maya, records, label);
  const path = `/app/assessments/${encodeURIComponent(records.assessmentId)}`;
  await page.goto(`${path}/history`);
  await expectInShellNotFound(page, maya, records, `${label}: Maya on the history`);
  await page.goto(`${path}#point-1`);
  await expectInShellNotFound(page, maya, records, `${label}: Maya on #point-1`);
  await expect(page.getByRole('dialog', { name: /^Contest point / }), `${label}: Maya gets no point sheet`).toHaveCount(0);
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
  // TE-09: two bodies that do not parse would compare equal as null, so the refused body must parse first.
  expect(refused.json, `${message}: the refused body is JSON`).not.toBeNull();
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

/** A well-formed decision on `riskId` (D-34), so a refusal comes from who sends it, never from the body. */
function decisionProbe(riskId: string): { items: unknown[] } {
  return { items: [{ riskId, roundNumber: 1, act: 'decide', choice: 'Accept', rationale: 'A decision the guard expects to be refused.' }] };
}

/**
 * Phase 17.1's acceptance probes (plan 17.1-18; D-31, D-56; SC6): Maya gets the missing record's 404 on the acceptance
 * rounds and on recording a decision, each exactly a fabricated id's; Bob, the Security Analyst who takes no part, is
 * refused 403 NOT_A_PARTICIPANT, so the analyst can never accept for a risk owner; Riley, once he reads the assessment,
 * is refused a decision on Jane's risk with 403 DECISION_NOT_PERMITTED while it can still change, and with 409
 * ASSESSMENT_NOT_MUTABLE once it is released (read-only for everyone, checked before who is named). None writes anything.
 */
async function expectAcceptanceRefusals(api: APIRequestContext, records: GuardedRecords, stage: GuardedStage, label: string): Promise<void> {
  const assessment = `/v1/risk_assessments/${encodeURIComponent(records.assessmentId)}`;
  const ids = [records.assessmentId, records.riskId];
  await expectMissingRecord(api, 'Maya', `${assessment}/acceptance_rounds`, ids, `${label}: Maya GET {assessment}/acceptance_rounds`);
  const mayaDecision = await strapiRequest(api, { identity: 'Maya', method: 'POST', path: `${assessment}/risk_decisions`, body: decisionProbe(records.riskId) });
  const fabricated = await strapiRequest(api, { identity: 'Maya', method: 'POST', path: `/v1/risk_assessments/${missingId}/risk_decisions`, body: decisionProbe(records.riskId) });
  expect(fabricated.status, `${label}: Maya POST on a fabricated id is the missing record’s 404`).toBe(404);
  expect(mayaDecision.status, `${label}: Maya POST {assessment}/risk_decisions is the missing record’s 404`).toBe(404);
  expect(mayaDecision.json, `${label}: Maya POST {assessment}/risk_decisions: the refused body is JSON (TE-09)`).not.toBeNull();
  expect(mayaDecision.json, `${label}: Maya POST {assessment}/risk_decisions reads exactly as a missing id’s 404`).toEqual(fabricated.json);

  const bob = await strapiRequest(api, { identity: 'Bob', method: 'POST', path: `${assessment}/risk_decisions`, body: decisionProbe(records.riskId) });
  expect([bob.status, bob.reason], `${label}: Bob takes no part, so recording a decision is 403 NOT_A_PARTICIPANT (the analyst cannot accept)`).toEqual([403, 'NOT_A_PARTICIPANT']);

  if (stage === 'not-shared') return;
  const riley = await strapiRequest(api, { identity: 'Riley', method: 'POST', path: `${assessment}/risk_decisions`, body: decisionProbe(records.notRileysRiskId) });
  const refusal: [number, string] = stage === 'released' || stage === 'tracking' ? [409, 'ASSESSMENT_NOT_MUTABLE'] : [403, 'DECISION_NOT_PERMITTED'];
  expect([riley.status, riley.reason], `${label}: Riley’s decision on Jane’s risk is ${refusal[0]} ${refusal[1]}`).toEqual(refusal);
}

/** A well-formed raise on the guarded risk's treatment plan (17.2-04), so a refusal comes from who sends it. */
function raiseProbe(records: GuardedRecords, roundNumber: number): unknown {
  return { roundNumber, target: { kind: 'risk-field', field: 'treatmentPlan', riskId: records.riskId }, reason: 'A contest point the guard expects to be refused.' };
}

/** The points' counts by status as `identity` reads them (ContestPointListResponse's meta.counts). */
async function contestCounts(api: APIRequestContext, identity: Persona, assessment: string): Promise<unknown> {
  const list = await strapiRequest(api, { identity, method: 'GET', path: `${assessment}/contest_points` });
  expect(list.status, `${identity} reads the points`).toBe(200);
  return (list.json as { meta?: { counts?: unknown } } | null)?.meta?.counts;
}

/**
 * Phase 17.2's contest probes (plan 17.2-15; D-19, D-27; SC5; 17.2-PLAN-CHECK ruling 17), once the run has raised a point:
 * - Maya gets the missing record's 404 on the points, a point and the history, and on a raise, a reply and a send back,
 *   each body exactly a fabricated id's;
 * - 17.2's code review (TE-05, TE-09; ruling 41's R12): the same on a resolve, a withdrawal and an undo; her answer's 403
 *   by the grant reads exactly as a fabricated id's; a point number the assessment does not hold reads exactly as one it
 *   holds; and every refused body is JSON, so two unparsable bodies never compare equal as null;
 * - Bob, the Security Analyst who takes no part, is refused 403 NOT_A_PARTICIPANT on a send back, a resolve and a raise
 *   at every stage, a released assessment included: participation is checked before mutability;
 * - between rounds (`returned`), Riley's raise is 409 ACCEPTANCE_ROUND_NOT_OPEN and writes nothing.
 */
async function expectContestRefusals(api: APIRequestContext, records: GuardedRecords, stage: GuardedStage, label: string, contest: ContestProbe): Promise<void> {
  const assessment = `/v1/risk_assessments/${encodeURIComponent(records.assessmentId)}`;
  const fabricatedAssessment = `/v1/risk_assessments/${missingId}`;
  const ids = [records.assessmentId, records.riskId];
  const k = contest.pointNumber;
  for (const path of [`${assessment}/contest_points`, `${assessment}/contest_points/${k}`, `${assessment}/history`]) {
    await expectMissingRecord(api, 'Maya', path, ids, `${label}: Maya GET ${path.replace(records.assessmentId, '{assessment}')}`);
  }
  const posts: ReadonlyArray<{ suffix: string; body: unknown }> = [
    { suffix: '/contest_points', body: raiseProbe(records, contest.roundNumber) },
    { suffix: `/contest_points/${k}/replies`, body: { body: 'A reply the guard expects to be refused.', expectedSequence: 0 } },
    { suffix: `/acceptance_rounds/${contest.roundNumber}/return`, body: { message: null } },
    /*
     * 17.2's code review (TE-05; ruling 41's R12): the raiser's three closing acts, each with a well-formed body
     * (ContestClosingActRequest, ContestUndoRequest), so the refusal comes from who sends it. The undo names sequence 1:
     * an undo at 0 is a malformed body, refused 400 before any record is read, so it would prove nothing.
     */
    { suffix: `/contest_points/${k}/resolve`, body: { expectedSequence: 0 } },
    { suffix: `/contest_points/${k}/withdraw`, body: { expectedSequence: 0 } },
    { suffix: `/contest_points/${k}/undo`, body: { expectedSequence: 1 } },
  ];
  for (const post of posts) {
    const refused = await strapiRequest(api, { identity: 'Maya', method: 'POST', path: `${assessment}${post.suffix}`, body: post.body });
    const missing = await strapiRequest(api, { identity: 'Maya', method: 'POST', path: `${fabricatedAssessment}${post.suffix}`, body: post.body });
    expect(missing.status, `${label}: Maya POST {fabricated}${post.suffix} is the missing record’s 404`).toBe(404);
    expect(refused.status, `${label}: Maya POST {assessment}${post.suffix} is the missing record’s 404`).toBe(404);
    expect(refused.json, `${label}: Maya POST {assessment}${post.suffix}: the refused body is JSON (TE-09)`).not.toBeNull();
    expect(refused.json, `${label}: Maya POST {assessment}${post.suffix} reads exactly as a missing id’s 404`).toEqual(missing.json);
  }

  /*
   * TE-05: the answer is a human Security Analyst's act, so Maya is refused 403 by the grant before any record is read.
   * Her refusal on the real assessment must read exactly as on a fabricated id's, so the 403 says nothing of the record.
   */
  const answerProbe = { outcome: 'kept', body: 'An answer the guard expects to be refused.', expectedSequence: 0 };
  const answered = await strapiRequest(api, { identity: 'Maya', method: 'POST', path: `${assessment}/contest_points/${k}/answers`, body: answerProbe });
  const answeredMissing = await strapiRequest(api, { identity: 'Maya', method: 'POST', path: `${fabricatedAssessment}/contest_points/${k}/answers`, body: answerProbe });
  expect(answeredMissing.status, `${label}: Maya POST {fabricated}/contest_points/${k}/answers is 403 by the grant`).toBe(403);
  expect(answered.status, `${label}: Maya POST {assessment}/contest_points/${k}/answers is 403 by the grant`).toBe(403);
  expect(answered.json, `${label}: Maya POST {assessment}/contest_points/${k}/answers: the refused body is JSON (TE-09)`).not.toBeNull();
  expect(answered.json, `${label}: Maya POST {assessment}/contest_points/${k}/answers reads exactly as a fabricated id’s 403`).toEqual(answeredMissing.json);

  /* TE-05: a point number the assessment does not hold reads exactly as the point it does hold, so a number discloses nothing. */
  const realPoint = await strapiRequest(api, { identity: 'Maya', method: 'GET', path: `${assessment}/contest_points/${k}` });
  const noPoint = await strapiRequest(api, { identity: 'Maya', method: 'GET', path: `${assessment}/contest_points/999` });
  expect(noPoint.status, `${label}: Maya GET {assessment}/contest_points/999 is the missing record’s 404`).toBe(404);
  expect(realPoint.status, `${label}: Maya GET {assessment}/contest_points/${k} is the missing record’s 404`).toBe(404);
  expect(noPoint.json, `${label}: Maya GET {assessment}/contest_points/999: the refused body is JSON (TE-09)`).not.toBeNull();
  expect(noPoint.json, `${label}: Maya GET {assessment}/contest_points/999 reads exactly as point ${k}’s 404`).toEqual(realPoint.json);

  const bobActs: ReadonlyArray<{ suffix: string; body: unknown; what: string }> = [
    { suffix: `/acceptance_rounds/${contest.roundNumber}/return`, body: { message: null }, what: 'sending back' },
    { suffix: `/contest_points/${k}/resolve`, body: { expectedSequence: 0 }, what: 'resolving a point' },
    { suffix: '/contest_points', body: raiseProbe(records, contest.roundNumber), what: 'raising a point' },
  ];
  for (const act of bobActs) {
    const bob = await strapiRequest(api, { identity: 'Bob', method: 'POST', path: `${assessment}${act.suffix}`, body: act.body });
    expect([bob.status, bob.reason], `${label}: Bob takes no part, so ${act.what} is 403 NOT_A_PARTICIPANT`).toEqual([403, 'NOT_A_PARTICIPANT']);
  }

  if (stage !== 'returned') return;
  const before = await contestCounts(api, 'Riley', assessment);
  const riley = await strapiRequest(api, { identity: 'Riley', method: 'POST', path: `${assessment}/contest_points`, body: raiseProbe(records, contest.roundNumber) });
  expect([riley.status, riley.reason], `${label}: Riley’s raise between rounds is 409 ACCEPTANCE_ROUND_NOT_OPEN`).toEqual([409, 'ACCEPTANCE_ROUND_NOT_OPEN']);
  expect(await contestCounts(api, 'Riley', assessment), `${label}: the refused raise wrote nothing`).toEqual(before);
}

/** Phase 20 (plan 20-23): the tracking stage's records, set once the run has tracked the treated Risk after release. */
export type TrackingProbe = {
  /**
   * The released Risk whose treatment the run tracks: In progress and open at the journey's PD20-02b, Complete and closed
   * at PD20-07 (20-review E2E-10: the probes run in both states).
   */
  treatRiskId: string;
  /** The released Risk its owner accepted, which carries the decision review. */
  acceptRiskId: string;
  /** An evidence file on the treated Risk. */
  evidenceId: string;
  /** A mitigation control implementation of the treated Risk. */
  controlImplementationId: string;
};

export type RawMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * strapi-api.ts's request (frozen; ruling 9) with the two things it does not do: DELETE, and the body as text, so a
 * download that is not JSON (an export) can be read. Only the development identity header is sent, as there.
 */
async function rawStrapi(api: APIRequestContext, identity: Persona, method: RawMethod, path: string, body?: unknown): Promise<{ status: number; text: string }> {
  const response = await api.fetch(`${strapiOrigin}/api${path}`, {
    method,
    headers: { 'x-csrm-dev-identity': personaIdentities[identity] },
    ...(body === undefined ? {} : { data: body }),
    failOnStatusCode: false,
    maxRetries: 1,
  });
  return { status: response.status(), text: await response.text() };
}

const parsedJson = (text: string): unknown => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

/**
 * The status a refusal must carry (record 1's order: 404, 403, 400, 409). 404 is record scope: the act's grant is held,
 * and the record is one the person may not read. 403 is the grant: the person does not hold the act at all, so it is
 * refused before any record is read, and the same 403 for a real id as for a fabricated one says only that.
 */
export type RefusalStatus = 403 | 404;

/**
 * `identity`'s `method` on `path` is refused with `expected`, exactly as on the same path with each of `ids` replaced by
 * a fabricated id (TE-11): the same pinned status and the same JSON body, so the answer says nothing of the record.
 * 20-review E2E-01: the status is pinned per call, so an act that should be record scope's 404 can never pass on a 403
 * that refuses the real and the fabricated id alike before either is read.
 */
export async function expectReadsAsFabricated(
  api: APIRequestContext,
  identity: Persona,
  method: RawMethod,
  path: string,
  ids: readonly string[],
  body: unknown,
  expected: RefusalStatus,
  message: string,
): Promise<void> {
  const fabricatedPath = ids.reduce((current, id) => current.split(encodeURIComponent(id)).join(missingId), path);
  expect(fabricatedPath, `${message}: the fabricated path differs from the real one`).not.toBe(path);
  const refused = await rawStrapi(api, identity, method, path, body);
  const missing = await rawStrapi(api, identity, method, fabricatedPath, body);
  const why = expected === 404 ? 'the missing record’s 404' : '403 by the grant, before any record is read';
  expect(missing.status, `${message}: the fabricated id is ${why}`).toBe(expected);
  expect(refused.status, `${message} is ${why}`).toBe(expected);
  // TE-09: two bodies that do not parse would compare equal as null, so the refused body must parse first.
  expect(parsedJson(refused.text), `${message}: the refused body is JSON`).not.toBeNull();
  expect(parsedJson(refused.text), `${message} reads exactly as a fabricated id’s ${missing.status}`).toEqual(parsedJson(missing.text));
}

/** A well-formed body for each tracking act, so a refusal comes from who sends it, never from the body. */
const trackingReason = 'A change the guard expects to be refused.';

/**
 * Phase 20's tracking probes (plan 20-23; D-21; SC6, SC7; F-W20), once the treated Risk is tracked after release, both
 * while its treatment is live and once it is closed (20-review E2E-10):
 * - Maya's owner reads (the risk, its history, its evidence and a file's content) are the missing record's 404, and her
 *   evidence removal, the six treatment acts, the analyst's close, reopen, residual review, control delivery and risk
 *   history, and the decision review each read exactly as on a fabricated id;
 * - 20-review E2E-01: each act's status is pinned. Maya holds the grant of the treatment acts, the evidence and the
 *   decision review (the Requestor birthright: function.risk_register.treatment_api, treatment_evidence_api and
 *   decision_review_api), so each of those is record scope's 404. She holds none of the analyst's acts (close, reopen,
 *   residual review, control delivery: post_release_api), the risk history (risk_curation.history_read_api) or the usage
 *   reads (the Administration details Functions), so each of those is 403 by the grant, before any record is read;
 * - Maya's usage reads of the treated Risk's system, control and Risk Type read exactly as a fabricated id's (403);
 * - Maya's own list, summary and export hold none of the journey's Risks;
 * - Bob, the Security Analyst, is refused the decision review with 403 DECISION_NOT_PERMITTED: the analyst cannot accept.
 */
async function expectTrackingRefusals(api: APIRequestContext, records: GuardedRecords, label: string, tracking: TrackingProbe): Promise<void> {
  const treat = `/v1/risks/${encodeURIComponent(tracking.treatRiskId)}`;
  const accept = `/v1/risks/${encodeURIComponent(tracking.acceptRiskId)}`;
  const ids = [tracking.treatRiskId, tracking.acceptRiskId, tracking.evidenceId, tracking.controlImplementationId];
  const named = (path: string) => path
    .replace(tracking.treatRiskId, '{treat}')
    .replace(tracking.acceptRiskId, '{accept}')
    .replace(tracking.evidenceId, '{evidence}')
    .replace(tracking.controlImplementationId, '{ci}');

  const ownerReads = [
    `/v1/my_risks/${encodeURIComponent(tracking.treatRiskId)}`,
    `/v1/my_risks/${encodeURIComponent(tracking.treatRiskId)}/history`,
    `${treat}/evidence`,
    `${treat}/evidence/${encodeURIComponent(tracking.evidenceId)}/content`,
  ];
  for (const path of ownerReads) await expectMissingRecord(api, 'Maya', path, ids, `${label}: Maya GET ${named(path)}`);

  const acts: ReadonlyArray<{ method: RawMethod; path: string; body?: unknown; expected: RefusalStatus }> = [
    // Record scope's 404: Maya holds each act's grant, and the Risk is not hers to read.
    { method: 'PUT', path: `${treat}/evidence/${encodeURIComponent(tracking.evidenceId)}/removal`, body: { data: { removed: true } }, expected: 404 },
    { method: 'PATCH', path: `${treat}/treatment`, body: { field: 'treatmentPlan', value: 'A plan the guard expects to be refused.', reason: trackingReason, base: { value: null } }, expected: 404 },
    { method: 'PUT', path: `${treat}/treatment/progress`, body: { progress: 'In Progress', base: { progress: 'Not Started' } }, expected: 404 },
    { method: 'POST', path: `${treat}/treatment/notes`, body: { text: 'A note the guard expects to be refused.' }, expected: 404 },
    { method: 'POST', path: `${treat}/evidence`, body: { data: {} }, expected: 404 },
    { method: 'POST', path: `${treat}/treatment/completion`, body: { evidenceStatement: 'A statement the guard expects to be refused.', base: { progress: 'In Progress' } }, expected: 404 },
    { method: 'POST', path: `${treat}/treatment/reopening`, body: { reason: trackingReason, base: { completedAt: new Date().toISOString() } }, expected: 404 },
    { method: 'POST', path: `${accept}/decision_reviews`, body: { outcome: 'confirmed', rationale: trackingReason, base: { reviewDate: null } }, expected: 404 },
    // 403 by the grant: the analyst's acts and the risk history, none of which a Requestor holds.
    { method: 'POST', path: `${treat}/close`, body: { reason: trackingReason, base: { closureDate: null } }, expected: 403 },
    { method: 'POST', path: `${treat}/reopen`, body: { reason: trackingReason, base: { closureDate: new Date().toISOString().slice(0, 10) } }, expected: 403 },
    {
      method: 'POST',
      path: `${treat}/residual_reviews`,
      body: { residualLikelihood: 'Rare', highestResidualConsequence: 'Minor', residualRating: 'Low', residualRatingRationale: trackingReason, base: { residualLikelihood: null, highestResidualConsequence: null, residualRating: null } },
      expected: 403,
    },
    {
      method: 'PUT',
      path: `${treat}/control_implementations/${encodeURIComponent(tracking.controlImplementationId)}/delivery`,
      body: { controlStatus: 'Implemented', implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null, base: { controlStatus: null, implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null } },
      expected: 403,
    },
    { method: 'GET', path: `${treat}/history`, expected: 403 },
  ];
  for (const act of acts) await expectReadsAsFabricated(api, 'Maya', act.method, act.path, ids, act.body, act.expected, `${label}: Maya ${act.method} ${named(act.path)}`);

  // The usage reads of the records the treated Risk names (20-12), as the analyst reads them.
  const detail = await strapiRequest(api, { identity: 'Bob', method: 'GET', path: treat });
  expect(detail.status, `${label}: Bob reads the treated Risk`).toBe(200);
  const risk = (detail.json as { data?: { informationSystemImpacted?: { documentId?: unknown } | null; riskType?: { documentId?: unknown } | null; controlImplementations?: { control?: unknown }[] } } | null)?.data;
  const cis = await strapiRequest(api, { identity: 'Bob', method: 'GET', path: `${treat}/control_implementations` });
  const control = (cis.json as { data?: { documentId?: unknown; control?: unknown }[] } | null)?.data?.find((entry) => entry.documentId === tracking.controlImplementationId)?.control;
  const usage: ReadonlyArray<readonly [string, unknown]> = [
    ['information_systems', risk?.informationSystemImpacted?.documentId],
    ['controls', control],
    ['risk_types', risk?.riskType?.documentId],
  ];
  for (const [collection, id] of usage) {
    expect(typeof id, `${label}: the treated Risk names a record in ${collection}`).toBe('string');
    const path = `/v1/${collection}/${encodeURIComponent(id as string)}/usage`;
    // 403 by the grant: the usage reads are the Administration details Functions', the Security Analyst's alone.
    await expectReadsAsFabricated(api, 'Maya', 'GET', path, [id as string], undefined, 403, `${label}: Maya GET /v1/${collection}/{id}/usage`);
  }

  // Maya's own list, summary and export never hold the journey's Risks (D-21).
  const journeyFacts = [tracking.treatRiskId, tracking.acceptRiskId, records.riskId, records.notRileysRiskId, records.assessmentId, records.assessmentNumber];
  for (const path of ['/v1/my_risks?show=open&pageSize=100', '/v1/my_risks?show=closed&pageSize=100', '/v1/my_risks/summary', '/v1/my_risks/export?show=open&format=csv', '/v1/my_risks/export?show=closed&format=csv']) {
    const read = await rawStrapi(api, 'Maya', 'GET', path);
    expect(read.status, `${label}: Maya reads ${path}`).toBe(200);
    for (const fact of journeyFacts) expect(read.text, `${label}: Maya’s ${path} holds nothing of the journey`).not.toContain(fact);
  }

  // The analyst cannot accept for a risk owner: Bob's decision review is refused by who he is.
  const bob = await strapiRequest(api, { identity: 'Bob', method: 'POST', path: `${accept}/decision_reviews`, body: { outcome: 'confirmed', rationale: trackingReason, base: { reviewDate: null } } });
  expect([bob.status, bob.reason], `${label}: Bob’s decision review is 403 DECISION_NOT_PERMITTED`).toEqual([403, 'DECISION_NOT_PERMITTED']);
}

/**
 * R11 (Phase 20 ruling 9; 18-REVIEW-DISPOSITION R11, TE-05): Phase 18's writes, as Maya (no relation) and Riley (a
 * participant), each reading exactly as the same call on a fabricated assessment id; the saved views' list and create
 * answer both the same refusal, and Bob's view's update and delete read exactly as a fabricated view id's. Bob's probe
 * view is created for the check and deleted in a `finally`; Phase 18's own fixtures are not touched. 20-review E2E-01:
 * every one of them is 403 by the grant (function.risk_table.* and function.saved_views.manage_api are the Security
 * Analyst's alone), pinned.
 */
async function expectPhase18Refusals(api: APIRequestContext, records: GuardedRecords, label: string): Promise<void> {
  const assessment = `/v1/risk_assessments/${encodeURIComponent(records.assessmentId)}`;
  const ids = [records.assessmentId];
  const exportBody = { format: 'csv', columns: ['riskNumber'], sort: [], filters: [], show: 'active' };
  const writes: ReadonlyArray<{ method: RawMethod; suffix: string; body?: unknown }> = [
    { method: 'POST', suffix: '/risk_changes', body: { updates: [{ riskId: records.riskId, fields: { riskStatement: 'A change the guard expects to be refused.' } }], creates: [], controls: [] } },
    { method: 'POST', suffix: '/risk_imports/risks/preview', body: {} },
    { method: 'POST', suffix: '/risk_imports/risks/commit', body: {} },
    { method: 'GET', suffix: '/risk_imports/risks/template' },
    { method: 'POST', suffix: '/risk_imports/risks/error_report', body: {} },
    { method: 'POST', suffix: '/risks/export', body: exportBody },
  ];
  for (const identity of ['Maya', 'Riley'] as const) {
    for (const write of writes) {
      await expectReadsAsFabricated(api, identity, write.method, `${assessment}${write.suffix}`, ids, write.body, 403, `${label}: ${identity} ${write.method} {assessment}${write.suffix}`);
    }
  }

  const definition = { schemaVersion: 1, columns: [{ key: 'riskNumber' }], sort: [], filters: [] };
  const created = await strapiRequest(api, { identity: 'Bob', method: 'POST', path: '/v1/saved_views', body: { viewKey: 'assessment-risks', name: `PD20 probe ${Date.now()}`, visibility: 'personal', definition } });
  const viewId = (created.json as { data?: { id?: unknown } } | null)?.data?.id;
  try {
    expect(created.status, `${label}: Bob creates his probe view`).toBe(201);
    expect(typeof viewId, `${label}: Bob’s probe view has an id`).toBe('string');
    const answers: Record<string, { status: number; body: unknown }[]> = { list: [], create: [] };
    for (const identity of ['Maya', 'Riley'] as const) {
      const list = await rawStrapi(api, identity, 'GET', '/v1/saved_views?viewKey=assessment-risks');
      const create = await rawStrapi(api, identity, 'POST', '/v1/saved_views', { viewKey: 'assessment-risks', name: `PD20 refused ${identity}`, visibility: 'personal', definition });
      answers.list!.push({ status: list.status, body: parsedJson(list.text) });
      answers.create!.push({ status: create.status, body: parsedJson(create.text) });
      const view = `/v1/saved_views/${encodeURIComponent(viewId as string)}`;
      await expectReadsAsFabricated(api, identity, 'PATCH', view, [viewId as string], { name: `PD20 renamed ${identity}` }, 403, `${label}: ${identity} PATCH /v1/saved_views/{Bob’s view}`);
      await expectReadsAsFabricated(api, identity, 'DELETE', view, [viewId as string], undefined, 403, `${label}: ${identity} DELETE /v1/saved_views/{Bob’s view}`);
    }
    for (const [name, [maya, riley]] of Object.entries(answers)) {
      expect(maya!.status, `${label}: Maya’s saved views ${name} is refused`).toBeGreaterThanOrEqual(400);
      expect(maya!.body, `${label}: Maya’s saved views ${name}: the refused body is JSON`).not.toBeNull();
      expect(riley, `${label}: Riley’s saved views ${name} reads exactly as Maya’s`).toEqual(maya);
    }
  } finally {
    if (typeof viewId === 'string') await rawStrapi(api, 'Bob', 'DELETE', `/v1/saved_views/${encodeURIComponent(viewId)}`).catch(() => undefined);
  }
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
 *   respond nor accept for a participant;
 * - Phase 17.1's acceptance probes at every stage (expectAcceptanceRefusals): before submission, while the acceptance
 *   round is open (`awaiting-acceptance`) and after release and close (`released`);
 * - Phase 17.2's contest probes (expectContestRefusals), once `options.contest` names a raised point;
 * - Phase 20 (plan 20-23): at the `tracking` stage, the tracking probes (expectTrackingRefusals) and R11's Phase 18
 *   probes (expectPhase18Refusals); `options.tracking` is required there (20-review E2E-16).
 */
export async function expectApiRefusals(
  api: APIRequestContext,
  records: GuardedRecords,
  stage: GuardedStage,
  label: string,
  options: { rileyHasSubmitted?: boolean; contest?: ContestProbe; tracking?: TrackingProbe } = {},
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
  await expectAcceptanceRefusals(api, records, stage, label);
  if (options.contest) await expectContestRefusals(api, records, stage, label, options.contest);
  if (stage === 'tracking') {
    // 20-review E2E-16: the tracking stage's probes are its point, so a caller that names the stage without them fails.
    if (!options.tracking) throw new Error(`${label}: expectApiRefusals at the tracking stage needs options.tracking`);
    await expectTrackingRefusals(api, records, label, options.tracking);
    await expectPhase18Refusals(api, records, label);
  }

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
  } else if (stage === 'with-security-analyst' || stage === 'returned') {
    await expectRileysSaveRefused(api, assessment, records.riskId, [409, 'RESPONSE_ROUND_NOT_OPEN'], `${label}: Riley’s save with no round open`);
  }
}

/**
 * Ruling 37's guard (17.2-PLAN-CHECK ruling 3; 17.2-UI-SPEC pilot amendment 1; plan 17.2-15): no open contest point is
 * left on any assessment the Security Analyst reads, so the analyst Home's `Assessments with open contest points` stays
 * absent for request-pick-up.spec.ts, analyst-insights.spec.ts and design-system-conformance.spec.ts, which sign in as
 * Bob Doe. The analyst list with `filters[contestPoints]=open` (17.2-07) covers every assessment Bob reads, his assigned
 * ones among them, so it reads without `filters[assigned]=me` on purpose.
 */
export async function expectNoOpenContestPoints(api: APIRequestContext, label: string): Promise<void> {
  const list = await strapiRequest(api, { identity: 'Bob', method: 'GET', path: '/v1/risk_assessments?filters%5BcontestPoints%5D=open' });
  expect(list.status, `${label}: Bob reads the assessments with open contest points`).toBe(200);
  const total = (list.json as { meta?: { pagination?: { total?: unknown } } } | null)?.meta?.pagination?.total;
  expect(total, `${label}: no assessment holds an open contest point (ruling 37)`).toBe(0);
}

/** A contest point a test raised, with the persona who raised it, so the test can tidy it. */
export type RaisedContestPoint = { assessmentId: string; pointNumber: number; raiser: Persona };

/**
 * Withdraws, as its raiser, each recorded point still `open` (ruling 37's tidy-up, never a step a case proves), with the
 * point's current entry sequence. Run in a test's `finally` too, so it never throws: a failed read or withdrawal is left
 * for the guard to report.
 */
export async function withdrawOpenContestPoints(api: APIRequestContext, points: readonly RaisedContestPoint[]): Promise<void> {
  for (const point of points) {
    try {
      const path = `/v1/risk_assessments/${encodeURIComponent(point.assessmentId)}/contest_points/${point.pointNumber}`;
      const read = await strapiRequest(api, { identity: point.raiser, method: 'GET', path });
      const detail = (read.json as { data?: { status?: unknown; thread?: { entries?: { sequence?: unknown }[] } } } | null)?.data;
      if (read.status !== 200 || detail?.status !== 'open') continue;
      const expectedSequence = (detail.thread?.entries ?? []).reduce((last, entry) => Math.max(last, typeof entry.sequence === 'number' ? entry.sequence : 0), 0);
      await strapiRequest(api, { identity: point.raiser, method: 'POST', path: `${path}/withdraw`, body: { expectedSequence } });
    } catch {
      // Best effort: the test's own expectNoOpenContestPoints reports anything left open.
    }
  }
}

/** The development people by the display name Strapi serves for them (strapi-api.ts's personas; the seeds' names). */
const personaByDisplayName: Readonly<Record<string, Persona>> = {
  'Jane Doe': 'Jane',
  'Bob Doe': 'Bob',
  'Maya Requestor': 'Maya',
  'Riley Chen': 'Riley',
  'Morgan Lee': 'Morgan',
  'Sam Analyst': 'Sam',
};

/**
 * 17.2's code review (TE-07): ruling 37's tidy-up by assessment, not by remembered point. Bob, the Security Analyst,
 * lists the assessment's open points as the API serves them, and each is withdrawn as its raiser (the served name mapped
 * to the persona), so a point the server applied is tidied even when the test failed before it recorded the point. Run
 * in a test's `finally` too, so it never throws: anything left is for expectNoOpenContestPoints to report.
 */
export async function withdrawOpenContestPointsOn(api: APIRequestContext, assessmentId: string): Promise<void> {
  try {
    const list = await strapiRequest(api, { identity: 'Bob', method: 'GET', path: `/v1/risk_assessments/${encodeURIComponent(assessmentId)}/contest_points?status=open&pageSize=100` });
    if (list.status !== 200) return;
    const served = (list.json as { data?: { number?: unknown; raisedBy?: { name?: unknown } }[] } | null)?.data ?? [];
    const points: RaisedContestPoint[] = [];
    for (const point of served) {
      const raiser = typeof point.raisedBy?.name === 'string' ? personaByDisplayName[point.raisedBy.name] : undefined;
      if (typeof point.number === 'number' && raiser) points.push({ assessmentId, pointNumber: point.number, raiser });
    }
    await withdrawOpenContestPoints(api, points);
  } catch {
    // Best effort, as withdrawOpenContestPoints.
  }
}

/**
 * 17.2's code review (TE-02): a test that ends while an acceptance round is open leaves its decisions waiting on shared
 * personas for ever, and their Homes list only their ten oldest waiting assessments. So Bob, the assigned Security
 * Analyst, recalls the round still open on the assessment, if any (POST …/acceptance_rounds/{n}/recall with `reason`,
 * RecallAcceptanceRoundRequest). Run in a test's `finally`, after the open points are withdrawn, so it never throws.
 */
export async function recallOpenAcceptanceRound(api: APIRequestContext, assessmentId: string, reason: string): Promise<void> {
  try {
    const assessment = `/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
    const detail = await strapiRequest(api, { identity: 'Bob', method: 'GET', path: assessment });
    const current = (detail.json as { data?: { acceptanceRound?: { current?: { number?: unknown } | null } | null } } | null)?.data?.acceptanceRound?.current;
    if (detail.status !== 200 || typeof current?.number !== 'number') return;
    await strapiRequest(api, { identity: 'Bob', method: 'POST', path: `${assessment}/acceptance_rounds/${current.number}/recall`, body: { reason } });
  } catch {
    // Best effort: the spec's own guard reports a round left waiting.
  }
}

export { escapeRegExp };
