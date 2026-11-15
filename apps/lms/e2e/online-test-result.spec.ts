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
  await expect(result(page)).toContainText('Score: 0');
  expect(onlineTestState.writes).toEqual([{ data: {} }, { data: { answers: [{ questionId: 'q'.repeat(24), selectedOptionIndices: [1] }] } }, { data: {} }]);
  expect(onlineTestState.practiceWrites).toEqual([]);
  await result(page).getByRole('link', { name: 'Analysis', exact: true }).click();
  await expect(result(page).getByRole('table', { name: 'Question analysis', exact: true })).toBeVisible();
  await expect(result(page)).toContainText('Released server explanation'); await expect(result(page)).toContainText('Selected: Two');
  const practice = page.getByRole('region', { name: 'Add test to practice', exact: true });
  for (let i = 0; i < 2; i++) { await practice.getByRole('button', { name: 'Add questions to practice', exact: true }).click(); await expect(practice.getByRole('status')).toContainText('Questions added'); }
  expect(onlineTestState.practiceWrites).toEqual([{ data: { attemptId: 'a'.repeat(24) } }, { data: { attemptId: 'a'.repeat(24) } }]);
  expect(onlineTestState.materialized.size).toBe(1);
  await practice.getByRole('link', { name: 'Open practice', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Practice', exact: true })).toBeVisible();
});
test('failed manual flush keeps selections and permits a deliberate retry', async ({ page }) => {
  await open(page); onlineTestState.scenario = 'failure'; await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page);
  await expect(player(page).getByRole('alert').filter({ hasText: 'Could not save your latest answers' })).toBeVisible();
  await expect(player(page).getByRole('radio', { name: 'Two', exact: true })).toBeChecked(); expect([...onlineTestState.attempts.values()][0].attemptStatus).toBe('IN_PROGRESS');
  onlineTestState.scenario = 'normal'; await confirm(page); await expect(result(page)).toContainText('Score: 0');
});
for (const scenario of ['lost-submit', 'session-submit'] as const) test(`ambiguous ${scenario} is success only after own submitted result acknowledgment`, async ({ page }) => {
  await open(page); onlineTestState.scenario = scenario; await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page);
  await expect(result(page)).toContainText('Score: 0');
  expect(state.requests.some(row => row.path.endsWith('/result'))).toBe(true);
});
test('ambiguous unconfirmed submit retains the player and reconciles on retry without an inferred success', async ({ page }) => {
  await open(page); onlineTestState.scenario = 'unconfirmed-submit'; await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page);
  await expect(player(page).getByRole('alert').filter({ hasText: 'Submission is not confirmed' })).toBeVisible(); await expect(result(page)).toHaveCount(0);
  onlineTestState.scenario = 'normal'; await confirm(page); await expect(result(page)).toContainText('Score: 0');
});
test('untimed submit works and another tab reconciles the same submitted attempt', async ({ page, context }) => {
  onlineTestState.scenario = 'untimed'; await open(page); const other = await context.newPage(); await other.goto(path); await other.getByRole('button', { name: 'Start / Resume test', exact: true }).click(); await expect(player(other)).toBeVisible();
  await expect(player(page).getByRole('timer')).toHaveCount(0); await player(page).getByRole('radio', { name: 'Two', exact: true }).check(); await confirm(page); await expect(result(page)).toBeVisible();
  // No new answer writes from the stale tab: its explicit submission reads the owned result first.
  await player(other).getByRole('button', { name: 'Submit test', exact: true }).click(); await other.getByRole('alertdialog').getByRole('button', { name: 'Confirm submit', exact: true }).click(); await expect(result(other)).toContainText('Score: 0');
  expect(onlineTestState.writes.filter(body => JSON.stringify(body) === JSON.stringify({ data: {} }))).toHaveLength(3); await other.close();
});
test('submitted cold result and analysis use bounded reads, current navigation, safe content and responsive tables', async ({ page }) => {
  onlineTestState.scenario = 'submitted';
  for (const route of ['result', 'analysis']) {
    await signIn(page, 'student-one', `${path}/${route}`); await expect(result(page)).toContainText('Score: 0');
    expect(onlineTestState.writes).toEqual([]); expect(onlineTestState.practiceWrites).toEqual([]);
    const navigation = await openNavigation(page); await expect(navigation.getByRole('link', { name: 'Online tests', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
    // Dismiss the shell menu if the viewport uses it.
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const width of [320, 375, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  expect(state.requests.filter(row => row.path.includes('online_tests')).every(row => row.method === 'GET' && !row.path.includes('?'))).toBe(true);
});
for (const scenario of ['normal', 'malformed-result', 'refused', 'missing', 'failure'] as const) test(`result ${scenario} fails closed without grading or practice mutation`, async ({ page }) => {
  onlineTestState.scenario = scenario; await signIn(page, 'student-one', `${path}/analysis`);
  await expect(result(page).getByRole('heading', { name: 'Result unavailable', exact: true })).toBeVisible();
  expect(await page.content()).not.toContain('Released server explanation'); expect(onlineTestState.practiceWrites).toEqual([]);
});
test('partial result distinguishes missing score, marks and explanation from zero', async ({ page }) => {
  onlineTestState.scenario = 'partial-result'; await signIn(page, 'student-one', `${path}/analysis`);
  await expect(result(page)).toContainText('Score: Not provided'); await expect(result(page)).toContainText('Correctness: Not provided'); await expect(result(page)).toContainText('No explanation is available for this question.');
});
test('foreign submitted result cannot render own content or materialize', async ({ page }) => {
  onlineTestState.scenario = 'submitted'; await signIn(page, 'student-two', `${path}/result`); await expect(result(page)).toContainText('Result unavailable'); expect(onlineTestState.practiceWrites).toEqual([]);
});
test('result and analysis return safely after an ended session', async ({ page, context }) => {
  onlineTestState.scenario = 'submitted'; await signIn(page, 'student-one', `${path}/result`); await expect(result(page)).toBeVisible();
  for (const suffix of ['result', 'analysis']) {
    await context.clearCookies(); await page.goto(`${path}/${suffix}`); await expect(page).toHaveURL(new RegExp('/sign-in\\?'));
    await signIn(page, 'student-one', `${path}/${suffix}`); await expect(result(page)).toContainText('Score: 0');
  }
});
