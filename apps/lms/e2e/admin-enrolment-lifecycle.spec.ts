import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Locator } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { GATE_TAGS, inventoryGate } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';

// Real signed OIDC, disposable Strapi and the existing Admin harness. No protocol fixture or delivery claim.
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.beforeEach(async ({}, info) => { info.setTimeout(1_200_000); runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
test.setTimeout(1_200_000);
const root = `${realApi}/api/v1/lms/admin/enrolments`;
const href = (id: string) => `/admin/enrolments/${id}`;
async function open(page: Page, title: string) {
  const button = page.getByRole('button', { name: title, exact: true });
  await button.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('alertdialog', { name: title, exact: true });
  await expect(dialog).toBeVisible(); return dialog;
}
async function confirm(dialog: Locator, title: string, reason = 'The family reviewed this lifecycle change.') {
  await dialog.getByLabel('Reason for the family').fill(reason);
  await dialog.getByRole('button', { name: title, exact: true }).press('Enter');
  await expect(dialog).toBeHidden({ timeout: 60_000 });
}
function centreNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date()).map(part => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

test('complete lifecycle, explicit successor approval, safe password setup and successful family contact preserve identity and work', async ({ page, context, request }) => {
  const prepared = await runtime.prepareAdminEnrolments('lifecycle');
  const lifecycle = prepared.lifecycle; expect(lifecycle).toBeDefined(); if (!lifecycle) throw new Error('Missing real lifecycle fixture');
  const headers = { authorization: `Bearer ${runtime.credentials.adminOne}` };
  const read = async (id: string) => {
    const response = await request.get(`${root}/${id}`, { headers }); expect(response.status()).toBe(200); return (await response.json()).data;
  };
  // Retirement proof uses real requests after boot, alongside the complete portal job below.
  for (const suffix of ['approve', 'password-setup']) for (const prefix of ['', '/api']) {
    const response = await request.post(`${realApi}${prefix}/lms/enrolments/${lifecycle.trialIds[0]}/${suffix}`, { headers, data: { data: {} } });
    expect([404, 405]).toContain(response.status());
  }
  await runtime.session(context, 'adminOne');
  // Future trials can be cancelled but cannot record attendance or silently grant work access.
  for (let index = 0; index < lifecycle.trialIds.length; index++) {
    const id = lifecycle.trialIds[index]!;
    await page.goto(href(id));
    const dialog = await open(page, 'Book trial');
    await dialog.getByRole('combobox', { name: 'Trial session', exact: true }).selectOption(lifecycle.sessionIds[index]!);
    await expect(dialog.getByText('A trial does not give access to regular class work.')).toBeVisible();
    if (index === 0) { expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]); await inventoryGate(page, 'Book trial confirmation'); }
    await confirm(dialog, 'Book trial');
    expect((await read(id)).lifecycleStatus).toBe('TRIAL');
    const learnerHeaders = { authorization: `Bearer ${lifecycle.trialCredentials[index]!.bearer}` };
    const membership = await request.get(`${realApi}/api/v1/lms/me/membership`, { headers: learnerHeaders });
    expect(membership.status()).toBe(200); expect((await membership.json()).data.hasStudentEnrolment).toBe(false);
    const work = await request.get(`${realApi}/api/v1/lms/classes/${prepared.classId}`, { headers: learnerHeaders });
    // No Student grant before placement: the function policy refuses before any record is read.
    expect(work.status()).toBe(403);
    const outcome = await open(page, 'Record trial outcome');
    await expect(outcome.getByRole('radio', { name: 'Attended', exact: true })).toBeDisabled();
    await expect(outcome.getByRole('radio', { name: 'Did not attend' })).toBeDisabled();
    if (index === 2) {
      await outcome.getByRole('radio', { name: 'Cancelled', exact: true }).press('Space');
      await confirm(outcome, 'Record trial outcome');
      expect((await read(id)).trial.outcome).toBe('CANCELLED');
    } else await outcome.getByRole('button', { name: 'Keep enrolment unchanged' }).click();
  }
  // Only fixture time changes. No enrolment state, membership or attendance outcome is patched.
  await runtime.adminControl('finishAdminTrialSessions');
  for (const [index, label] of ['Attended', 'Did not attend'].entries()) {
    const id = lifecycle.trialIds[index]!;
    await page.goto(href(id));
    const dialog = await open(page, 'Record trial outcome');
    await dialog.getByRole('radio', { name: label, exact: true }).press('Space');
    await confirm(dialog, 'Record trial outcome');
    expect((await read(id)).lifecycleStatus).toBe('WAITLIST');
    await expect(page.getByText('Lifecycle: Waitlist', { exact: true })).toBeVisible();
  }
  await page.goto(href(lifecycle.trialIds[0]!));
  let dialog = await open(page, 'Place in class');
  await dialog.getByRole('combobox', { name: 'Class', exact: true }).selectOption(prepared.classId);
  await inventoryGate(page, 'Explicit placement after supervised trial');
  await confirm(dialog, 'Place in class');
  expect((await read(lifecycle.trialIds[0]!)).lifecycleStatus).toBe('ENROLLED');

  // Password setup has a real, safe not-configured outcome in this isolated runtime. Never a family-contact acknowledgement.
  await page.goto(href(lifecycle.enrolledId));
  const beforePassword = await read(lifecycle.enrolledId);
  dialog = await open(page, 'Send password setup');
  await expect(dialog.getByLabel('Reason for the family')).toHaveCount(0);
  const bodies: string[] = [];
  let dropped = false;
  await page.route('**/admin/enrolments/**', async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await dialog.getByRole('button', { name: 'Send password setup', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Retry this change' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await inventoryGate(page, 'Unknown password response with reduced motion');
  await dialog.getByRole('button', { name: 'Retry this change' }).press('Enter');
  await expect(dialog).toBeHidden();
  expect(bodies).toHaveLength(2); expect(bodies[1]).toBe(bodies[0]);
  await page.unroute('**/admin/enrolments/**');
  await expect(page.getByText('Password setup was not sent. Check the account setup, then try again.')).toBeVisible();
  expect((await read(lifecycle.enrolledId)).pendingContacts).toEqual(beforePassword.pendingContacts);

  // Administrator Two performs the same-term transfer to a second campus. Open the returned successor.
  await runtime.session(context, 'adminTwo');
  await page.goto(href(lifecycle.enrolledId));
  dialog = await open(page, 'Transfer enrolment');
  await dialog.getByRole('combobox', { name: 'Target class', exact: true }).selectOption(prepared.secondClassId);
  await expect(dialog.getByRole('option', { name: /Journey later-term/ })).toHaveCount(0);
  await inventoryGate(page, 'Transfer destination and consequences');
  await confirm(dialog, 'Transfer enrolment');
  await expect(page).not.toHaveURL(new RegExp(`${lifecycle.enrolledId}$`));
  const successorId = new URL(page.url()).pathname.split('/').pop()!;
  const successor = await read(successorId);
  expect(successor.predecessorId).toBe(lifecycle.enrolledId);
  expect(successor.provisionedUser).toEqual(beforePassword.provisionedUser);
  expect(successor.pendingContacts).toHaveLength(1);
  await expect(page.getByRole('link', { name: /Previous enrolment for/ })).toHaveAttribute('href', href(lifecycle.enrolledId));

  // A later-term draft from the transferred source has no access/contact until explicit approval.
  await page.goto(href(lifecycle.enrolledId));
  dialog = await open(page, 'Create re-enrolment');
  await dialog.getByRole('combobox', { name: 'Target class', exact: true }).selectOption(lifecycle.laterClassId);
  await confirm(dialog, 'Create re-enrolment');
  await expect(page).not.toHaveURL(new RegExp(`${lifecycle.enrolledId}$`));
  const nextId = new URL(page.url()).pathname.split('/').pop()!;
  const draft = await read(nextId);
  expect(draft.lifecycleStatus).toBe('APPLICANT'); expect(draft.pendingContacts).toEqual([]);
  expect(draft.provisionedUser).toEqual(beforePassword.provisionedUser);
  // The decision button opens the "Approve enrolment" dialog (21-07), so this one is opened by its own names.
  await page.getByRole('button', { name: 'Review approval', exact: true }).click();
  dialog = page.getByRole('alertdialog', { name: 'Approve enrolment', exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: 'Class', exact: true }).press('Space');
  await dialog.getByRole('combobox', { name: 'Class', exact: true }).selectOption(lifecycle.laterClassId);
  await confirm(dialog, 'Approve into class');
  expect((await read(nextId)).lifecycleStatus).toBe('ENROLLED');
  await inventoryGate(page, 'Approved later-term successor');

  for (const id of [lifecycle.withdrawalId, lifecycle.placementId]) {
    await page.goto(href(id));
    dialog = await open(page, 'Withdraw enrolment');
    await expect(dialog.getByText(/Outstanding placement links will be revoked/)).toBeVisible();
    if (id === lifecycle.placementId) await inventoryGate(page, 'Withdrawal of row-bound placement');
    await confirm(dialog, 'Withdraw enrolment');
    expect((await read(id)).lifecycleStatus).toBe('WITHDRAWN');
  }
  // Tell the family two actual decisions: PHONE and IN_PERSON remove exactly their own outstanding items.
  await page.goto(href(lifecycle.withdrawalId));
  for (const channel of ['Phone', 'In person']) {
    const before = await read(lifecycle.withdrawalId);
    await page.getByRole('button', { name: 'Record family contact', exact: true }).first().click();
    dialog = page.getByRole('alertdialog', { name: 'Record family contact' });
    await dialog.getByRole('radio', { name: channel, exact: true }).press('Space');
    const now = centreNow();
    await dialog.getByLabel('Contact date', { exact: true }).fill(now.date);
    await dialog.getByLabel('Contact time', { exact: true }).fill(now.time);
    await dialog.getByLabel('Outcome', { exact: true }).fill(`Told the family this decision by ${channel.toLowerCase()}.`);
    await dialog.getByRole('button', { name: 'Record successful contact' }).press('Enter');
    await expect(dialog).toBeHidden();
    expect((await read(lifecycle.withdrawalId)).pendingContacts).toHaveLength(before.pendingContacts.length - 1);
  }
  await runtime.adminControl('verifyAdminLifecycle');
  await inventoryGate(page, 'Retained contact history after withdrawal');
});

test('lifecycle refusals retain drafts, reject competing writes and protect restricted or disabled deep links', async ({ page, context, request }) => {
  const prepared = await runtime.prepareAdminEnrolments('lifecycle');
  const lifecycle = prepared.lifecycle; if (!lifecycle) throw new Error('Missing real lifecycle fixture');
  const headers = { authorization: `Bearer ${runtime.credentials.adminOne}` };
  const read = async (id: string) => {
    const response = await request.get(`${root}/${id}`, { headers }); expect(response.status()).toBe(200); return (await response.json()).data;
  };
  const post = (id: string, action: string, body: unknown, bearer = runtime.credentials.adminOne) => request.post(`${root}/${id}/${action}`, { headers: { authorization: `Bearer ${bearer}` }, data: { data: body } });
  await runtime.session(context, 'adminOne');
  await page.goto(href(lifecycle.ambiguousId));
  await expect(page.getByText('Lifecycle: Placement needs review', { exact: true })).toBeVisible();
  for (const name of ['Withdraw enrolment', 'Create re-enrolment', 'Place in class']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  await inventoryGate(page, 'Ambiguous historical approval');
  for (const id of [lifecycle.terminalId, lifecycle.transferredId, lifecycle.enrolledId]) {
    await page.goto(href(id));
    await expect(page.getByRole('button', { name: 'Create re-enrolment', exact: true })).toBeVisible();
    if (id !== lifecycle.enrolledId) await expect(page.getByRole('button', { name: 'Withdraw enrolment', exact: true })).toHaveCount(0);
    const before = await read(id);
    const dialog = await open(page, 'Create re-enrolment');
    await dialog.getByRole('combobox', { name: 'Target class', exact: true }).selectOption(lifecycle.laterClassId);
    await confirm(dialog, 'Create re-enrolment');
    await expect(page).not.toHaveURL(new RegExp(`${id}$`));
    const draftId = new URL(page.url()).pathname.split('/').pop()!;
    const draft = await read(draftId);
    expect(draft.lifecycleStatus).toBe('APPLICANT'); expect(draft.pendingContacts).toEqual([]);
    expect(draft.predecessorId).toBe(id); expect(draft.provisionedUser).toEqual(before.provisionedUser);
    expect((await read(id)).lifecycleStatus).toBe(before.lifecycleStatus);
  }
  // Both real Administrators' own applications refuse on the server before any transition.
  for (const [actor, id] of [['adminOne', lifecycle.selfOneId], ['adminTwo', prepared.selfId]] as const) {
    await runtime.session(context, actor);
    await page.goto(href(id));
    const dialog = await open(page, 'Reject enrolment');
    await dialog.getByLabel('Reason for the family').fill('Keep this own-record draft.');
    await dialog.getByRole('button', { name: 'Reject enrolment', exact: true }).click();
    await expect(dialog.getByText(/Ask another authorised centre administrator/)).toBeVisible();
    await expect(dialog.getByLabel('Reason for the family')).toHaveValue('Keep this own-record draft.');
    const current = await read(id);
    for (const [action, extra] of [['withdraw', {}], ['place', { classId: prepared.classId }], ['trial', { sessionId: lifecycle.sessionIds[0] }],
      ['trial_outcome', { outcome: 'CANCELLED' }], ['reenrol', { targetClassId: lifecycle.laterClassId }], ['transfer', { targetClassId: prepared.secondClassId }], ['password_setup', null]] as const) {
      const response = await post(id, action, { expectedUpdatedAt: current.updatedAt, requestId: randomUUID(), ...(extra === null ? {} : { reason: 'Self target.', ...extra }) }, runtime.credentials[actor]);
      expect(response.status()).toBe(409); expect((await response.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');
    }
    expect(await read(id)).toEqual(current);
  }
  await runtime.session(context, 'adminOne');
  // One real request wins while another administrator is still reviewing the old version.
  const approval = await post(prepared.staleId, 'approve', { expectedUpdatedAt: (await read(prepared.staleId)).updatedAt, requestId: randomUUID(), destination: 'WAITLIST',
    academicPeriodId: prepared.academicPeriodId, subjectLevelId: prepared.subjectLevelId, reason: 'Wait for placement.' });
  expect(approval.status()).toBe(200);
  await page.goto(href(prepared.staleId));
  const stale = await open(page, 'Place in class');
  await stale.getByRole('combobox', { name: 'Class', exact: true }).selectOption(prepared.classId);
  await stale.getByLabel('Reason for the family').fill('Keep the competing draft.');
  const current = await read(prepared.staleId);
  const winner = await post(prepared.staleId, 'withdraw', { expectedUpdatedAt: current.updatedAt, requestId: randomUUID(), reason: 'Family withdrew instead.' }, runtime.credentials.adminTwo);
  expect(winner.status()).toBe(200);
  await stale.getByRole('button', { name: 'Place in class', exact: true }).click();
  await expect(stale.getByRole('button', { name: 'Reload enrolment' })).toBeVisible();
  await expect(stale.getByLabel('Reason for the family')).toHaveValue('Keep the competing draft.');
  await inventoryGate(page, 'Stale lifecycle confirmation retains draft');
  await stale.getByRole('button', { name: 'Reload enrolment' }).click();
  await expect(page.getByText('Lifecycle: Withdrawn', { exact: true })).toBeVisible();

  // Enrolment-only grant is useful without class/timetable reads; no broad grant fallback.
  await runtime.adminControl('limitAdminEnrolments');
  await page.goto(href(lifecycle.trialIds[0]!));
  await expect(page.getByRole('button', { name: 'Book trial', exact: true })).toBeDisabled();
  await expect(page.getByText(/Class or timetable choices are unavailable/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Withdraw enrolment', exact: true })).toBeEnabled();
  await inventoryGate(page, 'Enrolment-only grant with unavailable dependent choices');
  for (const actor of ['student', 'tutor', 'csrm'] as const) {
    const bearer = runtime.credentials[actor];
    const response = await request.get(`${root}/${lifecycle.enrolledId}`, { headers: { authorization: `Bearer ${bearer}` } });
    expect(response.status()).toBe(403); expect(await response.text()).not.toContain('journey-admin-');
    await runtime.session(context, actor);
    await page.goto(href(lifecycle.enrolledId));
    await expect(page.getByRole('button', { name: 'Transfer enrolment', exact: true })).toHaveCount(0);
    await expect(page.getByText('The family reviewed this lifecycle change.', { exact: true })).toHaveCount(0);
  }
  await runtime.session(context, 'adminOne');
  for (const id of ['bad', 'z'.repeat(24), prepared.foreignId]) {
    const response = await page.goto(href(id)); expect(response?.status()).toBe(404);
  }
  await runtime.adminControl('restrictAdmin');
  await page.goto(href(lifecycle.enrolledId));
  await expect(page.getByRole('button', { name: 'Transfer enrolment', exact: true })).toHaveCount(0);
  const denied = await request.get(`${root}/${lifecycle.enrolledId}`, { headers }); expect(denied.status()).toBe(403);
  // Disabled-LMS refusals are read at boot; the backend matrix's disabled-LMS cases own them, not this running instance.
  await page.goto(href(lifecycle.enrolledId));
  await expect(page.getByRole('button', { name: 'Send password setup', exact: true })).toHaveCount(0);
});
