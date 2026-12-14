import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate, GATE_TAGS } from './inventory-gate';
import { realApi, startRealBackend } from './real-backend';
import { auditPageSchema } from '../src/features/admin/audit/schema';

let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.setTimeout(900_000);
test.beforeEach(async () => { runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
async function gate(page: Page, label: string) {
  await inventoryGate(page, label);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  try { await inventoryGate(page, `${label}, 200 percent text`); }
  finally { await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); }
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  expect((await new AxeBuilder({ page }).withTags(GATE_TAGS).analyze()).violations).toEqual([]);
}
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} filters immutable audit and expands safe historical changes`, async ({ page, context, request }) => {
  const fixture = await runtime.prepareAdminAudit();
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  const base = `${realApi}/api/v1/lms/admin`;
  const readAudit = async (query = '') => {
    const response = await request.get(`${base}/audit_events${query}`, { headers }); expect(response.status()).toBe(200);
    const text = await response.text(); expect(text).not.toMatch(/AUDIT_(SECRET|WORK|DIGEST)_SENTINEL|rawToken|submissionText|_request/);
    return auditPageSchema.parse(JSON.parse(text));
  };
  const before = await readAudit();
  await readAudit(); expect((await readAudit()).pagination.total).toBe(before.pagination.total);
  await runtime.session(context, actor);
  // UI21-02: staff reach Audit from the Admin navigation, not only by its address.
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const drawer = await menu.isVisible();
  if (drawer) await menu.click();
  const auditLink = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Audit', exact: true });
  await auditLink.click();
  await expect(page).toHaveURL('/admin/audit');
  await expect(page.getByRole('heading', { name: 'Audit', exact: true })).toBeVisible();
  if (!drawer) await expect(auditLink).toHaveAttribute('aria-current', 'page');
  await gate(page, 'Audit populated');
  const filters = page.getByRole('form', { name: 'Filter audit events' });
  await filters.getByLabel('Action', { exact: true }).selectOption('LEARNER_PROFILE_UPDATED');
  await filters.getByLabel('Learner', { exact: true }).selectOption(fixture.learnerId);
  await filters.getByRole('button', { name: 'Apply filters', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/action=LEARNER_PROFILE_UPDATED/);
  await expect(page.getByText('27 events · Page 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Strapi admin #17', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Archived audit class', { exact: true }).first()).toBeVisible();
  const changes = page.getByText('Show changes', { exact: true }).first(); await changes.focus(); await page.keyboard.press('Enter');
  await expect(page.getByText('Before: open', { exact: false }).first()).toBeVisible();
  await page.getByText('About this event', { exact: true }).first().click();
  await expect(page.getByText(`Correlation: ${fixture.correlationId}`, { exact: true }).first()).toBeVisible();
  await page.getByText('Read full reason', { exact: true }).first().click();
  expect(await page.locator('main').textContent()).not.toMatch(/AUDIT_(SECRET|WORK|DIGEST)_SENTINEL/);
  expect(await page.getByRole('button', { name: /edit|delete|download/i }).count()).toBe(0);
  await gate(page, 'Audit historical related events and expanded changes');
  await page.getByRole('link', { name: 'Next page', exact: true }).first().click();
  await expect(page.getByText('27 events · Page 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(2);
  await gate(page, 'Audit next page');
  await page.goBack(); await expect(filters.getByLabel('Action', { exact: true })).toHaveValue('LEARNER_PROFILE_UPDATED');
  await page.getByRole('link', { name: 'Clear audit filters', exact: true }).click();
  await expect(filters.getByLabel('Action', { exact: true })).toHaveValue('');
  await filters.getByLabel('Action', { exact: true }).selectOption('IMPORT_COMMITTED');
  await filters.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.getByText('No administrative events in this date range.', { exact: true })).toBeVisible();
  await gate(page, 'Audit empty');
  await page.goto('/admin/audit?from=2026-12-12&to=2026-12-01');
  await expect(page.getByText('Choose an end date on or after the start date.', { exact: true })).toBeVisible();
  await gate(page, 'Audit invalid date bounds');
  // A real subjectless transition supplies a trusted actor, reason, target snapshot and request correlation.
  const prepared = await runtime.prepareAdminEnrolments();
  const lead = await request.get(`${base}/enrolments/${prepared.rejectId}`, { headers }); expect(lead.status()).toBe(200);
  const current = (await lead.json()).data;
  const requestId = randomUUID();
  const rejection = await request.post(`${base}/enrolments/${prepared.rejectId}/reject`, { headers, data: { data: { expectedUpdatedAt: current.updatedAt, requestId, reason: 'Audit journey rejection reason.' } } });
  expect(rejection.status()).toBe(200);
  const rejected = await readAudit(`?action=ENROLMENT_REJECTED&targetId=${prepared.rejectId}`);
  expect(rejected.data).toHaveLength(1); expect(rejected.data[0]).toMatchObject({ student: null, correlationId: requestId, reason: 'Audit journey rejection reason.', actor: { documentId: actor === 'adminOne' ? fixture.adminOneId : fixture.adminTwoId } });
  await page.goto(`/admin/audit?action=ENROLMENT_REJECTED&targetId=${prepared.rejectId}`);
  await expect(page.getByText('Not applicable', { exact: true })).toBeVisible(); await gate(page, 'Audit trusted subjectless rejection');
  await runtime.auditAccess('audit-only'); await page.goto('/admin/audit');
  await expect(page.getByText('People choices are unavailable. Existing audit filters and events remain available.', { exact: true })).toBeVisible();
  await gate(page, 'Audit without People read');
  await runtime.auditAccess('restore'); await runtime.auditAccess('no-audit'); await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible(); await gate(page, 'Audit missing exact grant');
  await runtime.auditAccess('restore');
  await runtime.session(context, 'student'); await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible(); await gate(page, 'Student audit refusal');
});

// The action proof is separate from the historical pagination slice: no retirement can precede its host result.
for (const actor of ['adminOne', 'adminTwo'] as const) test(`${actor} proves real action audit, learner history, replay and rollback before retirement`, async ({ page, context, request }) => {
  const proof = await runtime.proveAdminAudit(actor);
  const headers = { authorization: `Bearer ${runtime.credentials[actor]}` };
  const base = `${realApi}/api/v1/lms/admin`;
  const read = async (path: string) => {
    const response = await request.get(`${base}${path}`, { headers });
    expect(response.status()).toBe(200);
    const text = await response.text();
    expect(text).not.toMatch(/AUDIT_(SECRET|WORK|DIGEST)_SENTINEL|rawToken|submissionText|_request|replayDigest|dedupeKey/);
    return auditPageSchema.parse(JSON.parse(text));
  };
  const auditPath = `/audit_events?actorId=${proof.actorId}&pageSize=100`;
  const audit = await read(auditPath);
  expect(audit.pagination.hasMore).toBe(false);
  const violations: string[] = [];
  for (const expected of proof.expected) {
    const matches = audit.data.filter(row => row.documentId === expected.documentId);
    if (matches.length !== 1) { violations.push(`${expected.action}: ${matches.length} audit rows`); continue; }
    const row = matches[0]!;
    const type = expected.targetType === 'person' ? 'event-log' : expected.targetType;
    const id = type === 'event-log' ? expected.documentId : expected.targetId;
    if (row.action !== expected.action || row.actor.documentId !== proof.actorId || row.actor.displayName !== proof.actorName
      || row.actor.role !== 'LMS Administrator' || row.correlationId !== expected.correlationId || row.reason !== expected.reason
      || row.target.type !== type || row.target.documentId !== id || row.target.label !== expected.targetLabel
      || (row.student?.documentId ?? null) !== expected.studentId) violations.push(`${expected.action}: trusted projection mismatch`);
  }
  expect(violations).toEqual([]);
  expect(audit.data.filter(row => [proof.refusedRequestId, proof.rolledBackRequestId].includes(row.correlationId ?? ''))).toEqual([]);
  expect((await read(auditPath)).pagination.total).toBe(audit.pagination.total);
  await runtime.session(context, actor);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Read cells in one browser evaluation; cell text includes disclosure children, so compare their contents explicitly.
  const portalRows = async () => {
    await page.getByRole('table').waitFor();
    await page.getByText('About this event', { exact: true }).evaluateAll(nodes => nodes.forEach(node => (node as HTMLElement).click()));
    await page.getByText('Read full reason', { exact: true }).evaluateAll(nodes => nodes.forEach(node => (node as HTMLElement).click()));
    return page.getByRole('table').locator('tbody tr').evaluateAll(rows => rows.map(row => ({
      reference: row.textContent?.match(/Reference: ([a-z0-9]{24})/)?.[1],
      cells: [...row.querySelectorAll('td')].map(cell => (cell as HTMLElement).innerText.replace(/\s+/g, ' ').trim()),
    })));
  };
  const checkPortal = (rows: Awaited<ReturnType<typeof portalRows>>, expected: typeof proof.expected, label: string) => {
    const failures: string[] = [];
    for (const event of expected) {
      const found = rows.filter(row => row.reference === event.documentId);
      if (found.length !== 1) { failures.push(`${label} ${event.action}: ${found.length} rows`); continue; }
      const cells = found[0]!.cells;
      const action = event.action.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
      if (cells[1] !== `${proof.actorName} LMS Administrator` || cells[2] !== action || cells[3] !== event.targetLabel
        || !(cells[6] ?? '').includes(event.reason ?? 'No reason recorded')
        || !(cells[7] ?? '').includes(`Correlation: ${event.correlationId}`)) failures.push(`${label} ${event.action}: displayed evidence mismatch`);
    }
    expect(failures).toEqual([]);
  };
  await page.goto(`/admin/audit?actorId=${proof.actorId}&pageSize=100`);
  checkPortal(await portalRows(), proof.expected, 'Audit');
  await gate(page, 'All action families, trusted actors, subjectless targets and import correlation');
  // Each learner history is a closed subject projection, including subjectless enrolment evidence after provisioning.
  for (const [learnerId, name] of [[proof.learnerId, proof.learnerName], [proof.secondId, proof.secondName], [proof.approvedId, proof.approvedName]]) {
    const path = `/people/${learnerId}/history?pageSize=100`;
    const history = await read(path);
    const expected = proof.expected.filter(row => row.studentId === learnerId);
    const historyFailures: string[] = [];
    for (const event of expected) if (history.data.filter(row => row.documentId === event.documentId).length !== 1) historyFailures.push(`${event.action}: missing or repeated`);
    for (const row of history.data) if (row.student && row.student.documentId !== learnerId) historyFailures.push(`${row.action}: foreign learner`);
    for (const event of proof.expected.filter(row => row.studentId !== learnerId)) if (history.data.some(row => row.documentId === event.documentId)) historyFailures.push(`${event.action}: unrelated event`);
    if (learnerId === proof.learnerId) {
      const historical = history.data.filter(row => proof.eventIds.includes(row.documentId));
      if (historical.length !== 27 || new Set(historical.map(row => row.documentId)).size !== 27) historyFailures.push('Historical evidence missing or duplicated');
      if (!historical.some(row => row.actor.displayName === 'Strapi admin #17') || !historical.some(row => row.actor.displayName === 'System')
        || historical.some(row => row.target.label !== 'Archived audit class')) historyFailures.push('Historical actor or archived target changed');
    }
    expect(historyFailures).toEqual([]);
    const opened = async () => (await read(`${path}&eventType=LEARNER_RECORD_OPENED`)).data.filter(row => row.actor.documentId === proof.actorId).map(row => row.documentId).sort();
    const firstOpen = await opened(); await read(path); expect(await opened()).toEqual(firstOpen);
    // The profile/history resources each get their own event; a history refresh must retain the original reference.
    expect(firstOpen.length).toBeGreaterThan(0);
    await page.goto(`/admin/people/${learnerId}/history?pageSize=100`);
    await expect(page.getByRole('heading', { level: 1, name: `History for ${name}`, exact: true })).toBeVisible();
    const displayed = await portalRows();
    checkPortal(displayed, expected, 'History');
    if (learnerId === proof.learnerId) expect(proof.eventIds.filter(id => displayed.filter(row => row.reference === id).length !== 1)).toEqual([]);
    await gate(page, `History plus audit at ${learnerId === proof.secondId ? 'second' : 'first'} campus`);
  }
  // Page renders and audit reads themselves add nothing, including when People choices are unavailable.
  await runtime.auditAccess('audit-only');
  try {
    const before = await read('/audit_events?pageSize=100');
    await page.goto(`/admin/audit?actorId=${proof.actorId}&pageSize=100`);
    await expect(page.getByText('People choices are unavailable. Existing audit filters and events remain available.', { exact: true })).toBeVisible();
    checkPortal(await portalRows(), proof.expected, 'Audit-only');
    await gate(page, 'Audit-only grant with actual action evidence');
    expect((await request.get(`${base}/people/${proof.secondId}/history`, { headers })).status()).toBe(403);
    await page.goto(`/admin/people/${proof.secondId}/history`);
    await expect(page.getByText('You don’t have access to this page. Ask the centre to check your access.', { exact: true })).toBeVisible();
    await gate(page, 'Audit-only cannot read learner history');
    expect((await read('/audit_events?pageSize=100')).pagination.total).toBe(before.pagination.total);
  } finally { await runtime.auditAccess('restore'); }
  await runtime.auditAccess('no-audit');
  try {
    expect((await request.get(`${base}/audit_events`, { headers })).status()).toBe(403);
    expect((await request.get(`${base}/people/${proof.secondId}/history`, { headers })).status()).toBe(200);
    await page.goto('/admin/audit');
    await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
    await gate(page, 'People grant cannot read audit');
  } finally { await runtime.auditAccess('restore'); }
  await runtime.auditAccess('no-audit-people');
  try {
    for (const suffix of ['/audit_events', `/people/${proof.secondId}/history`]) expect((await request.get(`${base}${suffix}`, { headers })).status()).toBe(403);
    for (const path of ['/admin/audit', `/admin/people/${proof.secondId}/history`]) {
      await page.goto(path);
      if (path === '/admin/audit') await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
      else await expect(page.getByText('You don’t have access to this page. Ask the centre to check your access.', { exact: true })).toBeVisible();
      await expect(page.getByText(proof.secondName, { exact: true })).toHaveCount(0);
      await gate(page, 'No audit or People grant');
    }
  } finally { await runtime.auditAccess('restore'); }
});
