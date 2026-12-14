import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { realApi, realBackendEnabled, startRealBackend } from './real-backend';

/*
 * Phase 9 (QA-01, P9-01..P9-03): the v1.0 milestone journey on real Strapi, signed OIDC tokens and the deterministic
 * provider. One Student in Class A completes homework that a Tutor marks with AI assistance and publishes; the same
 * Student takes a test; and the same person, who holds the CSRM Requestor and LMS Student birthrights, cannot cross
 * applications. The release gate is asserted on Strapi's responses, not only on the page.
 */
test.skip(!realBackendEnabled, 'Requires LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1.');
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.beforeEach(async ({}, info) => { info.setTimeout(660_000); runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
test.setTimeout(660_000);

const WITHHELD = ['tutorFeedback', 'tutorCorrection', 'tutorRubric', 'finalScore', 'releasedAt'];
const ADVISORY_KEY = /"ai[A-Za-z]*"\s*:/;
/** R5 (16-09): the canonical page has no submission link, so the Student's own submission id comes from their homework read. */
async function ownSubmissionOf(request: APIRequestContext, homeworkId: string) {
  const response = await request.get(`${realApi}/api/v1/lms/writing_homeworks/${homeworkId}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
  expect(response.status()).toBe(200);
  const rows = (JSON.parse(await response.text()) as { data: { submissions?: { documentId: string }[] } }).data.submissions ?? [];
  expect(rows).toHaveLength(1);
  return rows[0]!.documentId;
}
async function studentSubmission(request: APIRequestContext, id: string) {
  const response = await request.get(`${realApi}/api/v1/lms/writing_submissions/${id}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).not.toMatch(ADVISORY_KEY);
  return { text, data: (JSON.parse(text) as { data: Record<string, unknown> }).data };
}

/** Below 1280px the marking workspace shows one of its Essay, Marking and AI tabs at a time (UIX-09). */
async function showMarkingTab(page: Page, name: 'Essay' | 'Marking' | 'AI') {
  if ((page.viewportSize()?.width ?? 1440) < 1280) await page.getByRole('tab', { name, exact: true }).click();
}

test("a Student's homework is marked with AI assistance, published and then visible", async ({ page, context, request }) => {
  const { homeworkId, homeworkTitle } = await runtime.prepareMilestoneHomework();
  const essay = 'My kite got stuck in a tree, so I asked my brother for help and we got it down together.';

  await runtime.session(context, 'student');
  await page.goto(`/homework/${homeworkId}`);
  const editor = page.getByRole('region', { name: 'Writing editor', exact: true });
  await editor.getByLabel('Your writing', { exact: true }).fill(essay);
  await editor.getByRole('button', { name: 'Submit writing', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).click();
  // The same canonical homework page turns read-only with the submitted text.
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText(essay);
  const submissionId = await ownSubmissionOf(request, homeworkId);

  await runtime.session(context, 'tutor');
  await page.goto('/marking');
  await expect(page.getByRole('link', { name: new RegExp(`Open marking for .*: ${homeworkTitle}`) }).first()).toBeVisible();
  await page.goto(`/marking/${submissionId}`);

  const before = await studentSubmission(request, submissionId);
  for (const field of WITHHELD) expect(before.text).not.toContain(`"${field}"`);

  const section = page.getByRole('region', { name: 'AI suggestions' });
  await showMarkingTab(page, 'AI');
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.', { timeout: 90_000 });
  const suggested = await section.getByRole('region', { name: 'Suggested feedback' }).locator('p').first().innerText();
  expect((await studentSubmission(request, submissionId)).text).not.toContain(suggested);
  // On phones each adoption moves to the Marking tab, so return to AI before the next one.
  for (const name of ['Adopt feedback into editor', 'Adopt rubric selections']) {
    await showMarkingTab(page, 'AI');
    await section.getByRole('button', { name }).click();
  }
  const feedback = `${suggested} Well done asking for help.`;
  await showMarkingTab(page, 'Marking');
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill(feedback);
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
  for (const field of WITHHELD) expect((await studentSubmission(request, submissionId)).text).not.toContain(`"${field}"`);
  await page.getByRole('button', { name: 'Review and publish' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish marking' }).click();
  await expect(page.getByRole('status').first()).toHaveText('Published');

  const released = await studentSubmission(request, submissionId);
  expect(released.data.tutorFeedback).toBe(feedback);
  expect(typeof released.data.finalScore).toBe('number');
  expect(released.data.releasedAt).toBeTruthy();
  await runtime.session(context, 'student');
  // An old submission link still lands on the canonical homework page.
  await page.goto(`/submissions/${submissionId}`);
  await page.waitForURL(url => url.pathname === `/homework/${homeworkId}`);
  await expect(page.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText(feedback);
  await expect(page.getByText(new RegExp(`^Score: ${released.data.finalScore} out of \\d+$`))).toBeVisible();
});

test('a Student takes a test and sees only the released result', async ({ page, context, request }) => {
  const { testId } = await runtime.prepareTestDetail();
  const url = `${realApi}/api/v1/lms/online_tests/${testId}`;
  const headers = { authorization: `Bearer ${runtime.credentials.student}` };
  const definition = await request.get(url, { headers });
  expect(definition.status()).toBe(200);
  for (const secret of ['"isCorrect"', '"correctOptionIndices"', 'Withheld definition explanation', '"score"']) expect(await definition.text()).not.toContain(secret);

  await runtime.session(context, 'student');
  await page.goto(`/tests/${testId}`);
  await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  const player = page.getByRole('region', { name: 'Online test player', exact: true });
  await player.getByRole('radio', { name: 'Two', exact: true }).check();
  await expect(player.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  for (const secret of ['"isCorrect"', 'Withheld definition explanation']) expect(await page.content()).not.toContain(secret);

  // Autosave survives a reload: the server holds the answer, not only the browser.
  await page.reload();
  await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  await expect(player.getByRole('radio', { name: 'Two', exact: true })).toBeChecked();

  await player.getByRole('button', { name: 'Submit test', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Submit this test?', exact: true }).getByRole('button', { name: 'Confirm submit', exact: true }).click();
  const result = page.getByRole('region', { name: 'Test result', exact: true });
  // Plan 16-10: one self-contained result page; the explanation is in the question's detail.
  await expect(result).toContainText('Submitted');
  await expect(result.getByRole('heading', { name: 'Your answers', exact: true })).toBeVisible();
  await expect(result).toContainText('Withheld definition explanation');
});

test('the dual-application person cannot cross applications', async ({ page, context, request }) => {
  // The same person holds the CSRM Requestor and LMS Student birthrights; only the token's application differs.
  const csrmOwn = await request.get(`${realApi}/api/v1/my_requests`, { headers: { authorization: `Bearer ${runtime.credentials.csrm}` } });
  expect(csrmOwn.status()).toBe(200);
  const lmsOnCsrm = await request.get(`${realApi}/api/v1/my_requests`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
  expect([401, 403]).toContain(lmsOnCsrm.status());
  expect(await lmsOnCsrm.text()).not.toMatch(/"data"\s*:\s*\[\s*\{/);

  const lmsOwn = await request.get(`${realApi}/api/v1/lms/writing_submissions/${runtime.submissionId}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
  expect(lmsOwn.status()).toBe(200);
  const csrmOnLms = await request.get(`${realApi}/api/v1/lms/writing_submissions/${runtime.submissionId}`, { headers: { authorization: `Bearer ${runtime.credentials.csrm}` } });
  expect([401, 403]).toContain(csrmOnLms.status());
  expect(await csrmOnLms.text()).not.toContain('Own journey writing.');

  // The LMS web app given the CSRM-audience token renders no private LMS content.
  await runtime.session(context, 'csrm');
  const response = await page.goto(`/submissions/${runtime.submissionId}`);
  expect(await response!.text()).not.toContain('Own journey writing.');
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toHaveCount(0);
});
