import { expect, test, type APIRequestContext, type Browser, type Locator, type Page } from '@playwright/test';

import { strapiHealthUrl } from './harness-urls';
import {
  ACCEPT_ADVICE,
  assessmentIdOf,
  choosePickerOption,
  counted,
  decideEveryRisk,
  openRiskSheet,
  openWith,
  releaseAndCloseAssessment,
  riskNumbersOf,
  setStageOnMatrix,
  sheetRiskForm,
  SUGGESTED_RESOLVE_DATE,
  TREAT_ADVICE,
  type AcceptanceRecords,
} from './helpers/assessment-release';
import { escapeRegExp, expectNoOpenContestPoints, recallOpenAcceptanceRound, withdrawOpenContestPointsOn } from './helpers/journey-guards';
import { signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { expectNoHorizontalOverflow, expectNoSeriousViolations } from './helpers/request-collaboration';
import { createSubmittedRequest } from './helpers/requests';
import {
  arrangeConfirmedDraft,
  choosePerson,
  closeActors,
  editorRiskCard,
  editorRisks,
  isoDateFromToday,
  keptToastWith,
  newActorPage,
  openEditorRiskCard,
  openNotification,
  participantPath,
  participantRiskCard,
  riskForm,
  runStamp,
  saveRiskForm,
  type EditorRisk,
  type Viewport,
} from './helpers/response-journey';
import { strapiRequest, type Persona } from './helpers/strapi-api';

/*
 * Phase 17.2's phase spec (plan 17.2-15; D-27; SC5; 17.2-UI-SPEC §3 to §10 and pilot amendments 1 and 2): the contest
 * paths the post-demo journey does not walk, with their UI and API refusals. The Requestor who owns no risk raises but
 * cannot send back; the second Security Analyst cannot resolve or withdraw a participant's point; an executive approver
 * sends back on a High risk and approves after rework; points on a removed control implementation and a withdrawn risk
 * read as no longer part of the assessment; resolve and withdraw are undone from their toasts; replies go both ways with
 * their notifications; a round-2 point holds back release; a recall with an open point waits for its answer; and one
 * two-viewport loop reads the comparisons and the history.
 *
 * Every test arranges its own run-unique assessment through the shared helpers and its own arrange function, as
 * review-and-acceptance.spec.ts does, and the desktop project runs this file (playwright.config.ts is an lms fixed input
 * and unchanged). Morgan Lee (`Chief Operating Officer`, who holds the Requestor's capabilities, 17.1 D-61) raises each
 * request and owns its risks unless a case names Riley Chen. Jane Doe takes no part, so this file adds nothing to her
 * lists or her decisions: her Home lists a bounded number of items, the specs after this one find their own new records
 * there (navigation-and-home.spec.ts's UX08), and performance.spec.ts's `/app as the Requestor` needs her waiting work
 * as the seed and those specs leave it (ruling 40). Riley and Morgan are shared in the same way (17.2's code review,
 * TE-02): each test's `finally` recalls a round it left open, and the file's guard holds their waiting totals equal
 * before and after it.
 *
 * Ruling 37 (17.2-UI-SPEC pilot amendment 1): each test leaves no open contest point on an assessment the Security
 * Analyst reads, withdrawing any still open in its `finally`, and ends with expectNoOpenContestPoints, so the analyst
 * Home's `Assessments with open contest points` stays absent for the specs that sign in as Bob after this one.
 */

const desktop: Viewport = { width: 1440, height: 900 };

async function expectStrapiHealthy(request: APIRequestContext): Promise<void> {
  const health = await request.get(strapiHealthUrl);
  if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
}

type Actor = 'Requestor' | 'Security Analyst' | 'Second Security Analyst' | 'Payroll Manager' | 'Chief Operating Officer';

async function signedIn(browser: Browser, viewport: Viewport, actor: Actor): Promise<Page> {
  const page = await newActorPage(browser, viewport);
  if (actor === 'Payroll Manager' || actor === 'Chief Operating Officer') await signInAsPersona(page, actor);
  else await signInAs(page, actor);
  return page;
}

type Arranged = AcceptanceRecords & { title: string; requestId: string; requestNumber: string; risks: EditorRisk[]; record: string };

/** A person the arrangement names in a picker: the letters typed and the name chosen. */
type Person = { term: string; name: string };
const MORGAN: Person = { term: 'Morgan', name: 'Morgan Lee' };
const RILEY: Person = { term: 'Riley', name: 'Riley Chen' };

/** Chooses `person` in the X-40 picker labelled `label` inside `form` (assessment-release.ts's selectOwner form). */
async function pickPerson(bob: Page, form: Locator, label: string, person: Person): Promise<void> {
  await choosePickerOption(form.getByRole('combobox', { name: label, exact: true }), person.term, bob.getByRole('option', { name: person.name }).first());
}

/**
 * Completes one Risk for submission, as assessment-release.ts's completeRiskForRelease does, with `owner` its risk owner
 * (and, for Treat, its suggested treatment owner): Possible × Moderate, Moderate, and the recommendation.
 */
async function completeRiskFor(bob: Page, index: number, treatmentAction: 'Accept' | 'Treat', owner: Person, label: string): Promise<void> {
  // 18-16 (D-06): the `index`-th risk of the Risks route's default order, completed in its detail sheet.
  const assessmentDocumentId = assessmentIdOf(bob);
  const riskNumber = (await riskNumbersOf(bob, assessmentDocumentId))[index];
  expect(riskNumber, `${label}: risk ${index + 1} is listed on the Risks route`).toBeTruthy();
  const form = sheetRiskForm(await openRiskSheet(bob, { assessmentDocumentId, riskNumber: riskNumber! }));
  const recommendation = treatmentAction === 'Accept' ? 'Recommend accepting' : 'Recommend treating';
  // 18-15 (§4.1): each stage is set on the Risk form's matrix picker.
  await setStageOnMatrix(form, 'Inherent', 'Likely', 'Major');
  await setStageOnMatrix(form, 'Residual', 'Possible', 'Moderate');
  await pickPerson(bob, form, 'Risk owner', owner);
  await form.getByRole('radio', { name: recommendation, exact: true }).click();
  await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill(treatmentAction === 'Accept' ? ACCEPT_ADVICE : TREAT_ADVICE);
  await form.getByRole('textbox', { name: 'Target date' }).fill('2027-08-30');
  if (treatmentAction === 'Treat') {
    await pickPerson(bob, form, 'Suggested treatment owner (optional)', owner);
    await form.getByRole('textbox', { name: 'Suggested resolve date (optional)' }).fill(SUGGESTED_RESOLVE_DATE);
  }
  await saveRiskForm(bob, form, `${label}: risk ${index + 1} completed`);
  await bob.reload();
  await openRiskSheet(bob, { assessmentDocumentId, riskNumber: riskNumber! });
  await expect(form.getByRole('radio', { name: recommendation, exact: true }), `${label}: risk ${index + 1} keeps its recommendation`).toHaveAttribute('aria-checked', 'true');
}

/**
 * The requester submits a Project request; Bob picks it up, asks, drafts and confirms it, then completes every Risk for
 * submission (`owner` its risk owner, Possible × Moderate, Moderate, and his recommendation to accept).
 */
async function arrangeCompleted(requester: Page, bob: Page, purpose: string, viewport: Viewport, owner: Person, tidy: string[]): Promise<Arranged> {
  const title = `${purpose} ${runStamp(viewport)}`;
  const drafted = await arrangeConfirmedDraft({
    jane: requester,
    bob,
    title,
    label: purpose,
    raise: (page) => createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'High', dueDate: null }),
  });
  // TE-07: recorded as soon as it exists, so the test's `finally` tidies the assessment whatever step fails after.
  tidy.push(drafted.assessmentId);
  // 18-16 (D-06): the assessment's risks are counted on its Risks route.
  const count = (await riskNumbersOf(bob, drafted.assessmentId)).length;
  expect(count, `${purpose}: the draft holds at least two risks`).toBeGreaterThan(1);
  for (let index = 0; index < count; index += 1) await completeRiskFor(bob, index, 'Accept', owner, purpose);
  // Back on the Overview, where the steps after the arrangement start.
  await bob.goto(drafted.editorPath);
  const risks = await editorRisks(bob);
  return {
    assessmentId: drafted.assessmentId,
    assessmentNumber: drafted.assessmentNumber,
    requestId: drafted.documentId,
    requestNumber: drafted.requestNumber,
    title,
    risks,
    record: `${drafted.assessmentNumber} · ${title}`,
  };
}

const editorOf = (records: AcceptanceRecords) => `/app/review/assessments/${encodeURIComponent(records.assessmentId)}`;
const apiOf = (records: AcceptanceRecords) => `/v1/risk_assessments/${encodeURIComponent(records.assessmentId)}`;
const reviewPanel = (page: Page) => page.getByRole('region', { name: 'Review and submit', exact: true });
const pointSheet = (page: Page, pointNumber: number) => page.getByRole('dialog', { name: `Contest point ${pointNumber}`, exact: true });

/** Closes every toast still shown, so none covers a control at the foot of a phone screen. */
async function closeToasts(page: Page): Promise<void> {
  const close = page.locator('[data-sonner-toast]:not([data-removed="true"]) [data-close-button]');
  for (let pass = 0; pass < 5 && await close.count() > 0; pass += 1) await close.first().click({ timeout: 2_000 }).catch(() => undefined);
}

/**
 * The person raises a contest point from a `Contest` control (17.2-UI-SPEC §3): the raise form opens pre-set; they choose
 * what they contest when `what` is given and write the reason; the point applies at once with the toast naming its
 * number and target, which this returns.
 */
async function raisePoint(page: Page, opener: Locator, input: { what?: string; reason: string }, label: string): Promise<{ pointNumber: number; target: string }> {
  const form = page.getByRole('dialog', { name: 'Raise a contest point', exact: true });
  await closeToasts(page);
  await page.mouse.move(0, 0);
  await openWith(opener, form, `${label}: the raise form`);
  if (input.what) {
    await form.getByRole('radio', { name: input.what, exact: true }).click();
    await expect(form.getByRole('radio', { name: input.what, exact: true }), `${label}: ${input.what} is chosen`).toHaveAttribute('aria-checked', 'true');
  }
  await form.getByRole('textbox', { name: 'Reason', exact: true }).fill(input.reason);
  await form.getByRole('button', { name: 'Raise contest point', exact: true }).click();
  await expect(form).toBeHidden();
  const toast = keptToastWith(page, /^Contest point \d+ raised on /);
  await expect(toast, `${label}: the point is raised`).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  const match = /Contest point (\d+) raised on (.+?)\. The Security Analyst is told\./.exec((await toast.first().textContent()) ?? '');
  expect(match, `${label}: the toast names the point and its target`).not.toBeNull();
  const raised = { pointNumber: Number(match![1]), target: match![2] };
  return raised;
}

/** Opens a point's sheet at `path` (the page loads afresh, then the fragment lands on the sheet, §5). */
async function openPointSheet(page: Page, path: string, pointNumber: number, label: string): Promise<Locator> {
  await page.goto(path);
  await page.goto(`${path}#point-${pointNumber}`);
  const sheet = pointSheet(page, pointNumber);
  await expect(sheet, `${label}: point ${pointNumber}’s sheet`).toBeVisible();
  return sheet;
}

/** The sheet's status badge reads `status` (§1). */
async function expectPointStatus(sheet: Locator, status: string, label: string): Promise<void> {
  await expect(sheet.locator('[data-slot="badge"]').filter({ hasText: new RegExp(`^${status}$`) }).first(), `${label}: the point reads ${status}`).toBeVisible();
}

/** Bob answers a point from its sheet (§5.4): `Kept` alone while a round is open, otherwise the chosen outcome. */
async function answerPoint(bob: Page, records: AcceptanceRecords, pointNumber: number, outcome: 'Changed' | 'Kept', text: string, label: string): Promise<void> {
  const sheet = await openPointSheet(bob, editorOf(records), pointNumber, label);
  await expect(sheet.getByRole('heading', { level: 3, name: 'Answer', exact: true }), `${label}: the answer form`).toBeVisible();
  const segment = sheet.getByRole('radio', { name: outcome, exact: true });
  if (await segment.count() > 0) await segment.click();
  await sheet.getByRole('textbox', { name: outcome === 'Changed' ? 'What changed' : 'Why it’s kept', exact: true }).fill(text);
  await sheet.getByRole('button', { name: 'Post answer', exact: true }).click();
  await expect(sheet.getByText(/^Answer posted\. .+ is told\.$/), `${label}: the answer is posted`).toBeVisible();
  await expectPointStatus(sheet, 'Answered', label);
  await bob.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

/** The participant sends the open round back through its confirmation (§6.2), returning the round as returned. */
async function sendBack(page: Page, records: AcceptanceRecords, round: number, message: string, label: string, scan = false): Promise<void> {
  await page.goto(participantPath(records.assessmentId));
  await closeToasts(page);
  await page.mouse.move(0, 0);
  const dialog = page.getByRole('dialog', { name: `Send ${records.assessmentNumber} back to the Security Analyst?`, exact: true });
  await openWith(page.getByRole('main').getByRole('button', { name: 'Send back', exact: true }), dialog, `${label}: the send-back confirmation`);
  await dialog.getByRole('textbox', { name: 'Message to the Security Analyst and everyone taking part (optional)', exact: true }).fill(message);
  if (scan) await expectNoSeriousViolations(page, `${label}: the send-back confirmation at ${page.viewportSize()?.width}px`);
  await dialog.getByRole('button', { name: 'Send back', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(page, `${records.assessmentNumber} sent back. Acceptance round ${round} is closed as returned.`), `${label}: sent back`).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: `Acceptance round ${round} returned`, exact: true })).toBeVisible();
}

/** Bob marks the assessment reviewed again (17.1-UI-SPEC §2.1). */
async function markReviewed(bob: Page, records: AcceptanceRecords, label: string): Promise<void> {
  await bob.goto(editorOf(records));
  await closeToasts(bob);
  const panel = reviewPanel(bob);
  await bob.mouse.move(0, 0);
  // Straight after a navigation the panel may not have hydrated, so a lost click is clicked again (TE-04's pattern).
  const ready = panel.getByText('Ready to submit', { exact: true });
  await expect(async () => {
    if (!(await ready.isVisible())) await panel.getByRole('button', { name: 'Mark reviewed', exact: true }).click({ timeout: 2_000 });
    await expect(ready).toBeVisible({ timeout: 3_000 });
  }, `${label}: the review applies at once, and every requirement is met`).toPass({ timeout: 30_000 });
}

/** Bob submits the next round through the panel's confirmation (§2.4). */
async function submitRound(bob: Page, records: AcceptanceRecords, round: number, label: string): Promise<void> {
  await bob.goto(editorOf(records));
  await closeToasts(bob);
  await bob.mouse.move(0, 0);
  const dialog = bob.getByRole('dialog', { name: `Submit the final assessment for ${records.assessmentNumber}?`, exact: true });
  await openWith(reviewPanel(bob).getByRole('button', { name: 'Submit final assessment', exact: true }), dialog, `${label}: the submit confirmation`);
  await dialog.getByRole('button', { name: 'Submit final assessment', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(bob, `Final assessment submitted. Acceptance round ${round} is open.`), `${label}: round ${round} opens`).toBeVisible();
  await expect(bob.getByRole('heading', { level: 2, name: `Acceptance round ${round} is open`, exact: true })).toBeVisible();
}

/** The analyst's API submission, refused 409 SUBMISSION_NOT_READY; returns the outstanding keys it serves (17.2-06). */
async function refusedSubmission(request: APIRequestContext, records: AcceptanceRecords, label: string): Promise<string[]> {
  const submitted = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${apiOf(records)}/acceptance_rounds`, body: {} });
  expect([submitted.status, submitted.reason], `${label}: the API refuses the submission`).toEqual([409, 'SUBMISSION_NOT_READY']);
  const outstanding = (submitted.json as { error?: { details?: { outstanding?: { key?: unknown }[] } } } | null)?.error?.details?.outstanding ?? [];
  return outstanding.map((item) => String(item.key));
}

/** The person's decision area on a risk: the card's well from 768px, or the sheet its action opens below (§7.1). */
async function decisionArea(page: Page, riskNumber: string, action: string, label: string): Promise<{ area: Locator; done: () => Promise<void> }> {
  const region = participantRiskCard(page, riskNumber).getByRole('region', { name: 'Your decision', exact: true });
  await expect(region, `${label}: the decision area on ${riskNumber}`).toBeVisible();
  if ((page.viewportSize()?.width ?? 1440) >= 768) return { area: region, done: async () => undefined };
  const sheet = page.getByRole('dialog', { name: `${action} ${riskNumber}`, exact: true });
  await page.mouse.move(0, 0);
  await openWith(region.getByRole('button', { name: `${action} ${riskNumber}`, exact: true }), sheet, `${label}: the sheet at 375`);
  return {
    area: sheet,
    done: async () => {
      await sheet.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(sheet).toBeHidden();
    },
  };
}

/** Records the prepared decisions through the record bar's confirmation (§7.2). */
async function recordPrepared(page: Page, records: AcceptanceRecords, count: number, label: string): Promise<void> {
  const noun = counted(count, 'decision', 'decisions');
  const dialog = page.getByRole('dialog', { name: `Record ${noun} on ${records.assessmentNumber}?`, exact: true });
  await closeToasts(page);
  await page.mouse.move(0, 0);
  await openWith(page.locator('[data-record-bar]').getByRole('button', { name: 'Record decisions', exact: true }), dialog, `${label}: the record confirmation`);
  await dialog.getByRole('button', { name: `Record ${noun}`, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(page, `${noun} recorded.`), `${label}: recorded`).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
}

/** The risks of the arrangement that suggest a control Bob can add as planned (the AI draft's suggestions). */
async function risksSuggestingControls(bob: Page, arranged: Arranged): Promise<EditorRisk[]> {
  const suggested: EditorRisk[] = [];
  for (const risk of arranged.risks) {
    // 18-16 (D-06): each risk's suggestions are read in its sheet once its form has rendered.
    const card = await openEditorRiskCard(bob, arranged.assessmentId, risk);
    await expect(card.getByRole('textbox', { name: 'Risk statement' }), `${risk.number}: its form is in the sheet`).toBeVisible();
    if (await card.getByRole('button', { name: /^Add as planned control: / }).count() > 0) suggested.push(risk);
  }
  await bob.goto(editorOf(arranged));
  return suggested;
}

/** Bob adds the first suggested control of `risk` as a planned control, in its detail sheet, and returns its label. */
async function addPlannedControl(bob: Page, risk: EditorRisk, label: string): Promise<string> {
  await closeToasts(bob);
  await openEditorRiskCard(bob, assessmentIdOf(bob), risk);
  const add = editorRiskCard(bob, risk.id).getByRole('button', { name: /^Add as planned control: / }).first();
  const control = String(await add.getAttribute('aria-label')).replace(/^Add as planned control: /, '');
  await add.click();
  await expect(keptToastWith(bob, `${control} added as a planned control on ${risk.number}.`), `${label}: the planned control`).toBeVisible();
  return control;
}

/**
 * Ruling 37's last steps: tidy any point still open on the test's assessments, then prove none is left for the Security
 * Analyst. TE-07: the points are listed per assessment as the API serves them, never only the ones the test recorded.
 */
async function leaveNoOpenPoint(request: APIRequestContext, assessmentIds: readonly string[], label: string): Promise<void> {
  for (const assessmentId of assessmentIds) await withdrawOpenContestPointsOn(request, assessmentId);
  await expectNoOpenContestPoints(request, label);
}

/**
 * Each test's `finally`, on every assessment it arranged (never throws): ruling 37's tidy-up by assessment (TE-07), then
 * TE-02's: Bob recalls a round the test left open, so no decision of Riley's or Morgan's waits on it after this file.
 */
async function tidyAssessments(request: APIRequestContext, assessmentIds: readonly string[]): Promise<void> {
  for (const assessmentId of assessmentIds) {
    await withdrawOpenContestPointsOn(request, assessmentId);
    await recallOpenAcceptanceRound(request, assessmentId, 'The contest test is over, so its round is recalled.');
  }
}

/*
 * TE-02's guard: the people this file names as risk owners and approvers wait on no more assessments after it than before.
 * Their Home's Needs your action lists only the ten oldest assessments waiting on them (filters[awaiting]=any, as Home
 * reads it), so a round this file left open would push a later spec's record off Riley's Home (the journey's PD171-05).
 */
const SHARED_PEOPLE = ['Riley', 'Morgan'] as const satisfies readonly Persona[];
let awaitingBefore: Record<string, number> | null = null;

async function awaitingTotals(request: APIRequestContext): Promise<Record<string, number>> {
  const totals: Record<string, number> = {};
  for (const person of SHARED_PEOPLE) {
    const list = await strapiRequest(request, { identity: person, method: 'GET', path: '/v1/my_risk_assessments?filters%5Bawaiting%5D=any&pageSize=1' });
    expect(list.status, `TE-02: ${person} reads the assessments waiting on them`).toBe(200);
    const total = (list.json as { meta?: { pagination?: { total?: unknown } } } | null)?.meta?.pagination?.total;
    expect(typeof total, `TE-02: ${person}’s waiting total is served`).toBe('number');
    totals[person] = total as number;
  }
  return totals;
}

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext();
  try {
    awaitingBefore = await awaitingTotals(request);
  } finally {
    await request.dispose();
  }
});

test.afterAll(async ({ playwright }) => {
  const request = await playwright.request.newContext();
  try {
    expect(await awaitingTotals(request), 'TE-02: no acceptance round this file opened is left waiting on Riley or Morgan').toEqual(awaitingBefore);
  } finally {
    await request.dispose();
  }
});

/* ---- (1) The Requestor who owns no risk ---- */

test('the Requestor who owns no risk raises a point but cannot send back, then withdraws it', async ({ browser, request }) => {
  test.setTimeout(480_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const assessments: string[] = [];
  const label = 'CP1';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP1 contest without risks', desktop, RILEY, assessments);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);
    const [first] = arranged.risks;

    await test.step('Morgan raises a point on Riley’s risk and reads who can send back, with no Send back', async () => {
      await morgan.goto(participantPath(arranged.assessmentId));
      const { pointNumber } = await raisePoint(morgan, participantRiskCard(morgan, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), {
        reason: 'The risk statement leaves out the payroll bureau that sends the file.',
      }, label);
      expect(pointNumber, `${label}: the first point`).toBe(1);
      await morgan.goto(participantPath(arranged.assessmentId));
      await expect(morgan.getByText('Risk owners and executive approvers can send the assessment back. You can raise contest points, and the Security Analyst answers each one.', { exact: true }), `${label}: the who-can line`).toBeVisible();
      await expect(morgan.getByRole('button', { name: 'Send back', exact: true }), `${label}: no Send back`).toHaveCount(0);
      const sent = await strapiRequest(request, { identity: 'Morgan', method: 'POST', path: `${apiOf(arranged)}/acceptance_rounds/1/return`, body: { message: null } });
      expect([sent.status, sent.reason], `${label}: the API refuses Morgan’s send back`).toEqual([403, 'SEND_BACK_NOT_PERMITTED']);
    });

    await test.step('Morgan withdraws her point', async () => {
      const sheet = await openPointSheet(morgan, participantPath(arranged.assessmentId), 1, label);
      await sheet.getByRole('button', { name: 'Withdraw contest point 1', exact: true }).click();
      await expect(keptToastWith(morgan, 'Point 1 withdrawn.'), `${label}: the point is withdrawn`).toBeVisible();
      // The act closes the sheet (pilot amendment 8, R6), so the status is read from the sheet opened again.
      await expectPointStatus(await openPointSheet(morgan, participantPath(arranged.assessmentId), 1, label), 'Withdrawn', label);
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob]);
  }
});

/* ---- (2) The second Security Analyst ---- */

test('the second Security Analyst cannot resolve or withdraw a participant’s point', async ({ browser, request }) => {
  test.setTimeout(480_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const riley = await signedIn(browser, desktop, 'Payroll Manager');
  const sam = await signedIn(browser, desktop, 'Second Security Analyst');
  const assessments: string[] = [];
  const label = 'CP2';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP2 second analyst', desktop, RILEY, assessments);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);
    const [first] = arranged.risks;
    await riley.goto(participantPath(arranged.assessmentId));
    await raisePoint(riley, participantRiskCard(riley, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), {
      what: 'Treatment plan', reason: 'The plan names no owner in Payroll Operations.',
    }, label);

    await test.step('Bob answers Riley’s point Kept: Riley can resolve it, Sam has no Resolve or Withdraw, and the API refuses both', async () => {
      // TE-03: Resolve renders only on an answered point, so the point is answered first and Riley’s own sheet is the control.
      await answerPoint(bob, arranged, 1, 'Kept', 'Payroll Operations owns the plan once the risk is decided.', label);
      const rileys = await openPointSheet(riley, participantPath(arranged.assessmentId), 1, `${label} Riley`);
      await expectPointStatus(rileys, 'Answered', `${label} Riley`);
      await expect(rileys.getByRole('button', { name: 'Resolve Point 1', exact: true }), `${label}: Riley, the raiser, can resolve the answered point`).toBeVisible();
      const sheet = await openPointSheet(sam, editorOf(arranged), 1, label);
      await expect(sheet.getByText('The plan names no owner in Payroll Operations.').first()).toBeVisible();
      await expectPointStatus(sheet, 'Answered', `${label} Sam`);
      await expect(sheet.getByRole('button', { name: /^(Resolve Point|Withdraw contest point) \d+$/ }), `${label}: Sam has no Resolve or Withdraw`).toHaveCount(0);
      for (const act of ['resolve', 'withdraw'] as const) {
        const refused = await strapiRequest(request, { identity: 'Sam', method: 'POST', path: `${apiOf(arranged)}/contest_points/1/${act}`, body: { expectedSequence: 0 } });
        expect([refused.status, refused.reason], `${label}: Sam’s ${act} is 403 NOT_A_PARTICIPANT`).toEqual([403, 'NOT_A_PARTICIPANT']);
      }
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob, riley, sam]);
  }
});

/* ---- (3) The executive approver ---- */

/** Bob rates `risk` High with Riley Chen its owner and Morgan Lee its executive approver, recommending Treat. */
async function rateHighForMorgan(bob: Page, arranged: Arranged, risk: EditorRisk, label: string): Promise<void> {
  await closeToasts(bob);
  const form = riskForm(await openEditorRiskCard(bob, arranged.assessmentId, risk));
  await setStageOnMatrix(form, 'Residual', 'Likely', 'Major');
  await choosePerson(bob, form, 'Risk owner', 'Ri', 'Riley Chen');
  await form.getByRole('radio', { name: 'Recommend treating', exact: true }).click();
  await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill('Carry out the planned control before the next pay run.');
  await saveRiskForm(bob, form, `${label}: rated High`);
  await bob.goto(editorOf(arranged));
  await openEditorRiskCard(bob, arranged.assessmentId, risk);
  await closeToasts(bob);
  await choosePerson(bob, riskForm(editorRiskCard(bob, risk.id)), 'Executive approver', 'Mo', 'Morgan Lee');
  await expect(riskForm(editorRiskCard(bob, risk.id)).getByText('Selected executive approver: Morgan Lee', { exact: true })).toBeVisible();
  await saveRiskForm(bob, riskForm(editorRiskCard(bob, risk.id)), `${label}: Morgan Lee named executive approver`);
}

test('an executive approver sends a High risk back, and approves the decision made again after rework', async ({ browser, request }) => {
  test.setTimeout(720_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const riley = await signedIn(browser, desktop, 'Payroll Manager');
  const assessments: string[] = [];
  const label = 'CP3';
  const reason = 'the plan has no interim control';
  try {
    /*
     * TE-01: Riley owns every risk, so Morgan is the requester and the High risk's executive approver only, and her send back
     * can pass only as the executive approver (a risk owner would pass on the other operand).
     */
    const arranged = await arrangeCompleted(morgan, bob, 'CP3 executive approver', desktop, RILEY, assessments);
    const [high] = await risksSuggestingControls(bob, arranged);
    expect(high, `${label}: a risk suggests a control to plan`).toBeDefined();
    await rateHighForMorgan(bob, arranged, high, label);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);

    await test.step('Riley treats the High risk in round 1', async () => {
      await riley.goto(participantPath(arranged.assessmentId));
      const { area, done } = await decisionArea(riley, high.number, 'Decide', label);
      await area.getByRole('radio', { name: 'Treat', exact: true }).click();
      await area.getByRole('textbox', { name: 'Treatment plan' }).fill('Payroll Operations reviews each file before it is sent.');
      await expect(area.getByText('Selected treatment owner: Riley Chen', { exact: true }), `${label}: the risk owner is the pre-selected treatment owner`).toBeVisible();
      await area.getByLabel('Resolve by').fill(isoDateFromToday(90));
      await area.getByRole('button', { name: `Prepare decision on ${high.number}`, exact: true }).click();
      await expect(area.getByText(/^Ready to record: Treat · Resolve by /)).toBeVisible();
      await done();
      await recordPrepared(riley, arranged, 1, `${label} Riley round 1`);
    });

    await test.step('Morgan contests the treatment plan and sends the assessment back', async () => {
      await morgan.goto(participantPath(arranged.assessmentId));
      await raisePoint(morgan, participantRiskCard(morgan, high.number).getByRole('button', { name: `Contest ${high.number}`, exact: true }), {
        what: 'Treatment plan', reason,
      }, label);
      await sendBack(morgan, arranged, 1, 'Add an interim control before the treatment completes.', label);
    });

    await test.step('Bob reads who sent it back, adds an interim control, answers Changed, reviews afresh and resubmits', async () => {
      await bob.goto(editorOf(arranged));
      // TE-01 (§6.3, pilot amendment 3): the returned round names the part Morgan sent it back in, the executive approver alone.
      await expect(reviewPanel(bob).getByText(/^Acceptance round 1 was sent back .+ by Morgan Lee · Executive approver\.$/), `${label}: sent back by Morgan Lee as the executive approver`).toBeVisible();
      await addPlannedControl(bob, high, label);
      await answerPoint(bob, arranged, 1, 'Changed', 'An interim control is now planned on the risk.', label);
      await markReviewed(bob, arranged, label);
      await submitRound(bob, arranged, 2, label);
    });

    await test.step('Riley decides again and Morgan approves', async () => {
      await riley.goto(participantPath(arranged.assessmentId));
      const { area, done } = await decisionArea(riley, high.number, 'Decide', `${label} round 2`);
      await expect(area.getByText('Your decision from round 1 no longer stands because this risk changed. Decide again.', { exact: true }), `${label}: the voided line`).toBeVisible();
      await area.getByRole('button', { name: `Start from your round 1 decision on ${high.number}`, exact: true }).click();
      await area.getByRole('button', { name: `Prepare decision on ${high.number}`, exact: true }).click();
      await expect(area.getByText(/^Ready to record: Treat · Resolve by /)).toBeVisible();
      await done();
      await recordPrepared(riley, arranged, 1, `${label} Riley round 2`);

      await morgan.goto(participantPath(arranged.assessmentId));
      const approve = await decisionArea(morgan, high.number, 'Approve on', `${label} approval`);
      await approve.area.getByRole('checkbox', { name: 'Approve Riley Chen’s decision', exact: true }).check();
      await approve.done();
      await recordPrepared(morgan, arranged, 1, `${label} Morgan`);
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob, riley]);
  }
});

/* ---- (4) Targets that leave the assessment ---- */

test('points on a removed control and a withdrawn risk read as no longer part of the assessment', async ({ browser, request }) => {
  test.setTimeout(600_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const assessments: string[] = [];
  const label = 'CP4';
  const withdrawalReason = 'Merged into the payroll file risk after the return';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP4 targets that leave', desktop, MORGAN, assessments);
    const [withControl] = await risksSuggestingControls(bob, arranged);
    expect(withControl, `${label}: a risk suggests a control to plan`).toBeDefined();
    const toWithdraw = arranged.risks.find((risk) => risk.id !== withControl.id)!;
    await completeRiskFor(bob, arranged.risks.findIndex((risk) => risk.id === withControl.id), 'Treat', MORGAN, label);
    await addPlannedControl(bob, withControl, label);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);

    await test.step('Morgan contests the planned control and the other risk, and sends the assessment back', async () => {
      await morgan.goto(participantPath(arranged.assessmentId));
      await raisePoint(morgan, participantRiskCard(morgan, withControl.number).getByRole('button', { name: new RegExp(`^Contest .+ on ${escapeRegExp(withControl.number)}$`) }), {
        reason: 'This control does not fit the bank’s file transfer.',
      }, label);
      await raisePoint(morgan, participantRiskCard(morgan, toWithdraw.number).getByRole('button', { name: `Contest ${toWithdraw.number}`, exact: true }), {
        reason: 'This risk repeats the payroll file risk.',
      }, label);
      await sendBack(morgan, arranged, 1, 'Two points to rework.', label);
    });

    await test.step('Bob removes the control and withdraws the risk', async () => {
      await bob.goto(editorOf(arranged));
      await closeToasts(bob);
      const controls = (await openEditorRiskCard(bob, arranged.assessmentId, withControl)).getByRole('region', { name: `Mitigation controls for ${withControl.number}`, exact: true });
      const confirm = bob.getByRole('alertdialog', { name: 'Remove this mitigation control?', exact: true });
      await openWith(controls.getByRole('button', { name: 'Remove mitigation control', exact: true }).first(), confirm, `${label}: the remove confirmation`);
      await confirm.getByRole('button', { name: 'Remove mitigation control', exact: true }).click();
      await expect(confirm).toBeHidden();
      await expect(controls.getByRole('button', { name: 'Remove mitigation control', exact: true }), `${label}: the control is removed`).toHaveCount(0);

      await closeToasts(bob);
      const form = bob.getByRole('form', { name: `Withdraw ${toWithdraw.number}` });
      await openWith((await openEditorRiskCard(bob, arranged.assessmentId, toWithdraw)).getByRole('button', { name: `Withdraw risk ${toWithdraw.number}`, exact: true }), form, `${label}: the withdraw form`);
      await form.getByRole('textbox', { name: 'Reason for withdrawing' }).fill(withdrawalReason);
      await form.getByRole('button', { name: 'Withdraw risk', exact: true }).click();
      await expect(keptToastWith(bob, `${toWithdraw.number} withdrawn.`), `${label}: the risk is withdrawn`).toBeVisible();
    });

    await test.step('Morgan reads both points as no longer part of the assessment, with no withdrawal facts', async () => {
      for (const [pointNumber, kind] of [[1, 'control'], [2, 'risk']] as const) {
        const sheet = await openPointSheet(morgan, participantPath(arranged.assessmentId), pointNumber, `${label} point ${pointNumber}`);
        await expect(sheet.getByText('No longer part of this assessment', { exact: true }), `${label}: point ${pointNumber} left the assessment`).toBeVisible();
        await expect(sheet.getByText(`This ${kind} is no longer part of the assessment. The Security Analyst’s answer says what happened.`, { exact: true })).toBeVisible();
        await expect(sheet, `${label}: no withdrawal reason`).not.toContainText(withdrawalReason);
        await expect(sheet, `${label}: no withdrawal actor`).not.toContainText('Bob Doe');
        await morgan.keyboard.press('Escape');
      }
    });

    await test.step('Bob answers each point Changed', async () => {
      await answerPoint(bob, arranged, 1, 'Changed', 'The control is removed; the bank’s own signing is assessed instead.', `${label} point 1`);
      await answerPoint(bob, arranged, 2, 'Changed', 'The risk is withdrawn as a repeat of the payroll file risk.', `${label} point 2`);
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob]);
  }
});

/* ---- (5) Undo of resolve and withdraw ---- */

test('resolve and withdraw are each undone from their toast', async ({ browser, request }) => {
  test.setTimeout(480_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const assessments: string[] = [];
  const label = 'CP5';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP5 undo', desktop, MORGAN, assessments);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);
    const [first, second] = arranged.risks;
    await morgan.goto(participantPath(arranged.assessmentId));
    await raisePoint(morgan, participantRiskCard(morgan, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), { reason: 'The likelihood is overstated for a signed file.' }, label);
    await raisePoint(morgan, participantRiskCard(morgan, second.number).getByRole('button', { name: `Contest ${second.number}`, exact: true }), { reason: 'The impact misses the late pay run.' }, label);
    await answerPoint(bob, arranged, 1, 'Kept', 'The likelihood follows the supplier’s own incident record.', label);

    await test.step('Morgan resolves point 1 and undoes it from the keyboard: it is answered again', async () => {
      /*
       * TE-04 (ruling 39 decision 4; 17.2-UI-SPEC pilot amendment 8, R6): the act closes the sheet, returns focus to the
       * point’s row link, and only then raises the Undo toast, so Alt+T and Tab reach Undo. This fails if the sheet stays
       * open and modal after the act: its focus trap keeps Alt+T and Tab inside it, and its pointer lock covers the toast.
       */
      const sheet = await openPointSheet(morgan, participantPath(arranged.assessmentId), 1, label);
      await sheet.getByRole('button', { name: 'Resolve Point 1', exact: true }).focus();
      await morgan.keyboard.press('Enter');
      await expect(sheet, `${label}: Resolve closes the sheet`).toBeHidden();
      await expect(morgan.locator('#contest-point-link-1'), `${label}: focus returns to the point’s row link`).toBeFocused();
      const toast = keptToastWith(morgan, 'Point 1 resolved.');
      await expect(toast, `${label}: resolved, with Undo`).toBeVisible();
      // Alt+T moves focus to the toasts (X-14); the toast’s Close toast comes before its Undo, so Tab reaches Undo within three.
      const undo = toast.getByRole('button', { name: 'Undo', exact: true });
      await morgan.keyboard.press('Alt+KeyT');
      for (let press = 0; press < 3 && !(await undo.evaluate((element) => element === document.activeElement)); press += 1) await morgan.keyboard.press('Tab');
      await expect(undo, `${label}: Alt+T, then Tab, reaches Undo`).toBeFocused();
      await morgan.keyboard.press('Enter');
      await expect(keptToastWith(morgan, 'Point 1 is answered again.'), `${label}: the resolution is undone`).toBeVisible();
      await expectPointStatus(await openPointSheet(morgan, participantPath(arranged.assessmentId), 1, label), 'Answered', label);
    });

    await test.step('Morgan withdraws point 2 and undoes it with the pointer: it is open again; then she withdraws it', async () => {
      // TE-04’s second case: the pointer reaches Undo too, with no step to close the sheet first.
      const sheet = await openPointSheet(morgan, participantPath(arranged.assessmentId), 2, label);
      await sheet.getByRole('button', { name: 'Withdraw contest point 2', exact: true }).click();
      await expect(sheet, `${label}: Withdraw closes the sheet`).toBeHidden();
      const toast = keptToastWith(morgan, 'Point 2 withdrawn.');
      await expect(toast, `${label}: withdrawn, with Undo`).toBeVisible();
      await toast.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(keptToastWith(morgan, 'Point 2 is open again.'), `${label}: the withdrawal is undone`).toBeVisible();
      const again = await openPointSheet(morgan, participantPath(arranged.assessmentId), 2, label);
      await expectPointStatus(again, 'Open', label);
      await closeToasts(morgan);
      await again.getByRole('button', { name: 'Withdraw contest point 2', exact: true }).click();
      await expect(keptToastWith(morgan, 'Point 2 withdrawn.').first(), `${label}: withdrawn for good`).toBeVisible();
      // The act closes the sheet (pilot amendment 8, R6), so the status is read from the sheet opened again.
      await expectPointStatus(await openPointSheet(morgan, participantPath(arranged.assessmentId), 2, label), 'Withdrawn', label);
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob]);
  }
});

/* ---- (6) Replies both ways ---- */

test('replies go both ways, each with its notification', async ({ browser, request }) => {
  test.setTimeout(480_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const assessments: string[] = [];
  const label = 'CP6';
  const bobsReply = 'Which bureau sends the file: the payroll bureau or the bank?';
  const morgansReply = 'The payroll bureau sends it; the bank only receives it.';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP6 replies', desktop, MORGAN, assessments);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);
    const [first] = arranged.risks;
    await morgan.goto(participantPath(arranged.assessmentId));
    await raisePoint(morgan, participantRiskCard(morgan, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), { reason: 'The risk names the wrong sender of the file.' }, label);

    await test.step('Bob replies, and Morgan is told by a Security Analyst’s line', async () => {
      const sheet = await openPointSheet(bob, editorOf(arranged), 1, label);
      await sheet.getByRole('textbox', { name: 'Reply', exact: true }).fill(bobsReply);
      await sheet.getByRole('button', { name: 'Post reply', exact: true }).click();
      await expect(sheet.getByRole('list', { name: 'Thread on Point 1' }), `${label}: Bob’s reply is in the thread`).toContainText(bobsReply);
      await openNotification(morgan, `A Security Analyst replied to contest point 1: ${arranged.record}`, new RegExp(`${escapeRegExp(participantPath(arranged.assessmentId))}#point-1$`), `${label} (Morgan)`);
      await expect(pointSheet(morgan, 1).getByRole('list', { name: 'Thread on Point 1' })).toContainText(bobsReply);
    });

    await test.step('Morgan replies, and Bob is told by her name', async () => {
      const sheet = pointSheet(morgan, 1);
      await sheet.getByRole('textbox', { name: 'Reply', exact: true }).fill(morgansReply);
      await sheet.getByRole('button', { name: 'Post reply', exact: true }).click();
      await expect(sheet.getByRole('list', { name: 'Thread on Point 1' }), `${label}: Morgan’s reply is in the thread`).toContainText(morgansReply);
      await openNotification(bob, `Morgan Lee replied to contest point 1: ${arranged.record}`, new RegExp(`${escapeRegExp(editorOf(arranged))}#point-1$`), `${label} (Bob)`);
      await expect(pointSheet(bob, 1).getByRole('list', { name: 'Thread on Point 1' })).toContainText(morgansReply);
    });

    await test.step('Morgan withdraws her point', async () => {
      const sheet = await openPointSheet(morgan, participantPath(arranged.assessmentId), 1, label);
      await sheet.getByRole('button', { name: 'Withdraw contest point 1', exact: true }).click();
      await expect(keptToastWith(morgan, 'Point 1 withdrawn.')).toBeVisible();
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob]);
  }
});

/* ---- (7) A round-2 point holds back release ---- */

test('a point raised in round 2 holds back release until it is answered', async ({ browser, request }) => {
  test.setTimeout(720_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const assessments: string[] = [];
  const label = 'CP7';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP7 release readiness', desktop, MORGAN, assessments);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);
    await decideEveryRisk(morgan, arranged);
    const [first, second] = arranged.risks;
    await morgan.goto(participantPath(arranged.assessmentId));
    await raisePoint(morgan, participantRiskCard(morgan, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), { reason: 'The review date is too far out.' }, label);
    await sendBack(morgan, arranged, 1, 'Please look at the review date.', label);
    await answerPoint(bob, arranged, 1, 'Kept', 'The review date follows the rating’s review interval.', label);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 2, label);

    await test.step('Morgan raises a point in round 2, and release waits for its answer in the UI and the API', async () => {
      await morgan.goto(participantPath(arranged.assessmentId));
      const { pointNumber } = await raisePoint(morgan, participantRiskCard(morgan, second.number).getByRole('button', { name: `Contest ${second.number}`, exact: true }), { reason: 'The impact misses the late pay run.' }, label);
      await bob.goto(editorOf(arranged));
      const round = bob.getByRole('region', { name: 'Acceptance round 2 is open', exact: true });
      await expect(round.getByText(/^Release and close once every contest point is answered\./), `${label}: the release line`).toBeVisible();
      await expect(round.getByRole('link', { name: '1 open contest point', exact: true }), `${label}: the figure link`).toHaveAttribute('href', /\?points=open#contest-points$/);
      await expect(round.getByText('No contest point open', { exact: true }), `${label}: the release readiness item`).toBeVisible();
      await expect(round.getByRole('link', { name: new RegExp(`^Point ${pointNumber} · `) })).toBeVisible();
      await expect(round.getByRole('button', { name: 'Release and close' }), `${label}: no Release and close`).toHaveCount(0);
      const detail = await strapiRequest(request, { identity: 'Bob', method: 'GET', path: apiOf(arranged) });
      const summary = (detail.json as { data?: { acceptanceRound?: { current?: { number?: unknown } | null; lastDecisionId?: unknown } } } | null)?.data?.acceptanceRound;
      const released = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${apiOf(arranged)}/release`, body: { roundNumber: 2, lastDecisionId: summary?.lastDecisionId } });
      expect([released.status, released.reason], `${label}: the API refuses release`).toEqual([409, 'RELEASE_NOT_READY']);
      // ReleaseNotReadyErrorResponse names each outstanding assessment requirement by its key.
      const outstanding = (released.json as { error?: { details?: { outstanding?: unknown[] } } } | null)?.error?.details?.outstanding ?? [];
      expect(outstanding.map(String), `${label}: noContestPointOpen is outstanding`).toContain('noContestPointOpen');
      await answerPoint(bob, arranged, pointNumber, 'Kept', 'The impact already counts the late pay run.', label);
      await releaseAndCloseAssessment(bob, arranged);
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob]);
  }
});

/* ---- (8) A recall with an open point ---- */

test('a recall with an open point waits for its answer before resubmission', async ({ browser, request }) => {
  test.setTimeout(480_000);
  await expectStrapiHealthy(request);
  const morgan = await signedIn(browser, desktop, 'Chief Operating Officer');
  const bob = await signedIn(browser, desktop, 'Security Analyst');
  const assessments: string[] = [];
  const label = 'CP8';
  try {
    const arranged = await arrangeCompleted(morgan, bob, 'CP8 recall', desktop, MORGAN, assessments);
    await markReviewed(bob, arranged, label);
    await submitRound(bob, arranged, 1, label);
    const [first] = arranged.risks;
    await morgan.goto(participantPath(arranged.assessmentId));
    const { pointNumber, target } = await raisePoint(morgan, participantRiskCard(morgan, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), { reason: 'The rating ignores the bureau’s controls.' }, label);

    await test.step('Bob recalls round 1, and resubmission waits for the point’s answer', async () => {
      await bob.goto(editorOf(arranged));
      await closeToasts(bob);
      const round = bob.getByRole('region', { name: 'Acceptance round 1 is open', exact: true });
      const dialog = bob.getByRole('dialog', { name: 'Recall acceptance round 1?', exact: true });
      await bob.mouse.move(0, 0);
      await openWith(round.getByRole('button', { name: 'Recall round 1', exact: true }), dialog, `${label}: the recall confirmation`);
      await dialog.getByRole('textbox', { name: 'Reason (participants will see this)', exact: true }).fill('The bureau’s controls need a second look.');
      await dialog.getByRole('button', { name: 'Recall round 1', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(keptToastWith(bob, 'Acceptance round 1 recalled. You can edit the assessment again.'), `${label}: the round is recalled`).toBeVisible();
      await bob.reload();
      const outstanding = reviewPanel(bob).getByRole('list', { name: /^\d+ of \d+ requirements met$/ }).getByRole('listitem').filter({ hasText: 'Every contest point answered' });
      await expect(outstanding, `${label}: Every contest point answered is outstanding`).toHaveCount(1);
      await expect(outstanding.getByRole('link', { name: `Point ${pointNumber} · ${target}`, exact: true })).toBeVisible();
      expect(await refusedSubmission(request, arranged, label), `${label}: the API names contestPointsAnswered`).toContain('contestPointsAnswered');
    });

    await test.step('Bob answers the point, and submission waits only for a fresh review', async () => {
      await answerPoint(bob, arranged, pointNumber, 'Kept', 'The bureau’s controls are already in the residual rating.', label);
      const keys = await refusedSubmission(request, arranged, label);
      expect(keys, `${label}: no longer contestPointsAnswered`).not.toContain('contestPointsAnswered');
    });
    await leaveNoOpenPoint(request, assessments, label);
  } finally {
    await tidyAssessments(request, assessments);
    await closeActors([morgan, bob]);
  }
});

/* ---- (9) The comparisons and the history at both widths ---- */

test.describe('Contest history and comparison @journey', () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    test(`the contest history and comparison at ${viewport.width} @journey`, async ({ browser, request }) => {
      test.setTimeout(720_000);
      await expectStrapiHealthy(request);
      const morgan = await signedIn(browser, viewport, 'Chief Operating Officer');
      const bob = await signedIn(browser, viewport, 'Security Analyst');
      const assessments: string[] = [];
      const label = `CP9 at ${viewport.width}`;
      const phone = viewport.width < 768;
      const reworked = 'Retain it once Payroll Operations confirms the bureau signs each file.';
      try {
        const arranged = await arrangeCompleted(morgan, bob, 'CP9 history', viewport, MORGAN, assessments);
        await markReviewed(bob, arranged, label);
        await submitRound(bob, arranged, 1, label);
        await decideEveryRisk(morgan, arranged);
        const [first] = arranged.risks;
        const path = participantPath(arranged.assessmentId);

        await test.step('Morgan raises a point on the treatment plan; the sheet shows nothing has changed', async () => {
          await morgan.goto(path);
          const form = morgan.getByRole('dialog', { name: 'Raise a contest point', exact: true });
          await closeToasts(morgan);
          await morgan.mouse.move(0, 0);
          await openWith(participantRiskCard(morgan, first.number).getByRole('button', { name: `Contest ${first.number}`, exact: true }), form, `${label}: the raise form`);
          await form.getByRole('radio', { name: 'Treatment plan', exact: true }).click();
          await form.getByRole('textbox', { name: 'Reason', exact: true }).fill('The advice does not say who confirms the signing.');
          await expectNoSeriousViolations(morgan, `${label}: the raise form`);
          await expectNoHorizontalOverflow(morgan, `${label}: the raise form`);
          await form.getByRole('button', { name: 'Raise contest point', exact: true }).click();
          await expect(form).toBeHidden();
          await expect(keptToastWith(morgan, `Contest point 1 raised on ${first.number} · Treatment plan. The Security Analyst is told.`)).toBeVisible();
          const sheet = await openPointSheet(morgan, path, 1, label);
          await expect(sheet.getByText('Nothing has changed here since the point was raised.', { exact: true }), `${label}: nothing has changed yet`).toBeVisible();
          await expectNoHorizontalOverflow(morgan, `${label}: the point sheet before rework`);
        });

        await test.step('Morgan sends the assessment back', async () => {
          await sendBack(morgan, arranged, 1, 'Please say who confirms the signing.', label, true);
          await expectNoHorizontalOverflow(morgan, `${label}: the returned round`);
        });

        await test.step('Bob reworks the advice, answers Changed, reviews afresh and resubmits', async () => {
          await bob.goto(editorOf(arranged));
          await closeToasts(bob);
          const form = riskForm(await openEditorRiskCard(bob, arranged.assessmentId, first));
          await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill(reworked);
          await saveRiskForm(bob, form, `${label}: the rework`);
          await answerPoint(bob, arranged, 1, 'Changed', 'The advice now names Payroll Operations.', label);
          await markReviewed(bob, arranged, label);
          await submitRound(bob, arranged, 2, label);
          await expectNoHorizontalOverflow(bob, `${label}: the analyst page in round 2`);
        });

        await test.step('Morgan reads the point’s comparison under When raised and Now', async () => {
          const sheet = await openPointSheet(morgan, path, 1, label);
          await expect(sheet.getByText(/^When raised \(.+\)$/).filter({ visible: true }).first(), `${label}: When raised`).toBeVisible();
          await expect(sheet.getByText('Now', { exact: true }).filter({ visible: true }).first(), `${label}: Now`).toBeVisible();
          await expect(sheet.getByText(reworked).filter({ visible: true }).first(), `${label}: the advice now`).toBeVisible();
          await expectNoSeriousViolations(morgan, `${label}: the point sheet`);
          await expectNoHorizontalOverflow(morgan, `${label}: the point sheet after rework`);
          await morgan.keyboard.press('Escape');
        });

        await test.step('Morgan reads what changed since she decided, under As decided and Now, and decides again', async () => {
          await morgan.goto(path);
          const { area, done } = await decisionArea(morgan, first.number, 'Decide', label);
          await expect(area.getByRole('heading', { level: 5, name: 'What changed since you decided', exact: true })).toBeVisible();
          await expect(area.getByText('As decided', { exact: true }).filter({ visible: true }).first(), `${label}: As decided`).toBeVisible();
          await expect(area.getByText('Now', { exact: true }).filter({ visible: true }).first(), `${label}: Now`).toBeVisible();
          await expect(area.getByText(reworked).filter({ visible: true }).first(), `${label}: the advice now`).toBeVisible();
          await area.getByRole('button', { name: `Start from your round 1 decision on ${first.number}`, exact: true }).click();
          await area.getByRole('button', { name: `Prepare decision on ${first.number}`, exact: true }).click();
          await expect(area.getByText(/^Ready to record: /)).toBeVisible();
          if (phone) await expectNoHorizontalOverflow(morgan, `${label}: the decision sheet`);
          await done();
          await recordPrepared(morgan, arranged, 1, label);
          await expectNoHorizontalOverflow(morgan, `${label}: the participant page in round 2`);
        });

        await test.step('Morgan reads both rounds in the history', async () => {
          await morgan.goto(path);
          await morgan.getByRole('main').getByRole('link', { name: 'History', exact: true }).filter({ visible: true }).first().click();
          await expect(morgan).toHaveURL(new RegExp(`${escapeRegExp(path)}/history$`));
          const main = morgan.getByRole('main');
          await expect(main.getByRole('heading', { level: 2, name: /^Acceptance round [12]$/ }), `${label}: round 2 above round 1`).toHaveText(['Acceptance round 2', 'Acceptance round 1']);
          await expect(main.getByRole('region', { name: 'Acceptance round 1', exact: true }).locator('[data-slot="badge"]').filter({ hasText: /^Returned$/ }).first()).toBeVisible();
          await expect(main).toContainText('Morgan Lee raised contest point 1 on');
          await expect(main).toContainText('answered contest point 1: Changed.');
          await expectNoSeriousViolations(morgan, `${label}: the history`);
          await expectNoHorizontalOverflow(morgan, `${label}: the history`);
        });
        await leaveNoOpenPoint(request, assessments, label);
      } finally {
        await tidyAssessments(request, assessments);
        await closeActors([morgan, bob]);
      }
    });
  }
});
