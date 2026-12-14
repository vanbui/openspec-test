import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { inventoryGate } from './inventory-gate';
import { practiceState, practiceSubjectA, progressLevel, signIn, useStudentFixture } from './student-fixtures';

// Phase 16 plan 11 (STU-23, STU-25; R8): practise any enrolled subject and topic.
useStudentFixture();
const subject = `/practice/${practiceSubjectA}`;
const topic = 'n'.repeat(24), emptyTopic = 'o'.repeat(24);

test('/practice lists enrolled subjects from the classes read, with no write', async ({ page }) => {
  practiceState.scenario = 'no-subjects';
  await signIn(page, 'student-one', '/practice');
  // No question set exists, yet the enrolled subject is still a choice: practice never requires a test first.
  await expect(page.getByRole('main').getByRole('link', { name: 'Mathematics', exact: true })).toHaveAttribute('href', subject);
  await inventoryGate(page, 'practice subjects');
  expect(practiceState.selections).toEqual([]); expect(practiceState.writes).toEqual([]);
});

test('arrival and filter changes are read-only; only Start practice selects, then every selected question is shown', async ({ page }) => {
  await signIn(page, 'student-one', subject);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Mathematics', level: 1 })).toBeVisible();
  const select = main.getByLabel('Topic', { exact: true });
  await expect(select.locator('option')).toHaveText(['All topics', 'Adding fractions', 'Place value (No questions available for this topic)']);
  await select.selectOption(topic);
  await main.getByRole('button', { name: 'Show questions', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('knowledgePointId') === topic);
  await expect(page.getByRole('main')).toContainText('Adding fractions');
  expect(practiceState.selections).toEqual([]);
  await inventoryGate(page, 'practice topic chosen');
  await main.getByRole('button', { name: 'Start practice', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('review') === 'all');
  expect(practiceState.selections).toEqual([{ data: { subjectLevelId: 'l'.repeat(24), knowledgePointId: topic } }]);
  expect(new URL(page.url()).searchParams.get('levelId')).toBe(progressLevel);
  await expect(main.getByRole('heading', { name: 'All selected questions', exact: true })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Question 1 of 2', exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
});

test('a topic with no eligible questions shows C8b instead of Start practice', async ({ page }) => {
  await signIn(page, 'student-one', subject);
  await page.goto(`${subject}?knowledgePointId=${emptyTopic}`);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'No practice questions yet', exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Start practice', exact: true })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Choose another topic', exact: true })).toBeVisible();
  await inventoryGate(page, 'practice empty bank');
  expect(practiceState.selections).toEqual([]);
});

test('nothing due offers all selected questions; a foreign or unknown topic is the uniform boundary', async ({ page }) => {
  practiceState.scenario = 'nothing-due';
  await signIn(page, 'student-one', subject);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'No questions due for review', exact: true })).toBeVisible();
  await main.getByRole('link', { name: 'View all selected questions', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Question 1 of 2', exact: true })).toBeVisible();
  for (const query of [`knowledgePointId=${'x'.repeat(24)}`, `levelId=${'x'.repeat(24)}&knowledgePointId=${topic}`]) {
    await page.goto(`${subject}?${query}`);
    if (query.startsWith('levelId')) await expect(main.getByRole('heading', { name: 'Mathematics', level: 1 })).toBeVisible();
    else await expect(main).toContainText("This page isn't available.");
  }
  expect(practiceState.selections).toEqual([]);
});

test('an unavailable catalogue blocks choices and Start practice, while selected questions stay reachable', async ({ page }) => {
  practiceState.scenario = 'topics-failure';
  await signIn(page, 'student-one', subject);
  const main = page.getByRole('main');
  await expect(main).toContainText("We couldn't load topics. Please try again.");
  await expect(main.getByRole('link', { name: 'Retry topics', exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Start practice', exact: true })).toHaveCount(0);
  await expect(main.getByRole('heading', { name: 'Question 1 of 2', exact: true })).toBeVisible();
  await inventoryGate(page, 'practice topics unavailable');
});

test('a failed selection keeps the reader in place with a retry, and claims nothing', async ({ page }) => {
  practiceState.scenario = 'selection-failure';
  await signIn(page, 'student-one', subject);
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Start practice', exact: true }).click();
  await expect(main).toContainText("We couldn't start practice. Please try again.");
  expect(new URL(page.url()).searchParams.get('review')).toBeNull();
  await expect(main.getByRole('button', { name: 'Start practice', exact: true })).toBeEnabled();
});

test('changing topic over an unchecked answer asks first, with Keep practising focused', async ({ page }) => {
  await signIn(page, 'student-one', subject);
  const main = page.getByRole('main');
  await main.getByRole('radio', { name: '2', exact: true }).check();
  await main.getByLabel('Topic', { exact: true }).selectOption(topic);
  await main.getByRole('button', { name: 'Show questions', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Change topic?' });
  await expect(dialog.getByRole('button', { name: 'Keep practising', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Keep practising', exact: true }).click();
  await expect(main.getByRole('radio', { name: '2', exact: true })).toBeChecked();
  expect(new URL(page.url()).searchParams.get('knowledgePointId')).toBeNull();
  await main.getByRole('button', { name: 'Show questions', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Change topic?' }).getByRole('button', { name: 'Change topic', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('knowledgePointId') === topic);
  expect(practiceState.writes).toEqual([]);
});
