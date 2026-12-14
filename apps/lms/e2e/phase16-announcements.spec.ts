import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { inventoryGate } from './inventory-gate';
import { announcementA, announcementState, signIn, state, useStudentFixture } from './student-fixtures';
import { seed } from './fixtures';

// Phase 16 plan 13 (STU-24, STU-25; R9, R10): every announcement for the Student's classes, and safe authored links.
useStudentFixture();
const list = (page: import('@playwright/test').Page) => page.getByRole('list', { name: 'Announcements', exact: true });

test('all announcements list each notice with its verified class and one Read announcement link', async ({ page }) => {
  await signIn(page, 'student-one', '/announcements');
  await expect(page.getByRole('heading', { name: 'Announcements', level: 1 })).toBeVisible();
  const read = list(page).getByRole('link', { name: 'Read announcement: First class notice', exact: true });
  await expect(read).toHaveAttribute('href', `/announcements/${announcementA}?classId=${seed.classA}`);
  await expect(list(page)).toContainText('Year 5 Mathematics A');
  // No invented timestamps, audience, diagnostics, successful refresh or unread claim.
  for (const text of ['Audience', 'From ', 'Until ', 'Unread', 'Refresh']) await expect(page.getByRole('main')).not.toContainText(text);
  expect(state.requests.filter(row => row.path.startsWith('/api/v1/lms/announcements')).every(row => row.method === 'GET' && row.path.includes(`classId=${seed.classA}`))).toBe(true);
  await inventoryGate(page, 'announcements all');
});

test('a class filter comes only from the enrolment; a foreign class is the uniform 404 with no label or count', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  await page.goto(`/announcements?classId=${seed.classA}`);
  await expect(list(page).getByRole('link', { name: 'Read announcement: First class notice', exact: true })).toBeVisible();
  const response = await page.goto(`/announcements?classId=${seed.classB}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('main')).toContainText("This page isn't available.");
  for (const secret of ['Second class notice', 'foreign announcement secret']) expect(await page.content()).not.toContain(secret);
});

test('many announcements page with Previous page and Next page, keeping the filter', async ({ page }) => {
  announcementState.scenario = 'many';
  await signIn(page, 'student-one', '/dashboard');
  await page.goto(`/announcements?classId=${seed.classA}`);
  await expect(list(page).getByRole('listitem')).toHaveCount(25);
  await page.getByRole('link', { name: 'Next page', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`classId=${seed.classA}&page=2`));
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
  await page.getByRole('link', { name: 'Previous page', exact: true }).click();
  await expect(list(page).getByRole('listitem')).toHaveCount(25);
  await page.goto('/announcements?page=2');
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
});

test('empty and filtered-empty lists say so honestly', async ({ page }) => {
  announcementState.scenario = 'empty';
  await signIn(page, 'student-one', '/announcements');
  await expect(page.getByRole('main')).toContainText('No announcements yet');
  await expect(page.getByRole('main').getByRole('link', { name: 'View my classes', exact: true })).toBeVisible();
  await page.goto(`/announcements?classId=${seed.classA}`);
  await expect(page.getByRole('main')).toContainText('No announcements match these filters');
  await expect(page.getByRole('main').getByRole('link', { name: 'Clear filters', exact: true })).toHaveAttribute('href', '/announcements');
});

test('a failed read offers Retry announcements and shows no stale rows', async ({ page }) => {
  announcementState.scenario = 'failure';
  await signIn(page, 'student-one', '/announcements');
  await expect(page.getByRole('main')).toContainText("We couldn't load announcements. Please try again.");
  await expect(page.getByRole('main').getByRole('link', { name: 'Retry announcements', exact: true })).toBeVisible();
  await expect(list(page)).toHaveCount(0);
});

test('the detail keeps the full body open, links only safe web addresses and drops internal metadata', async ({ page }) => {
  announcementState.scenario = 'links';
  await signIn(page, 'student-one', '/announcements');
  await list(page).getByRole('link', { name: 'Read announcement: First class notice', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'First class notice', level: 1 })).toBeVisible();
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs.getByRole('link', { name: 'Announcements', exact: true })).toHaveAttribute('href', '/announcements');
  await expect(crumbs.getByRole('link', { name: 'Year 5 Mathematics A', exact: true })).toBeVisible();
  const body = page.getByRole('region', { name: 'Announcement body' });
  await expect(body.getByRole('link')).toHaveCount(2);
  await expect(body.getByRole('link', { name: 'the timetable', exact: true })).toHaveAttribute('href', 'https://example.com/term');
  await expect(body.getByRole('link', { name: 'https://example.org/info', exact: true })).toHaveAttribute('href', 'https://example.org/info');
  await expect(body).toContainText('[unsafe](javascript:alert(1))'); await expect(body).toContainText('mailto:tutor@example.com');
  for (const text of ['Audience', 'Until ']) await expect(page.getByRole('main')).not.toContainText(text);
  await expect(page.getByRole('button', { name: 'Refresh announcement' })).toHaveCount(0);
  // The body is the primary content: open at a phone width too.
  await page.setViewportSize({ width: 320, height: 812 });
  await expect(body).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  await inventoryGate(page, 'announcement detail links');
});

test('a class page links to all of its announcements through the verified filter', async ({ page }) => {
  await signIn(page, 'student-one', `/classes/${seed.classA}`);
  await expect(page.getByRole('link', { name: 'View all announcements', exact: true })).toHaveAttribute('href', `/announcements?classId=${seed.classA}`);
});
