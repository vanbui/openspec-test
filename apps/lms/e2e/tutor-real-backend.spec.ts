import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { realApi, startRealBackend } from './real-backend';

// Actual signed OIDC → real Strapi policies, scope, job runner and deterministic provider; no fixture stands in.
let runtime: Awaited<ReturnType<typeof startRealBackend>>;
test.beforeEach(async ({}, info) => { info.setTimeout(660_000); runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
test.setTimeout(660_000);

const ADVISORY_KEY = /"ai[A-Za-z]*"\s*:/;
async function studentRead(request: APIRequestContext, submissionId: string) {
  const response = await request.get(`${realApi}/api/v1/lms/writing_submissions/${submissionId}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
  expect(response.status()).toBe(200);
  const text = await response.text();
  // Never any advisory field for the Student, before or after release.
  expect(text).not.toMatch(ADVISORY_KEY);
  return { text, data: (JSON.parse(text) as { data: Record<string, unknown> }).data };
}

/** Below 1280px the marking workspace shows one of its Essay, Marking and AI tabs at a time (UIX-09). */
async function showMarkingTab(page: Page, name: 'Essay' | 'Marking' | 'AI') {
  if ((page.viewportSize()?.width ?? 1440) < 1280) await page.getByRole('tab', { name, exact: true }).click();
}

test('Tutor requests real suggestions, adopts them locally, saves, publishes and resets; the Student sees only released marking', async ({ page, context, request }) => {
  const { tutorSubmissionId: id, homeworkTitle } = await runtime.prepareTutorMarking();
  const feedbackUrl = `${realApi}/api/v1/lms/writing_submissions/${id}/ai_feedback_jobs`;
  // Refusals first, with zero job effects: foreign Tutor, the Student, a CSRM token and no credential.
  for (const [bearer, statuses] of [[runtime.credentials.foreignTutor, [403]], [runtime.credentials.student, [403]], [runtime.credentials.csrm, [403]], [null, [401]]] as const) {
    const response = await request.post(feedbackUrl, { headers: { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) }, data: { data: {} } });
    expect(statuses).toContain(response.status());
    expect(await response.text()).not.toMatch(/intent|payload|generation|lease/);
  }
  expect(await runtime.feedbackJobs(id)).toBe(0);
  const before = await studentRead(request, id);
  for (const field of ['tutorFeedback', 'tutorCorrection', 'tutorRubric', 'finalScore', 'releasedAt']) expect(before.text).not.toContain(`"${field}"`);

  await runtime.session(context, 'tutor');
  await page.goto('/marking');
  await expect(page.getByRole('link', { name: new RegExp(`Open marking for .*: ${homeworkTitle}`) }).first()).toBeVisible();
  await page.goto(`/marking/${id}`);
  const section = page.getByRole('region', { name: 'AI suggestions' });
  // On phones the workspace opens on the Marking tab; the AI region exists only once its tab is shown.
  await showMarkingTab(page, 'AI');
  await expect(section.getByRole('status')).toHaveText('No AI suggestions requested.');
  expect(await runtime.feedbackJobs(id)).toBe(0);
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.', { timeout: 90_000 });
  expect(await runtime.feedbackJobs(id)).toBe(1);
  // Completion never fills the editors by itself (on phones the editor sits in the hidden Marking tab).
  await expect(page.getByRole('textbox', { name: 'Feedback for Student', includeHidden: true })).toHaveValue('');
  const suggested = await section.getByRole('region', { name: 'Suggested feedback' }).locator('p').first().innerText();
  expect(suggested).toMatch(/Year 3 narrative/);
  // The Student still sees nothing advisory while suggestions exist.
  const pending = await studentRead(request, id);
  expect(pending.text).not.toContain(suggested);

  // On phones each adoption moves to the Marking tab, so return to AI before the next one.
  for (const name of ['Adopt feedback into editor', 'Adopt correction into editor', 'Adopt rubric selections']) {
    await showMarkingTab(page, 'AI');
    await section.getByRole('button', { name }).click();
  }
  await showMarkingTab(page, 'Marking');
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue(suggested);
  // STU-14: the rubric shows the score out of its maximum.
  await expect(page.getByText(/^Score: \d+ out of \d+$/)).toBeVisible();
  // Adoption is local: nothing is saved or released yet.
  expect((await studentRead(request, id)).text).not.toContain('"tutorFeedback"');
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
  expect((await studentRead(request, id)).text).not.toContain('"tutorFeedback"');

  await page.getByRole('button', { name: 'Review and publish' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish marking' }).click();
  await expect(page.getByRole('status').first()).toHaveText('Published');
  const released = await studentRead(request, id);
  expect(released.data.tutorFeedback).toBe(suggested);
  expect(released.data.releasedAt).toBeTruthy();
  // Publishing is idempotent to read; a repeated request after release is refused with no new job.
  const again = await request.post(feedbackUrl, { headers: { 'content-type': 'application/json', authorization: `Bearer ${runtime.credentials.tutor}` }, data: { data: {} } });
  expect(again.status()).toBe(409);
  expect(await runtime.feedbackJobs(id)).toBe(1);

  await page.getByRole('button', { name: 'Reset marking' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset marking' }).click();
  await expect(page.getByText('Marking reset. The essay remains submitted.')).toBeVisible();
  await showMarkingTab(page, 'AI');
  await expect(section.getByRole('status')).toHaveText('No AI suggestions requested.');
  const reset = await studentRead(request, id);
  for (const field of ['tutorFeedback', 'tutorCorrection', 'tutorRubric', 'finalScore', 'releasedAt']) expect(reset.text).not.toContain(`"${field}"`);
  expect(reset.text).not.toContain(suggested);
  const latest = await request.get(`${feedbackUrl}/latest`, { headers: { authorization: `Bearer ${runtime.credentials.tutor}` } });
  expect(await latest.json()).toEqual({ data: null });
  // The Student's own page carries no advisory or reviewed remnants after reset.
  await runtime.session(context, 'student');
  const own = await page.goto(`/submissions/${id}`);
  const html = await own!.text();
  for (const secret of [suggested, 'aiDraft', 'tutorFeedback']) expect(html).not.toContain(secret);
});

test('Tutor previews a class test and reads its insights read-only; entrance tests and foreign callers are refused', async ({ page, context, request }) => {
  const detail = await runtime.prepareTestDetail();
  await runtime.session(context, 'tutor');
  await page.goto(`/tests/${detail.testId}/preview`);
  await expect(page.getByRole('heading', { name: 'Test preview', exact: true })).toBeVisible();
  await expect(page.getByText('Read-only Tutor preview — no attempt or progress is recorded.')).toBeVisible();
  await expect(page.getByText('Cold definition question')).toBeVisible();
  // No Student controls, timer or attempt are created by a preview.
  await expect(page.getByRole('button', { name: /Start test|Submit test/ })).toHaveCount(0);
  await runtime.transition('assertNoTestAttempt');
  await page.goto(`/tests/${detail.testId}/insights`);
  // Phase 17: the insights page is titled with the test's name inside its Test insights region.
  await expect(page.getByRole('region', { name: 'Test insights', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Score statistics' })).toBeVisible();
  await runtime.transition('assertNoTestAttempt');
  // An entrance test is never previewable by a Tutor, and its answer key never appears.
  await page.goto(`/tests/${detail.entranceTestId}/preview`);
  // QA-06: a refused preview is the uniform 404 page.
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  expect(await page.content()).not.toContain('isCorrect');
  // The Student and a CSRM token cannot reach the Tutor aggregates.
  for (const bearer of [runtime.credentials.student, runtime.credentials.csrm]) {
    const response = await request.get(`${realApi}/api/v1/lms/online_tests/${detail.testId}/score_stats`, { headers: { authorization: `Bearer ${bearer}` } });
    expect([403, 404]).toContain(response.status());
  }
});
