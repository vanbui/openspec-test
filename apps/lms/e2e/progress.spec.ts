import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openNavigation, practiceSubjectA, practiceSubjectB, progressLevel, progressState, signIn, state, useStudentFixture, writingState } from './student-fixtures';
useStudentFixture();
const progressRequests = () => state.requests.filter(request => request.path.startsWith('/api/v1/lms/progress/'));
// Plan 16-12: the tables sit behind Show test scores and All topic results, closed on phones but always in the DOM.
const trendTable = (page: Page) => page.locator('[role="region"][aria-label="Mathematics test scores table"]');
const masteryTable = (page: Page) => page.locator('[role="region"][aria-label="Topic results table"]');
test('own history defaults to unfiltered history, with exact scores, missing labels and accessible table equivalents', async ({ page }) => {
  await signIn(page, 'student-one', '/progress');
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();
  await expect(trendTable(page)).toContainText('75%'); await expect(trendTable(page)).toContainText('0%'); await expect(trendTable(page)).toContainText('No evidence');
  await expect(masteryTable(page)).toContainText('Adding fractions (MA5-F1)');
  await expect(masteryTable(page)).toContainText('75%'); await expect(masteryTable(page)).toContainText('No answer evidence yet');
  await expect(page.locator('p', { hasText: '3 correct out of 4' })).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Topics to practise', exact: true })).toContainText('0 right out of 2 answers');
  expect(progressRequests()).toHaveLength(3); expect(progressRequests().every(request => !request.path.includes('?') && request.method === 'GET' && request.bearer && !request.bridge && request.actor === 'student-one')).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'Progress', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
});
test('own history is isolated between people and never reads an arbitrary student filter', async ({ page }) => {
  await signIn(page, 'student-two', '/progress'); await expect(trendTable(page)).toContainText('25%'); await expect(trendTable(page)).not.toContainText('75%');
  await page.goto('/progress?studentId=student-one');
  await expect(page.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible(); await expect(page.locator('table')).toHaveCount(0);
  expect(progressRequests().every(request => !request.path.includes('studentId'))).toBe(true);
  expect(await page.content()).not.toContain('foreign aggregate secret');
});
test('applied and cleared filters explain server day boundaries and replace chart and table together', async ({ page }) => {
  await signIn(page, 'student-one', '/progress');
  await expect(page.getByRole('button', { name: 'Apply filters' })).toBeEnabled();
  await page.getByLabel('Subject', { exact: true }).selectOption(practiceSubjectA); await page.getByLabel('Level', { exact: true }).selectOption(progressLevel);
  await page.getByLabel('From', { exact: true }).fill('2026-11-01'); await page.getByLabel('To', { exact: true }).fill('2026-11-12'); await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/subjectId=/); await expect(trendTable(page)).toContainText('75%');
  await expect(page.getByText("Date filters use the server's whole days.", { exact: true })).toBeVisible();
  expect(progressRequests().filter(request => request.path.includes('?')).every(request => {
    const query = new URL(request.path, 'http://fixture.invalid').searchParams;
    return query.get('subjectId') === practiceSubjectA && query.get('levelId') === progressLevel && query.get('from') === '2026-11-01T00:00:00.000Z' && query.get('to') === '2026-11-12T23:59:59.999Z';
  })).toBe(true);
  await page.getByRole('link', { name: 'Clear filters', exact: true }).click(); await expect(page).toHaveURL('/progress'); await expect(trendTable(page)).toContainText('75%');
});
test('invalid date correction preserves labelled previous results without a request', async ({ page }) => {
  await signIn(page, 'student-one', '/progress'); await expect(page.getByRole('button', { name: 'Apply filters' })).toBeEnabled();
  const count = progressRequests().length;
  await page.getByLabel('From', { exact: true }).fill('2026-11-13'); await page.getByLabel('To', { exact: true }).fill('2026-11-12'); await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Choose an end date' })).toBeVisible(); await expect(page.getByLabel('Previous progress results')).toContainText('75%'); expect(progressRequests()).toHaveLength(count);
  await page.getByLabel('To', { exact: true }).fill('2026-11-14'); await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('Try a different choice.', { exact: true })).toBeVisible();
});
test('partial service failure keeps evidence and retries only the failed aggregate', async ({ page }) => {
  progressState.scenario = 'partial'; await signIn(page, 'student-one', '/progress');
  await expect(page.getByRole('button', { name: 'Retry score trend' })).toBeEnabled(); await expect(masteryTable(page)).toContainText('75%');
  const count = progressRequests().length; progressState.scenario = 'normal';
  await page.getByRole('button', { name: 'Retry score trend' }).click(); await expect(trendTable(page)).toContainText('75%');
  expect(progressRequests().slice(count).map(request => request.path)).toEqual(['/api/v1/lms/progress/score_trend']);
});
test('revoked membership refuses a retry and removes successful sibling sections', async ({ page }) => {
  progressState.scenario = 'partial'; await signIn(page, 'student-one', '/progress'); await expect(page.getByRole('button', { name: 'Retry score trend' })).toBeEnabled();
  progressState.scenario = 'refused'; await page.getByRole('button', { name: 'Retry score trend' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Your progress is not available.' })).toBeVisible(); await expect(page.locator('table')).toHaveCount(0);
});
for (const scenario of ['empty', 'malformed', 'refused', 'metadata-failure'] as const) {
  test(`${scenario} stays distinct from zero and never leaks a foreign aggregate`, async ({ page }) => {
    progressState.scenario = scenario; await signIn(page, 'student-one', '/progress');
    if (scenario === 'empty') { await expect(page.getByText('Answer a test or a practice question to see your progress.', { exact: true })).toBeVisible(); await expect(page.locator('table')).toHaveCount(0); await expect(page.getByText('No knowledge point evidence yet.', { exact: true })).toHaveCount(0); }
    else if (scenario === 'metadata-failure') { await expect(page.getByLabel('Subject', { exact: true })).toBeDisabled(); await expect(trendTable(page)).toContainText('75%'); }
    else { await expect(page.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible(); await expect(page.locator('table')).toHaveCount(0); }
    expect(await page.content()).not.toContain('foreign aggregate secret');
  });
}
for (const actor of ['tutor', 'no-enrolment'] as const) {
  test(`${actor} cannot read progress by deep link or navigation`, async ({ page }) => {
    await signIn(page, actor, '/progress/mastery'); await expect(page.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible();
    const nav = await openNavigation(page); await expect(nav.getByRole('link', { name: 'Home', exact: true }).filter({ visible: true })).toBeVisible(); await expect(nav.getByRole('link', { name: 'Progress', exact: true })).toHaveCount(0);
    expect(progressRequests()).toHaveLength(0);
  });
}
test('a Tutor enrolled as Student in a separate class sees their own evidence only', async ({ page }) => {
  await signIn(page, 'tutor-student', '/progress'); await expect(trendTable(page)).toContainText('25%');
  await page.goto(`/progress?subjectId=${practiceSubjectA}`); await expect(page.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible();
  await page.goto(`/progress?subjectId=${practiceSubjectB}`); await expect(trendTable(page)).toContainText('25%');
});
test('unavailable membership and unsupported filters refuse before aggregate reads', async ({ page }) => {
  writingState.scenario = 'membership-unavailable'; await signIn(page, 'student-one', '/progress'); await expect(page.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible(); expect(progressRequests()).toHaveLength(0);
  writingState.scenario = 'normal';
  for (const query of ['from=2026-02-30', 'from=2026-11-13&to=2026-11-12', 'subjectId=bad', 'from=2026-11-01&from=2026-11-02']) {
    await page.goto(`/progress?${query}`); await expect(page.getByRole('heading', { name: 'Progress unavailable' })).toBeVisible();
  }
  expect(progressRequests()).toHaveLength(0);
});
test('mastery deep link, keyboard filters, 320px reflow and 200 percent zoom retain full tables', async ({ page }) => {
  progressState.scenario = 'long'; await signIn(page, 'student-one', '/progress/mastery');
  await expect(masteryTable(page)).toContainText('75%'); await expect(trendTable(page)).toHaveCount(0);
  const nav = await openNavigation(page); await expect(nav.getByRole('link', { name: 'Progress', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  // Navigation may be in a modal sheet on the mobile project.
  const close = page.getByRole('button', { name: 'Close navigation', exact: true }); if (await close.isVisible()) await close.click();
  const apply = page.getByRole('button', { name: 'Apply filters' });
  await expect(apply).toBeEnabled(); await page.getByLabel('From', { exact: true }).fill('2026-11-01');
  await apply.focus(); await expect(apply).toBeFocused(); await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/from=2026-11-01/); await expect(masteryTable(page)).toContainText('75%');
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); await expect(masteryTable(page)).toContainText('No answer evidence yet');
  }
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); await expect(masteryTable(page)).toContainText('75%');
  await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  // After the resizes and zoom reset, let the page settle so axe sees its heading (BProton mobile flake, 2026-11-29).
  await expect(page.getByRole('heading', { level: 1, name: 'Knowledge point mastery' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
