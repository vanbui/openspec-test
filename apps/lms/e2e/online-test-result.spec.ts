import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { onlineTestA, onlineTestState, openNavigation, signIn, state, useStudentFixture } from './student-fixtures';
useStudentFixture();
const path = `/tests/${onlineTestA}`;
const player = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Online test player', exact: true });
const result = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Test result', exact: true });
async function open(page: import('@playwright/test').Page) {
  await signIn(page, 'student-one', path);
  await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  await expect(player(page)).toBeVisible();
}
async function confirm(page: import('@playwright/test').Page) {
  await player(page).getByRole('button', { name: 'Submit test', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Submit this test?', exact: true });
  await expect(dialog).toContainText('1 answered; 0 unanswered');
  await dialog.getByRole('button', { name: 'Confirm submit', exact: true }).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
}
test('dirty manual submit acknowledges latest save, blocks duplicate submits, opens own result and explicit repeat practice', async ({ page }) => {
  await open(page); onlineTestState.scenario = 'slow-save';
  await player(page).getByRole('radio', { name: 'Two', exact: true }).check();
  await confirm(page);
  await expect(result(page)).toContainText('0 out of 1 (0%)');
  expect(onlineTestState.writes).toEqual([{ data: {} }, { data: { answers: [{ questionId: 'q'.repeat(24), selectedOptionIndices: [1] }] } }, { data: { submissionOrigin: 'EXPLICIT' } }]);
  expect(onlineTestState.practiceWrites).toEqual([]);
  // Plan 16-10: one result page; no Result/Analysis toggle remains.
  await expect(result(page).getByRole('link', { name: 'Analysis', exact: true })).toHaveCount(0);
  await expect(result(page)).toContainText('Released server explanation'); await expect(result(page)).toContainText('Your answer: Two');
  const practice = page.getByRole('region', { name: 'Add missed questions', exact: true });
  for (let i = 0; i < 2; i++) { await practice.getByRole('button', { name: 'Add missed questions', exact: true }).click(); await expect(practice.getByRole('status')).toContainText('Your missed questions are ready to practise'); }
  expect(onlineTestState.practiceWrites).toEqual([{ data: { attemptId: 'a'.repeat(24) } }, { data: { attemptId: 'a'.repeat(24) } }]);
  expect(onlineTestState.materialized.size).toBe(1);
  await practice.getByRole('link', { name: 'Open practice', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Practice', exact: true })).toBeVisible();
});
test('failed manual flush keeps selections and permits a deliberate retry', async ({ page }) => {
  await open(page); onlineTestState.scenario = 'failure'; await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page);
  await expect(player(page).getByRole('alert').filter({ hasText: 'We couldn’t save your latest answers' })).toBeVisible();
  await expect(player(page).getByRole('radio', { name: 'Two', exact: true })).toBeChecked(); expect([...onlineTestState.attempts.values()][0].attemptStatus).toBe('IN_PROGRESS');
  onlineTestState.scenario = 'normal'; await confirm(page); await expect(result(page)).toContainText('0 out of 1 (0%)');
});
for (const scenario of ['lost-submit', 'session-submit'] as const) test(`ambiguous ${scenario} is success only after own submitted result acknowledgment`, async ({ page }) => {
  await open(page); onlineTestState.scenario = scenario; await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page);
  await expect(result(page)).toContainText('0 out of 1 (0%)');
  expect(state.requests.some(row => row.path.endsWith('/result'))).toBe(true);
});
test('ambiguous unconfirmed submit retains the player and reconciles on retry without an inferred success', async ({ page }) => {
  await open(page); onlineTestState.scenario = 'unconfirmed-submit'; await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page);
  await expect(player(page).getByRole('alert').filter({ hasText: "We couldn't confirm your submission. Try again to check it." })).toBeVisible(); await expect(result(page)).toHaveCount(0);
  // Retry submission checks the same attempt without a second confirmation and never starts another attempt.
  onlineTestState.scenario = 'normal'; await player(page).getByRole('button', { name: 'Retry submission', exact: true }).click(); await expect(result(page)).toContainText('0 out of 1 (0%)');
  expect(onlineTestState.writes.filter(body => JSON.stringify(body) === JSON.stringify({ data: {} }))).toHaveLength(1);
});
test('untimed submit works and another tab reconciles the same submitted attempt', async ({ page, context }) => {
  onlineTestState.scenario = 'untimed'; await open(page); const other = await context.newPage(); await other.goto(path); await other.getByRole('button', { name: 'Start / Resume test', exact: true }).click(); await expect(player(other)).toBeVisible();
  await expect(player(page).getByRole('timer')).toHaveCount(0); await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page); await expect(result(page)).toBeVisible();
  // No new answer writes from the stale tab: its explicit submission reads the owned result first.
  await player(other).getByRole('button', { name: 'Submit test', exact: true }).click(); await other.getByRole('alertdialog').getByRole('button', { name: 'Confirm submit', exact: true }).click(); await expect(result(other)).toContainText('0 out of 1 (0%)');
  expect(onlineTestState.writes.filter(body => JSON.stringify(body) === JSON.stringify({ data: {} }))).toHaveLength(2); expect(onlineTestState.writes.filter(body => JSON.stringify(body) === JSON.stringify({ data: { submissionOrigin: 'EXPLICIT' } }))).toHaveLength(1); await other.close();
});
test('submitted cold result and analysis use bounded reads, current navigation, safe content and responsive tables', async ({ page }) => {
  onlineTestState.scenario = 'submitted';
  for (const route of ['result', 'analysis']) {
    // /analysis is now an admitted redirect, so sign in first and then follow the old link.
    // Count only the result route's own reads, not the dashboard's.
    await signIn(page, 'student-one', '/dashboard'); state.requests.length = 0; await page.goto(`${path}/${route}`); await expect(result(page)).toContainText('0 out of 1 (0%)'); await expect(page).toHaveURL(new RegExp(`${path}/result$`));
    expect(onlineTestState.writes).toEqual([]); expect(onlineTestState.practiceWrites).toEqual([]);
    const navigation = await openNavigation(page); await expect(navigation.getByRole('link', { name: 'To do', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
    // Dismiss the shell menu if the viewport uses it.
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const width of [320, 375, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  // The result's own reads are bounded GETs: one test's result, never a list scan or the player definition.
  const own = state.requests.filter(row => row.path.startsWith(`/api/v1/lms/online_tests/${onlineTestA}`));
  expect(own.length).toBeGreaterThan(0); expect(own.every(row => row.method === 'GET' && row.path === `/api/v1/lms/online_tests/${onlineTestA}/result`)).toBe(true);
});
for (const scenario of ['normal', 'malformed-result', 'refused', 'missing', 'failure'] as const) test(`result ${scenario} fails closed without grading or practice mutation`, async ({ page }) => {
  onlineTestState.scenario = scenario; await signIn(page, 'student-one', '/dashboard'); await page.goto(`${path}/analysis`);
  // QA-06: no result of the reader's own (unsubmitted, refused or missing) is the uniform 404; an unreadable one is an outage.
  if (['normal', 'refused', 'missing'].includes(scenario)) await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  else await expect(result(page).getByRole('heading', { name: 'Result unavailable', exact: true })).toBeVisible();
  expect(await page.content()).not.toContain('Released server explanation'); expect(onlineTestState.practiceWrites).toEqual([]);
});
test('partial result distinguishes missing score, marks and explanation from zero', async ({ page }) => {
  onlineTestState.scenario = 'partial-result'; await signIn(page, 'student-one', `${path}/result`);
  await expect(result(page)).toContainText('Marks unavailable · Score unavailable'); await expect(result(page)).toContainText('Answer result unavailable'); await expect(result(page)).toContainText('No explanation is available for this question.');
});
test('foreign submitted result cannot render own content or materialize', async ({ page }) => {
  onlineTestState.scenario = 'submitted'; await signIn(page, 'student-two', `${path}/result`); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible(); expect(onlineTestState.practiceWrites).toEqual([]);
});
test('result and analysis return safely after an ended session', async ({ page, context }) => {
  onlineTestState.scenario = 'submitted'; await signIn(page, 'student-one', `${path}/result`); await expect(result(page)).toBeVisible();
  for (const suffix of ['result', 'analysis']) {
    await context.clearCookies(); await page.goto(`${path}/${suffix}`); await expect(page).toHaveURL(new RegExp('/sign-in\\?'));
    // After signing in again the old analysis link still lands on the one result.
    if (suffix === 'analysis') { await signIn(page, 'student-one', '/dashboard'); await page.goto(`${path}/analysis`); } else await signIn(page, 'student-one', `${path}/${suffix}`);
    await expect(page).toHaveURL(new RegExp(`${path}/result$`)); await expect(result(page)).toContainText('0 out of 1 (0%)');
  }
});
