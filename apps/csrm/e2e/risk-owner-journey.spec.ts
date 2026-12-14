import { join } from 'node:path';

import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

import { strapiHealthUrl } from './harness-urls';
import { counted, longDate, openRiskSheet, openWith, riskRowsOf } from './helpers/assessment-release';
import { navigationText, openFromNavigation, signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { expectNoHorizontalOverflow, expectNoSeriousViolations } from './helpers/request-collaboration';
import { strapiRequest } from './helpers/strapi-api';
import {
  escapeRegExp,
  expectApiRefusals,
  expectNoOpenContestPoints,
  expectNotFoundFor,
  expectNotFoundForMaya,
  recallOpenAcceptanceRound,
  rileyChen,
  withdrawOpenContestPointsOn,
  type ContestProbe,
  type GuardedRecords,
  type GuardedStage,
  type RaisedContestPoint,
} from './helpers/journey-guards';
import {
  addProposedControl,
  arrangeConfirmedDraft,
  choosePerson,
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
  openEditorRiskCard,
  openNotification,
  openResponseArea,
  participantPath,
  participantRiskCard,
  raiseRequestNamingSystem,
  releaseForResponse,
  residualOf,
  riskForm,
  runStamp,
  saveRiskForm,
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

/** A risk owner's decision as Phase 17.1's slice records it, for Phases 17.2 and 20 to continue from. */
export type JourneyDecision = {
  riskId: string;
  riskNumber: string;
  decidedBy: 'Riley Chen' | 'Jane Doe';
  choice: 'Accept' | 'Treat';
  treatmentOwner: string | null;
  /** The resolve date of a Treat, as the calendar date it was recorded with. */
  resolveBy: string | null;
};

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
    /** Phase 17.1: each risk's recorded decision, in the order they were recorded; round 2 replaces a re-decided risk's. */
    decisions: JourneyDecision[];
    /** Phase 17.2: the open acceptance round's number, 1 and then 2 once round 2 opens (0 before round 1). */
    acceptanceRound: number;
    /** Phase 17.2: each contest point the run raises, with its raiser, for the probes and ruling 37's tidy-up. */
    contestPoints: RaisedContestPoint[];
    /** Phase 17.2: who recorded the round's last decisions and how many, which Bob's all-decided notification names. */
    lastRecorded: { name: 'Riley Chen' | 'Jane Doe'; count: number };
  };
  api: APIRequestContext;
};

/** Each slice's time budget, in order; a later phase appends its own slice's budget. */
export const JOURNEY_SLICE_BUDGETS_MS: number[] = [600_000, 480_000, 600_000, 300_000];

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
 * RESPONSE_ROUND_NOT_OPEN with the Security Analyst, and Bob 403 NOT_A_PARTICIPANT on my_response. Phase 17.1 adds the
 * acceptance probes: Maya 404 on the acceptance rounds and on recording a decision, Riley 403 DECISION_NOT_PERMITTED on a
 * decision naming Jane's risk (409 ASSESSMENT_NOT_MUTABLE once released), and Bob 403 NOT_A_PARTICIPANT on recording one.
 * Phase 17.2 adds the contest probes once point 1 exists (journey-guards.ts's `contest` option), and Maya's not-found page
 * on the history route and `#point-1`.
 */
async function expectRefusedAtStage(ctx: JourneyContext, stage: GuardedStage, label: string, options: { rileyHasSubmitted?: boolean } = {}): Promise<void> {
  await expectApiRefusals(ctx.api, guarded(ctx), stage, label, { ...options, contest: contestProbe(ctx) });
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
    // 18-16 (D-06): Bob reads the risks on the assessment's Risks route and works on each in its detail sheet.
    const assessmentId = ctx.records.assessmentId;
    const risks = await editorRisks(bob);
    const rows = await riskRowsOf(bob, assessmentId);
    const treatRows = rows.filter((row) => row.text.includes(internetStatement));
    const acceptRows = rows.filter((row) => row.text.includes(thirdPartyStatement));
    expect(treatRows, 'the draft proposes the Internet Exposure risk').toHaveLength(1);
    expect(acceptRows, 'the draft proposes the Third-Party Dependency risk').toHaveLength(1);
    const treatId = treatRows[0]!.id;
    const acceptId = acceptRows[0]!.id;
    const riskOf = (id: string) => risks.find((risk) => risk.id === id) ?? { id, number: '' };

    await dismissSuggestions(bob, await openEditorRiskCard(bob, assessmentId, riskOf(treatId)));
    await dismissSuggestions(bob, await openEditorRiskCard(bob, assessmentId, riskOf(acceptId)));
    const treat = await openEditorRiskCard(bob, assessmentId, riskOf(treatId));
    await setResidual(bob, treat, { likelihood: 'Unlikely', consequence: 'Minor', rating: 'Low' }, 'PD17-03 the treat risk');
    await bob.reload();
    // The sheet reopens from its address; the modal sheet hides the page behind it from the accessibility tree.
    await expect(bob.getByRole('dialog', { name: riskOf(treatId).number, exact: true }).getByRole('heading', { level: 2, name: riskOf(treatId).number, exact: true })).toBeVisible();
    await expectResidual(await openEditorRiskCard(bob, assessmentId, riskOf(treatId)), { likelihood: 'Unlikely', consequence: 'Minor', rating: 'Low' }, 'PD17-03 the treat risk is Unlikely × Minor, Low');
    await expectResidual(await openEditorRiskCard(bob, assessmentId, riskOf(acceptId)), { likelihood: 'Possible', consequence: 'Moderate', rating: 'Moderate' }, 'PD17-03 the accept risk is Possible × Moderate, Moderate');
    await expect(editorRiskCard(bob, acceptId).getByRole('radio', { name: 'Recommend accepting' }), 'PD17-03 the accept risk is accepted').toBeChecked();
    await expect(editorRiskCard(bob, acceptId).getByText(/^Selected control: /), 'PD17-03 the accept risk carries no planned control').toHaveCount(0);

    const numberOf = (id: string) => riskOf(id).number;
    ctx.records.risks.ownerTreat = { id: treatId, number: numberOf(treatId), residualRating: 'Low' };
    ctx.records.risks.ownerAccept = { id: acceptId, number: numberOf(acceptId), residualRating: 'Moderate' };
    ctx.records.risks.requestorOnly = [];
    for (const risk of risks.filter((candidate) => candidate.id !== treatId && candidate.id !== acceptId)) {
      ctx.records.risks.requestorOnly.push({ ...risk, residualRating: (await residualOf(await openEditorRiskCard(bob, assessmentId, risk))).rating });
    }
    await bob.goto(editorPath(ctx));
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
    // 18-16 (D-06): the risk's responses are decided in its detail sheet on the Risks route.
    const card = await openEditorRiskCard(bob, ctx.records.assessmentId, ownerTreat);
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

/* ---- Phase 17.1's slice (plan 17.1-18; D-69; SC4 to SC7; 17.1-UI-SPEC §2, §5 to §11, §14) ---- */

/** Below 768px the decision area opens as a sheet and the confirmations as full-screen sheets (17.1-UI-SPEC §7.1). */
const onPhone = (ctx: JourneyContext) => ctx.viewport.width < 768;

/** The last day of the next calendar quarter (UTC), the treated risk's resolve date. */
function lastDayOfNextQuarter(now = new Date()): string {
  const quarter = Math.floor(now.getUTCMonth() / 3);
  return new Date(Date.UTC(now.getUTCFullYear(), (quarter + 2) * 3, 0)).toISOString().slice(0, 10);
}

/** Bob's recommendation on a risk (17.1-UI-SPEC §2.6): the segment and the advice the risk owner reads, saved. */
async function recommend(bob: Page, card: Locator, choice: 'Accept' | 'Treat', advice: string, label: string): Promise<void> {
  const form = riskForm(card);
  await form.getByRole('radio', { name: choice === 'Accept' ? 'Recommend accepting' : 'Recommend treating', exact: true }).click();
  await expect(form.getByRole('radio', { name: choice === 'Accept' ? 'Recommend accepting' : 'Recommend treating', exact: true }), `${label}: the recommendation`).toHaveAttribute('aria-checked', 'true');
  await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill(advice);
  await saveRiskForm(bob, form, label);
}

/**
 * The person's decision area on a risk (§7.1): the card's `Your decision` well from 768px, or below it the sheet that
 * `Decide {risk number}` opens. `done` closes the sheet with `Done`, keeping every value.
 */
async function openDecisionArea(ctx: JourneyContext, page: Page, riskNumber: string, label: string): Promise<{ area: Locator; done: () => Promise<void> }> {
  const region = participantRiskCard(page, riskNumber).getByRole('region', { name: 'Your decision', exact: true });
  await expect(region, `${label}: the decision area on ${riskNumber}`).toBeVisible();
  if (!onPhone(ctx)) return { area: region, done: async () => undefined };
  await expect(region.getByText('Your decision: Awaiting your decision', { exact: true }), `${label}: the summary line at 375`).toBeVisible();
  await page.mouse.move(0, 0);
  const sheet = page.getByRole('dialog', { name: `Decide ${riskNumber}`, exact: true });
  await openWith(region.getByRole('button', { name: `Decide ${riskNumber}`, exact: true }), sheet, `${label}: the decision sheet at 375`);
  return {
    area: sheet,
    done: async () => {
      await sheet.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(sheet).toBeHidden();
    },
  };
}

/** The decider accepts with a rationale and prepares the decision (§7.1): Accept is offered and pre-filled. */
async function prepareAccept(area: Locator, riskNumber: string, rationale: string, label: string): Promise<void> {
  const accept = area.getByRole('radio', { name: 'Accept', exact: true });
  await expect(accept, `${label}: Accept is offered and pre-filled from the recommendation`).toHaveAttribute('aria-checked', 'true');
  await expect(area.getByRole('radio', { name: 'Treat', exact: true })).toBeVisible();
  await expect(area.getByText('The Security Analyst recommends accepting this risk.', { exact: true }), `${label}: the recommendation is quoted`).toBeVisible();
  await area.getByRole('textbox', { name: 'Why you accept this risk' }).fill(rationale);
  await area.getByRole('button', { name: `Prepare decision on ${riskNumber}`, exact: true }).click();
  await expect(area.getByText('Ready to record: Accept', { exact: true }), `${label}: the decision is prepared`).toBeVisible();
}

/**
 * The decider treats the risk and prepares the decision (§7.1): the plan, the treatment owner found by two letters (one
 * letter asks for two) and the resolve date.
 */
async function prepareTreat(page: Page, area: Locator, riskNumber: string, input: { plan: string; ownerTerm: string; ownerName: string; resolveBy: string }, label: string): Promise<void> {
  await area.getByRole('textbox', { name: 'Treatment plan' }).fill(input.plan);
  const owner = area.getByRole('combobox', { name: /^Treatment owner/ });
  await owner.fill(input.ownerTerm.slice(0, 1));
  await expect(page.getByText('Type at least 2 letters of a name.', { exact: true }), `${label}: one letter asks for two`).toBeVisible();
  await owner.fill('');
  await choosePerson(page, area, 'Treatment owner', input.ownerTerm, input.ownerName);
  await expect(area.getByText(`Selected treatment owner: ${input.ownerName}`, { exact: true }), `${label}: the treatment owner`).toBeVisible();
  await area.getByLabel('Resolve by').fill(input.resolveBy);
  await area.getByRole('button', { name: `Prepare decision on ${riskNumber}`, exact: true }).click();
  await expect(area.getByText(`Ready to record: Treat · Resolve by ${longDate(input.resolveBy)} · Treatment owner ${input.ownerName}`, { exact: true }), `${label}: the decision is prepared`).toBeVisible();
}

/**
 * Records the prepared decisions from the record bar through the governance confirmation (§7.2), whose items name each
 * risk's choice, `Authority: Risk owner` and `Review by`; the confirmation is scanned with axe before it records.
 */
async function recordDecisions(ctx: JourneyContext, page: Page, headings: readonly string[], label: string, title?: string): Promise<void> {
  const count = headings.length;
  const bar = page.locator('[data-record-bar]');
  await expect(bar.getByText(`${counted(count, 'decision', 'decisions')} ready to record`, { exact: true }), `${label}: the record bar counts them`).toBeVisible();
  await page.mouse.move(0, 0);
  const dialog = page.getByRole('dialog', { name: title ?? `Record ${counted(count, 'decision', 'decisions')} on ${ctx.records.assessmentNumber}?`, exact: true });
  await openWith(bar.getByRole('button', { name: 'Record decisions', exact: true }), dialog, `${label}: the record confirmation`);
  for (const heading of headings) {
    const item = dialog.getByRole('listitem').filter({ has: page.getByText(heading, { exact: true }) });
    await expect(item, `${label}: the confirmation lists ${heading}`).toHaveCount(1);
    await expect(item.getByText('Authority: Risk owner', { exact: true }), `${label}: ${heading}’s authority`).toBeVisible();
    await expect(item.getByText(/^Review by \d{1,2} \S+ \d{4}$/), `${label}: ${heading}’s review date`).toBeVisible();
    if (heading.endsWith(' · Accept')) await expect(item.getByText('Retained without further treatment.', { exact: true })).toBeVisible();
  }
  await expect(dialog.getByText('Each decision is recorded with your name and the time. The Security Analyst and everyone taking part will see it. You can revise it until the assessment is released.', { exact: true })).toBeVisible();
  await expectNoSeriousViolations(page, `${label}: the record confirmation at ${ctx.viewport.width}px`);
  await dialog.getByRole('button', { name: `Record ${counted(count, 'decision', 'decisions')}`, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(keptToastWith(page, `${counted(count, 'decision', 'decisions')} recorded.`), `${label}: the decisions are recorded`).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await expect(page.getByText('Your decisions are recorded. You can revise them until the assessment is released.', { exact: true }), `${label}: the round panel says so`).toBeVisible();
  await expect(bar, `${label}: the record bar leaves`).toHaveCount(0);
}

/** Neither Bob nor anyone not named on a risk sees a decision area or the record bar (§7.4). */
async function expectNoDecisionArea(page: Page, scope: Locator, label: string): Promise<void> {
  await expect(scope.getByRole('region', { name: 'Your decision', exact: true }), `${label}: no decision area`).toHaveCount(0);
  await expect(scope.getByRole('button', { name: /^(Decide|Propose on|Approve on|Revise decision on) RSK-/ }), `${label}: no decision action`).toHaveCount(0);
  await expect(page.locator('[data-record-bar]'), `${label}: no record bar`).toHaveCount(0);
}

/*
 * PD171-01 to PD171-03. Bob keeps every risk at Low or Moderate (no executive approver or peer approval is needed on this
 * path), records each risk's recommendation, marks the assessment reviewed and submits the final assessment; acceptance
 * round 1 opens, and his edits are paused in the UI and the API.
 */
export async function submitFinalAssessment(ctx: JourneyContext): Promise<void> {
  const { bob } = ctx.actors;
  const { ownerAccept, ownerTreat, requestorOnly } = ctx.records.risks;
  const panel = bob.getByRole('region', { name: 'Review and submit', exact: true });

  await test.step('PD171-01 Bob keeps every risk at Low or Moderate and records each recommendation', async () => {
    await bob.goto(editorPath(ctx));
    await expect(bob.getByRole('heading', { name: 'Risk assessment review' })).toBeVisible();
    // 18-16 (D-06): each risk's rating and recommendation are set in its detail sheet on the Risks route.
    const assessmentId = ctx.records.assessmentId;
    for (const risk of requestorOnly) {
      if (risk.residualRating !== 'High' && risk.residualRating !== 'Critical') continue;
      await setResidual(bob, await openEditorRiskCard(bob, assessmentId, risk), { likelihood: 'Unlikely', consequence: 'Minor', rating: 'Low' }, `PD171-01 ${risk.number}`);
      risk.residualRating = 'Low';
    }
    await recommend(bob, await openEditorRiskCard(bob, assessmentId, ownerAccept), 'Accept', 'Supplier assurance covers this dependency; the moderate residual risk can be retained.', `PD171-01 ${ownerAccept.number}`);
    await recommend(bob, await openEditorRiskCard(bob, assessmentId, ownerTreat), 'Treat', 'Carry out the planned payment-file signing; it counts in the residual rating.', `PD171-01 ${ownerTreat.number}`);
    for (const risk of requestorOnly) {
      await recommend(bob, await openEditorRiskCard(bob, assessmentId, risk), 'Accept', 'The residual risk is within appetite once the existing controls operate.', `PD171-01 ${risk.number}`);
    }
    await bob.goto(editorPath(ctx));
    await expect(panel, 'PD171-01 the Review and submit panel').toBeVisible();
    // Every requirement is met but the review itself: the outstanding list holds only `Marked reviewed`.
    const outstanding = panel.getByRole('list', { name: /^\d+ of \d+ requirements met$/ });
    await expect(outstanding.getByRole('listitem'), 'PD171-01 only the review is outstanding').toHaveCount(1);
    await expect(outstanding.getByRole('listitem'), 'PD171-01 only the review is outstanding').toHaveText('Marked reviewed');
    await expect(panel.getByText('Submit once every requirement is met.', { exact: true })).toBeVisible();
  });

  await test.step('PD171-02 Bob marks the assessment reviewed, with Undo, before submission', async () => {
    await bob.mouse.move(0, 0);
    await panel.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
    const toast = keptToastWith(bob, `${ctx.records.assessmentNumber} marked reviewed.`);
    await expect(toast, 'PD171-02 the review applies at once').toBeVisible();
    await expect(toast.getByRole('button', { name: 'Undo' }), 'PD171-02 with Undo').toBeVisible();
    await expect(bob.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
    await expect(panel.getByText('Reviewed', { exact: true }), 'PD171-02 step 1 reads Reviewed').toBeVisible();
    await expect(panel.getByText('Ready to submit', { exact: true }), 'PD171-02 every requirement is met').toBeVisible();
    await expectRefusedAtStage(ctx, 'with-security-analyst', 'PD171-02 (before submission)');
  });

  await test.step('PD171-03 Bob submits the final assessment, naming who decides, and editing pauses', async () => {
    await bob.goto(editorPath(ctx));
    await bob.mouse.move(0, 0);
    const dialog = bob.getByRole('dialog', { name: `Submit the final assessment for ${ctx.records.assessmentNumber}?`, exact: true });
    await openWith(panel.getByRole('button', { name: 'Submit final assessment', exact: true }), dialog, 'PD171-03 the submit confirmation');
    await expect(dialog.getByText('In acceptance round 1, each person decides their risks:', { exact: true })).toBeVisible();
    for (const person of [`Jane Doe · Risk owner of ${counted(requestorOnly.length, 'risk', 'risks')}`, 'Riley Chen · Risk owner of 2 risks']) {
      await expect(dialog.getByRole('listitem').filter({ hasText: new RegExp(`^${escapeRegExp(person)}$`) }), `PD171-03 the confirmation names ${person}`).toHaveCount(1);
    }
    await dialog.getByRole('textbox', { name: 'Message to the people deciding (optional)', exact: true }).fill('Please decide each of your risks by the end of the week.');
    await dialog.getByRole('button', { name: 'Submit final assessment', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(keptToastWith(bob, 'Final assessment submitted. Acceptance round 1 is open.'), 'PD171-03 the round opens').toBeVisible();
    await expect(bob.getByRole('heading', { level: 2, name: 'Acceptance round 1 is open', exact: true })).toBeVisible();

    // The analyst's edit during the round: 409 ACCEPTANCE_ROUND_OPEN in the API, and the editor says editing is paused.
    const patched = await strapiRequest(ctx.api, { identity: 'Bob', method: 'PATCH', path: `/v1/risks/${encodeURIComponent(ownerAccept.id)}`, body: { riskStatement: 'Changed while the acceptance round is open.' } });
    expect([patched.status, patched.reason], 'PD171-03 the API refuses Bob’s edit during the round').toEqual([409, 'ACCEPTANCE_ROUND_OPEN']);
    await bob.reload();
    await expect(bob.getByText('Editing is paused while acceptance round 1 is open. Recall the round to edit.', { exact: true }), 'PD171-03 the paused editor').toBeVisible();
    // 18-16 (D-06; T-18-80): the paused risk is read in its detail sheet, so the absence checks read a card.
    const sheet = await openRiskSheet(bob, { assessmentDocumentId: ctx.records.assessmentId, riskNumber: ownerAccept.number });
    await expect(sheet.getByRole('button', { name: 'Save risk' }), 'PD171-03 the risk forms are read-only').toHaveCount(0);
    await expect(editorRiskCard(bob, ownerAccept.id).getByText('Waits on Riley Chen', { exact: true }), 'PD171-03 the Decision group waits on Riley').toBeVisible();
    await expectNoDecisionArea(bob, sheet, 'PD171-03 Bob');
    await expectRefusedAtStage(ctx, 'awaiting-acceptance', 'PD171-03');
  });
}

/*
 * Phase 17.2's contest slice follows submitFinalAssessment (17.2-CONTEXT D-27): contestRoundOne, reworkAndResubmit and
 * decideRoundTwo below, then releaseAndClose and readHistory. decideRisks's decision steps are round 1's, called from
 * contestRoundOne; decideRoundTwo records round 2's.
 */

/*
 * PD171-04 to PD171-08. Riley is told, opens his decisions from Home, accepts the Moderate risk and treats the Low risk
 * carrying the planned file-signing control (no Accept offered), with Jane as treatment owner, and records both in one
 * confirmation; Jane decides each of her risks. Records each decision for Phases 17.2 and 20.
 */
export async function decideRisks(ctx: JourneyContext): Promise<void> {
  const { jane, riley } = ctx.actors;
  const { ownerAccept, ownerTreat, requestorOnly } = ctx.records.risks;
  const record = `${ctx.records.assessmentNumber} · ${ctx.records.requestTitle}`;
  // The ask to decide opens the person's decisions, fragment and all (code review TE-13; 17.1-UI-SPEC §10).
  const decisions = new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}#your-decisions$`);
  const resolveBy = lastDayOfNextQuarter();

  await test.step('PD171-04 Riley is asked to decide 2 risks and opens them from the notification', async () => {
    await openNotification(riley, `A Security Analyst asked you to decide 2 risks: ${record}`, decisions, 'PD171-04');
    await expect(riley.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Awaiting acceptance$/ }).first(), 'PD171-04 the stage reads Awaiting acceptance').toBeVisible();
    await expect(riley.getByRole('heading', { level: 2, name: 'Acceptance round 1: your decisions', exact: true })).toBeVisible();
  });

  await test.step('PD171-05 Riley’s Home asks him to decide 2 risks and opens his decisions in one step', async () => {
    await riley.goto('/app');
    await expect(riley.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
    const item = riley.getByRole('main').getByRole('listitem').filter({ has: riley.getByRole('link', { name: record, exact: true }) }).filter({ hasText: 'Decide 2 risks.' });
    await expect(item, 'PD171-05 Home lists the decisions').toHaveCount(1);
    await item.getByRole('link', { name: record, exact: true }).click();
    await expect(riley, 'PD171-05 one step lands on his decisions').toHaveURL(new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}#your-decisions$`));
    await expect(riley.getByText('Acceptance round 1 is open. Decide each of your 2 risks: accept it, or commit to treating it. The Security Analyst releases the assessment once every risk is decided.', { exact: true })).toBeVisible();
    await expect(riley.getByText('Prepare each decision on its risk, then record them together.', { exact: true })).toBeVisible();
    for (const risk of [ownerAccept, ownerTreat]) {
      await expect(participantRiskCard(riley, risk.number).getByText(/^Authority: Risk owner · Review within \d+ months?$/), `PD171-05 ${risk.number}’s authority`).toBeVisible();
    }
    for (const risk of requestorOnly) await expectNoDecisionArea(riley, participantRiskCard(riley, risk.number), `PD171-05 Riley on Jane’s ${risk.number}`);
    await expect(riley.locator('[data-record-bar]')).toHaveCount(0);
    await expectAccessible(riley, 'PD171-05 the participant page awaiting acceptance');
  });

  await test.step('PD171-06 Riley accepts the Moderate risk with a rationale', async () => {
    const { area, done } = await openDecisionArea(ctx, riley, ownerAccept.number, 'PD171-06');
    await expect(area.getByText(/^You decide this Moderate risk as its risk owner\. Review within \d+ months?\.$/), 'PD171-06 the authority line').toBeVisible();
    await prepareAccept(area, ownerAccept.number, 'Supplier assurance is reviewed each quarter; I accept the moderate residual risk.', 'PD171-06');
    await done();
  });

  await test.step('PD171-07 Riley treats the Low risk carrying the planned control, with Jane as treatment owner', async () => {
    const { area, done } = await openDecisionArea(ctx, riley, ownerTreat.number, 'PD171-07');
    await expect(area.getByRole('radio', { name: 'Accept', exact: true }), 'PD171-07 Accept is not offered with a planned control').toHaveCount(0);
    await expect(area.getByText(/^Accept isn’t available: .+ is planned for this risk and counts in its residual rating, so it must be carried out\. Treat it\.$/), 'PD171-07 the planned-control line').toBeVisible();
    await prepareTreat(riley, area, ownerTreat.number, { plan: 'Implement payment-file signing as planned', ownerTerm: 'Ja', ownerName: 'Jane Doe', resolveBy }, 'PD171-07');
    if (onPhone(ctx)) await expectAccessible(riley, 'PD171-07 the decision sheet at 375');
    await done();
  });

  await test.step('PD171-08 Riley records both decisions in one confirmation', async () => {
    await recordDecisions(ctx, riley, [`${ownerAccept.number} · Accept`, `${ownerTreat.number} · Treat`], 'PD171-08', `Record 2 decisions on ${ctx.records.assessmentNumber}?`);
    ctx.records.decisions.push(
      { riskId: ownerAccept.id, riskNumber: ownerAccept.number, decidedBy: 'Riley Chen', choice: 'Accept', treatmentOwner: null, resolveBy: null },
      { riskId: ownerTreat.id, riskNumber: ownerTreat.number, decidedBy: 'Riley Chen', choice: 'Treat', treatmentOwner: 'Jane Doe', resolveBy },
    );
    await expectRefusedAtStage(ctx, 'awaiting-acceptance', 'PD171-08');
  });

  await test.step('PD171-09 Jane decides each of her risks and records them', async () => {
    await openNotification(jane, `A Security Analyst asked you to decide ${counted(requestorOnly.length, 'risk', 'risks')}: ${record}`, decisions, 'PD171-09');
    await expect(jane.getByText('Your part: Requestor · Risk owner', { exact: true })).toBeVisible();
    for (const risk of [ownerAccept, ownerTreat]) await expectNoDecisionArea(jane, participantRiskCard(jane, risk.number), `PD171-09 Jane on Riley’s ${risk.number}`);
    const headings: string[] = [];
    for (const risk of requestorOnly) {
      const { area, done } = await openDecisionArea(ctx, jane, risk.number, `PD171-09 ${risk.number}`);
      // Accept where it is offered, otherwise Treat with Jane herself as treatment owner.
      if (await area.getByRole('radio', { name: 'Accept', exact: true }).count() > 0) {
        await prepareAccept(area, risk.number, 'The residual risk is within our appetite with the existing controls.', `PD171-09 ${risk.number}`);
        ctx.records.decisions.push({ riskId: risk.id, riskNumber: risk.number, decidedBy: 'Jane Doe', choice: 'Accept', treatmentOwner: null, resolveBy: null });
        headings.push(`${risk.number} · Accept`);
      } else {
        await prepareTreat(jane, area, risk.number, { plan: 'Carry out the planned control.', ownerTerm: 'Ja', ownerName: 'Jane Doe', resolveBy }, `PD171-09 ${risk.number}`);
        ctx.records.decisions.push({ riskId: risk.id, riskNumber: risk.number, decidedBy: 'Jane Doe', choice: 'Treat', treatmentOwner: 'Jane Doe', resolveBy });
        headings.push(`${risk.number} · Treat`);
      }
      await done();
    }
    await recordDecisions(ctx, jane, headings, 'PD171-09');
    await expect(jane.getByText('Every risk is decided. The Security Analyst will release the assessment and close the request.', { exact: true }), 'PD171-09 every risk is decided').toBeVisible();
  });
}

/* ---- Phase 17.2's slice (plan 17.2-15; D-27; SC1 to SC6; 17.2-UI-SPEC §2 to §10, §14) ---- */

const pointOneReason = 'Payroll Operations, not IT, must implement signing with the bank’s tool';
const pointTwoReason = 'The overall rating understates the payroll file exposure while signing is not yet in place.';
const keptAnswer = 'The overall rating follows the highest residual rating, and file signing is already planned.';
const sendBackMessage = 'Please name Payroll Operations as the team that implements signing.';
/* PD171-01's advice on ownerTreat, which round 1 decided on, and Bob's rework of it between rounds (point 1). */
const roundOneAdvice = 'Carry out the planned payment-file signing; it counts in the residual rating.';
const reworkedAdvice = 'Payroll Operations implements payment-file signing with the bank’s signing tool; it counts in the residual rating.';
const changedAnswer = 'The advice now names Payroll Operations and the bank’s signing tool.';

/** The contest probes' option once the run has raised a point (journey-guards.ts's `contest`), else none. */
function contestProbe(ctx: JourneyContext): ContestProbe | undefined {
  return ctx.records.contestPoints.length > 0 ? { pointNumber: 1, roundNumber: ctx.records.acceptanceRound } : undefined;
}

/** A contest point's sheet (17.2-UI-SPEC §5), titled `Contest point {k}`. */
const pointSheet = (page: Page, pointNumber: number) => page.getByRole('dialog', { name: `Contest point ${pointNumber}`, exact: true });

/** The sheet's status badge reads `status` (§1). */
async function expectPointStatus(sheet: Locator, status: 'Open' | 'Answered' | 'Resolved', label: string): Promise<void> {
  await expect(sheet.locator('[data-slot="badge"]').filter({ hasText: new RegExp(`^${status}$`) }).first(), `${label}: the point reads ${status}`).toBeVisible();
}

/** Closes every toast still shown, so none covers a control at the foot of a phone screen. */
async function closeToasts(page: Page): Promise<void> {
  const close = page.locator('[data-sonner-toast]:not([data-removed="true"]) [data-close-button]');
  for (let pass = 0; pass < 5 && await close.count() > 0; pass += 1) await close.first().click({ timeout: 2_000 }).catch(() => undefined);
}

/**
 * Riley raises a contest point from a `Contest` control (17.2-UI-SPEC §3): the raise form opens pre-set, he chooses what he
 * contests and writes his reason, and the point applies at once with the toast naming its number and target.
 */
async function raisePoint(ctx: JourneyContext, opener: Locator, input: { what: string; reason: string; pointNumber: number; target: string }, label: string): Promise<void> {
  const { riley } = ctx.actors;
  const form = riley.getByRole('dialog', { name: 'Raise a contest point', exact: true });
  await riley.mouse.move(0, 0);
  await openWith(opener, form, `${label}: the raise form`);
  await expect(form.getByText(`on ${ctx.records.assessmentNumber}`, { exact: true }), `${label}: the form names the assessment`).toBeVisible();
  await form.getByRole('radio', { name: input.what, exact: true }).click();
  await expect(form.getByRole('radio', { name: input.what, exact: true }), `${label}: ${input.what} is chosen`).toHaveAttribute('aria-checked', 'true');
  await form.getByRole('textbox', { name: 'Reason', exact: true }).fill(input.reason);
  await form.getByRole('button', { name: 'Raise contest point', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(keptToastWith(riley, `Contest point ${input.pointNumber} raised on ${input.target}. The Security Analyst is told.`), `${label}: point ${input.pointNumber} is raised`).toBeVisible();
  await expect(riley.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  ctx.records.contestPoints.push({ assessmentId: ctx.records.assessmentId, pointNumber: input.pointNumber, raiser: 'Riley' });
}

/**
 * Bob, who takes no part, has no contest or send-back control and no decision area (§3.1, §6.1). His sheet’s Resolve and
 * Withdraw render only on an answered point, so they are checked there (PD172-03; TE-03), never on a page with no sheet.
 */
async function expectBobCannotContest(bob: Page, label: string, scope: Locator = bob.getByRole('main')): Promise<void> {
  // 18-16 (T-18-80): `scope` is the page's main region, or a risk's detail sheet, where its card is read.
  await expect(scope.getByRole('button', { name: /^Contest (RSK-|the assessment details)/ }), `${label}: Bob has no Contest control`).toHaveCount(0);
  await expect(scope.getByRole('button', { name: /^(Send back|Raise a contest point)$/ }), `${label}: Bob has no Send back`).toHaveCount(0);
  await expect(scope.getByText(/send the assessment back/), `${label}: and no line about sending back`).toHaveCount(0);
  await expectNoDecisionArea(bob, scope, label);
}

/** The analyst's API submission, refused 409 SUBMISSION_NOT_READY; returns the outstanding keys it serves (17.2-06). */
async function refusedSubmission(ctx: JourneyContext, label: string): Promise<string[]> {
  const submitted = await strapiRequest(ctx.api, { identity: 'Bob', method: 'POST', path: `/v1/risk_assessments/${encodeURIComponent(ctx.records.assessmentId)}/acceptance_rounds`, body: {} });
  expect([submitted.status, submitted.reason], `${label}: the API refuses the submission`).toEqual([409, 'SUBMISSION_NOT_READY']);
  const outstanding = (submitted.json as { error?: { details?: { outstanding?: { key?: unknown }[] } } } | null)?.error?.details?.outstanding ?? [];
  return outstanding.map((item) => String(item.key));
}

/*
 * PD172-01 to PD172-05. Round 1's decisions (17.1's decideRisks, moved here unchanged), then Riley contests the treated
 * risk's treatment plan (point 1) and the overall rating (point 2); Bob is told of each, answers point 2 Kept while the
 * round is open (no Changed offered) and cannot answer point 1 Changed; Riley reads the answer and sends the assessment
 * back, the confirmation listing point 1 only; round 1 closes returned and Bob and Jane are told.
 */
export async function contestRoundOne(ctx: JourneyContext): Promise<void> {
  const { bob, jane, riley } = ctx.actors;
  const { ownerTreat, requestorOnly } = ctx.records.risks;
  const record = `${ctx.records.assessmentNumber} · ${ctx.records.requestTitle}`;
  const pointOneTarget = `${ownerTreat.number} · Treatment plan`;
  const pointTwoTarget = 'Assessment details · Overall rating';

  // Round 1's decisions (D-27: 17.1's decision steps move into rounds 1 and 2).
  await decideRisks(ctx);
  ctx.records.acceptanceRound = 1;
  ctx.records.lastRecorded = { name: 'Jane Doe', count: requestorOnly.length };

  await test.step('PD172-01 Riley contests the treated risk’s treatment plan, and Bob’s editor shows the marker', async () => {
    await riley.goto(participantPath(ctx.records.assessmentId));
    const card = participantRiskCard(riley, ownerTreat.number);
    await raisePoint(ctx, card.getByRole('button', { name: `Contest ${ownerTreat.number}`, exact: true }), { what: 'Treatment plan', reason: pointOneReason, pointNumber: 1, target: pointOneTarget }, 'PD172-01');
    await expect(card.getByRole('button', { name: `1 contest point on ${ownerTreat.number}: 1 open, 0 answered`, exact: true }), 'PD172-01 the card’s roll-up reads 1 open').toHaveText('1 open');

    // 18-16 (D-06; T-18-80): Bob reads the risk's card in its detail sheet: the marker, and no Contest control.
    await bob.goto(editorPath(ctx));
    await expectBobCannotContest(bob, 'PD172-01 Bob (the Overview)');
    const sheet = await openRiskSheet(bob, { assessmentDocumentId: ctx.records.assessmentId, riskNumber: ownerTreat.number });
    await expect(editorRiskCard(bob, ownerTreat.id).getByRole('button', { name: `1 contest point on ${ownerTreat.number}: 1 open, 0 answered`, exact: true }), 'PD172-01 Bob’s editor shows the same marker').toHaveText('1 open');
    await expectBobCannotContest(bob, 'PD172-01 Bob', sheet);
    await expectRefusedAtStage(ctx, 'awaiting-acceptance', 'PD172-01');
    await expectNoHorizontalOverflow(bob, `PD172-01 the analyst page at ${ctx.viewport.width}px`);
  });

  await test.step('PD172-02 Riley contests the overall rating', async () => {
    await riley.goto(participantPath(ctx.records.assessmentId));
    await raisePoint(ctx, riley.getByRole('button', { name: 'Contest the assessment details', exact: true }), { what: 'Overall rating', reason: pointTwoReason, pointNumber: 2, target: pointTwoTarget }, 'PD172-02');
    await expect(riley.getByRole('button', { name: `1 contest point on ${pointTwoTarget}: 1 open, 0 answered`, exact: true }), 'PD172-02 the overall rating’s marker reads 1 open').toHaveText('1 open');
    await expectNoHorizontalOverflow(riley, `PD172-02 the participant page at ${ctx.viewport.width}px`);
  });

  await test.step('PD172-03 Bob is told of each point and answers point 2 Kept while round 1 is open', async () => {
    await openNotification(bob, `Riley Chen raised contest point 1 on ${pointOneTarget}: ${record}`, new RegExp(`${escapeRegExp(editorPath(ctx))}#point-1$`), 'PD172-03 (point 1)');
    const first = pointSheet(bob, 1);
    await expect(first, 'PD172-03 the notification opens point 1’s sheet').toBeVisible();
    await expect(first.getByRole('radio', { name: 'Changed', exact: true }), 'PD172-03 no Changed while the round is open').toHaveCount(0);
    const answeredChanged = await strapiRequest(ctx.api, {
      identity: 'Bob',
      method: 'POST',
      path: `/v1/risk_assessments/${encodeURIComponent(ctx.records.assessmentId)}/contest_points/1/answers`,
      body: { outcome: 'changed', body: 'Changed while the acceptance round is open.', expectedSequence: 0 },
    });
    expect([answeredChanged.status, answeredChanged.reason], 'PD172-03 the API refuses Changed while round 1 is open').toEqual([409, 'ACCEPTANCE_ROUND_OPEN']);

    await openNotification(bob, `Riley Chen raised contest point 2 on ${pointTwoTarget}: ${record}`, new RegExp(`${escapeRegExp(editorPath(ctx))}#point-2$`), 'PD172-03 (point 2)');
    const sheet = pointSheet(bob, 2);
    await expect(sheet, 'PD172-03 the sheet lands on point 2').toBeVisible();
    await expect(sheet.getByText(pointTwoReason).first(), 'PD172-03 the reason').toBeVisible();
    await expect(sheet.getByRole('heading', { level: 3, name: 'Answer', exact: true })).toBeVisible();
    await expect(sheet.getByRole('radio', { name: 'Changed', exact: true }), 'PD172-03 no Changed segment').toHaveCount(0);
    await expect(sheet.getByText('Acceptance round 1 is open, so the assessment can’t change yet. You can answer Kept now, or answer once the round is returned or recalled.', { exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: /^(Resolve Point|Withdraw contest point) \d+$/ }), 'PD172-03 Bob sees no Resolve or Withdraw').toHaveCount(0);
    await sheet.getByRole('textbox', { name: 'Why it’s kept', exact: true }).fill(keptAnswer);
    await sheet.getByRole('button', { name: 'Post answer', exact: true }).click();
    await expect(sheet.getByText('Answer posted. Riley Chen is told.', { exact: true }), 'PD172-03 the answer is posted').toBeVisible();
    await expectPointStatus(sheet, 'Answered', 'PD172-03');
    await expect(sheet.getByRole('group', { name: 'Answer: Kept', exact: true }).first(), 'PD172-03 the answer well').toBeVisible();
    await expectNoHorizontalOverflow(bob, `PD172-03 the point sheet at ${ctx.viewport.width}px`);

    // TE-03: Resolve renders only on an answered point, so Bob’s sheet of point 2 is read again now it is answered.
    await bob.goto(editorPath(ctx));
    await bob.goto(`${editorPath(ctx)}#point-2`);
    const answered = pointSheet(bob, 2);
    await expect(answered, 'PD172-03 point 2’s sheet, read again').toBeVisible();
    await expectPointStatus(answered, 'Answered', 'PD172-03 read again');
    await expect(answered.getByRole('button', { name: /^(Resolve Point|Withdraw contest point) \d+$/ }), 'PD172-03 Bob has no Resolve or Withdraw on the answered point').toHaveCount(0);
  });

  await test.step('PD172-04 Riley reads the answer, and My risk assessments counts his points', async () => {
    await openNotification(riley, `A Security Analyst answered your contest point 2 (Kept): ${record}`, new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}#point-2$`), 'PD172-04');
    const sheet = pointSheet(riley, 2);
    await expect(sheet, 'PD172-04 the notification opens point 2’s sheet').toBeVisible();
    await expect(sheet.getByRole('group', { name: 'Answer: Kept', exact: true }).first(), 'PD172-04 the sheet reads Answer: Kept').toBeVisible();
    await expect(sheet.getByText(keptAnswer).first()).toBeVisible();
    // TE-03: the control for PD172-03’s negative: the raiser may resolve the answered point.
    await expect(sheet.getByRole('button', { name: 'Resolve Point 2', exact: true }), 'PD172-04 Riley, the raiser, may resolve it').toBeVisible();
    await expectNoSeriousViolations(riley, `PD172-04 the point sheet at ${ctx.viewport.width}px`);
    await riley.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    await riley.goto(`/app/assessments?q=${encodeURIComponent(ctx.records.assessmentNumber)}`);
    const main = riley.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'My risk assessments', exact: true })).toBeVisible();
    await expect(main.getByText('1 open contest point', { exact: true }).filter({ visible: true }).first(), 'PD172-04 the row counts the open point').toBeVisible();
    const answered = main.getByRole('link', { name: '1 of your points answered', exact: true }).filter({ visible: true }).first();
    await expect(answered, 'PD172-04 the link to his answered points').toHaveAttribute('href', `${participantPath(ctx.records.assessmentId)}?mine=1&points=answered#contest-points`);
    await expectNoHorizontalOverflow(riley, `PD172-04 My risk assessments at ${ctx.viewport.width}px`);
    await answered.click();
    await expect(riley, 'PD172-04 the link opens the panel filtered').toHaveURL(new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}\\?mine=1&points=answered#contest-points$`));
  });

  await test.step('PD172-05 Riley sends the assessment back, and round 1 closes returned', async () => {
    await riley.goto(participantPath(ctx.records.assessmentId));
    await closeToasts(riley);
    await riley.mouse.move(0, 0);
    const dialog = riley.getByRole('dialog', { name: `Send ${ctx.records.assessmentNumber} back to the Security Analyst?`, exact: true });
    await openWith(riley.getByRole('main').getByRole('button', { name: 'Send back', exact: true }), dialog, 'PD172-05 the send-back confirmation');
    await expect(dialog.getByText('Acceptance round 1 closes as returned for everyone, and the Security Analyst can change the assessment again.', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('listitem'), 'PD172-05 the confirmation lists point 1 only').toHaveText([`Point 1 · ${pointOneTarget}`]);
    await dialog.getByRole('textbox', { name: 'Message to the Security Analyst and everyone taking part (optional)', exact: true }).fill(sendBackMessage);
    await expectNoSeriousViolations(riley, `PD172-05 the send-back confirmation at ${ctx.viewport.width}px`);
    await dialog.getByRole('button', { name: 'Send back', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(keptToastWith(riley, `${ctx.records.assessmentNumber} sent back. Acceptance round 1 is closed as returned.`), 'PD172-05 sent back').toBeVisible();
    await expect(riley.getByRole('heading', { level: 2, name: 'Acceptance round 1 returned', exact: true }), 'PD172-05 the round panel reads returned').toBeVisible();
    await expect(riley.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Returned$/ }).first()).toBeVisible();

    const returned = `Riley Chen sent the assessment back in acceptance round 1: ${record}`;
    await openNotification(jane, returned, new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}#acceptance-round$`), 'PD172-05 (Jane)');
    await expect(jane.getByRole('region', { name: 'Acceptance round 1 returned', exact: true }), 'PD172-05 (Jane) lands on the round').toBeFocused();
    await expect(jane.getByRole('heading', { level: 2, name: 'Acceptance round 1 returned', exact: true })).toBeVisible();
    await openNotification(bob, returned, new RegExp(`${escapeRegExp(editorPath(ctx))}#review-and-submit$`), 'PD172-05 (Bob)');
    await expectBobCannotContest(bob, 'PD172-05 Bob');
    await expectRefusedAtStage(ctx, 'returned', 'PD172-05');
    await expectNoHorizontalOverflow(jane, `PD172-05 the returned participant page at ${ctx.viewport.width}px`);
  });
}

/*
 * PD172-06 to PD172-08. Bob reads the return, rewrites the treated risk's advice (point 1's treatment plan), is withheld
 * until point 1 is answered and again until he marks the assessment reviewed afresh, answers point 1 Changed, marks it
 * reviewed and submits round 2.
 */
export async function reworkAndResubmit(ctx: JourneyContext): Promise<void> {
  const { bob } = ctx.actors;
  const { ownerTreat } = ctx.records.risks;
  const panel = bob.getByRole('region', { name: 'Review and submit', exact: true });
  const pointOneLink = `Point 1 · ${ownerTreat.number} · Treatment plan`;

  await test.step('PD172-06 Bob reads the return, reworks the treatment plan, and submission waits for point 1’s answer', async () => {
    await bob.goto(editorPath(ctx));
    await expect(panel, 'PD172-06 the Review and submit panel').toBeVisible();
    await expect(panel.locator('[data-slot="badge"]').filter({ hasText: /^Returned$/ }).first(), 'PD172-06 the Returned badge').toBeVisible();
    await expect(panel.getByText(/^Acceptance round 1 was sent back .+ by Riley Chen · Risk owner\.$/), 'PD172-06 who sent it back').toBeVisible();
    await expect(panel.getByText('Message from Riley Chen', { exact: true })).toBeVisible();
    await expect(panel.getByText(`“${sendBackMessage}”`, { exact: true }), 'PD172-06 the message quoted').toBeVisible();
    await expect(panel.getByText('Answer every contest point, mark the assessment reviewed again, then submit to open round 2.', { exact: false }).first()).toBeVisible();
    await expect(panel.getByRole('link', { name: '1 open contest point', exact: true }), 'PD172-06 the figure link to the open points').toHaveAttribute('href', /\?points=open#contest-points$/);
    await expectBobCannotContest(bob, 'PD172-06 Bob');

    await closeToasts(bob);
    // 18-16 (D-06): Bob reworks the advice in the risk's detail sheet; the round's panels stay on the Overview.
    const form = riskForm(await openEditorRiskCard(bob, ctx.records.assessmentId, ownerTreat));
    await form.getByRole('textbox', { name: 'Advice to the risk owner' }).fill(reworkedAdvice);
    await saveRiskForm(bob, form, 'PD172-06 the rework');
    await bob.reload();
    await expect(editorRiskCard(bob, ownerTreat.id).getByRole('button', { name: new RegExp(`^1 contest point on ${escapeRegExp(ownerTreat.number)} · .+: 1 open, 0 answered$`) }).first(), 'PD172-06 the field’s marker').toBeVisible();
    await expectBobCannotContest(bob, 'PD172-06 Bob (the treated risk)', bob.getByRole('dialog', { name: ownerTreat.number, exact: true }));
    await bob.goto(editorPath(ctx));
    const outstanding = panel.getByRole('list', { name: /^\d+ of \d+ requirements met$/ }).getByRole('listitem').filter({ hasText: 'Every contest point answered' });
    await expect(outstanding, 'PD172-06 Every contest point answered is outstanding').toHaveCount(1);
    await expect(outstanding.getByRole('link', { name: pointOneLink, exact: true }), 'PD172-06 it lists point 1').toBeVisible();
    expect(await refusedSubmission(ctx, 'PD172-06'), 'PD172-06 the API names contestPointsAnswered').toContain('contestPointsAnswered');
    await expectNoHorizontalOverflow(bob, `PD172-06 the analyst page at ${ctx.viewport.width}px`);
  });

  await test.step('PD172-07 Bob answers point 1 Changed, and submission waits for a fresh review', async () => {
    await closeToasts(bob);
    await bob.mouse.move(0, 0);
    const sheet = pointSheet(bob, 1);
    const outstanding = panel.getByRole('list', { name: /^\d+ of \d+ requirements met$/ });
    await openWith(outstanding.getByRole('link', { name: pointOneLink, exact: true }), sheet, 'PD172-07 point 1’s sheet');
    await sheet.getByRole('radio', { name: 'Changed', exact: true }).click();
    await sheet.getByRole('textbox', { name: 'What changed', exact: true }).fill(changedAnswer);
    await sheet.getByRole('button', { name: 'Post answer', exact: true }).click();
    await expect(sheet.getByText('Answer posted. Riley Chen is told.', { exact: true }), 'PD172-07 the answer is posted').toBeVisible();
    await expectPointStatus(sheet, 'Answered', 'PD172-07');
    await expectNoHorizontalOverflow(bob, `PD172-07 the point sheet at ${ctx.viewport.width}px`);
    await bob.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    const keys = await refusedSubmission(ctx, 'PD172-07');
    expect(keys, 'PD172-07 the API names reviewCurrent').toContain('reviewCurrent');
    expect(keys, 'PD172-07 and no longer contestPointsAnswered').not.toContain('contestPointsAnswered');
  });

  await test.step('PD172-08 Bob marks the assessment reviewed again and submits round 2', async () => {
    await bob.goto(editorPath(ctx));
    await closeToasts(bob);
    await bob.mouse.move(0, 0);
    // Straight after a navigation the panel may not have hydrated, so a lost click is clicked again (TE-04's pattern).
    const ready = panel.getByText('Ready to submit', { exact: true });
    await expect(async () => {
      if (!(await ready.isVisible())) await panel.getByRole('button', { name: 'Mark reviewed', exact: true }).click({ timeout: 2_000 });
      await expect(ready).toBeVisible({ timeout: 3_000 });
    }, 'PD172-08 the review applies at once, and every requirement is met').toPass({ timeout: 30_000 });
    await expect(panel.getByText('Reviewed', { exact: true }), 'PD172-08 step 1 reads Reviewed').toBeVisible();
    await bob.goto(editorPath(ctx));
    await bob.mouse.move(0, 0);
    const dialog = bob.getByRole('dialog', { name: `Submit the final assessment for ${ctx.records.assessmentNumber}?`, exact: true });
    await openWith(panel.getByRole('button', { name: 'Submit final assessment', exact: true }), dialog, 'PD172-08 the submit confirmation');
    await expect(dialog.getByText('In acceptance round 2, each person decides their risks:', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Submit final assessment', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(keptToastWith(bob, 'Final assessment submitted. Acceptance round 2 is open.'), 'PD172-08 round 2 opens').toBeVisible();
    await expect(bob.getByRole('heading', { level: 2, name: 'Acceptance round 2 is open', exact: true })).toBeVisible();
    ctx.records.acceptanceRound = 2;
    await expectBobCannotContest(bob, 'PD172-08 Bob');
    await expectRefusedAtStage(ctx, 'awaiting-acceptance', 'PD172-08');
    await expectNoHorizontalOverflow(bob, `PD172-08 the analyst page at ${ctx.viewport.width}px`);
  });
}

/*
 * PD172-09 and PD172-10. Riley is told to decide the treated risk again: the accepted risk's decision stands, and the
 * treated risk shows what changed under `As decided` and `Now`; he starts from his round 1 decision and records it, then
 * resolves point 1. Jane's round 1 decisions stand.
 */
export async function decideRoundTwo(ctx: JourneyContext): Promise<void> {
  const { jane, riley } = ctx.actors;
  const { ownerAccept, ownerTreat, requestorOnly } = ctx.records.risks;
  const record = `${ctx.records.assessmentNumber} · ${ctx.records.requestTitle}`;
  const decisions = new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}(#your-decisions)?$`);

  await test.step('PD172-09 Riley decides the changed risk again, starting from his round 1 decision', async () => {
    await openNotification(riley, `A change in round 2 means you need to decide 1 risk again: ${record}`, decisions, 'PD172-09');
    await expect(riley.getByText('1 of your decisions stand · 1 to decide again', { exact: true }), 'PD172-09 the progress line').toBeVisible();
    if (!onPhone(ctx)) {
      await expect(participantRiskCard(riley, ownerAccept.number).getByText('Your decision from round 1 stands: this risk hasn’t changed. You can revise it until the assessment is released.', { exact: true }), 'PD172-09 the accepted risk’s decision stands').toBeVisible();
    }
    const region = participantRiskCard(riley, ownerTreat.number).getByRole('region', { name: 'Your decision', exact: true });
    await expect(region, 'PD172-09 the decision area on the changed risk').toBeVisible();
    let area = region;
    let done: () => Promise<void> = async () => undefined;
    if (onPhone(ctx)) {
      const sheet = riley.getByRole('dialog', { name: `Decide ${ownerTreat.number}`, exact: true });
      await riley.mouse.move(0, 0);
      await openWith(region.getByRole('button', { name: `Decide ${ownerTreat.number}`, exact: true }), sheet, 'PD172-09 the decision sheet at 375');
      area = sheet;
      done = async () => {
        await sheet.getByRole('button', { name: 'Done', exact: true }).click();
        await expect(sheet).toBeHidden();
      };
    }
    await expect(area.getByText('Your decision from round 1 no longer stands because this risk changed. Decide again.', { exact: true }), 'PD172-09 the voided line').toBeVisible();
    await expect(area.getByRole('heading', { level: 5, name: 'What changed since you decided', exact: true })).toBeVisible();
    await expect(area.getByText('As decided', { exact: true }).filter({ visible: true }).first(), 'PD172-09 the comparison’s As decided').toBeVisible();
    await expect(area.getByText('Now', { exact: true }).filter({ visible: true }).first(), 'PD172-09 the comparison’s Now').toBeVisible();
    await expect(area.getByText(roundOneAdvice).filter({ visible: true }).first(), 'PD172-09 the plan as decided').toBeVisible();
    await expect(area.getByText(reworkedAdvice).filter({ visible: true }).first(), 'PD172-09 the plan now').toBeVisible();
    await area.getByRole('button', { name: `Start from your round 1 decision on ${ownerTreat.number}`, exact: true }).click();
    await expect(keptToastWith(riley, `Decision on ${ownerTreat.number} filled from round 1.`), 'PD172-09 filled from round 1').toBeVisible();
    await area.getByRole('button', { name: `Prepare decision on ${ownerTreat.number}`, exact: true }).click();
    const roundOne = ctx.records.decisions.find((decision) => decision.riskId === ownerTreat.id)!;
    await expect(area.getByText(`Ready to record: Treat · Resolve by ${longDate(roundOne.resolveBy ?? '')} · Treatment owner Jane Doe`, { exact: true }), 'PD172-09 the decision is prepared from round 1').toBeVisible();
    if (onPhone(ctx)) await expectAccessible(riley, 'PD172-09 the decision sheet at 375');
    await done();
    await closeToasts(riley);
    await recordDecisions(ctx, riley, [`${ownerTreat.number} · Treat`], 'PD172-09', `Record 1 decision on ${ctx.records.assessmentNumber}?`);
    // F-W12: the round 2 decision replaces round 1's entry, so the list keeps one entry per risk.
    ctx.records.decisions = ctx.records.decisions.map((decision): JourneyDecision => (decision.riskId === ownerTreat.id
      ? { riskId: ownerTreat.id, riskNumber: ownerTreat.number, decidedBy: 'Riley Chen', choice: 'Treat', treatmentOwner: 'Jane Doe', resolveBy: roundOne.resolveBy }
      : decision));
    ctx.records.lastRecorded = { name: 'Riley Chen', count: 1 };
    await expectRefusedAtStage(ctx, 'awaiting-acceptance', 'PD172-09');
    await expectNoHorizontalOverflow(riley, `PD172-09 the participant page at ${ctx.viewport.width}px`);
  });

  await test.step('PD172-10 Riley resolves point 1, and Jane’s round 1 decisions stand', async () => {
    await riley.goto(`${participantPath(ctx.records.assessmentId)}#point-1`);
    const sheet = pointSheet(riley, 1);
    await expect(sheet, 'PD172-10 point 1’s sheet').toBeVisible();
    await expect(sheet.getByRole('group', { name: 'Answer: Changed', exact: true }).first(), 'PD172-10 the sheet reads Answer: Changed').toBeVisible();
    await sheet.getByRole('button', { name: 'Resolve Point 1', exact: true }).click();
    await expect(keptToastWith(riley, 'Point 1 resolved.'), 'PD172-10 point 1 is resolved').toBeVisible();
    // The act closes the sheet (pilot amendment 8, R6), so the status is read from the sheet opened again.
    await riley.goto(participantPath(ctx.records.assessmentId));
    await riley.goto(`${participantPath(ctx.records.assessmentId)}#point-1`);
    await expectPointStatus(sheet, 'Resolved', 'PD172-10');
    await expectNoHorizontalOverflow(riley, `PD172-10 the point sheet at ${ctx.viewport.width}px`);
    const points = await strapiRequest(ctx.api, { identity: 'Riley', method: 'GET', path: `/v1/risk_assessments/${encodeURIComponent(ctx.records.assessmentId)}/contest_points` });
    expect((points.json as { meta?: { counts?: unknown } } | null)?.meta?.counts, 'PD172-10 point 2 stays answered and point 1 is closed').toEqual({ open: 0, answered: 1, closed: 1 });

    // Without the fragment: Jane's page is already open on the assessment, so a fragment alone would not load it afresh.
    await jane.goto(participantPath(ctx.records.assessmentId));
    await expect(jane.getByText(`${requestorOnly.length} of your decisions stand`, { exact: true }), 'PD172-10 Jane’s decisions stand, none to decide again').toBeVisible();
    if (!onPhone(ctx)) {
      for (const risk of requestorOnly) {
        await expect(participantRiskCard(jane, risk.number).getByText('Your decision from round 1 stands: this risk hasn’t changed. You can revise it until the assessment is released.', { exact: true }), `PD172-10 Jane’s ${risk.number} stands`).toBeVisible();
      }
    }
    await expectNoHorizontalOverflow(jane, `PD172-10 Jane’s participant page at ${ctx.viewport.width}px`);
  });
}

/*
 * PD172-11 and PD172-12. Jane reads the history: both rounds, newest first, both points with their answers, the send
 * back, the void and the resolution, each with its part and time; Maya's history route is the not-found page. Ruling 37's
 * guard ends the slice: no open contest point is left on any assessment the Security Analyst reads.
 */
export async function readHistory(ctx: JourneyContext): Promise<void> {
  const { jane } = ctx.actors;
  const { ownerTreat } = ctx.records.risks;

  await test.step('PD172-11 Jane reads both rounds in the history', async () => {
    await jane.goto(participantPath(ctx.records.assessmentId));
    await jane.getByRole('main').getByRole('link', { name: 'History', exact: true }).filter({ visible: true }).first().click();
    await expect(jane, 'PD172-11 the history route').toHaveURL(new RegExp(`${escapeRegExp(participantPath(ctx.records.assessmentId))}/history$`));
    const main = jane.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'History', exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { level: 2, name: /^Acceptance round [12]$/ }), 'PD172-11 round 2 above round 1').toHaveText(['Acceptance round 2', 'Acceptance round 1']);
    const roundOne = main.getByRole('region', { name: 'Acceptance round 1', exact: true });
    await expect(roundOne.locator('[data-slot="badge"]').filter({ hasText: /^Returned$/ }).first(), 'PD172-11 round 1 reads Returned').toBeVisible();
    for (const line of [
      `Riley Chen raised contest point 1 on ${ownerTreat.number} · Treatment plan.`,
      'Riley Chen raised contest point 2 on Assessment details · Overall rating.',
      'answered contest point 2: Kept.',
      'Riley Chen sent the assessment back, closing acceptance round 1 as returned.',
    ]) await expect(roundOne, `PD172-11 round 1 reads “${line}”`).toContainText(line);
    for (const line of [
      'answered contest point 1: Changed.',
      `decision on ${ownerTreat.number} from round 1 was voided because the risk changed.`,
      'Recorded when round 2 opened',
      'Riley Chen resolved contest point 1.',
      pointOneReason,
      sendBackMessage,
    ]) await expect(main, `PD172-11 the history reads “${line}”`).toContainText(line);
    await expect(roundOne.getByText(/^Risk owner · .+/).first(), 'PD172-11 each entry names its part and time').toBeVisible();
    await expectAccessible(jane, 'PD172-11 the history');
    await expectNotFoundForMaya(ctx.actors.maya, guarded(ctx), 'PD172-11');
  });

  await test.step('PD172-12 no open contest point is left for the Security Analyst’s Home (ruling 37)', async () => {
    await expectNoOpenContestPoints(ctx.api, 'PD172-12');
    await expectNoHorizontalOverflow(jane, `PD172-12 the history at ${ctx.viewport.width}px`);
  });
}

/*
 * PD171-10 to PD171-12. Bob is told every risk is decided, releases the assessment and closes the request through its
 * confirmation; the request reads Closed on Jane's and Bob's surfaces and the assessment Released; Jane and Riley read
 * each risk's decision with its authority and review date. Phase 20 continues from here, from the treated risk with Jane
 * as its treatment owner.
 */
export async function releaseAndClose(ctx: JourneyContext): Promise<void> {
  const { bob, jane, riley } = ctx.actors;
  const record = `${ctx.records.assessmentNumber} · ${ctx.records.requestTitle}`;
  const accepted = ctx.records.decisions.filter((decision) => decision.choice === 'Accept').length;
  const treated = ctx.records.decisions.length - accepted;

  await test.step('PD171-10 Bob is told every risk is decided, and releases and closes', async () => {
    // Phase 17.2: the round's last recording names who recorded (Riley Chen, 1 decision, in round 2) and the round's number.
    const last = ctx.records.lastRecorded;
    await openNotification(bob, `${last.name} recorded ${counted(last.count, 'decision', 'decisions')}, and every risk is now decided: ${record}`, new RegExp(`${escapeRegExp(editorPath(ctx))}(#acceptance-round)?$`), 'PD171-10');
    const panel = bob.getByRole('region', { name: `Acceptance round ${ctx.records.acceptanceRound} is open`, exact: true });
    await expect(panel.getByText('Ready to release and close', { exact: true }), 'PD171-10 the round is ready').toBeVisible();
    await expect(panel.getByText(`${ctx.records.decisions.length} of ${ctx.records.decisions.length} risks decided`, { exact: true })).toBeVisible();
    await expectNoDecisionArea(bob, bob.getByRole('main'), 'PD171-10 Bob (the Overview)');
    // 18-16 (T-18-80): each risk's card, read in its detail sheet, holds no decision area for Bob.
    for (const risk of [ctx.records.risks.ownerAccept, ctx.records.risks.ownerTreat]) {
      await expectNoDecisionArea(bob, await openRiskSheet(bob, { assessmentDocumentId: ctx.records.assessmentId, riskNumber: risk.number }), `PD171-10 Bob on ${risk.number}`);
    }
    await bob.goto(editorPath(ctx));
    await bob.mouse.move(0, 0);
    const dialog = bob.getByRole('dialog', { name: `Release ${ctx.records.assessmentNumber} and close ${ctx.records.requestNumber}?`, exact: true });
    await openWith(panel.getByRole('button', { name: 'Release and close', exact: true }), dialog, 'PD171-10 the release and close confirmation');
    for (const line of ['The assessment becomes read-only for everyone.', 'The request closes.', `Each risk takes its decision: ${accepted} accepted, ${treated} treated.`, 'Everyone taking part is told.']) {
      await expect(dialog.getByText(line, { exact: true }), `PD171-10 the confirmation says “${line}”`).toBeVisible();
    }
    await dialog.getByRole('button', { name: 'Release and close', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(keptToastWith(bob, `${ctx.records.assessmentNumber} released. ${ctx.records.requestNumber} is closed.`), 'PD171-10 released and closed').toBeVisible();
    await expect(bob.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  await test.step('PD171-11 the request reads Closed and the assessment Released on Jane’s and Bob’s surfaces', async () => {
    for (const [page, path, who] of [[jane, `/app/requests/${encodeURIComponent(ctx.records.requestId)}`, 'Jane'], [bob, `/app/review/requests/${encodeURIComponent(ctx.records.requestId)}`, 'Bob']] as const) {
      await page.goto(path);
      await expect(page.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Closed$/ }).filter({ visible: true }).first(), `PD171-11 ${who}’s request reads Closed`).toBeVisible();
      await expectNoHorizontalOverflow(page, `PD171-11 ${who}’s request page at ${ctx.viewport.width}px`);
    }
    await bob.goto(editorPath(ctx));
    await expect(bob.locator('.page-header [data-slot="badge"]'), 'PD171-11 Bob’s assessment reads Released').toHaveText('Released');
    await jane.goto(participantPath(ctx.records.assessmentId));
    await expect(jane.getByRole('main').locator('[data-slot="badge"]').filter({ hasText: /^Released$/ }).first(), 'PD171-11 Jane’s assessment reads Released').toBeVisible();
  });

  await test.step('PD171-12 Jane and Riley read each decision with its authority and review date', async () => {
    const risks = [ctx.records.risks.ownerAccept, ctx.records.risks.ownerTreat, ...ctx.records.risks.requestorOnly];
    for (const page of [jane, riley]) {
      await page.goto(participantPath(ctx.records.assessmentId));
      await expect(page.getByText('This is the released risk assessment. The request is closed.', { exact: true })).toBeVisible();
      for (const risk of risks) {
        const decision = ctx.records.decisions.find((entry) => entry.riskId === risk.id)!;
        // Phase 17.2: the current decision's facts, its first list; a risk decided again keeps round 1's in its trail below.
        const group = participantRiskCard(page, risk.number).getByRole('region', { name: 'Decision', exact: true }).locator('dl').first();
        await expect(group.locator('dt:text-is("Decision") + dd'), `PD171-12 ${risk.number}’s decision`).toHaveText(decision.choice);
        await expect(group.locator('dt:text-is("Decided by") + dd'), `PD171-12 ${risk.number}’s decider`).toHaveText(`${decision.decidedBy} · Risk owner`);
        await expect(group.locator('dt:text-is("Authority") + dd'), `PD171-12 ${risk.number}’s authority`).toHaveText('Risk owner');
        await expect(group.locator('dt:text-is("Review by") + dd'), `PD171-12 ${risk.number}’s review date`).toHaveText(/^\d{1,2} \S+ \d{4}$/);
        if (decision.choice === 'Treat') await expect(group.locator('dt:text-is("Treatment owner") + dd'), `PD171-12 ${risk.number}’s treatment owner`).toHaveText(decision.treatmentOwner ?? '');
      }
      await expectAccessible(page, 'PD171-12 the released and closed participant page');
    }
    await expectRefusedAtStage(ctx, 'released', 'PD171-12');
  });
}

/* ---- Phase 20's slice (plan 20-23; D-30; SC2, SC6, SC7; 20-UI-SPEC §2 to §7, §12, §17) ---- */

const attachmentFixtures = join(__dirname, '..', '..', 'backend', 'tests', 'fixtures', 'attachments');
const progressNote = 'Signing configured in the test tenant';
const evidenceStatement = 'Production payment files signed since 3 March; first signed run attached';
const residualRationale = 'Signing verified in production; likelihood lowered';
const closeReason = 'Signing is in production and verified; the risk is treated.';
/* The slice's presses and fills fail within 15 s rather than waiting out the journey's budget. */
const ACT = { timeout: 15_000 } as const;

/* A resolve date as the tracking surfaces write it (20-UI-SPEC's dates: day, short month, year; UTC). */
const shortDate = (iso: string) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** The row of My risks and treatments for `riskNumber`: the table's row from 768px, otherwise its card (§2.2, §2.3). */
function myRiskRow(ctx: JourneyContext, page: Page, riskNumber: string): Locator {
  const main = page.getByRole('main');
  const link = page.getByRole('link', { name: riskNumber, exact: true });
  return onPhone(ctx)
    ? main.getByRole('list', { name: 'My risks and treatments', exact: true }).getByRole('listitem').filter({ has: link })
    : main.getByRole('table', { name: 'My risks and treatments', exact: true }).getByRole('row').filter({ has: link });
}

/**
 * Presses `button` until `target` shows: straight after a navigation the page may not have hydrated, so a lost press is
 * pressed again, and a press that landed is never repeated (TE-04).
 */
async function pressUntilVisible(button: Locator, target: Locator, message: string): Promise<void> {
  await expect(async () => {
    if (!(await target.isVisible())) await button.click({ timeout: 2_000 });
    await expect(target).toBeVisible({ timeout: 3_000 });
  }, message).toPass({ timeout: 30_000 });
}

/** The released assessment as Jane and Riley read it through the API, for D-06's before-and-after comparison. */
async function releasedReads(ctx: JourneyContext): Promise<Record<string, { status: number; json: unknown }>> {
  const assessment = `/v1/risk_assessments/${encodeURIComponent(ctx.records.assessmentId)}`;
  const reads: Record<string, { status: number; json: unknown }> = {};
  for (const identity of ['Jane', 'Riley'] as const) {
    for (const path of [assessment, `${assessment}/risks`]) {
      const read = await strapiRequest(ctx.api, { identity, method: 'GET', path });
      reads[`${identity} GET ${path}`] = { status: read.status, json: read.json };
    }
  }
  return reads;
}

/**
 * The tracking stage's API refusals (journey-guards' expectApiRefusals at `tracking`), on the evidence file and the
 * planned control the treated risk holds now, as Jane and Bob read them. 20-review E2E-10: run while the treatment is live
 * (PD20-02b) and again once the risk is closed (PD20-07), so Maya's treatment and evidence acts are refused in the state
 * where each is open to the risk's own people, not only once the risk is closed.
 */
async function expectRefusedWhileTracking(ctx: JourneyContext, label: string): Promise<GuardedRecords> {
  const { ownerAccept, ownerTreat } = ctx.records.risks;
  const evidence = await strapiRequest(ctx.api, { identity: 'Jane', method: 'GET', path: `/v1/risks/${encodeURIComponent(ownerTreat.id)}/evidence` });
  const evidenceId = (evidence.json as { data?: { id?: unknown }[] } | null)?.data?.[0]?.id;
  const implementations = await strapiRequest(ctx.api, { identity: 'Bob', method: 'GET', path: `/v1/risks/${encodeURIComponent(ownerTreat.id)}/control_implementations` });
  const controlImplementationId = (implementations.json as { data?: { documentId?: unknown }[] } | null)?.data?.[0]?.documentId;
  expect(typeof evidenceId, `${label} the evidence file’s id`).toBe('string');
  expect(typeof controlImplementationId, `${label} the planned control’s implementation id`).toBe('string');
  const records: GuardedRecords = { ...guarded(ctx), trackedRiskId: ownerTreat.id, trackedRiskNumber: ownerTreat.number };
  await expectApiRefusals(ctx.api, records, 'tracking', label, {
    contest: contestProbe(ctx),
    tracking: { treatRiskId: ownerTreat.id, acceptRiskId: ownerAccept.id, evidenceId: evidenceId as string, controlImplementationId: controlImplementationId as string },
  });
  return records;
}

/*
 * PD20-01 to PD20-07 (D-30; SC2, SC6, SC7). Jane, the treatment owner Riley's Treat decision named, finds the treated risk
 * in My risks and treatments, sets it In progress with a note and an evidence file, is refused the date change and a
 * completion without evidence, and completes it on a statement; Riley sees it Complete; Bob finds it through the
 * register's Project view, records a residual review and closes it with a reason. The released assessment reads as
 * before, the owner's history lists every act with who and when, and Maya, Riley and Bob are refused at the tracking stage.
 */
export async function sliceTrackTreatment(ctx: JourneyContext): Promise<void> {
  const { bob, jane, riley } = ctx.actors;
  const { ownerAccept, ownerTreat } = ctx.records.risks;
  const number = ownerTreat.number;
  const ownerPath = `/app/my-risks/${encodeURIComponent(ownerTreat.id)}`;
  const decision = ctx.records.decisions.find((entry) => entry.riskId === ownerTreat.id);
  const resolveBy = decision?.resolveBy ?? '';
  let before: Record<string, { status: number; json: unknown }> = {};

  await test.step('PD20-01 the released assessment as Jane and Riley read it before tracking', async () => {
    expect(decision?.choice, 'PD20-01 the treated risk was decided Treat').toBe('Treat');
    expect(decision?.treatmentOwner, 'PD20-01 Jane is its treatment owner').toBe('Jane Doe');
    before = await releasedReads(ctx);
    // 20-review E2E-04: each read is served, so the comparison in PD20-06 is of the released assessment, never of two refusals.
    for (const [read, answer] of Object.entries(before)) {
      expect(answer.status, `PD20-01 ${read} is served`).toBe(200);
      if (read.endsWith('/risks')) expect(JSON.stringify(answer.json), `PD20-01 ${read} holds the treated risk`).toContain(ownerTreat.id);
    }
  });

  await test.step('PD20-02 Jane finds the treated risk in My risks and treatments and starts its treatment', async () => {
    await jane.goto('/app');
    await expect(jane.getByRole('heading', { level: 1, name: 'Home', exact: true })).toBeVisible();
    await openFromNavigation(jane, navigationText('My risks and treatments'));
    await expect(jane, 'PD20-02 the sidebar opens My risks and treatments').toHaveURL(/\/app\/my-risks(\?show=needs-you)?$/);
    await expect(jane.getByRole('heading', { level: 1, name: 'My risks and treatments', exact: true })).toBeVisible();
    // The list is read by its search, so the row is found whatever else Jane owns.
    await jane.goto(`/app/my-risks?q=${encodeURIComponent(number)}`);
    const row = myRiskRow(ctx, jane, number);
    await expect(row, 'PD20-02 the treated risk is listed once').toHaveCount(1);
    for (const fact of ['Treatment owner', 'Low', 'Not started', `Resolve by ${shortDate(resolveBy)}`]) {
      await expect(row, `PD20-02 the row reads “${fact}”`).toContainText(fact);
    }
    await expectAccessible(jane, 'PD20-02 My risks and treatments');
    await row.getByRole('link', { name: number, exact: true }).click(ACT);
    await expect(jane, 'PD20-02 the row opens the owner page').toHaveURL(new RegExp(`${escapeRegExp(ownerPath)}$`));
    await expect(jane.getByRole('heading', { level: 1, name: number, exact: true })).toBeVisible();

    const treatment = jane.locator('#treatment');
    const inProgress = treatment.getByRole('radio', { name: 'In progress', exact: true });
    await expect(async () => {
      if ((await inProgress.getAttribute('aria-checked')) !== 'true') await inProgress.click({ timeout: 2_000 });
      await expect(inProgress).toHaveAttribute('aria-checked', 'true', { timeout: 3_000 });
    }, 'PD20-02 Jane sets In progress').toPass({ timeout: 30_000 });
    await expect(keptToastWith(jane, `${number} set to In progress.`), 'PD20-02 the progress toast').toBeVisible();
    await expect(jane.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);

    const notes = jane.locator('#progress-notes');
    await notes.getByLabel('Add a progress note', { exact: true }).fill(progressNote, ACT);
    await notes.getByRole('button', { name: 'Add note', exact: true }).click(ACT);
    await expect(notes, 'PD20-02 the note posts').toContainText(progressNote);

    const evidence = jane.locator('#evidence');
    await evidence.locator('input[type="file"]').setInputFiles(join(attachmentFixtures, 'vendor-security-pack.pdf'));
    await expect(evidence.getByRole('button', { name: 'vendor-security-pack.pdf', exact: true }), 'PD20-02 the evidence file is added').toBeVisible();
    await expectAccessible(jane, 'PD20-02 the owner page, tracked');
  });

  await test.step('PD20-02b Maya, Riley and Bob are refused while the treatment is In progress and the risk is open', async () => {
    // 20-review E2E-10: the probes' state is pinned first, so they prove the live treatment, never a closed or complete one.
    const live = await strapiRequest(ctx.api, { identity: 'Jane', method: 'GET', path: `/v1/my_risks/${encodeURIComponent(ownerTreat.id)}` });
    expect(live.status, 'PD20-02b Jane reads the treated risk').toBe(200);
    const facts = (live.json as { data?: { tracking?: { progress?: unknown; closed?: unknown } | null; closure?: unknown } } | null)?.data;
    expect([facts?.tracking?.progress, facts?.tracking?.closed, facts?.closure], 'PD20-02b the treatment is In Progress and the risk open').toEqual(['In Progress', false, null]);
    await expectRefusedWhileTracking(ctx, 'PD20-02b');
  });

  await test.step('PD20-03 Jane cannot move the date or complete without evidence, then completes on a statement', async () => {
    const treatment = jane.locator('#treatment');
    await expect(treatment.getByRole('button', { name: 'Change resolve date', exact: true }), 'PD20-03 no date control for the treatment owner').toHaveCount(0);
    const moved = await strapiRequest(ctx.api, {
      identity: 'Jane',
      method: 'PATCH',
      path: `/v1/risks/${encodeURIComponent(ownerTreat.id)}/treatment`,
      body: { field: 'treatmentResolveDate', value: isoDateFromToday(60), reason: 'A date change the treatment owner may not make.', base: { value: resolveBy } },
    });
    expect([moved.status, moved.reason], 'PD20-03 the API refuses Jane’s date change').toEqual([403, 'TREATMENT_FIELD_NOT_PERMITTED']);

    await treatment.getByRole('button', { name: 'Mark complete', exact: true }).click(ACT);
    const form = treatment.getByRole('form', { name: `Mark ${number} complete`, exact: true });
    await expect(form, 'PD20-03 the completion form').toBeVisible();
    await form.getByRole('button', { name: 'Mark complete', exact: true }).click(ACT);
    await expect(form.getByText('Write what shows the treatment is done.', { exact: true }), 'PD20-03 an empty statement is refused').toBeVisible();
    const blank = await strapiRequest(ctx.api, {
      identity: 'Jane',
      method: 'POST',
      path: `/v1/risks/${encodeURIComponent(ownerTreat.id)}/treatment/completion`,
      body: { evidenceStatement: '   ', base: { progress: 'In Progress' } },
    });
    expect([blank.status, blank.reason], 'PD20-03 the API refuses completion without evidence').toEqual([400, 'TREATMENT_EVIDENCE_REQUIRED']);

    await form.getByLabel('Evidence statement', { exact: true }).fill(evidenceStatement, ACT);
    await form.getByRole('button', { name: 'Mark complete', exact: true }).click(ACT);
    await expect(keptToastWith(jane, `${number} marked complete.`), 'PD20-03 the completion toast').toBeVisible();
    const record = treatment.locator('[data-slot="completion-record"]');
    await expect(record, 'PD20-03 the completion record names Jane').toContainText('Completed by Jane Doe');
    await expect(record).toContainText(evidenceStatement);
    await expect(treatment.locator('[data-slot="treatment-status-line"]')).toContainText('Complete');
    await expectAccessible(jane, 'PD20-03 the owner page, complete');
  });

  await test.step('PD20-04 Riley sees the treatment Complete in his list', async () => {
    await riley.goto(`/app/my-risks?q=${encodeURIComponent(number)}`);
    await expect(riley.getByRole('heading', { level: 1, name: 'My risks and treatments', exact: true })).toBeVisible();
    const row = myRiskRow(ctx, riley, number);
    await expect(row, 'PD20-04 Riley lists the treated risk').toHaveCount(1);
    await expect(row, 'PD20-04 it reads Complete').toContainText('Complete');
    await expect(row).toContainText('Risk owner');
  });

  await test.step('PD20-05 Bob finds it through the register’s Project view, reviews its residual risk and closes it', async () => {
    const main = bob.getByRole('main');
    const pill = main.getByRole('button', { name: /^View: / });
    if (onPhone(ctx)) {
      // Below 768px the register draws no views menu (20-21), and a view lives in the address (X-10): Project's own.
      await bob.goto('/app/risks?assessmentType=Project&sort=residualRating%3Adesc');
      await expect(bob.getByRole('heading', { level: 1, name: 'Risk register', exact: true })).toBeVisible();
    } else {
      await bob.goto('/app/risks');
      await expect(pill).toHaveText(/View: Standard/);
      const project = bob.getByRole('menuitemradio', { name: 'Project', exact: true });
      await pressUntilVisible(pill, project, 'PD20-05 the views menu opens');
      await project.click(ACT);
      await expect(bob, 'PD20-05 View: Project writes its type into the address').toHaveURL(/assessmentType=Project/);
      await expect(pill).toHaveText(/View: Project/);
    }
    await expectAccessible(bob, 'PD20-05 the register’s Project view');
    const url = new URL(bob.url());
    expect(url.searchParams.get('assessmentType'), 'PD20-05 the register shows the Project view').toBe('Project');
    url.searchParams.set('q', number);
    await bob.goto(url.toString());
    if (!onPhone(ctx)) await expect(pill).toHaveText(/View: Project/);
    await main.getByRole('link', { name: number, exact: true }).filter({ visible: true }).first().click(ACT);
    await expect(bob, 'PD20-05 the register opens the risk').toHaveURL(new RegExp(`/app/risks/${escapeRegExp(encodeURIComponent(ownerTreat.id))}$`));
    await expect(bob.getByRole('heading', { level: 1, name: number, exact: true })).toBeVisible();
    await expectAccessible(bob, 'PD20-05 the post-release panel');

    const sheet = bob.getByRole('dialog', { name: `Record a residual review of ${number}`, exact: true });
    await pressUntilVisible(bob.getByRole('button', { name: 'Record residual review', exact: true }), sheet, 'PD20-05 the residual review sheet opens');
    // The sheet opens on the matrix (§7.1); a closed picker opens from its rating button.
    const rare = sheet.getByRole('radio', { name: /^Likelihood Rare, consequence Minor:/ });
    const ratingButton = sheet.getByRole('button', { name: new RegExp(`^Residual rating for ${escapeRegExp(number)}:`) });
    // 20-review E2E-15: the sheet draws the matrix or its rating button, never both; whichever it drew is waited for first.
    await expect(rare.or(ratingButton), 'PD20-05 the sheet draws its rating').toBeVisible();
    if (!(await rare.isVisible())) await ratingButton.click(ACT);
    await rare.click(ACT);
    await sheet.getByRole('button', { name: 'Apply rating', exact: true }).click(ACT);
    await sheet.getByLabel('Rationale', { exact: true }).fill(residualRationale, ACT);
    await sheet.getByRole('button', { name: 'Record review', exact: true }).click(ACT);
    await expect(sheet).toBeHidden();
    await expect(keptToastWith(bob, `Residual review of ${number} recorded.`), 'PD20-05 the review is recorded').toBeVisible();

    // The governance step is an alert dialog (20-UI-SPEC §7.2).
    const dialog = bob.getByRole('alertdialog', { name: `Close ${number}?`, exact: true });
    await pressUntilVisible(bob.getByRole('button', { name: 'Close risk', exact: true }), dialog, 'PD20-05 the close confirmation opens');
    await expect(dialog.getByText('It leaves the open register and the exposure figures. Tracking, reminders and any decision review stop. You can reopen it with a reason.', { exact: true })).toBeVisible();
    await dialog.getByLabel('Reason for closing', { exact: true }).fill(closeReason, ACT);
    await dialog.getByRole('button', { name: 'Close risk', exact: true }).click(ACT);
    await expect(dialog).toBeHidden();
    await expect(keptToastWith(bob, `${number} closed.`), 'PD20-05 the risk is closed').toBeVisible();
    await expect(bob.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });

  await test.step('PD20-06 the released assessment reads as released, and Jane’s history lists every act', async () => {
    expect(await releasedReads(ctx), 'PD20-06 the released reads are unchanged by tracking (D-06)').toEqual(before);
    await jane.goto(ownerPath);
    await expect(jane.getByRole('heading', { level: 1, name: number, exact: true })).toBeVisible();
    await expect(jane.locator('#treatment').getByText('Risk closed', { exact: true }), 'PD20-06 the owner page says the risk is closed').toBeVisible();
    await expectAccessible(jane, 'PD20-06 the owner page, closed');
    const history = jane.getByRole('dialog').filter({ has: jane.getByRole('heading', { name: `History of ${number}`, exact: true }) });
    await pressUntilVisible(jane.getByRole('main').getByRole('button', { name: 'History', exact: true }), history, 'PD20-06 the history opens');
    const changes = history.getByRole('list', { name: `Changes to ${number}`, exact: true });
    /*
     * 20-review E2E-05: each act names its own actor (20-UI-SPEC §12): Jane, whom Jane may see, by name and the part she
     * acted in; Bob, whom she may not, by his part alone. The release baseline is recorded by the first act after release,
     * Jane's progress, so its row names no one (20-review item 13, the pilot's ruling of 2026-12-02): it reads its instant
     * alone. The instant is the X-3 date and time the sheet writes.
     */
    const instant = String.raw`\d{1,2} \S+ \d{4},? \d{1,2}:\d{2}\s?[AaPp][Mm](?: UTC)?`;
    const acts: ReadonlyArray<readonly [string, string | null]> = [
      ['Values at release recorded', null],
      ['Progress set to In progress', 'Jane Doe · Treatment owner'],
      ['Progress note added', 'Jane Doe · Treatment owner'],
      ['Evidence added', 'Jane Doe · Treatment owner'],
      ['Treatment marked complete', 'Jane Doe · Treatment owner'],
      ['Residual review recorded', 'Security Analyst'],
      ['Risk closed', 'Security Analyst'],
    ];
    for (const [label, who] of acts) {
      const entry = changes.getByRole('listitem').filter({ has: jane.locator('[data-history-label]').getByText(label, { exact: true }) });
      await expect(entry, `PD20-06 the history lists “${label}” once`).toHaveCount(1);
      const attribution = entry.locator('[data-history-label] + p');
      if (who === null) await expect(attribution, `PD20-06 “${label}” says when, and names no one`).toHaveText(new RegExp(`^${instant}$`));
      else await expect(attribution, `PD20-06 “${label}” says when, and that ${who} did it`).toHaveText(new RegExp(`^${instant} by ${escapeRegExp(who)}$`));
    }
    await jane.keyboard.press('Escape');
    await expect(history).toBeHidden();
  });

  await test.step('PD20-07 Maya, Riley and Bob are refused at the tracking stage', async () => {
    const records = await expectRefusedWhileTracking(ctx, 'PD20-07');
    await expectNotFoundForMaya(ctx.actors.maya, records, 'PD20-07');

    /*
     * 20-review E2E-03: Maya's own My risks and treatments holds neither of the journey's released risks, open or closed.
     * Each is searched by its own number, the search PD20-02 proved lists the risk for a person who holds it.
     */
    const maya = ctx.actors.maya;
    for (const risk of [ownerTreat, ownerAccept]) {
      for (const show of ['open', 'closed'] as const) {
        await maya.goto(`/app/my-risks?show=${show}&q=${encodeURIComponent(risk.number)}`);
        await expect(maya.getByRole('heading', { level: 1, name: 'My risks and treatments', exact: true })).toBeVisible();
        await expect(maya.getByRole('main').getByText('No risks match these filters', { exact: true }), `PD20-07 Maya’s ${show} risks find nothing for ${risk.number}`).toBeVisible();
        await expect(maya.getByRole('main').getByRole('link', { name: risk.number, exact: true }), `PD20-07 Maya’s ${show} risks have no row for ${risk.number}`).toHaveCount(0);
      }
    }

    // The analyst cannot accept: Bob's register detail of the accepted risk draws no review of its acceptance.
    await bob.goto(`/app/risks/${encodeURIComponent(ownerAccept.id)}`);
    await expect(bob.getByRole('heading', { level: 1, name: ownerAccept.number, exact: true })).toBeVisible();
    await expect(bob.getByRole('heading', { level: 2, name: 'Decision review', exact: true }), 'PD20-07 the accepted risk’s decision review shows').toBeVisible();
    await expect(bob.getByRole('button', { name: 'Review acceptance', exact: true }), 'PD20-07 Bob has no Review acceptance').toHaveCount(0);
    await expect(bob.getByRole('heading', { name: 'Review acceptance', exact: true }), 'PD20-07 Bob has no review form').toHaveCount(0);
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
          decisions: [],
          acceptanceRound: 0,
          contestPoints: [],
          lastRecorded: { name: 'Jane Doe', count: 0 },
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
        // Phase 17.1's slice (17.1-CONTEXT D-69): the planned control sits on ownerTreat and ownerAccept has none.
        await submitFinalAssessment(ctx);
        // Phase 17.2's slice (17.2-CONTEXT D-27): round 1's decisions and its contest points, the rework, round 2.
        await contestRoundOne(ctx);
        await reworkAndResubmit(ctx);
        await decideRoundTwo(ctx);
        await releaseAndClose(ctx);
        await readHistory(ctx);
        await sliceTrackTreatment(ctx);
      } finally {
        /*
         * Ruling 37: a failed run leaves no open contest point for the specs after it. TE-07: tidied by the assessment, set
         * as soon as it is created, so a point the server applied is withdrawn even if its step failed before recording it.
         */
        if (ctx.records.assessmentId) {
          await withdrawOpenContestPointsOn(request, ctx.records.assessmentId);
          // TE-02: a run that failed mid-round leaves no decision waiting on Riley or Jane for the run at the next width.
          await recallOpenAcceptanceRound(request, ctx.records.assessmentId, 'The journey test stopped, so its round is recalled.');
        }
        await closeActors(Object.values(actors));
      }
    });
  }
});
