import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';
import { assignmentSchema, assignmentPageSchema, testPageSchema } from '../src/features/admin/placement/schema';
import { adminEnrolmentDetailSchema } from '../src/features/admin/enrolments/schema';

// File-level: this spec issues real exam capabilities, so no test may write a trace, screenshot or video.
// (Playwright refuses these options in a describe group because they force a new worker.)
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.setTimeout(900_000);
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
const SELF_REFUSAL = "You can't make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.";
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} reviews, assigns, sends and revokes placement through real Strapi`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminPlacement();
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  const base = `${realApi}/api/v1/lms/admin`;
  const readLead = async (id: string) => {
    const response = await request.get(`${base}/enrolments/${id}`, { headers }); expect(response.status()).toBe(200);
    return adminEnrolmentDetailSchema.parse((await response.json()).data);
  };
  const readAssignments = async (enrolmentId: string) => {
    const response = await request.get(`${base}/placement_assignments?enrolmentId=${enrolmentId}`, { headers }); expect(response.status()).toBe(200);
    return assignmentPageSchema.parse(await response.json()).data;
  };
  const [firstId, secondId, staleId, retryId] = fixture.placementEnrolmentIds;
  expect(firstId && secondId && staleId && retryId).toBeTruthy();
  // Exact read and write admission; opaque ids do not become an authorization substitute.
  for (const [bearer, status] of [[runtime.credentials.student, 403], [runtime.credentials.tutor, 403], [runtime.credentials.csrm, 403], [null, 401]] as const) {
    const actorHeaders: Record<string, string> = bearer ? { authorization: `Bearer ${bearer}` } : {};
    for (const path of ['placement_assignments', 'placement_tests']) expect((await request.get(`${base}/${path}`, { headers: actorHeaders })).status()).toBe(status);
    expect((await request.post(`${base}/enrolments/${firstId}/placement_assignments`, { headers: actorHeaders, data: { data: { expectedUpdatedAt: (await readLead(firstId!)).updatedAt, requestId: randomUUID(), testId: fixture.testIds[0], reason: 'Refused probe.' } } })).status()).toBe(status);
  }
  for (const id of ['malformed', 'z'.repeat(24), fixture.foreignId]) {
    expect((await request.get(`${base}/placement_assignments?enrolmentId=${id}`, { headers })).status()).toBe(404);
    expect((await request.get(`${base}/placement_tests?subjectLevelId=${id}`, { headers })).status()).toBe(404);
  }
  const allTests: string[] = [];
  for (let number = 1; number <= 20; number++) {
    const response = await request.get(`${base}/placement_tests?subjectLevelId=${fixture.subjectLevelId}&page=${number}&pageSize=25`, { headers }); expect(response.status()).toBe(200);
    const body = testPageSchema.parse(await response.json()); allTests.push(...body.data.map(row => row.documentId)); if (!body.pagination.hasMore) break;
  }
  expect(allTests).toEqual(expect.arrayContaining(fixture.testIds)); expect(allTests).not.toContain(fixture.offlineId); expect(allTests).not.toContain(fixture.moduleId);
  await runtime.session(context, actor);
  await page.goto(`/admin/placement?enrolmentId=${firstId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Placement', exact: true })).toBeVisible();
  await expect(page.getByText('No placement tests assigned yet.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Placement empty list and eligible picker');
  await page.getByRole('link', { name: 'Next tests', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`enrolmentId=${firstId}.*testPage=2`));
  await inventoryGate(page, 'Placement picker second page');
  await page.getByRole('link', { name: 'Previous tests', exact: true }).click();
  // Wait for the first page before choosing: a test read from page 2 is absent from every other enrolment's first page.
  await expect(page).not.toHaveURL(/testPage=2/);
  await expect(page.getByRole('link', { name: 'Next tests', exact: true })).toBeVisible();
  const chooseTest = page.getByRole('combobox', { name: 'Test (required)', exact: true });
  const selected = await chooseTest.locator('option').nth(1).getAttribute('value'); expect(selected).toBeTruthy();
  await chooseTest.selectOption(selected!);
  await page.getByRole('textbox', { name: 'Reason (required)', exact: true }).fill('Reviewed online placement.');
  await page.getByRole('button', { name: 'Assign placement test', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Sending the exam link is a separate step.');
  expect(await readAssignments(firstId!)).toHaveLength(0);
  await inventoryGate(page, 'Assign placement confirmation');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Assign placement test', exact: true }).click();
  await expect(page.getByText('Placement test assigned.', { exact: true })).toBeVisible();
  let row = (await readAssignments(firstId!))[0]!; expect(row.sendCount).toBe(0); expect(row.sentAt).toBeNull();
  expect((await readLead(firstId!)).lifecycleStatus).toBe('PLACEMENT');
  await page.getByRole('button', { name: 'Send exam link', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Sending it does not approve or place the learner.');
  await inventoryGate(page, 'Send exam-link confirmation');
  const beforeContacts = (await readLead(firstId!)).pendingContacts;
  await page.getByRole('alertdialog').getByRole('button', { name: 'Send exam link', exact: true }).click();
  await expect(page.getByText('Simulated send — no email was delivered.', { exact: true })).toBeVisible();
  expect((await readLead(firstId!)).pendingContacts).toEqual(beforeContacts);
  row = (await readAssignments(firstId!))[0]!; expect(row.sendCount).toBe(1);
  await inventoryGate(page, 'Simulated placement delivery acknowledgment');
  await expect(page.getByText(/family.*told|learner.*placed/i)).toHaveCount(0);
  expect(await page.locator('main').innerHTML()).not.toMatch(/x-lms-exam-token|correctAnswer|isCorrect|\/exam\/[A-Za-z0-9_-]{43}/);
  await page.getByRole('textbox', { name: 'Reason (required)', exact: true }).fill('Review on the waitlist.');
  await page.getByRole('button', { name: 'Revoke placement', exact: true }).click();
  await inventoryGate(page, 'Revoke placement confirmation');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke placement', exact: true }).click();
  await expect(page.getByText('Revoked', { exact: true })).toBeVisible(); expect((await readLead(firstId!)).lifecycleStatus).toBe('WAITLIST');
  expect((await readAssignments(firstId!))[0]!.revokedAt).not.toBeNull();
  await inventoryGate(page, 'Revoked placement state');

  // Another campus remains administratively visible. Assign using its own stored enrolment/version.
  const second = await readLead(secondId!); expect(second.campus?.documentId).not.toBe((await readLead(firstId!)).campus?.documentId);
  await page.goto(`/admin/placement?enrolmentId=${secondId}`); await inventoryGate(page, 'Second-campus placement');
  // Drop only the real action response after commit: retry must preserve the entire action request.
  await page.goto(`/admin/placement?enrolmentId=${retryId}`);
  await page.getByRole('combobox', { name: 'Test (required)' }).selectOption(selected!);
  await page.getByRole('textbox', { name: 'Reason (required)' }).fill('Retry the reviewed assignment.');
  await page.getByRole('button', { name: 'Assign placement test', exact: true }).click();
  let dropped = false; const bodies: string[] = [];
  await page.route('**/admin/placement?**', async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); } else await route.continue();
  });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Assign placement test', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry this change', exact: true })).toBeVisible(); expect(await readAssignments(retryId!)).toHaveLength(1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await inventoryGate(page, 'Unknown placement outcome');
  await page.getByRole('button', { name: 'Retry this change', exact: true }).click();
  await expect(page.getByText('Placement test assigned.', { exact: true })).toBeVisible(); expect(bodies).toHaveLength(2); expect(bodies[1]).toBe(bodies[0]);
  expect(await readAssignments(retryId!)).toHaveLength(1); await page.unroute('**/admin/placement?**');

  // A real competing assignment changes the lifecycle/version while the reviewed draft stays open.
  await page.goto(`/admin/placement?enrolmentId=${staleId}`);
  await page.getByRole('combobox', { name: 'Test (required)' }).selectOption(selected!);
  await page.getByRole('textbox', { name: 'Reason (required)' }).fill('Keep this stale draft.');
  await page.getByRole('button', { name: 'Assign placement test', exact: true }).click();
  const stale = await readLead(staleId!);
  const winner = await request.post(`${base}/enrolments/${staleId}/placement_assignments`, { headers, data: { data: { expectedUpdatedAt: stale.updatedAt, requestId: randomUUID(), testId: selected, reason: 'Other reviewed request.' } } });
  expect(winner.status()).toBe(200); assignmentSchema.parse((await winner.json()).data);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Assign placement test', exact: true }).click();
  await expect(page.getByText('This placement changed while you were reviewing it. Reload the assignments before trying again.', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Reason (required)', exact: true })).toHaveValue('Keep this stale draft.');
  await inventoryGate(page, 'Stale placement refusal');
  // Known email self check and the real service both refuse the same target, for each Admin persona.
  const selfId = fixture.selfIds[actor === 'adminOne' ? 0 : 1]!;
  await page.goto(`/admin/placement?enrolmentId=${selfId}`); await expect(page.getByText(SELF_REFUSAL, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Assign placement test', exact: true })).toHaveCount(0); await inventoryGate(page, 'Self placement refusal');
  const self = await readLead(selfId);
  const refused = await request.post(`${base}/enrolments/${selfId}/placement_assignments`, { headers, data: { data: { expectedUpdatedAt: self.updatedAt, requestId: randomUUID(), testId: selected, reason: 'Self refusal probe.' } } });
  expect(refused.status()).toBe(409); expect((await refused.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');
  await page.goto('/admin/placement'); await inventoryGate(page, 'Placement list');
  await page.getByRole('region', { name: 'Placement assignments', exact: true }).focus(); await expect(page.getByRole('region', { name: 'Placement assignments', exact: true })).toBeFocused();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await inventoryGate(page, 'Placement at 200 percent text'); await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
  await runtime.adminControl('limitAdminPlacement');
  await page.goto(`/admin/placement?enrolmentId=${retryId}`);
  await expect(page.getByText('The enrolment context is unavailable. Assignment needs an enrolment you can review. Existing assignments remain available.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send exam link', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Assign placement test', exact: true })).toHaveCount(0);
  await inventoryGate(page, 'Placement with missing dependent enrolment grant');
  await runtime.session(context, 'student'); await page.goto('/admin/placement');
  await expect(page.getByText('Your account does not have access to this page. If you expected access, contact your learning centre.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Placement access refused');
});

// A real issued capability must never enter trace archives or screenshots.
test.describe('submitted placement and private exam images', () => {
  for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} reviews a submitted result, completes to WAITLIST and explicitly places`, async ({ page, context, request, browser }) => {
    const fixture = await runtime.prepareAdminPlacement();
    const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
    const base = `${realApi}/api/v1/lms/admin`;
    const lead = async (id: string) => {
      const response = await request.get(`${base}/enrolments/${id}`, { headers }); expect(response.status()).toBe(200);
      return adminEnrolmentDetailSchema.parse((await response.json()).data);
    };
    const rows = async (id: string) => {
      const response = await request.get(`${base}/placement_assignments?enrolmentId=${id}`, { headers }); expect(response.status()).toBe(200);
      const payload: unknown = await response.json();
      expect(JSON.stringify(payload)).not.toMatch(/correctOption|isCorrect|answers|studentTestKey|tokenHash/);
      return assignmentPageSchema.parse(payload).data;
    };
    const [firstId, secondId, revokeId, expiryId, controlId] = fixture.placementEnrolmentIds as [string, string, string, string, string];
    await runtime.session(context, actor);
    async function assignAndSend(id: string) {
      await page.goto(`/admin/placement?enrolmentId=${id}`);
      await expect(page).toHaveURL(new RegExp(`enrolmentId=${id}$`));
      const picker = page.getByRole('combobox', { name: 'Test (required)', exact: true });
      await expect(picker).toBeVisible(); await expect(picker.locator('option').nth(1)).toHaveAttribute('value', /[a-z0-9]{24}/);
      const selected = await picker.locator('option').nth(1).getAttribute('value');
      await picker.selectOption(selected!);
      await page.getByRole('textbox', { name: 'Reason (required)' }).fill('Review entrance test.');
      await page.getByRole('button', { name: 'Assign placement test', exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Assign placement test', exact: true }).click();
      await expect(page.getByText('Not submitted', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Complete placement', exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Send exam link', exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Send exam link', exact: true }).click();
      await expect(page.getByText('Simulated send — no email was delivered.', { exact: true })).toBeVisible();
      const row = (await rows(id))[0]!;
      return { row, capability: await runtime.placementCapability(row.documentId) };
    }
    const first = await assignAndSend(firstId), second = await assignAndSend(secondId);
    expect((await lead(firstId)).lifecycleStatus).toBe('PLACEMENT');
    expect((await lead(firstId)).lmsClass).toBeNull();
    const premature = await request.post(`${base}/enrolments/${firstId}/placement_complete`, { headers, data: { data: { assignmentId: first.row.documentId, expectedUpdatedAt: (await lead(firstId)).updatedAt, requestId: randomUUID(), reason: 'Must refuse before submission.' } } });
    expect(premature.status()).toBe(409); expect((await premature.json()).error.details.code).toBe('PLACEMENT_IN_PROGRESS');
    expect((await rows(firstId))[0]!.result).toBeNull();
    // An isolated browser with no login redeems only the real mailer-composed capability.
    const examContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
    try {
      const exam = await examContext.newPage(); const browserRequests: string[] = [];
      exam.on('request', req => { if (req.resourceType() === 'image') browserRequests.push(req.url()); });
      await exam.goto(`/exam/${first.capability}`);
      await exam.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
      const image = exam.getByRole('img'); await expect(image).toBeVisible();
      await expect(image).toHaveAttribute('src', /^blob:/);
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
      expect(browserRequests.every(url => !url.includes(first.capability) && !url.includes('/api/v1/lms/exam/files/'))).toBe(true);
      await inventoryGate(exam, 'Private exam image and player');
      const tokenHeaders = { 'x-lms-exam-token': first.capability };
      const media = await request.get(`${realApi}/api/v1/lms/exam/files/${fixture.fileId}`, { headers: tokenHeaders });
      expect(media.status()).toBe(200); expect(media.headers()['content-type']).toContain('image/png'); expect(media.headers()['cache-control']).toContain('no-store');
      expect((await request.get(`${realApi}/api/v1/lms/files/${fixture.fileId}`, { headers: tokenHeaders })).status()).toBe(401);
      await exam.getByRole('radio', { name: 'One', exact: true }).check();
      await expect(exam.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
      await exam.getByRole('button', { name: 'Submit test', exact: true }).click();
      await exam.getByRole('button', { name: 'Confirm submit', exact: true }).click();
      await expect(exam.getByRole('heading', { name: 'Test submitted', exact: true })).toBeVisible();
      expect(await exam.locator('main').innerText()).not.toMatch(/Score:|isCorrect|pointsAwarded/);
      await expect(image).toHaveCount(0);
      expect((await request.get(`${realApi}/api/v1/lms/exam/files/${fixture.fileId}`, { headers: tokenHeaders })).status()).toBe(404);
    } finally { await examContext.close(); }
    await page.goto(`/admin/placement?enrolmentId=${firstId}`);
    await expect(page.getByText('Score: 100 / 100', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Complete placement', exact: true })).toBeVisible();
    await inventoryGate(page, 'Submitted placement review');
    expect((await lead(firstId)).lifecycleStatus).toBe('PLACEMENT');
    const completion = page.getByRole('form', { name: /^Complete placement for/ });
    await completion.getByRole('textbox', { name: 'Reason (required)' }).fill('Reviewed the submitted result with the centre.');
    await completion.getByRole('button', { name: 'Complete placement', exact: true }).press('Enter');
    await expect(page.getByRole('alertdialog')).toContainText('does not place the learner or grant class access');
    await inventoryGate(page, 'Manual completion confirmation');
    expect((await lead(firstId)).lifecycleStatus).toBe('PLACEMENT');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Complete placement', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Review enrolment and class decision', exact: true })).toBeVisible();
    await expect.poll(async () => (await lead(firstId)).lifecycleStatus).toBe('WAITLIST');
    expect((await lead(firstId)).lmsClass).toBeNull(); expect((await rows(firstId))[0]!.result?.score).toBe(100);
    await inventoryGate(page, 'Completed placement on waitlist');
    await page.getByRole('link', { name: 'Review enrolment and class decision', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/enrolments/${firstId}$`));
    await expect(page.getByText('Lifecycle: Waitlist', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Place in class', exact: true }).press('Enter');
    const place = page.getByRole('alertdialog', { name: 'Place in class', exact: true });
    await place.getByRole('combobox', { name: 'Class', exact: true }).selectOption(fixture.classIds[0]!);
    await place.getByLabel('Reason for the family').fill('Separate human class decision after review.');
    await inventoryGate(page, 'Explicit class decision after placement review');
    await place.getByRole('button', { name: 'Place in class', exact: true }).click();
    await expect.poll(async () => (await lead(firstId)).lifecycleStatus).toBe('ENROLLED');
    expect((await lead(firstId)).lmsClass?.documentId).toBe(fixture.classIds[0]);
    // Withdrawal ends only its own unfinished capability. Another row is a positive control.
    const revoked = await assignAndSend(revokeId), expiring = await assignAndSend(expiryId), control = await assignAndSend(controlId);
    await page.goto(`/admin/enrolments/${secondId}`);
    await expect(page.getByRole('button', { name: 'Withdraw enrolment', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Withdraw enrolment', exact: true }).click();
    const withdraw = page.getByRole('alertdialog', { name: 'Withdraw enrolment', exact: true });
    await withdraw.getByLabel('Reason for the family').fill('Withdraw this placement only.');
    await withdraw.getByRole('button', { name: 'Withdraw enrolment', exact: true }).click();
    await expect.poll(async () => (await lead(secondId)).lifecycleStatus).toBe('WITHDRAWN');
    const sessionStatus = async (capability: string) => (await request.get(`${realApi}/api/v1/lms/exam/session`, { headers: { 'x-lms-exam-token': capability } })).status();
    const imageStatus = async (capability: string) => (await request.get(`${realApi}/api/v1/lms/exam/files/${fixture.fileId}`, { headers: { 'x-lms-exam-token': capability } })).status();
    expect(await sessionStatus(second.capability)).toBe(404); expect(await imageStatus(second.capability)).toBe(404);
    expect(await sessionStatus(revoked.capability)).toBe(200); expect(await imageStatus(revoked.capability)).toBe(200);
    await runtime.placementCapability(expiring.row.documentId, true);
    expect(await sessionStatus(expiring.capability)).toBe(404); expect(await imageStatus(expiring.capability)).toBe(404);
    expect(await sessionStatus(control.capability)).toBe(200); expect(await imageStatus(control.capability)).toBe(200);
    expect(await sessionStatus(revoked.capability)).toBe(200);
    const liveContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
    try {
      const liveExam = await liveContext.newPage();
      await liveExam.goto(`/exam/${revoked.capability}`);
      await liveExam.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
      await expect(liveExam.getByRole('img')).toHaveAttribute('src', /^blob:/);
      await page.goto(`/admin/placement?enrolmentId=${revokeId}`);
      await page.getByRole('textbox', { name: 'Reason (required)' }).fill('Revoke this outstanding link.');
      await page.getByRole('button', { name: 'Revoke placement', exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke placement', exact: true }).click();
      await expect(page.getByText('Revoked', { exact: true })).toBeVisible();
      expect(await sessionStatus(revoked.capability)).toBe(404); expect(await imageStatus(revoked.capability)).toBe(404);
      await expect(liveExam.getByRole('img')).toHaveCount(0, { timeout: 45_000 });
      await expect(liveExam.getByText('Image unavailable on this link. Contact your test organiser.', { exact: true })).toBeVisible();
      expect(await sessionStatus(control.capability)).toBe(200); expect(await imageStatus(control.capability)).toBe(200);
    } finally { await liveContext.close(); }
    const selfId = fixture.selfIds[actor === 'adminOne' ? 0 : 1]!;
    const refused = await request.post(`${base}/enrolments/${selfId}/placement_complete`, { headers, data: { data: { assignmentId: first.row.documentId, expectedUpdatedAt: (await lead(selfId)).updatedAt, requestId: randomUUID(), reason: 'Self completion probe.' } } });
    expect(refused.status()).toBe(409); expect((await refused.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');
  });
});
