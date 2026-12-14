import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';
// Tasks 1–2: real admitted session changes and whole-roll corrections. Retirement belongs to Task 3.
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.setTimeout(900_000);
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} reads dated Admin weeks at both campuses`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminTimetable();
  await runtime.session(context, actor);
  await page.goto('/admin/timetable?week=2099-01-05');
  await expect(page.getByRole('heading', { name: 'Admin timetable', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: /^Timetable first campus/ })).toBeVisible();
  await inventoryGate(page, 'Admin week with dated sessions');
  await page.getByRole('combobox', { name: 'Campus', exact: true }).selectOption(fixture.timetableCampusIds[1]!);
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.getByRole('cell', { name: /^Timetable first campus/ })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: /^Timetable second campus/ })).toBeVisible();
  await inventoryGate(page, 'Second-campus filtered week');
  await page.getByRole('link', { name: 'Next week', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`week=2099-01-12&campusId=${fixture.timetableCampusIds[1]}`));
  await page.goto('/admin/timetable?week=2099-02-02');
  await expect(page.getByText('No sessions this week.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Empty week retains navigation');
  for (const query of ['week=2099-01-06', 'week=bad', 'week=2099-01-05&classId=bad', `week=2099-01-05&classId=${'z'.repeat(24)}`]) {
    const response = await page.goto(`/admin/timetable?${query}`); expect(response?.status()).toBe(404);
  }
  for (const ordinary of ['student', 'tutor', 'csrm'] as const) {
    expect((await request.get(`${realApi}/api/v1/lms/admin/sessions?from=2099-01-05&to=2099-01-11`, { headers: { authorization: `Bearer ${runtime.credentials[ordinary]}` } })).status()).toBe(403);
    await runtime.session(context, ordinary); await page.goto('/admin/timetable?week=2099-01-05');
    await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await inventoryGate(page, 'Ordinary actor direct URL refusal');
  }
  expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
});

for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} confirms generation, move, cancellation and make-up through the real services`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminTimetable();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await runtime.session(context, actor);
  await page.goto(`/admin/timetable?week=2099-01-05&classId=${fixture.timetableClassIds[0]}`);
  await page.getByRole('button', { name: 'Generate sessions', exact: true }).click();
  let dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate(node => node.contains(document.activeElement))).toBe(true);
  await dialog.getByLabel('Class', { exact: true }).selectOption(fixture.timetableClassIds[0]!);
  await expect(dialog.getByText('Academic period: 2099 Term 7', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Preview dates', exact: true }).click();
  await expect(dialog.getByText('Proposed dates — checked again when created', { exact: true })).toBeVisible();
  await expect(dialog.getByText(/Already scheduled/)).toHaveCount(1);
  await dialog.getByLabel('Campus', { exact: true }).selectOption(fixture.timetableCampusIds[0]!);
  await dialog.getByLabel('Room', { exact: true }).fill('Journey room');
  await dialog.getByLabel('Reason', { exact: true }).fill('Check duplicate generation.');
  await inventoryGate(page, 'Generation confirmation with proposed dates');
  await dialog.getByRole('button', { name: 'Create sessions', exact: true }).click();
  await expect(dialog.getByText('0 sessions created. 2 already scheduled.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep timetable unchanged', exact: true }).click();
  await page.getByRole('button', { name: 'Generate sessions', exact: true }).click();
  dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Class', { exact: true }).selectOption(fixture.timetableClassIds[0]!);
  await expect(dialog.getByText('Academic period: 2099 Term 7', { exact: true })).toBeVisible();
  await dialog.getByLabel('Weekday', { exact: true }).fill('2');
  await dialog.getByLabel('Start time', { exact: true }).fill('14:00');
  await dialog.getByLabel('Campus', { exact: true }).selectOption(fixture.timetableCampusIds[0]!);
  await dialog.getByLabel('Room', { exact: true }).fill('Generation room');
  await dialog.getByLabel('Reason', { exact: true }).fill('Add dated Tuesday classes.');
  await dialog.getByRole('button', { name: 'Create sessions', exact: true }).click();
  await expect(dialog.getByText('2 sessions created. 0 already scheduled.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep timetable unchanged', exact: true }).click();
  const source = page.locator(`[id="session-${fixture.timetableSessionIds[0]}"]`);
  await source.getByRole('button', { name: 'Move session', exact: true }).click();
  dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Date', { exact: true }).fill('2099-01-06');
  await dialog.getByLabel('Start time', { exact: true }).fill('11:00');
  await dialog.getByLabel('End time', { exact: true }).fill('12:00');
  await dialog.getByLabel('Room', { exact: true }).fill('Moved room');
  await dialog.getByLabel('Change note', { exact: true }).fill('New class time.');
  await dialog.getByLabel('Reason', { exact: true }).fill('Resolve a timetable clash.');
  await inventoryGate(page, 'Move confirmation before and after');
  await dialog.getByRole('button', { name: 'Move session', exact: true }).click();
  await expect(dialog.getByText('Session moved.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep session time', exact: true }).click();
  await expect(source.getByText('New class time.', { exact: true })).toBeVisible();
  await source.getByRole('button', { name: 'Cancel session', exact: true }).click();
  dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Change note', { exact: true }).fill('Class cancelled.');
  await dialog.getByLabel('Reason', { exact: true }).fill('Tutor unavailable.');
  const listed = await request.get(`${realApi}/api/v1/lms/admin/sessions?from=2099-01-05&to=2099-01-11&classId=${fixture.timetableClassIds[0]}`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } });
  expect(listed.status()).toBe(200);
  const current = (await listed.json() as { data: { sessions: { documentId: string; updatedAt: string; startsAt: string; endsAt: string }[] } }).data.sessions.find(row => row.documentId === fixture.timetableSessionIds[0]);
  if (!current) throw new Error('Missing real session');
  const concurrent = await request.post(`${realApi}/api/v1/lms/admin/sessions/${current.documentId}/move`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` }, data: { data: {
    expectedUpdatedAt: current.updatedAt, requestId: crypto.randomUUID(), startsAt: current.startsAt, endsAt: current.endsAt,
    campusId: fixture.timetableCampusIds[0], room: 'Concurrent room', changeNote: 'Concurrent class note.', reason: 'Check stale review.',
  } } });
  expect(concurrent.status()).toBe(200);
  await dialog.getByRole('button', { name: 'Cancel session', exact: true }).click();
  await expect(dialog.getByText('This timetable changed while you were editing. Reload it and check the dates before trying again.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Stale confirmation preserves draft');
  await dialog.getByRole('button', { name: 'Reload timetable', exact: true }).click();
  await expect(dialog.getByLabel('Change note', { exact: true })).toBeEnabled();
  await expect(dialog.getByLabel('Change note', { exact: true })).toHaveValue('Class cancelled.');
  await expect(dialog.getByText(/Concurrent room/)).toBeVisible();
  await inventoryGate(page, 'Cancellation confirmation');
  // Lose the browser acknowledgement after Strapi has completed the real write.
  let acknowledgementLost = false;
  await page.route('**/admin/timetable?**', async route => {
    if (!acknowledgementLost && route.request().method() === 'POST' && route.request().headers()['next-action']) {
      acknowledgementLost = true; await route.fetch(); await route.abort('failed');
    } else await route.continue();
  });
  await dialog.getByRole('button', { name: 'Cancel session', exact: true }).click();
  await expect(dialog.getByText("We couldn't confirm whether the timetable was saved. Retry the same request.", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Change note', { exact: true })).toBeDisabled();
  await page.unroute('**/admin/timetable?**');
  await inventoryGate(page, 'Unknown cancellation keeps request and draft');
  await dialog.getByRole('button', { name: 'Retry same request', exact: true }).click();
  await expect(dialog.getByText('Session cancelled.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep session scheduled', exact: true }).click();
  await expect(source.getByRole('button', { name: 'Cancel session', exact: true })).toHaveCount(0);
  await source.getByRole('button', { name: 'Book make-up', exact: true }).click();
  dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Date', { exact: true }).fill('2099-01-07');
  await dialog.getByLabel('Start time', { exact: true }).fill('11:00');
  await dialog.getByLabel('End time', { exact: true }).fill('12:00');
  await dialog.getByLabel('Room', { exact: true }).fill('Make-up room');
  await dialog.getByLabel('Change note', { exact: true }).fill('Replacement class.');
  await dialog.getByLabel('Reason', { exact: true }).fill('Replace the cancelled class.');
  await inventoryGate(page, 'Make-up confirmation');
  await dialog.getByRole('button', { name: 'Book make-up', exact: true }).click();
  await expect(dialog.getByText('Make-up session booked.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep timetable unchanged', exact: true }).click();
  await expect(page.getByText('Replacement class.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Saved real-backend timetable changes');
});

for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} reviews whole-roll correction, stale reload and identical lost-acknowledgement retry`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminTimetable();
  const sessionId = fixture.timetableSessionIds[0]!;
  const path = `/admin/timetable/sessions/${sessionId}/roll`;
  const apiPath = `${realApi}/api/v1/lms/admin/sessions/${sessionId}/roll`;
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  await runtime.session(context, actor); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/admin/timetable?week=2099-01-05&classId=${fixture.timetableClassIds[0]}`);
  await page.locator(`[id="session-${sessionId}"]`).getByRole('link', { name: 'Correct roll', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Correct roll', exact: true })).toBeVisible();
  await expect(page.getByText('This roll has not been saved.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Admin roll page with long learner name, outside Tutor window');
  const read = await request.get(apiPath, { headers }); expect(read.status()).toBe(200);
  const original = (await read.json() as import('../src/lib/api/generated/schema').components['schemas']['LmsSessionRollResponse']).data;
  expect(original.updatedAt).toBeNull(); expect(original.rollOpen).toBe(false);
  await page.getByRole('button', { name: 'Mark everyone present', exact: true }).click();
  await page.getByLabel('Reason for correction', { exact: true }).fill('Correct a historical administrative omission.');
  await page.getByLabel(/Note for centre staff and Tutors/).fill('Operational note kept inside the roll.');
  await page.getByRole('button', { name: 'Review roll correction', exact: true }).click();
  let dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText('Before: Not marked. After: Present.', { exact: true })).toBeVisible();
  await page.keyboard.press('Tab'); expect(await dialog.evaluate(node => node.contains(document.activeElement))).toBe(true);
  await inventoryGate(page, 'Roll correction confirmation');
  // A genuinely concurrent correction invalidates the reviewed roll, not its session version.
  const concurrent = await request.put(apiPath, { headers, data: { data: { expectedUpdatedAt: null, requestId: crypto.randomUUID(), reason: 'Concurrent real-service correction.', entries: original.entries.map(entry => ({ studentId: entry.student.documentId, status: 'LATE', absenceReason: null, note: null })) } } });
  expect(concurrent.status()).toBe(200);
  await dialog.getByRole('button', { name: 'Save roll correction', exact: true }).click();
  await expect(dialog.getByText('Someone else changed this roll. Reload it and review your corrections.', { exact: true })).toBeVisible();
  await inventoryGate(page, 'Stale whole-roll draft retained');
  await dialog.getByRole('button', { name: 'Reload roll', exact: true }).click();
  await expect(page.getByLabel('Reason for correction', { exact: true })).toHaveValue('Correct a historical administrative omission.');
  await expect(page.getByLabel(/Note for centre staff and Tutors/)).toHaveValue('Operational note kept inside the roll.');
  await page.getByRole('button', { name: 'Review roll correction', exact: true }).click(); dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText('Before: Late. After: Present.', { exact: true })).toBeVisible();
  let lost = false;
  await page.route(`**${path}`, async route => {
    if (!lost && route.request().method() === 'POST' && route.request().headers()['next-action']) {
      lost = true; await route.fetch(); await route.abort('failed');
    } else await route.continue();
  });
  await dialog.getByRole('button', { name: 'Save roll correction', exact: true }).click();
  await expect(dialog.getByText("We couldn't confirm whether the roll was saved. Retry the same request.", { exact: true })).toBeVisible();
  await expect(page.getByLabel('Reason for correction', { exact: true })).toBeDisabled();
  await inventoryGate(page, 'Unknown correction keeps identical request');
  await page.unroute(`**${path}`);
  const afterLost = (await (await request.get(apiPath, { headers })).json() as import('../src/lib/api/generated/schema').components['schemas']['LmsSessionRollResponse']).data;
  await dialog.getByRole('button', { name: 'Retry same request', exact: true }).click();
  await expect(page.getByText('Roll correction saved.', { exact: true })).toBeVisible();
  const afterRetry = (await (await request.get(apiPath, { headers })).json() as import('../src/lib/api/generated/schema').components['schemas']['LmsSessionRollResponse']).data;
  expect(afterRetry.updatedAt).toBe(afterLost.updatedAt); expect(afterRetry.entries).toEqual(afterLost.entries);
  expect(afterRetry.entries[0]!.attendance?.note).toBe('Operational note kept inside the roll.');
  await inventoryGate(page, 'Server-confirmed whole-roll correction');
  // Server self refusal remains authoritative even when identity/reference reads are unavailable.
  const ownId = fixture.timetableAdminIds[actor === 'adminOne' ? 0 : 1]!;
  const own = await request.put(apiPath, { headers, data: { data: { requestId: crypto.randomUUID(), expectedUpdatedAt: afterRetry.updatedAt, reason: 'Self-refusal negative.', entries: [{ studentId: ownId, status: 'PRESENT' }] } } });
  expect(own.status()).toBe(409); expect(await own.text()).toContain('SELF_ADMINISTRATION_REFUSED');
  // Second campus has a real dated session with no members: read-only empty state.
  const second = await request.get(`${realApi}/api/v1/lms/admin/sessions?from=2099-01-05&to=2099-01-11&classId=${fixture.timetableClassIds[1]}`, { headers });
  const emptyId = (await second.json() as { data: { sessions: { documentId: string }[] } }).data.sessions[0]!.documentId;
  await page.goto(`/admin/timetable/sessions/${emptyId}/roll`);
  await expect(page.getByText("No learners are on this session's roster.", { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review roll correction', exact: true })).toHaveCount(0);
  await inventoryGate(page, 'Empty real session roll');
  const listed = await request.get(`${realApi}/api/v1/lms/admin/sessions?from=2099-01-05&to=2099-01-11&classId=${fixture.timetableClassIds[0]}`, { headers });
  const row = (await listed.json() as { data: { sessions: { documentId: string; updatedAt: string }[] } }).data.sessions.find(row => row.documentId === sessionId)!;
  const cancelled = await request.post(`${realApi}/api/v1/lms/admin/sessions/${sessionId}/cancel`, { headers, data: { data: { expectedUpdatedAt: row.updatedAt, requestId: crypto.randomUUID(), changeNote: 'Cancelled class.', reason: 'Verify read-only cancellation.' } } });
  expect(cancelled.status()).toBe(200); await page.goto(path);
  await expect(page.getByText("This session is cancelled. Its roll can't be corrected.", { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review roll correction', exact: true })).toHaveCount(0);
  await inventoryGate(page, 'Cancelled roll is read only');
  for (const id of ['bad', 'z'.repeat(24)]) expect((await page.goto(`/admin/timetable/sessions/${id}/roll`))?.status()).toBe(404);
  for (const ordinary of ['student', 'tutor', 'csrm'] as const) {
    expect((await request.get(apiPath, { headers: { authorization: `Bearer ${runtime.credentials[ordinary]}` } })).status()).toBe(403);
    await runtime.session(context, ordinary); await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await inventoryGate(page, 'Ordinary actor roll deep-link refused');
  }
});
