import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { strapiHealthUrl } from './harness-urls';
import { expectApiRefusals, expectNotFoundForMaya, type GuardedRecords } from './helpers/journey-guards';
import { signInAs } from './helpers/navigation';
import { signInAsPersona } from './helpers/persona-sign-in';
import { releaseThroughAcceptance } from './helpers/assessment-release';
import { createSubmittedRequest } from './helpers/requests';
import {
  addProposedControl,
  arrangeConfirmedDraft,
  closeActors,
  closeRound,
  completeForReleaseKeepingOwner,
  editorRisks,
  expectAccessible,
  expectResponseSaved,
  markNotificationRead,
  newActorPage,
  nominateRiskOwner,
  openEditorRiskCard,
  openResponseArea,
  participantPath,
  releaseForResponse,
  runStamp,
  submitResponse,
  keptToastWith,
  yourResponsePanel,
  type EditorRisk,
  type Viewport,
} from './helpers/response-journey';
import { strapiRequest } from './helpers/strapi-api';

/*
 * Phase 17's remaining paths and refusals (plan 17-19; D-76; SC1 to SC5; decision 3b), beside the post-demo journey
 * (risk-owner-journey.spec.ts), which this spec does not repeat:
 * - SC1: release for response waits for an eligible risk owner on every risk, in the UI and the API
 *   (RELEASE_FOR_RESPONSE_NOT_READY), and the assigned Security Analyst is never one (OWNER_IS_ASSIGNED_ANALYST);
 * - the people search needs two letters and answers with display names only;
 * - the editing pause while a round is open (RESPONSE_ROUND_OPEN), and round 2 carrying an unsubmitted response forward;
 * - the release tail and the two notifications, as two width tests in the desktop project (1440x900 and 375x812, each
 *   opening its actors' contexts at its viewport; Phase 19.1 ruling 2: playwright.config.ts is unchanged).
 * Every test creates its own records, run-unique per test and width. Direct Strapi calls only prove refusals and the
 * search's projection, as the named persona with the development identity header (helpers/strapi-api.ts).
 */

const commentField = 'Comment for the Security Analyst (optional)';

type Arranged = Awaited<ReturnType<typeof arrangeConfirmedDraft>> & { title: string; risks: EditorRisk[] };

/** Jane submits a Project request; Bob picks it up, asks, drafts and confirms it (the journey's arrangement). */
async function arrangeAssessment(jane: Page, bob: Page, purpose: string, viewport: Viewport): Promise<Arranged> {
  const title = `${purpose} ${runStamp(viewport)}`;
  const drafted = await arrangeConfirmedDraft({
    jane,
    bob,
    title,
    label: purpose,
    raise: (page) => createSubmittedRequest(page, { title, assessmentType: 'Project', businessCriticality: 'High', dueDate: null }),
  });
  const risks = await editorRisks(bob);
  expect(risks.length, `${purpose}: the draft holds risks`).toBeGreaterThan(1);
  return { ...drafted, title, risks };
}

async function signedIn(page: Page, role: 'Requestor' | 'Security Analyst' | 'Secondary Requestor' | 'Payroll Manager'): Promise<Page> {
  if (role === 'Payroll Manager') await signInAsPersona(page, role);
  else await signInAs(page, role);
  return page;
}

async function expectStrapiHealthy(request: APIRequestContext): Promise<void> {
  const health = await request.get(strapiHealthUrl);
  if (!health.ok()) throw new Error(`SERVER_STRAPI_HEALTH_FAILED:${health.status()}`);
}

const assessmentPath = (assessmentId: string) => `/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const desktop: Viewport = { width: 1440, height: 900 };

test('SC1 release for response waits for an eligible owner on every risk, and the assigned analyst can’t own one', async ({ browser, request }) => {
  test.setTimeout(420_000);
  await expectStrapiHealthy(request);
  const jane = await signedIn(await newActorPage(browser, desktop), 'Requestor');
  const bob = await signedIn(await newActorPage(browser, desktop), 'Security Analyst');
  try {
    const arranged = await arrangeAssessment(jane, bob, 'SC1 owners before release', desktop);
    const last = arranged.risks[arranged.risks.length - 1];
    const others = arranged.risks.slice(0, -1);

    await test.step('with no risk owner, release for response is not offered and the API refuses it', async () => {
      await expect(bob.locator('[data-slot="card"]').filter({ has: bob.getByRole('heading', { level: 2, name: 'Release for response', exact: true }) }).getByText(/^\d+ of \d+ requirements met$/), 'the readiness card counts what is met').toBeVisible();
      await expect(bob.getByText('Missing: Eligible risk owner', { exact: true }), 'each risk waits for an eligible risk owner').toHaveCount(arranged.risks.length);
      await expect(bob.getByRole('button', { name: 'Release for response', exact: true }), 'release for response is not offered').toHaveCount(0);
      const refused = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${assessmentPath(arranged.assessmentId)}/response_rounds`, body: {} });
      expect([refused.status, refused.reason], 'the API refuses release for response').toEqual([409, 'RELEASE_FOR_RESPONSE_NOT_READY']);
    });

    await test.step('an unowned risk keeps Eligible risk owner outstanding', async () => {
      await nominateRiskOwner(bob, { mode: 'selected', term: 'Ja', name: 'Jane Doe', riskNumbers: others.map((risk) => risk.number) });
      await bob.reload();
      await expect(bob.getByText('Missing: Eligible risk owner', { exact: true }), 'only the unowned risk waits').toHaveCount(1);
      await expect(bob.getByRole('link', { name: last.number, exact: true }).first(), 'the outstanding row names the unowned risk').toBeVisible();
      await expect(bob.getByRole('button', { name: 'Release for response', exact: true })).toHaveCount(0);
      const refused = await strapiRequest(request, { identity: 'Bob', method: 'POST', path: `${assessmentPath(arranged.assessmentId)}/response_rounds`, body: {} });
      expect([refused.status, refused.reason], 'the API still refuses release for response').toEqual([409, 'RELEASE_FOR_RESPONSE_NOT_READY']);
    });

    await test.step('the picker needs two letters and lists the assigned analyst as not eligible', async () => {
      await bob.mouse.move(0, 0);
      await bob.getByRole('region', { name: 'Participants' }).getByRole('button', { name: 'Set owners by risk', exact: true }).click();
      const sheet = bob.getByRole('dialog', { name: 'Set risk owners' });
      await expect(sheet).toBeVisible();
      const picker = sheet.getByRole('combobox', { name: 'Risk owner', exact: true });
      await picker.fill('B');
      await expect(bob.getByText('Type at least 2 letters of a name.', { exact: true }), 'one letter sends nothing').toBeVisible();
      await picker.fill('Bo');
      const bobOption = bob.getByRole('listbox', { name: 'Risk owner results' }).getByRole('option', { name: /^Bob Doe\b/ });
      await expect(bobOption, 'the assigned analyst is listed').toBeVisible();
      await expect(bobOption, 'as not eligible').toHaveAttribute('aria-disabled', 'true');
      await expect(bobOption).toContainText('Assigned Security Analyst - can’t own a risk');
      // The keyboard path (X-40): the first option is active and Enter chooses it, which does nothing for him.
      await picker.press('ArrowDown');
      await expect(picker).toHaveAttribute('aria-activedescendant', String(await bobOption.getAttribute('id')));
      await picker.press('Enter');
      await expect(sheet.getByText('Selected risk owner: Bob Doe', { exact: true }), 'choosing the assigned analyst does nothing').toHaveCount(0);
      await expectAccessible(bob, 'the nomination sheet with the not-eligible analyst');
      await sheet.getByRole('button', { name: 'Close risk owners' }).click();
      await expect(sheet).toBeHidden();
    });

    await test.step('the API refuses the assigned analyst as risk owner, and its search answers with names only', async () => {
      const short = await strapiRequest(request, { identity: 'Jane', method: 'GET', path: '/v1/users?search=a' });
      expect(short.status, 'one letter is refused (400)').toBe(400);
      const found = await strapiRequest(request, { identity: 'Jane', method: 'GET', path: '/v1/users?search=Ri' });
      expect(found.status, 'two letters search').toBe(200);
      const rows = (found.json as { data: Array<Record<string, unknown>> }).data;
      expect(rows.length, 'the search is bounded to 20 people').toBeLessThanOrEqual(20);
      for (const row of rows) expect(Object.keys(row).sort(), 'each result is a documentId and a displayName only').toEqual(['displayName', 'documentId']);
      expect(rows.map((row) => row.displayName), 'two letters find Riley Chen').toContain('Riley Chen');
      for (const row of rows) expect(String(row.displayName), 'every result is a person found by name').toMatch(/ri/i);

      const bobRows = await strapiRequest(request, { identity: 'Jane', method: 'GET', path: '/v1/users?search=Bob' });
      const bobId = (bobRows.json as { data: Array<{ documentId: string; displayName: string }> }).data.find((row) => row.displayName === 'Bob Doe')?.documentId;
      expect(bobId, 'the search finds Bob Doe').toBeTruthy();
      const refused = await strapiRequest(request, {
        identity: 'Bob',
        method: 'PUT',
        path: `${assessmentPath(arranged.assessmentId)}/risk_owners`,
        body: { owners: [{ riskId: last.id, ownerId: bobId }] },
      });
      expect([refused.status, refused.reason], 'the assigned analyst can’t own a risk').toEqual([409, 'OWNER_IS_ASSIGNED_ANALYST']);
    });

    await test.step('an owner on the last risk makes the assessment ready', async () => {
      await nominateRiskOwner(bob, { mode: 'selected', term: 'Ja', name: 'Jane Doe', riskNumbers: [last.number] });
      await bob.reload();
      await expect(bob.getByText('Ready to release for response', { exact: true })).toBeVisible();
      await expect(bob.getByRole('button', { name: 'Release for response', exact: true })).toBeVisible();
    });
  } finally {
    await closeActors([jane, bob]);
  }
});

test('the editing pause holds while a round is open, and round 2 carries an unsubmitted response forward', async ({ browser, request }) => {
  test.setTimeout(420_000);
  await expectStrapiHealthy(request);
  const jane = await signedIn(await newActorPage(browser, desktop), 'Requestor');
  const bob = await signedIn(await newActorPage(browser, desktop), 'Security Analyst');
  try {
    const arranged = await arrangeAssessment(jane, bob, 'Pause and carry forward', desktop);
    const first = arranged.risks[0];
    const editor = `/app/review/assessments/${encodeURIComponent(arranged.assessmentId)}`;
    const comment = 'Our supplier contract names a recovery test each year.';

    await test.step('Bob releases round 1, and editing pauses in the UI and the API', async () => {
      await nominateRiskOwner(bob, { mode: 'every', term: 'Ja', name: 'Jane Doe' });
      await bob.reload();
      await releaseForResponse(bob, { assessmentNumber: arranged.assessmentNumber, round: 1, people: ['Jane Doe · Requestor'], message: 'Round 1: tell me what you have in place.' });
      await bob.reload();
      await expect(bob.getByText('Editing is paused while round 1 is open. Close the round to edit, decide responses or ask the AI.', { exact: true })).toBeVisible();
      // Code review TE-06: 17.1 retired `Release assessment`; the controls that must be absent are the current ones.
      await expect(bob.getByRole('button', { name: 'Submit final assessment' }), 'submission is not offered while round 1 is open').toHaveCount(0);
      await expect(bob.getByRole('button', { name: 'Release and close' }), 'release and close is not offered while round 1 is open').toHaveCount(0);
      // 18-16 (D-06): the risk form is read in its detail sheet, whose card has loaded, so the absence is never vacuous.
      const firstCard = await openEditorRiskCard(bob, arranged.assessmentId, first);
      await expect(firstCard.getByRole('button', { name: 'Save risk' }), 'the risk forms are read-only').toHaveCount(0);
      const patched = await strapiRequest(request, { identity: 'Bob', method: 'PATCH', path: `/v1/risks/${encodeURIComponent(first.id)}`, body: { riskStatement: 'Changed while the round is open.' } });
      expect([patched.status, patched.reason], 'the API refuses an edit while the round is open').toEqual([409, 'RESPONSE_ROUND_OPEN']);
    });

    await test.step('Jane drafts a comment and does not submit', async () => {
      await jane.goto(participantPath(arranged.assessmentId));
      const { area } = await openResponseArea(jane, first.number);
      await area.getByRole('textbox', { name: commentField, exact: true }).fill(comment);
      await area.getByRole('textbox', { name: commentField, exact: true }).blur();
      await expectResponseSaved(jane, 1);
    });

    await test.step('Bob closes round 1 with Jane outstanding and releases round 2', async () => {
      await bob.goto(editor);
      await closeRound(bob, 1, true);
      await bob.reload();
      await expect(bob.getByText(/^Round 1 closed .+\. Releasing again opens round 2\.$/), 'the card says releasing again opens round 2').toBeVisible();
      await releaseForResponse(bob, { assessmentNumber: arranged.assessmentNumber, round: 2, people: ['Jane Doe · Requestor'], message: 'Round 2: anything to add?' });
    });

    await test.step('Jane’s unsubmitted response from round 1 is carried into round 2', async () => {
      await jane.goto(participantPath(arranged.assessmentId));
      await expect(yourResponsePanel(jane, 2).getByText('Your unsubmitted response from round 1 is carried into this round.', { exact: true })).toBeVisible();
      const { area } = await openResponseArea(jane, first.number);
      await expect(area.getByRole('textbox', { name: commentField, exact: true }), 'the draft’s comment is kept').toHaveValue(comment);
    });

    /*
     * TE-12: the run shares one database, desktop then mobile, so round 2 is closed here: no later test (the whole mobile
     * project among them) meets Jane's response still awaited on her Home, her My risk assessments or the analyst queue.
     */
    await test.step('Bob closes round 2, so no later test meets Jane’s response still awaited', async () => {
      const awaited = `/app/assessments?awaiting=me&q=${encodeURIComponent(arranged.assessmentNumber)}`;
      const row = jane.getByRole('main').getByRole('link', { name: arranged.assessmentNumber, exact: true }).filter({ visible: true });
      await jane.goto(awaited);
      await expect(row.first(), 'round 2 awaits Jane’s response').toBeVisible();
      await bob.goto(editor);
      await closeRound(bob, 2, true);
      await jane.goto(awaited);
      await expect(jane.getByRole('main').getByText('No risk assessments match these filters', { exact: true }), 'nothing awaits Jane once round 2 is closed').toBeVisible();
      await expect(row).toHaveCount(0);
    });
  } finally {
    await closeActors([jane, bob]);
  }
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
  test(`the release tail and notifications at ${viewport.width} @journey`, async ({ browser, request }) => {
    test.setTimeout(540_000);
    await expectStrapiHealthy(request);
    const jane = await signedIn(await newActorPage(browser, viewport), 'Requestor');
    const bob = await signedIn(await newActorPage(browser, viewport), 'Security Analyst');
    const riley = await signedIn(await newActorPage(browser, viewport), 'Payroll Manager');
    const maya = await signedIn(await newActorPage(browser, viewport), 'Secondary Requestor');
    try {
      const label = `the release tail at ${viewport.width}`;
      const arranged = await arrangeAssessment(jane, bob, 'Release tail', viewport);
      const [rileysRisk, janesRisk] = arranged.risks;
      const record = `${arranged.assessmentNumber} · ${arranged.title}`;
      const editor = `/app/review/assessments/${encodeURIComponent(arranged.assessmentId)}`;
      const exportPath = `${assessmentPath(arranged.assessmentId)}/export?format=csv&table=risks`;
      const guarded: GuardedRecords = {
        assessmentId: arranged.assessmentId,
        assessmentNumber: arranged.assessmentNumber,
        requestTitle: arranged.title,
        riskId: rileysRisk.id,
        notRileysRiskId: janesRisk.id,
      };
      const proposal = 'Supplier access review';

      await test.step('Bob names the owners and releases for response', async () => {
        await nominateRiskOwner(bob, { mode: 'every', term: 'Ja', name: 'Jane Doe' });
        await nominateRiskOwner(bob, { mode: 'selected', term: 'Ri', name: 'Riley Chen', riskNumbers: [rileysRisk.number] });
        await bob.reload();
        await releaseForResponse(bob, {
          assessmentNumber: arranged.assessmentNumber,
          round: 1,
          people: ['Jane Doe · Requestor', 'Riley Chen · Risk owner of 1 risk'],
          message: 'Tell me which controls you have on your risk.',
        });
      });

      await test.step('before release, Riley’s report isn’t available yet and the export is refused', async () => {
        await riley.goto(participantPath(arranged.assessmentId));
        await expect(riley.getByRole('heading', { level: 1, name: 'Risk assessment', exact: true })).toBeVisible();
        await expect(riley.getByRole('link', { name: 'Print report' }), 'no Print report before release').toHaveCount(0);
        await expect(riley.getByRole('button', { name: `Export ${arranged.assessmentNumber}` }), 'no Export before release').toHaveCount(0);
        await riley.goto(`${participantPath(arranged.assessmentId)}/report`);
        await expect(riley.getByRole('heading', { name: 'This report isn’t available yet', exact: true })).toBeVisible();
        await expect(riley.getByText('You can print it once the risk assessment is released.', { exact: true })).toBeVisible();
        await expect(riley.getByRole('link', { name: 'Back to the risk assessment', exact: true })).toBeVisible();
        await expectAccessible(riley, `${label}: the report before release`);
        const early = await strapiRequest(request, { identity: 'Riley', method: 'GET', path: exportPath });
        expect([early.status, early.reason], 'the export before release is 409 ASSESSMENT_NOT_RELEASED').toEqual([409, 'ASSESSMENT_NOT_RELEASED']);
      });

      await test.step('Riley is asked as a risk owner, marks it read, and proposes a control', async () => {
        await markNotificationRead(riley, `A Security Analyst asked for your response as a risk owner: ${record}`, label);
        await riley.goto(participantPath(arranged.assessmentId));
        const { area, done } = await openResponseArea(riley, rileysRisk.number);
        await addProposedControl(riley, area, 1, {
          title: proposal,
          description: 'The supplier’s access is reviewed every quarter.',
          status: 'Existing',
          ownerTerm: 'Ri',
          ownerName: 'Riley Chen',
          evidence: 'The quarterly access review record.',
        });
        await done();
        await submitResponse(riley, 1);
      });

      await test.step('Bob is told Riley submitted, and marks it read', async () => {
        await markNotificationRead(bob, `Riley Chen submitted a response to round 1: ${record}`, label);
      });

      await test.step('Bob closes the round, decides the response, completes the risks, and the risk owners decide before he releases and closes', async () => {
        await bob.goto(editor);
        await closeRound(bob, 1, true);
        await bob.reload();
        const item = (await openEditorRiskCard(bob, arranged.assessmentId, rileysRisk)).getByRole('region', { name: 'Responses', exact: true }).getByRole('article', { name: proposal, exact: true });
        await bob.mouse.move(0, 0);
        await item.getByRole('button', { name: 'Reject', exact: true }).click();
        await item.getByRole('textbox', { name: 'Reason', exact: true }).fill('Quarterly reviews already appear in the supplier assurance record.');
        await item.getByRole('button', { name: 'Reject proposal', exact: true }).click();
        await expect(keptToastWith(bob, 'Proposal rejected.')).toBeVisible();
        await bob.reload();
        for (const risk of arranged.risks) await completeForReleaseKeepingOwner(bob, await openEditorRiskCard(bob, arranged.assessmentId, risk), `${label}: ${risk.number}`);
        // Phase 17.1 (D-69): Bob submits the final assessment, Riley and Jane decide their risks, and Bob releases and closes.
        await releaseThroughAcceptance({ analyst: bob, deciders: [riley, jane] }, arranged);
      });

      await test.step('after release Riley prints and exports, and Maya gets the missing record’s answer', async () => {
        await riley.goto(participantPath(arranged.assessmentId));
        await expect(riley.getByText('This is the released risk assessment. The request is closed.', { exact: true })).toBeVisible();
        await expect(riley.getByRole('link', { name: 'Print report' }), 'Print report once released').toBeVisible();
        await expect(riley.getByRole('button', { name: `Export ${arranged.assessmentNumber}` }), 'Export once released').toBeVisible();
        await expectAccessible(riley, `${label}: the released participant page`);
        const exported = await strapiRequest(request, { identity: 'Riley', method: 'GET', path: exportPath });
        expect(exported.status, 'Riley exports the released assessment').toBe(200);
        const mayaExport = await strapiRequest(request, { identity: 'Maya', method: 'GET', path: exportPath });
        expect(mayaExport.status, 'Maya’s export is the missing record’s 404').toBe(404);
        await expectApiRefusals(request, guarded, 'released', label);
        await expectNotFoundForMaya(maya, guarded, label);
      });
    } finally {
      await closeActors([jane, bob, riley, maya]);
    }
  });
}

