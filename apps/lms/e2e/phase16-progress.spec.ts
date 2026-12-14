import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { inventoryGate } from './inventory-gate';
import { practiceSubjectA, progressLevel, progressState, signIn, useStudentFixture } from './student-fixtures';

// Phase 16 plan 12 (STU-22, STU-23, STU-25; R7): named topic evidence first, then one named test trend per subject.
useStudentFixture();
const topics = (page: Page) => page.getByRole('region', { name: 'Topics', exact: true });
const group = (page: Page, name: string) => topics(page).getByRole('region', { name, exact: true });

test('Topics leads the page with observed, named evidence and scoped practice links', async ({ page }) => {
  progressState.scenario = 'ranked';
  await signIn(page, 'student-one', '/progress');
  // Summary first: the Topics section precedes the filters in reading order.
  const order = await page.evaluate(() => {
    const heading = [...document.querySelectorAll('h2')].find(node => node.textContent === 'Topics');
    const form = document.querySelector('form[method="get"]');
    return !!heading && !!form && !!(heading.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  const weakest = group(page, 'Topics to practise').getByRole('listitem');
  await expect(weakest).toHaveCount(3);
  await expect(weakest.nth(0)).toContainText('Place value'); await expect(weakest.nth(0)).toContainText('0 right out of 4 answers');
  await expect(weakest.nth(1)).toContainText('Topic details unavailable'); await expect(weakest.nth(1)).toContainText('0 right out of 2 answers');
  await expect(weakest.nth(2)).toContainText('Rounding'); await expect(weakest.nth(2)).toContainText('Based on 1 answer.');
  await expect(weakest.nth(1).getByRole('link')).toHaveCount(0);
  const strongest = group(page, 'Your strongest topics').getByRole('listitem');
  await expect(strongest).toHaveCount(3);
  await expect(strongest.nth(0)).toContainText('Adding fractions'); await expect(strongest.nth(0)).toContainText('5 right out of 5 answers');
  // Unobserved topics never appear in either list, and no code or id is used as a name.
  await expect(topics(page)).not.toContainText('Main idea');
  for (const raw of ['MA5-F1', 'MA5-N2', 'RAW']) await expect(group(page, 'Topics to practise')).not.toContainText(raw);
  // Unfiltered: the link carries the subject only; the practice page asks for the level when it is ambiguous.
  await expect(group(page, 'Topics to practise').getByRole('link', { name: 'Practise Place value', exact: true })).toHaveAttribute('href', `/practice/${practiceSubjectA}?knowledgePointId=${'o'.repeat(24)}`);
  await inventoryGate(page, 'progress ranked topics');
});

test('a verified level filter carries into the practice links', async ({ page }) => {
  progressState.scenario = 'ranked';
  await signIn(page, 'student-one', '/progress');
  await page.getByLabel('Level', { exact: true }).selectOption(progressLevel); await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/levelId=/);
  await expect(group(page, 'Topics to practise').getByRole('link', { name: 'Practise Place value', exact: true })).toHaveAttribute('href', `/practice/${practiceSubjectA}?levelId=${progressLevel}&knowledgePointId=${'o'.repeat(24)}`);
});

test('each subject has its own named test trend, with gaps, one-point guidance and a disclosed table', async ({ page }) => {
  progressState.scenario = 'ranked';
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'student-one', '/progress');
  const scores = page.getByRole('region', { name: 'Test scores', exact: true });
  await expect(scores.getByRole('heading', { level: 3 })).toHaveText(['English', 'Mathematics']);
  await expect(scores.getByRole('img', { name: 'Mathematics test scores, 0 to 100 percent' })).toHaveAccessibleDescription(/Show test scores lists every test and score/);
  await expect(scores.getByText('Complete another test to see a trend.')).toHaveCount(1);
  // Closed below 768px, but the table stays in the DOM and opens from its named trigger.
  const disclosure = scores.locator('details').filter({ hasText: 'Mathematics test scores in the order' });
  expect(await disclosure.evaluate(node => (node as HTMLDetailsElement).open)).toBe(false);
  await disclosure.locator('summary').press('Enter');
  await expect.poll(() => disclosure.evaluate(node => (node as HTMLDetailsElement).open)).toBe(true);
  const table = page.getByRole('region', { name: 'Mathematics test scores table', exact: true }).getByRole('table');
  await expect(table.getByRole('rowheader')).toHaveText(['Same-time quiz A', 'Same-time quiz B', 'Unscored check']);
  await expect(table).toContainText('No evidence'); await expect(table).toContainText('Unavailable');
  await expect(table.getByRole('columnheader')).toHaveText(['Test', 'Submitted', 'Score (%)', 'Maximum marks']);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 768, height: 900 }); await page.reload();
  for (const node of await scores.locator('details').all()) expect(await node.evaluate(element => (element as HTMLDetailsElement).open)).toBe(true);
  await expect(page.locator('details').filter({ hasText: 'About this data' })).not.toHaveAttribute('open', '');
  await expect(page.getByText('Topic progress includes your submitted test answers and saved practice answers.')).toBeHidden();
});

test('a mastery failure removes both rankings and keeps the test trend', async ({ page }) => {
  progressState.scenario = 'mastery-failure';
  await signIn(page, 'student-one', '/progress');
  await expect(topics(page).getByRole('button', { name: 'Retry knowledge point evidence', exact: true })).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Topics to practise' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Your strongest topics' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Test scores', exact: true }).getByRole('heading', { name: 'Mathematics', level: 3 })).toBeVisible();
  await inventoryGate(page, 'progress mastery failure');
});

test('the mastery route keeps the same topic summary without a trend', async ({ page }) => {
  progressState.scenario = 'ranked';
  await signIn(page, 'student-one', '/progress/mastery');
  await expect(group(page, 'Topics to practise').getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('region', { name: 'Test scores', exact: true })).toHaveCount(0);
  await inventoryGate(page, 'mastery ranked topics');
});
