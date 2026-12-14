import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { assertStudentAccessibilityCoverage, studentAccessibilityCells, studentViews, studentViewports, type AccessibilityState, type StudentView } from './student-accessibility-matrix';
import { inventoryGate } from './inventory-gate';
import { announcementState, closureState, mediaState, onlineTestState, playbackState, practiceState, progressState, signIn, useStudentFixture, writingState } from './student-fixtures';

useStudentFixture();
assertStudentAccessibilityCoverage(studentAccessibilityCells);
const mediaGap = 'docs/contract-gaps/lms-media-accessible-alternatives.md';

function configure(view: StudentView, state: AccessibilityState) {
  const mode = state === 'error' ? 'failure' : state === 'populated' ? 'normal' : state;
  if (['classes', 'modules', 'profile'].includes(view.family)) {
    closureState.prefix = `/api/v1/lms/${view.family === 'profile' ? 'me/profile' : view.family}`;
    closureState.mode = state === 'populated' ? 'normal' : state as 'empty' | 'refused' | 'error';
  } else if (view.family === 'writing') writingState.scenario = mode as typeof writingState.scenario;
  else if (view.family === 'tests') onlineTestState.scenario = view.id === 'result' && state === 'populated' ? 'submitted' : state === 'partial' ? 'partial-result' : mode as typeof onlineTestState.scenario;
  // R8 (16-11): /practice reads the enrolled classes, so its empty, error and refused states come from the classes read.
  else if (view.id === 'practice' && state !== 'populated') { closureState.prefix = '/api/v1/lms/classes'; closureState.mode = state as 'empty' | 'refused' | 'error'; }
  else if (view.family === 'practice') practiceState.scenario = mode as typeof practiceState.scenario;
  else if (view.family === 'progress') {
    if (state === 'error') { closureState.prefix = '/api/v1/lms/progress/'; closureState.mode = 'error'; }
    else progressState.scenario = mode as typeof progressState.scenario;
  } else if (view.family === 'announcement') announcementState.scenario = mode as typeof announcementState.scenario;
  else if (view.family === 'material') mediaState.scenario = state === 'scanned' ? 'scan' : mode as typeof mediaState.scenario;
  else if (view.family === 'video') playbackState.scenario = state === 'empty' ? 'pending' : mode as typeof playbackState.scenario;
  else if (view.family === 'todo') {
    // One incomplete source is enough for the C14 state; empty needs every source complete and empty.
    if (view.id === 'results' && state === 'populated') onlineTestState.scenario = 'submitted';
    else if (state === 'empty') { writingState.scenario = 'empty'; onlineTestState.scenario = 'empty'; }
    else if (state === 'error') onlineTestState.scenario = 'failure';
  }
}

async function settled(page: Page) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // Includes closing sheets still mounted during their exit animation.
  await page.waitForFunction(() => document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).every(animation => animation.playState !== 'running'));
}
async function audit(page: Page, info: TestInfo, video: boolean, label: string, forced = false) {
  await page.waitForFunction(() => document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).every(animation => animation.playState !== 'running'));
  // In forced colours the system palette replaces author colours, and the scanner still reads author values; contrast is checked on computed colours below instead.
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  const report = await (forced ? builder.disableRules(['color-contrast']) : builder).analyze();
  if (forced) expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main button, main a.lms-button')].filter(node => node.offsetParent !== null).every(node => {
    const style = getComputedStyle(node);
    return style.color !== style.backgroundColor && parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none';
  })), `${label}: buttons keep readable text and a boundary`).toBe(true);
  expect(report.passes.length).toBeGreaterThan(0);
  if (!forced) expect([...report.passes, ...report.inapplicable, ...report.incomplete].some(rule => rule.id === 'color-contrast')).toBe(true);
  const captions = report.violations.filter(rule => rule.id === 'video-caption');
  if (video) {
    await expect(page.getByRole('article').getByRole('note')).toContainText('An accessible version is not available for this video yet. Ask your tutor for an accessible version.');
    await info.attach(`${label}-media-limitation`, { body: JSON.stringify({ record: mediaGap, status: 'open; accessible asset release unverified', captions }), contentType: 'application/json' });
  }
  expect(report.violations.filter(rule => !(video && rule.id === 'video-caption')), label).toEqual([]);
}

async function visibleState(page: Page, view: StudentView, state: AccessibilityState) {
  const main = page.getByRole('main');
  if (view.player) {
    const region = page.getByRole('region', { name: 'Online test player', exact: true });
    if (state === 'populated') await expect(region.getByRole('radio', { name: 'One', exact: true })).toBeEnabled();
    else await expect(region.getByRole('alert')).toContainText('Your answers are still here');
    return;
  }
  if (view.id === 'results') {
    await expect(main.getByRole('heading', { name: 'Results', exact: true, level: 1 })).toBeVisible();
    if (state === 'populated') await expect(main.getByRole('list', { name: 'Results' })).toContainText('Result ready');
    else if (state === 'empty') await expect(main).toContainText('No results yet');
    else await expect(main).toContainText('Some of your results couldn’t be loaded. Please try again.');
    return;
  }
  if (view.family === 'todo') {
    await expect(main.getByRole('heading', { name: 'To do', exact: true, level: 1 })).toBeVisible();
    if (state === 'populated') await expect(main).toContainText('First own homework');
    else if (state === 'empty') await expect(main).toContainText("You're all caught up");
    else await expect(main).toContainText("Some of your work couldn't be loaded. Please try again.");
    return;
  }
  if (view.id === 'announcements') {
    if (state === 'populated') await expect(main.getByRole('link', { name: 'Read announcement: First class notice', exact: true })).toBeVisible();
    else await expect(main).toContainText(state === 'empty' ? 'No announcements yet' : "We couldn't load announcements. Please try again.");
    return;
  }
  if (state === 'refused' || state === 'error') {
    if (['classes', 'modules', 'profile'].includes(view.family)) {
      if (state === 'refused') await expect(main.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
      else await expect(main.getByRole('button', { name: view.family === 'profile' ? 'Retry learner details' : view.family === 'modules' ? 'Retry modules' : 'Retry classes', exact: true })).toBeEnabled();
    } else if (view.family === 'practice') {
      await expect(main).toContainText(state === 'refused' ? "This page isn't available." : view.id === 'practice' ? "We couldn't load subjects. Please try again." : "We couldn't load your practice. Please try again.");
    } else if (view.family === 'progress' && state === 'error') {
      await expect(main.getByRole('button', { name: 'Retry knowledge point evidence', exact: true })).toBeEnabled();
    } else if (view.family === 'writing') {
      await expect(main).toContainText(state === 'refused' && view.id !== 'homework' ? "This page isn't available." : state === 'refused' ? 'This homework is not available to you' : 'Learning services are unavailable');
    } else await expect(main.getByRole('heading', { name: /unavailable/i })).toBeVisible();
    return;
  }
  if (state === 'empty') {
    const text = view.family === 'classes' ? 'No classes yet' : view.family === 'modules' ? 'No modules yet' : view.family === 'profile' ? 'No learner details' : view.family === 'writing' ? 'You have no writing homework yet' : view.family === 'tests' ? 'No tests yet' : view.id === 'practice' ? 'No subjects yet' : view.id === 'subject-practice' ? 'No questions due for review' : view.family === 'video' ? `This ${view.id === 'recording' ? 'recording' : 'homework video'} isn't ready yet.` : view.family === 'progress' ? 'Answer a test or a practice question to see your progress.' : 'No knowledge point evidence yet.';
    await expect(main).toContainText(text); return;
  }
  if (view.family === 'material') {
    if (state === 'scanned') await expect(main.getByRole('alert').filter({ hasText: 'An accessible version of this document isn’t available yet.' })).toBeVisible();
    else await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
  } else if (view.family === 'video') await expect(main.locator('video')).toBeVisible();
  else if (view.family === 'progress') {
    if (state === 'partial') await expect(main.getByRole('button', { name: 'Retry score trend', exact: true })).toBeEnabled();
    // Plan 16-12: the tables are behind disclosures, closed on phones, and always in the DOM.
    await expect(page.locator('[role="region"][aria-label="Topic results table"]').locator('table')).toContainText('75%');
    if (view.id === 'progress' && state !== 'partial') await expect(page.locator('[role="region"][aria-label$=" test scores table"]').first().locator('table')).toContainText('75%');
  } else if (view.id === 'result') await expect(page.getByRole('region', { name: 'Test result', exact: true })).toContainText(state === 'partial' ? 'Score unavailable' : '0 out of 1 (0%)');
  else if (view.family === 'writing') await expect(main.getByRole('heading', { name: 'First own homework', exact: true })).toBeVisible();
  else if (view.family === 'tests') await expect(main.getByRole('heading', { name: 'Own assigned test', exact: true })).toBeVisible();
  else if (view.family === 'announcement') await expect(page.getByRole('region', { name: 'Announcement body' })).toContainText('Plain class instructions');
  else if (view.id === 'subject-practice') await expect(page.getByRole('radio', { name: '2', exact: true })).toBeEnabled();
  else if (view.id === 'practice') await expect(main.getByRole('link', { name: 'Mathematics', exact: true })).toBeVisible();
  else if (view.family === 'profile') await expect(page.getByRole('region', { name: 'Learner details', exact: true })).toContainText('0400000000');
  else await expect(main).toContainText(view.family === 'modules' ? 'Own lesson' : 'Year 5 Mathematics A');
}

for (const view of studentViews) for (const state of view.states) {
  test(`${view.id}: ${state}, viewport, reflow and preference matrix`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const viewport = page.viewportSize(); expect(studentViewports).toContainEqual(viewport);
    await page.route('https://vod.vimeocdn.com/**', route => route.abort());
    configure(view, view.player ? 'populated' : state);
    await signIn(page, 'student-one'); await page.goto(view.path);
    if (view.player) {
      await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
      if (state !== 'populated') {
        configure(view, state);
        await page.getByRole('region', { name: 'Online test player', exact: true }).getByRole('radio', { name: 'One', exact: true }).check();
      }
    }
    await visibleState(page, view, state); await settled(page);
    const theme = await page.locator('html').getAttribute('data-theme');
    expect(theme).toBeTruthy();
    if (process.env.IDAMBOX_LMS_THEME) expect(theme).toBe(process.env.IDAMBOX_LMS_THEME);
    const video = view.family === 'video' && state === 'populated';
    await audit(page, info, video, 'viewport');
    // Real keyboard movement within the route; no mouse activation is required to reach a control.
    // Some views hold no control inside main, so move backwards to the shell's controls.
    await page.getByRole('main').focus(); await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    await page.setViewportSize({ width: 320, height: 812 });
    await visibleState(page, view, state);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await audit(page, info, video, '320px');
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches && matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    await visibleState(page, view, state); await audit(page, info, video, 'preferences', true);
    if (state === 'scanned') await info.attach('scanned-document-limitation', { body: `${mediaGap}: open. Guidance is present; no accessible alternative is supplied.`, contentType: 'text/plain' });
    await info.attach('coverage-cell', { body: JSON.stringify({ theme, view: view.id, state, viewport, reflowWidth: 320, forcedColors: true, reducedMotion: true }), contentType: 'application/json' });
  });
}

test('keyboard dialogs retain focus, close with Escape and settle before scanning', async ({ page }, info) => {
  test.setTimeout(120_000);
  await signIn(page, 'student-one', '/homework/' + 'h'.repeat(24));
  const writing = page.getByRole('region', { name: 'Writing editor', exact: true });
  await writing.getByLabel('Your writing', { exact: true }).fill('Keyboard confirmation text.');
  const trigger = writing.getByRole('button', { name: 'Submit writing', exact: true });
  await trigger.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('alertdialog', { name: 'Submit your writing?', exact: true });
  await expect(dialog).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Keep writing', exact: true })).toBeFocused();
  await audit(page, info, false, 'writing dialog');
  await page.keyboard.press('Escape'); await settled(page); await audit(page, info, false, 'writing closed');
  await page.goto('/tests/' + 't'.repeat(24)); await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  const player = page.getByRole('region', { name: 'Online test player', exact: true }); await expect(player).toBeVisible();
  await player.getByRole('button', { name: 'Submit test', exact: true }).focus(); await page.keyboard.press('Enter');
  const submit = page.getByRole('alertdialog', { name: 'Submit this test?', exact: true });
  await expect(submit).toBeVisible();
  expect(await submit.evaluate(node => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab'); expect(await submit.evaluate(node => node.contains(document.activeElement))).toBe(true);
  await audit(page, info, false, 'test dialog'); await page.keyboard.press('Escape'); await settled(page);
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await player.getByRole('button', { name: 'Choose question', exact: true }).focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Test questions', exact: true })).toBeVisible();
    await audit(page, info, false, 'questions'); await page.keyboard.press('Escape'); await settled(page);
    await expect(player.getByRole('heading', { name: 'Question 1 of 1', exact: true })).toBeFocused();
  }
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Account', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('menu', { name: 'Account', exact: true })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.getByRole('menu', { name: 'Account', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Account', exact: true })).toBeFocused();
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    const menu = page.getByRole('button', { name: 'Menu', exact: true }); await menu.focus(); await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Menu', exact: true }); await expect(sheet).toBeVisible();
    expect(await sheet.evaluate(node => node.contains(document.activeElement))).toBe(true);
    await audit(page, info, false, 'navigation'); await page.keyboard.press('Escape'); await settled(page); await expect(menu).toBeFocused();
  }
  await settled(page); await audit(page, info, false, 'all closed');
});

// QA-06: a homework page decides admission before it streams, so it has no held loading state; the material's PDF still loads after the page.
for (const kind of ['material'] as ('homework' | 'material')[]) test(`${kind}: held loading state and long-content recovery`, async ({ page }, info) => {
  test.setTimeout(120_000);
  await signIn(page, 'student-one');
  let release!: () => void;
  closureState.hold = { prefix: kind === 'homework' ? '/api/v1/lms/writing_homeworks' : '/api/v1/lms/files/', until: new Promise<void>(done => { release = done; }) };
  if (kind === 'homework') writingState.scenario = 'long';
  try {
    const path = kind === 'homework' ? '/homework/' + 'h'.repeat(24) : '/materials/' + 'd'.repeat(24) + '?classId=' + 'a'.repeat(24);
    await page.goto(path, { waitUntil: 'commit' });
    const region = page.getByRole('region', { name: kind === 'homework' ? 'Loading homework' : 'PDF material', exact: true });
    await expect(region.getByRole('status')).toContainText(kind === 'homework' ? 'Loading homework' : 'Loading material');
    await audit(page, info, false, 'loading');
    release(); closureState.hold = undefined;
    if (kind === 'homework') await expect(page.getByRole('region', { name: 'Writing prompt content', exact: true })).toContainText('Explain every step');
    else await expect(page.locator('section[aria-label="PDF page text"]')).toContainText('Private material page 1');
    await page.setViewportSize({ width: 320, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await settled(page); await audit(page, info, false, 'recovered');
  } finally { release(); closureState.hold = undefined; }
});

// P14-06: the full-inventory gate (320, 375, 768 and 1440; axe, overflow and targets) on each Student route's populated
// state. The gate sets its own widths, so it runs once, in the desktop project.
for (const view of studentViews) test(`${view.id}: inventory gate at 320, 375, 768 and 1440`, async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) !== 1440, 'The gate drives every width itself; run once per theme.');
  test.setTimeout(180_000);
  await page.route('https://vod.vimeocdn.com/**', route => route.abort());
  configure(view, 'populated');
  await signIn(page, 'student-one'); await page.goto(view.path);
  if (view.player) {
    await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  }
  // The video caption limitation is the recorded open gap (docs/contract-gaps/lms-media-accessible-alternatives.md).
  await inventoryGate(page, view.id, { ready: next => visibleState(next, view, 'populated'), disableRules: view.family === 'video' ? ['video-caption'] : [] });
});
