import { expect, test, type Page } from '@playwright/test';
import { acceptanceRecordsOf, completeRiskForRelease, confirmRemainingToastText, expectDecisionRecorded, releaseThroughAcceptance } from '../helpers/assessment-release';
import { createSubmittedRequest } from '../helpers/requests';
import { expectRequestorShell, signIn } from './lib/keycloak';
import { contextOptions, persona, requiredSecret, resolveTarget, runId } from './lib/targets';

/*
 * Showcase scenario 4 (SCEN-04), as far as merged CSRM workflow goes (03-CONTEXT D-08): Jane requests an assessment
 * and answers the questionnaire, Bob has the AI draft the assessment, completes the Risks naming Jane the risk owner of
 * each with his recommendation, confirms each AI proposal, marks the assessment reviewed and submits it for acceptance;
 * Jane accepts each risk and records her decisions in one confirmation; Bob releases the assessment and closes the
 * request, and Jane reads it. The AI never releases anything: submission stays blocked until a Security Analyst has
 * reviewed every proposal, and only the risk owner decides (CSRM Phase 17.1, plan 17.1-18, through the CSRM helpers).
 */
const target = resolveTarget(process.env);
const password = requiredSecret(process.env, 'SHOWCASE_PERSONA_PASSWORD');
const jane = persona('jane.doe');
const bob = persona('bob.doe');
const dana = persona('dana.ortiz');

/** Answers every open question on the Requestor's questionnaire, whatever the provider asked. */
async function answerEveryQuestion(page: Page): Promise<void> {
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: 'Submit questionnaire' })).toBeEnabled();
  await expect(main.getByRole('textbox').first()).toBeEditable();
  // A conditional question appears after its trigger is answered, so the form is walked until nothing is open.
  for (let pass = 0; pass < 4; pass += 1) {
    let answered = 0;
    for (const group of await main.locator('fieldset:has(input[type="radio"])').all()) {
      if (await group.locator('input[type="radio"]:checked').count() === 0) { await group.getByRole('radio').first().check(); answered += 1; }
    }
    // A Multi select question is a group of checkboxes; one choice answers it.
    for (const group of await main.locator('fieldset').filter({ has: page.getByRole('checkbox') }).all()) {
      if (await group.getByRole('checkbox', { checked: true }).count() === 0) { await group.getByRole('checkbox').first().check(); answered += 1; }
    }
    for (const box of await main.getByRole('textbox').all()) {
      if (await box.isEditable() && await box.inputValue() === '') { await box.fill('Reviewed by the service owner; access is limited and logged.'); answered += 1; }
    }
    // A Date question is not a textbox.
    for (const date of await main.locator('input[type="date"]').all()) {
      if (await date.isEditable() && await date.inputValue() === '') { await date.fill('2026-12-01'); answered += 1; }
    }
    if (answered === 0) return;
  }
}

test('Assessment @browser-only: request, questionnaire, AI proposals confirmed by a Security Analyst, release', async ({ browser }) => {
  test.setTimeout(900_000);
  const id = runId();
  const title = `Customer self-service portal ${id}`;
  const asset = `Self-service knowledge base ${id}`;
  const requestor = await (await browser.newContext(contextOptions(target))).newPage();
  const analyst = await (await browser.newContext(contextOptions(target))).newPage();
  const admin = await (await browser.newContext(contextOptions(target))).newPage();
  let requestId = '';
  let requestNumber = '';

  // The AI provider is approved up to Internal (CSRM_AI_DATA_CLASSIFICATION_CEILING), and CSRM refuses to send it the
  // seeded Restricted asset. The scenario's service therefore holds an asset classified Internal.
  await test.step(`${dana.displayName} registers the service's information asset, classified Internal`, async () => {
    await signIn(admin, target, dana.username, password);
    await admin.goto('/app/admin/information-assets/new');
    await admin.getByLabel('Name').fill(asset);
    await admin.getByLabel('Description').fill('How-to articles and service status for the customer self-service portal.');
    await admin.getByLabel('Data classification').selectOption('Internal');
    await admin.getByRole('button', { name: 'Create Information Asset' }).click();
    await expect(admin.getByText('Information Asset created.')).toBeVisible();
  });

  await test.step(`${jane.displayName} requests an assessment`, async () => {
    await signIn(requestor, target, jane.username, password);
    await expectRequestorShell(requestor);
    ({ documentId: requestId, requestNumber } = await createSubmittedRequest(requestor,
      { title, assessmentType: 'Project', businessCriticality: 'High', dueDate: null, informationAsset: asset }));
  });

  const analystRequest = () => `/app/review/requests/${encodeURIComponent(requestId)}`;
  let questionnaireId = '';
  await test.step(`${bob.displayName} picks up the request, generates the questionnaire and releases it`, async () => {
    await signIn(analyst, target, bob.username, password);
    await analyst.goto(analystRequest());
    await expect(analyst.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await analyst.getByRole('button', { name: `Pick up ${requestNumber}`, exact: true }).click();
    await analyst.getByRole('button', { name: 'Generate questionnaire' }).click();
    const opened = analyst.getByRole('link', { name: 'Review generated questionnaire' })
      .or(analyst.getByRole('region', { name: 'Request relationships' }).getByRole('link', { name: /^QNR-/ }));
    await expect(opened.first()).toBeVisible({ timeout: 60_000 });
    questionnaireId = decodeURIComponent((await opened.first().getAttribute('href'))!.split('/').at(-1)!);
    await analyst.goto(`/app/review/questionnaires/${encodeURIComponent(questionnaireId)}`);
    await analyst.getByRole('region', { name: 'Questionnaire governance' }).getByRole('button', { name: 'Release questionnaire' }).click();
    const release = analyst.getByRole('alertdialog', { name: 'Release this questionnaire?' });
    await release.getByRole('button', { name: 'Release questionnaire' }).click();
    await expect(release).toBeHidden();
  });

  await test.step(`${jane.displayName} answers the questionnaire and submits it`, async () => {
    await requestor.goto(`/app/questionnaires/${encodeURIComponent(questionnaireId)}`);
    await answerEveryQuestion(requestor);
    await requestor.getByRole('button', { name: 'Submit questionnaire' }).click();
    // The dialog opens only once every required question is answered; otherwise the form lists what is left.
    await expect(requestor.getByRole('region', { name: 'Questionnaire validation guidance' }), 'every required question is answered').toHaveCount(0);
    await requestor.getByRole('alertdialog', { name: 'Submit this questionnaire?' }).getByRole('button', { name: 'Submit questionnaire' }).click();
    await expect(requestor.getByText('Questionnaire submitted.')).toBeVisible();
  });

  await test.step('The AI drafts the assessment for the Security Analyst', async () => {
    await analyst.goto(analystRequest());
    await analyst.getByRole('button', { name: 'Generate assessment draft' }).click();
    const draft = analyst.getByRole('link', { name: 'Open assessment draft' });
    // The card stops checking after 30 seconds and a real provider can take longer, so the analyst checks again.
    const checkAgain = analyst.getByRole('button', { name: 'Check again' });
    const failed = analyst.getByRole('alert').filter({ hasText: 'Draft generation failed' });
    for (let check = 0; check < 8 && !await draft.isVisible(); check += 1) {
      await expect(draft.or(checkAgain).or(failed).first()).toBeVisible({ timeout: 45_000 });
      if (await failed.isVisible()) throw new Error(`The AI draft failed: ${await failed.innerText()}`);
      if (await checkAgain.isVisible()) await checkAgain.click();
    }
    await expect(draft).toBeVisible();
    await analyst.goto((await draft.getAttribute('href'))!);
    await expect(analyst.getByRole('region', { name: 'AI generation' })).toContainText(`Generated with AI at the request of ${bob.displayName}`);
    await expect(analyst.getByText('Draft', { exact: true }).first()).toBeVisible();
  });

  await test.step(`${bob.displayName} completes the Risks, naming ${jane.displayName} the risk owner of each with his recommendation`, async () => {
    await analyst.getByRole('combobox', { name: 'Overall control effectiveness' }).selectOption('Partially Effective');
    await analyst.getByRole('button', { name: 'Save assessment' }).click();
    await expect(analyst.getByText(/^Assessment details saved at /)).toBeVisible();
    const riskForms = analyst.getByRole('region', { name: 'Identified Risks' }).locator('form');
    await expect(riskForms.first(), 'the AI draft proposes at least one Risk').toBeVisible();
    const risks = await riskForms.count();
    for (let index = 0; index < risks; index += 1) await completeRiskForRelease(analyst, index, 'Accept');
  });

  const outstanding = () => analyst.getByRole('region', { name: 'Review and submit', exact: true }).getByRole('list', { name: /^\d+ of \d+ requirements met$/ });
  await test.step('Submission waits while any AI proposal is unreviewed', async () => {
    await analyst.reload();
    await expect(outstanding()).toContainText('Review of AI proposals');
    await expect(analyst.getByText('Mark it reviewed once the other requirements are met.', { exact: true })).toBeVisible();
    await expect(analyst.getByRole('button', { name: 'Mark reviewed', exact: true })).toHaveCount(0);
  });

  await test.step(`${bob.displayName} confirms each AI proposal`, async () => {
    const confirmRemaining = analyst.getByRole('button', { name: /^Confirm remaining \(\d+\)/ });
    for (let pass = 0; pass < 20 && await confirmRemaining.count() > 0; pass += 1) {
      const confirm = confirmRemaining.first();
      const name = String(await confirm.getAttribute('aria-label'));
      await confirm.click();
      const toast = await expectDecisionRecorded(analyst, confirmRemainingToastText(name), name);
      await expect(analyst.getByRole('button', { name, exact: true })).toHaveCount(0);
      const close = toast.locator('[data-close-button]');
      if (await close.count()) await close.click();
    }
    await expect(confirmRemaining).toHaveCount(0);
    await analyst.reload();
    await expect(outstanding().getByRole('listitem'), 'every requirement is met but the review').toHaveText(['Marked reviewed']);
  });

  await test.step(`${bob.displayName} submits the assessment, ${jane.displayName} decides each risk, and ${bob.displayName} releases it and closes the request`, async () => {
    const records = await acceptanceRecordsOf(analyst);
    await releaseThroughAcceptance({ analyst, deciders: [requestor] }, records);
    await expect(analyst.locator('.page-header [data-slot="badge"]')).toHaveText('Released');
  });

  await test.step(`${jane.displayName} reads the released assessment`, async () => {
    await requestor.goto('/app');
    const released = requestor.getByRole('region', { name: 'Released assessments', exact: true }).getByRole('listitem').filter({ hasText: title });
    await expect(released).toHaveCount(1);
    await released.getByRole('link', { name: /ASM-\d{4}-/ }).click();
    await expect(requestor).toHaveURL(/\/app\/assessments\/[^/]+$/);
    await expect(requestor.getByText('This is the released risk assessment. The request is closed.', { exact: true })).toBeVisible();
    await expect(requestor.getByRole('button', { name: /save|release/i })).toHaveCount(0);
    await requestor.goto(`/app/requests/${encodeURIComponent(requestId)}`);
    await expect(requestor.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Closed$/ }).first(), 'the request reads Closed').toBeVisible();
  });

  await requestor.context().close();
  await analyst.context().close();
});
