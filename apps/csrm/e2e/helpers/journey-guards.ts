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
 * before and after Riley submits (`rileyHasSubmitted`). Phase 17.1 (plan 17.1-18): `awaiting-acceptance` is the stage of
 * the open acceptance round, and `released` is the released assessment, with its request closed under 17.1's flow.
 * Phase 17.2 (plan 17.2-15): `returned` is the assessment after a send back and before resubmission: no round is open and
 * the assessment is with the Security Analyst again.
 */
export type GuardedStage = 'not-shared' | 'released-for-response' | 'with-security-analyst' | 'awaiting-acceptance' | 'returned' | 'released';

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
  const refusal: [number, string] = stage === 'released' ? [409, 'ASSESSMENT_NOT_MUTABLE'] : [403, 'DECISION_NOT_PERMITTED'];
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
 * - Phase 17.2's contest probes (expectContestRefusals), once `options.contest` names a raised point.
 */
export async function expectApiRefusals(
  api: APIRequestContext,
  records: GuardedRecords,
  stage: GuardedStage,
  label: string,
  options: { rileyHasSubmitted?: boolean; contest?: ContestProbe } = {},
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
