import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Types `term` into an X-40 person picker and chooses `option` once its results list shows it. Straight after a
 * navigation the picker may not have hydrated, so the typed letters sit in the box while no search runs: the term is
 * typed again until the option shows, and a pick is only ever made once (openWith's lost-interaction pattern).
 */
export async function choosePickerOption(picker: Locator, term: string, option: Locator): Promise<void> {
  await expect(async () => {
    if (!(await option.isVisible())) {
      await picker.fill('');
      await picker.fill(term);
    }
    await expect(option).toBeVisible({ timeout: 5_000 });
  }, `typing “${term}” lists the option to choose`).toPass({ timeout: 45_000 });
  await option.click();
}

export async function selectOwner(ownerPicker: Locator): Promise<void> {
  await choosePickerOption(ownerPicker, 'Jane', ownerPicker.page().getByRole('option', { name: 'Jane Doe' }));
}

/*
 * WR-401: a review decision on AI proposals is a Server Action, which answers HTTP 200 even when Strapi refuses it, so a
 * journey judges each decision by its own outcome (12-UI-SPEC §6.1): its success toast shows, and no danger toast does.
 * A toast Sonner is removing still matches its text for a moment, so only toasts it keeps are read.
 */
export async function expectDecisionRecorded(page: Page, toastText: string, decision: string): Promise<Locator> {
  const toast = page.locator('[data-sonner-toast]:not([data-removed="true"])').filter({ hasText: toastText });
  await expect(toast, `WR-401: ${decision} is recorded (“${toastText}”)`).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="error"]'), `WR-401: ${decision} raises no danger toast`).toHaveCount(0);
  return toast;
}

/**
 * 12-UI-SPEC §6.1: the success toast of the Confirm remaining button named `name`, whose name gives the count and the
 * record: `Confirm remaining ({n}) on {risk number}` or `… in the assessment details` reads
 * `{n} AI-proposed {field|fields} confirmed on {risk number}.` or `… in the assessment details.`
 */
export function confirmRemainingToastText(name: string): string {
  const match = /^Confirm remaining \((\d+)\) (on \S+|in the assessment details)$/.exec(name);
  if (!match) throw new Error(`CONFIRM_REMAINING_NAME_UNREADABLE:${name}`);
  const count = Number(match[1]);
  return `${count} AI-proposed ${count === 1 ? 'field' : 'fields'} confirmed ${match[2]}.`;
}

/* The advice each recommendation carries to the risk owner (17.1-UI-SPEC §2.6). */
export const TREAT_ADVICE = 'Implement and verify the selected reusable mitigation control.';
export const ACCEPT_ADVICE = 'The residual risk is within appetite with the controls in place, so it can be retained.';

/*
 * What decideEveryRisk records, each different from the advice above, so a released risk's treatment fields can show
 * whether release and close wrote the decision into them ("The Decision's Reach"; code review TE-03): a Treat writes
 * its plan, an Accept its rationale (release-mapping.ts).
 */
export const DECIDED_TREATMENT_PLAN = 'Deploy the selected mitigation control and confirm it operates before the next review.';
export const ACCEPT_RATIONALE = 'The residual risk is within our appetite, so it is retained.';

const DAY_MS = 86_400_000;

/*
 * The suggested resolve date, about six months from the run (code review TE-05): a Treat decision's resolve date must be
 * after today (risk-decisions.ts), and decideEveryRisk keeps the suggestion, so a fixed date would fail every Treat
 * release once it passed. The UTC calendar date a date input takes.
 */
export const SUGGESTED_RESOLVE_DATE = new Date(Date.now() + 183 * DAY_MS).toISOString().slice(0, 10);

/* X-3: a calendar date as the decision record and its confirmations show it, the stored day. */
export const longDate = (iso: string) => new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));

/* The served scale's levels (risk-scale.ts), lowest first: a cell's score is the two levels' product. */
const SCALE_LIKELIHOODS = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const;
const SCALE_CONSEQUENCES = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'] as const;
export type ScaleLikelihood = (typeof SCALE_LIKELIHOODS)[number];
export type ScaleConsequence = (typeof SCALE_CONSEQUENCES)[number];

/** The served bands' rating for a score (risk-scale.ts's deriveRating). */
export function bandOf(score: number): 'Low' | 'Moderate' | 'High' | 'Critical' {
  return score <= 4 ? 'Low' : score <= 9 ? 'Moderate' : score <= 16 ? 'High' : 'Critical';
}

/**
 * 18-15 (18-UI-SPEC §4.1; X-57): sets one stage of a Risk form on its matrix picker: opens `{Inherent|Residual} rating for
 * {risk number}`, checks the likelihood and consequence's cell, and applies it, which sets the stage's three fields.
 */
export async function setStageOnMatrix(form: Locator, stage: 'Inherent' | 'Residual', likelihood: ScaleLikelihood, consequence: ScaleConsequence): Promise<void> {
  const title = new RegExp(`^${stage} rating for `);
  const score = (SCALE_LIKELIHOODS.indexOf(likelihood) + 1) * (SCALE_CONSEQUENCES.indexOf(consequence) + 1);
  await form.getByRole('button', { name: title }).click();
  const matrix = form.getByRole('radiogroup', { name: title });
  await matrix.getByRole('radio', { name: `Likelihood ${likelihood}, consequence ${consequence}: ${score}, ${bandOf(score)}` }).click();
  await form.getByRole('button', { name: 'Apply rating' }).click();
  await expect(matrix).toHaveCount(0);
}

/* ---- 18-16: an assessment's risks through its Risks route and the detail sheet (18-UI-SPEC §1.3, §6; D-06) ---- */

/** The analyst's Risks route of an assessment (18-14), the address 18-15's sheet serves. */
export const risksPathOf = (assessmentDocumentId: string) => `/app/review/assessments/${encodeURIComponent(assessmentDocumentId)}/risks`;

/* The built-in Standard view's id as the Risks route's `view` parameter names it (risk-table-view.ts's STANDARD_VIEW_ID). */
const STANDARD_VIEW_ADDRESS = 'builtin:standard';

/** The assessment an analyst page shows, from its address: the Overview, its Risks route or a sheet on it. */
export function assessmentIdOf(page: Page): string {
  const match = /^\/app\/review\/assessments\/([^/?#]+)/.exec(new URL(page.url()).pathname);
  if (!match) throw new Error(`NOT_AN_ANALYST_ASSESSMENT_PAGE:${page.url()}`);
  return decodeURIComponent(match[1]!);
}

/** The address of a risk's detail sheet: `?risk={risk number}`, with `show=withdrawn&` before it for a withdrawn risk. */
export function riskSheetAddress(assessmentDocumentId: string, riskNumber: string, withdrawn = false): string {
  return `${risksPathOf(assessmentDocumentId)}?${withdrawn ? 'show=withdrawn&' : ''}risk=${encodeURIComponent(riskNumber)}`;
}

/** Whether the page is on the assessment's Risks route with no sheet open, showing the list `withdrawn` asks for. */
async function onRisksRoute(page: Page, assessmentDocumentId: string, withdrawn: boolean): Promise<boolean> {
  const here = new URL(page.url());
  if (here.pathname !== risksPathOf(assessmentDocumentId) || here.searchParams.has('risk')) return false;
  if ((here.searchParams.get('show') === 'withdrawn') !== withdrawn) return false;
  return (await page.locator('[data-risk-sheet]').count()) === 0;
}

/**
 * Opens a risk's detail sheet (18-15; 18-UI-SPEC §6) and returns it once its card has loaded: the dialog named
 * `{risk number}` holding the card (`[data-risk-card]`). On the assessment's Risks route with no sheet open, it presses
 * the row's Risk number (from 768px the grid's row header, below it the phone card's number), as a person does; from
 * anywhere else it goes to the sheet's address, `?risk={risk number}` (with `show=withdrawn&` for a withdrawn risk).
 * A sheet already open on that risk is returned as it is, with whatever its form holds.
 */
export async function openRiskSheet(page: Page, input: { assessmentDocumentId: string; riskNumber: string; withdrawn?: boolean }): Promise<Locator> {
  const withdrawn = input.withdrawn ?? false;
  const sheet = page.getByRole('dialog', { name: input.riskNumber, exact: true });
  const here = new URL(page.url());
  if (here.pathname === risksPathOf(input.assessmentDocumentId) && here.searchParams.get('risk') === input.riskNumber && await sheet.isVisible()) {
    // Already open: its form keeps what the person has entered.
  } else if (await onRisksRoute(page, input.assessmentDocumentId, withdrawn)) {
    const phone = (page.viewportSize()?.width ?? 1440) < 768;
    const number = phone
      ? page.getByRole('main').getByRole('button', { name: input.riskNumber, exact: true })
      : page.getByRole('grid', { name: 'Risks' }).getByRole('rowheader', { name: input.riskNumber, exact: true });
    await page.mouse.move(0, 0);
    await openWith(number, sheet, `the detail sheet of ${input.riskNumber}`);
  } else {
    await page.goto(riskSheetAddress(input.assessmentDocumentId, input.riskNumber, withdrawn));
    await expect(sheet, `the detail sheet of ${input.riskNumber} opens from its address`).toBeVisible();
  }
  await expect(sheet.locator('[data-risk-card]'), `the detail sheet of ${input.riskNumber} holds its card`).toBeVisible();
  return sheet;
}

/**
 * The Risks route's rows in the table's default order: each risk's number (its row header), documentId and the row's
 * text. Read through the DOM, never the accessibility tree: an open modal sheet hides the page behind it, and below 768px
 * the grid stays in the page under the phone cards.
 */
export async function riskRowsOf(page: Page, assessmentDocumentId: string): Promise<{ id: string; number: string; text: string }[]> {
  /*
   * Read in place only on the Standard view's Active list, a sheet open or not (its rows stay in the page): an address
   * holding a filter, a sort, a search, another view or the changed rows only shows other rows or another order
   * (18-REVIEW TE-06). Otherwise the route is opened on Standard by name, so a remembered view never replaces it.
   */
  const here = new URL(page.url());
  const view = here.searchParams.get('view');
  const inPlace = here.pathname === risksPathOf(assessmentDocumentId)
    && here.searchParams.get('show') !== 'withdrawn'
    && ['filter', 'sort', 'q', 'changes'].every((name) => !here.searchParams.has(name))
    && (view === null || view === STANDARD_VIEW_ADDRESS);
  if (!inPlace) await page.goto(`${risksPathOf(assessmentDocumentId)}?view=${STANDARD_VIEW_ADDRESS}`);
  const rows = page.locator('main [role="grid"] tbody tr[data-row-id]');
  await expect(rows.first(), 'the Risks route lists its risks').toBeAttached();
  const read = await rows.evaluateAll((elements) => elements.map((row) => ({
    id: row.getAttribute('data-row-id') ?? '',
    number: (row.querySelector('[role="rowheader"]')?.textContent ?? '').trim().split(/\s+/)[0] ?? '',
    text: row.textContent ?? '',
  })));
  for (const row of read) expect(row.number, 'each row is headed by its Risk number').toMatch(/^RSK-/);
  return read;
}

/** The Risk numbers of an assessment's active risks, from its Risks route in the table's default order. */
export async function riskNumbersOf(page: Page, assessmentDocumentId: string): Promise<string[]> {
  return (await riskRowsOf(page, assessmentDocumentId)).map((row) => row.number);
}

/**
 * 18-17 (D-06): each risk's remaining AI-proposed fields, confirmed in its own detail sheet on the Risks route, since the
 * Overview holds no risk card. Each pass waits for its own outcome, the success toast naming its count and record
 * (WR-401). The page is left on the Risks route.
 */
export async function confirmRiskAiValuesInSheets(page: Page, assessmentDocumentId: string, label: string): Promise<void> {
  for (const riskNumber of await riskNumbersOf(page, assessmentDocumentId)) {
    const sheet = await openRiskSheet(page, { assessmentDocumentId, riskNumber });
    // The sheet reads its risk on open; its form, with any Confirm remaining, shows once that read lands.
    await expect(sheet.getByRole('textbox', { name: 'Risk statement' }), `${label}: ${riskNumber}'s form is in the sheet`).toBeVisible();
    const confirmRemaining = sheet.getByRole('button', { name: /^Confirm remaining \(\d+\)/ });
    for (let pass = 0; pass < 12 && await confirmRemaining.count() > 0; pass += 1) {
      const confirm = confirmRemaining.first();
      const name = String(await confirm.getAttribute('aria-label'));
      await confirm.click();
      await expectDecisionRecorded(page, confirmRemainingToastText(name), `${label}: ${name}`);
      await expect(page.getByRole('button', { name, exact: true }), `${label}: ${name} leaves nothing to confirm`).toHaveCount(0);
    }
    await expect(confirmRemaining, `${label}: ${riskNumber}'s AI-proposed fields are confirmed`).toHaveCount(0);
  }
}

/** The form inside a sheet's card that saves the risk (`Save risk`). */
export function sheetRiskForm(sheet: Locator): Locator {
  return sheet.locator('[data-risk-card] form').filter({ has: sheet.page().getByRole('button', { name: 'Save risk' }) });
}

/**
 * Completes the `index`-th risk of the assessment the page shows (its Risks route's default order, riskNumbersOf) for
 * submission and saves it in the risk's detail sheet (the one already open, if the page shows it), then reopens the
 * sheet's address and checks the save persisted, and returns to the address it started from, where `Review and submit`
 * still shows: from the Risks route, that is the assessment's Overview, where the panel lives. Shared by the release journeys, the
 * Phase 12 AI journey and demo's showcase (whose call it keeps compiling; ruling 19). Phase 17.1 (17.1-UI-SPEC §2.6;
 * D-20): the Security Analyst recommends and the risk owner decides, so `treatmentAction` is the recommendation
 * (`Recommend accepting` or `Recommend treating`) with its advice to the risk owner, never a decision. Jane Doe is named
 * the risk owner; the residual rating is Possible × Moderate, Moderate, so no executive approver or peer approval is
 * needed; a recommended treatment suggests Jane as treatment owner and a resolve date.
 */
export async function completeRiskForRelease(
  page: Page,
  index: number,
  treatmentAction: 'Accept' | 'Treat',
): Promise<void> {
  const assessmentDocumentId = assessmentIdOf(page);
  const startedAt = new URL(page.url()).pathname.startsWith(risksPathOf(assessmentDocumentId))
    ? `/app/review/assessments/${encodeURIComponent(assessmentDocumentId)}`
    : page.url();
  const riskNumber = (await riskNumbersOf(page, assessmentDocumentId))[index];
  expect(riskNumber, `ASSESS-03 risk ${index + 1} is listed on the Risks route`).toBeTruthy();
  const sheet = await openRiskSheet(page, { assessmentDocumentId, riskNumber: riskNumber! });
  const riskForm = sheetRiskForm(sheet);
  const recommendation = treatmentAction === 'Accept' ? 'Recommend accepting' : 'Recommend treating';
  await setStageOnMatrix(riskForm, 'Inherent', 'Likely', 'Major');
  await setStageOnMatrix(riskForm, 'Residual', 'Possible', 'Moderate');
  await selectOwner(riskForm.getByRole('combobox', { name: 'Risk owner' }));
  await riskForm.getByRole('radio', { name: recommendation, exact: true }).click();
  await riskForm.getByRole('textbox', { name: 'Advice to the risk owner' }).fill(treatmentAction === 'Accept' ? ACCEPT_ADVICE : TREAT_ADVICE);
  await riskForm.getByRole('textbox', { name: 'Target date' }).fill('2027-08-30');

  if (treatmentAction === 'Treat') {
    await selectOwner(riskForm.getByRole('combobox', { name: 'Suggested treatment owner (optional)' }));
    await riskForm.getByRole('textbox', { name: 'Suggested resolve date (optional)' }).fill(SUGGESTED_RESOLVE_DATE);
  }

  const saveResponse = page.waitForResponse((response) =>
    response.request().method() === 'POST' && response.url().includes('/app/review/assessments/'));
  await riskForm.getByRole('button', { name: 'Save risk' }).click();
  expect((await saveResponse).ok(), `ASSESS-03 risk ${index + 1} persisted`).toBe(true);
  // D-33, UI-SPEC §13.4: the save confirms beside Save risk with the local time, in its polite region.
  await expect(
    riskForm.getByRole('status').filter({ hasText: /^Risk saved at / }),
    `ASSESS06_RISK_SAVE_CONFIRMED risk ${index + 1} confirms the save with its time`,
  ).toBeVisible();
  await page.goto(riskSheetAddress(assessmentDocumentId, riskNumber!));
  const reopened = await openRiskSheet(page, { assessmentDocumentId, riskNumber: riskNumber! });
  await expect(sheetRiskForm(reopened).getByRole('radio', { name: recommendation, exact: true }), `ASSESS-03 risk ${index + 1} keeps its recommendation`).toHaveAttribute('aria-checked', 'true');
  await page.goto(startedAt);
  await expect(page.getByRole('region', { name: 'Review and submit', exact: true }), `ASSESS-03 risk ${index + 1} retains the Review and submit checklist`).toBeVisible();
}

/* ---- Phase 17.1: submit, decisions, and release and close (17.1-UI-SPEC §2, §5, §7; D-69) ---- */

/** The assessment a release through acceptance acts on, as its pages name it. */
export type AcceptanceRecords = { assessmentId: string; assessmentNumber: string };

const editorPathOf = (records: AcceptanceRecords) => `/app/review/assessments/${encodeURIComponent(records.assessmentId)}`;
const participantPathOf = (records: AcceptanceRecords) => `/app/assessments/${encodeURIComponent(records.assessmentId)}`;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Opens `dialog` with `button`. Straight after a navigation the page may not have hydrated yet, so a lost click is clicked
 * again, and a click that landed is never repeated (journey-guards.ts's notification panel pattern, TE-04).
 */
export async function openWith(button: Locator, dialog: Locator, label: string): Promise<void> {
  await expect(async () => {
    if (!(await dialog.isVisible())) await button.click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }, label).toPass({ timeout: 30_000 });
}

/** The editor's assessment, read from its page: its id from the address and its number from the page header. */
export async function acceptanceRecordsOf(page: Page): Promise<AcceptanceRecords> {
  await expect(page.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
  const assessmentId = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);
  const numberLine = page.locator('.page-header p').filter({ hasText: /^ASM-/ }).filter({ visible: true }).first();
  await expect(numberLine, 'the assessment’s number').toBeVisible();
  return { assessmentId, assessmentNumber: ((await numberLine.textContent()) ?? '').trim() };
}

/**
 * The Security Analyst picks up the request on its analyst page (13-12's step), so they are its assigned analyst: Phase
 * 17.1 makes the assignment a submission requirement (`Request assigned to a Security Analyst`, 17.1-UI-SPEC §2.1).
 * Straight after the navigation the page may not have hydrated, so a lost click is clicked again.
 */
export async function pickUpForSubmission(analyst: Page, requestId: string): Promise<void> {
  await analyst.goto(`/app/review/requests/${encodeURIComponent(requestId)}`);
  const section = analyst.getByRole('region', { name: 'Assignment' });
  const assigned = section.getByText(/^Assigned to /);
  await analyst.mouse.move(0, 0);
  await expect(async () => {
    if (!(await assigned.isVisible())) await section.getByRole('button', { name: /^Pick up / }).click({ timeout: 2_000 });
    await expect(assigned).toBeVisible({ timeout: 3_000 });
  }, 'the analyst holds the request').toPass({ timeout: 30_000 });
}

/**
 * The Security Analyst marks the assessment reviewed (§2.1, with its Undo toast) once every other requirement is met, and
 * submits the final assessment through its confirmation (§2.4): acceptance round 1 opens and editing pauses.
 */
export async function markReviewedAndSubmit(analyst: Page, records: AcceptanceRecords): Promise<void> {
  await analyst.goto(editorPathOf(records));
  const panel = analyst.getByRole('region', { name: 'Review and submit', exact: true });
  await expect(panel, 'the Review and submit panel').toBeVisible();
  const outstanding = panel.getByRole('list', { name: /^\d+ of \d+ requirements met$/ });
  await expect(outstanding.getByRole('listitem'), 'every requirement is met but the review').toHaveText(['Marked reviewed']);
  await analyst.mouse.move(0, 0);
  await panel.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
  await expectDecisionRecorded(analyst, `${records.assessmentNumber} marked reviewed.`, 'Mark reviewed');
  await expect(panel.getByText('Ready to submit', { exact: true }), 'every requirement is met').toBeVisible();
  const dialog = analyst.getByRole('dialog', { name: `Submit the final assessment for ${records.assessmentNumber}?`, exact: true });
  await openWith(panel.getByRole('button', { name: 'Submit final assessment', exact: true }), dialog, 'the submit confirmation');
  await dialog.getByRole('button', { name: 'Submit final assessment', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectDecisionRecorded(analyst, 'Final assessment submitted. Acceptance round 1 is open.', 'Submit final assessment');
  await expect(analyst.getByRole('heading', { level: 2, name: 'Acceptance round 1 is open', exact: true })).toBeVisible();
}

/**
 * The signed-in risk owner decides every risk waiting on them on the participant page (§7.1) and records them in one
 * confirmation (§7.2): Accept with a rationale where the recommendation is to accept, otherwise Treat with a plan, the
 * suggested treatment owner (or themselves) and a resolve date; below 768px through each risk's sheet. Returns how many
 * decisions were recorded.
 */
export async function decideEveryRisk(decider: Page, records: AcceptanceRecords): Promise<number> {
  // Without the fragment, so a page already open on the assessment loads afresh rather than only scrolling.
  await decider.goto(participantPathOf(records));
  await expect(decider.getByRole('heading', { level: 2, name: /^Acceptance round \d+: your decisions$/ })).toBeVisible();
  const phone = (decider.viewportSize()?.width ?? 1440) < 768;
  const cards = decider.getByRole('listitem').filter({ has: decider.getByRole('region', { name: 'Your decision', exact: true }) });
  const numbers = (await cards.locator('h3').allTextContents()).map((text) => text.trim());
  expect(numbers.length, 'a risk waits on the decider').toBeGreaterThan(0);
  for (const riskNumber of numbers) {
    const card = cards.filter({ has: decider.getByRole('heading', { level: 3, name: riskNumber, exact: true }) });
    let area: Locator = card.getByRole('region', { name: 'Your decision', exact: true });
    if (phone) {
      const sheet = decider.getByRole('dialog', { name: `Decide ${riskNumber}`, exact: true });
      await decider.mouse.move(0, 0);
      await openWith(area.getByRole('button', { name: `Decide ${riskNumber}`, exact: true }), sheet, `the decision sheet for ${riskNumber}`);
      area = sheet;
    }
    const accept = area.getByRole('radio', { name: 'Accept', exact: true });
    if (await accept.count() > 0 && (await accept.getAttribute('aria-checked')) === 'true') {
      await area.getByRole('textbox', { name: /^(Why you accept this risk|Why treatment isn’t practicable)$/ }).fill(ACCEPT_RATIONALE);
    } else {
      await area.getByRole('textbox', { name: 'Treatment plan' }).fill(DECIDED_TREATMENT_PLAN);
      if (await area.getByText(/^Selected treatment owner: /).count() === 0) {
        const owner = area.getByRole('combobox', { name: 'Treatment owner', exact: true });
        await choosePickerOption(owner, 'Ja', decider.getByRole('listbox', { name: 'Treatment owner results' }).getByRole('option', { name: /^Jane Doe\b/ }).first());
      }
      const resolveBy = area.getByLabel('Resolve by');
      if ((await resolveBy.inputValue()) === '') await resolveBy.fill(new Date(Date.now() + 180 * DAY_MS).toISOString().slice(0, 10));
    }
    // Accessibility contract 2.4.6: the Prepare action is named `{label} on {risk number}`.
    await area.getByRole('button', { name: new RegExp(`^Prepare (decision|proposal|exception decision) on ${escapeRegExp(riskNumber)}$`) }).click();
    await expect(area.getByText(/^Ready to record: /), `the decision on ${riskNumber} is prepared`).toBeVisible();
    if (phone) {
      await area.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(area).toBeHidden();
    }
  }
  const count = numbers.length;
  const bar = decider.locator('[data-record-bar]');
  const dialog = decider.getByRole('dialog', { name: `Record ${counted(count, 'decision', 'decisions')} on ${records.assessmentNumber}?`, exact: true });
  await decider.mouse.move(0, 0);
  await openWith(bar.getByRole('button', { name: 'Record decisions', exact: true }), dialog, 'the record confirmation');
  await dialog.getByRole('button', { name: `Record ${counted(count, 'decision', 'decisions')}`, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectDecisionRecorded(decider, `${counted(count, 'decision', 'decisions')} recorded.`, 'Record decisions');
  await expect(decider.getByText('Your decisions are recorded. You can revise them until the assessment is released.', { exact: true })).toBeVisible();
  return count;
}

/**
 * The Security Analyst releases the assessment and closes its request once every risk is decided, through the
 * governance confirmation (§5.3). Returns the request number the confirmation names.
 */
export async function releaseAndCloseAssessment(analyst: Page, records: AcceptanceRecords): Promise<string> {
  await analyst.goto(editorPathOf(records));
  const panel = analyst.getByRole('region', { name: /^Acceptance round \d+ is open$/ });
  await expect(panel.getByText('Ready to release and close', { exact: true }), 'every risk is decided').toBeVisible();
  const dialog = analyst.getByRole('dialog', { name: new RegExp(`^Release ${escapeRegExp(records.assessmentNumber)} and close \\S+\\?$`) });
  await analyst.mouse.move(0, 0);
  await openWith(panel.getByRole('button', { name: 'Release and close', exact: true }), dialog, 'the release and close confirmation');
  await expect(dialog.getByText('The assessment becomes read-only for everyone.', { exact: true }), 'release and close says what it does').toBeVisible();
  const title = (await dialog.getByRole('heading').first().textContent()) ?? '';
  const requestNumber = title.replace(new RegExp(`^Release ${escapeRegExp(records.assessmentNumber)} and close `), '').replace(/\?$/, '');
  await dialog.getByRole('button', { name: 'Release and close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectDecisionRecorded(analyst, `${records.assessmentNumber} released. ${requestNumber} is closed.`, 'Release and close');
  await expect(analyst.locator('.page-header [data-slot="badge"]'), 'the assessment reads Released').toHaveText('Released');
  return requestNumber;
}

/**
 * Phase 17.1's release (D-69; decisions 9 and 10 as amended), the browser twin of the Strapi harness's helper of the same
 * name (17.1-10): with every risk completed (completeRiskForRelease), the analyst marks the assessment reviewed and
 * submits it, each risk owner decides their risks and records them, and the analyst releases and closes. Each page is
 * signed in as its person; a spec that switches one page between people calls the steps above in turn instead.
 */
export async function releaseThroughAcceptance(pages: { analyst: Page; deciders: readonly Page[] }, records: AcceptanceRecords): Promise<string> {
  await markReviewedAndSubmit(pages.analyst, records);
  for (const decider of pages.deciders) await decideEveryRisk(decider, records);
  return releaseAndCloseAssessment(pages.analyst, records);
}
