import { expect, type Browser, type Locator, type Page } from '@playwright/test';

import { webOrigin } from '../harness-urls';
import { confirmRemainingToastText, expectDecisionRecorded } from './assessment-release';
import { escapeRegExp, openNotificationPanel } from './journey-guards';
import { analystPath, expectNoHorizontalOverflow, expectNoSeriousViolations, generateQuestionnaire } from './request-collaboration';
import { chooseRelation, submitRequestFromItsPage, type SubmittedRequest, type SubmittedRequestInput } from './requests';

/*
 * The response stage's steps as people take them in the browser (Phase 17, plan 17-19; 17-UI-SPEC §2 to §10, §12), shared
 * by the post-demo journey (risk-owner-journey.spec.ts) and the response-stage spec (response-stage.spec.ts). Every
 * actor is a page in its own browser context at the test's viewport, signed in once; nothing here calls Strapi directly.
 */

export type Viewport = { width: number; height: number };

/** Below 768px the response, the decisions and the nomination open as sheets (17-UI-SPEC §2.2, §7.3, §9.1). */
export function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 768;
}

/** A person's own browser context at `viewport`, not yet signed in; the spec signs each person in once. */
export async function newActorPage(browser: Browser, viewport: Viewport): Promise<Page> {
  const context = await browser.newContext({ baseURL: webOrigin, viewport, reducedMotion: 'reduce' });
  return context.newPage();
}

/** Closes every actor's context, whatever the test's outcome. */
export async function closeActors(pages: readonly Page[]): Promise<void> {
  for (const page of pages) await page.context().close().catch(() => undefined);
}

/** A run-unique stamp: the time, the width, and the purpose's own suffix. */
export function runStamp(viewport: Viewport): string {
  return `${Date.now().toString(36)}-${viewport.width}`;
}

/** Zero serious or critical axe violations and no horizontal page overflow (17-UI-SPEC accessibility contract). */
export async function expectAccessible(page: Page, surface: string): Promise<void> {
  await expectNoSeriousViolations(page, `${surface} at ${page.viewportSize()?.width}px`);
  await expectNoHorizontalOverflow(page, surface);
}

/**
 * Every kept toast (not yet removed) that holds `text`. The locator matches each one, so two kept toasts with the same
 * words make a strict-mode violation: a caller names a text only one toast holds, or takes `.first()`. Named apart from
 * request-collaboration.ts's `toastWith`, which keeps removed toasts too (TE-07).
 */
export function keptToastWith(page: Page, text: string | RegExp): Locator {
  return page.locator('[data-sonner-toast]:not([data-removed="true"])').filter({ hasText: text });
}

/* ---- Raising and assessing ---- */

/** Bob records an internet-facing Information System, so the deterministic draft proposes an Internet Exposure risk. */
export async function createInternetFacingSystem(bob: Page, name: string): Promise<void> {
  await bob.goto('/app/admin/information-systems/new');
  await bob.getByLabel('Name').fill(name);
  await bob.getByLabel('Description').fill(`${name}, the payroll file transfer service for the post-demo journey.`);
  await bob.getByRole('radio', { name: 'Yes, internet-facing' }).check();
  await bob.getByRole('button', { name: 'Create Information System' }).click();
  await expect(bob.getByText('Information System created.')).toBeVisible();
}

/**
 * Jane raises and submits a request that names `system` (createCompleteDraftRequest's fields, with the system chosen by
 * name, which that helper cannot do) and third-party involvement, so the draft proposes a Third-Party Dependency risk too.
 */
export async function raiseRequestNamingSystem(jane: Page, input: { title: string; system: string; assessmentType: SubmittedRequestInput['assessmentType'] }): Promise<SubmittedRequest> {
  await jane.goto('/app/requests/new');
  await expect(jane.getByRole('textbox', { name: 'Request title' })).toBeVisible();
  await jane.getByRole('textbox', { name: 'Request title' }).fill(input.title);
  await jane.getByRole('textbox', { name: 'Description' }).fill('Unsigned payment files could be altered before the bank receives them.');
  await jane.getByRole('combobox', { name: 'Assessment type' }).selectOption(input.assessmentType);
  await jane.getByRole('textbox', { name: 'Division' }).fill('Corporate');
  await jane.getByRole('textbox', { name: 'Business unit' }).fill('People and Finance');
  await jane.getByRole('textbox', { name: 'Business purpose' }).fill('Pay employees accurately and on time.');
  await jane.getByRole('combobox', { name: 'Business criticality' }).selectOption('High');
  await jane.getByRole('checkbox', { name: 'Third-party involvement' }).check();
  await jane.getByRole('textbox', { name: 'Third-party details' }).fill('An external payroll processor receives the payment files.');
  await jane.getByRole('textbox', { name: 'Regulatory requirements' }).fill('Privacy Act 1988 obligations for employee bank details');
  await chooseRelation(jane, 'Information systems', input.system);
  await chooseRelation(jane, 'Information assets');
  await jane.getByRole('button', { name: 'Save draft' }).click();
  await expect(jane).toHaveURL(/\/app\/requests\/(?!new$)[^/]+$/);
  const documentId = decodeURIComponent(new URL(jane.url()).pathname.split('/').at(-1)!);
  await expect(jane.getByRole('heading', { level: 1, name: input.title })).toBeVisible();
  const requestNumber = (await jane.locator('.page-header p').first().textContent())?.trim() ?? '';
  expect(requestNumber, 'the request’s number').toMatch(/^RAR-\d{4}-[A-Z0-9]+$/);
  await submitRequestFromItsPage(jane);
  return { requestNumber, documentId };
}

/** Bob opens the request from its analyst page and picks it up (13-12's step), so he is its assigned analyst. */
export async function pickUpRequest(bob: Page, request: SubmittedRequest, title: string): Promise<void> {
  await bob.goto(analystPath(request.documentId));
  await expect(bob.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  const section = bob.getByRole('region', { name: 'Assignment' });
  // The pointer is parked first, so no preload-on-hover control sits under it (17-10's REQ08 race).
  await bob.mouse.move(0, 0);
  await section.getByRole('button', { name: `Pick up ${request.requestNumber}`, exact: true }).click();
  await expect(section.getByText('Assigned to Bob Doe', { exact: true }), 'Bob holds the request').toBeVisible();
}

/** Bob generates and releases the questionnaire; returns its documentId. */
export async function generateAndReleaseQuestionnaire(bob: Page, label: string): Promise<string> {
  const href = await generateQuestionnaire(bob, label);
  await bob.goto(href);
  await bob.getByRole('region', { name: 'Questionnaire governance' }).getByRole('button', { name: 'Release questionnaire' }).click();
  const release = bob.getByRole('alertdialog', { name: 'Release this questionnaire?' });
  await release.getByRole('button', { name: 'Release questionnaire' }).click();
  await expect(release).toBeHidden();
  await expect(bob.getByText('Awaiting questionnaire submission', { exact: true }).first()).toBeVisible();
  return decodeURIComponent(href.split('/').at(-1)!);
}

/** Jane answers the deterministic questionnaire (Phase 12's seven questions) and submits it. */
export async function answerQuestionnaire(jane: Page, questionnaireId: string): Promise<void> {
  await jane.goto(`/app/questionnaires/${encodeURIComponent(questionnaireId)}`);
  await jane.getByRole('textbox', { name: /^What security outcomes matter most/ }).fill('Payment files must not be altered before the bank receives them.');
  await jane.getByRole('group', { name: /^Is the stated business criticality/ }).getByRole('radio', { name: 'High', exact: true }).check();
  await jane.getByRole('group', { name: /^Is an external provider involved\?/ }).getByRole('radio', { name: 'Yes', exact: true }).check();
  await jane.getByRole('textbox', { name: /^What does the external provider do\?/ }).fill('The payroll processor runs each pay run and receives the payment files.');
  await jane.getByRole('textbox', { name: /^How is .* protected\?/ }).fill('Access is limited to the payroll team; files move over an encrypted channel.');
  await jane.getByRole('group', { name: /^Has recovery been tested\?/ }).getByRole('radio', { name: 'Not sure', exact: true }).check();
  await jane.getByRole('button', { name: 'Submit questionnaire' }).click();
  await jane.getByRole('alertdialog', { name: 'Submit this questionnaire?' }).getByRole('button', { name: 'Submit questionnaire' }).click();
  await expect(jane.getByText('Questionnaire submitted.')).toBeVisible();
}

export type DraftedAssessment = { assessmentId: string; assessmentNumber: string; editorPath: string };

/** Bob generates the assessment draft from the request page and opens it in the editor. */
export async function generateDraft(bob: Page, requestId: string, label: string): Promise<DraftedAssessment> {
  await bob.goto(analystPath(requestId));
  await bob.getByRole('button', { name: 'Generate assessment draft' }).click();
  const open = bob.getByRole('link', { name: 'Open assessment draft' });
  await expect(open, `${label}: the draft is generated`).toBeVisible({ timeout: 60_000 });
  const editorPath = String(await open.getAttribute('href'));
  const assessmentId = decodeURIComponent(editorPath.split('/').at(-1)!);
  await bob.goto(editorPath);
  await expect(bob.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
  const numberLine = bob.locator('.page-header p').filter({ hasText: /^ASM-/ }).filter({ visible: true }).first();
  await expect(numberLine, `${label}: the assessment’s number`).toBeVisible();
  const assessmentNumber = ((await numberLine.textContent()) ?? '').trim();
  return { assessmentId, assessmentNumber, editorPath };
}

/** Bob confirms every AI-proposed value with each `Confirm remaining`, waiting for each one's own outcome (WR-401). */
export async function confirmAiValues(bob: Page): Promise<void> {
  const confirmRemaining = bob.getByRole('button', { name: /^Confirm remaining \(\d+\)/ });
  for (let pass = 0; pass < 12 && await confirmRemaining.count() > 0; pass += 1) {
    const confirm = confirmRemaining.first();
    const name = String(await confirm.getAttribute('aria-label'));
    await confirm.click();
    await expectDecisionRecorded(bob, confirmRemainingToastText(name), name);
    await expect(bob.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await expect(confirmRemaining).toHaveCount(0);
  await bob.reload();
  await expect(bob.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
}

/** The draft's arrangement up to Bob's confirmed draft: raise (or submit), pick up, questionnaire, answers and draft. */
export async function arrangeConfirmedDraft(input: {
  jane: Page;
  bob: Page;
  title: string;
  label: string;
  raise: (jane: Page) => Promise<SubmittedRequest>;
}): Promise<SubmittedRequest & DraftedAssessment> {
  const request = await input.raise(input.jane);
  await pickUpRequest(input.bob, request, input.title);
  const questionnaireId = await generateAndReleaseQuestionnaire(input.bob, input.label);
  await answerQuestionnaire(input.jane, questionnaireId);
  const draft = await generateDraft(input.bob, request.documentId, input.label);
  await confirmAiValues(input.bob);
  return { ...request, ...draft };
}

/* ---- The editor's Risk cards ---- */

export type EditorRisk = { id: string; number: string };

/** Every active Risk card in the editor, by id and number, in the page's order. */
export async function editorRisks(bob: Page): Promise<EditorRisk[]> {
  const cards = bob.locator('[data-risk-card]');
  await expect(cards.first()).toBeVisible();
  const risks: EditorRisk[] = [];
  for (let index = 0; index < await cards.count(); index += 1) {
    const card = cards.nth(index);
    const id = decodeURIComponent(String(await card.getAttribute('id')).replace(/^risk-/, ''));
    // The card's title is its Risk number at every width (the History pill moves into a menu below 768px).
    const number = ((await card.locator('[data-slot="card-title"]').first().textContent()) ?? '').trim();
    expect(number, 'each risk card is titled by its number').toMatch(/^RSK-/);
    risks.push({ id, number });
  }
  return risks;
}

export function editorRiskCard(bob: Page, riskId: string): Locator {
  return bob.locator(`[data-risk-card][id="risk-${riskId}"]`);
}

/** The Risk form inside a card: the form that saves the risk. */
export function riskForm(card: Locator): Locator {
  return card.locator('form').filter({ has: card.page().getByRole('button', { name: 'Save risk' }) });
}

/** Saves the Risk form and waits for its own confirmation (10 §13.4). */
export async function saveRiskForm(bob: Page, form: Locator, label: string): Promise<void> {
  const saveResponse = bob.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/app/review/assessments/'));
  await form.getByRole('button', { name: 'Save risk' }).click();
  expect((await saveResponse).ok(), `${label}: the risk save reached the server`).toBe(true);
  await expect(form.getByRole('status').filter({ hasText: /^Risk saved at / }), `${label}: the save confirms with its time`).toBeVisible();
}

/**
 * A risk's stored residual rating as the form holds it: likelihood, consequence and rating. Straight after a reload the
 * form can read empty for a moment (see expectResidual), so the rating is awaited until it holds a value before any
 * field is read (TE-06).
 */
export async function residualOf(card: Locator): Promise<{ likelihood: string; consequence: string; rating: string }> {
  const form = riskForm(card);
  await expect(form.getByRole('combobox', { name: 'Residual rating' }), 'the stored residual rating has loaded').not.toHaveValue('');
  return {
    likelihood: await form.getByRole('textbox', { name: 'Residual likelihood' }).inputValue(),
    consequence: await form.getByRole('textbox', { name: 'Highest residual consequence' }).inputValue(),
    rating: await form.getByRole('combobox', { name: 'Residual rating' }).inputValue(),
  };
}

/**
 * A risk's stored residual rating, waited for: straight after a reload the form can read empty for a moment before it
 * shows the stored values, so each field is awaited rather than read once.
 */
export async function expectResidual(card: Locator, residual: { likelihood: string; consequence: string; rating: string }, label: string): Promise<void> {
  const form = riskForm(card);
  await expect(form.getByRole('textbox', { name: 'Residual likelihood' }), `${label}: residual likelihood`).toHaveValue(residual.likelihood);
  await expect(form.getByRole('textbox', { name: 'Highest residual consequence' }), `${label}: highest residual consequence`).toHaveValue(residual.consequence);
  await expect(form.getByRole('combobox', { name: 'Residual rating' }), `${label}: residual rating`).toHaveValue(residual.rating);
}

/** Bob sets a risk's residual rating through the risk form and saves it. */
export async function setResidual(bob: Page, card: Locator, residual: { likelihood: string; consequence: string; rating: string }, label: string): Promise<void> {
  const form = riskForm(card);
  await form.getByRole('textbox', { name: 'Residual likelihood' }).fill(residual.likelihood);
  await form.getByRole('textbox', { name: 'Highest residual consequence' }).fill(residual.consequence);
  await form.getByRole('combobox', { name: 'Residual rating' }).selectOption(residual.rating);
  await saveRiskForm(bob, form, label);
}

/** Bob completes a risk for v1 release without touching its owner: Accept, with a target date. */
export async function completeForReleaseKeepingOwner(bob: Page, card: Locator, label: string): Promise<void> {
  const form = riskForm(card);
  await form.getByRole('combobox', { name: 'Treatment action' }).selectOption('Accept');
  await form.getByRole('textbox', { name: 'Target date' }).fill('2027-08-30');
  await saveRiskForm(bob, form, label);
}

/** Bob dismisses every AI suggestion still proposed on a card, each waiting for its own outcome. */
export async function dismissSuggestions(bob: Page, card: Locator): Promise<void> {
  const dismiss = card.getByRole('button', { name: /^Dismiss suggestion: / });
  for (let pass = 0; pass < 10; pass += 1) {
    const before = await dismiss.count();
    if (before === 0) return;
    /*
     * Each dismissal is judged by its own toast, named from its own button (`Dismiss suggestion: {label}` reads
     * `Suggestion dismissed: {label}.`), read before the click: an earlier dismissal's toast can still be up (TE-05).
     */
    const button = dismiss.first();
    const suggestion = String(await button.getAttribute('aria-label')).replace(/^Dismiss suggestion: /, '');
    await button.click();
    await expect(dismiss, 'the dismissed suggestion leaves the proposed list').toHaveCount(before - 1);
    await expect(keptToastWith(bob, `Suggestion dismissed: ${suggestion}.`).first(), `the dismissal of ${suggestion} is recorded`).toBeVisible();
    await expect(bob.locator('[data-sonner-toast][data-type="error"]'), 'the dismissal raises no danger toast').toHaveCount(0);
  }
}

/* ---- Nomination, release for response and rounds (17-UI-SPEC §2 to §4) ---- */

/**
 * Bob names `name` (found by typing `term`, two letters) risk owner through the Participants section's sheet: of every
 * risk, or of the risks numbered `riskNumbers`. Waits for the server's Undo toast. When `axeLabel` is given, the open
 * sheet is scanned first.
 */
export async function nominateRiskOwner(bob: Page, input: { mode: 'every' | 'selected'; term: string; name: string; riskNumbers?: readonly string[]; axeLabel?: string }): Promise<void> {
  const participants = bob.getByRole('region', { name: 'Participants' });
  await bob.mouse.move(0, 0);
  await participants.getByRole('button', { name: input.mode === 'every' ? 'Set one owner for every risk' : 'Set owners by risk', exact: true }).click();
  const sheet = bob.getByRole('dialog', { name: 'Set risk owners' });
  await expect(sheet).toBeVisible();
  if (input.mode === 'selected') {
    for (const number of input.riskNumbers ?? []) {
      await sheet.getByRole('checkbox', { name: new RegExp(`^${escapeRegExp(number)} · `) }).check();
    }
  } else {
    await expect(sheet.getByRole('radio', { name: /^Every risk \(\d+\)$/ }), 'Every risk is the one-step default').toHaveAttribute('aria-checked', 'true');
  }
  await choosePerson(bob, sheet, 'Risk owner', input.term, input.name);
  await expect(sheet.getByText(`Selected risk owner: ${input.name}`, { exact: true })).toBeVisible();
  if (input.axeLabel) await expectNoSeriousViolations(bob, input.axeLabel);
  const apply = sheet.getByRole('button', { name: new RegExp(`^Set ${escapeRegExp(input.name)} as risk owner of \\d+ risks?$`) });
  await apply.click();
  await expect(sheet).toBeHidden();
  const toast = keptToastWith(bob, new RegExp(`${escapeRegExp(input.name)} is now the risk owner of \\d+ risks?\\.`));
  await expect(toast, `${input.name} is named, with Undo`).toBeVisible();
  await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect(bob.locator('[data-sonner-toast][data-type="error"]'), 'the nomination raises no danger toast').toHaveCount(0);
}

/**
 * Types `term` (two letters) into the X-40 person picker labelled `label` inside `scope` and chooses the person whose
 * option starts with `name` (a suggested person's option reads `{name} · {part}`).
 */
export async function choosePerson(page: Page, scope: Locator, label: string, term: string, name: string): Promise<void> {
  const picker = scope.getByRole('combobox', { name: label, exact: true });
  await picker.fill(term);
  const option = page.getByRole('listbox', { name: `${label} results` }).getByRole('option', { name: new RegExp(`^${escapeRegExp(name)}\\b`) }).first();
  await expect(option, `${label}: two letters find ${name}`).toBeVisible();
  await option.click();
}

/** Bob releases a ready assessment for response, checking the confirmation's people, and returns once the round is open. */
export async function releaseForResponse(bob: Page, input: { assessmentNumber: string; round: number; people: readonly string[]; message: string }): Promise<void> {
  await expect(bob.getByText('Ready to release for response', { exact: true }), 'the readiness card reads ready').toBeVisible();
  await bob.getByRole('button', { name: 'Release for response', exact: true }).click();
  const dialog = bob.getByRole('dialog', { name: `Release ${input.assessmentNumber} for response?` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('They will read the whole assessment and can respond on their risks:', { exact: true })).toBeVisible();
  for (const person of input.people) {
    await expect(dialog.getByRole('listitem').filter({ hasText: new RegExp(`^${escapeRegExp(person)}`) }), `the confirmation names ${person}`).toHaveCount(1);
  }
  await dialog.getByRole('textbox', { name: 'Message to participants (optional)' }).fill(input.message);
  await dialog.getByRole('button', { name: 'Release for response', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(bob, `${input.assessmentNumber} released for response. Round ${input.round} is open.`)).toBeVisible();
  await expect(bob.getByRole('heading', { level: 2, name: `Round ${input.round} is open for responses`, exact: true })).toBeVisible();
}

/** Bob closes the open round; when someone has not submitted, through the confirmation that names them. */
export async function closeRound(bob: Page, round: number, someoneOutstanding: boolean): Promise<void> {
  await bob.mouse.move(0, 0);
  await bob.getByRole('region', { name: `Round ${round} is open for responses` }).getByRole('button', { name: `Close round ${round}`, exact: true }).click();
  if (someoneOutstanding) {
    const dialog = bob.getByRole('dialog', { name: `Close round ${round}?` });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: `Close round ${round}`, exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await expect(keptToastWith(bob, `Round ${round} closed.`)).toBeVisible();
  await expect(bob.getByRole('heading', { level: 2, name: `Round ${round} closed`, exact: true })).toBeVisible();
}

/* ---- The participant page and the response (17-UI-SPEC §6, §7) ---- */

export const participantPath = (assessmentId: string) => `/app/assessments/${encodeURIComponent(assessmentId)}`;

/** A risk's card on the participant page, by its h3 number. */
export function participantRiskCard(page: Page, riskNumber: string): Locator {
  return page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name: riskNumber, exact: true }) });
}

/**
 * The person's response area on a risk: the card's `Your response` well from 768px, or below it the sheet that
 * `Respond on {risk number}` opens (§7.3). `done` closes the sheet, keeping every value.
 */
export async function openResponseArea(page: Page, riskNumber: string): Promise<{ area: Locator; done: () => Promise<void> }> {
  const card = participantRiskCard(page, riskNumber);
  if (isPhone(page)) {
    await card.getByRole('button', { name: `Respond on ${riskNumber}`, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: `Your response: ${riskNumber}` });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Add a mitigation control', exact: true })).toBeVisible();
    return {
      area: sheet,
      done: async () => {
        await sheet.getByRole('button', { name: 'Done', exact: true }).click();
        await expect(sheet).toBeHidden();
      },
    };
  }
  const area = card.getByRole('region', { name: 'Your response', exact: true });
  await expect(area.getByRole('button', { name: 'Add a mitigation control', exact: true })).toBeVisible();
  return { area, done: async () => undefined };
}

export type ProposedControl = {
  title: string;
  description: string;
  status: 'Existing' | 'Planned';
  /** Two letters of the control owner's name, and the name. */
  ownerTerm: string;
  ownerName: string;
  dueDate?: string;
  evidence?: string;
};

/** Adds the response area's next proposed mitigation control (§7.1, §7.2), its owner found by two letters. */
export async function addProposedControl(page: Page, area: Locator, position: number, control: ProposedControl): Promise<void> {
  await area.getByRole('button', { name: 'Add a mitigation control', exact: true }).click();
  const group = area.getByRole('group', { name: `Proposed mitigation control ${position}`, exact: true });
  await expect(group).toBeVisible();
  await group.getByRole('textbox', { name: 'Control title', exact: true }).fill(control.title);
  await group.getByRole('textbox', { name: 'Description (optional)', exact: true }).fill(control.description);
  if (control.status === 'Planned') await group.getByRole('radio', { name: 'Planned', exact: true }).click();
  await expect(group.getByRole('radio', { name: control.status, exact: true })).toHaveAttribute('aria-checked', 'true');
  await choosePerson(page, group, 'Control owner', control.ownerTerm, control.ownerName);
  await expect(group.getByText(`Selected control owner: ${control.ownerName}`, { exact: true })).toBeVisible();
  if (control.dueDate) await group.getByLabel('Due date', { exact: true }).fill(control.dueDate);
  if (control.evidence) await group.getByRole('textbox', { name: control.status === 'Planned' ? 'Evidence (optional)' : 'Evidence', exact: true }).fill(control.evidence);
}

/** The participant form of the round panel (§6.3). */
export function yourResponsePanel(page: Page, round: number): Locator {
  return page.getByRole('region', { name: `Round ${round}: your response`, exact: true });
}

/** Waits for the latest autosave to land (X-1): `Saved at {time}`, with no save in flight. */
export async function expectResponseSaved(page: Page, round: number): Promise<void> {
  const panel = yourResponsePanel(page, round);
  await expect(panel.getByText(/^Saved at /), 'the response autosaved').toBeVisible();
  await expect(panel.getByText('Saving…', { exact: true }), 'no save is in flight').toHaveCount(0);
}

/** Submits the person's response through the confirmation (§6.4) and waits for the submitted state. */
export async function submitResponse(page: Page, round: number): Promise<void> {
  await expectResponseSaved(page, round);
  const panel = yourResponsePanel(page, round);
  await panel.getByRole('button', { name: 'Submit response', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Submit your response to round ${round}?` });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit response', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(page, `Response submitted for round ${round}.`)).toBeVisible();
  await expect(panel.getByText('You can’t change your response in this round. The Security Analyst decides each proposal after the round closes.', { exact: true })).toBeVisible();
}

/* ---- Notifications (19.1 §3; 17-UI-SPEC §12) ---- */

/**
 * Opens this run's notification from the header's panel in one step; it lands on `destination` and reads it. The panel
 * opens through the guards' hydration-safe click (TE-04).
 */
export async function openNotification(page: Page, sentence: string, destination: RegExp, label: string): Promise<void> {
  await page.goto('/app');
  await expect(page.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
  const panel = await openNotificationPanel(page);
  const link = panel.getByRole('link').filter({ has: page.locator('.notification-item-sentence', { hasText: sentence }) });
  await expect(link, `${label}: the notification reads “${sentence}”`).toHaveCount(1);
  await link.click();
  await expect(page, `${label}: one step lands on the record`).toHaveURL(destination);
  await expect(panel).toHaveCount(0);
}

/** On the Notifications page, this run's notification shows unread, and `Mark as read` marks it read (19.1 §6.1). */
export async function markNotificationRead(page: Page, sentence: string, label: string): Promise<void> {
  await page.goto('/app/notifications');
  const item = page.locator('li.notification-item').filter({ has: page.locator('.notification-item-sentence', { hasText: sentence }) });
  await expect(item, `${label}: “${sentence}” is listed once`).toHaveCount(1);
  await expect(item, `${label}: it shows unread`).toHaveAttribute('data-unread', '');
  await item.getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(item.getByRole('button', { name: 'Mark as unread', exact: true }), `${label}: it shows read`).toBeVisible();
  await expect(item, `${label}: it is no longer unread`).not.toHaveAttribute('data-unread', '');
}

/** Today plus `days`, as the UTC calendar date a date input takes. */
export function isoDateFromToday(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
