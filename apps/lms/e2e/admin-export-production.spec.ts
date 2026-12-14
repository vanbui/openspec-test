import { expect, test, type Download, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { startRealBackend } from './real-backend';
import { csvRows, headers, unzipWorkbook, workbookRows, type AdminExports, type ExportKind } from './fixtures/admin-exports';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.setTimeout(900_000);
let runtime: Awaited<ReturnType<typeof startRealBackend>>, fixture: AdminExports;
// Booting the backend and bulk-inserting 20,001 export rows exceeds the default 30 s hook timeout.
test.beforeAll(async () => { test.setTimeout(900_000); runtime = await startRealBackend(); fixture = await runtime.prepareAdminExports(); });
test.afterEach(async () => { await runtime.exportControl({ mode: 'normal', release: true, failAppend: false, disabled: false }); });
test.afterAll(async () => { await runtime?.close(); });

async function selection(page: Page, classId: string, kind: ExportKind = 'roster', format = 'CSV') {
  await page.goto(`/admin/data/export?classId=${classId}`);
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue(classId);
  await page.getByRole('radio', { name: kind === 'roster' ? 'Roster' : kind === 'gradebook' ? 'Gradebook' : 'Results', exact: true }).check();
  if (kind === 'results') await page.getByLabel('Academic period', { exact: true }).selectOption(fixture.academicPeriodId);
  await page.getByRole('radio', { name: format, exact: true }).check();
}
async function bytes(download: Download) {
  expect(await download.failure()).toBeNull();
  const path = await download.path(); expect(path).not.toBeNull();
  return readFile(path!);
}
async function download(page: Page, format: string) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: `Download ${format}`, exact: true }).click();
  return event;
}
async function pending(page: Page) {
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('lms:pending-export')!) as { kind: ExportKind; input: { requestId: string; classId: string; format: string } });
}
const literal = (text: string) => /^[=+\-@]/.test(text) ? `'${text}` : text;
function expectedRows(kind: ExportKind): string[][] {
  const rows: Record<string, string>[] = [];
  for (const [i, studentId] of fixture.studentIds.entries()) {
    const base = { studentId, studentName: i === 0 ? '=First learner' : '@Second learner', classId: fixture.classId, className: 'Export operational class', academicPeriod: fixture.academicPeriod };
    if (kind === 'roster') rows.push({ ...base, yearLevel: '', campus: 'Export campus', enrolmentId: '', lifecycleStatus: '' });
    else for (const [j, workId] of fixture.workIds.entries()) {
      if (kind === 'results' && i !== j) continue;
      const released = i === 0 && j === 0;
      rows.push({ ...base, workId, workTitle: j === 0 ? '+Published writing' : '-Unreleased writing', workType: 'WRITING',
        dueAt: fixture.instant, submissionStatus: i === j ? 'SUBMITTED' : 'NOT_STARTED', attemptId: fixture.attemptIds[i]!, submittedAt: fixture.instant,
        releaseStatus: released ? 'Released' : 'Not released', score: released ? '7' : '', maxScore: '', publishedAt: released ? fixture.instant : '', feedback: released ? fixture.feedback : '' });
    }
  }
  const cmp = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
  rows.sort((a, b) => kind === 'results' ? cmp(a.submittedAt!, b.submittedAt!) || cmp(a.studentId!, b.studentId!) || cmp(a.workId!, b.workId!) || cmp(a.attemptId!, b.attemptId!)
    : cmp(a.studentName!, b.studentName!) || cmp(a.studentId!, b.studentId!) || (kind === 'gradebook' ? cmp(a.dueAt!, b.dueAt!) || cmp(a.workId!, b.workId!) : 0));
  return rows.map(row => headers[kind].map(key => literal(row[key] ?? '')));
}
function inspect(data: Buffer, kind: ExportKind, format: string, expected?: string[][]) {
  let rows: string[][];
  if (format === 'CSV') {
    expect(data.subarray(0, 3)).toEqual(Buffer.from([239, 187, 191]));
    const text = data.toString('utf8');
    expect(text.endsWith('\r\n')).toBe(true);
    if (expected) {
      const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
      const lines = [headers[kind].map(quote).join(','), ...expected.map(row => row.map((value, column) => headers[kind][column] === 'score' && value === '7' ? value : quote(value)).join(','))];
      expect(text).toBe(`\uFEFF${lines.join('\r\n')}\r\n`);
    }
    for (const sentinel of fixture.sentinels) expect(text).not.toContain(sentinel);
    rows = csvRows(text);
  } else {
    const parts = unzipWorkbook(data);
    // The installed writer emits no document properties; assert their absence explicitly.
    expect([...parts.keys()].filter(name => name.startsWith('docProps/'))).toEqual([]);
    expect(parts.get('xl/workbook.xml')).toContain(`name="${kind === 'roster' ? 'Roster' : kind === 'gradebook' ? 'Gradebook' : 'Results'}"`);
    expect([...parts.keys()].filter(name => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))).toHaveLength(1);
    for (const [name, xml] of parts) {
      expect(name).not.toMatch(/externalLinks/);
      expect(xml).not.toMatch(/<f(?:\s|\/?>)|TargetMode="External"|<hyperlink\b|state="(?:hidden|veryHidden)"/);
      for (const sentinel of fixture.sentinels) expect(xml).not.toContain(sentinel);
    }
    rows = workbookRows(parts, headers[kind].length);
    expect(rows.shift()![0]).toBe('All date/time values are UTC instants.');
    // Workbook instants are numeric UTC serials with an explicit UTC number format.
    // Per-cell checks use plain loops and one assertion: an expect per cell records ~200,000 test steps on 10,000-row files.
    const excelInstant = Date.parse(fixture.instant) / 86400000 + 25569;
    let serials = 0; const badSerials: string[] = [];
    for (const row of rows.slice(1)) for (const key of ['dueAt', 'submittedAt', 'publishedAt']) {
      const at = headers[kind].indexOf(key);
      if (at >= 0 && row[at]) {
        serials++;
        if (!(Math.abs(Number(row[at]) - excelInstant) < 5e-9)) badSerials.push(row[at]!);
        row[at] = fixture.instant;
      }
    }
    expect(badSerials).toEqual([]);
    if (serials) expect(parts.get('xl/styles.xml')).toContain('UTC');
  }
  expect(rows.shift()).toEqual(headers[kind]);
  const violations: string[] = [];
  for (const [index, row] of rows.entries()) {
    if (row.length !== headers[kind].length) violations.push(`row ${index}: ${row.length} cells`);
    for (const cell of row) if (/^[=+\-@]/.test(cell)) violations.push(`row ${index}: formula-leading ${JSON.stringify(cell)}`);
    for (const key of ['dueAt', 'submittedAt', 'publishedAt']) {
      const at = headers[kind].indexOf(key);
      if (at >= 0 && row[at] && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row[at]!)) violations.push(`row ${index}: ${key} ${row[at]}`);
    }
  }
  expect(violations.slice(0, 20)).toEqual([]);
  if (expected) expect(rows).toEqual(expected);
  return rows;
}

test('all six actual files preserve exact columns, ordering, UTC and released-only cells', async ({ page, context }, testInfo) => {
  await runtime.session(context, 'adminOne');
  const observations: unknown[] = [];
  const browser = await context.newCDPSession(page);
  for (const kind of ['roster', 'gradebook', 'results'] as const) for (const format of ['CSV', 'XLSX']) {
    await selection(page, fixture.classId, kind, format);
    const before = { backend: (await runtime.exportEvidence()).memory, browserHeap: await browser.send('Runtime.getHeapUsage') };
    const started = Date.now();
    const file = await download(page, format);
    const requestId = new RegExp(`^lms-${kind}-([a-f0-9-]+)\\.${format.toLowerCase()}$`).exec(file.suggestedFilename())?.[1];
    expect(requestId).toBeTruthy();
    const data = await bytes(file);
    inspect(data, kind, format, expectedRows(kind));
    observations.push({ kind, format, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), elapsedMs: Date.now() - started, before, after: { backend: (await runtime.exportEvidence()).memory, browserHeap: await browser.send('Runtime.getHeapUsage') } });
    const evidence = await runtime.exportEvidence(requestId);
    expect(evidence.events).toEqual([{ requestId, payload: { format: format.toLowerCase(), rowCount: expectedRows(kind).length } }]);
  }
  await browser.detach();
  await testInfo.attach('file-and-memory-observations', { body: JSON.stringify({ scope: 'Backend process snapshots and lifetime maximum RSS; browser heap snapshots only. No application-server or deployment-proxy memory measurement.', observations }, null, 2), contentType: 'application/json' });
});

test('zero, exactly 10000 and 10001 rows keep both file formats and narrowing guidance', async ({ page, context }, testInfo) => {
  await runtime.session(context, 'adminTwo');
  const observations: unknown[] = [];
  const files: string[] = []; page.on('download', file => files.push(file.suggestedFilename()));
  for (const kind of ['roster', 'gradebook', 'results'] as const) for (const format of ['CSV', 'XLSX']) {
    await selection(page, fixture.emptyClassId, kind, format);
    inspect(await bytes(await download(page, format)), kind, format, []);
    await selection(page, fixture.exactClassId, kind, format);
    const beforeMemory = (await runtime.exportEvidence()).memory;
    const started = Date.now(), data = await bytes(await download(page, format));
    const rows = inspect(data, kind, format);
    observations.push({ kind, format, rowCount: rows.length, bytes: data.length, elapsedMs: Date.now() - started, before: beforeMemory, after: (await runtime.exportEvidence()).memory });
    expect(rows).toHaveLength(10000);
    const ids = rows.map(row => row[0]!);
    expect(new Set(ids).size).toBe(10000);
    expect(rows.map(row => row[1])).toEqual(Array.from({ length: 10000 }, (_, i) => `Learner ${String(i).padStart(5, '0')}`));
    await selection(page, fixture.overClassId, kind, format);
    const before = files.length, events = (await runtime.exportEvidence()).events.length;
    await page.getByRole('button', { name: `Download ${format}`, exact: true }).click();
    await expect(page.getByText('This export has too many rows. Choose a smaller class or academic period and try again.', { exact: true })).toBeVisible();
    expect(files).toHaveLength(before);
    expect((await runtime.exportEvidence()).events).toHaveLength(events);
  }
  await testInfo.attach('boundary-memory-observations', { body: JSON.stringify({ scope: 'Backend snapshots and lifetime maximum RSS only; no bounded process-memory claim.', observations }, null, 2), contentType: 'application/json' });
});

test('delayed chunks, interrupted bytes, cancellation, lost response replay and audit failure', async ({ page, context }, testInfo) => {
  await runtime.session(context, 'adminOne');
  const files: Download[] = []; page.on('download', file => files.push(file));
  await selection(page, fixture.classId, 'results');
  await runtime.exportControl({ mode: 'delayed' });
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const first = await pending(page);
  await expect.poll(async () => (await runtime.exportEvidence(first.input.requestId)).transfers.find(t => t.requestId === first.input.requestId)?.chunks).toBe(1);
  expect(files).toHaveLength(0);
  expect((await runtime.exportEvidence(first.input.requestId)).events).toHaveLength(1);
  await expect(page.getByText('Preparing download…', { exact: true }).first()).toBeVisible();
  const complete = page.waitForEvent('download'); await runtime.exportControl({ release: true });
  inspect(await bytes(await complete), 'results', 'CSV', expectedRows('results'));
  const finished = (await runtime.exportEvidence(first.input.requestId)).transfers.find(t => t.requestId === first.input.requestId)!;
  expect(finished).toMatchObject({ auditedBeforeBytes: true, completed: true }); expect(finished.chunks).toBeGreaterThanOrEqual(3);

  await selection(page, fixture.classId, 'results');
  await runtime.exportControl({ mode: 'error' });
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const broken = await pending(page);
  await expect.poll(async () => (await runtime.exportEvidence()).transfers.find(t => t.requestId === broken.input.requestId)?.chunks).toBe(1);
  const beforeError = files.length; await runtime.exportControl({ release: true });
  await expect(page.getByRole('button', { name: 'Retry download', exact: true })).toBeVisible();
  expect(files).toHaveLength(beforeError);
  expect((await pending(page)).input).toEqual(broken.input);
  await runtime.exportControl({ mode: 'normal' });
  let retry = page.waitForEvent('download'); await page.getByRole('button', { name: 'Retry download', exact: true }).click(); await bytes(await retry);
  expect((await runtime.exportEvidence(broken.input.requestId)).events).toHaveLength(1);

  await selection(page, fixture.classId, 'results');
  await runtime.exportControl({ mode: 'delayed' });
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const cancelled = await pending(page);
  await expect.poll(async () => (await runtime.exportEvidence()).transfers.find(t => t.requestId === cancelled.input.requestId)?.chunks).toBe(1);
  const beforeCancel = files.length;
  await page.getByRole('button', { name: 'Cancel download', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry download', exact: true })).toBeVisible();
  await runtime.exportControl({ release: true });
  await expect.poll(async () => (await runtime.exportEvidence(cancelled.input.requestId)).transfers.find(t => t.requestId === cancelled.input.requestId)?.completed).toBe(true);
  await expect(page.getByRole('button', { name: 'Retry download', exact: true })).toBeVisible();
  expect(files).toHaveLength(beforeCancel); expect((await pending(page)).input).toEqual(cancelled.input);
  await runtime.exportControl({ mode: 'normal' });
  retry = page.waitForEvent('download'); await page.getByRole('button', { name: 'Retry download', exact: true }).click(); await bytes(await retry);
  expect((await runtime.exportEvidence(cancelled.input.requestId)).events).toHaveLength(1);

  await selection(page, fixture.classId, 'results');
  const bodies: string[] = []; let lostId = '';
  await page.route(/\/admin\/data\/export(?:\?.*)?$/, async route => {
    if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) { await route.continue(); return; }
    bodies.push(route.request().postData() ?? '');
    if (bodies.length > 1) { await route.continue(); return; }
    const response = await route.fetch(); expect(response.status()).toBe(200);
    lostId = (await pending(page)).input.requestId;
    expect((await runtime.exportEvidence(lostId)).events).toHaveLength(1);
    await route.abort('failed');
  });
  const beforeLost = files.length;
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry download', exact: true })).toBeVisible();
  expect(files).toHaveLength(beforeLost);
  expect((await pending(page)).input.requestId).toBe(lostId);
  retry = page.waitForEvent('download'); await page.getByRole('button', { name: 'Retry download', exact: true }).click(); inspect(await bytes(await retry), 'results', 'CSV', expectedRows('results'));
  expect(bodies).toHaveLength(2);
  const normalize = (body: string) => body.replace(/----WebKitFormBoundary[A-Za-z0-9]+/g, 'BOUNDARY');
  expect(normalize(bodies[1]!)).toBe(normalize(bodies[0]!));
  expect((await runtime.exportEvidence(lostId)).events).toHaveLength(1);
  await page.unroute(/\/admin\/data\/export(?:\?.*)?$/);

  await selection(page, fixture.classId);
  await runtime.exportControl({ failAppend: true });
  const beforeAudit = files.length;
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry download', exact: true })).toBeVisible();
  const failed = await pending(page), failure = await runtime.exportEvidence(failed.input.requestId);
  expect(files).toHaveLength(beforeAudit); expect(failure.events).toHaveLength(0);
  expect(failure.transfers.find(t => t.requestId === failed.input.requestId)).toMatchObject({ chunks: 0, bytes: 0 });
  await runtime.exportControl({ failAppend: false });
  retry = page.waitForEvent('download'); await page.getByRole('button', { name: 'Retry download', exact: true }).click(); inspect(await bytes(await retry), 'roster', 'CSV', expectedRows('roster'));
  expect((await runtime.exportEvidence(failed.input.requestId)).events).toHaveLength(1);
  const evidence = await runtime.exportEvidence();
  await testInfo.attach('transport-observations', { body: JSON.stringify({ scope: 'Bounded byte action; upstream chunks are validated server-side only. Source counters describe backend production, not disk saving. Browser cancellation discards the late action result and cannot cancel the upstream fetch.', upstreamCancellationObserved: evidence.transfers.find(t => t.requestId === cancelled.input.requestId)?.cancelled, evidence }, null, 2), contentType: 'application/json' });
});

test('disabled application, foreign class and revoked grant refuse through the page action', async ({ page, context }) => {
  await runtime.session(context, 'adminOne');
  const files: Download[] = []; page.on('download', file => files.push(file));
  await selection(page, fixture.classId);
  await runtime.exportControl({ disabled: true });
  let before = (await runtime.exportEvidence()).events.length;
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  await expect(page.getByText('Your account no longer has access to this export.', { exact: true })).toBeVisible();
  expect(files).toHaveLength(0); expect((await runtime.exportEvidence()).events).toHaveLength(before);
  await runtime.exportControl({ disabled: false });
  // Restore a pending selection as a browser would after an unknown outcome; the action must recheck it.
  for (const classId of [fixture.foreignClassId, fixture.nonOperationalClassId]) {
    const foreignRequest = { kind: 'roster', input: { requestId: randomUUID(), classId, format: 'CSV' } };
    await page.evaluate(request => sessionStorage.setItem('lms:pending-export', JSON.stringify(request)), foreignRequest);
    await page.reload();
    await page.getByRole('button', { name: 'Retry download', exact: true }).click();
    await expect(page.getByText('This class or academic period is no longer available. Review your selection.', { exact: true })).toBeVisible();
    expect(files).toHaveLength(0); expect((await runtime.exportEvidence(foreignRequest.input.requestId)).events).toHaveLength(0);
  }
  await selection(page, fixture.classId);
  await runtime.adminControl('restrictAdmin');
  before = (await runtime.exportEvidence()).events.length;
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  await expect(page.getByText('Your account no longer has access to this export.', { exact: true })).toBeVisible();
  expect(files).toHaveLength(0); expect((await runtime.exportEvidence()).events).toHaveLength(before);
});
