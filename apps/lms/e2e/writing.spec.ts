import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { homeworkA, homeworkB, longPrompt, openNavigation, signIn, state, useStudentFixture, writingState } from './student-fixtures';

useStudentFixture();
async function noPrivateContent(page: import('@playwright/test').Page) {
  const main = page.getByRole('main');
  for (const secret of ['foreign prompt secret', 'foreign essay secret', 'private advisory secret', 'private essay not for discovery', '/private/never-render']) await expect(main).not.toContainText(secret);
}
test('discovery opens a scoped list and full text detail without creating a submission', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => { if (!['GET', 'HEAD'].includes(request.method()) && request.url().includes('writing_')) writes.push(request.url()); });
  await signIn(page, 'student-one', '/homework');
  await expect(page.getByRole('main').getByRole('link', { name: 'Open homework: First own homework', exact: true })).toBeVisible();
  await openNavigation(page);
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'To do', exact: true }).filter({ visible: true })).toHaveAttribute('aria-current', 'page');
  // The drawer may cover the main link; close it before continuing.
  if (page.viewportSize()!.width < 1024) await page.keyboard.press('Escape');
  await page.getByRole('main').getByRole('link', { name: 'Open homework: First own homework', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/homework/${homeworkA}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('First own homework');
  await expect(page.getByRole('region', { name: 'Writing prompt content' })).toContainText('Explain your own reasoning.');
  await expect(page.getByRole('region', { name: 'Writing prompt content' })).toContainText('Include every supplied step.');
  // R5: the rubric is primary context, open without a click.
  await expect(page.getByRole('region', { name: 'Marking rubric', exact: true })).toBeVisible();
  await expect(page.getByText('Complete explanation', { exact: true })).toBeVisible();
  // The own draft resumes in place; no separate submission page.
  await expect(page.getByRole('region', { name: 'Writing editor', exact: true }).getByLabel('Your writing', { exact: true })).toHaveValue('An acknowledged draft.');
  expect(writes).toEqual([]);
  const reads = state.requests.filter(request => request.path.includes('writing_'));
  expect(reads.length).toBeGreaterThan(0);
  expect(reads.every(request => request.method === 'GET' && request.bearer && !request.bridge)).toBe(true);
  await noPrivateContent(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test('discovery retains an authenticated cold homework deep link', async ({ page }) => {
  await signIn(page, 'student-two', `/homework/${homeworkB}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Second own homework');
  await page.goto(`/homework/${homeworkA}`);
  await expect(page.getByText("This page isn't available.", { exact: true })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('First own homework');
  await noPrivateContent(page);
});
for (const actor of ['tutor', 'tutor-analyst', 'no-enrolment', 'tutor-student'] as const) {
  test(`discovery Student destination follows confirmed enrolment for ${actor}`, async ({ page }) => {
    await signIn(page, actor, '/homework');
    const enrolled = actor === 'tutor-student';
    if (enrolled) {
      await expect(page.getByRole('main')).toContainText('Second own homework');
      await page.goto(`/homework/${homeworkB}`); await noPrivateContent(page);
      await expect(page.getByRole('region', { name: 'Writing editor', exact: true }).getByLabel('Your writing', { exact: true })).toHaveValue('An acknowledged draft.');
      await expect(page.getByRole('main').getByRole('link', { name: /View.*2/ })).toHaveCount(0);
    } else await expect(page.getByText('You are not enrolled in a class yet.')).toBeVisible();
    await openNavigation(page);
    await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'To do', exact: true }).filter({ visible: true })).toHaveCount(enrolled ? 1 : 0);
  });
}
test('discovery empty, pagination, server order and out-of-range are distinct', async ({ page }) => {
  writingState.scenario = 'empty'; await signIn(page, 'student-one', '/homework');
  await expect(page.getByRole('heading', { name: 'You have no writing homework yet' })).toBeVisible();
  writingState.scenario = 'many'; await page.goto('/homework');
  await expect(page.getByRole('main').getByRole('link', { name: /^Open homework:/ })).toHaveCount(25);
  await page.getByRole('link', { name: 'Next page', exact: true }).click();
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: /^Open homework:/ })).toHaveCount(2);
  await expect(page.getByRole('main').getByRole('link', { name: /^Open homework:/ }).first()).toHaveAccessibleName('Open homework: First own homework 26');
  await page.goto('/homework?page=9');
  await expect(page.getByText('This page of homework is unavailable. Return to the first page to continue.')).toBeVisible();
  await expect(page.getByText('You have no writing homework yet')).toHaveCount(0);
});
for (const scenario of ['malformed', 'refused', 'missing', 'rate-limited', 'failure'] as const) {
  test(`discovery ${scenario} never becomes an empty collection`, async ({ page }) => {
    writingState.scenario = scenario; await signIn(page, 'student-one', '/homework');
    await expect(page.getByRole('main')).toContainText(scenario === 'refused' || scenario === 'missing' ? 'This homework is not available to you.' : scenario === 'rate-limited' ? 'Please wait before trying again.' : scenario === 'failure' ? 'Learning services are unavailable right now. Try again shortly.' : 'We could not load your homework. Try loading it again.');
    await expect(page.getByText('You have no writing homework yet')).toHaveCount(0);
    await noPrivateContent(page);
    if (scenario === 'rate-limited') await expect(page.getByRole('button', { name: /Retry/ })).toHaveCount(0);
  });
}
test('discovery scoped retry recovers without losing the shell', async ({ page }) => {
  writingState.scenario = 'failure'; await signIn(page, 'student-one', '/homework');
  await expect(page.getByRole('button', { name: 'Retry homework' })).toBeVisible();
  writingState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry homework' }).click();
  await expect(page.getByRole('main')).toContainText('First own homework');
  await expect(page.getByRole('heading', { name: 'Homework', exact: true })).toHaveCount(1);
});
test('discovery membership failure keeps retry separate from no enrolment', async ({ page }) => {
  writingState.scenario = 'membership-unavailable'; await signIn(page, 'student-one', '/homework');
  await expect(page.getByText('We could not check your class access.', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('You are not enrolled in a class yet.')).toHaveCount(0);
  writingState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry class access' }).click();
  await expect(page.getByRole('main')).toContainText('First own homework');
});
test('discovery shows bounded loading and complete long content at reflow widths', async ({ page }) => {
  await signIn(page, 'student-one', '/homework');
  // QA-06: the detail page decides admission before it streams, so a slow read shows no page skeleton.
  writingState.scenario = 'slow'; await page.goto(`/homework/${homeworkA}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('First own homework');
  writingState.scenario = 'long';
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(`/homework/${homeworkA}`);
    await expect(page.getByRole('region', { name: 'Writing prompt content' })).toContainText(longPrompt);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
test('discovery keeps optional omissions and essential media failure explicit', async ({ page }) => {
  writingState.scenario = 'partial'; await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await expect(page.getByRole('main')).not.toContainText('Due ');
  await expect(page.getByRole('region', { name: 'Marking rubric', exact: true })).toHaveCount(0);
  writingState.scenario = 'media'; await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'This image could not be loaded.' })).toBeVisible();
  // R5: the canonical page keeps its one editor, blocked until required media is safe; nothing can be written or sent.
  await expect(page.getByRole('button', { name: /Submit|Save draft/ })).toHaveCount(2);
  for (const button of await page.getByRole('button', { name: /Submit|Save draft/ }).all()) await expect(button).toBeDisabled();
  await expect(page.getByLabel('Your writing', { exact: true })).toBeDisabled();
  await expect(page.locator('img[src*="private"]')).toHaveCount(0);
});
test('discovery leaves Profile and My classes on their existing capabilities', async ({ page }) => {
  await signIn(page, 'student-one', '/profile');
  await expect(page.getByRole('main')).toContainText('0400000000');
  await page.goto('/classes');
  await expect(page.getByRole('main')).toContainText('Year 5 Mathematics A');
  await page.goto('/homework');
  await expect(page.getByRole('main')).toContainText('First own homework');
});
test('discovery session expiry preserves the safe detail return without replaying a write', async ({ page }) => {
  await signIn(page, 'student-one', '/homework');
  writingState.scenario = 'expired'; await page.goto(`/homework/${homeworkA}`);
  await expect(page).toHaveURL(url => url.pathname === '/sign-in' && url.searchParams.get('reason') === 'session-ended' && url.searchParams.get('returnTo') === `/homework/${homeworkA}`);
  await expect(page.getByRole('status')).toHaveText('Your session has ended. Sign in again to continue. Unsaved changes may be lost.');
  await expect(page.getByRole('main')).not.toContainText('First own homework');
});

test('draft first explicit save creates once, update reopens acknowledged text', async ({ page }) => {
  writingState.scenario = 'new-draft';
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await expect(page.getByLabel('Your writing', { exact: true })).toBeVisible();
  expect(writingState.writes).toHaveLength(0);
  await page.getByLabel('Your writing', { exact: true }).fill('First paragraph.\nSecond paragraph.');
  await page.getByRole('button', { name: 'Save draft', exact: true }).dblclick();
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect(writingState.writes).toHaveLength(1);
  await page.getByLabel('Your writing', { exact: true }).fill('Updated current text.');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect(writingState.writes.map(write => write.method)).toEqual(['POST', 'PUT']);
  await page.reload();
  await expect(page.getByLabel('Your writing', { exact: true })).toHaveValue('Updated current text.');
});
test('editor remains unsaved when edited during save and serializes writes', async ({ page }) => {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  writingState.scenario = 'save-slow';
  await page.getByLabel('Your writing', { exact: true }).fill('Sent text.');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeDisabled();
  await page.getByLabel('Your writing', { exact: true }).fill('Newer text.');
  // The first acknowledgement is for older text, so it never reads Saved; the newer text then saves on its own (STU-10).
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 10_000 });
  expect(writingState.writes.map(write => (write.body as { data: { submissionText?: string } }).data.submissionText)).toEqual(['Sent text.', 'Newer text.']);
});
test('a draft saves by itself after typing stops (STU-10)', async ({ page }) => {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await page.getByLabel('Your writing', { exact: true }).fill('Saved without a click.');
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect(writingState.writes.map(write => (write.body as { data: { submissionText?: string } }).data.submissionText)).toEqual(['Saved without a click.']);
});
test('leaving by a navigation link with unsaved writing asks first and Save and leave keeps the text (STU-10)', async ({ page }) => {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  writingState.scenario = 'save-slow';
  const editor = page.getByLabel('Your writing', { exact: true });
  await editor.fill('Do not lose this.');
  const homework = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'To do', exact: true }).filter({ visible: true });
  if (!await homework.isVisible()) await openNavigation(page);
  await homework.click();
  const dialog = page.getByRole('alertdialog', { name: 'Leave your writing?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Keep writing' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Keep writing' }).click();
  await expect(page).toHaveURL(new RegExp(`/homework/${homeworkA}$`));
  await expect(editor).toHaveValue('Do not lose this.');
  // On a phone the drawer stays open, because the held click never navigated.
  if (!await homework.isVisible()) await openNavigation(page);
  await homework.click();
  await dialog.getByRole('button', { name: 'Save and leave' }).click();
  await expect(page).toHaveURL(/\/todo$/, { timeout: 10_000 });
  expect(writingState.writes.at(-1)?.body).toEqual({ data: { submissionText: 'Do not lose this.' } });
});
test('browser Back with unsaved writing asks first; Leave without saving goes back (STU-10)', async ({ page }) => {
  // Reach the editor by in-app links, so Back is a same-document traversal the page can hold.
  await signIn(page, 'student-one', '/homework');
  await page.getByRole('main').getByRole('link', { name: 'Open homework: First own homework', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/homework/${homeworkA}$`));
  await expect(page.getByRole('region', { name: 'Writing editor', exact: true }).getByLabel('Your writing', { exact: true })).toHaveValue('An acknowledged draft.');
  writingState.scenario = 'save-slow';
  await page.getByLabel('Your writing', { exact: true }).fill('Typed then went back.');
  // A held traversal never commits, so trigger Back without waiting for a navigation.
  await page.evaluate(() => { history.back(); });
  const dialog = page.getByRole('alertdialog', { name: 'Leave your writing?' });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/homework/${homeworkA}$`));
  await dialog.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL(/\/homework$/);
});
test('draft ambiguous creation requires explicit recovery and never creates again', async ({ page }) => {
  writingState.scenario = 'lost-create';
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await page.getByLabel('Your writing', { exact: true }).fill('Retained after lost response.');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Use draft 1' })).toBeVisible();
  await expect(page.getByLabel('Your writing', { exact: true })).toHaveValue('Retained after lost response.');
  await page.getByRole('button', { name: 'Use draft 1' }).click();
  writingState.scenario = 'normal';
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect(writingState.writes.map(write => write.method)).toEqual(['POST', 'PUT']);
});
test('editor invalid input and failed save preserve text without false acknowledgment', async ({ page }) => {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  const editor = page.getByLabel('Your writing', { exact: true });
  await editor.fill('x'.repeat(100001));
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '100,000 characters or fewer' })).toBeVisible();
  expect(writingState.writes).toHaveLength(0);
  await editor.fill('Keep my failed text.'); writingState.scenario = 'save-failure';
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry save' })).toBeVisible();
  await expect(editor).toHaveValue('Keep my failed text.');
  writingState.scenario = 'normal'; await page.getByRole('button', { name: 'Retry save' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
});
test('editor revoked access refuses a save and foreign deep links reveal no text', async ({ page }) => {
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await page.getByLabel('Your writing', { exact: true }).fill('Retain on revocation.');
  writingState.scenario = 'refused';
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'not available to you' })).toBeVisible();
  expect(writingState.writes).toHaveLength(0);
  page.on('dialog', dialog => dialog.accept());
  writingState.scenario = 'normal'; await page.goto(`/submissions/${'f'.repeat(24)}`);
  await expect(page.getByText("This page isn't available.", { exact: true })).toBeVisible();
  await expect(page.getByLabel('Your writing', { exact: true })).toHaveCount(0);
});

test('math prompt renders authorized formulas with local assets and no unsafe content', async ({ page }) => {
  writingState.scenario = 'math';
  const external: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) external.push(request.url());
  });
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  const passage = page.getByRole('region', { name: 'Writing prompt content' });
  await expect(passage.locator('.katex')).toHaveCount(2);
  await expect(passage).toContainText('A pencil costs $5.');
  await expect(passage).toContainText('trailing explanation');
  await expect(passage).toContainText('<script>untrusted prompt</script>');
  await expect(passage.locator('script,img,iframe')).toHaveCount(0);
  await expect(passage.locator('a')).toHaveCount(1);
  await expect(passage.getByRole('link', { name: 'Safe reference' })).toHaveAttribute('href', 'https://example.com/reference');
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts).some(face => face.family.replaceAll(/["']/g, '') === 'KaTeX_Main' && face.status === 'loaded');
  })).toBe(true);
  expect(external).toEqual([]);
  expect(writingState.writes).toHaveLength(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto(`/homework/${homeworkB}`);
  await expect(page.getByText("This page isn't available.", { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Writing prompt content' })).toHaveCount(0);
});

test('private image writing prompt loads scoped bytes before enabling a new draft', async ({ page }) => {
  writingState.scenario = 'private-image';
  await signIn(page, 'student-one', `/homework/${homeworkA}`);
  const image = page.getByRole('img', { name: /Writing prompt/ });
  await expect(image).toBeVisible(); await expect(image).toHaveAttribute('src', /^blob:/);
  await expect(page.getByLabel('Your writing', { exact: true })).toBeEnabled();
  await page.getByLabel('Your writing', { exact: true }).fill('Writing with the authorized illustration.');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  expect(writingState.writes).toHaveLength(1);
});
test('private image writing failure blocks a draft until an explicit successful retry', async ({ page }) => {
  writingState.scenario = 'private-image-failure'; await signIn(page, 'student-one', `/homework/${homeworkA}`);
  await expect(page.getByRole('alert').filter({ hasText: 'This image could not be loaded.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeDisabled(); expect(writingState.writes).toHaveLength(0);
  writingState.scenario = 'private-image'; await page.getByRole('button', { name: 'Retry image', exact: true }).click();
  await expect(page.getByRole('img', { name: /Writing prompt/ })).toBeVisible(); await expect(page.getByLabel('Your writing', { exact: true })).toBeEnabled();
});
