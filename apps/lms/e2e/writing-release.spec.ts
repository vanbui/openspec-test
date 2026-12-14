import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ownSubmissionId, homeworkA, signIn, useStudentFixture, writingState } from './student-fixtures';
import { releaseFixture } from './student-fixtures';
useStudentFixture();
const path = `/homework/${homeworkA}`;
function submitted() {
  writingState.submissions['student-one'] = [{ documentId: ownSubmissionId, submissionText: 'Own submitted fixture writing.', submissionStatus: 'SUBMITTED', submittedAt: '2026-11-12T12:00:00Z', writingHomework: { documentId: homeworkA } }];
}
const secrets = () => [releaseFixture.feedback, releaseFixture.correction, releaseFixture.advisory];
async function absent(page: import('@playwright/test').Page) {
  const html = await page.content(); for (const value of [...secrets(), 'finalScore', 'tutorFeedback', 'tutorRubric']) expect(html).not.toContain(value);
  const rsc = await page.request.get(path, { headers: { RSC: '1' } }); expect(rsc.status()).toBe(200);
  for (const value of [...secrets(), 'finalScore', 'tutorFeedback', 'tutorRubric']) expect(await rsc.text()).not.toContain(value);
}
test('fixture-only unreleased SSR, RSC and DOM contain no marks', async ({ page }) => {
  submitted(); await signIn(page, 'student-one', path);
  await expect(page.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText('Feedback is not available yet.');
  await absent(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('fixture-only refresh publishes zero and plain reviewed text then removes reset marks', async ({ page }) => {
  submitted(); await signIn(page, 'student-one', path);
  releaseFixture.state = 'released'; await page.getByRole('button', { name: 'Refresh feedback' }).click();
  await expect(page.getByText('Score: 0 out of 5', { exact: true })).toBeVisible();
  await expect(page.getByText('0 out of 5 · Begin here', { exact: true })).toBeVisible();
  await expect(page.getByText(releaseFixture.feedback, { exact: true })).toBeVisible();
  await expect(page.getByText(releaseFixture.correction, { exact: true })).toBeVisible();
  expect(await page.content()).not.toContain(releaseFixture.advisory);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  releaseFixture.state = 'unreleased'; await page.getByRole('button', { name: 'Refresh feedback' }).click();
  await expect(page.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText('Feedback is not available yet.');
  await absent(page);
});
test('fixture-only released null is unavailable, with no invented denominator', async ({ page }) => {
  submitted(); releaseFixture.state = 'partial'; await signIn(page, 'student-one', path);
  await expect(page.getByText('Score unavailable', { exact: true })).toBeVisible();
  await expect(page.getByText('Your Tutor has not added a comment.', { exact: true })).toBeVisible();
  await expect(page.getByText('Score: 0', { exact: true })).toHaveCount(0);
});
for (const failure of ['malformed', 'refused'] as const) {
  test(`fixture-only ${failure} refresh discards previously released data`, async ({ page }) => {
    submitted(); releaseFixture.state = 'released'; await signIn(page, 'student-one', path);
    await expect(page.getByText('Score: 0 out of 5', { exact: true })).toBeVisible();
  await expect(page.getByText('0 out of 5 · Begin here', { exact: true })).toBeVisible();
    if (failure === 'malformed') releaseFixture.state = 'malformed'; else writingState.scenario = 'refused';
    await page.getByRole('button', { name: 'Refresh feedback' }).click();
    // QA-06: a refusal is the uniform 404; an unreadable response is an outage. Neither keeps earlier released data.
    await expect(page.getByText(failure === 'refused' ? "This page isn't available." : "We couldn't load your writing. Please try again.", { exact: true })).toBeVisible();
    await absent(page);
    expect(await page.content()).not.toContain('Own submitted fixture writing.');
  });
}
test('confirmed submit turns the same page read-only without creating or replaying mutations', async ({ page }) => {
  await signIn(page, 'student-one', path);
  await expect(page.getByRole('main').getByText('Draft', { exact: true })).toBeVisible();
  await page.getByLabel('Your writing', { exact: true }).fill('Confirmed once.');
  await page.getByRole('button', { name: 'Submit writing', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('Confirmed once.');
  await page.reload();
  await expect(page.getByRole('main').getByText('Submitted', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Writing editor', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText('Your Tutor is checking your writing.');
  expect(writingState.writes.map(value => value.method)).toEqual(['PUT', 'POST']);
  await page.getByRole('button', { name: 'Refresh feedback' }).click();
  expect(writingState.writes.map(value => value.method)).toEqual(['PUT', 'POST']);
});
