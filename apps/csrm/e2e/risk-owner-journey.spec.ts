import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { strapiHealthUrl } from './harness-urls';
import { signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { escapeRegExp, expectApiRefusals, expectNotFoundFor, expectNotFoundForMaya, rileyChen, type GuardedRecords, type GuardedStage } from './helpers/journey-guards';
import {
  addProposedControl,
  arrangeConfirmedDraft,
  closeActors,
  closeRound,
  createInternetFacingSystem,
  dismissSuggestions,
  editorRiskCard,
  editorRisks,
  expectAccessible,
  expectResidual,
  isoDateFromToday,
  isPhone,
  nominateRiskOwner,
  newActorPage,
  openNotification,
  openResponseArea,
  participantPath,
  participantRiskCard,
  raiseRequestNamingSystem,
  releaseForResponse,
  residualOf,
  runStamp,
  setResidual,
  submitResponse,
  keptToastWith,
  yourResponsePanel,
} from './helpers/response-journey';

/*
 * The post-demo journey (Phase 17, plan 17-19; D-76; SC6; the ROADMAP's post-demo journey), built in slices: Phase 17's
 * slice here, then Phase 17.1's, 17.2's and Phase 20's, each appended where the marked comment below says. One journey
 * function runs as two tests in the desktop project, at 1440x900 and at 375x812, each opening every actor's own context
 * at its viewport (Phase 19.1 ruling 2: playwright.config.ts is a fixed lms input and is unchanged). Every slice reads
 * its width from `ctx.viewport`, never from the project's viewport, which is 1440 in the desktop project.
 *
 * The people (D-67): Jane Doe raises the request (the Requestor), Bob Doe assesses it (the Security Analyst), Riley
 * Chen owns two of its risks (17-02's Payroll Manager persona) and Maya Requestor is unrelated. Each test creates its
 * own records, run-unique per width (D-68). After every step that changes the assessment's stage, Maya is refused in
 * the UI and the API, Riley reads nothing before release for response and may respond only on their own risks, and
 * Bob has no response of his own (D-24, D-32, D-37).
 */

export type JourneyRisk = { id: string; number: string; residualRating: string };

export type JourneyContext = {
  viewport: { width: number; height: number };
  actors: { jane: Page; bob: Page; riley: Page; maya: Page };
  records: {
    suffix: string;
    requestTitle: string;
    requestNumber: string;
    requestId: string;
    assessmentId: string;
    assessmentNumber: string;
    risks: { ownerAccept: JourneyRisk; ownerTreat: JourneyRisk; requestorOnly: JourneyRisk[] };
    roundNumber: number;
    plannedControlLabel: string;
  };
  api: APIRequestContext;
};

/** Each slice's time budget, in order; a later phase appends its own slice's budget. */
export const JOURNEY_SLICE_BUDGETS_MS: number[] = [600_000];

const internetStatement = 'Internet exposure may increase the likelihood of unauthorised access to the service.';
const thirdPartyStatement = 'Third-party dependency may reduce direct control over service resilience and information protection.';
const reconciliationControl = 'Daily payment file reconciliation';
const fileSigningControl = 'Payment file signing';

function guarded(ctx: JourneyContext): GuardedRecords {
  return {
    assessmentId: ctx.records.assessmentId,
    assessmentNumber: ctx.records.assessmentNumber,
    requestTitle: ctx.records.requestTitle,
    riskId: ctx.records.risks.ownerTreat.id,
    notRileysRiskId: ctx.records.risks.requestorOnly[0].id,
  };
}

/**
 * The negatives at a stage change: Maya in the UI (the in-shell not-found page, nothing in her lists, Home,
 * notifications or quick find) and in the API (404), Riley 404 before the gate, then on a save 403
 * RESPONSE_NOT_PERMITTED naming Jane's risk, 409 RESPONSE_ALREADY_SUBMITTED once he has submitted and 409
 * RESPONSE_ROUND_NOT_OPEN with the Security Analyst, and Bob 403 NOT_A_PARTICIPANT on my_response.
 */
async function expectRefusedAtStage(ctx: JourneyContext, stage: GuardedStage, label: string, options: { rileyHasSubmitted?: boolean } = {}): Promise<void> {
  await expectApiRefusals(ctx.api, guarded(ctx), stage, label, options);
  await expectNotFoundForMaya(ctx.actors.maya, guarded(ctx), label);
}

/** Bob, who takes no part, sees no response panel and no response area on the editor (D-37; 17-UI-SPEC §5.3). */
async function expectBobHasNoResponse(bob: Page, label: string): Promise<void> {
  await expect(bob.getByRole('heading', { name: /^Round \d+: your response$/ }), `${label}: Bob has no Your response panel`).toHaveCount(0);
  await expect(bob.getByRole('heading', { name: 'Your response', exact: true }), `${label}: Bob has no response area on any risk`).toHaveCount(0);
}

const editorPath = (ctx: JourneyContext) => `/app/review/assessments/${encodeURIComponent(ctx.records.assessmentId)}`;

/*
 * PD17-01 to PD17-04. Jane raises a UAT-A-like Project request; Bob picks it up, generates and releases its
 * questionnaire; Jane answers; Bob drafts and confirms the assessment, dismisses the AI suggestions on the two risks he
 * will give Riley, and sets their residual ratings: the Third-Party Dependency risk (the accept risk) Possible × Moderate,
 * and the Internet Exposure risk (the treat risk) Unlikely × Minor, Low.
 */
export async function sliceRaiseAndAssess(ctx: JourneyContext): Promise<void> {
  const { bob, jane, riley } = ctx.actors;
  const system = `Payroll file transfer ${ctx.records.suffix}`;

  await test.step('PD17-01 Bob records the internet-facing system the request names', async () => {
    await createInternetFacingSystem(bob, system);
  });

  await test.step('PD17-02 Jane raises a Project request, and Bob picks it up, asks and drafts', async () => {
    const drafted = await arrangeConfirmedDraft({
      jane,
      bob,
      title: ctx.records.requestTitle,
      label: 'PD17-02',
      // Assessment type Project: Phase 20's final slice finds the treated risk in the register's Project view.
      raise: (page) => raiseRequestNamingSystem(page, { title: ctx.records.requestTitle, system, assessmentType: 'Project' }),
    });
    ctx.records.requestNumber = drafted.requestNumber;
    ctx.records.requestId = drafted.documentId;
    ctx.records.assessmentId = drafted.assessmentId;
    ctx.records.assessmentNumber = drafted.assessmentNumber;
  });

  await test.step('PD17-03 Bob sets the two risks’ residual ratings before nomination', async () => {
    const risks = await editorRisks(bob);
    const treat = bob.locator('[data-risk-card]').filter({ hasText: internetStatement });
    const accept = bob.locator('[data-risk-card]').filter({ hasText: thirdPartyStatement });
    await expect(treat, 'the draft proposes the Internet Exposure risk').toHaveCount(1);
    await expect(accept, 'the draft proposes the Third-Party Dependency risk').toHaveCount(1);
    const idOf = async (card: typeof treat) => decodeURIComponent(String(await card.getAttribute('id')).replace(/^risk-/, ''));
    const treatId = await idOf(treat);
    const acceptId = await idOf(accept);

    await dismissSuggestions(bob, treat);
    await dismissSuggestions(bob, accept);
    await setResidual(bob, treat, { likelihood: 'Unlikely', consequence: 'Minor', rating: 'Low' }, 'PD17-03 the treat risk');
    await bob.reload();
    await expect(bob.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
    await expectResidual(editorRiskCard(bob, treatId), { likelihood: 'Unlikely', consequence: 'Minor', rating: 'Low' }, 'PD17-03 the treat risk is Unlikely × Minor, Low');
    await expectResidual(editorRiskCard(bob, acceptId), { likelihood: 'Possible', consequence: 'Moderate', rating: 'Moderate' }, 'PD17-03 the accept risk is Possible × Moderate, Moderate');
    await expect(editorRiskCard(bob, acceptId).getByRole('combobox', { name: 'Treatment action' }), 'PD17-03 the accept risk is accepted').toHaveValue('Accept');
    await expect(editorRiskCard(bob, acceptId).getByText(/^Selected control: /), 'PD17-03 the accept risk carries no planned control').toHaveCount(0);

    const numberOf = (id: string) => risks.find((risk) => risk.id === id)?.number ?? '';
    ctx.records.risks.ownerTreat = { id: treatId, number: numberOf(treatId), residualRating: 'Low' };
    ctx.records.risks.ownerAccept = { id: acceptId, number: numberOf(acceptId), residualRating: 'Moderate' };
    ctx.records.risks.requestorOnly = [];
    for (const risk of risks.filter((candidate) => candidate.id !== treatId && candidate.id !== acceptId)) {
      ctx.records.risks.requestorOnly.push({ ...risk, residualRating: (await residualOf(editorRiskCard(bob, risk.id))).rating });
    }
    expect(ctx.records.risks.requestorOnly.length, 'PD17-03 the draft holds risks Jane keeps').toBeGreaterThan(0);
    for (const risk of [ctx.records.risks.ownerTreat, ctx.records.risks.ownerAccept]) expect(risk.number).toMatch(/^RSK-/);
  });

  await test.step('PD17-04 before nomination nobody else reads the draft', async () => {
    await riley.goto(participantPath(ctx.records.assessmentId));
    await expect(riley.getByRole('main').getByRole('heading', { level: 1, name: 'Page not found', exact: true }), 'PD17-04 (before nomination) Riley gets the in-shell not-found page').toBeVisible();
    await expectRefusedAtStage(ctx, 'not-shared', 'PD17-04 (before nomination)');
  });
}

/*
 * PD17-05 to PD17-07. Bob sets Jane as owner of every risk in one step, then names Riley on the two risks, and releases
 * the assessment for response; round 1 opens.
 */
export async function sliceNominateAndRelease(ctx: JourneyContext): Promise<void> {
  const { bob } = ctx.actors;
  const { ownerAccept, ownerTreat } = ctx.records.risks;

  await test.step('PD17-05 Bob sets Jane as owner of every risk in one step', async () => {
    await bob.goto(editorPath(ctx));
    await expect(bob.getByRole('heading', { level: 2, name: 'Participants', exact: true })).toBeVisible();
    await nominateRiskOwner(bob, { mode: 'every', term: 'Ja', name: 'Jane Doe', axeLabel: 'PD17-05 the nomination sheet' });
  });

  await test.step('PD17-06 Bob names Riley Chen risk owner of the two risks', async () => {
    await nominateRiskOwner(bob, { mode: 'selected', term: 'Ri', name: 'Riley Chen', riskNumbers: [ownerAccept.number, ownerTreat.number] });
    await bob.reload();
    await expect(bob.getByText('Ready to release for response', { exact: true }), 'PD17-06 the readiness card reads ready').toBeVisible();
  });

  /*
   * TE-01: Riley is now a nominated risk owner, and still reads nothing before release for response (SC2; N3): the
   * not-found page on the assessment and its report, nothing in his My risk assessments, Home, notifications or quick
   * find, and the missing record's 404 in the API. PD17-04 ran before he was named, so only this step proves it.
   */
  await test.step('PD17-06b nominated but not yet released for response, Riley reads nothing', async () => {
    await expectNotFoundFor(ctx.actors.riley, rileyChen, guarded(ctx), 'PD17-06b');
    await expectRefusedAtStage(ctx, 'not-shared', 'PD17-06b');
  });

  await test.step('PD17-07 Bob releases the assessment for response, naming who reads it', async () => {
    await releaseForResponse(bob, {
      assessmentNumber: ctx.records.assessmentNumber,
      round: 1,
      people: ['Jane Doe · Requestor', 'Riley Chen · Risk owner of 2 risks'],
      message: 'Tell me which controls you have or plan on your risks.',
    });
    ctx.records.roundNumber = 1;
    await expectBobHasNoResponse(bob, 'PD17-07');
    await expectRefusedAtStage(ctx, 'released-for-response', 'PD17-07');
  });
}

/*
 * PD17-08 to PD17-11. Riley opens the assessment from a notification and from My risk assessments, reads it whole with
 * a response area only on their own two risks, and comments on the accept risk. Jane proposes two mitigation controls
 * on the treat risk (an Existing reconciliation control and a Planned file-signing control), each owner found by two
 * letters, through the sheet at 375. Both submit.
 */
export async function sliceRespond(ctx: JourneyContext): Promise<void> {
  const { jane, riley } = ctx.actors;
  const { ownerAccept, ownerTreat, requestorOnly } = ctx.records.risks;
  const round = ctx.records.roundNumber;
  const record = `${ctx.records.assessmentNumber} · ${ctx.records.requestTitle}`;
  const page = new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}(#your-response)?$`);

  await test.step('PD17-08 Riley is asked as a risk owner and opens the assessment from the notification', async () => {
    await openNotification(riley, `A Security Analyst asked for your response as a risk owner: ${record}`, page, 'PD17-08');
    await expect(riley.getByRole('heading', { level: 1, name: 'Risk assessment', exact: true })).toBeVisible();
  });

  await test.step('PD17-09 Riley finds it in My risk assessments and reads the whole assessment, released for response', async () => {
    await riley.goto(`/app/assessments?q=${encodeURIComponent(ctx.records.assessmentNumber)}`);
    const main = riley.getByRole('main');
    // The list renders its table from 768px and its cards below, so each fact is read where it shows.
    await expect(main.getByRole('link', { name: ctx.records.assessmentNumber, exact: true }).filter({ visible: true }).first(), 'PD17-09 the assessment is listed').toBeVisible();
    await expect(main.getByText(/Risk owner · 2 risks$/).filter({ visible: true }).first(), 'PD17-09 Riley’s part').toBeVisible();
    await expect(main.locator('[data-slot="badge"]').filter({ hasText: /^Released for response$/ }).filter({ visible: true }).first(), 'PD17-09 the stage').toBeVisible();
    await main.getByRole('link', { name: `Respond to round ${round}`, exact: true }).filter({ visible: true }).first().click();
    await expect(riley).toHaveURL(page);

    await expect(riley.getByText('Your part: Risk owner', { exact: true }), 'PD17-09 Riley’s part on the page').toBeVisible();
    await expect(riley.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Released for response$/ }).first(), 'PD17-09 the stage badge').toBeVisible();
    await expect(riley.getByText(`Round ${round} is open. Read the whole assessment, then tell the Security Analyst which controls you have or plan on your 2 risks. Nothing here is final.`, { exact: true })).toBeVisible();
    for (const risk of [ownerAccept, ownerTreat]) {
      const card = participantRiskCard(riley, risk.number);
      await expect(card.getByText('Your risk', { exact: true }), `PD17-09 ${risk.number} is Riley’s risk`).toBeVisible();
      await expect(card.getByRole('heading', { name: 'Your response', exact: true }), `PD17-09 Riley may respond on ${risk.number}`).toBeVisible();
    }
    for (const risk of requestorOnly) {
      const card = participantRiskCard(riley, risk.number);
      await expect(card, `PD17-09 Riley reads ${risk.number} too`).toBeVisible();
      await expect(card.getByRole('heading', { name: 'Your response', exact: true }), `PD17-09 Riley has no response area on Jane’s ${risk.number}`).toHaveCount(0);
      await expect(card.getByText('Your risk', { exact: true })).toHaveCount(0);
    }
    await expectAccessible(riley, 'PD17-09 the participant page, released for response');

    // TE-02 (D-25; N5): Riley is not the Requestor, so the request is named but never linked, and its page is not found.
    const summary = riley.getByRole('region', { name: 'Request summary', exact: true });
    await expect(summary.getByText(ctx.records.requestNumber, { exact: true }), 'PD17-09 the request summary names the request').toBeVisible();
    await expect(summary.getByRole('link'), 'PD17-09 Riley’s request summary has no link').toHaveCount(0);
    await riley.goto(`/app/requests/${encodeURIComponent(ctx.records.requestId)}`);
    await expect(riley.getByRole('main').getByRole('heading', { level: 1, name: 'Page not found', exact: true }), 'PD17-09 Riley gets the in-shell not-found page for the request').toBeVisible();
    await expect(riley.getByRole('main'), 'PD17-09 nothing of the request shows').not.toContainText(ctx.records.requestTitle);
    await riley.goto(participantPath(ctx.records.assessmentId));
    await expect(riley.getByText('Your part: Risk owner', { exact: true }), 'PD17-09 Riley is back on the assessment').toBeVisible();
  });

  await test.step('PD17-10 Riley comments on the accept risk and submits', async () => {
    const { area, done } = await openResponseArea(riley, ownerAccept.number);
    await area.getByRole('textbox', { name: 'Comment for the Security Analyst (optional)', exact: true })
      .fill('Supplier assurance is reviewed each quarter; I accept the moderate residual risk.');
    await done();
    await submitResponse(riley, round);
  });

  // TE-03: once Riley has submitted, the round is still open: the guards hold, and his save is refused as submitted.
  await test.step('PD17-10b after Riley submits, the guards hold and his save is refused as already submitted', async () => {
    await expectRefusedAtStage(ctx, 'released-for-response', 'PD17-10b', { rileyHasSubmitted: true });
  });

  await test.step('PD17-11 Jane proposes two mitigation controls on the treat risk and submits', async () => {
    await jane.goto(participantPath(ctx.records.assessmentId));
    await expect(jane.getByText('Your part: Requestor · Risk owner', { exact: true })).toBeVisible();
    await expect(yourResponsePanel(jane, round)).toBeVisible();
    const { area, done } = await openResponseArea(jane, ownerTreat.number);
    await expect(area.getByText(`No response on ${ownerTreat.number} yet`, { exact: true })).toBeVisible();
    await addProposedControl(jane, area, 1, {
      title: reconciliationControl,
      description: 'Finance reconciles each payment file against the approved pay run before upload.',
      status: 'Existing',
      ownerTerm: 'Ja',
      ownerName: 'Jane Doe',
      evidence: 'The daily reconciliation report, signed off by the payroll lead.',
    });
    await addProposedControl(jane, area, 2, {
      title: fileSigningControl,
      description: 'Sign each payment file so the bank rejects an altered one.',
      status: 'Planned',
      ownerTerm: 'Ri',
      ownerName: 'Riley Chen',
      dueDate: isoDateFromToday(120),
    });
    if (isPhone(jane)) await expectAccessible(jane, 'PD17-11 the response sheet at 375');
    await done();
    await submitResponse(jane, round);
    await expectAccessible(jane, 'PD17-11 the participant page after Jane submits');
  });
}

/*
 * PD17-12 to PD17-15. Bob is told of the responses, closes round 1, adds Jane's planned file-signing control to the treat
 * risk from the library and rejects the reconciliation control with a reason, then asks the AI to reassess the treat
 * risk's residual risk and confirms each unit: it stays Low, citing the planned control.
 */
export async function sliceDecideAndReassess(ctx: JourneyContext): Promise<void> {
  const { bob, jane } = ctx.actors;
  const { ownerTreat } = ctx.records.risks;
  const round = ctx.records.roundNumber;
  const record = `${ctx.records.assessmentNumber} · ${ctx.records.requestTitle}`;

  await test.step('PD17-12 Bob is told Riley submitted and opens the assessment', async () => {
    await openNotification(bob, `Riley Chen submitted a response to round ${round}: ${record}`, new RegExp(`${escapeRegExp(editorPath(ctx))}(#participants)?$`), 'PD17-12');
    await expect(bob.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
    await expectBobHasNoResponse(bob, 'PD17-12');
  });

  await test.step('PD17-13 Bob closes round 1', async () => {
    await closeRound(bob, round, false);
    await expectRefusedAtStage(ctx, 'with-security-analyst', 'PD17-13');
  });

  await test.step('PD17-14 Bob adds the planned control from the library and rejects the existing one with a reason', async () => {
    await bob.goto(editorPath(ctx));
    const card = editorRiskCard(bob, ownerTreat.id);
    const responses = card.getByRole('region', { name: 'Responses', exact: true });
    await expect(responses).toBeVisible();
    const signing = responses.getByRole('article', { name: fileSigningControl, exact: true });
    const reconciliation = responses.getByRole('article', { name: reconciliationControl, exact: true });
    await expect(signing.getByText('Awaiting decision', { exact: true })).toBeVisible();
    await expect(reconciliation.getByText('Awaiting decision', { exact: true })).toBeVisible();

    await bob.mouse.move(0, 0);
    await signing.getByRole('button', { name: `Add to ${ownerTreat.number}`, exact: true }).click();
    const addForm = bob.getByRole('form', { name: `Add to ${ownerTreat.number}`, exact: true });
    await expect(addForm).toBeVisible();
    const control = addForm.getByRole('combobox', { name: 'Control', exact: true });
    await control.fill('8.24');
    const option = bob.getByRole('option', { name: /^8\.24 · Use of cryptography/ }).first();
    await expect(option).toBeVisible();
    ctx.records.plannedControlLabel = String(await option.getAttribute('aria-label'));
    await option.click();
    await expect(addForm.getByRole('radio', { name: 'Planned', exact: true }), 'PD17-14 the add form keeps the proposal’s status').toHaveAttribute('aria-checked', 'true');
    await addForm.getByRole('button', { name: `Add to ${ownerTreat.number}`, exact: true }).click();
    await expect(keptToastWith(bob, new RegExp(`Use of cryptography added to ${escapeRegExp(ownerTreat.number)}\\.`)), 'PD17-14 the control is added').toBeVisible();
    await expect(signing.getByText(/^Added as .*Use of cryptography/).first(), 'PD17-14 the decision note').toBeVisible();

    await reconciliation.getByRole('button', { name: 'Reject', exact: true }).click();
    await reconciliation.getByRole('textbox', { name: 'Reason', exact: true }).fill('Reconciliation finds an altered file only after the bank has paid it.');
    await reconciliation.getByRole('button', { name: 'Reject proposal', exact: true }).click();
    await expect(keptToastWith(bob, 'Proposal rejected.')).toBeVisible();
    await expect(reconciliation.getByText(/^Rejected/).first(), 'PD17-14 the rejection note').toBeVisible();
    await expect(bob.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);

    await bob.reload();
    const controls = editorRiskCard(bob, ownerTreat.id).getByRole('region', { name: `Mitigation controls for ${ownerTreat.number}` });
    await expect(controls.getByText(`From Jane Doe’s response, round ${round}`, { exact: true }), 'PD17-14 the added control names its source').toBeVisible();
  });

  await test.step('PD17-15 Bob reassesses the treat risk’s residual risk and confirms each unit', async () => {
    const card = editorRiskCard(bob, ownerTreat.id);
    await bob.mouse.move(0, 0);
    await card.getByRole('button', { name: `Reassess residual risk: ${ownerTreat.number}`, exact: true }).click();
    const form = bob.getByRole('dialog', { name: `Reassess residual risk: ${ownerTreat.number}`, exact: true });
    await expect(form).toBeVisible();
    await form.getByRole('button', { name: 'Reassess', exact: true }).click();
    await expect(form).toBeHidden();

    const section = card.getByRole('region', { name: 'Residual reassessment', exact: true });
    // The comparison lays out as a table from 768px and as cards below, so only the shown controls are counted.
    const confirms = section.getByRole('button', { name: new RegExp(`^Confirm: .+ on ${escapeRegExp(ownerTreat.number)}$`) }).filter({ visible: true });
    await expect(confirms.first(), 'PD17-15 the reassessment proposes its changes').toBeVisible({ timeout: 60_000 });
    await expect(section.getByRole('list', { name: new RegExp(`^Sources for Residual rating rationale on ${escapeRegExp(ownerTreat.number)}$`) }), 'PD17-15 the rationale cites the planned control under Sources')
      .toContainText('Use of cryptography');
    await expect(section.getByText(/^Counts these planned controls as in place: .*Use of cryptography.*\.$/).filter({ visible: true }).first(), 'PD17-15 the planned control counts as in place').toBeVisible();
    for (let pass = 0; pass < 4; pass += 1) {
      const before = await confirms.count();
      if (before === 0) break;
      await confirms.first().click();
      await expect(confirms, 'PD17-15 each unit is confirmed on its own').toHaveCount(before - 1);
    }
    await expect(confirms).toHaveCount(0);
    await expect(bob.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);

    await bob.reload();
    await expectResidual(editorRiskCard(bob, ownerTreat.id), { likelihood: 'Rare', consequence: 'Minor', rating: 'Low' }, 'PD17-15 the residual stays Low, one likelihood step lower with the planned control');
    ctx.records.risks.ownerTreat.residualRating = 'Low';
  });

  await test.step('PD17-16 Jane reads the assessment with the Security Analyst', async () => {
    await jane.goto(participantPath(ctx.records.assessmentId));
    await expect(jane.getByText('The Security Analyst is deciding the responses and may still change this assessment. You’ll be told when there’s more to do.', { exact: true })).toBeVisible();
    await expectAccessible(jane, 'PD17-16 the participant page, with the Security Analyst');
    await expectRefusedAtStage(ctx, 'with-security-analyst', 'PD17-16');
  });
}

test.describe('Post-demo risk-owner journey @journey', () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    test(`the risk owner journey at ${viewport.width} @journey`, async ({ browser, request }) => {
      test.setTimeout(JOURNEY_SLICE_BUDGETS_MS.reduce((a, b) => a + b, 0));
      const health = await request.get(strapiHealthUrl);
      if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
      const suffix = runStamp(viewport);
      const actors = {
        jane: await newActorPage(browser, viewport),
        bob: await newActorPage(browser, viewport),
        riley: await newActorPage(browser, viewport),
        maya: await newActorPage(browser, viewport),
      };
      const noRisk: JourneyRisk = { id: '', number: '', residualRating: '' };
      const ctx: JourneyContext = {
        viewport,
        actors,
        records: {
          suffix,
          requestTitle: `Payroll file signing ${suffix}`,
          requestNumber: '',
          requestId: '',
          assessmentId: '',
          assessmentNumber: '',
          risks: { ownerAccept: { ...noRisk }, ownerTreat: { ...noRisk }, requestorOnly: [] },
          roundNumber: 0,
          plannedControlLabel: '',
        },
        api: request,
      };
      try {
        // Each person signs in once in their own context: Riley Chen through 17-02's persona sign-in.
        await signInAs(actors.jane, 'Requestor');
        await signInAs(actors.bob, 'Security Analyst');
        await signInAsPersona(actors.riley, 'Payroll Manager');
        await signInAs(actors.maya, 'Secondary Requestor');
        await sliceRaiseAndAssess(ctx);
        await sliceNominateAndRelease(ctx);
        await sliceRespond(ctx);
        await sliceDecideAndReassess(ctx);
        /*
         * Phase 17.1 appends its slices here, from submitFinalAssessment on (Bob submits the final assessment, then the
         * risk owners' decisions; 17.1-CONTEXT D-69: the planned control sits on ownerTreat and ownerAccept has none;
         * Riley's risks end Moderate and Low). Phase 17.2 inserts its contest after submitFinalAssessment, and Phase 20
         * appends the treatment tracking, finding the treated risk in the register's Project view.
         */
      } finally {
        await closeActors(Object.values(actors));
      }
    });
  }
});
