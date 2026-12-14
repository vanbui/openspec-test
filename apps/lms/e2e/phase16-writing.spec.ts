import { expect, test } from '@playwright/test';
import { inventoryGate } from './inventory-gate';
import { homeworkA, homeworkB, ownSubmissionId, signIn, state, useStudentFixture, writingState } from './student-fixtures';

// Phase 16 plan 09 (STU-20, STU-25; R5): one canonical writing page.
useStudentFixture();
const path = `/homework/${homeworkA}`;
const editor = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Writing editor', exact: true });

test('the canonical page shows status, prompt, the open rubric with its total and the resumed draft together', async ({ page }) => {
  await signIn(page, 'student-one', path);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'First own homework', level: 1 })).toBeVisible();
  await expect(main.getByText('Draft', { exact: true })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Write your answer', exact: true })).toHaveAttribute('href', '#write');
  await expect(page.getByRole('region', { name: 'Writing prompt content' })).toContainText('Explain your own reasoning.');
  const rubric = page.getByRole('region', { name: 'Marking rubric', exact: true });
  await expect(rubric).toContainText('Total: 5 marks');
  await expect(rubric).toContainText('5 points: Complete explanation');
  await expect(editor(page).getByLabel('Your writing', { exact: true })).toHaveValue('An acknowledged draft.');
  expect(writingState.writes).toEqual([]);
  await inventoryGate(page, 'homework canonical draft');
});

test('a first visit with no submission is an empty editor and creates nothing', async ({ page }) => {
  writingState.scenario = 'new-draft';
  await signIn(page, 'student-one', path);
  await expect(page.getByRole('main').getByText('Not started', { exact: true })).toBeVisible();
  await expect(editor(page).getByLabel('Your writing', { exact: true })).toHaveValue('');
  await page.reload();
  await expect(editor(page).getByLabel('Your writing', { exact: true })).toBeEnabled();
  expect(writingState.writes).toEqual([]);
});

test('one editor instance keeps unsaved text across 375 and 1440 widths', async ({ page }) => {
  writingState.scenario = 'save-slow';
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'student-one', path);
  const field = editor(page).getByLabel('Your writing', { exact: true });
  await expect(field).toBeEnabled();
  await field.evaluate(node => { (node as HTMLElement).dataset.instance = 'original'; });
  await field.fill('Text typed on a phone.');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(field).toHaveValue('Text typed on a phone.');
  expect(await field.evaluate(node => (node as HTMLElement).dataset.instance)).toBe('original');
  await expect(editor(page)).toHaveCount(1);
});

test('submitted writing is read-only in the same page, with the checking notice and no editor', async ({ page }) => {
  await signIn(page, 'student-one', path);
  const field = editor(page).getByLabel('Your writing', { exact: true });
  await expect(field).toHaveValue('An acknowledged draft.');
  await editor(page).getByRole('button', { name: 'Submit writing', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).click();
  // The acknowledged submit refreshes the page in place: the editor gives way to the read-only writing.
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('An acknowledged draft.');
  await page.reload();
  const main = page.getByRole('main');
  await expect(main.getByText('Submitted', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('An acknowledged draft.');
  await expect(page.getByRole('region', { name: 'Writing feedback' })).toContainText('Your Tutor is checking your writing.');
  await expect(editor(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Marking rubric', exact: true })).toBeVisible();
  await inventoryGate(page, 'homework canonical submitted');
});

test('an old submission link redirects to the canonical homework only after the server confirms ownership', async ({ page }) => {
  await signIn(page, 'student-one', path);
  await page.goto(`/submissions/${ownSubmissionId}`);
  await page.waitForURL(url => url.pathname === path);
  await expect(editor(page).getByLabel('Your writing', { exact: true })).toHaveValue('An acknowledged draft.');
  // A forged, foreign or unknown id never chooses a destination: the uniform boundary, with no homework content.
  for (const id of ['f'.repeat(24), 'not-an-id']) {
    const response = await page.goto(`/submissions/${id}?homeworkId=${homeworkB}`);
    expect(response?.status()).toBe(404);
    expect(new URL(page.url()).pathname).toBe(`/submissions/${id}`);
    await expect(page.getByRole('main')).toContainText("This page isn't available.");
    expect(await page.content()).not.toContain('Explain your own reasoning.');
  }
  expect(state.requests.every(row => row.method === 'GET')).toBe(true);
});

test('an unavailable prompt blocks writing with C5 and Retry homework', async ({ page }) => {
  writingState.scenario = 'no-prompt';
  await signIn(page, 'student-one', path);
  await expect(page.getByRole('main')).toContainText("Your writing task isn't available right now. Please try again.");
  await expect(page.getByRole('button', { name: 'Retry homework', exact: true })).toBeVisible();
  await expect(editor(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Write your answer', exact: true })).toHaveCount(0);
  await inventoryGate(page, 'homework prompt unavailable');
});
