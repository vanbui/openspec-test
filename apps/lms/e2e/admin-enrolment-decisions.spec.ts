import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { GATE_TAGS, inventoryGate } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';

/*
 * 21-07 (UI21-02 to UI21-04) against actual signed OIDC and real Strapi: Admin Home queues, the enrolment queue and
 * detail, a rejection conveyed to the family and acknowledged, an approval onto the waitlist, and the refusals around them.
 * Both themes come from running this spec once per IDAMBOX_LMS_THEME; inventoryGate covers 320/375/768/1440.
 */
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.beforeEach(async ({}, info) => { info.setTimeout(900_000); runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
test.setTimeout(900_000);

const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
/** The current centre wall-clock date and time, as the contact form takes them. */
function centreNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date()).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

test('an Administrator rejects, records family contact and approves onto the waitlist; others are refused', async ({ page, context, request }) => {
  const prepared = await runtime.prepareAdminEnrolments();
  const list = `${realApi}/api/v1/lms/admin/enrolments?status=PENDING`;
  // Refusals first: the Student, a Tutor, a CSRM token and no credential never read the queue.
  for (const [bearer, status] of [[runtime.credentials.student, 403], [runtime.credentials.tutor, 403], [runtime.credentials.csrm, 403], [null, 401]] as const) {
    const response = await request.get(list, { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
    expect(response.status()).toBe(status);
    expect(await response.text()).not.toContain('journey-admin-');
  }

  await runtime.session(context, 'adminOne');
  await page.goto('/dashboard');
  const pending = page.getByRole('region', { name: 'Pending enrolments' });
  await expect(pending.getByRole('link', { name: prepared.learners.reject })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Family contact needed' })).toBeVisible();
  await inventoryGate(page, 'Administrator Home');
  // Below 1024px the navigation is a drawer behind "Menu".
  const mobile = (page.viewportSize()?.width ?? 0) < 1024;
  if (mobile) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Enrolments' })).toBeVisible();
  if (mobile) await page.keyboard.press('Escape');

  await pending.getByRole('link', { name: 'Review pending enrolments' }).click();
  await expect(page).toHaveURL(/\/admin\/enrolments\?status=PENDING$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Enrolments' })).toBeVisible();
  await inventoryGate(page, 'enrolment queue');

  // Rejection: the reason is required, kept on failure, and the decision leaves contact outstanding.
  await page.getByRole('link', { name: prepared.learners.reject }).click();
  await expect(page.getByRole('heading', { level: 1, name: prepared.learners.reject })).toBeVisible();
  await inventoryGate(page, 'enrolment detail');
  await page.getByRole('button', { name: 'Reject enrolment' }).click();
  const reject = page.getByRole('alertdialog', { name: 'Reject enrolment' });
  await reject.getByRole('button', { name: 'Reject enrolment' }).click();
  await expect(reject.getByText('Enter a reason for the family.')).toBeVisible();
  await reject.getByLabel('Reason for the family').fill('The class is full this term.');
  await reject.getByRole('button', { name: 'Reject enrolment' }).click();
  await expect(reject).toBeHidden();
  await expect(page.getByText('Enrolment rejected.')).toBeVisible();
  const contact = page.getByRole('region', { name: 'Decision saved — family contact needed' });
  await expect(contact.getByText('Reason: The class is full this term.')).toBeVisible();
  await axe(page);

  // "Keep contact outstanding" records nothing; a successful phone call clears only that decision.
  await contact.getByRole('button', { name: 'Record family contact' }).click();
  let dialog = page.getByRole('alertdialog', { name: 'Record family contact' });
  await dialog.getByRole('button', { name: 'Keep contact outstanding' }).click();
  await expect(contact).toBeVisible();
  await contact.getByRole('button', { name: 'Record family contact' }).click();
  dialog = page.getByRole('alertdialog', { name: 'Record family contact' });
  await dialog.getByRole('radio', { name: 'Phone' }).click();
  const now = centreNow();
  await dialog.getByLabel('Contact date').fill(now.date);
  await dialog.getByLabel('Contact time').fill(now.time);
  await dialog.getByLabel('Outcome').fill('Told the guardian the class is full.');
  await axe(page);
  await dialog.getByRole('button', { name: 'Record successful contact' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Family contact', exact: true })).toBeVisible();
  await expect(page.getByText('No family contact is outstanding.')).toBeVisible();
  await expect(page.getByText('Application: Rejected')).toBeVisible();

  // Approval onto the waitlist with a term and subject level from the approved references read; no class directory fallback.
  await page.goto(`/admin/enrolments/${prepared.approveId}`);
  await page.getByRole('button', { name: 'Review approval' }).click();
  const approve = page.getByRole('alertdialog', { name: 'Approve enrolment' });
  await expect(approve.getByRole('button', { name: 'Approve into class' })).toBeDisabled();
  await approve.getByRole('radio', { name: 'Waitlist' }).click();
  await approve.getByLabel('Academic period').selectOption({ index: 1 });
  await approve.getByLabel('Subject level').selectOption({ index: 1 });
  await approve.getByLabel('Reason for the family').fill('Welcome to the waitlist.');
  await approve.getByRole('button', { name: 'Approve onto waitlist' }).click();
  await expect(approve).toBeHidden({ timeout: 60_000 });
  await expect(page.getByText('Enrolment approved.')).toBeVisible();
  await expect(page.getByText('Lifecycle: Waitlist')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Decision saved — family contact needed' })).toBeVisible();

  // An invalid or unknown record is the shared 404, with no record data.
  for (const target of ['not-an-id', 'z'.repeat(24)]) {
    const response = await page.goto(`/admin/enrolments/${target}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByText(prepared.learners.approve)).toHaveCount(0);
  }

  // The Student has no Admin navigation, and the deep link shows no enrolment data.
  await runtime.session(context, 'student');
  await page.goto('/dashboard');
  if (mobile) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enrolments' })).toHaveCount(0);
  if (mobile) await page.keyboard.press('Escape');
  await page.goto(`/admin/enrolments/${prepared.rejectId}`);
  await expect(page.getByText(prepared.learners.reject)).toHaveCount(0);
});


test('Administrator Two places siblings once, respects campus and self boundaries, and recovers stale and unknown decisions', async ({ page, context, request }) => {
  const prepared = await runtime.prepareAdminEnrolments();
  await runtime.session(context, 'adminTwo');
  await page.goto('/dashboard');
  await expect(page.getByRole('region', { name: 'Pending enrolments' })).toBeVisible();
  await axe(page);
  const headers = { authorization: `Bearer ${runtime.credentials.adminTwo}` };
  const read = async (id: string) => {
    const response = await request.get(`${realApi}/api/v1/lms/admin/enrolments/${id}`, { headers });
    expect(response.status()).toBe(200);
    return (await response.json()).data;
  };
  const rejectBody = async (id: string, reason: string) => ({ requestId: randomUUID(), expectedUpdatedAt: (await read(id)).updatedAt, reason });
  const rejectAtApi = (id: string, data: unknown) => request.post(`${realApi}/api/v1/lms/admin/enrolments/${id}/reject`, { headers, data: { data } });

  // Every visible filter is backed by the approved references/class reads. Applying them updates the URL.
  await page.goto('/admin/enrolments');
  const filters = page.getByRole('form', { name: 'Filter enrolments' });
  await filters.getByLabel('Campus', { exact: true }).selectOption(prepared.secondCampusId);
  await filters.getByLabel('Class', { exact: true }).selectOption(prepared.secondClassId);
  await filters.getByLabel('Academic period', { exact: true }).selectOption(prepared.academicPeriodId);
  await filters.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(new RegExp(`campusId=${prepared.secondCampusId}`));
  await expect(page.getByText('No enrolments match these filters.')).toBeVisible();

  async function approveClass(id: string, classId: string, className: string) {
    await page.goto(`/admin/enrolments/${id}`);
    await page.getByRole('button', { name: 'Review approval' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Approve enrolment' });
    await dialog.getByRole('radio', { name: 'Class', exact: true }).click();
    await dialog.getByRole('combobox', { name: 'Class', exact: true }).selectOption(classId);
    await expect(dialog.getByRole('option', { name: new RegExp(className) })).toHaveCount(1);
    await dialog.getByLabel('Reason for the family').fill('Welcome to your class.');
    await axe(page);
    await dialog.getByRole('button', { name: 'Approve into class' }).click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    await expect(page.getByText('Lifecycle: Enrolled', { exact: true })).toBeVisible();
    expect((await read(id)).lmsClass.documentId).toBe(classId);
  }
  for (const id of prepared.familyIds) await approveClass(id, prepared.classId, prepared.className);
  await runtime.adminControl('verifyAdminFamily');
  await page.reload();
  await runtime.adminControl('verifyAdminFamily');

  await page.goto(`/admin/enrolments/${prepared.noEmailId}`);
  await expect(page.getByText('This learner needs their own email before approval.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review approval' })).toHaveCount(0);
  const noEmail = await read(prepared.noEmailId);
  const refused = await request.post(`${realApi}/api/v1/lms/admin/enrolments/${prepared.noEmailId}/approve`, { headers, data: { data: {
    requestId: randomUUID(), expectedUpdatedAt: noEmail.updatedAt, reason: 'Needs an own email.', destination: 'CLASS', classId: prepared.classId,
  } } });
  expect(refused.status()).toBe(409);
  expect((await refused.json()).error.details.code).toBe('LMS_ENROLMENT_SIGN_IN_REQUIRED');
  expect((await read(prepared.noEmailId)).enrolmentStatus).toBe('PENDING');

  // The second campus offers only its own class; a cross-campus write is refused by Strapi as well.
  await page.goto(`/admin/enrolments/${prepared.secondId}`);
  await page.getByRole('button', { name: 'Review approval' }).click();
  let dialog = page.getByRole('alertdialog', { name: 'Approve enrolment' });
  await dialog.getByRole('radio', { name: 'Class', exact: true }).click();
  await expect(dialog.getByRole('option', { name: new RegExp(prepared.secondClassName) })).toHaveCount(1);
  await expect(dialog.getByRole('option', { name: new RegExp(prepared.className) })).toHaveCount(0);
  const cross = await request.post(`${realApi}/api/v1/lms/admin/enrolments/${prepared.secondId}/approve`, { headers, data: { data: {
    requestId: randomUUID(), expectedUpdatedAt: (await read(prepared.secondId)).updatedAt, reason: 'Wrong campus.', destination: 'CLASS', classId: prepared.classId,
  } } });
  expect(cross.status()).toBe(409);
  await page.goto('/admin/enrolments');
  await approveClass(prepared.secondId, prepared.secondClassId, prepared.secondClassName);

  await page.goto(`/admin/enrolments/${prepared.selfId}`);
  await page.getByRole('button', { name: 'Reject enrolment' }).click();
  dialog = page.getByRole('alertdialog', { name: 'Reject enrolment' });
  await dialog.getByLabel('Reason for the family').fill('Self target.');
  await dialog.getByRole('button', { name: 'Reject enrolment' }).click();
  await expect(dialog.getByText('Ask another authorised centre administrator to make this change.', { exact: false })).toBeVisible();
  expect((await read(prepared.selfId)).enrolmentStatus).toBe('PENDING');

  // Another actual decision wins while this dialog holds the old W. The portal must ask for review.
  await page.goto(`/admin/enrolments/${prepared.staleId}`);
  await page.getByRole('button', { name: 'Reject enrolment' }).click();
  dialog = page.getByRole('alertdialog', { name: 'Reject enrolment' });
  await dialog.getByLabel('Reason for the family').fill('Old reviewed decision.');
  const winner = await rejectAtApi(prepared.staleId, await rejectBody(prepared.staleId, 'Another administrator decided.'));
  expect(winner.status()).toBe(200);
  await dialog.getByRole('button', { name: 'Reject enrolment' }).click();
  await expect(dialog.getByRole('button', { name: 'Reload enrolment' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Reload enrolment' }).click();
  await expect(page.getByText('Reason: Another administrator decided.')).toBeVisible();

  // Drop only the browser's response AFTER the real server action commits, then retry the exact action body.
  await page.goto(`/admin/enrolments/${prepared.retryId}`);
  await page.getByRole('button', { name: 'Reject enrolment' }).click();
  dialog = page.getByRole('alertdialog', { name: 'Reject enrolment' });
  await dialog.getByLabel('Reason for the family').fill('No suitable class this term.');
  const bodies: string[] = [];
  let dropped = false;
  await page.route('**/admin/enrolments/**', async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await dialog.getByRole('button', { name: 'Reject enrolment' }).click();
  await expect(dialog.getByRole('button', { name: 'Retry this change' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await inventoryGate(page, 'Unknown decision outcome with reduced motion');
  const committed = await read(prepared.retryId);
  expect(committed.enrolmentStatus).toBe('REJECTED'); expect(committed.pendingContacts).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Retry this change' }).click();
  await expect(dialog).toBeHidden();
  expect(bodies).toHaveLength(2); expect(bodies[1]).toBe(bodies[0]);
  const replayed = await read(prepared.retryId);
  expect(replayed.pendingContacts).toEqual(committed.pendingContacts); expect(replayed.updatedAt).toBe(committed.updatedAt);
  await page.unroute('**/admin/enrolments/**');
  await inventoryGate(page, 'Administrator Two decision recovery');

  for (const id of ['bad', 'z'.repeat(24), prepared.foreignId]) {
    const response = await page.goto(`/admin/enrolments/${id}`); expect(response?.status()).toBe(404);
    await expect(page.getByText('No suitable class this term.', { exact: true })).toHaveCount(0);
  }
  // Narrow the actual Role through Document Service, then use direct URLs and a fresh page request.
  await runtime.adminControl('restrictAdmin');
  for (const path of ['/admin/enrolments', `/admin/enrolments/${prepared.retryId}`]) {
    await page.goto(path); await expect(page.getByText('No suitable class this term.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Reject enrolment' })).toHaveCount(0);
  }
  const denied = await request.get(`${realApi}/api/v1/lms/admin/enrolments/${prepared.retryId}`, { headers });
  expect(denied.status()).toBe(403); expect(await denied.text()).not.toContain('No suitable class this term.');
});
