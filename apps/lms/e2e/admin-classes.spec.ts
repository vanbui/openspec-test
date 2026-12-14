import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';
import { classSchema } from '../src/features/admin/classes/schema';

// 21-12: one class job per persona, extended in place to keep real-backend runtime bounded.
// Real Strapi, both existing Admin actors; run once per theme. inventoryGate covers all four widths.
const SELF_REFUSAL = "You can't make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.";
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.setTimeout(900_000);
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });

for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} creates and edits operational classes through the real typed portal`, async ({ page, context, request }) => {
  // Reuse the disposable journey's campuses/period/subject references. Do not use the campus-less development classes.
  const fixture = await runtime.prepareAdminEnrolments();
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  const base = `${realApi}/api/v1/lms/admin/classes`;
  const read = async (id: string) => {
    const response = await request.get(`${base}/${id}`, { headers }); expect(response.status()).toBe(200);
    return classSchema.parse((await response.json()).data);
  };
  const add = async (name: string, campusId: string) => {
    const response = await request.post(base, { headers, data: { data: { requestId: randomUUID(), className: name, campusId,
      academicPeriodId: fixture.academicPeriodId, subjectLevelId: fixture.subjectLevelId } } });
    expect(response.status()).toBe(201); return classSchema.parse((await response.json()).data);
  };
  const first = await add('Portal class at first campus', fixture.campusId);
  const second = await add('Portal class at second campus', fixture.secondCampusId);
  for (const [bearer, status] of [[runtime.credentials.student, 403], [runtime.credentials.tutor, 403], [runtime.credentials.csrm, 403], [null, 401]] as const) {
    const actorHeaders: Record<string, string> = bearer ? { authorization: `Bearer ${bearer}` } : {};
    expect((await request.get(base, { headers: actorHeaders })).status()).toBe(status);
    expect((await request.get(`${base}/${first.documentId}`, { headers: actorHeaders })).status()).toBe(status);
    expect((await request.post(base, { headers: actorHeaders, data: { data: { requestId: randomUUID(), className: 'Refused', campusId: fixture.campusId, academicPeriodId: fixture.academicPeriodId, subjectLevelId: fixture.subjectLevelId } } })).status()).toBe(status);
  }
  for (const id of ['malformed', 'z'.repeat(24), fixture.foreignId]) expect((await request.get(`${base}/${id}`, { headers })).status()).toBe(404);
  await runtime.session(context, actor);
  await page.goto('/admin/classes');
  await expect(page.getByRole('heading', { level: 1, name: 'Classes', exact: true })).toBeVisible();
  await inventoryGate(page, 'Classes list');
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('link', { name: 'Admin classes', exact: true })).toHaveAttribute('aria-current', 'page');
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Campus', exact: true }).selectOption(fixture.secondCampusId);
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.getByRole('link', { name: second.className, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: first.className, exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: second.className, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: second.className, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to Classes', exact: true })).toHaveAttribute('href', `/admin/classes?campusId=${fixture.secondCampusId}`);
  await expect(page.getByRole('button', { name: /Delete class/ })).toHaveCount(0);
  await inventoryGate(page, 'Class Overview');
  await page.getByRole('link', { name: 'Edit class', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit class', exact: true })).toBeVisible();
  await inventoryGate(page, 'Edit class form');
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('A saved operational description.');
  await page.getByRole('button', { name: 'Save class details', exact: true }).click();
  await expect(page.getByText('Class details saved.', { exact: true })).toBeVisible();
  expect((await read(second.documentId)).description).toBe('A saved operational description.');

  // Long text is escaped; all six list columns scroll within the named region at 320px.
  const longName = 'Long operational class name '.repeat(4);
  await page.goto('/admin/classes/new');
  await inventoryGate(page, 'Create class form');
  await page.getByRole('textbox', { name: /^Class name/ }).fill(longName);
  await page.getByRole('combobox', { name: /^Campus/ }).selectOption(fixture.campusId);
  await page.getByRole('combobox', { name: /^Academic period/ }).selectOption(fixture.academicPeriodId);
  await page.getByRole('combobox', { name: /^Subject level/ }).selectOption(fixture.subjectLevelId);
  await page.getByRole('textbox', { name: 'Online link', exact: true }).fill('http://refused.example.test');
  await page.getByRole('button', { name: 'Create class', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Check the highlighted fields.' })).toBeFocused();
  await inventoryGate(page, 'Class validation summary');
  await page.getByRole('textbox', { name: 'Online link', exact: true }).fill('https://meeting.example.test/room');

  // Abort only the response after the real action commits. The retry must reuse the identical request.
  let dropped = false;
  const bodies: string[] = [];
  await page.route('**/admin/classes/new', async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (!dropped) { dropped = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Create class', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry this change', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Class name/ })).toBeDisabled();
  await page.emulateMedia({ reducedMotion: 'reduce' }); await inventoryGate(page, 'Unknown class creation with reduced motion');
  const count = async () => {
    const response = await request.get(`${base}?q=${encodeURIComponent(longName.trim())}`, { headers }); expect(response.status()).toBe(200); return (await response.json()).pagination.total as number;
  };
  expect(await count()).toBe(1);
  await page.getByRole('button', { name: 'Retry this change', exact: true }).click();
  await expect(page.getByText('Class created.', { exact: true })).toBeVisible(); expect(bodies).toHaveLength(2); expect(bodies[1]).toBe(bodies[0]); expect(await count()).toBe(1);
  await page.unroute('**/admin/classes/new');
  await page.getByRole('link', { name: 'Return to class', exact: true }).click(); await inventoryGate(page, 'Long class Overview');
  await page.getByRole('link', { name: 'Return to Classes', exact: true }).click(); await inventoryGate(page, 'Long class list');

  // A concurrent real write wins. The user's unsaved draft remains until explicit discard.
  await page.goto(`/admin/classes/${first.documentId}/edit`);
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('Retained draft');
  const current = await read(first.documentId);
  expect((await request.put(`${base}/${first.documentId}`, { headers, data: { data: { expectedUpdatedAt: current.updatedAt, requestId: randomUUID(), description: 'Concurrent writer' } } })).status()).toBe(200);
  await page.getByRole('button', { name: 'Save class details', exact: true }).click();
  await expect(page.getByText('This class changed while you were editing. Reload it before saving.', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue('Retained draft'); await inventoryGate(page, 'Stale class draft');
  await page.getByRole('button', { name: 'Reload class', exact: true }).click();
  await expect(page.getByRole('alertdialog', { name: 'Leave without saving?', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing', exact: true }).focus(); await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Leave without saving', exact: true })).toBeFocused(); await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue('Concurrent writer');

  // Establish active-reference immutability by approving a real application, never by patching lifecycle fields.
  const leadResponse = await request.get(`${realApi}/api/v1/lms/admin/enrolments/${fixture.approveId}`, { headers }); expect(leadResponse.status()).toBe(200);
  const lead = (await leadResponse.json()).data;
  const approved = await request.post(`${realApi}/api/v1/lms/admin/enrolments/${fixture.approveId}/approve`, { headers, data: { data: { expectedUpdatedAt: lead.updatedAt, requestId: randomUUID(), reason: 'Class immutability positive control.', destination: 'CLASS', classId: first.documentId } } }); expect(approved.status()).toBe(200);
  await page.goto(`/admin/classes/${first.documentId}/edit`);
  await page.getByRole('combobox', { name: /^Campus/ }).selectOption(fixture.secondCampusId);
  await page.getByRole('button', { name: 'Save class details', exact: true }).click();
  await expect(page.getByText('This class has active enrolments or sessions. Use a new class or an enrolment transfer to change these details.', { exact: true })).toBeVisible();
  expect((await read(first.documentId)).campus.documentId).toBe(fixture.campusId); await inventoryGate(page, 'Immutable reference conflict');
  await page.getByRole('button', { name: 'Reload class', exact: true }).click(); await page.getByRole('button', { name: 'Leave without saving', exact: true }).click();
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('Active class scalar edit'); await page.getByRole('button', { name: 'Save class details', exact: true }).click(); await expect(page.getByText('Class details saved.', { exact: true })).toBeVisible();

  // Task 2: approved Tutor references, reviewed assignments and roster detail, through real services.
  const people = await runtime.prepareAdminPeople();
  await page.goto(`/admin/classes/${second.documentId}`);
  await page.getByRole('button', { name: 'Assign Tutors', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Assign Tutors', exact: true });
  await expect(dialog.getByRole('searchbox', { name: 'Search Tutors', exact: true })).toBeFocused();
  await dialog.getByRole('searchbox', { name: 'Search Tutors', exact: true }).fill(people.tutorName);
  await dialog.getByRole('button', { name: 'Search Tutors', exact: true }).click();
  await dialog.getByRole('checkbox', { name: people.tutorName, exact: true }).check();
  await expect(dialog.getByText(`Add: ${people.tutorName}`, { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Save Tutor assignments', exact: true }).click();
  await expect(dialog.getByRole('alert').filter({ hasText: 'Check the highlighted fields.' })).toBeFocused();
  await inventoryGate(page, 'Tutor assignment checklist and required reason');
  await dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true }).fill('Reviewed second-campus teaching responsibility.');
  // Lose the response after commit and prove exact same-request recovery.
  let lostTutorResponse = false;
  const tutorBodies: string[] = [];
  await page.route(`**/admin/classes/${second.documentId}`, async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    tutorBodies.push(route.request().postData() ?? '');
    if (!lostTutorResponse) { lostTutorResponse = true; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed'); }
    else await route.continue();
  });
  await dialog.getByRole('button', { name: 'Save Tutor assignments', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Retry this change', exact: true })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true })).toBeDisabled();
  expect((await read(second.documentId)).tutors.map(person => person.documentId)).toEqual([people.tutorId]);
  await dialog.getByRole('button', { name: 'Retry this change', exact: true }).click();
  await expect(page.getByText('Tutor assignments saved.', { exact: true })).toBeVisible();
  expect(tutorBodies).toHaveLength(2); expect(tutorBodies[1]).toBe(tutorBodies[0]);
  await page.unroute(`**/admin/classes/${second.documentId}`);
  await expect(page.getByRole('region', { name: 'Tutors', exact: true })).toContainText(people.tutorName);
  // Open from fresh server truth, remove the existing assignment, explicitly review zero Tutors.
  await page.getByRole('button', { name: 'Assign Tutors', exact: true }).click();
  await dialog.getByRole('button', { name: `Remove ${people.tutorName}`, exact: true }).click();
  await expect(dialog.getByText('No Tutors assigned', { exact: true })).toBeVisible();
  await expect(dialog.getByText(`Remove: ${people.tutorName}`, { exact: true })).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true }).fill('Reviewed removal of teaching responsibility.');
  await dialog.getByRole('button', { name: 'Save Tutor assignments', exact: true }).click();
  await expect(dialog).toBeHidden(); expect((await read(second.documentId)).tutors).toHaveLength(0);
  // Concurrent scalar writes also invalidate the Tutor review version; preserve the draft until discard.
  await page.getByRole('button', { name: 'Assign Tutors', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true }).fill('Retained Tutor review draft.');
  const tutorReviewVersion = await read(second.documentId);
  expect((await request.put(`${base}/${second.documentId}`, { headers, data: { data: { requestId: randomUUID(), expectedUpdatedAt: tutorReviewVersion.updatedAt, description: 'Concurrent Tutor review update' } } })).status()).toBe(200);
  await dialog.getByRole('button', { name: 'Save Tutor assignments', exact: true }).click();
  await expect(dialog.getByText('This class changed while you were editing. Reload it before saving.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true })).toHaveValue('Retained Tutor review draft.');
  await inventoryGate(page, 'Stale Tutor assignment draft');
  await dialog.getByRole('button', { name: 'Reload class', exact: true }).click();
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await dialog.getByRole('button', { name: 'Reload class', exact: true }).click();
  await page.getByRole('button', { name: 'Leave without saving', exact: true }).click();
  await page.getByRole('link', { name: 'View roster', exact: true }).click();
  await expect(page.getByRole('heading', { name: `Roster for ${second.className}`, exact: true })).toBeVisible();
  await expect(page.getByText('No learners enrolled in this class.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Empty second-campus roster');
  // The real approval above established a single unambiguous enrolment at the first campus.
  const rosterResponse = await request.get(`${base}/${first.documentId}/roster?page=1&pageSize=25`, { headers });
  expect(rosterResponse.status()).toBe(200); const rosterBody = await rosterResponse.json();
  expect(rosterBody.pagination.total).toBe(1); expect(rosterBody.data[0].enrolmentId).toBe(fixture.approveId);
  expect(Object.keys(rosterBody.data[0]).sort()).toEqual(['campus', 'displayName', 'enrolmentId', 'lifecycleStatus', 'period', 'studentId', 'yearLevel']);
  await page.goto(`/admin/classes/${first.documentId}/roster`);
  await expect(page.getByRole('heading', { name: `Roster for ${first.className}`, exact: true })).toBeVisible();
  await inventoryGate(page, 'One learner roster with desktop table and mobile cards');
  const reviewLinks = page.getByRole('link', { name: 'Review enrolment', exact: true });
  await expect(reviewLinks.filter({ visible: true })).toHaveCount(1);
  await reviewLinks.filter({ visible: true }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/enrolments/${fixture.approveId}`));
  await page.goto(`/admin/classes/${first.documentId}/roster?page=2&pageSize=25`);
  await expect(page.getByText('No learners enrolled in this class.', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Roster pages before', exact: true }).getByRole('link', { name: 'Previous page', exact: true }).click();
  await expect(page.getByText('1–1 of 1 learner', { exact: true })).toBeVisible();
  // Task 3: extend this same journey, with actual approvals for the 26-row roster.
  const job = await runtime.prepareAdminClassJob(first.documentId);
  const selfId = actor === 'adminOne' ? people.adminOneId : people.adminTwoId;
  const selfName = actor === 'adminOne' ? job.adminOneName : job.adminTwoName;
  await page.goto(`/admin/classes/${second.documentId}`);
  await page.getByRole('button', { name: 'Assign Tutors', exact: true }).click();
  await dialog.getByRole('searchbox', { name: 'Search Tutors', exact: true }).fill(selfName);
  await dialog.getByRole('button', { name: 'Search Tutors', exact: true }).click();
  const selfCandidate = dialog.getByRole('checkbox', { name: selfName, exact: true });
  await expect(selfCandidate).toBeEnabled(); await selfCandidate.check();
  const selfReason = 'The server must refuse this self addition.';
  await dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true }).fill(selfReason);
  await dialog.getByRole('button', { name: 'Save Tutor assignments', exact: true }).click();
  await expect(dialog.getByText(SELF_REFUSAL, { exact: true })).toBeVisible();
  await expect(selfCandidate).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true })).toHaveValue(selfReason);
  expect((await read(second.documentId)).tutors).toHaveLength(0);
  // Copy above is selected only for SELF_ADMINISTRATION_REFUSED; also assert the wire code directly.
  const refusedSelf = await request.put(`${base}/${second.documentId}/tutors`, { headers, data: { data: {
    requestId: randomUUID(), expectedUpdatedAt: (await read(second.documentId)).updatedAt, tutorIds: [selfId], reason: selfReason } } });
  expect(refusedSelf.status()).toBe(409); expect(JSON.stringify(await refusedSelf.json())).toContain('SELF_ADMINISTRATION_REFUSED');
  await dialog.getByRole('button', { name: 'Reload class', exact: true }).click();
  await page.getByRole('button', { name: 'Leave without saving', exact: true }).click();

  // A historical self assignment can be removed; it never grants access to the actor.
  await page.goto(`/admin/classes/${job.selfClassId}`);
  await page.getByRole('button', { name: 'Assign Tutors', exact: true }).click();
  await dialog.getByRole('button', { name: `Remove ${selfName}`, exact: true }).click();
  await expect(dialog.getByText('You are removing your own Tutor assignment from this class.', { exact: true })).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Reason for Tutor changes', exact: true }).fill('Reviewed reduction of my existing class access.');
  await dialog.getByRole('button', { name: 'Save Tutor assignments', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect((await read(job.selfClassId)).tutors.map(person => person.documentId)).toEqual([actor === 'adminOne' ? people.adminTwoId : people.adminOneId]);

  const fullRoster = await request.get(`${base}/${first.documentId}/roster?page=1&pageSize=25`, { headers });
  expect(fullRoster.status()).toBe(200); const full = await fullRoster.json();
  expect(full.pagination.total).toBe(26); expect(full.data).toHaveLength(25); expect(full.pagination.hasMore).toBe(true);
  await page.goto(`/admin/classes/${first.documentId}/roster`);
  await expect(page.getByText('1–25 of 26 learners', { exact: true })).toBeVisible();
  await expect(page.getByText(/Long roster learner/).filter({ visible: true })).not.toHaveCount(0);
  await inventoryGate(page, 'Long paginated roster');
  await page.getByRole('navigation', { name: 'Roster pages before', exact: true }).getByRole('link', { name: 'Next page', exact: true }).click();
  await expect(page.getByText('26–26 of 26 learners', { exact: true })).toBeVisible();
  const lastRoster = await request.get(`${base}/${first.documentId}/roster?page=2&pageSize=25`, { headers });
  const last = await lastRoster.json(); expect(last.data).toHaveLength(1);
  expect(new Set([...full.data, ...last.data].map(row => row.studentId)).size).toBe(26);
  await page.getByRole('combobox', { name: 'Rows per page', exact: true }).selectOption('50');
  await page.getByRole('button', { name: 'Apply page size', exact: true }).click();
  await expect(page.getByText('1–26 of 26 learners', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review enrolment', exact: true }).filter({ visible: true })).toHaveCount(26);

  // Revoke standing through the People workflow; every class assignment disappears and regrant restores none.
  const setOther = await request.put(`${base}/${second.documentId}/tutors`, { headers, data: { data: {
    requestId: randomUUID(), expectedUpdatedAt: (await read(second.documentId)).updatedAt, tutorIds: [people.tutorId], reason: 'Prepare revoke cleanup observation.' } } });
  expect(setOther.status()).toBe(200); expect(await runtime.tutorClassCount(people.tutorId)).toBe(2);
  const personUrl = `${realApi}/api/v1/lms/admin/people/${people.tutorId}`;
  const changeRole = async (suffix: string) => {
    // After revoke the person has no LMS standing: use the approved exact-email candidate resolver.
    const person = await request.get(`${realApi}/api/v1/lms/admin/people?role=Tutor&q=${encodeURIComponent(people.tutorEmail)}`, { headers }); expect(person.status()).toBe(200);
    const candidates = (await person.json()).data; expect(candidates).toHaveLength(1); expect(candidates[0].documentId).toBe(people.tutorId);
    const response = await request.post(`${personUrl}/tutor_role${suffix}`, { headers, data: { data: {
      requestId: randomUUID(), expectedUpdatedAt: candidates[0].updatedAt, reason: 'Reviewed Tutor standing change.' } } });
    expect(response.status()).toBe(200);
  };
  await changeRole('/revoke'); expect(await runtime.tutorClassCount(people.tutorId)).toBe(0);
  await page.goto(`/admin/classes/${second.documentId}`);
  await expect(page.getByRole('region', { name: 'Tutors', exact: true })).toContainText('No Tutors assigned');
  await changeRole(''); expect(await runtime.tutorClassCount(people.tutorId)).toBe(0);
  expect((await read(second.documentId)).tutors).toHaveLength(0);
  for (const bearer of [runtime.credentials.student, runtime.credentials.tutor, runtime.credentials.csrm]) {
    const refused = { authorization: `Bearer ${bearer}` };
    expect((await request.get(`${base}/${first.documentId}/roster`, { headers: refused })).status()).toBe(403);
    expect((await request.put(`${base}/${first.documentId}/tutors`, { headers: refused, data: { data: { requestId: randomUUID(), expectedUpdatedAt: (await read(first.documentId)).updatedAt, tutorIds: [], reason: 'Refused caller' } } })).status()).toBe(403);
  }

  for (const ordinary of ['student', 'tutor', 'csrm'] as const) {
    await runtime.session(context, ordinary);
    await page.goto(`/admin/classes/${first.documentId}/roster`);
    await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Class roster', exact: true })).toHaveCount(0);
  }
  await runtime.session(context, actor);
  await page.goto('/admin/classes?q=unmatched-portal-class'); await expect(page.getByText('No classes match these filters.', { exact: true })).toBeVisible(); await inventoryGate(page, 'Empty class filters');
  for (const id of ['malformed', 'z'.repeat(24), fixture.foreignId]) for (const suffix of ['', '/edit', '/roster']) {
    const response = await page.goto(`/admin/classes/${id}${suffix}`); expect(response?.status()).toBe(404); await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
  }
  // The list streams under its (list) loading boundary, so an invalid filter renders the not-found page after a 200; detail routes above keep document 404s.
  await page.goto('/admin/classes?campusId=malformed'); await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Classes', exact: true })).toHaveCount(0);
  // Split exact grants: reads never imply writes, and roster does not require the Overview grant.
  await runtime.adminControl('readOnlyAdminClasses');
  await page.goto(`/admin/classes/${second.documentId}`);
  await expect(page.getByRole('heading', { name: second.className, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Assign Tutors', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Edit class', exact: true })).toHaveCount(0);
  expect((await request.put(`${base}/${second.documentId}/tutors`, { headers, data: { data: {} } })).status()).toBe(403);
  expect((await request.put(`${base}/${second.documentId}`, { headers, data: { data: {} } })).status()).toBe(403);
  for (const path of ['/admin/classes/new', `/admin/classes/${second.documentId}/edit`]) {
    await page.goto(path); await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
  }
  await runtime.adminControl('rosterOnlyAdminClasses');
  expect((await request.get(`${base}/${first.documentId}`, { headers })).status()).toBe(403);
  expect((await request.get(`${base}/${first.documentId}/roster`, { headers })).status()).toBe(200);
  await page.goto(`/admin/classes/${first.documentId}/roster`);
  await expect(page.getByRole('heading', { level: 1, name: 'Roster', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Overview', exact: true })).toHaveCount(0);
  await expect(page.getByText('1–25 of 26 learners', { exact: true })).toBeVisible();
  // Grant generation invalidation through the existing Document Service control, then direct URL/API refusal.
  await runtime.adminControl('restrictAdmin');
  expect((await request.get(base, { headers })).status()).toBe(403);
  for (const path of ['/admin/classes', '/admin/classes/new', `/admin/classes/${first.documentId}`, `/admin/classes/${first.documentId}/edit`, `/admin/classes/${first.documentId}/roster`]) {
    await page.goto(path); await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await expect(page.getByRole('form', { name: /class/i })).toHaveCount(0); await inventoryGate(page, 'Class route after grant removal');
  }
  expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
});
