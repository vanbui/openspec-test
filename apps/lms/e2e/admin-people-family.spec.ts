import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';

// 21-10 Tasks 1–2. Legacy retirement remains gated on host verification.
// Run once per theme. inventoryGate scans every created route at 320/375/768/1440.
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.setTimeout(900_000);
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);

for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} searches People, edits a profile and reviews Tutor authority with real Strapi`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminPeople();
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  const read = async (id: string) => {
    const response = await request.get(`${realApi}/api/v1/lms/admin/people/${id}`, { headers });
    expect(response.status()).toBe(200); return (await response.json()).data;
  };
  const profileAtApi = async (phone: string) => {
    const current = await read(fixture.learnerId);
    const response = await request.put(`${realApi}/api/v1/lms/admin/people/${fixture.learnerId}/learner_profile`, { headers, data: { data: {
      expectedUpdatedAt: current.learnerProfile.updatedAt, requestId: randomUUID(), profile: { contactPhone: phone },
    } } }); expect(response.status()).toBe(200);
  };
  for (const [bearer, status] of [[runtime.credentials.student, 403], [runtime.credentials.tutor, 403], [runtime.credentials.csrm, 403], [null, 401]] as const) {
    const response = await request.get(`${realApi}/api/v1/lms/admin/people`, { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
    expect(response.status()).toBe(status); expect(await response.text()).not.toContain(fixture.candidateEmail);
  }
  const candidateDetail = await request.get(`${realApi}/api/v1/lms/admin/people/${fixture.candidateId}`, { headers });
  expect(candidateDetail.status()).toBe(404);
  await runtime.session(context, actor);
  await page.goto('/admin/people');
  await expect(page.getByRole('heading', { level: 1, name: 'People', exact: true })).toBeVisible();
  await inventoryGate(page, 'People list');
  const drawer = (page.viewportSize()?.width ?? 0) < 1024;
  if (drawer) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('link', { name: 'People', exact: true })).toHaveAttribute('aria-current', 'page');
  if (drawer) await page.keyboard.press('Escape');
  const filters = page.getByRole('form', { name: 'Filter people', exact: true });
  await filters.getByRole('combobox', { name: 'Campus', exact: true }).selectOption(fixture.secondCampusId);
  await filters.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`campusId=${fixture.secondCampusId}`));
  await expect(page.getByRole('link', { name: fixture.secondName, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: fixture.learnerName, exact: true })).toHaveCount(0);
  await page.goto(`/admin/people?campusId=${fixture.campusId}&role=Student`);
  await page.getByRole('link', { name: fixture.learnerName, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: fixture.learnerName, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Account details', exact: true })).toContainText('Account names, email and sign-in status are managed by the person who manages accounts.');
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Return to People', exact: true })).toHaveAttribute('href', `/admin/people?role=Student&campusId=${fixture.campusId}`);
  await inventoryGate(page, 'Person Overview');
  await page.getByRole('link', { name: 'Edit learner profile', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit learner profile', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Year level', exact: true })).toHaveValue('Y5');
  await inventoryGate(page, 'Learner profile edit');
  const before = await read(fixture.learnerId);
  await page.getByRole('textbox', { name: 'Contact phone', exact: true }).fill('0411111111');
  await page.getByRole('button', { name: 'Save learner profile', exact: true }).click();
  await expect(page.getByText('Learner profile saved.', { exact: true })).toBeVisible();
  const saved = await read(fixture.learnerId);
  expect(saved.learnerProfile.contactPhone).toBe('0411111111'); expect(saved.email).toBe(before.email); expect(saved.displayName).toBe(before.displayName); expect(saved.lmsRoles).toEqual(before.lmsRoles);

  // The reviewed profile timestamp loses to a second write; the old draft stays readable until discard.
  await page.goto(`/admin/people/${fixture.learnerId}/edit`);
  await page.getByRole('textbox', { name: 'Contact phone', exact: true }).fill('0422222222');
  await profileAtApi('0433333333');
  await page.getByRole('button', { name: 'Save learner profile', exact: true }).click();
  await expect(page.getByText('This profile changed while you were editing. Reload it before saving.', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Contact phone', exact: true })).toHaveValue('0422222222');
  await page.getByRole('button', { name: 'Reload profile', exact: true }).click();
  await page.getByRole('button', { name: 'Leave without saving', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Contact phone', exact: true })).toHaveValue('0433333333');

  // Lose only the response after a real server action committed; replay the identical action request.
  await page.getByRole('textbox', { name: 'Contact phone', exact: true }).fill('0444444444');
  const bodies: string[] = [];
  let dropped = false;
  await page.route('**/admin/people/**', async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Save learner profile', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry this change', exact: true })).toBeVisible();
  const committed = await read(fixture.learnerId); expect(committed.learnerProfile.contactPhone).toBe('0444444444');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await inventoryGate(page, 'Unknown profile outcome with reduced motion');
  await page.getByRole('button', { name: 'Retry this change', exact: true }).click();
  await expect(page.getByText('Learner profile saved.', { exact: true })).toBeVisible();
  expect(bodies).toHaveLength(2); expect(bodies[1]).toBe(bodies[0]);
  expect((await read(fixture.learnerId)).learnerProfile.updatedAt).toBe(committed.learnerProfile.updatedAt);
  await page.unroute('**/admin/people/**');

  // A candidate without LMS eligibility is found only with q=exact email and role=Tutor, then granted explicitly.
  await page.goto(`/admin/people?q=${encodeURIComponent(fixture.candidateEmail)}&role=Tutor`);
  await expect(page.getByText(fixture.candidateName, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Grant Tutor role', exact: true }).click();
  let dialog = page.getByRole('alertdialog', { name: 'Grant Tutor role', exact: true });
  await expect(dialog).toContainText('This grants the Tutor role. Class assignments are managed separately.');
  await dialog.getByRole('textbox', { name: 'Reason for granting', exact: true }).fill('Eligible to teach.');
  await axe(page);
  await dialog.getByRole('textbox', { name: 'Reason for granting', exact: true }).press('Tab');
  await expect(dialog.getByRole('button', { name: 'Grant Tutor role', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Grant Tutor role', exact: true }).press('Enter');
  await expect(dialog).toBeHidden();
  expect((await read(fixture.candidateId)).lmsRoles).toContain('Tutor');
  await page.goto(`/admin/people/${fixture.candidateId}`);
  await expect(page.getByText('This person has no learner profile.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit learner profile', exact: true })).toHaveCount(0);
  await page.goto(`/admin/people/${fixture.candidateId}/edit`);
  await expect(page.getByText('This person has no learner profile.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'No learner profile');
  await page.goto('/admin/people?q=unknown%40example.test&role=Tutor');
  await expect(page.getByText('No eligible account matches that email. Ask the person who manages accounts to check it.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'No eligible Tutor candidate');

  // Revoke the fixture Tutor; Strapi detaches class assignments. A regrant never restores them.
  expect(await runtime.tutorClassCount(fixture.tutorId)).toBe(1);
  await page.goto(`/admin/people/${fixture.tutorId}`);
  await page.getByRole('button', { name: 'Revoke Tutor role', exact: true }).click();
  dialog = page.getByRole('alertdialog', { name: 'Revoke Tutor role', exact: true });
  await expect(dialog).toContainText('This removes the Tutor role and all their Tutor class assignments. Granting the role again will not restore those assignments.');
  await dialog.getByRole('textbox', { name: 'Reason for revoking', exact: true }).fill('Teaching appointment ended.');
  await inventoryGate(page, 'Revoke Tutor confirmation');
  await dialog.getByRole('button', { name: 'Revoke Tutor role', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await runtime.tutorClassCount(fixture.tutorId)).toBe(0);
  await page.goto(`/admin/people?q=${encodeURIComponent(fixture.tutorEmail)}&role=Tutor`);
  await page.getByRole('button', { name: 'Grant Tutor role', exact: true }).click();
  dialog = page.getByRole('alertdialog', { name: 'Grant Tutor role', exact: true });
  await dialog.getByRole('textbox', { name: 'Reason for granting', exact: true }).fill('New appointment, assignments still separate.');
  await dialog.getByRole('button', { name: 'Grant Tutor role', exact: true }).click(); await expect(dialog).toBeHidden();
  expect((await read(fixture.tutorId)).lmsRoles).toContain('Tutor'); expect(await runtime.tutorClassCount(fixture.tutorId)).toBe(0);

  // Both actual Administrators have a known own account: no actionable self control; server enforces the same refusal.
  const selfId = actor === 'adminOne' ? fixture.adminOneId : fixture.adminTwoId;
  await page.goto(`/admin/people/${selfId}`);
  await expect(page.getByText("You can't make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Grant|Revoke) Tutor role$/ })).toHaveCount(0);
  const self = await read(selfId);
  const selfWrite = await request.post(`${realApi}/api/v1/lms/admin/people/${selfId}/tutor_role`, { headers, data: { data: {
    expectedUpdatedAt: self.updatedAt, requestId: randomUUID(), reason: 'Self refused.',
  } } }); expect(selfWrite.status()).toBe(409); expect((await selfWrite.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');

  for (const target of ['invalid', 'z'.repeat(24)]) for (const suffix of ['', '/edit']) {
    const response = await page.goto(`/admin/people/${target}${suffix}`); expect(response?.status()).toBe(404);
    await expect(page.getByText(fixture.learnerName, { exact: true })).toHaveCount(0);
  }
  await runtime.adminControl('restrictAdmin');
  for (const path of ['/admin/people', `/admin/people/${fixture.learnerId}`, `/admin/people/${fixture.learnerId}/edit`]) {
    await page.goto(path); await expect(page.getByText('You don’t have access to this page. Ask the centre to check your access.', { exact: true })).toBeVisible();
    await expect(page.getByText(fixture.learnerName, { exact: true })).toHaveCount(0);
  }
  const denied = await request.get(`${realApi}/api/v1/lms/admin/people/${fixture.learnerId}`, { headers }); expect(denied.status()).toBe(403);
  await inventoryGate(page, 'People grant removed');
  await runtime.session(context, 'student');
  for (const path of ['/admin/people', `/admin/people/${fixture.learnerId}`, `/admin/people/${fixture.learnerId}/edit`]) {
    await page.goto(path); await expect(page.getByText(fixture.learnerName, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save learner profile', exact: true })).toHaveCount(0);
  }
});

for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} manages family evidence and learner history with real Strapi`, async ({ page, context, request, browser }) => {
  const f = await runtime.prepareAdminPeople();
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  const otherActor = actor === 'adminOne' ? 'adminTwo' : 'adminOne';
  const otherHeaders = { authorization: `Bearer ${runtime.credentials[otherActor]}` };
  const base = `${realApi}/api/v1/lms/admin/people/${f.learnerId}`;
  const familyPath = `/admin/people/${f.learnerId}/family`, historyPath = `/admin/people/${f.learnerId}/history`;
  const person = async () => { const response = await request.get(base, { headers }); expect(response.status()).toBe(200); return (await response.json()).data; };
  const family = async () => { const response = await request.get(`${base}/family`, { headers }); expect(response.status()).toBe(200); return (await response.json()).data; };
  const consent = async (status: 'GIVEN' | 'WITHDRAWN', reason: string, auth = headers) => {
    const current = await person(); const response = await request.post(`${base}/consents`, { headers: auth, data: { data: { expectedUpdatedAt: current.learnerProfile.updatedAt, requestId: randomUUID(), kind: 'MEDIA', status, reason } } }); expect(response.status()).toBe(200);
  };
  const linkAtApi = async (email: string, auth = headers) => {
    const current = await person(); return request.post(`${base}/guardians`, { headers: auth, data: { data: { expectedUpdatedAt: current.learnerProfile.updatedAt, requestId: randomUUID(), guardianEmail: email, relationship: 'GUARDIAN', reason: 'Stored guardian evidence checked.' } } });
  };
  const showConsent = async (status: 'GIVEN' | 'WITHDRAWN', note: string) => {
    await page.getByRole('button', { name: 'Record consent', exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Record consent', exact: true });
    await expect(dialog.getByRole('radio', { name: 'Give consent', exact: true })).not.toBeChecked();
    await dialog.getByRole('combobox', { name: 'Consent kind', exact: true }).selectOption('MEDIA');
    await dialog.getByRole('radio', { name: status === 'GIVEN' ? 'Give consent' : 'Withdraw consent', exact: true }).check();
    await dialog.getByRole('textbox', { name: 'Paper verification note', exact: true }).fill(note);
    await dialog.getByRole('button', { name: 'Review consent', exact: true }).click(); return dialog;
  };
  await runtime.session(context, actor);
  await page.goto(`/admin/people/${f.learnerId}?return=${encodeURIComponent(`/admin/people?campusId=${f.campusId}`)}`);
  await page.getByRole('link', { name: 'Family', exact: true }).click();
  await expect(page.getByRole('heading', { name: `Family for ${f.learnerName}`, exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to People', exact: true })).toHaveAttribute('href', `/admin/people?campusId=${f.campusId}`);
  await inventoryGate(page, 'Family and current consent states');

  // Unknown guardian identities never create a person; the reviewed email and note remain readable.
  await page.getByRole('button', { name: 'Link a guardian', exact: true }).click();
  let dialog = page.getByRole('alertdialog', { name: 'Link guardian', exact: true });
  await dialog.getByRole('textbox', { name: 'Guardian email', exact: true }).fill('unknown-family@example.test');
  await dialog.getByRole('combobox', { name: 'Relationship', exact: true }).selectOption('PARENT');
  await dialog.getByRole('textbox', { name: 'Reason for linking', exact: true }).fill('Family requested this link.');
  await dialog.getByRole('button', { name: 'Review guardian link', exact: true }).click();
  await dialog.getByRole('button', { name: 'Link guardian', exact: true }).click();
  await expect(dialog.getByText('No eligible account matches that email. Ask the family to use the existing enrolment process or contact the centre for help.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Guardian email', exact: true })).toHaveValue('unknown-family@example.test');
  await inventoryGate(page, 'Unknown guardian identity');
  await dialog.getByRole('button', { name: 'Keep guardians unchanged', exact: true }).click();

  // Use the other campus's real signed-in learner as an existing guardian; no identity/Role fixture write.
  await page.getByRole('button', { name: 'Link a guardian', exact: true }).click();
  dialog = page.getByRole('alertdialog', { name: 'Link guardian', exact: true });
  await dialog.getByRole('textbox', { name: 'Guardian email', exact: true }).fill(f.secondEmail);
  await dialog.getByRole('combobox', { name: 'Relationship', exact: true }).selectOption('CARER');
  await dialog.getByRole('textbox', { name: 'Reason for linking', exact: true }).fill('Verified family authority.');
  await dialog.getByRole('button', { name: 'Review guardian link', exact: true }).click();
  await expect(dialog).toContainText("This person will be able to view this learner's family pages.");
  await inventoryGate(page, 'Reviewed guardian link');
  await dialog.getByRole('button', { name: 'Link guardian', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page.getByText('Guardian linked.', { exact: true })).toBeVisible();
  const first = (await family()).links.find((row: { status: string; guardian: { documentId: string } }) => row.status === 'ACTIVE' && row.guardian.documentId === f.secondId);
  expect(first).toBeTruthy();
  const guardianContext = await browser.newContext();
  try {
    await runtime.session(guardianContext, 'foreign'); const guardianPage = await guardianContext.newPage();
    const childApi = `${realApi}/api/v1/lms/children/${f.learnerId}/consents`;
    const guardianHeaders = { authorization: `Bearer ${runtime.credentials.foreign}` };
    expect((await request.get(childApi, { headers: guardianHeaders })).status()).toBe(200);
    await guardianPage.goto(`/children/${f.learnerId}/consents`);
    await expect(guardianPage.getByRole('heading', { level: 2, name: /^Consents for / })).toBeVisible();

    // Stale consent cannot overwrite the other Administrator's recorded paper choice.
    dialog = await showConsent('GIVEN', 'First paper choice.'); await consent('WITHDRAWN', 'Later family withdrawal.', otherHeaders);
    await dialog.getByRole('button', { name: 'Record consent', exact: true }).click();
    await expect(dialog.getByText("This family's records changed while you were editing. Reload them before trying again.", { exact: true })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Paper verification note', exact: true })).toHaveValue('First paper choice.');
    await dialog.getByRole('button', { name: 'Reload family', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Leave without saving?', exact: true }).getByRole('button', { name: 'Leave without saving', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Photos and recordings', exact: true })).toContainText('Withdrawn');

    // Response loss follows a committed real action. Retry must preserve the body and add one consent event.
    const history = async () => { const response = await request.get(`${base}/history?eventType=CONSENT_RECORDED&pageSize=100`, { headers }); expect(response.status()).toBe(200); return response.json(); };
    const before = await history(); dialog = await showConsent('GIVEN', 'Signed paper form verified.');
    let dropped = false; const bodies: string[] = [];
    await page.route('**/admin/people/**', async route => {
      if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
      bodies.push(route.request().postData() ?? '');
      if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); } else await route.continue();
    });
    await dialog.getByRole('button', { name: 'Record consent', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Retry this change', exact: true })).toBeVisible();
    expect((await family()).consents.find((row: { kind: string }) => row.kind === 'MEDIA').status).toBe('GIVEN');
    await page.emulateMedia({ reducedMotion: 'reduce' }); await inventoryGate(page, 'Unknown consent result');
    await dialog.getByRole('button', { name: 'Retry this change', exact: true }).click(); await expect(dialog).toBeHidden();
    expect(bodies).toHaveLength(2); expect(bodies[1]).toBe(bodies[0]); expect((await history()).pagination.total).toBe(before.pagination.total + 1);
    await page.unroute('**/admin/people/**'); await expect(page.getByRole('region', { name: 'Photos and recordings', exact: true })).toContainText('Recorded by the centre');

    const guardianCard = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: f.secondName, exact: true }) });
    await guardianCard.getByRole('button', { name: 'Revoke guardian link', exact: true }).click();
    dialog = page.getByRole('alertdialog', { name: 'Revoke guardian link', exact: true });
    await expect(dialog).toContainText("This guardian will lose access to this learner's family pages. Existing history will be kept.");
    await dialog.getByRole('textbox', { name: 'Reason for revoking', exact: true }).fill('Authority withdrawn by family.');
    await dialog.getByRole('button', { name: 'Review revocation', exact: true }).click(); await inventoryGate(page, 'Reviewed guardian revocation');
    await dialog.getByRole('button', { name: 'Revoke guardian link', exact: true }).click(); await expect(dialog).toBeHidden();
    // Revoking the last link ends Parent access: the function policy refuses first (403), and the stale page shows nothing of the learner.
    expect((await request.get(childApi, { headers: guardianHeaders })).status()).toBe(403);
    expect([403, 404]).toContain((await guardianPage.reload())?.status());
    await expect(guardianPage.getByText(f.learnerName, { exact: true })).toHaveCount(0);
    await page.getByText('Show revoked links', { exact: true }).click(); await expect(page.getByText('Carer · Revoked', { exact: true })).toBeVisible();
    const relink = await linkAtApi(f.secondEmail); expect(relink.status()).toBe(200);
    const second = (await relink.json()).data.links.find((row: { status: string; guardian: { documentId: string } }) => row.status === 'ACTIVE' && row.guardian.documentId === f.secondId);
    expect(second.documentId).not.toBe(first.documentId);
    expect((await family()).links.find((row: { documentId: string }) => row.documentId === first.documentId).status).toBe('REVOKED');
    expect((await request.get(childApi, { headers: guardianHeaders })).status()).toBe(200);
  } finally { await guardianContext.close(); }

  // Both Administrator compositions are also refused as the learner party, with no family mutation.
  const selfId = actor === 'adminOne' ? f.adminOneId : f.adminTwoId;
  const selfBase = `${realApi}/api/v1/lms/admin/people/${selfId}`;
  const ownPerson = await request.get(selfBase, { headers }); expect(ownPerson.status()).toBe(200);
  const ownVersion = (await ownPerson.json()).data.learnerProfile.updatedAt;
  const ownBefore = await request.get(`${selfBase}/family`, { headers }); expect(ownBefore.status()).toBe(200); const ownFamily = (await ownBefore.json()).data;
  await page.goto(`/admin/people/${selfId}/family`); await expect(page.getByRole('button', { name: 'Link a guardian', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Record consent', exact: true })).toHaveCount(0);
  const ownWrite = await request.post(`${selfBase}/consents`, { headers, data: { data: { expectedUpdatedAt: ownVersion, requestId: randomUUID(), kind: 'MEDIA', status: 'GIVEN', reason: 'Learner self refusal.' } } }); expect(ownWrite.status()).toBe(409); expect((await ownWrite.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');
  const ownAfter = await request.get(`${selfBase}/family`, { headers }); expect((await ownAfter.json()).data).toEqual(ownFamily);

  // Self as a resolved guardian is refused before mutation; all safe history is unchanged by the refusal.
  const selfEmail = actor === 'adminOne' ? 'lms.admin.one@idambox.com' : 'lms.admin.two@idambox.com';
  const beforeSelf = await family();
  const eventCount = async () => { const response = await request.get(`${base}/history?pageSize=100`, { headers }); expect(response.status()).toBe(200); return (await response.json()).pagination.total; };
  const selfEventCount = await eventCount();
  const selfResult = await linkAtApi(selfEmail); expect(selfResult.status()).toBe(409); expect((await selfResult.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');
  expect((await family()).links).toEqual(beforeSelf.links); expect(await eventCount()).toBe(selfEventCount);
  // Another Administrator can link this guardian, but that guardian cannot administer their own family consent or revoke.
  const linkedSelf = await linkAtApi(selfEmail, otherHeaders); expect(linkedSelf.status()).toBe(200);
  await page.goto(familyPath); await expect(page.getByText("You can't make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record consent', exact: true })).toHaveCount(0);
  const selfLink = (await family()).links.find((row: { status: string; guardian: { email: string } }) => row.status === 'ACTIVE' && row.guardian.email === selfEmail);
  const selfVersion = (await person()).learnerProfile.updatedAt; const beforeRefusedWrites = await family(); const beforeRefusedEvents = await eventCount();
  const refusedConsent = await request.post(`${base}/consents`, { headers, data: { data: { expectedUpdatedAt: selfVersion, requestId: randomUUID(), kind: 'COMMUNICATION', status: 'GIVEN', reason: 'Self must be refused.' } } });
  expect(refusedConsent.status()).toBe(409); expect((await refusedConsent.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED');
  const refusedRevoke = await request.post(`${realApi}/api/v1/lms/admin/guardian_links/${selfLink.documentId}/revoke`, { headers, data: { data: { expectedUpdatedAt: selfLink.updatedAt, requestId: randomUUID(), reason: 'Self must be refused.' } } }); expect(refusedRevoke.status()).toBe(409); expect((await refusedRevoke.json()).error.details.code).toBe('SELF_ADMINISTRATION_REFUSED'); expect(await family()).toEqual(beforeRefusedWrites); expect(await eventCount()).toBe(beforeRefusedEvents);

  // Tutor authority changes on this learner are independent and appear in the same safe history.
  await page.goto(`/admin/people/${f.learnerId}`);
  for (const [title, reasonLabel] of [['Grant Tutor role', 'Reason for granting'], ['Revoke Tutor role', 'Reason for revoking']] as const) {
    await page.getByRole('button', { name: title, exact: true }).click();
    const tutorDialog = page.getByRole('alertdialog', { name: title, exact: true });
    await tutorDialog.getByRole('textbox', { name: reasonLabel, exact: true }).fill('Tutor appointment review.');
    await tutorDialog.getByRole('button', { name: title, exact: true }).click(); await expect(tutorDialog).toBeHidden();
  }

  // History filters consume the fixed learner read; no private event storage fields or other campus label.
  await page.goto(familyPath); await page.getByRole('link', { name: 'View consent history', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: `History for ${f.learnerName}`, exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Event type', exact: true })).toHaveValue('CONSENT_RECORDED');
  await inventoryGate(page, 'Learner consent history');
  await page.getByText('About this history', { exact: true }).click();
  await expect(page.getByText("Record-opening history is kept for 24 months. Other history follows the centre's retention policy.", { exact: true })).toBeVisible();
  const response = await request.get(`${base}/history?pageSize=100`, { headers }); expect(response.status()).toBe(200); const events = await response.json();
  for (const action of ['GUARDIAN_LINKED', 'GUARDIAN_UNLINKED', 'CONSENT_RECORDED', 'TUTOR_ROLE_GRANTED', 'TUTOR_ROLE_REVOKED']) expect(events.data.some((row: { action: string }) => row.action === action)).toBe(true);
  // History and the audit portal must identify the same committed family events, including preserved retries.
  const auditResponse = await request.get(`${realApi}/api/v1/lms/admin/audit_events?studentId=${f.learnerId}&pageSize=100`, { headers });
  expect(auditResponse.status()).toBe(200);
  const auditEvents = (await auditResponse.json()).data as { documentId: string; action: string; reason: string | null; actor: { documentId: string | null } }[];
  const familyActions = ['GUARDIAN_LINKED', 'GUARDIAN_UNLINKED', 'CONSENT_RECORDED', 'TUTOR_ROLE_GRANTED', 'TUTOR_ROLE_REVOKED'];
  const historyEvidence = events.data.filter((row: { action: string }) => familyActions.includes(row.action));
  const disagreements = historyEvidence.filter((row: { documentId: string; reason: string | null; actor: { documentId: string | null } }) => {
    const matches = auditEvents.filter(event => event.documentId === row.documentId);
    return matches.length !== 1 || matches[0]!.reason !== row.reason || matches[0]!.actor.documentId !== row.actor.documentId;
  }).map((row: { documentId: string }) => row.documentId);
  expect(disagreements).toEqual([]);
  expect(auditEvents.filter(row => row.reason === 'Signed paper form verified.')).toHaveLength(1);
  await page.goto(`/admin/audit?studentId=${f.learnerId}&action=CONSENT_RECORDED`);
  await expect(page.getByRole('heading', { level: 1, name: 'Audit', exact: true })).toBeVisible();
  await inventoryGate(page, 'Family consent evidence in audit');
  for (const key of ['payload', 'dedupeKey', 'replayDigest', 'accessToken']) expect(JSON.stringify(events)).not.toContain(`"${key}"`);
  expect(events.data.every((row: { student: { documentId: string } | null }) => !row.student || row.student.documentId === f.learnerId)).toBe(true);
  await page.goto(`${historyPath}?from=2026-12-02&to=2026-12-01`); await expect(page.getByText('Choose an end date on or after the start date.', { exact: true })).toBeVisible(); await inventoryGate(page, 'Invalid history date range');
  await page.goto(`${historyPath}?eventType=DATA_EXPORTED`); await expect(page.getByText('No history recorded for this learner yet.', { exact: true })).toBeVisible(); await inventoryGate(page, 'Empty filtered learner history');
  for (const suffix of ['family', 'history']) {
    await page.goto(`/admin/people/${f.secondId}/${suffix}`); await expect(page.getByRole('heading', { level: 1 })).toContainText(f.secondName);
    for (const target of ['invalid', 'z'.repeat(24), f.candidateId]) expect((await page.goto(`/admin/people/${target}/${suffix}`))?.status()).toBe(404);
    for (const bearer of [runtime.credentials.student, runtime.credentials.tutor, runtime.credentials.csrm]) expect((await request.get(`${base}/${suffix}`, { headers: { authorization: `Bearer ${bearer}` } })).status()).toBe(403);
    expect((await request.get(`${base}/${suffix}`)).status()).toBe(401);
    const deniedWrite = await request.post(`${base}/consents`, { headers: { authorization: `Bearer ${runtime.credentials.csrm}` }, data: { data: { expectedUpdatedAt: selfVersion, requestId: randomUUID(), kind: 'MEDIA', status: 'GIVEN', reason: 'Wrong app refused.' } } }); expect(deniedWrite.status()).toBe(403);
  }
  await runtime.adminControl('restrictAdmin');
  for (const suffix of ['family', 'history']) {
    expect((await request.get(`${base}/${suffix}`, { headers })).status()).toBe(403); await page.goto(`/admin/people/${f.learnerId}/${suffix}`);
    await expect(page.getByText('You don’t have access to this page. Ask the centre to check your access.', { exact: true })).toBeVisible(); await inventoryGate(page, `Refused ${suffix}`);
  }
});
