import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openNavigation, practiceState, practiceSubjectA, practiceSubjectB, signIn, state, useStudentFixture } from './student-fixtures';
useStudentFixture();
const path = `/practice/${practiceSubjectA}`;
async function open(page: import('@playwright/test').Page) {
  await signIn(page, 'student-one', path);
  await expect(page.getByRole('radio', { name: '2', exact: true })).toBeEnabled();
}
test('owned due question is a read-only ordered mathematical prompt with no prerelease answer', async ({ page }) => {
  await signIn(page, 'student-one', path);
  await expect(page.getByRole('heading', { name: 'Question 1 of 2 on this page' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Question prompt' })).toContainText('Find');
  await expect(page.locator('.katex')).toBeVisible();
  await expect(page.getByText('Correct', { exact: true })).toHaveCount(0);
  expect(practiceState.writes).toEqual([]);
  expect(state.requests.filter(request => request.path.includes('/practice/') || request.path.includes('/question_sets')).every(request => request.method === 'GET')).toBe(true);
  const html = await page.content();
  for (const field of ['isCorrect', 'correctOptionIndices', 'explanation']) expect(html).not.toContain(`"${field}"`);
});
test('record answer waits for acknowledgment, prevents double click and focuses Next', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: '2', exact: true }).check();
  practiceState.scenario = 'slow-answer';
  await page.getByRole('button', { name: 'Check answer', exact: true }).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole('status').filter({ hasText: 'Checking answer…' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next question' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: '2', exact: true })).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible();
  expect(practiceState.attempts.size).toBe(1);
  expect(practiceState.writes).toHaveLength(1);
  expect(practiceState.writes[0]).toMatchObject({ data: { itemId: '1'.padStart(24, 'u') } });
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByRole('heading', { name: 'Question 2 of 2 on this page' })).toBeFocused();
  practiceState.scenario = 'normal';
  await page.getByRole('radio', { name: '3', exact: true }).check();
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Incorrect$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByRole('heading', { name: 'Practice complete — 2 answers recorded.' })).toBeFocused();
  expect(practiceState.attempts.size).toBe(2);
});
test('retry after lost acknowledgment retains identical request and records once', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: '2', exact: true }).check();
  practiceState.scenario = 'lost-answer';
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry answer' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Question 1 of 2 on this page' })).toBeVisible();
  expect(practiceState.attempts.size).toBe(1);
  practiceState.scenario = 'normal';
  await page.getByRole('button', { name: 'Retry answer' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible();
  expect(practiceState.writes).toHaveLength(2);
  expect(practiceState.writes[1]).toEqual(practiceState.writes[0]);
  expect(practiceState.attempts.size).toBe(1);
});
test('rate limited retry cannot advance and waits for enabled recovery', async ({ page }) => {
  await open(page); await page.getByRole('radio', { name: '2', exact: true }).check();
  practiceState.scenario = 'rate-limited';
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry answer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next question' })).toHaveCount(0);
  practiceState.scenario = 'normal';
  await expect(page.getByRole('button', { name: 'Retry answer' })).toBeEnabled();
  await page.getByRole('button', { name: 'Retry answer' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible();
  expect(practiceState.writes[1]).toEqual(practiceState.writes[0]);
});
for (const actor of ['student-two', 'tutor'] as const) {
  test(`${actor} cannot reach a foreign subject`, async ({ page }) => {
    await signIn(page, actor, path);
    await expect(page.getByRole('heading', { name: 'Practice unavailable' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Question prompt' })).toHaveCount(0);
    expect(practiceState.writes).toEqual([]);
  });
}
test('enrolled Tutor practices in their separate Student class', async ({ page }) => {
  await signIn(page, 'tutor-student', `/practice/${practiceSubjectB}`);
  await expect(page.getByRole('radio', { name: '2', exact: true })).toBeEnabled();
  await page.getByRole('radio', { name: '2', exact: true }).check();
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible();
});
test('revoked membership refuses a direct action and clears the visible question', async ({ page }) => {
  await open(page); await page.getByRole('radio', { name: '2', exact: true }).check();
  practiceState.scenario = 'refused';
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'not available to you' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Question prompt' })).toHaveCount(0);
  expect(practiceState.attempts.size).toBe(0);
});
for (const scenario of ['empty', 'no-subjects', 'failure', 'malformed', 'media'] as const) {
  test(`${scenario} never becomes a false completion or leaks content`, async ({ page }) => {
    practiceState.scenario = scenario;
    await signIn(page, 'student-one', scenario === 'no-subjects' ? '/practice' : path);
    if (scenario === 'empty') await expect(page.getByText('No practice is due for this subject.', { exact: true })).toBeVisible();
    else if (scenario === 'no-subjects') await expect(page.getByText('Practice is not available yet.', { exact: true })).toBeVisible();
    else if (scenario === 'media') { await expect(page.getByRole('alert').filter({ hasText: 'Answering is blocked' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Check answer', exact: true })).toBeDisabled(); }
    else await expect(page.getByRole('heading', { name: 'Practice unavailable' })).toBeVisible();
    await expect(page.getByText(/Practice complete/)).toHaveCount(0);
    expect(await page.content()).not.toContain('private answer secret');
    expect(practiceState.writes).toEqual([]);
  });
}
test('keyboard multiple choices, accessible status and long mobile passage retain context', async ({ page }) => {
  practiceState.scenario = 'multiple';
  await signIn(page, 'student-one', path);
  const first = page.getByRole('checkbox', { name: '2', exact: true });
  await expect(first).toBeEnabled(); await first.focus(); await page.keyboard.press('Space');
  await page.keyboard.press('Tab'); await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: '3', exact: true })).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Incorrect$/ })).toBeVisible();
  practiceState.scenario = 'long'; await page.reload();
  await expect(page.getByRole('region', { name: 'Question passage' })).toContainText('Read the complete question carefully.');
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
test('malformed deep link and query never read a question', async ({ page }) => {
  for (const returnTo of ['/practice/invalid', `${path}?page=-1`]) {
    await signIn(page, 'student-one', path);
    await page.goto(returnTo);
    await expect(page.getByRole('heading', { name: 'Practice unavailable' })).toBeVisible();
  }
  expect(practiceState.writes).toEqual([]);
});

test('subject discovery and navigation require current Student membership', async ({ page }) => {
  await signIn(page, 'student-one', '/practice');
  const subject = page.getByRole('link', { name: 'Mathematics', exact: true });
  await expect(subject).toHaveAttribute('href', path);
  await expect(page.getByText('Year 5 Mathematics', { exact: true })).toBeVisible();
  await expect(page.locator(`a[href="/practice/${practiceSubjectB}"]`)).toHaveCount(0);
  await subject.click();
  await expect(page.getByRole('heading', { name: 'Question 1 of 2 on this page' })).toBeVisible();
  await expect((await openNavigation(page)).getByRole('link', { name: 'Practice', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  await signIn(page, 'tutor', '/practice');
  await expect(page.getByRole('heading', { name: 'Practice unavailable' })).toBeVisible();
  const tutorNavigation = await openNavigation(page);
  await expect(tutorNavigation.getByRole('link', { name: 'Dashboard', exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(tutorNavigation.getByRole('link', { name: 'Practice', exact: true })).toHaveCount(0);
});

test('private image question, passage and choice decode before answering', async ({ page }) => {
  practiceState.scenario = 'private-image'; await signIn(page, 'student-one', path);
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(3);
  await expect(page.getByRole('radio', { name: /^2/ })).toBeEnabled(); await page.getByRole('radio', { name: /^2/ }).check();
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible(); expect(practiceState.writes).toHaveLength(1);
});
test('private image failure leaves required practice unanswered until retry', async ({ page }) => {
  practiceState.scenario = 'private-image-failure'; await signIn(page, 'student-one', path);
  await expect(page.getByRole('button', { name: 'Check answer', exact: true })).toBeDisabled();
  await expect(page.getByRole('alert').filter({ hasText: 'This image could not be loaded.' }).first()).toBeVisible(); expect(practiceState.writes).toHaveLength(0);
  practiceState.scenario = 'private-image'; const retry = page.getByRole('button', { name: 'Retry image', exact: true });
  // Each retry can re-render its siblings, so always act on the first control still present.
  for (let remaining = await retry.count(); remaining > 0; remaining = await retry.count()) { await retry.first().click(); await expect(retry).toHaveCount(remaining - 1); }
  await expect(page.getByRole('radio', { name: /^2/ })).toBeEnabled();
});
