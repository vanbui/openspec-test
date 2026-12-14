import { expect, test } from '@playwright/test';
import { captureStudentAction, replayStudentAction } from './student-actions';
import { announcementA, announcementB, closureState, homeworkA, homeworkB, materialA, onlineTestA, onlineTestState, ownSubmissionId, practiceSubjectA, releaseFixture, seed, signIn, state, useStudentFixture, writingState } from './student-fixtures';

useStudentFixture();
test.setTimeout(120_000);

test('one learning journey preserves writing and test receipts through class, practice, progress and content routes', async ({ page }) => {
  await signIn(page, 'student-one');
  await page.getByRole('link', { name: 'View all classes', exact: true }).click();
  // Home also names the class (its card and Up next), so wait for My classes before choosing it.
  await page.waitForURL(url => url.pathname === '/classes');
  await page.getByRole('main').getByRole('link', { name: seed.names[seed.classA], exact: true }).click();
  await expect(page.getByRole('region', { name: 'Modules', exact: true })).toContainText('Own lesson');
  await page.goto('/homework');
  await page.getByRole('link', { name: 'Open homework: First own homework', exact: true }).click();
  const editor = page.getByRole('region', { name: 'Writing editor', exact: true });
  await editor.getByLabel('Your writing', { exact: true }).fill('Journey writing survives route changes.');
  await editor.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(editor.getByRole('status')).toContainText('Saved');
  await page.goto(`/classes/${seed.classA}`); await page.goto(`/homework/${homeworkA}`);
  await expect(editor.getByLabel('Your writing', { exact: true })).toHaveValue('Journey writing survives route changes.');
  await editor.getByRole('button', { name: 'Submit writing', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('Journey writing survives route changes.');
  releaseFixture.state = 'released'; await page.reload();
  await expect(page.getByRole('region', { name: 'Writing feedback' })).toContainText(releaseFixture.feedback);
  await page.goto('/tests'); await page.getByRole('link', { name: 'Start test: Own assigned test', exact: true }).click();
  await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  const player = page.getByRole('region', { name: 'Online test player', exact: true });
  await player.getByRole('radio', { name: 'Two', exact: true }).check();
  await expect(player.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await player.getByRole('button', { name: 'Return to assigned tests', exact: true }).click();
  await page.getByRole('link', { name: 'Resume test: Own assigned test', exact: true }).click();
  await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  await expect(player.getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  await player.getByRole('button', { name: 'Submit test', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Submit this test?', exact: true }).getByRole('button', { name: 'Confirm submit', exact: true }).click();
  const result = page.getByRole('region', { name: 'Test result', exact: true }); await expect(result).toContainText('0 out of 1 (0%)');
  await expect(result.getByRole('heading', { name: 'Your answers', exact: true })).toBeVisible();
  const practice = page.getByRole('region', { name: 'Add missed questions', exact: true });
  await practice.getByRole('button', { name: 'Add missed questions', exact: true }).click();
  await expect(practice.getByRole('status')).toContainText('Your missed questions are ready to practise');
  await practice.getByRole('link', { name: 'Open practice', exact: true }).click();
  await page.goto(`/practice/${practiceSubjectA}`); await expect(page.getByRole('region', { name: 'Question prompt' })).toContainText('Unrendered question body');
  await page.goto('/progress'); await expect(page.locator('[role="region"][aria-label$=" test scores table"]').first().locator('table')).toContainText('75%');
  await page.goto(`/announcements/${announcementA}?classId=${seed.classA}`); await expect(page.getByRole('heading', { name: 'First class notice', exact: true })).toBeVisible();
  await page.goto(`/materials/${materialA}?classId=${seed.classA}`); await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
  await page.goto(`/homework/${homeworkA}`); await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('Journey writing survives route changes.');
  // Draft saves may be one or more (typed save, then the flush before submit); the submit is exactly one and last.
  const methods = writingState.writes.map(row => row.method);
  expect(methods.filter(method => method === 'POST')).toHaveLength(1); expect(methods.at(-1)).toBe('POST'); expect(methods.slice(0, -1).length).toBeGreaterThan(0); expect(methods.slice(0, -1).every(method => method === 'PUT')).toBe(true);
  expect(onlineTestState.attempts.size).toBe(1); expect(onlineTestState.practiceWrites).toHaveLength(1);
});

test('changing Students in the same context clears prior content and refuses captured writing and test actions', async ({ page, context }) => {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  const editor = page.getByRole('region', { name: 'Writing editor', exact: true });
  await editor.getByLabel('Your writing', { exact: true }).fill('First Student private journey text.');
  const writing = await captureStudentAction(page, () => editor.getByRole('button', { name: 'Save draft', exact: true }).click());
  await expect(editor.getByRole('status')).toContainText('Saved');
  await page.goto(`/tests/${onlineTestA}`);
  const start = await captureStudentAction(page, () => page.getByRole('button', { name: 'Start / Resume test', exact: true }).click());
  await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  await context.clearCookies(); await signIn(page, 'student-two');
  const boundary = state.requests.length, writes = writingState.writes.length, attempts = onlineTestState.writes.length;
  expect(await replayStudentAction(context, writing)).toContain('replaced');
  expect(await replayStudentAction(context, start)).toContain('refused');
  expect(writingState.writes).toHaveLength(writes); expect(onlineTestState.writes).toHaveLength(attempts);
  for (const [path, text] of [
    ['/homework', 'Second own homework'], [`/classes/${seed.classB}`, seed.names[seed.classB]],
    [`/announcements/${announcementB}?classId=${seed.classB}`, 'Second class notice'], ['/progress', '25%'], ['/profile', 'Profile'],
  ]) {
    await page.goto(path!); await expect(page.getByRole('main')).toContainText(text!);
    const html = await page.content();
    for (const secret of ['First Student private journey text.', 'First own homework', 'First class notice', 'Released server explanation', seed.names[seed.classA], 'Unrendered question body']) expect(html).not.toContain(secret);
  }
  await page.goto(`/homework/${homeworkA}`); await expect(page.getByRole('main')).toContainText("This page isn't available.");
  await page.goto(`/homework/${homeworkB}`); await expect(page.getByRole('heading', { name: 'Second own homework', exact: true })).toBeVisible();
  expect(state.requests.slice(boundary).every(row => row.actor === 'student-two')).toBe(true);
});

test('membership revoked between routes refuses a captured action and removes class content', async ({ page, context }) => {
  await signIn(page, 'student-one', `/tests/${onlineTestA}`);
  const action = await captureStudentAction(page, () => page.getByRole('button', { name: 'Start / Resume test', exact: true }).click());
  await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  await page.goto(`/announcements/${announcementA}?classId=${seed.classA}`); await expect(page.getByRole('article')).toBeVisible();
  closureState.revoked = true; const writes = onlineTestState.writes.length;
  expect(await replayStudentAction(context, action)).toContain('refused'); expect(onlineTestState.writes).toHaveLength(writes);
  for (const path of [`/tests/${onlineTestA}`, `/announcements/${announcementA}?classId=${seed.classA}`, `/materials/${materialA}?classId=${seed.classA}`]) {
    await page.goto(path); await expect(page.getByRole('heading', { name: /unavailable/i })).toBeVisible();
    for (const secret of ['First class notice', 'Private material page 1', 'Unrendered question body']) expect(await page.content()).not.toContain(secret);
  }
});
