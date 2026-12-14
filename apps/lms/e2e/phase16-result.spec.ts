import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { inventoryGate } from './inventory-gate';
import { onlineTestA, onlineTestState, practiceSubjectA, progressLevel, signIn, state, useStudentFixture } from './student-fixtures';

// Phase 16 plan 10 (STU-21, STU-23, STU-25; R6): one self-contained result, readable after the test closes.
useStudentFixture();
const path = `/tests/${onlineTestA}`;
const result = (page: Page) => page.getByRole('region', { name: 'Test result', exact: true });
const headers = (page: Page) => result(page).getByRole('heading', { level: 3 });
/** Any read of the player definition: the test itself, not its result. */
const definitionReads = () => state.requests.filter(row => row.path === `/api/v1/lms/online_tests/${onlineTestA}`);

test('a closed test result is complete without the player: points, percentage, timer origin, outcomes and topics', async ({ page }) => {
  onlineTestState.scenario = 'result-closed';
  await signIn(page, 'student-one', `${path}/result`);
  await expect(page.getByRole('heading', { level: 1, name: 'Test result: Closed own test' })).toBeVisible();
  const region = result(page);
  await expect(region).toContainText('Mathematics · Year 5');
  await expect(region.getByText('Submitted', { exact: true })).toBeVisible();
  // Stored points out of authored maxima, and the stored percentage, each on its own terms.
  await expect(region).toContainText('1.5 out of 5 (30%)');
  await expect(region).toContainText('Time ran out. Your answers were submitted.');
  await expect(headers(page)).toHaveText(['Question 1Right1.5 out of 1.5 points', 'Question 2Wrong0 out of 2.5 points', 'Question 3Unanswered0 out of 1 point']);
  await expect(region).toContainText('No explanation is available for this question.');
  await expect(region).toContainText('Your answer: No answer');
  // Distinct named topics from the wrong and unanswered answers; an unnamed topic is unavailable, never a raw code.
  const practise = region.getByRole('link', { name: /^Practise / });
  await expect(practise).toHaveCount(1);
  await expect(practise).toHaveText('Practise Adding fractions');
  await expect(practise).toHaveAttribute('href', `/practice/${practiceSubjectA}?levelId=${progressLevel}&knowledgePointId=${'n'.repeat(24)}`);
  await expect(region).toContainText('Topic details unavailable.');
  for (const raw of ['RAW-CODE', 'MA5-F1']) expect(await page.content(), raw).not.toContain(raw);
  await expect(region).not.toContainText('w'.repeat(24));
  // No Result/Analysis toggle, and no crumb into the closed player.
  await expect(page.getByRole('link', { name: 'Analysis', exact: true })).toHaveCount(0);
  await expect(page.locator(`a[href="${path}"]`)).toHaveCount(0);
  expect(definitionReads()).toEqual([]);
  expect(onlineTestState.writes).toEqual([]); expect(onlineTestState.practiceWrites).toEqual([]);
  await inventoryGate(page, 'result closed populated');
});

test('question details start closed on a phone and open on a tablet, with headers visible at both', async ({ page }) => {
  onlineTestState.scenario = 'result-closed';
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'student-one', `${path}/result`);
  const details = result(page).locator('details');
  await expect(details).toHaveCount(3);
  await expect(headers(page)).toHaveCount(3);
  for (const index of [0, 1, 2]) expect(await details.nth(index).evaluate(node => (node as HTMLDetailsElement).open)).toBe(false);
  await result(page).getByText('Question 2 details', { exact: true }).click();
  await expect(result(page)).toContainText('Correct answer: Four');
  // The opened disclosure, at a phone width, still meets WCAG 2.2 AA.
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 768, height: 900 }); await page.reload();
  for (const index of [0, 1, 2]) expect(await details.nth(index).evaluate(node => (node as HTMLDetailsElement).open)).toBe(true);
});

test('a result with no topic evidence says so and offers its subject, never a guessed topic', async ({ page }) => {
  onlineTestState.scenario = 'result-no-topics';
  await signIn(page, 'student-one', `${path}/result`);
  await expect(result(page)).toContainText('No topics to suggest from this test.');
  await expect(result(page).getByRole('link', { name: 'Choose a subject', exact: true })).toHaveAttribute('href', `/practice/${practiceSubjectA}?levelId=${progressLevel}`);
  await expect(result(page).getByRole('link', { name: /^Practise / })).toHaveCount(0);
  await inventoryGate(page, 'result no topics');
});

test('the optional repair adds missed questions only on an explicit, acknowledged request', async ({ page }) => {
  onlineTestState.scenario = 'result-closed';
  await signIn(page, 'student-one', `${path}/result`);
  const repair = page.getByRole('region', { name: 'Add missed questions', exact: true });
  await expect(repair).toContainText('Missed questions are added to your practice when you submit.');
  expect(onlineTestState.practiceWrites).toEqual([]);
  await repair.getByRole('button', { name: 'Add missed questions', exact: true }).click();
  await expect(repair.getByRole('status')).toContainText('Your missed questions are ready to practise');
  expect(onlineTestState.practiceWrites).toEqual([{ data: { attemptId: 'a'.repeat(24) } }]);
});

test('the old analysis link is an admitted redirect; a foreign reader gets the uniform 404 before anything streams', async ({ page }) => {
  onlineTestState.scenario = 'result-closed';
  await signIn(page, 'student-one', '/dashboard');
  await page.goto(`${path}/analysis`);
  await page.waitForURL(url => url.pathname === `${path}/result`);
  await expect(result(page)).toContainText('1.5 out of 5 (30%)');
  const own = await page.request.get(`${path}/analysis`, { maxRedirects: 0, headers: { accept: 'text/html' } });
  expect([303, 307, 308]).toContain(own.status());
  expect(new URL(own.headers().location!, 'http://localhost').pathname).toBe(`${path}/result`);
  expect(await own.text()).not.toContain('Closed own test');
  await page.context().clearCookies();
  await signIn(page, 'student-two', '/dashboard');
  const response = await page.goto(`${path}/analysis`);
  expect(response?.status()).toBe(404);
  expect(new URL(page.url()).pathname).toBe(`${path}/analysis`);
  await expect(page.getByRole('main')).toContainText("This page isn't available.");
  for (const secret of ['Closed own test', 'Adding fractions', 'Released server explanation']) expect(await page.content()).not.toContain(secret);
});
