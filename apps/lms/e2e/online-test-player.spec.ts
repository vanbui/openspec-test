import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { coldTestId, onlineTestA, onlineTestB, onlineTestState, openNavigation, signIn, state, seed, useStudentFixture } from './student-fixtures';
useStudentFixture();
const path = `/tests/${onlineTestA}`;
const player = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Online test player', exact: true });
const start = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Start / Resume test', exact: true });
test('read-only intro and assigned list entry never start or render questions', async ({ page }) => {
  await signIn(page, 'student-one', '/tests');
  await expect(page.getByRole('heading', { name: 'Online tests', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start test: Own assigned test', exact: true })).toHaveAttribute('href', path);
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'To do', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Own assigned test', exact: true })).toBeVisible();
  await expect(page.getByText('Once you start, time continues even if you leave or reload this page.', { exact: true })).toBeVisible();
  expect(onlineTestState.writes).toEqual([]); expect(onlineTestState.attempts.size).toBe(0);
  const body = await page.content(); for (const value of ['Unrendered question body', 'Withheld test secret', '"isCorrect"', '"score"']) expect(body).not.toContain(value);
  expect(state.requests.filter(row => row.path.includes('online_tests')).every(row => row.method === 'GET')).toBe(true);
});
test('cold direct id beyond the first 100 rows reads directly with no catalogue scan or attempt', async ({ page }) => {
  onlineTestState.scenario = 'many';
  await signIn(page, 'student-one', `/tests/${coldTestId}`);
  await expect(page.getByRole('heading', { name: 'Cold assigned test', exact: true })).toBeVisible();
  const reads = state.requests.filter(row => row.path.includes('online_tests'));
  expect(reads.length).toBeGreaterThan(0); expect(reads.every(row => row.path === `/api/v1/lms/online_tests/${coldTestId}`)).toBe(true);
  expect(onlineTestState.writes).toEqual([]);
});
test('explicit start prevents duplicate clicks and resume acknowledges the same owned attempt', async ({ page }) => {
  await signIn(page, 'student-one', path); await expect(start(page)).toBeEnabled();
  onlineTestState.scenario = 'slow-start';
  await start(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole('status').filter({ hasText: 'Checking your test attempt…' })).toBeVisible();
  await expect(player(page)).toBeVisible();
  expect(onlineTestState.writes).toHaveLength(1); expect(onlineTestState.attempts.size).toBe(1);
  const prior = [...onlineTestState.attempts.values()][0]; onlineTestState.scenario = 'normal';
  await page.reload(); await expect(start(page)).toBeEnabled(); await start(page).click();
  await expect(player(page)).toBeVisible();
  expect([...onlineTestState.attempts.values()]).toEqual([prior]); expect(onlineTestState.writes).toEqual([{ data: {} }, { data: {} }]);
  await page.reload(); await expect(start(page)).toBeEnabled(); expect(onlineTestState.writes).toHaveLength(2);
  await start(page).click(); await expect(player(page)).toBeVisible(); expect(onlineTestState.attempts.size).toBe(1);
});
test('ambiguous start reconciles the same attempt only on explicit retry', async ({ page }) => {
  await signIn(page, 'student-one', path); onlineTestState.scenario = 'lost-start';
  await start(page).click(); await expect(page.getByRole('button', { name: 'Retry Start/Resume', exact: true })).toBeEnabled();
  expect(onlineTestState.attempts.size).toBe(1); const prior = [...onlineTestState.attempts.values()][0];
  onlineTestState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry Start/Resume', exact: true }).click();
  await expect(player(page)).toBeVisible();
  expect([...onlineTestState.attempts.values()]).toEqual([prior]); expect(onlineTestState.writes).toEqual([{ data: {} }, { data: {} }]);
});
test('submitted start reconciles to own result link without score or retake', async ({ page }) => {
  onlineTestState.scenario = 'submitted'; await signIn(page, 'student-one', path);
  expect(onlineTestState.writes).toEqual([]); await start(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Test submitted.' })).toBeVisible();
  await expect(start(page)).toHaveCount(0); await expect(page.getByRole('link', { name: 'View your result', exact: true })).toHaveAttribute('href', path + '/result');
  expect(onlineTestState.writes).toHaveLength(1); expect(onlineTestState.attempts.size).toBe(0); expect(await page.content()).not.toContain('"score"');
});
for (const actor of ['student-two', 'tutor'] as const) test(`${actor} cannot read or start a foreign test`, async ({ page }) => {
  // QA-06: a test outside the reader's classes is the uniform 404 page.
  await signIn(page, actor, path); await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
  await expect(start(page)).toHaveCount(0); expect(onlineTestState.writes).toEqual([]);
});
test('enrolled Tutor starts only the test in their separate Student class', async ({ page }) => {
  await signIn(page, 'tutor-student', `/tests/${onlineTestB}`); await expect(start(page)).toBeEnabled(); await start(page).click();
  await expect(player(page)).toBeVisible(); expect(onlineTestState.attempts.size).toBe(1);
});
test('revoked start removes metadata and cannot mutate', async ({ page }) => {
  await signIn(page, 'student-one', path); await expect(start(page)).toBeEnabled(); onlineTestState.scenario = 'refused'; await start(page).click();
  await expect(page.getByRole('region', { name: 'Test attempt' }).getByRole('alert')).toContainText('This test is not available to you');
  await expect(page.getByRole('heading', { name: 'Own assigned test', exact: true })).toHaveCount(0); expect(onlineTestState.writes).toEqual([]);
});
for (const scenario of ['malformed', 'incomplete', 'expired', 'missing', 'rate-limited', 'failure'] as const) test(`${scenario} read-only intro fails closed`, async ({ page }) => {
  onlineTestState.scenario = scenario; await signIn(page, 'student-one', path);
  await expect(page.getByRole('heading', { name: scenario === 'missing' ? 'Page unavailable' : 'Test unavailable', exact: true })).toBeVisible(); await expect(start(page)).toHaveCount(0);
  expect(onlineTestState.writes).toEqual([]); expect(await page.content()).not.toContain('Withheld test secret');
});
test('unknown start state is never acknowledged as in progress', async ({ page }) => {
  await signIn(page, 'student-one', path); onlineTestState.scenario = 'unknown-status'; await start(page).click();
  await expect(page.getByRole('region', { name: 'Test attempt' }).getByRole('alert')).toContainText('valid definition or attempt'); await expect(page.getByRole('button', { name: 'Resume test', exact: true })).toHaveCount(0);
});
test('empty assigned list and bounded pagination are acknowledged without a start', async ({ page }) => {
  onlineTestState.scenario = 'empty'; await signIn(page, 'student-one', '/tests'); await expect(page.getByRole('heading', { name: 'No tests yet', exact: true })).toBeVisible();
  onlineTestState.scenario = 'many'; await page.reload(); await expect(page.getByRole('link', { name: 'Next page', exact: true })).toHaveAttribute('href', '/tests?page=2');
  await page.getByRole('link', { name: 'Next page', exact: true }).click(); await expect(page.getByRole('link', { name: 'Previous page', exact: true })).toHaveAttribute('href', '/tests?page=1'); expect(onlineTestState.writes).toEqual([]);
});
test('test entry is keyboard accessible, in centre time and responsive from 375 to 1440', async ({ page }) => {
  await signIn(page, 'student-one', path); await expect(start(page)).toBeEnabled();
  await expect(page.getByText('30 Nov 2026, 8:00 pm', { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  for (const width of [375, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); }
  await start(page).focus(); await page.keyboard.press('Enter'); await expect(player(page)).toBeVisible();
});
test('malformed ids and hostile queries publish no test entry mutation', async ({ page }) => {
  await signIn(page, 'student-one', '/tests');
  for (const route of ['/tests/invalid', path + '?unknown=1', '/tests?page=1&page=2']) { await page.goto(route); await expect(page.getByRole('heading', { name: /^(Test|Page) unavailable$/ })).toBeVisible(); }
  expect(onlineTestState.writes).toEqual([]);
});

test('rate-limited start waits for recovery and only explicit retry creates an attempt', async ({ page }) => {
  await signIn(page, 'student-one', path); await expect(start(page)).toBeEnabled(); onlineTestState.scenario = 'rate-limited'; await start(page).click();
  const retry = page.getByRole('button', { name: 'Retry Start/Resume', exact: true });
  await expect(page.getByRole('region', { name: 'Test attempt' }).getByRole('alert')).toContainText('Please wait before trying again.'); await expect(retry).toBeDisabled(); expect(onlineTestState.attempts.size).toBe(0);
  onlineTestState.scenario = 'normal'; await expect(retry).toBeEnabled(); await retry.click();
  await expect(player(page)).toBeVisible(); expect(onlineTestState.attempts.size).toBe(1);
});

async function openPlayer(page: import('@playwright/test').Page) {
  await signIn(page, 'student-one', path); await expect(start(page)).toBeEnabled(); await start(page).click(); await expect(player(page)).toBeVisible();
}
test('selection save resume and clear use complete replacements with no pre-answer secrets', async ({ page }) => {
  const payloads: Promise<string>[] = [];
  page.on('response', response => { if (response.request().method() === 'POST' && response.headers()['content-type']?.includes('text/x-component')) payloads.push(response.text().catch(() => '')); });
  onlineTestState.scenario = 'multiple'; await openPlayer(page);
  await player(page).getByRole('radio', { name: 'One', exact: true }).check();
  await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  const saved = onlineTestState.writes.at(-1) as { data: { answers: { questionId: string; selectedOptionIndices: number[] }[] } };
  expect(saved.data.answers.map(answer => answer.selectedOptionIndices)).toEqual([[0], []]);
  await player(page).getByRole('button', { name: 'Next question', exact: true }).click();
  await player(page).getByRole('checkbox', { name: 'Three', exact: true }).check(); await player(page).getByRole('checkbox', { name: 'Four', exact: true }).check();
  await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.reload(); await expect(start(page)).toBeEnabled(); await start(page).click();
  await expect(player(page).getByRole('radio', { name: 'One', exact: true })).toBeChecked();
  await player(page).getByRole('button', { name: 'Clear answer', exact: true }).click();
  await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect((onlineTestState.writes.at(-1) as typeof saved).data.answers.map(answer => answer.selectedOptionIndices)).toEqual([[], [0, 1]]);
  expect(payloads.length).toBeGreaterThan(0);
  const payload = (await Promise.all(payloads)).join('\n') + await page.content(); for (const key of ['isCorrect', '"score"', 'correctOptionIndices', 'pointsAwarded', 'explanation', 'tutorFeedback', 'Bearer ', 'Withheld test secret']) expect(payload).not.toContain(key);
  await expect(player(page).getByRole('button', { name: 'Submit test', exact: true })).toBeEnabled();
});
test('autosave coalesces newer selection while the older request is pending', async ({ page }) => {
  await openPlayer(page); onlineTestState.scenario = 'slow-save';
  await player(page).getByRole('radio', { name: 'One', exact: true }).check(); await player(page).getByRole('button', { name: 'Save answers now', exact: true }).click();
  await expect(player(page).getByRole('status').filter({ hasText: 'Saving answers' })).toBeVisible();
  await player(page).getByRole('radio', { name: 'Two', exact: true }).check();
  await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await expect(player(page).getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  const bodies = onlineTestState.writes.slice(1) as { data: { answers: { selectedOptionIndices: number[] }[] } }[];
  expect(bodies.map(body => body.data.answers[0].selectedOptionIndices)).toEqual([[0], [1]]);
});
for (const scenario of ['lost-save', 'rate-limited', 'malformed-save', 'failure'] as const) test(`retry ${scenario} preserves local selections and only acknowledges a confirmed save`, async ({ page }) => {
  await openPlayer(page); onlineTestState.scenario = scenario;
  await player(page).getByRole('radio', { name: 'One', exact: true }).check();
  await expect(player(page).getByRole('status').filter({ hasText: 'Unsaved changes' })).toBeVisible();
  await expect(player(page).getByRole('alert')).toContainText('Your answers are still here');
  await expect(player(page).getByRole('radio', { name: 'One', exact: true })).toBeChecked();
  onlineTestState.scenario = 'normal'; const retry = player(page).getByRole('button', { name: 'Retry save', exact: true }); await expect(retry).toBeEnabled(); await retry.click();
  await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
});
for (const scenario of ['refused', 'expired', 'missing', 'save-conflict'] as const) test(`autosave ${scenario} freezes further writes and retains unsaved recovery`, async ({ page }) => {
  await openPlayer(page); onlineTestState.scenario = scenario;
  await player(page).getByRole('radio', { name: 'One', exact: true }).check();
  await expect(player(page).getByRole('alert')).toContainText('Your answers are still here');
  await expect(player(page).getByRole('radio')).toHaveCount(0);
  await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toHaveCount(0);
});
test('two tabs resume only server accepted snapshots with last accepted replacement behaviour', async ({ page, context }) => {
  await openPlayer(page); const other = await context.newPage(); await other.goto(path); await expect(start(other)).toBeEnabled(); await start(other).click(); await expect(player(other)).toBeVisible();
  await player(page).getByRole('radio', { name: 'One', exact: true }).check(); await expect(player(page).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await player(other).getByRole('radio', { name: 'Two', exact: true }).check(); await expect(player(other).getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.reload(); await expect(start(page)).toBeEnabled(); await start(page).click(); await expect(player(page).getByRole('radio', { name: 'Two', exact: true })).toBeChecked(); await other.close();
});
test('continuous timer warns once at a quarter of a ten-minute test and expiry submits only accepted answers as TIMER_EXPIRED', async ({ page }) => {
  await page.clock.install(); await openPlayer(page);
  const warning = player(page).getByRole('status').filter({ hasText: 'or less remaining' });
  await page.clock.fastForward(280_000); await expect(warning).toHaveCount(0);
  await page.clock.fastForward(150_000); await expect(warning).toHaveText('2 minutes 30 seconds or less remaining.');
  await page.clock.fastForward(100_000); await expect(warning).toHaveText('2 minutes 30 seconds or less remaining.'); await expect(player(page).getByRole('status').filter({ hasText: 'One minute' })).toHaveCount(0);
  await page.clock.fastForward(60_000);
  const result = page.getByRole('region', { name: 'Test result', exact: true });
  await expect(result).toContainText('0 out of 1 (0%)');
  expect(onlineTestState.writes).toEqual([{ data: {} }, { data: { submissionOrigin: 'TIMER_EXPIRED' } }]);
  // The stored origin is the server's; the result claims the timer only because the stored record says so.
  await expect(result).toContainText('Time ran out. Your answers were submitted.');
});
test('returned expired attempt freezes editing and submits without extending deadline', async ({ page }) => {
  onlineTestState.scenario = 'expired-attempt'; await signIn(page, 'student-one', path); await expect(start(page)).toBeEnabled(); await start(page).click();
  await expect(page.getByRole('region', { name: 'Test result', exact: true })).toBeVisible(); expect(onlineTestState.writes).toEqual([{ data: {} }, { data: { submissionOrigin: 'TIMER_EXPIRED' } }]);
});
test('expiry during pending save cancels newer snapshot and preserves the unsaved warning', async ({ page }) => {
  await page.clock.install(); await openPlayer(page); onlineTestState.scenario = 'slow-save';
  await player(page).getByRole('radio', { name: 'One', exact: true }).check(); await player(page).getByRole('button', { name: 'Save answers now', exact: true }).click();
  await expect(player(page).getByRole('status').filter({ hasText: 'Saving answers' })).toBeVisible(); await player(page).getByRole('radio', { name: 'Two', exact: true }).check();
  // Keep the reconciliation visible to assert expiry recovery before the final response.
  onlineTestState.scenario = 'unconfirmed-submit';
  await page.clock.fastForward(600_000);
  await expect(player(page).getByRole('alert').filter({ hasText: 'Time is up' })).toContainText('Some answers may not be saved');
  await expect(player(page).getByRole('alert').filter({ hasText: "We couldn't confirm your submission" })).toBeVisible();
  expect(onlineTestState.writes).toHaveLength(3);
  expect([...onlineTestState.attempts.values()][0].answers[0].selectedOptionIndices).toEqual([0]);
});
test('failed navigation flush keeps the player and selections available for retry', async ({ page }) => {
  await openPlayer(page); onlineTestState.scenario = 'failure'; await player(page).getByRole('radio', { name: 'One', exact: true }).check();
  await player(page).getByRole('button', { name: 'Return to assigned tests', exact: true }).click(); await expect(player(page).getByRole('alert').filter({ hasText: 'We couldn’t save before you left' })).toBeVisible();
  await expect(player(page).getByRole('radio', { name: 'One', exact: true })).toBeChecked(); expect(page.url()).toContain(path);
  onlineTestState.scenario = 'normal'; await player(page).getByRole('button', { name: 'Return to assigned tests', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Online tests', exact: true })).toBeVisible();
});
test('grouped navigation preserves passage context, focus and keyboard reflow with long content', async ({ page }) => {
  onlineTestState.scenario = 'long-test'; await openPlayer(page);
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width < 1024) {
      const trigger = player(page).getByRole('button', { name: 'Choose question', exact: true }); await trigger.focus(); await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Test questions', exact: true }); await expect(dialog).toBeVisible(); await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
      await expect(player(page).getByRole('heading', { name: 'Question 1 of 2', exact: true })).toBeFocused();
      await trigger.click(); await page.getByRole('dialog').getByRole('button', { name: 'Question 2 · Unanswered', exact: true }).click();
    } else await player(page).getByRole('navigation', { name: 'Test questions', exact: true }).getByRole('button', { name: 'Question 2 · Unanswered', exact: true }).click();
    await expect(player(page).getByRole('group', { name: 'Question passage', exact: true })).toContainText('Long passage content');
    await expect(player(page).getByRole('heading', { name: 'Question 2 of 2', exact: true })).toBeFocused(); await player(page).getByRole('button', { name: 'Previous question', exact: true }).click();
  }
  await page.emulateMedia({ forcedColors: 'none' }); expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test('class module link opens the direct read-only test introduction', async ({ page }) => {
  await signIn(page, 'student-one', `/classes/${seed.classA}`);
  const link = page.getByRole('region', { name: 'Modules', exact: true }).getByRole('link', { name: 'Start test: Open online test', exact: true });
  await expect(link).toHaveAttribute('href', path); await link.click(); await expect(start(page)).toBeEnabled(); expect(onlineTestState.writes).toEqual([]);
});
test('timer recomputes after background passage and reload without replenishing time', async ({ page }) => {
  await page.clock.install(); await openPlayer(page);
  const seconds = async () => {
    const text = await player(page).getByRole('timer').innerText();
    const parts = text.replace('Time left: ', '').split(':').map(Number); return parts[0] * 60 + parts[1];
  };
  const initial = await seconds(); await page.clock.fastForward(120_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(seconds).toBeLessThanOrEqual(initial - 119); const beforeReload = await seconds();
  // The device clock is simulated; move the server's record of the start by the same passage.
  for (const attempt of onlineTestState.attempts.values()) attempt.startedAt = new Date(Date.parse(attempt.startedAt) - 120_000).toISOString();
  await page.reload(); await expect(start(page)).toBeEnabled(); await start(page).click(); await expect(player(page)).toBeVisible();
  await expect.poll(seconds).toBeLessThanOrEqual(beforeReload);
});
