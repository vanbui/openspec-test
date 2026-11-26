import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { strapiHealthUrl } from './harness-urls';
import {
  acceptanceRecordsOf,
  completeRiskForRelease,
  confirmRemainingToastText,
  decideEveryRisk,
  expectDecisionRecorded,
  markReviewedAndSubmit,
  openRiskSheet,
  openWith,
  pickUpForSubmission,
  releaseAndCloseAssessment,
  riskNumbersOf,
  riskRowsOf,
  risksPathOf,
} from './helpers/assessment-release';
import { signInAs, type SignInRole } from './helpers/navigation';
import { submitRequestFromItsPage } from './helpers/requests';
import { strapiRequest } from './helpers/strapi-api';

/*
 * Phase 16 end to end (D-50; 16-UI-SPEC §16 E1): risk curation and targeted AI re-runs on records this spec creates. A
 * UAT-A-like Project request for a payroll SaaS, whose answers describe unsigned payment files reconciled by hand,
 * partial segregation of duties and an untested pay-run fallback, goes through questionnaire generation, the
 * Requestor's answers and the deterministic draft. The journey then withdraws, reinstates and withdraws a Risk, asks the
 * AI for more risks and to rewrite one, decides every proposal, has the risk owner decide each risk and releases and
 * closes it (Phase 17.1, D-69), and proves what stays and what is refused.
 * Each project (1440 and 375) creates its own records. The deterministic providers and the empty classification
 * ceiling run throughout (playwright.config.ts). API refusals are read from Strapi with the development identity, the
 * way the web's own transport sends it.
 */

/* The Risk statement the deterministic provider proposes for payment files (deterministic-risk-proposal-provider.ts). */
const paymentFileStatement = 'Unsigned payment files reconciled by hand could be altered before the pay run without detection';
const withdrawalReason = 'Proposed under the wrong Risk Type';
const reinstatementReason = 'Needed after all while the Risk Type is checked';
const releasedNotice = 'This assessment has been released, so the AI can no longer propose changes and its risks can’t be withdrawn or reinstated.';
const requestingAnalystLine = 'You raised this request, so another Security Analyst asks the AI about this assessment and decides its proposals. You can still edit, withdraw and reinstate its risks.';
const registerNotice = 'Withdrawn risks don’t count in any assessment, figure or export. Only Security Analysts see them.';

const softly = expect.configure({ soft: true });

function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 768;
}

async function expectNoOverflow(page: Page, label: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), { message: label }).toBe(true);
}

/* Zero serious or critical axe violations, and no horizontal page scroll (16-UI-SPEC Accessibility contract). */
async function expectAccessible(page: Page, label: string): Promise<void> {
  // A Show change navigates with router.replace, and Next streams the page metadata after its content, so the document
  // briefly has no title; axe reads document.title, so the scan waits for the title to settle (baseline fix, 2026-10-24).
  await expect(page, `${label} at ${page.viewportSize()?.width}px has its document title`).toHaveTitle(/\| IdamBox CSRM$/);
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
    .map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`);
  expect(serious, `${label} at ${page.viewportSize()?.width}px has no serious axe violation`).toEqual([]);
  await expectNoOverflow(page, `${label} at ${page.viewportSize()?.width}px has no horizontal overflow`);
}

async function switchTo(page: Page, role: SignInRole): Promise<void> {
  await page.context().clearCookies();
  await signInAs(page, role);
}

/* Picks a named record in a request relation search, pressing Enter until the chosen name is listed. */
async function chooseNamed(page: Page, label: string, name: string): Promise<void> {
  const group = page.getByRole('group', { name: label });
  const combobox = group.getByRole('combobox', { name: `Search ${label.toLowerCase()}` });
  await combobox.fill(name);
  const selected = group.getByRole('list', { name: `Selected ${label}` });
  await expect(async () => {
    await combobox.press('Enter');
    await expect(selected.getByText(name)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

type CardFacts = { id: string; number: string; statement: string };

/*
 * 18-16 (D-06; 18-UI-SPEC §6): every per-risk act is reached through the assessment's Risks route and the risk's detail
 * sheet, whose card is the editor's Risk card (18-15). The Overview keeps its assessment-wide sections: the AI proposals
 * section (UI-D15) and Review and submit.
 */

/* The active risks on the assessment's Risks route, in the table's default order. A risk's id is its row's (FE3-12). */
async function risksOf(page: Page, assessmentId: string): Promise<CardFacts[]> {
  return (await riskRowsOf(page, assessmentId)).map(({ id, number }) => ({ id, number, statement: '' }));
}

/* The drafted risks with their statements, each read from its own sheet's card, as the Overview's cards were read. */
async function draftedRisks(page: Page, assessmentId: string): Promise<CardFacts[]> {
  const risks = await risksOf(page, assessmentId);
  for (const risk of risks) {
    await openRiskSheet(page, { assessmentDocumentId: assessmentId, riskNumber: risk.number });
    risk.statement = ((await sheetCard(page, risk.id).locator('[data-slot="card-description"]').first().textContent()) ?? '').trim();
    await closeSheet(page);
  }
  return risks;
}

/* A risk's card inside the open detail sheet: `risk-{documentId}`, unencoded (FE3-12). */
function sheetCard(page: Page, id: string): Locator {
  return page.locator('[data-risk-sheet]').locator(`[data-risk-card][id="risk-${id}"]`);
}

/* The sheet's card while the risk is active (a withdrawn risk's card carries `data-withdrawn`). */
function activeSheetCard(page: Page): Locator {
  return page.locator('[data-risk-sheet] [data-risk-card]:not([data-withdrawn])');
}

/* A risk's row in the Risks route's grid, read through the DOM: an open modal sheet hides the page from the accessibility tree. */
function riskRow(page: Page, id: string): Locator {
  return page.locator(`main [role="grid"] tbody tr[data-row-id="${id}"]`);
}

/* Opens a risk's detail sheet (from the Risks route's row when the page is there, else from its address) and returns its card. */
async function openCard(page: Page, assessmentId: string, risk: CardFacts, withdrawn = false): Promise<Locator> {
  await openRiskSheet(page, { assessmentDocumentId: assessmentId, riskNumber: risk.number, withdrawn });
  const card = sheetCard(page, risk.id);
  await expect(card, `${risk.number}: its card is in the sheet`).toBeVisible();
  return card;
}

/* Closes the detail sheet with its Close button, back to the Risks route's list it opened from. */
async function closeSheet(page: Page): Promise<void> {
  const sheet = page.locator('[data-risk-sheet]');
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).searchParams.get('risk'), { message: 'closing the sheet leaves its address' }).toBeNull();
}

/*
 * A Risk card's action (16-UI-SPEC §6.1, UI-D4): a pill in the card header from 768px; below it, an item of the
 * `Actions for {risk number}` menu.
 */
async function cardAction(page: Page, card: Locator, riskNumber: string, name: string): Promise<void> {
  if (!isPhone(page)) {
    await card.getByRole('button', { name, exact: true }).click();
    return;
  }
  await card.getByRole('button', { name: `Actions for ${riskNumber}`, exact: true }).click();
  const item = page.getByRole('menu', { name: `Actions for ${riskNumber}` }).getByRole('menuitem', { name, exact: true });
  // The menu animates in beside its button; choose once it sits in view, as a person would, so the click never scrolls
  // the page while the menu is still being placed.
  await expect(item).toBeInViewport();
  await item.click();
}

function toast(page: Page, text: string): Locator {
  return page.locator('[data-sonner-toast]:not([data-removed="true"])').filter({ hasText: text });
}

/* The Risks route's `Show` control (X-27; 18-UI-SPEC §1). */
function showControl(page: Page): Locator {
  return page.getByRole('main').getByRole('radiogroup', { name: 'Show' });
}

/**
 * Chooses a Show option on the Risks route and waits for the list it shows. `view` is the `show` value that address
 * carries: `withdrawn` for Withdrawn, null (no `show`) for Active. Each caller names it, so no option's wording decides
 * it (TE-13).
 */
async function chooseShow(page: Page, option: RegExp, view: 'withdrawn' | null): Promise<void> {
  await showControl(page).getByRole('radio', { name: option }).click();
  /*
   * The choice moves the address in place (`?show=withdrawn`, or no `show` for Active), so what follows waits for the
   * address to carry it and reads the list the choice shows, never the one it left (Phase 19.1's full gate).
   */
  await expect.poll(() => new URL(page.url()).searchParams.get('show'), { message: `the Show choice ${option.source} reaches the page address` }).toBe(view);
}

/* Withdraws a risk from its detail sheet (opened first, or the one open on it). */
async function withdraw(page: Page, assessmentId: string, risk: CardFacts, reason: string): Promise<void> {
  const card = await openCard(page, assessmentId, risk);
  await cardAction(page, card, risk.number, `Withdraw risk ${risk.number}`);
  const form = page.getByRole('form', { name: `Withdraw ${risk.number}` });
  await expect(form.getByRole('textbox', { name: 'Reason for withdrawing' })).toBeFocused();
  await form.getByRole('textbox', { name: 'Reason for withdrawing' }).fill(reason);
  await form.getByRole('button', { name: 'Withdraw risk', exact: true }).click();
  await expectDecisionRecorded(page, `${risk.number} withdrawn.`, `Withdrawing ${risk.number}`);
}

/*
 * The `AI proposals` section (16-UI-SPEC §2): the region itself from 768px; below it, the full-screen sheet that the
 * summary card's `Review AI proposals` (or `Suggest more risks`) opens (§2.6).
 */
async function openProposals(page: Page, via: 'Review AI proposals' | 'Suggest more risks' = 'Review AI proposals'): Promise<Locator> {
  if (!isPhone(page)) return page.locator('#ai-proposals');
  const sheet = page.getByRole('dialog', { name: 'AI proposals' });
  if (await sheet.isVisible()) return sheet;
  // The Overview is often just loaded here (18-16: the steps before it are on the Risks route), so a press that lands
  // before the page is interactive is made again, as openWith does for every sheet the journeys open.
  await openWith(page.locator('#ai-proposals').getByRole('button', { name: via, exact: true }), sheet, `the AI proposals sheet, from ${via}`);
  await expect(sheet).toBeVisible();
  return sheet;
}

async function closeProposals(page: Page): Promise<void> {
  if (!isPhone(page)) return;
  const sheet = page.getByRole('dialog', { name: 'AI proposals' });
  if (!(await sheet.isVisible())) return;
  await sheet.getByRole('button', { name: 'Close AI proposals' }).click();
  await expect(sheet).toBeHidden();
}

/*
 * The outstanding requirements of the editor's Review and submit panel (17.1-UI-SPEC §2.1), which replaced v1's Release
 * readiness card (17.1-14): the list named by its count line, `{met} of {total} requirements met`.
 */
async function readinessOutstanding(page: Page): Promise<Locator> {
  return page.getByRole('region', { name: 'Review and submit', exact: true }).getByRole('list', { name: /^\d+ of \d+ requirements met$/ });
}

type Draft = { requestId: string; editorPath: string; assessmentId: string };

/*
 * The UAT-A-like records (12-19's setup, with this phase's payroll answers): the Security Analyst records the systems
 * and the Restricted asset, `requester` raises and submits the request, an analyst generates and releases the
 * questionnaire, the requester answers it, and `drafter` generates the draft.
 */
async function draftUatALike(page: Page, suffix: string, requester: SignInRole, drafter: SignInRole): Promise<Draft> {
  const payroll = `Payroll SaaS ${suffix}`;
  const finance = `General ledger ${suffix}`;
  const asset = `Employee pay details ${suffix}`;
  const title = `Payroll SaaS rollout ${suffix}`;

  await switchTo(page, 'Security Analyst');
  for (const [name, internetFacing] of [[payroll, true], [finance, false]] as const) {
    await page.goto('/app/admin/information-systems/new');
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Description').fill(`${name} for the Phase 16 journey.`);
    if (internetFacing) await page.getByRole('radio', { name: 'Yes, internet-facing' }).check();
    await page.getByRole('button', { name: 'Create Information System' }).click();
    await expect(page.getByText('Information System created.')).toBeVisible();
  }
  await page.goto('/app/admin/information-assets/new');
  await page.getByLabel('Name').fill(asset);
  await page.getByLabel('Description').fill('Personal and bank details used to pay employees.');
  await page.getByLabel('Data classification').selectOption('Restricted');
  await page.getByRole('group', { name: 'Contains personal data' }).getByRole('radio', { name: 'Yes' }).check();
  await page.getByRole('button', { name: 'Create Information Asset' }).click();
  await expect(page.getByText('Information Asset created.')).toBeVisible();

  await switchTo(page, requester);
  await page.goto('/app/requests/new');
  await page.getByRole('textbox', { name: 'Request title' }).fill(title);
  await page.getByRole('textbox', { name: 'Description' }).fill('Move payroll to a SaaS platform. Pay runs are uploaded to the bank as files.');
  await page.getByRole('combobox', { name: 'Assessment type' }).selectOption('Project');
  await page.getByRole('textbox', { name: 'Division' }).fill('Corporate');
  await page.getByRole('textbox', { name: 'Business unit' }).fill('People and Finance');
  await page.getByRole('textbox', { name: 'Business purpose' }).fill('Pay employees accurately and on time.');
  await page.getByRole('combobox', { name: 'Business criticality' }).selectOption('High');
  await page.getByRole('checkbox', { name: 'Third-party involvement' }).check();
  await page.getByRole('textbox', { name: 'Third-party details' }).fill('The SaaS provider runs each pay run.');
  await page.getByRole('textbox', { name: 'Regulatory requirements' }).fill('Privacy Act 1988 and tax file number obligations');
  for (const name of [payroll, finance]) await chooseNamed(page, 'Information systems', name);
  await chooseNamed(page, 'Information assets', asset);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/app\/requests\/(?!new$)[^/]+$/);
  const requestId = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);
  await submitRequestFromItsPage(page);

  await switchTo(page, drafter);
  await page.goto(`/app/review/requests/${encodeURIComponent(requestId)}`);
  await page.getByRole('button', { name: 'Generate questionnaire' }).click();
  const review = page.getByRole('link', { name: 'Review generated questionnaire' });
  await expect(review).toBeVisible({ timeout: 45_000 });
  await review.click();
  await expect(page).toHaveURL(/\/app\/review\/questionnaires\/[^/]+$/);
  const questionnaireId = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);
  const governance = page.getByRole('region', { name: 'Questionnaire governance' });
  await governance.getByRole('button', { name: 'Release questionnaire' }).click();
  const release = page.getByRole('alertdialog', { name: 'Release this questionnaire?' });
  await release.getByRole('button', { name: 'Release questionnaire' }).click();
  await expect(release).toBeHidden();
  await expect(page.getByText('Awaiting questionnaire submission', { exact: true }).first()).toBeVisible();

  await switchTo(page, requester);
  await page.goto(`/app/questionnaires/${encodeURIComponent(questionnaireId)}`);
  await page.getByRole('textbox', { name: /^What security outcomes matter most/ }).fill('Payment files must not be altered before the bank receives them. Today the payment files are unsigned and reconciled by hand.');
  await page.getByRole('group', { name: /^Is the stated business criticality/ }).getByRole('radio', { name: 'High', exact: true }).check();
  await page.getByRole('group', { name: /^Is an external provider involved\?/ }).getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('textbox', { name: /^What does the external provider do\?/ }).fill('The SaaS provider runs each pay run and holds employee bank details.');
  await page.getByRole('textbox', { name: /^How is .* protected\?/ }).fill('Access is limited to the payroll team, with only partial segregation of duties between preparing and releasing a pay run.');
  // The pay-run fallback has never been tested, so recovery is Not sure.
  await page.getByRole('group', { name: /^Has recovery been tested\?/ }).getByRole('radio', { name: 'Not sure', exact: true }).check();
  await page.getByRole('button', { name: 'Submit questionnaire' }).click();
  await page.getByRole('alertdialog', { name: 'Submit this questionnaire?' }).getByRole('button', { name: 'Submit questionnaire' }).click();
  await expect(page.getByText('Questionnaire submitted.')).toBeVisible();

  await switchTo(page, drafter);
  await page.goto(`/app/review/requests/${encodeURIComponent(requestId)}`);
  await page.getByRole('button', { name: 'Generate assessment draft' }).click();
  const open = page.getByRole('link', { name: 'Open assessment draft' });
  await expect(open).toBeVisible({ timeout: 60_000 });
  const editorPath = String(await open.getAttribute('href'));
  return { requestId, editorPath, assessmentId: decodeURIComponent(editorPath.split('/').at(-1)!) };
}

/* What the journey leaves for the negative tests that follow it in the same project. */
const journey: { assessmentId?: string; withdrawn?: CardFacts; active?: CardFacts } = {};

test.describe.serial('risk curation and targeted AI re-runs', () => {
  test('@journey an analyst curates a draft with withdrawal and targeted AI re-runs, then releases it', async ({ page, request }, testInfo) => {
    test.setTimeout(900_000);
    const health = await request.get(strapiHealthUrl);
    if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const suffix = `${Date.now().toString(36)}-${testInfo.project.name}`;

    const draft = await test.step('the UAT-A-like request is drafted by the deterministic provider', () => draftUatALike(page, suffix, 'Requestor', 'Security Analyst'));
    journey.assessmentId = draft.assessmentId;
    const assessmentId = draft.assessmentId;
    await page.goto(draft.editorPath);
    await expect(page.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
    const drafted = await draftedRisks(page, assessmentId);
    expect(drafted.length, 'the draft proposes several risks').toBeGreaterThanOrEqual(3);
    const [rewritten, , target] = drafted as [CardFacts, CardFacts, CardFacts];
    journey.withdrawn = target;
    journey.active = rewritten;

    await test.step('PH16_SC1_WITHDRAW_LEAVES_READINESS', async () => {
      await page.goto(draft.editorPath);
      const requirements = await readinessOutstanding(page);
      await expect(requirements.getByRole('link', { name: new RegExp(`^${target.number}: `) }), 'the drafted risk has its readiness row').toBeVisible();
      await cardAction(page, await openCard(page, assessmentId, target), target.number, `Withdraw risk ${target.number}`);
      const form = page.getByRole('form', { name: `Withdraw ${target.number}` });
      await expect(form.getByRole('textbox', { name: 'Reason for withdrawing' })).toBeFocused();
      await expectAccessible(page, 'the withdraw form');
      await form.getByRole('textbox', { name: 'Reason for withdrawing' }).fill(withdrawalReason);
      await form.getByRole('button', { name: 'Withdraw risk', exact: true }).click();
      await expectDecisionRecorded(page, `${target.number} withdrawn.`, `Withdrawing ${target.number}`);
      await expect(riskRow(page, target.id), 'PH16_SC1_WITHDRAW_LEAVES_READINESS the card leaves Active').toHaveCount(0);
      // The reload: the Risks route's Show counts it out of Active, and the Overview's Review and submit lists no row for it.
      await page.goto(risksPathOf(assessmentId));
      await expect(showControl(page).getByRole('radio', { name: `Active (${drafted.length - 1})` })).toBeChecked();
      await page.goto(draft.editorPath);
      await expect(requirements.getByRole('link', { name: new RegExp(`^${target.number}: `) }), 'PH16_SC1_WITHDRAW_LEAVES_READINESS no readiness row for it').toHaveCount(0);
      softly(await page.getByRole('region', { name: 'Review and submit', exact: true }).textContent(), 'no readiness row names it').not.toContain(target.number);

      await page.goto(risksPathOf(assessmentId));
      await chooseShow(page, /^Withdrawn \(1\)$/, 'withdrawn');
      await expect(page).toHaveURL(/[?&]show=withdrawn/);
      const card = await openCard(page, assessmentId, target, true);
      await expect(card.getByText(`Reason: “${withdrawalReason}”`), 'PH16_SC1_WITHDRAW_LEAVES_READINESS the reason').toBeVisible();
      await expect(card.getByText(/^Withdrawn by Bob Doe · /), 'PH16_SC1_WITHDRAW_LEAVES_READINESS who and when').toBeVisible();
      await expect(card.locator('time')).toHaveCount(1);
      await card.getByRole('button', { name: 'Show details' }).click();
      await expect(card.getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true');
      await expectAccessible(page, 'the Withdrawn list with details shown');
    });

    await test.step('PH16_SC1_HISTORY', async () => {
      const card = sheetCard(page, target.id);
      await card.getByRole('button', { name: `History of ${target.number}` }).click();
      const sheet = page.getByRole('dialog', { name: `History of ${target.number}` });
      await expect(sheet.getByText('Risk withdrawn', { exact: true }).filter({ visible: true }).first(), 'PH16_SC1_HISTORY the withdrawal is listed').toBeVisible();
      await expect(sheet.getByText(`Reason: “${withdrawalReason}”`).filter({ visible: true }).first(), 'PH16_SC1_HISTORY with its reason').toBeVisible();
      await expectAccessible(page, 'the history sheet');
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
    });

    await test.step('PH16_UNDO_AND_REINSTATE', async () => {
      // Reinstate with a reason from the Withdrawn list, then withdraw again from Active and undo it from the toast.
      const card = sheetCard(page, target.id);
      await card.getByRole('button', { name: `Reinstate risk ${target.number}` }).click();
      const reinstate = page.getByRole('form', { name: `Reinstate ${target.number}` });
      await reinstate.getByRole('textbox', { name: 'Reason for reinstating' }).fill(reinstatementReason);
      await reinstate.getByRole('button', { name: 'Reinstate risk', exact: true }).click();
      await expectDecisionRecorded(page, `${target.number} reinstated.`, `Reinstating ${target.number}`);
      await closeSheet(page);
      await chooseShow(page, /^Active \(/, null);
      await openCard(page, assessmentId, target);
      await expect(activeSheetCard(page), 'PH16_UNDO_AND_REINSTATE the reinstated risk is active again').toHaveAttribute('id', `risk-${target.id}`);

      await cardAction(page, sheetCard(page, target.id), target.number, `Withdraw risk ${target.number}`);
      const form = page.getByRole('form', { name: `Withdraw ${target.number}` });
      await form.getByRole('textbox', { name: 'Reason for withdrawing' }).fill('Withdrawn by mistake');
      await form.getByRole('button', { name: 'Withdraw risk', exact: true }).click();
      const withdrawn = toast(page, `${target.number} withdrawn.`);
      await expect(withdrawn).toBeVisible();
      await withdrawn.hover();
      await withdrawn.getByRole('button', { name: 'Undo' }).click();
      await page.mouse.move(0, 0);
      await expectDecisionRecorded(page, `Withdrawal undone. ${target.number} is back in the assessment.`, `Undoing the withdrawal of ${target.number}`);
      await expect(activeSheetCard(page), 'PH16_UNDO_AND_REINSTATE Undo brings the card back').toHaveAttribute('id', `risk-${target.id}`);

      await withdraw(page, assessmentId, target, withdrawalReason);
      await page.goto(risksPathOf(assessmentId));
      await expect(showControl(page).getByRole('radio', { name: 'Withdrawn (1)' }), 'PH16_UNDO_AND_REINSTATE it ends withdrawn').toBeVisible();
    });

    const draftedStatements = new Set(drafted.map((risk) => risk.statement));
    let added: CardFacts | undefined;
    await test.step('PH16_SC2_SUGGEST_PAYMENT_FILE', async () => {
      await page.goto(draft.editorPath);
      let section = await openProposals(page, 'Suggest more risks');
      const instruction = section.locator('#ai-proposals-instruction');
      await instruction.fill('Risks about payment file integrity');
      await section.getByRole('button', { name: 'Suggest more risks', exact: true }).click();
      const proposals = section.locator('li[id^="ai-proposal-"]');
      const payment = proposals.filter({ hasText: paymentFileStatement });
      await expect(payment, 'PH16_SC2_SUGGEST_PAYMENT_FILE the payment-file risk is proposed').toBeVisible({ timeout: 90_000 });
      section = await openProposals(page);
      await expect(section.getByRole('button', { name: '1 left out' }), 'PH16_SC2_SUGGEST_PAYMENT_FILE the restatement is left out').toBeVisible();
      const subjects = await proposals.evaluateAll((items) => items.map((item) => (item.querySelector('p.font-medium')?.textContent ?? '').trim()));
      for (const subject of subjects) softly(draftedStatements.has(subject), `PH16_SC2_SUGGEST_PAYMENT_FILE no proposed card repeats a drafted statement (${subject})`).toBe(false);
      await expectAccessible(page, 'the AI proposals with proposed risks');
      // FE4-13: the deterministic provider's S4 rewords the first drafted risk, which the adapter keeps and flags similar.
      const compare = section.getByRole('button', { name: /^Compare with / }).first();
      await expect(compare, 'PH16_SC2_SUGGEST_PAYMENT_FILE the similar proposal offers Compare').toBeVisible();
      await compare.click();
      await expect(compare).toHaveAttribute('aria-expanded', 'true');
      await expectAccessible(page, 'the AI proposals with a compare open');

      await payment.getByRole('button', { name: `Add to assessment: ${paymentFileStatement}` }).click();
      const addedToast = toast(page, 'added to the assessment. Review its AI-proposed fields.');
      await expect(addedToast).toBeVisible({ timeout: 30_000 });
      const addedNumber = (/^(\S+) added to the assessment/.exec((await addedToast.textContent()) ?? '') ?? [])[1] ?? '';
      expect(addedNumber, 'the toast names the added risk').toMatch(/\S/);
      const openAdded = addedToast.getByRole('button', { name: `Open ${addedNumber}`, exact: true });
      await expect(openAdded, 'PH16_SC2_SUGGEST_PAYMENT_FILE the toast offers Open {risk number}').toBeVisible();
      if (!isPhone(page)) {
        // §5.5, 18-17 (ruling 18): from 768px the section sits in the page; the toast's action opens the new risk's sheet on Risks.
        await addedToast.hover();
        await openAdded.click();
        await page.mouse.move(0, 0);
        await expect(page, 'PH16_SC2_SUGGEST_PAYMENT_FILE Open {risk number} opens the Risks route at its sheet').toHaveURL((url) => url.pathname.endsWith('/risks') && url.searchParams.get('risk') === addedNumber, { timeout: 15_000 });
        await expect(page.locator('[data-risk-card]:not([data-withdrawn])').filter({ hasText: addedNumber }).first(), 'PH16_SC2_SUGGEST_PAYMENT_FILE Open {risk number} lands on the new card in its sheet').toBeInViewport({ timeout: 15_000 });
      }
      await closeProposals(page);
      added = (await risksOf(page, assessmentId)).find((risk) => risk.number === addedNumber);
      expect(added, `PH16_SC2_SUGGEST_PAYMENT_FILE ${addedNumber} is an active risk`).toBeDefined();
      const card = await openCard(page, assessmentId, added!);
      await expect(card.getByText(paymentFileStatement).filter({ visible: true }).first()).toBeVisible();
      const confirm = card.getByRole('button', { name: new RegExp(`^Confirm remaining \\(\\d+\\) on ${addedNumber}$`) });
      const confirmName = String(await confirm.getAttribute('aria-label'));
      await confirm.click();
      await expectDecisionRecorded(page, confirmRemainingToastText(confirmName), confirmName);
      await expect(card.getByRole('button', { name: /^Confirm remaining/ }), 'PH16_SC2_SUGGEST_PAYMENT_FILE its fields are confirmed').toHaveCount(0);
    });

    await test.step('PH16_SC3_REWRITE_DIFF', async () => {
      const card = await openCard(page, assessmentId, rewritten);
      await cardAction(page, card, rewritten.number, `Rewrite this risk: ${rewritten.number}`);
      const form = page.getByRole('dialog', { name: `Rewrite ${rewritten.number}` });
      await expect(form).toBeVisible();
      await form.getByRole('button', { name: 'Rewrite risk' }).click();
      const confirmStatement = card.getByRole('button', { name: `Confirm: Risk statement on ${rewritten.number}` });
      await expect(confirmStatement, 'PH16_SC3_REWRITE_DIFF the comparison shows changes').toBeVisible({ timeout: 90_000 });
      await expectAccessible(page, 'an AI rewrite with open changes');
      await confirmStatement.click();
      await expectDecisionRecorded(page, `Risk statement confirmed on ${rewritten.number}.`, 'Confirming the rewritten statement');
      await card.getByRole('button', { name: `Reject: Risk cause on ${rewritten.number}` }).click();
      await card.getByRole('button', { name: 'Reject proposal' }).click();
      await expectDecisionRecorded(page, 'Risk cause change rejected.', 'Rejecting the rewritten cause');
      const section = card.locator(`[id="risk-${rewritten.id}-rewrite"]`);
      await expect(section.getByText(/^Confirmed/).filter({ visible: true }).first(), 'PH16_SC3_REWRITE_DIFF one change confirmed').toBeVisible();
      await expect(section.getByText(/^Rejected/).filter({ visible: true }).first(), 'PH16_SC3_REWRITE_DIFF one change rejected').toBeVisible();
      await expectAccessible(page, 'an AI rewrite with decided changes');
    });

    await test.step('PH16_READINESS_WAITS_FOR_DECISIONS', async () => {
      await page.goto(draft.editorPath);
      const requirements = await readinessOutstanding(page);
      const decisions = requirements.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Decisions on AI proposals' }) });
      await expect(decisions, 'PH16_READINESS_WAITS_FOR_DECISIONS outstanding').toBeVisible();

      // The rewrite's remaining change, in its sheet, then the suggestion request's remaining proposals on the Overview.
      const card = await openCard(page, assessmentId, rewritten);
      await expect(card.getByRole('region', { name: 'AI rewrite' }), 'the rewrite still has an open change').toBeVisible();
      // FE4-13: both bulk rejections are guaranteed, so each is asserted rather than tried: the rewrite's open change, and
      // the suggestion request's S4 rewording, still open after the payment-file risk was added.
      const rewriteRemaining = card.getByRole('button', { name: /^Reject remaining \(\d+\)/ });
      await expect(rewriteRemaining, 'PH16_READINESS_WAITS_FOR_DECISIONS the rewrite offers Reject remaining').toBeVisible();
      await rewriteRemaining.click();
      /*
       * Each bulk rejection is judged by its own toast, named from its button (`Reject {n} change(s)` reads
       * `{n} change(s) rejected.`): the first one's Undo toast can still be up when the second is recorded, so a bare
       * `rejected.` would match both (the Phase 17 gate's third run).
       */
      const rejectChanges = card.getByRole('button', { name: /^Reject \d+ changes?$/ });
      const changesRejected = `${((await rejectChanges.innerText()).trim()).replace(/^Reject /, '')} rejected.`;
      await rejectChanges.click();
      await expectDecisionRecorded(page, changesRejected, 'Rejecting the rewrite’s remaining changes');
      await page.goto(draft.editorPath);
      const section = await openProposals(page);
      await expect(section).toBeVisible();
      const groupRemaining = section.getByRole('button', { name: /^Reject remaining \(\d+\)/ }).first();
      await expect(groupRemaining, 'PH16_READINESS_WAITS_FOR_DECISIONS the suggestion request offers Reject remaining').toBeVisible();
      await groupRemaining.click();
      const rejectProposals = section.getByRole('button', { name: /^Reject \d+ proposals?$/ });
      const proposalsRejected = `${((await rejectProposals.innerText()).trim()).replace(/^Reject /, '')} rejected.`;
      await rejectProposals.click();
      await expectDecisionRecorded(page, proposalsRejected, 'Rejecting the remaining proposed risks');
      await closeProposals(page);
      await page.reload();
      await expect(requirements, 'the readiness list has rendered').toBeVisible();
      await expect(page.getByRole('link', { name: 'Decisions on AI proposals' }), 'PH16_READINESS_WAITS_FOR_DECISIONS met after Reject remaining').toHaveCount(0);
    });

    await test.step('the analyst completes and confirms, the risk owner decides, and the analyst releases and closes', async () => {
      const numbers = await riskNumbersOf(page, assessmentId);
      expect(numbers, 'every active risk has its form').toHaveLength(drafted.length);
      const count = numbers.length;
      for (let index = 0; index < count; index += 1) await completeRiskForRelease(page, index, 'Accept');
      // The assessment details' remaining AI-proposed fields, confirmed on the Overview, where that section stays (18-16).
      await page.goto(draft.editorPath);
      await expect(page.getByRole('region', { name: 'Review and submit', exact: true }), 'the Overview has rendered').toBeVisible();
      const detailsRemaining = page.getByRole('button', { name: /^Confirm remaining \(\d+\) in the assessment details$/ });
      for (let pass = 0; pass < 12 && await detailsRemaining.count() > 0; pass += 1) {
        const name = String(await detailsRemaining.first().getAttribute('aria-label'));
        await detailsRemaining.first().click();
        await expectDecisionRecorded(page, confirmRemainingToastText(name), name);
        await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
      }
      // Each risk's remaining AI-proposed fields, confirmed in its own sheet.
      for (const riskNumber of numbers) {
        const sheet = await openRiskSheet(page, { assessmentDocumentId: assessmentId, riskNumber });
        // The sheet reads its risk on open; its form, with any Confirm remaining, shows once that read lands.
        await expect(sheet.getByRole('textbox', { name: 'Risk statement' }), `${riskNumber}: its form is in the sheet`).toBeVisible();
        const confirmRemaining = sheet.getByRole('button', { name: /^Confirm remaining \(\d+\)/ });
        for (let pass = 0; pass < 12 && await confirmRemaining.count() > 0; pass += 1) {
          const confirm = confirmRemaining.first();
          const name = String(await confirm.getAttribute('aria-label'));
          await confirm.click();
          await expectDecisionRecorded(page, confirmRemainingToastText(name), name);
          await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
        }
      }
      // Phase 17.1 (D-69): Bob submits the final assessment, Jane, the risk owner, decides each risk, and Bob releases and closes.
      await page.goto(draft.editorPath);
      const records = await acceptanceRecordsOf(page);
      await pickUpForSubmission(page, draft.requestId);
      await markReviewedAndSubmit(page, records);
      await switchTo(page, 'Requestor');
      await decideEveryRisk(page, records);
      await switchTo(page, 'Security Analyst');
      await releaseAndCloseAssessment(page, records);
      await page.goto(draft.editorPath);
    });

    await test.step('PH16_SC4_RELEASED_NO_CONTROLS', async () => {
      await page.reload();
      const main = page.getByRole('main');
      // The released Overview's AI proposals section reads the released line before any control is proved absent.
      await expect(page.getByText(releasedNotice).filter({ visible: true }).first(), 'PH16_SC4_RELEASED_NO_CONTROLS the released line').toBeVisible();
      const releasedNumbers = await riskNumbersOf(page, assessmentId);
      expect(releasedNumbers, 'every active risk is shown after release').toHaveLength(drafted.length);
      const sheet = await openRiskSheet(page, { assessmentDocumentId: assessmentId, riskNumber: rewritten.number });
      await expect(sheetCard(page, rewritten.id).getByRole('button', { name: `History of ${rewritten.number}` })).toBeVisible();
      // Read in the risk's sheet, where its card is, and on the Overview, where the AI proposals section is.
      for (const [where, scope] of [['the released sheet', sheet], ['the released Overview', main]] as const) {
        if (where === 'the released Overview') await page.goto(draft.editorPath);
        for (const name of [/^Withdraw risk/, /^Reinstate risk/, /^Rewrite this risk/, /^Suggest more risks$/, /^Actions for /, /^Confirm: /, /^Discard new risk$/]) {
          await softly(scope.getByRole('button', { name }), `PH16_SC4_RELEASED_NO_CONTROLS no ${name} in ${where}`).toHaveCount(0);
        }
      }
      await page.goto(risksPathOf(assessmentId));
      await chooseShow(page, /^Withdrawn \(1\)$/, 'withdrawn');
      const withdrawnCard = await openCard(page, assessmentId, target, true);
      await expect(withdrawnCard.getByRole('button', { name: `History of ${target.number}` }), 'history stays after release').toBeVisible();
      await expectAccessible(page, 'the released Risks route under Withdrawn');

      const refusals = [
        ['withdraw', await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `/v1/risk_assessments/${draft.assessmentId}/risk_withdrawals`, body: { riskIds: [rewritten.id], reason: 'After release' } })],
        ['reinstate', await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `/v1/risk_assessments/${draft.assessmentId}/risk_reinstatements`, body: { riskIds: [target.id], reason: 'After release' } })],
        ['suggest', await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `/v1/risk_assessments/${draft.assessmentId}/risk_suggestions`, body: {} })],
        ['rewrite', await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `/v1/risks/${rewritten.id}/rewrite`, body: {} })],
      ] as const;
      for (const [act, response] of refusals) {
        softly({ status: response.status, reason: response.reason }, `PH16_SC4_RELEASED_NO_CONTROLS the API refuses ${act} after release`).toEqual({ status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' });
      }
    });

    await test.step('PH16_REQUESTOR_EXCLUDES_WITHDRAWN', async () => {
      await switchTo(page, 'Requestor');
      await page.goto(`/app/assessments/${encodeURIComponent(draft.assessmentId)}`);
      const main = page.getByRole('main');
      for (const risk of drafted.filter((item) => item.id !== target.id)) {
        await softly(main.getByText(risk.number, { exact: true }).filter({ visible: true }).first(), `PH16_REQUESTOR_EXCLUDES_WITHDRAWN lists ${risk.number}`).toBeVisible();
      }
      await softly(main.getByText(added!.number, { exact: true }).filter({ visible: true }).first(), 'PH16_REQUESTOR_EXCLUDES_WITHDRAWN lists the added risk').toBeVisible();
      const text = await main.innerText();
      expect(text, 'PH16_REQUESTOR_EXCLUDES_WITHDRAWN no withdrawn risk number').not.toContain(target.number);
      expect(text, 'PH16_REQUESTOR_EXCLUDES_WITHDRAWN no withdrawn statement').not.toContain(target.statement);
      expect(text, 'PH16_REQUESTOR_EXCLUDES_WITHDRAWN no withdrawal reason').not.toContain(withdrawalReason);
      expect(text, 'PH16_REQUESTOR_EXCLUDES_WITHDRAWN no hint of a withdrawal').not.toMatch(/withdrawn/i);
      await expectAccessible(page, 'the Requestor’s released view');
    });

    await test.step('PH16_REGISTER_WITHDRAWN_FILTER', async () => {
      await switchTo(page, 'Security Analyst');
      await page.goto('/app/risks');
      if (isPhone(page)) {
        await page.getByRole('button', { name: /^Filters \(\d+\)$/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Risk register filters' });
        const state = sheet.getByRole('combobox', { name: 'Risk state' });
        await expect(state.locator('option:checked')).toHaveText('Open and closed');
        await state.selectOption('withdrawn');
        await page.keyboard.press('Escape');
      } else {
        await page.getByRole('button', { name: 'More filters' }).click();
        const state = page.getByRole('dialog', { name: 'More filters' }).getByRole('combobox', { name: 'Risk state' });
        await expect(state.locator('option:checked')).toHaveText('Open and closed');
        await state.selectOption('withdrawn');
        await page.keyboard.press('Escape');
      }
      await expect(page).toHaveURL(/[?&]state=withdrawn/);
      await expect(page.getByText('Risk state: Withdrawn', { exact: true }).filter({ visible: true }).first(), 'PH16_REGISTER_WITHDRAWN_FILTER the chip').toBeVisible();
      await expect(page.getByText(registerNotice), 'PH16_REGISTER_WITHDRAWN_FILTER the notice').toBeVisible();
      const surface = isPhone(page) ? page.locator('[data-slot="data-table-mobile"]') : page.getByRole('table', { name: 'Risk Register results' });
      const link = surface.getByRole('link', { name: target.number, exact: true });
      await expect(link, 'PH16_REGISTER_WITHDRAWN_FILTER lists the withdrawn risk').toBeVisible();
      await expectAccessible(page, 'the register under Risk state: Withdrawn');
      await link.click();

      await expect(page.getByRole('heading', { level: 1, name: target.number })).toBeVisible();
      const notice = page.getByRole('alert').filter({ hasText: 'Withdrawn risk - read only' });
      await expect(notice, 'PH16_REGISTER_WITHDRAWN_FILTER the read-only notice').toContainText(`Bob Doe withdrew this risk on`);
      await expect(notice).toContainText(`“${withdrawalReason}”`);
      const open = notice.getByRole('link', { name: /^Open / });
      await expect(open, 'PH16_REGISTER_WITHDRAWN_FILTER Open {assessment number}').toHaveAttribute('href', `/app/review/assessments/${draft.assessmentId}/risks?show=withdrawn&risk=${encodeURIComponent(target.number)}`);
      await expect(page.getByRole('button', { name: 'Show history' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Edit risk' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /mitigation control/i })).toHaveCount(0);
      await expectAccessible(page, 'the register’s withdrawn detail');
    });
  });

  /*
   * T-16-40: another Requestor learns nothing of the assessment. The page is the in-shell not-found state, and Strapi
   * answers its risk list and the withdrawn risk's control implementations with the same 404 a missing record gets.
   */
  test('PH16_NEG_UNRELATED_REQUESTOR @journey: an unrelated Requestor is refused the assessment and its withdrawn risk', async ({ page, request }) => {
    test.setTimeout(180_000);
    const { assessmentId, withdrawn } = journey;
    // FE4-13: a security negative fails, never skips, when the journey did not leave it its assessment and withdrawn risk.
    expect(assessmentId, 'PH16_NEG_UNRELATED_REQUESTOR needs the journey’s released assessment').toBeTruthy();
    expect(withdrawn, 'PH16_NEG_UNRELATED_REQUESTOR needs the journey’s withdrawn risk').toBeTruthy();
    await switchTo(page, 'Secondary Requestor');
    await page.goto(`/app/assessments/${encodeURIComponent(assessmentId!)}`);
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Page not found', exact: true }), 'PH16_NEG_UNRELATED_REQUESTOR the not-found page').toBeVisible();
    expect(await page.content()).not.toContain(withdrawn!.number);
    await expectAccessible(page, 'the unrelated Requestor’s not-found page');

    const risks = await strapiRequest(request, { identity: 'Maya', method: 'GET', path: `/v1/risk_assessments/${assessmentId}/risks` });
    const missingRisks = await strapiRequest(request, { identity: 'Maya', method: 'GET', path: '/v1/risk_assessments/csrm-no-such-assessment/risks' });
    const controls = await strapiRequest(request, { identity: 'Maya', method: 'GET', path: `/v1/risks/${withdrawn!.id}/control_implementations` });
    const missingControls = await strapiRequest(request, { identity: 'Maya', method: 'GET', path: '/v1/risks/csrm-no-such-risk/control_implementations' });
    expect(risks.status, 'PH16_NEG_UNRELATED_REQUESTOR the risk list is 404').toBe(404);
    expect(controls.status, 'PH16_NEG_UNRELATED_REQUESTOR the withdrawn risk’s control implementations are 404').toBe(404);
    expect(risks.json, 'PH16_NEG_UNRELATED_REQUESTOR the risk list refusal reads as a missing record').toEqual(missingRisks.json);
    expect(controls.json, 'PH16_NEG_UNRELATED_REQUESTOR the control refusal reads as a missing record').toEqual(missingControls.json);
  });
});

/*
 * §12.3 (G-1; 16-UI-SPEC §2.4): on a request the Second Security Analyst raised and Bob drafted, she sees the line that
 * another Security Analyst asks the AI, no `Suggest more risks` or `Rewrite this risk`, and can still withdraw a risk.
 */
test('PH16_NEG_REQUESTING_ANALYST @journey: the analyst who raised the request sees no targeted AI control and can still withdraw', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const suffix = `own-${Date.now().toString(36)}-${testInfo.project.name}`;
  const draft = await draftUatALike(page, suffix, 'Second Security Analyst', 'Security Analyst');

  await switchTo(page, 'Second Security Analyst');
  await page.goto(draft.editorPath);
  await expect(page.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
  await expect(page.getByText(requestingAnalystLine).filter({ visible: true }).first(), 'PH16_NEG_REQUESTING_ANALYST the requesting analyst’s line').toBeVisible();
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: 'Suggest more risks' }), 'PH16_NEG_REQUESTING_ANALYST no Suggest more risks').toHaveCount(0);
  await expectAccessible(page, 'the requesting analyst’s editor');
  // The risk's own acts are read in its detail sheet, where its card is (18-16; D-06).
  const [first] = await risksOf(page, draft.assessmentId);
  const card = await openCard(page, draft.assessmentId, first!);
  await expect(card.getByRole('button', { name: /^Rewrite this risk/ }), 'PH16_NEG_REQUESTING_ANALYST no Rewrite this risk').toHaveCount(0);
  if (isPhone(page)) {
    await card.getByRole('button', { name: `Actions for ${first!.number}` }).click();
    await expect(page.getByRole('menuitem', { name: /^Rewrite this risk/ }), 'PH16_NEG_REQUESTING_ANALYST no Rewrite in the menu').toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: `Withdraw risk ${first!.number}` })).toBeVisible();
    await expectAccessible(page, 'the requesting analyst’s actions menu');
    await page.keyboard.press('Escape');
  } else {
    // The absence above is read on a card that offers its other acts.
    await expect(card.getByRole('button', { name: `Withdraw risk ${first!.number}`, exact: true }), 'PH16_NEG_REQUESTING_ANALYST the card offers Withdraw').toBeVisible();
  }
  await expectAccessible(page, 'the requesting analyst’s risk sheet');
  await withdraw(page, draft.assessmentId, first!, 'Covered by another risk in this assessment');
  await expect(riskRow(page, first!.id), 'PH16_NEG_REQUESTING_ANALYST she can still withdraw').toHaveCount(0);
});

/*
 * 16-UI-SPEC §5 and §6.3: Undo, and every act after a `Show` change, keeps the analyst where they were. On the Risks route
 * (18-16; worker decision W-1) the `Show` choice moves the page address without a navigation, and the acts are the
 * sheet's; the act's refreshed page must not then move the page behind the sheet to its top, or remount the sheet or the
 * table, which would take the restored card's actions out of view and lose the analyst's place in the list (found on the
 * Overview by PH16_UNDO_AND_REINSTATE at 375). The window is made short, so the Risks route scrolls and a move to its top
 * shows at both widths.
 */
test('PH16_UNDO_KEEPS_PLACE @journey: after a Show change, Undo keeps the restored card in view and the editor in place', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const draft = await draftUatALike(page, `place-${Date.now().toString(36)}-${testInfo.project.name}`, 'Requestor', 'Security Analyst');
  await page.goto(draft.editorPath);
  await expect(page.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
  const [, , target] = await risksOf(page, draft.assessmentId) as [CardFacts, CardFacts, CardFacts];
  const show = showControl(page);

  await withdraw(page, draft.assessmentId, target, withdrawalReason);
  await closeSheet(page);
  await chooseShow(page, /^Withdrawn \(1\)$/, 'withdrawn');
  const withdrawnCard = await openCard(page, draft.assessmentId, target, true);
  await withdrawnCard.getByRole('button', { name: `Reinstate risk ${target.number}` }).click();
  const reinstate = page.getByRole('form', { name: `Reinstate ${target.number}` });
  await reinstate.getByRole('textbox', { name: 'Reason for reinstating' }).fill(reinstatementReason);
  await reinstate.getByRole('button', { name: 'Reinstate risk', exact: true }).click();
  await expectDecisionRecorded(page, `${target.number} reinstated.`, `Reinstating ${target.number}`);
  await page.waitForLoadState('networkidle');
  await closeSheet(page);
  await chooseShow(page, /^Active \(/, null);
  await expect(page).not.toHaveURL(/[?&]show=/);
  // §6.3: choosing an option keeps focus on it.
  await expect(show.getByRole('radio', { name: /^Active \(/ }), 'PH16_UNDO_KEEPS_PLACE choosing Active keeps focus on it').toBeFocused();

  // The page behind the sheet is scrolled from its top before the act, so a move to its top would show.
  const size = page.viewportSize() ?? { width: 1440, height: 900 };
  await page.setViewportSize({ width: size.width, height: 400 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await openCard(page, draft.assessmentId, target);
  expect(await page.evaluate(() => window.scrollY), 'PH16_UNDO_KEEPS_PLACE the Risks route is scrolled from its top behind the sheet').toBeGreaterThan(0);
  await withdraw(page, draft.assessmentId, target, 'Withdrawn by mistake');
  await page.waitForLoadState('networkidle');
  // The sheet and the table are marked, so a remount by the refreshed page shows as a lost mark; every scroll after Undo is recorded.
  await page.locator('[data-risk-sheet]').evaluate((node) => { node.setAttribute('data-place-probe', 'kept'); });
  await page.locator('main [role="grid"]').evaluate((node) => { node.setAttribute('data-place-probe', 'kept'); });
  await page.evaluate(() => {
    const scrolls: number[] = [];
    (window as unknown as { __placeScrolls: number[] }).__placeScrolls = scrolls;
    addEventListener('scroll', () => scrolls.push(Math.round(scrollY)));
  });
  const withdrawn = toast(page, `${target.number} withdrawn.`).last();
  await withdrawn.hover();
  await withdrawn.getByRole('button', { name: 'Undo' }).click();
  await page.mouse.move(0, 0);
  await expectDecisionRecorded(page, `Withdrawal undone. ${target.number} is back in the assessment.`, `Undoing the withdrawal of ${target.number}`);
  const card = sheetCard(page, target.id);
  // §6.1: the card returns and gets focus, landed on so its header (its number and actions) shows.
  await expect(card, 'PH16_UNDO_KEEPS_PLACE the restored card gets focus').toBeFocused();
  const trigger = isPhone(page)
    ? card.getByRole('button', { name: `Actions for ${target.number}`, exact: true })
    : card.getByRole('button', { name: `Withdraw risk ${target.number}`, exact: true });
  await expect(trigger, 'PH16_UNDO_KEEPS_PLACE the card’s actions are in view').toBeInViewport();
  const landed = await page.evaluate(() => window.scrollY);
  await page.waitForLoadState('networkidle');

  const scrolls = await page.evaluate(() => (window as unknown as { __placeScrolls: number[] }).__placeScrolls);
  expect(scrolls, 'PH16_UNDO_KEEPS_PLACE the refreshed page never moves to its top').not.toContain(0);
  expect(await page.evaluate(() => window.scrollY), 'PH16_UNDO_KEEPS_PLACE the page stays where Undo left it').toBe(landed);
  await expect(trigger, 'PH16_UNDO_KEEPS_PLACE the card’s actions stay in view').toBeInViewport();
  await expect(page.locator('[data-risk-sheet][data-place-probe="kept"]'), 'PH16_UNDO_KEEPS_PLACE the editor is not remounted').toHaveCount(1);
  await expect(page.locator('main [role="grid"][data-place-probe="kept"]'), 'PH16_UNDO_KEEPS_PLACE the table is not remounted').toHaveCount(1);
});
