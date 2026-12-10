import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import { strapiHealthUrl } from './harness-urls';
import {
  completeRiskForRelease,
  decideEveryRisk,
  markReviewedAndSubmit,
  openWith,
  releaseAndCloseAssessment,
  riskNumbersOf,
  setStageOnMatrix,
  type AcceptanceRecords,
} from './helpers/assessment-release';
import { escapeRegExp } from './helpers/journey-guards';
import { signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { expectNoSeriousViolations } from './helpers/request-collaboration';
import { createSubmittedRequest } from './helpers/requests';
import {
  arrangeConfirmedDraft,
  choosePerson,
  closeActors,
  editorRiskCard,
  editorRisks,
  expectAccessible,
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
import { strapiRequest } from './helpers/strapi-api';

/*
 * Phase 17.1's remaining paths and refusals (plan 17.1-18; D-69; SC1 to SC5; 17.1-PLAN-CHECK iteration 2, decision
 * 5 (b)), beside the post-demo journey (risk-owner-journey.spec.ts), which this spec does not repeat:
 * - SC1: an edit after the review withdraws it (`Changed since review`), and submission waits, in the UI and the API
 *   (SUBMISSION_NOT_READY);
 * - SC2: a Critical residual risk, with Morgan Lee as its executive approver, waits for a second Security Analyst's
 *   approval: Bob asks Sam Analyst; before and after the ask the assignee, the Requestor and a risk owner are refused
 *   (NOT_PEER_APPROVER and 403); while Sam holds the request, Sam reads why Sam can't approve (PEER_APPROVER_NOT_ELIGIBLE);
 *   once Bob takes it back, Sam approves through the confirmation;
 * - SC3: a recall with a reason the risk owner reads, an edit to one decided risk (`Will be decided again`), a fresh
 *   review (`Review needed again`), and round 2 where one decision stands and one is voided, its owner told;
 * - SC4, as two width tests in the desktop project (1440x900 and 375x812, each opening its actors' contexts at its
 *   viewport; Phase 19.1 ruling 2: playwright.config.ts is unchanged): a High risk Riley decides and Morgan approves, a
 *   Critical risk Riley proposes and Morgan decides as a time-limited exception, and no Accept on a planned control;
 * - SC5: a seeded legacy request still reads Released, its response and acceptance steps Not used.
 * Every test creates its own records, run-unique per test and width, and leaves no decision waiting on anyone and no
 * peer ask pending on Bob (17.1-PLAN-CHECK ruling 37's guard). Direct Strapi calls only prove refusals, as the named
 * persona with the development identity header (helpers/strapi-api.ts).
 */

const desktop: Viewport = { width: 1440, height: 900 };

async function expectStrapiHealthy(request: APIRequestContext): Promise<void> {
  const health = await request.get(strapiHealthUrl);
  if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
}

type Actor = 'Requestor' | 'Security Analyst' | 'Second Security Analyst' | 'Payroll Manager' | 'Chief Operating Officer';

async function signedIn(page: Page, actor: Actor): Promise<Page> {
  if (actor === 'Payroll Manager' || actor === 'Chief Operating Officer') await signInAsPersona(page, actor);
  else await signInAs(page, actor);
  return page;
}

type Arranged = AcceptanceRecords & { title: string; requestId: string; requestNumber: string; risks: EditorRisk[]; record: string };

/**
 * Jane submits a Project request; Bob picks it up, asks, drafts and confirms it, then completes every Risk for
 * submission (Jane its risk owner, Possible × Moderate, Moderate, and his recommendation to accept).
 */
async function arrangeCompleted(jane: Page, bob: Page, purpose: string, viewport: Viewport): Promise<Arranged> {
  const title = `${purpose} ${runStamp(viewport)}`;
  const drafted = await arrangeConfirmedDraft({
    jane,
    bob,
    title,
    label: purpose,
    raise: (page) => createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'High', dueDate: null }),
  });
  // 18-16 (D-06): the assessment's risks are counted on its Risks route.
  const count = (await riskNumbersOf(bob, drafted.assessmentId)).length;
  expect(count, `${purpose}: the draft holds at least two risks`).toBeGreaterThan(1);
  for (let index = 0; index < count; index += 1) await completeRiskForRelease(bob, index, 'Accept');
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

/** Closes every toast still shown, so none covers a control at the foot of a phone screen. */
async function closeToasts(page: Page): Promise<void> {
  const close = page.locator('[data-sonner-toast]:not([data-removed="true"]) [data-close-button]');
  for (let pass = 0; pass < 5 && await close.count() > 0; pass += 1) await close.first().click({ timeout: 2_000 }).catch(() => undefined);
}

/**
 * Bob rates a risk High or Critical and names its risk owner, his recommendation and, once the served rating needs one,
 * its executive approver (17.1-UI-SPEC §2.6; X-40), saving each change.
 */
async function rateForApproval(bob: Page, records: AcceptanceRecords, risk: EditorRisk, input: {
  rating: 'High' | 'Critical';
  owner: { term: string; name: string };
  recommend: 'Accept' | 'Treat';
  label: string;
}): Promise<void> {
  await closeToasts(bob);
  const card = await openEditorRiskCard(bob, records.assessmentId, risk);
  const form = riskForm(card);
  // 18-15 (§4.1): the residual stage is set on the Risk form's matrix picker, whose cell gives the rating.
  const [likelihood, consequence] = input.rating === 'High' ? ['Likely', 'Major'] as const : ['Almost certain', 'Severe'] as const;
  await setStageOnMatrix(form, 'Residual', likelihood, consequence);
  await choosePerson(bob, form, 'Risk owner', input.owner.term, input.owner.name);
  await form.getByRole('radio', { name: input.recommend === 'Accept' ? 'Recommend accepting' : 'Recommend treating', exact: true }).click();
  await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill(input.recommend === 'Accept'
    ? 'Treatment is not practicable this year; retain it under the executive approver’s authority.'
    : 'Carry out the planned control before the next pay run.');
  await saveRiskForm(bob, form, `${input.label}: rated ${input.rating}`);
  await bob.goto(editorOf(records));
  await openEditorRiskCard(bob, records.assessmentId, risk);
  const approver = riskForm(editorRiskCard(bob, risk.id)).getByRole('combobox', { name: 'Executive approver', exact: true });
  await expect(approver, `${input.label}: a ${input.rating} risk needs an executive approver`).toBeVisible();
  await closeToasts(bob);
  await expect(bob.getByText('Approves the risk owner’s decision or decides the risk, as the risk appetite asks. Type at least 2 letters of a name.', { exact: true }).first()).toBeVisible();
  await choosePerson(bob, riskForm(editorRiskCard(bob, risk.id)), 'Executive approver', 'Mo', 'Morgan Lee');
  await expect(riskForm(editorRiskCard(bob, risk.id)).getByText('Selected executive approver: Morgan Lee', { exact: true })).toBeVisible();
  await saveRiskForm(bob, riskForm(editorRiskCard(bob, risk.id)), `${input.label}: Morgan Lee named executive approver`);
}

/** The Review and submit panel (17.1-UI-SPEC §2.1). */
const reviewPanel = (page: Page) => page.getByRole('region', { name: 'Review and submit', exact: true });

/** Bob marks the assessment reviewed (§2.1, with Undo) once every other requirement is met. */
async function markReviewed(bob: Page, records: AcceptanceRecords, label: string): Promise<void> {
  await bob.goto(editorOf(records));
  const panel = reviewPanel(bob);
  // Mark reviewed is offered only once every requirement but the review and the peer approval is met (§2.1).
  const mark = panel.getByRole('button', { name: 'Mark reviewed', exact: true });
  await expect(mark, `${label}: Mark reviewed is offered`).toBeVisible();
  await bob.mouse.move(0, 0);
  await mark.click();
  await expect(keptToastWith(bob, `${records.assessmentNumber} marked reviewed.`), `${label}: the review applies at once`).toBeVisible();
  await expect(panel.getByText('Reviewed', { exact: true }), `${label}: step 1 reads Reviewed`).toBeVisible();
}

/** Bob asks Sam Analyst to approve through the colleague picker (§2.3). */
async function askSam(bob: Page, label: string): Promise<void> {
  const panel = reviewPanel(bob);
  await expect(panel.getByText('Peer approval needed', { exact: true }), `${label}: peer approval is needed`).toBeVisible();
  const picker = bob.getByRole('dialog', { name: 'Ask a colleague to approve', exact: true });
  await openWith(panel.getByRole('button', { name: 'Ask a colleague', exact: true }), picker, `${label}: the colleague picker`);
  await picker.getByRole('searchbox', { name: 'Search Security Analysts' }).fill('Sam');
  await picker.getByRole('radio', { name: 'Sam Analyst', exact: true }).check();
  await picker.getByRole('button', { name: 'Ask Sam Analyst to approve', exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(keptToastWith(bob, 'Asked Sam Analyst to approve.'), `${label}: the ask applies at once, with Undo`).toBeVisible();
  await expect(panel.getByText('Awaiting peer approval', { exact: true })).toBeVisible();
}

/** Sam opens the ask from its notification and reads the Peer approval section (§3). */
async function samOpensTheAsk(sam: Page, records: AcceptanceRecords & { record: string }, label: string): Promise<Locator> {
  await openNotification(sam, `Bob Doe asked you to approve a risk assessment: ${records.record}`, new RegExp(`${escapeRegExp(editorOf(records))}(#peer-approval)?$`), `${label} (Sam is asked)`);
  const section = sam.getByRole('region', { name: 'Peer approval requested', exact: true });
  await expect(section.getByText('Bob Doe asked you to approve this assessment as the second Security Analyst.', { exact: true })).toBeVisible();
  return section;
}

/** Sam approves through the confirmation (§3), and Bob's step 2 reads Peer approved. */
async function samApproves(bob: Page, sam: Page, records: AcceptanceRecords, section: Locator, label: string): Promise<void> {
  const dialog = sam.getByRole('dialog', { name: `Approve ${records.assessmentNumber} as the second Security Analyst?`, exact: true });
  await openWith(section.getByRole('button', { name: `Approve ${records.assessmentNumber}`, exact: true }), dialog, `${label}: the approval confirmation`);
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(sam, `You approved ${records.assessmentNumber}. Bob Doe can now submit it.`), `${label}: Sam approves`).toBeVisible();
  await expect(section.getByText(/^You approved this review .+\.$/), `${label}: the section reads approved`).toBeVisible();

  await bob.goto(editorOf(records));
  await expect(reviewPanel(bob).getByText('Peer approved', { exact: true }), `${label}: step 2 reads Peer approved`).toBeVisible();
}

/** Bob asks Sam Analyst to approve through the colleague picker (§2.3); Sam approves through the confirmation (§3). */
async function askAndApprove(bob: Page, sam: Page, records: AcceptanceRecords & { record: string }, label: string): Promise<void> {
  await askSam(bob, label);
  await samApproves(bob, sam, records, await samOpensTheAsk(sam, records, label), label);
}

/** The review the analyst detail serves now, whose `reviewedAt` a peer approval must name (§3). */
async function currentReviewedAt(request: APIRequestContext, records: AcceptanceRecords): Promise<string> {
  const detail = await strapiRequest(request, { identity: 'Bob', method: 'GET', path: apiOf(records) });
  const reviewedAt = (detail.json as { data?: { review?: { reviewedAt?: unknown } } } | null)?.data?.review?.reviewedAt;
  expect([detail.status, typeof reviewedAt], 'the analyst detail serves the current review').toEqual([200, 'string']);
  return reviewedAt as string;
}

/** The analyst takes the request with `Assign {request number} to me` on its analyst page (13-UI-SPEC §5.2). */
async function assignToMe(page: Page, records: { requestId: string; requestNumber: string }, name: string, label: string): Promise<void> {
  await page.goto(`/app/review/requests/${encodeURIComponent(records.requestId)}`);
  const section = page.getByRole('region', { name: 'Assignment' });
  const holding = section.getByText(`Assigned to ${name}`, { exact: true });
  await page.mouse.move(0, 0);
  await expect(async () => {
    if (!(await holding.isVisible())) await section.getByRole('button', { name: `Assign ${records.requestNumber} to me`, exact: true }).click({ timeout: 2_000 });
    await expect(holding).toBeVisible({ timeout: 3_000 });
  }, `${label}: ${name} holds the request`).toPass({ timeout: 30_000 });
}

/** Bob submits the final assessment from the panel through its confirmation (§2.4), checking who decides. */
async function submitRound(bob: Page, records: AcceptanceRecords, round: number, people: readonly string[], label: string, extra: readonly RegExp[] = []): Promise<void> {
  const panel = reviewPanel(bob);
  await expect(panel.getByText('Ready to submit', { exact: true }), `${label}: every requirement is met`).toBeVisible();
  const dialog = bob.getByRole('dialog', { name: `Submit the final assessment for ${records.assessmentNumber}?`, exact: true });
  await openWith(panel.getByRole('button', { name: 'Submit final assessment', exact: true }), dialog, `${label}: the submit confirmation`);
  await expect(dialog.getByText(`In acceptance round ${round}, each person decides their risks:`, { exact: true })).toBeVisible();
  for (const person of people) {
    await expect(dialog.getByRole('listitem').filter({ hasText: new RegExp(`^${escapeRegExp(person)}$`) }), `${label}: the confirmation names ${person}`).toHaveCount(1);
  }
  for (const line of extra) await expect(dialog.getByText(line), `${label}: the confirmation says ${line}`).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit final assessment', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(bob, `Final assessment submitted. Acceptance round ${round} is open.`)).toBeVisible();
  await expect(bob.getByRole('heading', { level: 2, name: `Acceptance round ${round} is open`, exact: true })).toBeVisible();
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

/** Records the prepared decisions through the record bar's confirmation (§7.2), checking each item's lines. */
async function recordPrepared(page: Page, records: AcceptanceRecords, items: ReadonlyArray<{ heading: string; lines: readonly (string | RegExp)[] }>, label: string): Promise<void> {
  const count = items.length;
  const noun = count === 1 ? 'decision' : 'decisions';
  const dialog = page.getByRole('dialog', { name: `Record ${count} ${noun} on ${records.assessmentNumber}?`, exact: true });
  await page.mouse.move(0, 0);
  await openWith(page.locator('[data-record-bar]').getByRole('button', { name: 'Record decisions', exact: true }), dialog, `${label}: the record confirmation`);
  for (const item of items) {
    const entry = dialog.getByRole('listitem').filter({ has: page.getByText(item.heading, { exact: true }) });
    await expect(entry, `${label}: the confirmation lists ${item.heading}`).toHaveCount(1);
    for (const line of item.lines) await expect(entry.getByText(line, typeof line === 'string' ? { exact: true } : undefined), `${label}: ${item.heading} says ${String(line)}`).toBeVisible();
  }
  await expectNoSeriousViolations(page, `${label}: the record confirmation at ${page.viewportSize()?.width}px`);
  await dialog.getByRole('button', { name: `Record ${count} ${noun}`, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(page, `${count} ${noun} recorded.`), `${label}: recorded`).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
}

test('SC1 an edit after review shows Changed since review and withholds submission, in the UI and the API', async ({ browser, request }) => {
  test.setTimeout(480_000);
  await expectStrapiHealthy(request);
  const jane = await signedIn(await newActorPage(browser, desktop), 'Requestor');
  const bob = await signedIn(await newActorPage(browser, desktop), 'Security Analyst');
  try {
    const arranged = await arrangeCompleted(jane, bob, 'SC1 changed since review', desktop);
    const [first] = arranged.risks;
    await markReviewed(bob, arranged, 'SC1');
    await expect(reviewPanel(bob).getByText('Ready to submit', { exact: true }), 'SC1 the review makes it ready').toBeVisible();

    await test.step('Bob edits a risk after the review, which withdraws it and withholds submission', async () => {
      const form = riskForm(await openEditorRiskCard(bob, arranged.assessmentId, first));
      await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill('Retain it; the supplier’s assurance report arrived after the review.');
      await saveRiskForm(bob, form, 'SC1 the edit after review');
      // 18-16 (D-06): the edit is made in the risk's sheet; the Review and submit panel is read on the Overview, loaded afresh.
      await bob.goto(editorOf(arranged));
      const panel = reviewPanel(bob);
      await expect(panel.getByText('Changed since review', { exact: true }), 'SC1 step 1 reads Changed since review').toBeVisible();
      await expect(panel.getByText(new RegExp(`^Bob Doe changed ${escapeRegExp(first.number)} .+, which withdrew the review\\.$`)), 'SC1 the line names the edit').toBeVisible();
      await expect(panel.getByRole('link', { name: '1 changed section', exact: true }), 'SC1 the figure link opens the changed risk in its sheet (riskSheetHref, 18-17)').toHaveAttribute('href', `/app/review/assessments/${encodeURIComponent(arranged.assessmentId)}/risks?risk=${encodeURIComponent(first.number)}`);
      await expect(panel.getByText('Submit once every requirement is met.', { exact: true }), 'SC1 submission waits').toBeVisible();
      await expect(panel.getByRole('button', { name: 'Submit final assessment' }), 'SC1 no Submit').toHaveCount(0);
      await expect(panel.getByRole('button', { name: 'Mark reviewed', exact: true }), 'SC1 Mark reviewed is offered again').toBeVisible();
      await expectAccessible(bob, 'SC1 the withdrawn review');
      await expect((await openEditorRiskCard(bob, arranged.assessmentId, first)).getByText('Changed since review', { exact: true }), 'SC1 the risk card is marked').toBeVisible();

      const submitted = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${apiOf(arranged)}/acceptance_rounds`, body: {} });
      expect([submitted.status, submitted.reason], 'SC1 the API refuses the submission').toEqual([409, 'SUBMISSION_NOT_READY']);
    });
  } finally {
    await closeActors([jane, bob]);
  }
});

test('SC2 a Critical risk waits for Sam Analyst’s peer approval, refused to the assignee, the Requestor and a risk owner', async ({ browser, request }) => {
  test.setTimeout(780_000);
  await expectStrapiHealthy(request);
  const jane = await signedIn(await newActorPage(browser, desktop), 'Requestor');
  const bob = await signedIn(await newActorPage(browser, desktop), 'Security Analyst');
  const sam = await signedIn(await newActorPage(browser, desktop), 'Second Security Analyst');
  try {
    const arranged = await arrangeCompleted(jane, bob, 'SC2 peer approval', desktop);
    const [critical] = arranged.risks;
    await rateForApproval(bob, arranged, critical, { rating: 'Critical', owner: { term: 'Ri', name: 'Riley Chen' }, recommend: 'Accept', label: 'SC2' });
    await markReviewed(bob, arranged, 'SC2');
    const panel = reviewPanel(bob);
    await expect(panel.getByText(`A second Security Analyst approves this review because 1 risk is Critical: ${critical.number}.`, { exact: true }), 'SC2 why approval is needed').toBeVisible();
    await expect(panel.getByRole('button', { name: 'Submit final assessment' }), 'SC2 no Submit before the approval').toHaveCount(0);

    await test.step('the assignee, the Requestor and a risk owner cannot approve', async () => {
      await expect(bob.getByRole('region', { name: 'Peer approval requested' }), 'SC2 Bob has no Peer approval section').toHaveCount(0);
      await expect(bob.getByRole('button', { name: `Approve ${arranged.assessmentNumber}` }), 'SC2 Bob has no Approve').toHaveCount(0);
      const body = { reviewedAt: new Date().toISOString() };
      const bobs = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${apiOf(arranged)}/peer_approval`, body });
      expect([bobs.status, bobs.reason], 'SC2 the assignee is refused NOT_PEER_APPROVER').toEqual([403, 'NOT_PEER_APPROVER']);
      for (const identity of ['Jane', 'Riley'] as const) {
        const refused = await strapiRequest(request, { identity, method: 'POST', path: `${apiOf(arranged)}/peer_approval`, body });
        expect(refused.status, `SC2 ${identity} is refused`).toBe(403);
      }
    });

    let section: Locator = sam.getByRole('region', { name: 'Peer approval requested', exact: true });
    await test.step('Bob asks Sam Analyst, who reads the ask and may approve', async () => {
      await askSam(bob, 'SC2');
      section = await samOpensTheAsk(sam, arranged, 'SC2');
      await expect(section.getByRole('button', { name: `Approve ${arranged.assessmentNumber}`, exact: true }), 'SC2 Sam, the named colleague, is offered Approve').toBeVisible();
    });

    // Code review TE-01: with Sam named, only Sam may approve; the comparison with the named colleague is what refuses Bob.
    await test.step('after the ask, the assignee, the Requestor and a risk owner still cannot approve', async () => {
      await bob.goto(editorOf(arranged));
      await expect(reviewPanel(bob).getByText('Awaiting peer approval', { exact: true }), 'SC2 the ask stands').toBeVisible();
      await expect(bob.getByRole('region', { name: 'Peer approval requested' }), 'SC2 Bob has no Peer approval section after the ask').toHaveCount(0);
      await expect(bob.getByRole('button', { name: `Approve ${arranged.assessmentNumber}` }), 'SC2 Bob has no Approve after the ask').toHaveCount(0);
      const body = { reviewedAt: await currentReviewedAt(request, arranged) };
      const bobs = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${apiOf(arranged)}/peer_approval`, body });
      expect([bobs.status, bobs.reason], 'SC2 the assignee is refused NOT_PEER_APPROVER with the current review named').toEqual([403, 'NOT_PEER_APPROVER']);
      for (const identity of ['Jane', 'Riley'] as const) {
        const refused = await strapiRequest(request, { identity, method: 'POST', path: `${apiOf(arranged)}/peer_approval`, body });
        expect(refused.status, `SC2 ${identity} is refused after the ask`).toBe(403);
      }
    });

    // Code review TE-02 (17.1-UI-SPEC §3, §14): the named colleague who becomes the assignee reads why they can't approve.
    await test.step('Sam takes the request, and the Peer approval section says why Sam can’t approve', async () => {
      await assignToMe(sam, arranged, 'Sam Analyst', 'SC2 Sam takes the request');
      await sam.goto(editorOf(arranged));
      await expect(section, 'SC2 the named colleague still reads the Peer approval section').toBeVisible();
      await expect(section.getByText('You can’t approve this assessment because you are assigned to it.', { exact: true }), 'SC2 the not-eligible line names why').toBeVisible();
      await expect(section.getByRole('button', { name: `Approve ${arranged.assessmentNumber}` }), 'SC2 no Approve for an ineligible colleague').toHaveCount(0);
      await expectAccessible(sam, 'SC2 the not-eligible Peer approval section');
      const refused = await strapiRequest(request, { identity: 'Sam', method: 'POST', path: `${apiOf(arranged)}/peer_approval`, body: { reviewedAt: await currentReviewedAt(request, arranged) } });
      expect([refused.status, refused.reason], 'SC2 the API refuses the assigned colleague PEER_APPROVER_NOT_ELIGIBLE').toEqual([409, 'PEER_APPROVER_NOT_ELIGIBLE']);
    });

    await test.step('Bob takes the request back, and Sam approves through the confirmation', async () => {
      await assignToMe(bob, arranged, 'Bob Doe', 'SC2 Bob takes the request back');
      await bob.goto(editorOf(arranged));
      await expect(reviewPanel(bob).getByText('Awaiting peer approval', { exact: true }), 'SC2 the ask stands for Bob’s review again').toBeVisible();
      // Sam's page still shows the not-eligible read; a fragment-only goto would not load it afresh.
      await sam.goto(editorOf(arranged));
      await sam.reload();
      await expect(section.getByText('Bob Doe asked you to approve this assessment as the second Security Analyst.', { exact: true }), 'SC2 the ask reads as Bob’s again').toBeVisible();
      await samApproves(bob, sam, arranged, section, 'SC2');
      await expect(reviewPanel(bob).getByRole('button', { name: 'Submit final assessment', exact: true }), 'SC2 Submit once approved').toBeVisible();
      await expectAccessible(bob, 'SC2 the peer-approved review');
    });
  } finally {
    await closeActors([jane, bob, sam]);
  }
});

test('SC3 a recall with a reason, an edit, and round 2 where one decision stands and one is voided', async ({ browser, request }) => {
  test.setTimeout(720_000);
  await expectStrapiHealthy(request);
  const jane = await signedIn(await newActorPage(browser, desktop), 'Requestor');
  const bob = await signedIn(await newActorPage(browser, desktop), 'Security Analyst');
  const reason = 'Executive approver is on leave until March';
  try {
    const arranged = await arrangeCompleted(jane, bob, 'SC3 recall and round 2', desktop);
    const [changed, standing] = arranged.risks;
    await markReviewedAndSubmit(bob, arranged);
    await decideEveryRisk(jane, arranged);

    await test.step('Bob recalls round 1 with a reason, and Jane reads it', async () => {
      await bob.goto(editorOf(arranged));
      const round = bob.getByRole('region', { name: 'Acceptance round 1 is open', exact: true });
      const dialog = bob.getByRole('dialog', { name: 'Recall acceptance round 1?', exact: true });
      await openWith(round.getByRole('button', { name: 'Recall round 1', exact: true }), dialog, 'SC3 the recall confirmation');
      await dialog.getByRole('button', { name: 'Recall round 1', exact: true }).click();
      await expect(dialog.getByText('Give a reason for recalling the round.', { exact: true }), 'SC3 a reason is required').toBeVisible();
      await dialog.getByRole('textbox', { name: 'Reason (participants will see this)', exact: true }).fill(reason);
      await dialog.getByRole('button', { name: 'Recall round 1', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(keptToastWith(bob, 'Acceptance round 1 recalled. You can edit the assessment again.'), 'SC3 the round is recalled').toBeVisible();
      const panel = reviewPanel(bob);
      await expect(panel.getByText('Review needed again', { exact: true }), 'SC3 the review no longer counts').toBeVisible();
      await expect(panel.getByText('Reviewed before acceptance round 1 was recalled.', { exact: true })).toBeVisible();

      await openNotification(jane, `A Security Analyst recalled acceptance round 1: ${arranged.record}`, new RegExp(`${escapeRegExp(participantPath(arranged.assessmentId))}$`), 'SC3 (recalled)');
      await expect(jane.getByRole('heading', { level: 2, name: 'Acceptance round 1 recalled', exact: true })).toBeVisible();
      await expect(jane.getByText(`Recalled: “${reason}”`, { exact: true }), 'SC3 Jane reads the reason').toBeVisible();
      await expect(jane.getByText('The Security Analyst recalled acceptance round 1 to change the assessment. You’ll be told when there’s more to do.', { exact: true })).toBeVisible();
    });

    await test.step('Bob edits one decided risk: it will be decided again, the other stands', async () => {
      await bob.goto(editorOf(arranged));
      const form = riskForm(await openEditorRiskCard(bob, arranged.assessmentId, changed));
      await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill('Retain it until March, when the executive approver is back.');
      await saveRiskForm(bob, form, 'SC3 the edit between rounds');
      await bob.reload();
      const card = await openEditorRiskCard(bob, arranged.assessmentId, changed);
      await expect(card.getByText('Will be decided again', { exact: true }), 'SC3 the changed risk will be decided again').toBeVisible();
      await expect(card.getByText('Changed since Jane Doe decided in round 1: they will decide again.', { exact: true })).toBeVisible();
      await expect((await openEditorRiskCard(bob, arranged.assessmentId, standing)).getByText('Jane Doe’s decision from round 1 stands if you submit again.', { exact: true }), 'SC3 the other decision stands').toBeVisible();
    });

    await test.step('Bob reviews afresh and submits round 2, which voids one decision and keeps the rest', async () => {
      await markReviewed(bob, arranged, 'SC3');
      const stands = arranged.risks.length - 1;
      await submitRound(bob, arranged, 2, [`Jane Doe · Risk owner of ${arranged.risks.length} risks`], 'SC3', [
        new RegExp(`^1 earlier decision is voided because its risk changed: ${escapeRegExp(changed.number)}\\. Jane Doe will decide again\\.$`),
        new RegExp(`^${stands} ${stands === 1 ? 'decision stands' : 'decisions stand'}\\.$`),
      ]);
    });

    await test.step('Jane is told to decide one risk again, and decides it', async () => {
      await openNotification(jane, `A change in round 2 means you need to decide 1 risk again: ${arranged.record}`, new RegExp(`${escapeRegExp(participantPath(arranged.assessmentId))}(#your-decisions)?$`), 'SC3 (voided)');
      const area = participantRiskCard(jane, changed.number).getByRole('region', { name: 'Your decision', exact: true });
      await expect(area.getByText('Your decision from round 1 no longer stands because this risk changed. Decide again.', { exact: true }), 'SC3 the voided line').toBeVisible();
      await expect(participantRiskCard(jane, standing.number).getByRole('button', { name: `Revise decision on ${standing.number}`, exact: true }), 'SC3 the standing decision can be revised').toBeVisible();
      await area.getByRole('textbox', { name: 'Why you accept this risk' }).fill('Still within appetite with the controls in place until March.');
      await area.getByRole('button', { name: `Prepare decision on ${changed.number}`, exact: true }).click();
      await expect(area.getByText('Ready to record: Accept', { exact: true })).toBeVisible();
      await recordPrepared(jane, arranged, [{ heading: `${changed.number} · Accept`, lines: ['Authority: Risk owner', 'Retained without further treatment.'] }], 'SC3 round 2');
      await expectAccessible(jane, 'SC3 the participant page in round 2');
    });

    await test.step('Bob releases and closes, so nothing waits on anyone', async () => {
      await releaseAndCloseAssessment(bob, arranged);
    });
  } finally {
    await closeActors([jane, bob]);
  }
});

test('SC5 a request released before this flow still reads Released, its response and acceptance steps Not used', async ({ browser, request }) => {
  test.setTimeout(180_000);
  await expectStrapiHealthy(request);
  const jane = await signedIn(await newActorPage(browser, desktop), 'Requestor');
  try {
    await jane.goto('/app/requests?q=RAR-E2E-NAV-OWNER-001');
    await jane.getByRole('main').getByRole('link', { name: 'Enterprise password manager rollout', exact: true }).filter({ visible: true }).first().click();
    await expect(jane.getByRole('heading', { level: 1, name: 'Enterprise password manager rollout', exact: true })).toBeVisible();
    await expect(jane.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Released$/ }).first(), 'SC5 the legacy request reads Released').toBeVisible();
    const steps = jane.getByRole('list', { name: 'Assessment request lifecycle' });
    for (const step of ['Released for response', 'Awaiting acceptance']) {
      const item = steps.getByRole('listitem').filter({ hasText: step });
      await expect(item, `SC5 ${step} is a step`).toHaveCount(1);
      await expect(item.getByTestId('lifecycle-step-state'), `SC5 ${step} reads Not used`).toHaveText('Not used');
    }
    await expect(steps.getByTestId('lifecycle-step-state').filter({ hasText: /^Not used$/ }), 'SC5 exactly two steps read Not used').toHaveCount(2);
    await expectAccessible(jane, 'SC5 the legacy released request');
  } finally {
    await closeActors([jane]);
  }
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
  test(`the High and Critical decisions at ${viewport.width} @journey`, async ({ browser, request }) => {
    test.setTimeout(900_000);
    await expectStrapiHealthy(request);
    const jane = await signedIn(await newActorPage(browser, viewport), 'Requestor');
    const bob = await signedIn(await newActorPage(browser, viewport), 'Security Analyst');
    const sam = await signedIn(await newActorPage(browser, viewport), 'Second Security Analyst');
    const riley = await signedIn(await newActorPage(browser, viewport), 'Payroll Manager');
    const morgan = await signedIn(await newActorPage(browser, viewport), 'Chief Operating Officer');
    const label = `SC4 at ${viewport.width}`;
    const phone = viewport.width < 768;
    try {
      const arranged = await arrangeCompleted(jane, bob, 'SC4 High and Critical', viewport);
      const suggested: EditorRisk[] = [];
      for (const risk of arranged.risks) {
        // 18-16 (D-06): each risk's suggestions are read in its sheet once its form has rendered.
        const card = await openEditorRiskCard(bob, arranged.assessmentId, risk);
        await expect(card.getByRole('textbox', { name: 'Risk statement' }), `${label}: ${risk.number}'s form is in the sheet`).toBeVisible();
        if (await card.getByRole('button', { name: /^Add as planned control: / }).count() > 0) suggested.push(risk);
      }
      expect(suggested.length, `${label}: a risk suggests a control to plan`).toBeGreaterThan(0);
      const high = suggested[0];
      const critical = arranged.risks.find((risk) => risk.id !== high.id)!;
      const janes = arranged.risks.filter((risk) => risk.id !== high.id && risk.id !== critical.id);
      let plannedControl = '';

      await test.step('Bob rates one risk High with a planned control and one Critical, Riley their owner and Morgan their approver', async () => {
        await rateForApproval(bob, arranged, high, { rating: 'High', owner: { term: 'Ri', name: 'Riley Chen' }, recommend: 'Treat', label });
        const add = editorRiskCard(bob, high.id).getByRole('button', { name: /^Add as planned control: / }).first();
        plannedControl = String(await add.getAttribute('aria-label')).replace(/^Add as planned control: /, '');
        await add.click();
        await expect(keptToastWith(bob, `${plannedControl} added as a planned control on ${high.number}.`), `${label}: the planned control`).toBeVisible();
        await rateForApproval(bob, arranged, critical, { rating: 'Critical', owner: { term: 'Ri', name: 'Riley Chen' }, recommend: 'Accept', label });
      });

      await test.step('Bob marks it reviewed, Sam approves, and Bob submits the final assessment', async () => {
        await markReviewed(bob, arranged, label);
        await askAndApprove(bob, sam, arranged, label);
        await submitRound(bob, arranged, 1, [
          ...(janes.length > 0 ? [`Jane Doe · Risk owner of ${janes.length} ${janes.length === 1 ? 'risk' : 'risks'}`] : []),
          'Riley Chen · Risk owner of 2 risks',
          'Morgan Lee · Executive approver of 2 risks',
        ], label);
      });

      await test.step('Riley treats the High risk (no Accept with the planned control) and proposes on the Critical risk', async () => {
        await riley.goto(`${participantPath(arranged.assessmentId)}#your-decisions`);
        await expect(riley.getByRole('heading', { level: 2, name: 'Acceptance round 1: your decisions', exact: true })).toBeVisible();
        const treat = await decisionArea(riley, high.number, 'Decide', `${label} High`);
        await expect(treat.area.getByText(/^You decide this High risk\. Then Morgan Lee, the executive approver, approves your decision\. Review within \d+ months?\.$/), `${label}: the High authority line`).toBeVisible();
        await expect(treat.area.getByRole('radio', { name: 'Accept', exact: true }), `${label}: Accept is not offered with a planned control`).toHaveCount(0);
        await expect(treat.area.getByText(/^Accept isn’t available: .+ is planned for this risk and counts in its residual rating, so it must be carried out\. Treat it\.$/)).toBeVisible();
        await treat.area.getByRole('textbox', { name: 'Treatment plan' }).fill('Implement the planned control before the next pay run.');
        await expect(treat.area.getByText('Selected treatment owner: Riley Chen', { exact: true }), `${label}: the risk owner is the pre-selected treatment owner`).toBeVisible();
        await treat.area.getByLabel('Resolve by').fill(isoDateFromToday(90));
        await treat.area.getByRole('button', { name: `Prepare decision on ${high.number}`, exact: true }).click();
        await expect(treat.area.getByText(/^Ready to record: Treat · Resolve by /)).toBeVisible();
        if (phone) await expectAccessible(riley, `${label}: the decision sheet at 375`);
        await treat.done();

        const propose = await decisionArea(riley, critical.number, 'Propose on', `${label} Critical`);
        await expect(propose.area.getByText(/^You propose a decision on this Critical risk\. Morgan Lee, the executive approver, then decides it as a time-limited exception, reviewed within \d+ months?\.$/), `${label}: the Critical authority line`).toBeVisible();
        await expect(propose.area.getByRole('radiogroup', { name: 'Proposal', exact: true }), `${label}: the owner proposes`).toBeVisible();
        await propose.area.getByRole('textbox', { name: 'Why treatment isn’t practicable' }).fill('The payroll platform is replaced in March; treating it now would be wasted.');
        await propose.area.getByRole('button', { name: `Prepare proposal on ${critical.number}`, exact: true }).click();
        await expect(propose.area.getByText('Ready to record: Accept', { exact: true })).toBeVisible();
        await propose.done();

        await recordPrepared(riley, arranged, [
          { heading: `${high.number} · Treat`, lines: ['Authority: Risk owner, approved by the executive approver', 'Morgan Lee approves it next.'] },
          { heading: `${critical.number} · Accept`, lines: ['Authority: Executive approver, as a time-limited exception', 'Morgan Lee decides it next.'] },
        ], `${label} Riley`);
      });

      // Code review TE-07 and TE-10 (SC5, SC6): release waits while the High decision is unapproved and Jane's are undecided.
      await test.step('while decisions wait, release and close is refused in the UI and the API', async () => {
        await bob.goto(editorOf(arranged));
        const round = bob.getByRole('region', { name: 'Acceptance round 1 is open', exact: true });
        await expect(round, `${label}: the round panel`).toBeVisible();
        await expect(round.getByRole('button', { name: 'Release and close' }), `${label}: no Release and close while decisions wait`).toHaveCount(0);
        const detail = await strapiRequest(request, { identity: 'Bob', method: 'GET', path: apiOf(arranged) });
        const summary = (detail.json as { data?: { acceptanceRound?: { current?: { number?: unknown } | null; lastDecisionId?: unknown } } } | null)?.data?.acceptanceRound;
        expect([detail.status, summary?.current?.number, typeof summary?.lastDecisionId], `${label}: the served round and its newest decision`).toEqual([200, 1, 'string']);
        const body = { roundNumber: 1, lastDecisionId: summary?.lastDecisionId };
        const released = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${apiOf(arranged)}/release`, body });
        expect([released.status, released.reason], `${label}: the API refuses Bob RELEASE_NOT_READY with the served tokens`).toEqual([409, 'RELEASE_NOT_READY']);
        const morgans = await strapiRequest(request, { identity: 'Morgan', method: 'POST', path: `${apiOf(arranged)}/release`, body });
        expect(morgans.status, `${label}: the executive approver may not release`).toBe(403);
      });

      await test.step('Morgan approves the High decision and decides the Critical risk as a time-limited exception', async () => {
        await openNotification(morgan, `Riley Chen recorded a decision for your approval: ${arranged.record}`, new RegExp(`${escapeRegExp(participantPath(arranged.assessmentId))}(#your-decisions)?$`), `${label} (Morgan is asked)`);
        await expect(morgan.getByText('Acceptance round 1 is open. 2 risks need you as executive approver.', { exact: true })).toBeVisible();
        await expect(participantRiskCard(morgan, high.number).getByText('Executive approver: you', { exact: true })).toBeVisible();
        const approve = await decisionArea(morgan, high.number, 'Approve on', `${label} approval`);
        await expect(approve.area.getByText('Riley Chen decided this High risk. As executive approver, you approve their decision.', { exact: true })).toBeVisible();
        await approve.area.getByRole('checkbox', { name: 'Approve Riley Chen’s decision', exact: true }).check();
        await approve.done();

        const exception = await decisionArea(morgan, critical.number, 'Decide', `${label} exception`);
        await expect(exception.area.getByText(/^You decide this Critical risk as executive approver\. It’s recorded as a time-limited exception, reviewed within \d+ months?\.$/)).toBeVisible();
        await exception.area.getByRole('textbox', { name: 'Why the organisation runs this risk as an exception' }).fill('The platform is replaced in March; the Chief Operating Officer accepts it until then.');
        await exception.area.getByRole('button', { name: `Prepare exception decision on ${critical.number}`, exact: true }).click();
        await expect(exception.area.getByText('Ready to record: Accept', { exact: true })).toBeVisible();
        await exception.done();

        await recordPrepared(morgan, arranged, [
          { heading: `${high.number} · Approve Riley Chen’s decision`, lines: ['Authority: Risk owner, approved by the executive approver', /^Review by \d{1,2} \S+ \d{4}$/] },
          { heading: `${critical.number} · Accept`, lines: [/^Recorded as a time-limited exception, reviewed by \d{1,2} \S+ \d{4}\.$/, 'Retained without further treatment.'] },
        ], `${label} Morgan`);
      });

      await test.step('Jane decides her risks, Bob releases and closes, and the record shows the approval and the exception', async () => {
        if (janes.length > 0) await decideEveryRisk(jane, arranged);
        await releaseAndCloseAssessment(bob, arranged);
        await jane.goto(participantPath(arranged.assessmentId));
        const highDecision = participantRiskCard(jane, high.number).getByRole('region', { name: 'Decision', exact: true });
        await expect(highDecision.locator('dt:text-is("Decided by") + dd')).toHaveText('Riley Chen · Risk owner');
        await expect(highDecision.locator('dt:text-is("Approved by") + dd')).toHaveText(/^Morgan Lee · Executive approver · /);
        const criticalDecision = participantRiskCard(jane, critical.number).getByRole('region', { name: 'Decision', exact: true });
        await expect(criticalDecision.getByText('Time-limited exception', { exact: true }), `${label}: the Critical decision is a time-limited exception`).toBeVisible();
        await expect(criticalDecision.getByText(/^Exception review by \d{1,2} \S+ \d{4}$/)).toBeVisible();
        await expect(criticalDecision.locator('dt:text-is("Decided by") + dd')).toHaveText('Morgan Lee · Executive approver');
        await expectAccessible(jane, `${label}: the released record`);
      });
    } finally {
      await closeActors([jane, bob, sam, riley, morgan]);
    }
  });
}
