import { readFileSync, writeFileSync } from 'node:fs';

import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

import { riskRowsOf } from './helpers/assessment-release';
import { grantClipboard, pasteExcelRange, readCopiedFlavours } from './helpers/clipboard';
import { expectActiveElementNotObscured, expectFocusNotObscured } from './helpers/focus';
import { signInAs } from './helpers/navigation';
import { expectNoHorizontalOverflow, expectNoSeriousViolations } from './helpers/request-collaboration';
import { expectApiRefusals, expectNotFoundForMaya } from './helpers/journey-guards';
import { closeResponseRoundOn, createRiskTableAssessment, deleteOwnSavedViews, nameRiskOwner, openResponseRoundOn, parseCsv, questionnaireInReview, readZipParts, riskControlsOf, riskTableUatC, saveRiskComments, workbookSheetNames, writeCsv, writeXlsx, type RiskTableAssessment } from './helpers/risk-table-fixtures';

/*
 * Phase 18's spec (18-UI-SPEC §1.3, §2, the Accessibility contract; D-04, D-06, D-23). One describe per area. It runs in
 * the desktop project only: it is outside the mobile project's testMatch, and a phone describe sets 375 × 812 itself
 * (18-PLAN-CHECK ruling 15). Every editable record is the run's own (D-29); the read-only check reads the seeded released
 * assessment, which it never changes. No describe here consumes Jane's seeded work (the re-check's ruling 3).
 */

const main = (page: Page) => page.getByRole('main');
const risksPath = (documentId: string) => `/app/review/assessments/${encodeURIComponent(documentId)}/risks`;
const RELEASED_ASSESSMENT = 'ASM-E2E-P7-RELEASED-001';
/* A documentId no record holds, in Strapi's own shape (journey-guards.ts's TE-11 form). */
const MISSING_ID = 'e2emissingrecord00000000';

type CellPosition = { row: number; column: number; columnId: string | null };

function grid(page: Page): Locator {
  return main(page).getByRole('grid', { name: 'Risks' });
}

/** The focused element's grid position: the row's aria-rowindex and the cell's index in its row, or null outside the grid. */
async function focusedCell(page: Page): Promise<CellPosition | null> {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    const cell = element?.closest<HTMLElement>('[data-grid-cell]');
    if (!cell || !cell.closest('[role="grid"]')) return null;
    const row = cell.closest('tr');
    return {
      row: Number(row?.getAttribute('aria-rowindex') ?? Number.NaN),
      column: row ? Array.from(row.children).indexOf(cell) : -1,
      columnId: cell.dataset.columnId ?? null,
    };
  });
}

/** APG's one tab stop: exactly one `tabindex="0"` inside the grid, and it is the focused cell while focus is in the grid. */
async function expectOneTabStop(page: Page, step: string): Promise<void> {
  const stops = grid(page).locator('[tabindex="0"]');
  await expect(stops, `${step}: exactly one tabindex=0 cell in the grid`).toHaveCount(1);
}

async function press(page: Page, key: string, step: string): Promise<CellPosition | null> {
  await page.keyboard.press(key);
  await expectOneTabStop(page, step);
  return focusedCell(page);
}

type GridObscuringGeometry = {
  describe: string;
  stickyColumnOverlap: { elementLeft: number; stickyRight: number } | null;
  stickyHeaderRowOverlap: { elementTop: number; headerRowBottom: number } | null;
};

/*
 * WCAG 2.4.11 in the risk grid (18-REVIEW WG-05). helpers/focus.ts checks the focused element against the sticky
 * application header. The grid (data-grid.tsx) scrolls both ways inside its own scroller, so a cell there is also checked
 * against its sticky Risk number column and, in a body row, against its sticky header row. The check lives in this spec
 * because helpers/focus.ts is one of lms's frozen visual inputs (18-SECURITY T-18-81, S-01). It returns false when
 * nothing in the document holds focus.
 */
async function expectGridFocusNotObscured(page: Page, label: string): Promise<boolean> {
  if (!(await expectActiveElementNotObscured(page, label))) return false;
  const geometry = await page.evaluate((): GridObscuringGeometry | null => {
    const element = document.activeElement;
    if (!element || element === document.body || element === document.documentElement) return null;
    const rect = element.getBoundingClientRect();
    const describe = `${element.tagName.toLowerCase()}${element.getAttribute('role') ? `[role=${element.getAttribute('role')}]` : ''} "${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 60)}"`;
    let stickyColumnOverlap: GridObscuringGeometry['stickyColumnOverlap'] = null;
    const firstCell = element.closest('[data-slot="data-grid-scroller"] tr')?.firstElementChild;
    if (firstCell instanceof HTMLElement && !firstCell.contains(element) && getComputedStyle(firstCell).position === 'sticky') {
      stickyColumnOverlap = { elementLeft: rect.left, stickyRight: firstCell.getBoundingClientRect().right };
    }
    let stickyHeaderRowOverlap: GridObscuringGeometry['stickyHeaderRowOverlap'] = null;
    const gridBody = element.closest('[data-slot="data-grid-scroller"] tbody');
    const headerRow = gridBody?.closest('table')?.querySelector('thead');
    if (headerRow instanceof HTMLElement && getComputedStyle(headerRow).position === 'sticky') {
      stickyHeaderRowOverlap = { elementTop: rect.top, headerRowBottom: headerRow.getBoundingClientRect().bottom };
    }
    return { describe, stickyColumnOverlap, stickyHeaderRowOverlap };
  });
  if (!geometry) return false;
  if (geometry.stickyColumnOverlap) {
    expect(
      geometry.stickyColumnOverlap.elementLeft,
      `${label} (${geometry.describe}) starts at or beyond the sticky identifier column's end edge`,
    ).toBeGreaterThanOrEqual(geometry.stickyColumnOverlap.stickyRight - 1);
  }
  if (geometry.stickyHeaderRowOverlap) {
    expect(
      geometry.stickyHeaderRowOverlap.elementTop,
      `${label} (${geometry.describe}) starts at or below the grid's sticky header row's bottom edge`,
    ).toBeGreaterThanOrEqual(geometry.stickyHeaderRowOverlap.headerRowBottom - 1);
  }
  return true;
}

/*
 * The control just before the grid in tab order: the last control shown in the grid's toolbar row (§2.2's order puts the
 * density toggle after Columns, so the row ends with the edit actions in editable mode and Keyboard shortcuts otherwise;
 * 18-UI-REVIEW U-03).
 */
function lastToolbarControl(page: Page): Locator {
  return main(page).getByRole('region', { name: 'Risks controls' }).locator(':scope > div').first().getByRole('button').filter({ visible: true }).last();
}

async function focusBeforeGrid(page: Page): Promise<void> {
  const control = lastToolbarControl(page);
  await control.focus();
  await expect(control).toBeFocused();
}

/** The scripted APG walk (D-04; 18-UI-SPEC §2.5): every key keeps exactly one tab stop and moves focus as §2.5 says. */
async function walkGrid(page: Page, { editable, rowCount }: { editable: boolean; rowCount: number }): Promise<void> {
  const lastRow = rowCount + 1;
  await focusBeforeGrid(page);
  const entered = await press(page, 'Tab', 'Tab enters');
  expect(entered, 'Tab enters the grid once, on its active cell').toEqual({ row: 2, column: 0, columnId: 'riskNumber' });

  const right = await press(page, 'ArrowRight', 'ArrowRight');
  expect(right?.row).toBe(2);
  expect(right?.column).toBe(1);
  const down = await press(page, 'ArrowDown', 'ArrowDown');
  expect(down).toMatchObject({ row: 3, column: 1 });
  expect(await press(page, 'ArrowLeft', 'ArrowLeft')).toMatchObject({ row: 3, column: 0 });
  expect(await press(page, 'ArrowUp', 'ArrowUp')).toMatchObject({ row: 2, column: 0 });

  const end = await press(page, 'End', 'End');
  expect(end?.row).toBe(2);
  expect(end?.column, 'End: the last cell of the row').toBeGreaterThan(1);
  expect(await press(page, 'Home', 'Home')).toMatchObject({ row: 2, column: 0 });

  const gridEnd = await press(page, 'Control+End', 'Control+End');
  expect(gridEnd?.row, 'Control+End: the last row').toBe(lastRow);
  expect(gridEnd?.column).toBe(end?.column);
  expect(await press(page, 'Control+Home', 'Control+Home')).toMatchObject({ row: 2, column: 0 });

  const pageDown = await press(page, 'PageDown', 'PageDown');
  expect(pageDown?.row, 'PageDown moves down by the visible rows').toBeGreaterThan(2);
  expect(pageDown?.column).toBe(0);
  expect(await press(page, 'PageUp', 'PageUp')).toMatchObject({ row: 2, column: 0 });

  // Enter, then F2, on the Risk statement: an editor in editable mode, nothing in read-only mode; Escape returns.
  expect(await press(page, 'ArrowRight', 'to the Risk statement')).toMatchObject({ row: 2, columnId: 'riskStatement' });
  for (const key of ['Enter', 'F2']) {
    await page.keyboard.press(key);
    await expectOneTabStop(page, key);
    if (editable) {
      await expect(grid(page).getByRole('textbox'), `${key} opens the cell's editor`).toBeFocused();
    } else {
      expect(await focusedCell(page), `${key} keeps focus on the read-only cell`).toMatchObject({ row: 2, columnId: 'riskStatement' });
      await expect(main(page).locator('[data-slot="risk-table-announcer"]')).toHaveText('These risks are read-only, so nothing changed.');
    }
    expect(await press(page, 'Escape', `${key}, then Escape`), `${key}, then Escape: focus is back on the cell`).toMatchObject({ row: 2, columnId: 'riskStatement' });
    await expect(grid(page).getByRole('textbox')).toHaveCount(0);
  }

  expect(await press(page, 'Shift+ArrowDown', 'Shift+ArrowDown'), 'Shift+ArrowDown keeps focus on the anchor').toMatchObject({ row: 2, columnId: 'riskStatement' });
  await expect(grid(page).locator('[aria-selected="true"]'), 'Shift+ArrowDown extends the range by one cell').toHaveCount(2);
  await press(page, 'Control+A', 'Control+A');
  await expect(grid(page).locator('[aria-selected="true"]').first()).toBeVisible();
  expect(await grid(page).locator('[aria-selected="true"]').count(), 'Control+A selects every cell').toBeGreaterThan(rowCount);
  await press(page, 'Escape', 'Escape clears the range');
  await expect(grid(page).locator('[aria-selected="true"]'), 'Escape clears the range to the active cell').toHaveCount(1);

  await page.keyboard.press('Tab');
  await expectOneTabStop(page, 'Tab leaves');
  expect(await focusedCell(page), 'Tab leaves the grid').toBeNull();
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="grid"]'))), 'focus is outside the grid').toBe(false);
}

test.describe('spike: axe and the APG walk', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 12, title: `Risk table spike ${Date.now().toString(36)}` });
    } finally {
      await api.dispose();
    }
  });

  test('editable: the Risks route renders the grid in the server’s mode, axe-clean, and walks by keyboard', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(page).toHaveTitle(`${fixture.assessmentNumber} risks | IdamBox CSRM`);
    await expect(main(page).getByRole('heading', { level: 1, name: 'Risk assessment review' })).toBeVisible();
    const nav = main(page).getByRole('navigation', { name: fixture.assessmentNumber });
    await expect(nav.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute('href', `/app/review/assessments/${encodeURIComponent(fixture.documentId)}`);
    await expect(nav.getByRole('link', { name: `Risks (${fixture.riskNumbers.length})`, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(grid(page)).toBeVisible();
    await expect(grid(page), 'an editable draft: the grid is not read-only').not.toHaveAttribute('aria-readonly', 'true');
    await expect(grid(page).locator('tbody tr')).toHaveCount(fixture.riskNumbers.length);

    await expectNoSeriousViolations(page, 'the Risks route, editable');
    await walkGrid(page, { editable: true, rowCount: fixture.riskNumbers.length });
    await expectNoSeriousViolations(page, 'the Risks route, editable, after the walk');
  });

  test('read-only: the released assessment’s Risks route is axe-clean and keeps every navigation key', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(`/app/review/assessments?q=${RELEASED_ASSESSMENT}`);
    const link = main(page).getByRole('link', { name: RELEASED_ASSESSMENT, exact: true }).filter({ visible: true }).first();
    await expect(link).toBeVisible();
    const href = String(await link.getAttribute('href'));
    expect(href).toMatch(/^\/app\/review\/assessments\/[^/?#]+$/);
    await page.goto(`${href}/risks`);
    await expect(page).toHaveTitle(`${RELEASED_ASSESSMENT} risks | IdamBox CSRM`);
    await expect(grid(page)).toHaveAttribute('aria-readonly', 'true');
    const rowCount = await grid(page).locator('tbody tr').count();
    expect(rowCount, 'the released assessment has active risks').toBeGreaterThan(0);

    await expectNoSeriousViolations(page, 'the Risks route, read-only');
    await walkGrid(page, { editable: false, rowCount });
  });

  test('at 1024 × 768 the grid scrolls inside itself and Tab keeps its header row below the application header', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    await expect(grid(page).getByRole('columnheader')).toHaveCount(21);

    const scroller = main(page).locator('[data-slot="data-grid-scroller"]');
    const overflow = await scroller.evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }));
    expect(overflow.scrollWidth, 'the 21 default columns overflow the grid’s own container').toBeGreaterThan(overflow.clientWidth);
    await expectNoHorizontalOverflow(page, 'the Risks route at 1024');
    await scroller.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    await expect.poll(() => scroller.evaluate((element) => element.scrollLeft), { message: 'the grid scrolls across its columns' }).toBeGreaterThan(0);
    await expectNoHorizontalOverflow(page, 'the Risks route at 1024, scrolled to its end column');
    await scroller.evaluate((element) => { element.scrollLeft = 0; });

    await focusBeforeGrid(page);
    await page.keyboard.press('Tab');
    const cell = grid(page).locator('[tabindex="0"]');
    await expectFocusNotObscured(page, cell, 'the grid’s active cell after Tab');
    expect(await expectGridFocusNotObscured(page, 'the grid’s active cell after Tab'), 'the grid’s active cell holds focus').toBe(true);
    const headerBottom = await page.getByRole('banner').evaluate((element) => element.getBoundingClientRect().bottom);
    const columnHeaderTop = await grid(page).getByRole('columnheader').first().evaluate((element) => element.getBoundingClientRect().top);
    expect(columnHeaderTop, 'the grid’s header row sits at or below the application header (ruling 12)').toBeGreaterThanOrEqual(headerBottom - 1);
  });

  /*
   * WG-05 (2.4.11; the Accessibility contract's row "scroll-padding keeps the active cell clear of the sticky header,
   * column and bar"): at compact density a 36px row can hide whole under the 40px header row, and a cell behind the
   * pinned Risk number. From the far corner, every ArrowLeft and every ArrowUp leaves the active cell clear of both.
   */
  test('at compact density ArrowLeft and ArrowUp keep the active cell clear of the grid’s sticky Risk number column and header row', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1024, height: 480 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page).locator('tbody tr')).toHaveCount(fixture.riskNumbers.length);
    const compact = main(page).getByRole('button', { name: 'Use compact density' });
    if (await compact.count()) await compact.click();
    await expect(main(page).getByRole('button', { name: 'Use default density' })).toBeVisible();

    const scroller = main(page).locator('[data-slot="data-grid-scroller"]');
    await focusBeforeGrid(page);
    await press(page, 'Tab', 'Tab enters');
    const corner = await press(page, 'Control+End', 'Control+End');
    expect(corner?.row, 'Control+End: the last row').toBe(fixture.riskNumbers.length + 1);
    await expect.poll(() => scroller.evaluate((element) => element.scrollTop), { message: 'the grid scrolled down to its last row' }).toBeGreaterThan(0);
    await expect.poll(() => scroller.evaluate((element) => element.scrollLeft), { message: 'the grid scrolled across to its last column' }).toBeGreaterThan(0);

    let at = corner;
    for (let step = 1; at && at.column > 1 && step <= 40; step += 1) {
      at = await press(page, 'ArrowLeft', `ArrowLeft ${step}`);
      expect(await expectGridFocusNotObscured(page, `ArrowLeft ${step} (column ${at?.column})`)).toBe(true);
    }
    expect(at?.column, 'ArrowLeft reaches the column after Risk number').toBe(1);
    for (let step = 1; at && at.row > 2 && step <= 40; step += 1) {
      at = await press(page, 'ArrowUp', `ArrowUp ${step}`);
      expect(await expectGridFocusNotObscured(page, `ArrowUp ${step} (row ${at?.row})`)).toBe(true);
    }
    expect(at, 'ArrowUp reaches the first row').toMatchObject({ row: 2, column: 1 });
  });

  test('a missing assessment is the in-shell not-found, and Maya is refused before any read with nothing of the record', async ({ page }) => {
    // An analyst's unknown assessment renders the in-shell not-found, with no grid.
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(MISSING_ID));
    await expect(main(page).getByRole('heading', { level: 1, name: 'Page not found', exact: true })).toBeVisible();
    await expect(page).toHaveTitle('Page not found | IdamBox CSRM');
    await expect(grid(page)).toHaveCount(0);

    /*
     * Maya, an unrelated Requestor, holds no assessment:review, so the route's gate refuses her before any read (D-23;
     * 18-UI-SPEC pilot amendment 7): the real assessment and a missing one read the same, with the static title, the
     * permission state, no grid and nothing of the record.
     */
    await page.context().clearCookies();
    await signInAs(page, 'Secondary Requestor');
    const seen: string[] = [];
    for (const documentId of [fixture.documentId, MISSING_ID]) {
      await page.goto(risksPath(documentId));
      await expect(page).toHaveTitle('Risk Assessment Review | IdamBox CSRM');
      await expect(main(page).getByRole('alert')).toContainText('You don’t have permission to review this assessment');
      await expect(grid(page)).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(fixture.assessmentNumber);
      for (const riskNumber of fixture.riskNumbers) await expect(page.locator('body')).not.toContainText(riskNumber);
      seen.push(String(await main(page).innerText()));
    }
    expect(seen[0], 'the refused record reads exactly as a missing one').toBe(seen[1]);
  });
});

/*
 * 18-11 (18-UI-SPEC §3.2 to §3.4; D-12, D-13, D-15): the table's unsaved changes save in one request through the Server
 * Action, show as saved at once and persist; the save's Undo and Discard changes restore what they say. Every record is
 * the describe's own (D-29).
 */
test.describe('saving', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 5, title: `Risk table saving ${Date.now().toString(36)}` });
    } finally {
      await api.dispose();
    }
  });

  const statementCell = (page: Page, row = 0) => grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]').nth(row);

  /** Edits the first row's Risk statement by keyboard: Tab into the grid, across to the statement, Enter, type, Enter. */
  async function editFirstStatement(page: Page, text: string): Promise<void> {
    await focusBeforeGrid(page);
    await page.keyboard.press('Tab');
    expect(await press(page, 'ArrowRight', 'to the Risk statement')).toMatchObject({ row: 2, columnId: 'riskStatement' });
    await page.keyboard.press('Enter');
    const editor = grid(page).getByRole('textbox');
    await expect(editor).toBeFocused();
    await editor.fill(text);
    await page.keyboard.press('Enter');
    await expect(statementCell(page)).toContainText(text);
    await expect(statementCell(page).getByRole('img', { name: 'Unsaved change' })).toBeVisible();
  }

  test('Save changes sends one request, shows the saved toast, clears the markers and persists', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const statement = `Saved from the risk table ${Date.now().toString(36)}.`;
    await editFirstStatement(page, statement);

    const bar = main(page).locator('[data-slot="unsaved-changes-bar"]');
    await expect(bar).toHaveAttribute('data-state', 'open');
    await expect(bar).toContainText('1 unsaved change to 1 risk');

    const actions: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.headers()['next-action']) actions.push(request.url());
    });
    await bar.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved 1 change to 1 risk.', { exact: true })).toBeVisible();
    expect(actions, 'exactly one Server Action request carries the save').toHaveLength(1);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);
    await expect(bar).toHaveAttribute('data-state', 'closed');
    await expect(statementCell(page)).toContainText(statement);

    await page.reload();
    await expect(statementCell(page)).toContainText(statement);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);
  });
});

test.describe('saving: Undo and Discard changes', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 5, title: `Risk table undo ${Date.now().toString(36)}` });
    } finally {
      await api.dispose();
    }
  });

  const statementCell = (page: Page) => grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]').first();
  const toaster = (page: Page) => page.locator('[data-sonner-toaster]');

  async function editFirstStatement(page: Page, text: string): Promise<void> {
    await focusBeforeGrid(page);
    await page.keyboard.press('Tab');
    expect(await press(page, 'ArrowRight', 'to the Risk statement')).toMatchObject({ row: 2, columnId: 'riskStatement' });
    await page.keyboard.press('Enter');
    const editor = grid(page).getByRole('textbox');
    await expect(editor).toBeFocused();
    await editor.fill(text);
    await page.keyboard.press('Enter');
    await expect(statementCell(page)).toContainText(text);
  }

  test('the save’s Undo restores the old value, and it persists', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const original = String(await statementCell(page).innerText()).trim();
    await editFirstStatement(page, `Undone from the risk table ${Date.now().toString(36)}.`);
    await main(page).locator('[data-slot="unsaved-changes-bar"]').getByRole('button', { name: 'Save changes' }).click();
    const saved = toaster(page).locator('[data-sonner-toast]').filter({ hasText: 'Saved 1 change to 1 risk.' });
    await expect(saved).toBeVisible();
    await saved.getByRole('button', { name: 'Undo' }).click();
    await expect(statementCell(page)).toContainText(original);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);

    await page.reload();
    await expect(statementCell(page)).toContainText(original);
  });

  test('Discard changes asks nothing, and its toast’s Undo restores the change set', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const original = String(await statementCell(page).innerText()).trim();
    const typed = `Discarded from the risk table ${Date.now().toString(36)}.`;
    await editFirstStatement(page, typed);
    const bar = main(page).locator('[data-slot="unsaved-changes-bar"]');
    await bar.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(statementCell(page)).toContainText(original);
    await expect(bar).toHaveAttribute('data-state', 'closed');
    const discarded = toaster(page).locator('[data-sonner-toast]').filter({ hasText: 'Discarded 1 unsaved change.' });
    await expect(discarded).toBeVisible();
    await discarded.getByRole('button', { name: 'Undo' }).click();
    await expect(statementCell(page)).toContainText(typed);
    await expect(statementCell(page).getByRole('img', { name: 'Unsaved change' })).toBeVisible();
    await expect(bar).toHaveAttribute('data-state', 'open');
    await expect(bar).toContainText('1 unsaved change to 1 risk');
  });
});

/*
 * SC1 (18-UI-SPEC §14; D-13, D-16, D-17; UAT-055): on ten UAT-C-like risks, by keyboard alone from the grid's caption, the
 * treatment owner (X-40's person picker), the target date (typed `30/11/2026`) and the treatment status (the pick list),
 * each filled down the ten rows with Ctrl+Enter, then Ctrl+S: at most 80 key presses (a chord counts once), exactly one
 * bulk save request, and the toast `Saved 30 changes to 10 risks.`. Every record is the describe's own (D-29).
 */
test.describe('SC1 keyboard batch', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await riskTableUatC(api);
    } finally {
      await api.dispose();
    }
  });

  const column = (page: Page, columnId: string) => grid(page).locator(`[data-grid-cell][data-column-id="${columnId}"]`);

  test('ten risks’ treatment owner, target date and status take one keyboard pass and one save', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page).locator('tbody tr')).toHaveCount(10);

    let presses = 0;
    /** One key press, or one chord: a chord counts once. */
    const key = async (keys: string) => {
      presses += 1;
      await page.keyboard.press(keys);
    };
    const typeText = async (text: string) => {
      for (const character of text) await key(character);
    };
    /** Moves right until the active cell is the column's. */
    const across = async (columnId: string) => {
      for (let step = 0; step < 30 && (await focusedCell(page))?.columnId !== columnId; step += 1) await key('ArrowRight');
      expect((await focusedCell(page))?.columnId, `the active cell is in ${columnId}`).toBe(columnId);
    };

    // From the grid's caption (orchestrator amendment 4), the first arrow enters the first row.
    await main(page).locator('[data-slot="data-grid-caption"]').focus();
    await key('ArrowDown');
    expect(await focusedCell(page)).toMatchObject({ row: 2, columnId: 'riskNumber' });

    // Treatment owner: the column, Enter, `Ja`, the person, Ctrl+Enter to fill the ten.
    await across('treatmentOwner');
    await key('Control+Space');
    await key('Enter');
    const person = page.getByRole('combobox', { name: /· Suggested treatment owner$/ });
    await expect(person).toBeFocused();
    await typeText('Ja');
    const jane = page.getByRole('option', { name: 'Jane Doe', exact: true });
    await expect(jane).toBeVisible();
    const janeId = await jane.getAttribute('id');
    for (let step = 0; step < 20 && (await person.getAttribute('aria-activedescendant')) !== janeId; step += 1) await key('ArrowDown');
    await expect(person).toHaveAttribute('aria-activedescendant', String(janeId));
    await key('Control+Enter');
    await expect(column(page, 'treatmentOwner').filter({ hasText: 'Jane Doe' })).toHaveCount(10);

    // Target date: the next column, typed `30/11/2026`, Ctrl+Enter.
    await key('ArrowRight');
    expect((await focusedCell(page))?.columnId).toBe('targetDate');
    await key('Control+Space');
    await key('3');
    await expect(grid(page).getByRole('textbox')).toBeFocused();
    await typeText('0/11/2026');
    await key('Control+Enter');
    await expect(column(page, 'targetDate').filter({ hasText: '30 Nov 2026' })).toHaveCount(10);

    // Treatment status: two columns on, the pick list, `In Progress`, Ctrl+Enter.
    await across('treatmentStatus');
    await key('Control+Space');
    await key('Enter');
    const list = page.getByRole('listbox');
    await expect(list.getByRole('option', { name: 'Not Started', exact: true })).toHaveAttribute('aria-selected', 'true');
    await key('ArrowDown');
    await expect(list.getByRole('option', { name: 'In Progress', exact: true })).toHaveAttribute('aria-selected', 'true');
    await key('Control+Enter');
    await expect(column(page, 'treatmentStatus').filter({ hasText: 'In Progress' })).toHaveCount(10);

    const bar = main(page).locator('[data-slot="unsaved-changes-bar"]');
    await expect(bar).toContainText('30 unsaved changes to 10 risks');

    // Ctrl+S: one bulk save request, and the toast.
    const actions: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.headers()['next-action']) actions.push(request.url());
    });
    await key('Control+s');
    await expect(page.getByText('Saved 30 changes to 10 risks.', { exact: true })).toBeVisible();
    expect(actions, 'exactly one Server Action request carries the save').toHaveLength(1);
    expect(presses, 'SC1: at most 80 key presses, a chord counting once').toBeLessThanOrEqual(80);
    test.info().annotations.push({ type: 'SC1 key presses', description: String(presses) });
    console.log(`SC1_KEY_PRESSES ${presses}`);

    await page.reload();
    await expect(grid(page).locator('tbody tr')).toHaveCount(10);
    await expect(column(page, 'treatmentOwner').filter({ hasText: 'Jane Doe' })).toHaveCount(10);
    await expect(column(page, 'targetDate').filter({ hasText: '30 Nov 2026' })).toHaveCount(10);
    await expect(column(page, 'treatmentStatus').filter({ hasText: 'In Progress' })).toHaveCount(10);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);
  });
});

/*
 * 18-12 Task 4 (18-UI-SPEC §1.1, §3.1, §3.2, §3.7, pilot amendment 18; D-12, D-16): the change set is kept for the record
 * in the tab's session storage, so a reload and a move to the Overview and back keep it, and leaving the record asks
 * first; the bar withdraws selected rows through Phase 16's batch operation with one reason and Undo, never while a
 * selected row holds unsaved changes. Every record is the describe's own (D-29).
 */
test.describe('rows and persistence', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 5, title: `Risk table rows ${Date.now().toString(36)}` });
    } finally {
      await api.dispose();
    }
  });

  const statementCell = (page: Page, row = 0) => grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]').nth(row);
  const bar = (page: Page) => main(page).locator('[data-slot="unsaved-changes-bar"]');
  const toaster = (page: Page) => page.locator('[data-sonner-toaster]');

  async function editFirstStatement(page: Page, text: string): Promise<void> {
    await focusBeforeGrid(page);
    await page.keyboard.press('Tab');
    expect(await press(page, 'ArrowRight', 'to the Risk statement')).toMatchObject({ row: 2, columnId: 'riskStatement' });
    await page.keyboard.press('Enter');
    const editor = grid(page).getByRole('textbox');
    await expect(editor).toBeFocused();
    await editor.fill(text);
    await page.keyboard.press('Enter');
    await expect(statementCell(page)).toContainText(text);
  }

  /** Selects the first three rows by keyboard: the first row's number cell, Shift+Space, then Shift+ArrowDown twice. */
  async function selectFirstThreeRows(page: Page): Promise<void> {
    await main(page).locator('[data-slot="data-grid-caption"]').focus();
    await page.keyboard.press('ArrowDown');
    expect(await focusedCell(page)).toMatchObject({ row: 2, columnId: 'riskNumber' });
    await page.keyboard.press('Shift+Space');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(bar(page)).toContainText('3 selected');
  }

  test('a reload and a move to the Overview and back keep the unsaved changes, and leaving the record asks first', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const typed = `Kept for the session ${Date.now().toString(36)}.`;
    await editFirstStatement(page, typed);
    await expect(bar(page)).toContainText('1 unsaved change to 1 risk');

    // The browser's own unload warning may ask on reload; the kept change set survives it.
    page.once('dialog', (dialog) => void dialog.accept());
    await page.reload();
    await expect(statementCell(page)).toContainText(typed);
    await expect(statementCell(page).getByRole('img', { name: 'Unsaved change' })).toBeVisible();
    await expect(bar(page)).toContainText('1 unsaved change to 1 risk');

    // The record's own routes keep the set with no warning (§1.1): to the Overview by the local navigation, and back.
    const localNav = main(page).getByRole('navigation', { name: fixture.assessmentNumber });
    await localNav.getByRole('link', { name: 'Overview' }).click();
    await expect(page).toHaveURL(new RegExp(`/app/review/assessments/${fixture.documentId}$`));
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    // The Overview's own local navigation arrives with 18-17, so the way back is the browser's.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/app/review/assessments/${fixture.documentId}/risks$`));
    await expect(statementCell(page)).toContainText(typed);
    await expect(bar(page)).toContainText('1 unsaved change to 1 risk');

    // Leaving the record asks in 10 §6.3's dialog, in §1.1's words; Keep editing stays with the changes.
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Risk register', exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Leave this assessment?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('You have 1 unsaved change to risks. If you leave now, they’ll be lost.');
    await expect(dialog.getByRole('button', { name: 'Leave assessment' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep editing' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/app/review/assessments/${fixture.documentId}/risks$`));
    await expect(statementCell(page)).toContainText(typed);

    // Discarding leaves nothing to keep: a reload shows the stored statement.
    await bar(page).getByRole('button', { name: 'Discard changes' }).click();
    await page.reload();
    await expect(statementCell(page)).not.toContainText(typed);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);
  });

  test('three selected rows are withdrawn with one reason and no confirmation, and Undo brings them back', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page).locator('tbody tr')).toHaveCount(5);
    const [first] = fixture.riskNumbers;

    // With an unsaved change on a selected row, withdrawing is replaced by its line (§3.2).
    await editFirstStatement(page, `Held back the withdrawal ${Date.now().toString(36)}.`);
    await selectFirstThreeRows(page);
    await expect(bar(page)).toContainText(`Save or discard the changes to ${first} first.`);
    await expect(bar(page).getByRole('button', { name: 'Withdraw 3 risks' })).toHaveCount(0);
    await bar(page).getByRole('button', { name: 'Discard changes' }).click();

    await selectFirstThreeRows(page);
    await bar(page).getByRole('button', { name: 'Withdraw 3 risks' }).click();
    const form = page.getByRole('form', { name: 'Withdraw 3 risks' });
    await expect(form).toBeVisible();
    await expect(form.getByLabel('Reason for withdrawing')).toBeFocused();
    await form.getByLabel('Reason for withdrawing').fill('Merged into a broader risk');
    await form.getByRole('button', { name: 'Withdraw 3 risks' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    const withdrawn = toaster(page).locator('[data-sonner-toast]').filter({ hasText: '3 risks withdrawn.' });
    await expect(withdrawn).toBeVisible();
    await expect(grid(page).locator('tbody tr')).toHaveCount(2);
    await expect(grid(page)).not.toContainText(String(first));

    await withdrawn.getByRole('button', { name: 'Undo' }).click();
    await expect(toaster(page).getByText('Withdrawal undone. 3 risks are back in the assessment.', { exact: true })).toBeVisible();
    await expect(grid(page).locator('tbody tr')).toHaveCount(5);
    await page.reload();
    await expect(grid(page).locator('tbody tr')).toHaveCount(5);
  });
});

/*
 * 18-13 Task 1 (18-UI-SPEC §3.6, §11, §14 SC2; D-18, D-19, D-22; F-W19; UAT-056, UAT-057): ten copied rows read as rows
 * and columns in both flavours, with names, `30/11/2026` dates and labels and no ids; a 3 × 4 Excel-shaped range pastes in
 * through the preview, which holds at 375 with its `Show` segments stacked, and no paste is offered at 375; the paste,
 * applied and saved, persists. Every record is the describe's own (D-29).
 */
test.describe('SC2 copy and paste', () => {
  let copied: RiskTableAssessment;
  let pasted: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(420_000);
    const api = await playwright.request.newContext();
    try {
      copied = await createRiskTableAssessment(api, { risks: 10, title: `Risk table copy ${Date.now().toString(36)}`, fields: { targetDate: '2026-11-30' } });
      // Only the two added risks show, both rated Low, so a pasted `high` departs from the derived rating.
      pasted = await createRiskTableAssessment(api, {
        risks: 4,
        title: `Risk table paste ${Date.now().toString(36)}`,
        fields: { inherentLikelihood: 'Rare', highestInherentConsequence: 'Minor' },
        withdrawDraftRisks: true,
      });
    } finally {
      await api.dispose();
    }
  });

  const column = (page: Page, columnId: string) => grid(page).locator(`[data-grid-cell][data-column-id="${columnId}"]`);
  const announcer = (page: Page) => main(page).locator('[data-slot="risk-table-announcer"]');
  const preview = (page: Page) => page.getByRole('dialog', { name: /^Paste \d+ rows? by \d+ columns?$/ });

  /* UAT-057's range as Excel puts it on the clipboard: a header row, then three rows from the first risk, the third past the end. */
  const STATEMENTS = ['Payroll files are signed before release (pasted).', 'The shared administrator account is removed (pasted).', 'Supplier access is reviewed every month (pasted).'];
  const RANGE = [
    ['Risk statement', 'Inherent rating', 'Residual rating', 'Treatment owner'],
    [STATEMENTS[0]!, 'high', '', 'Jane Doe'],
    [STATEMENTS[1]!, '', '', 'Jane Doe'],
    [STATEMENTS[2]!, '', '', 'Jane Doe'],
  ];
  const excelRange = {
    text: RANGE.map((row) => `${row.join('\t')}\r\n`).join(''),
    html: `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><body><table>${RANGE.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</table></body></html>`,
  };

  test('ten copied rows read as rows and columns in both flavours, with names, dates and labels and no ids', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await grantClipboard(page.context());
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(copied.documentId));
    await expect(grid(page).locator('tbody tr')).toHaveCount(10);

    await main(page).locator('[data-slot="data-grid-caption"]').focus();
    await page.keyboard.press('ArrowDown');
    expect(await focusedCell(page)).toMatchObject({ row: 2, columnId: 'riskNumber' });
    await page.keyboard.press('Control+A');
    await page.keyboard.press('ControlOrMeta+C');
    await expect(announcer(page)).toHaveText(/^Copied 10 rows by \d+ columns\.$/);

    const { text, html } = await readCopiedFlavours(page);
    const lines = text.split('\r\n');
    expect(lines.at(-1), 'every row ends with CRLF').toBe('');
    const [header, ...rows] = lines.slice(0, -1);
    expect(rows, 'a header row, then the ten rows').toHaveLength(10);
    expect(header?.split('\t').slice(0, 3)).toEqual(['Risk number', 'Risk statement', 'Risk type']);
    const width = header!.split('\t').length;
    for (const row of rows) {
      const cells = row.split('\t');
      expect(cells, 'each row has a cell per column').toHaveLength(width);
      expect(copied.riskNumbers).toContain(cells[0]);
      expect(cells.some((cell) => ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].includes(cell)), 'a likelihood label').toBe(true);
    }
    // The risks the fixture added name Jane Doe as their owner and carry the target date (the draft's own carry neither).
    const owned = rows.filter((row) => row.split('\t').includes('Jane Doe'));
    expect(owned.length, 'the added risks by their owner’s name').toBeGreaterThanOrEqual(8);
    for (const row of owned) expect(row.split('\t'), 'the target date as Excel reads a date').toContain('30/11/2026');
    expect(text, 'no id is copied').not.toMatch(/\b[a-z0-9]{24}\b/);
    expect(text).not.toContain(copied.documentId);

    expect(html).toContain('<html xmlns:x="urn:schemas-microsoft-com:office:excel">');
    expect(html).toContain('<th');
    expect(html).toContain('x:num="46356"');
    expect(html).toContain("mso-number-format:'dd\\/mm\\/yyyy'");
    expect(html).toContain("mso-number-format:'\\@'");
    expect((html.match(/<tr>/g) ?? []).length, 'the header row and ten rows').toBe(11);
    expect(html).toContain('Jane Doe');
    expect(html, 'no id is copied').not.toMatch(/\b[a-z0-9]{24}\b/);
  });

  test('a 3 × 4 Excel range previews, holds at 375, and once applied and saved persists', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(pasted.documentId));
    await expect(grid(page).locator('tbody tr')).toHaveCount(2);
    await column(page, 'riskStatement').first().click();
    expect(await focusedCell(page)).toMatchObject({ row: 2, columnId: 'riskStatement' });
    await pasteExcelRange(page, excelRange);

    const dialog = preview(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Paste 3 rows by 4 columns' })).toBeVisible();
    await expect(dialog).toContainText('Matched by column headers.');
    await expect(dialog).toContainText('1 new risk will be added for the rows past the end.');
    await expect(dialog.getByText('Pasted as “high”', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('Reason for the override')).toBeVisible();
    await expect(dialog.getByRole('rowheader', { name: /^New risk 1 · / }).first()).toBeVisible();
    await expect(dialog.getByRole('radiogroup', { name: 'Show' })).toBeVisible();
    // The rating that departs from the derived one needs a reason, so it needs attention until one is given.
    await expect(dialog.getByRole('button', { name: 'Apply paste' })).toHaveCount(0);
    await expect(dialog).toContainText('Nothing is applied until you choose.');

    // F-W19: the preview left open as the window narrows to 375 causes no horizontal overflow; `Show` stacks.
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoHorizontalOverflow(page, 'the paste preview at 375');
    const segments = dialog.getByRole('radio');
    await expect(segments).toHaveCount(2);
    const [all, attention] = [await segments.nth(0).boundingBox(), await segments.nth(1).boundingBox()];
    expect(all && attention && attention.y >= all.y + all.height - 1, 'the Show segments stack one per row').toBe(true);
    await dialog.getByRole('button', { name: 'Cancel paste' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);

    // §11: below 768px no paste is offered. The grid's scroller is hidden there, so no cell can take focus and a paste
    // reaches no grid; the width gate in openPaste is the unit case's (risk-table-saving.test.tsx; TE-01).
    // Read by selector, not by role: a hidden grid leaves the accessibility tree, so a role locator finds no cell at all.
    const firstStatement = main(page).locator('[role="grid"] [data-grid-cell][data-column-id="riskStatement"]').first();
    await expect(firstStatement, 'at 375 the grid stays in the page').toBeAttached();
    await expect(firstStatement, 'at 375 the grid’s cells are hidden').toBeHidden();
    await firstStatement.evaluate((cell) => (cell as HTMLElement).focus());
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-grid-cell]'))), 'at 375 no grid cell holds focus').toBe(false);
    await pasteExcelRange(page, excelRange, main(page));
    await page.waitForTimeout(1_000);
    await expect(preview(page)).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'the risks at 375 after a paste');

    // Back at 1440: the reason given, `Apply paste` adds the changes unsaved; Save changes saves them in one request.
    await page.setViewportSize({ width: 1440, height: 900 });
    await column(page, 'riskStatement').first().click();
    await pasteExcelRange(page, excelRange);
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Reason for the override').fill('Payment files reach an external bank');
    await dialog.getByRole('button', { name: 'Apply paste' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await focusedCell(page), 'focus is on the first changed cell').toMatchObject({ row: 2, columnId: 'riskStatement' });
    const bar = main(page).locator('[data-slot="unsaved-changes-bar"]');
    await expect(bar).toContainText(/unsaved changes to 3 risks/);
    await expect(grid(page).locator('tbody tr')).toHaveCount(3);
    await bar.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText(/^Saved \d+ changes to 3 risks\.$/)).toBeVisible();

    await page.reload();
    await expect(grid(page).locator('tbody tr')).toHaveCount(3);
    for (const statement of STATEMENTS) await expect(column(page, 'riskStatement').filter({ hasText: statement })).toHaveCount(1);
    await expect(column(page, 'treatmentOwner').filter({ hasText: 'Jane Doe' })).toHaveCount(3);
    const overridden = grid(page).locator('tbody tr').filter({ hasText: STATEMENTS[0]! });
    await expect(overridden.locator('[data-column-id="inherentRating"]')).toContainText('High');
  });
});

/*
 * 18-13 Task 3 (18-UI-SPEC §3.5, §3.6, §14 SC3; D-14, D-19; UI Considerations: partial, paste with invalid cells; two
 * analysts on one risk): a paste with one invalid cell waits for a choice, and nothing is applied until it is made; two
 * analysts who change the same cell of one risk see a conflict rather than a silent overwrite, while different fields of
 * that risk save without one. Each test has its own fixture (D-29).
 */
test.describe('SC3 invalid paste and two analysts', () => {
  let held: RiskTableAssessment;
  let shared: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(420_000);
    const api = await playwright.request.newContext();
    try {
      held = await createRiskTableAssessment(api, { risks: 5, title: `Risk table held paste ${Date.now().toString(36)}`, withdrawDraftRisks: true });
      // Every added risk's residual stage rates Low whichever of Rare to Likely its likelihood takes, so the analysts'
      // likelihoods change no rating: one cell conflicts, not two.
      shared = await createRiskTableAssessment(api, {
        risks: 3,
        title: `Risk table two analysts ${Date.now().toString(36)}`,
        fields: { residualLikelihood: 'Likely', highestResidualConsequence: 'Insignificant' },
        withdrawDraftRisks: true,
      });
    } finally {
      await api.dispose();
    }
  });

  const column = (page: Page, columnId: string) => grid(page).locator(`[data-grid-cell][data-column-id="${columnId}"]`);
  const preview = (page: Page) => page.getByRole('dialog', { name: /^Paste \d+ rows? by \d+ columns?$/ });
  const bar = (page: Page) => main(page).locator('[data-slot="unsaved-changes-bar"]');
  const cellLine = (page: Page) => main(page).locator('[data-slot="risk-table-cell-line"]');

  /* Twelve cells from the first risk's Suggested treatment owner: owner, target date, resolve date and status, with one date that is no date. */
  const TWELVE = [
    ['Jane Doe', '30/11/2026', '15/12/2026', 'In Progress'],
    ['Jane Doe', '30/11/2026', '31/02/2026', 'In Progress'],
    ['Jane Doe', '30/11/2026', '15/12/2026', 'In Progress'],
  ];
  const twelve = { text: TWELVE.map((row) => `${row.join('\t')}\r\n`).join('') };

  test('one invalid cell holds the paste for a choice, Cancel paste changes nothing, and the valid changes apply', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(held.documentId));
    await expect(grid(page).locator('tbody tr')).toHaveCount(3);
    const start = column(page, 'treatmentOwner').first();
    await start.click();
    expect(await focusedCell(page)).toMatchObject({ row: 2, columnId: 'treatmentOwner' });

    await pasteExcelRange(page, twelve);
    const dialog = preview(page);
    await expect(dialog.getByRole('heading', { name: 'Paste 3 rows by 4 columns' })).toBeVisible();
    await expect(dialog).toContainText(/Placed from RSK-\S+ · Suggested treatment owner, by position\./);
    await expect(dialog.getByText('12 changes to 3 risks · 1 cell needs attention', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Enter a date as dd/mm/yyyy, for example 30/11/2026.', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Apply the 11 valid changes' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Apply paste' }), 'no Apply paste primary while an error exists').toHaveCount(0);
    await expect(dialog.getByText('Nothing is applied until you choose.', { exact: true })).toBeVisible();
    await dialog.getByRole('radio', { name: 'Needs attention (1)' }).click();
    await expect(dialog.getByRole('rowheader')).toHaveCount(1);

    await dialog.getByRole('button', { name: 'Cancel paste' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' }), 'Cancel paste changes nothing').toHaveCount(0);
    await expect(bar(page)).toHaveAttribute('data-state', 'closed');

    await start.click();
    await pasteExcelRange(page, twelve);
    await preview(page).getByRole('button', { name: 'Apply the 11 valid changes' }).click();
    await expect(preview(page)).toHaveCount(0);
    await expect(bar(page)).toContainText('11 unsaved changes to 3 risks');
    await expect(column(page, 'targetDate').filter({ hasText: '30 Nov 2026' })).toHaveCount(3);
    await expect(column(page, 'treatmentResolveDate').filter({ hasText: '15 Dec 2026' })).toHaveCount(2);
  });

  test('two analysts on one risk: the later save of the same cell conflicts, names who saved it, and keeps mine; other fields save cleanly', async ({ browser }) => {
    test.setTimeout(240_000);
    const bobContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const samContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const bob = await bobContext.newPage();
      const sam = await samContext.newPage();
      await signInAs(bob, 'Security Analyst');
      await signInAs(sam, 'Second Security Analyst');
      await bob.goto(risksPath(shared.documentId));
      await sam.goto(risksPath(shared.documentId));
      await expect(grid(bob).locator('tbody tr')).toHaveCount(1);
      await expect(grid(sam).locator('tbody tr')).toHaveCount(1);
      const number = (await column(bob, 'riskNumber').first().textContent())?.trim() ?? '';
      expect(number).toMatch(/^RSK-/);
      const rowOf = (page: Page) => grid(page).locator('tbody tr').filter({ has: page.locator('[data-column-id="riskNumber"]', { hasText: number }) });

      /** Types a value into one cell of the risk's row: a printable key starts the edit (its editor loads on demand), Enter commits. */
      const typeInto = async (page: Page, columnId: string, text: string) => {
        await rowOf(page).locator(`[data-column-id="${columnId}"]`).click();
        await page.keyboard.press(text.slice(0, 1));
        await expect(grid(page).getByRole('textbox')).toBeFocused();
        await page.keyboard.type(text.slice(1));
        await page.keyboard.press('Enter');
        await expect(rowOf(page).locator(`[data-column-id="${columnId}"]`).getByRole('img', { name: 'Unsaved change' })).toBeVisible();
      };

      await typeInto(bob, 'residualLikelihood', 'Rare');
      await typeInto(sam, 'residualLikelihood', 'Unlikely');
      await bar(sam).getByRole('button', { name: 'Save changes' }).click();
      await expect(sam.getByText('Saved 1 change to 1 risk.', { exact: true })).toBeVisible();

      await bar(bob).getByRole('button', { name: 'Save changes' }).click();
      const alert = main(bob).locator('[data-slot="risk-table-save-alert"]');
      await expect(alert.getByText('1 change conflicts with newer saves', { exact: true })).toBeVisible();
      await rowOf(bob).locator('[data-column-id="residualLikelihood"]').click();
      await expect(cellLine(bob)).toContainText(/Yours: Rare · Theirs: Unlikely, saved by Sam\b/);
      await expect(cellLine(bob)).toContainText(/saved by Sam[^\n]* \d{1,2} [A-Z][a-z]{2} \d{4}/);
      await cellLine(bob).getByRole('button', { name: 'Keep mine' }).click();
      await expect(alert).toContainText('All conflicts resolved. Save changes when ready.');
      await bar(bob).getByRole('button', { name: 'Save changes' }).click();
      await expect(bob.getByText('Saved 1 change to 1 risk.', { exact: true })).toBeVisible();
      await bob.reload();
      await expect(rowOf(bob).locator('[data-column-id="residualLikelihood"]')).toContainText('Rare');

      // A different field of the same risk saves without a conflict, whichever analyst saves first.
      await sam.reload();
      await expect(grid(sam).locator('tbody tr')).toHaveCount(1);
      await rowOf(sam).locator('[data-column-id="riskStatement"]').click();
      await sam.keyboard.press('Enter');
      await grid(sam).getByRole('textbox').fill(`Changed by the second analyst ${Date.now().toString(36)}.`);
      await sam.keyboard.press('Enter');
      await typeInto(bob, 'targetDate', '30/11/2026');
      await bar(sam).getByRole('button', { name: 'Save changes' }).click();
      await expect(sam.getByText('Saved 1 change to 1 risk.', { exact: true })).toBeVisible();
      await bar(bob).getByRole('button', { name: 'Save changes' }).click();
      await expect(bob.getByText('Saved 1 change to 1 risk.', { exact: true })).toBeVisible();
      await expect(main(bob).locator('[data-slot="risk-table-save-alert"]')).toHaveCount(0);
      await bob.reload();
      await expect(rowOf(bob).locator('[data-column-id="targetDate"]')).toContainText('30 Nov 2026');
      await expect(rowOf(bob).locator('[data-column-id="riskStatement"]')).toContainText('Changed by the second analyst');
    } finally {
      await bobContext.close();
      await samContext.close();
    }
  });
});

test.describe('views and columns', () => {
  let views: RiskTableAssessment;
  /* Four risks of the run's own (D-29): three rated High residually (Possible × Major), one Low (Rare × Minor). */
  const RISKS: readonly Record<string, string>[] = [
    { riskStatement: 'Payroll files are released unsigned (V1).', riskCause: 'Weak access reviews', residualLikelihood: 'Possible', highestResidualConsequence: 'Major', targetDate: '2026-12-15' },
    { riskStatement: 'Backups are not tested (V2).', residualLikelihood: 'Possible', highestResidualConsequence: 'Major', targetDate: '2026-11-20' },
    { riskStatement: 'A guest network reaches the printers (V3).', residualLikelihood: 'Rare', highestResidualConsequence: 'Minor', targetDate: '2026-10-01' },
    { riskStatement: 'A supplier keeps access after the contract ends (V4).', residualLikelihood: 'Possible', highestResidualConsequence: 'Major', targetDate: '2027-01-10' },
  ];

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(420_000);
    const api = await playwright.request.newContext();
    try {
      views = await createRiskTableAssessment(api, { risks: RISKS.length, add: RISKS.length, title: `Risk table views ${Date.now().toString(36)}`, fieldsFor: (index) => RISKS[index] ?? {}, withdrawDraftRisks: true });
    } finally {
      await api.dispose();
    }
  });

  /*
   * TE-02 (17.2 ruling 38): each run saves its view under its own name, so a retry or a repeat never meets
   * SAVED_VIEW_NAME_TAKEN, and the describe deletes what it saved, so Bob's `Your views` is left as it was found.
   */
  const savedViewNames: string[] = [];
  test.afterAll(async ({ request }) => {
    await deleteOwnSavedViews(request, 'Bob', savedViewNames);
  });

  /* The rows in order, by the marker each fixture statement ends with. */
  const shownMarkers = async (page: Page) => (await grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]').allInnerTexts())
    .map((text) => /\((V\d)\)/.exec(text)?.[1] ?? text);
  const viewPill = (page: Page) => main(page).getByRole('button', { name: /^View: / });

  test('a filter, a sort and a search live in the address, and a saved view reopens as the last one used', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(views.documentId));
    await expect(grid(page)).toBeVisible();
    // Standard orders by risk number, as Strapi compares them (code units), so the unsorted steps compare as sets.
    await expect.poll(async () => (await shownMarkers(page)).sort()).toEqual(['V1', 'V2', 'V3', 'V4']);

    // Residual rating: High, through the column's menu and its filter's checklist.
    await grid(page).getByRole('columnheader').getByRole('button', { name: 'Residual rating', exact: true }).click();
    await page.getByRole('menu', { name: 'Residual rating' }).getByRole('menuitem', { name: 'Filter' }).click();
    const filter = page.getByRole('dialog', { name: 'Residual rating' });
    await filter.getByRole('checkbox', { name: 'High', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(filter).toHaveCount(0);
    await expect(main(page).getByText('Residual rating: High', { exact: true })).toBeVisible();
    await expect.poll(async () => (await shownMarkers(page)).sort()).toEqual(['V1', 'V2', 'V4']);

    // Sorted by Target date, then searched for `access` (the statement, or here the cause).
    await grid(page).getByRole('button', { name: 'Sort by Target date' }).click();
    await expect.poll(() => shownMarkers(page)).toEqual(['V2', 'V1', 'V4']);
    await main(page).getByRole('searchbox', { name: 'Search risks' }).fill('access');
    await expect.poll(() => shownMarkers(page)).toEqual(['V1', 'V4']);
    await expect.poll(() => {
      const url = new URL(page.url());
      return ['filter', 'sort', 'q'].every((name) => url.searchParams.has(name));
    }, { message: 'the address holds the filter, the sort and the search' }).toBe(true);

    // A reload opens the exact set, applied on the server for the first render.
    await page.reload();
    await expect(grid(page)).toBeVisible();
    expect(await shownMarkers(page)).toEqual(['V1', 'V4']);
    await expect(main(page).getByText('Residual rating: High', { exact: true })).toBeVisible();

    // TE-06: under a filter, a sort and a search, the shared row reader opens Standard rather than read the two rows shown.
    const narrowed = page.url();
    const rows = await riskRowsOf(page, views.documentId);
    expect(rows.map((row) => /\((V\d)\)/.exec(row.text)?.[1]).sort(), 'riskRowsOf reads every active risk, not the narrowed rows').toEqual(['V1', 'V2', 'V3', 'V4']);
    await page.goto(narrowed);
    await expect.poll(() => shownMarkers(page)).toEqual(['V1', 'V4']);

    // Save as new view: `High risks by date`, named for this run (TE-02).
    const viewName = `High risks by date ${Date.now().toString(36)}`;
    savedViewNames.push(viewName);
    await viewPill(page).click();
    await page.getByRole('menuitem', { name: 'Save as new view' }).click();
    const dialog = page.getByRole('dialog', { name: 'Save as new view' });
    await dialog.getByRole('textbox', { name: 'View name' }).fill(viewName);
    await dialog.getByRole('button', { name: 'Save view' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(viewPill(page)).toContainText(`View: ${viewName}`);
    await expect.poll(() => new URL(page.url()).searchParams.has('view')).toBe(true);

    // With no parameters the remembered view opens (§5.2), its filter and sort, and no search.
    await page.goto(risksPath(views.documentId));
    await expect(viewPill(page)).toContainText(`View: ${viewName}`);
    await expect.poll(() => shownMarkers(page)).toEqual(['V2', 'V1', 'V4']);

    // Treatment plan: its columns, Risk number first.
    await viewPill(page).click();
    await page.getByRole('menuitemradio', { name: 'Treatment plan' }).click();
    await expect(viewPill(page)).toHaveText(/View: Treatment plan/);
    await expect.poll(() => grid(page).locator('th[data-header-id]').evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-header-id')))).toEqual([
      'riskNumber', 'riskStatement', 'residualRating', 'treatmentAction', 'treatmentPlan', 'treatmentOwner', 'targetDate', 'treatmentResolveDate', 'treatmentStatus', 'mitigationControls',
    ]);
  });

  test('Withdrawn shows only the withdrawn risks, read-only with their Status', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(`${risksPath(views.documentId)}?show=withdrawn`);
    await expect(grid(page)).toBeVisible();
    const show = main(page).getByRole('radiogroup', { name: 'Show' });
    await expect(show.getByRole('radio', { name: /^Withdrawn \(\d+\)$/ })).toBeChecked();
    await expect(show.getByRole('radio', { name: 'Active (4)' })).not.toBeChecked();
    await expect(grid(page)).toHaveAttribute('aria-readonly', 'true');
    await expect(grid(page).locator('th[data-header-id="status"]')).toHaveCount(1);
    await expect(grid(page).locator('[data-grid-cell][data-column-id="status"]').first()).toContainText('Reason: “Outside this risk table test”');
    expect((await shownMarkers(page)).filter((marker) => /^V\d$/.test(marker))).toEqual([]);
    await expect(main(page).getByRole('button', { name: 'Add row' })).toHaveCount(0);
  });

  /*
   * WR-03 (E-10; 18-17 ruling 18): an old address for a withdrawn risk, the Overview's `?risks=withdrawn` with the risk's
   * card fragment, opens the Risks route's Withdrawn view on that risk's sheet. The Overview's forward runs in the
   * browser so the fragment survives; this is the real streaming path, which no unit case can reach.
   */
  test('the old address ?risks=withdrawn#risk-{id} opens Withdrawn on that withdrawn risk’s sheet', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(`${risksPath(views.documentId)}?show=withdrawn`);
    const row = grid(page).locator('tbody tr[data-row-id]').first();
    await expect(row, 'the run’s draft risks are withdrawn').toBeAttached();
    const riskId = String(await row.getAttribute('data-row-id'));
    const riskNumber = (await row.getByRole('rowheader').innerText()).trim().split(/\s+/)[0] ?? '';
    expect(riskNumber).toMatch(/^RSK-/);

    await page.goto(`/app/review/assessments/${encodeURIComponent(views.documentId)}?risks=withdrawn#risk-${encodeURIComponent(riskId)}`);
    await expect(page).toHaveURL((url) => url.pathname === risksPath(views.documentId) && url.searchParams.get('show') === 'withdrawn');
    const sheet = page.getByRole('dialog', { name: riskNumber, exact: true });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { level: 2, name: riskNumber, exact: true })).toBeVisible();
    await expect(sheet.locator('[data-risk-card]')).toBeVisible();
  });

  test('at 768 the views menu and a filter open within the page, and at 375 the address still narrows the cards', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(risksPath(views.documentId));
    await expect(grid(page)).toBeVisible();
    await viewPill(page).click();
    await expect(page.getByRole('menu', { name: /^View: / })).toBeVisible();
    await expectNoHorizontalOverflow(page, '768 with the views menu open');
    await page.keyboard.press('Escape');
    await grid(page).getByRole('columnheader').getByRole('button', { name: 'Risk statement', exact: true }).click();
    await page.getByRole('menu', { name: 'Risk statement' }).getByRole('menuitem', { name: 'Filter' }).click();
    await expect(page.getByRole('dialog', { name: 'Risk statement' })).toBeVisible();
    await expectNoHorizontalOverflow(page, '768 with a filter popover open');
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${risksPath(views.documentId)}?filter=residualRating:oneOf:High`);
    const cards = main(page).getByRole('list', { name: 'Risks' }).getByRole('listitem');
    await expect(cards).toHaveCount(3);
    await expect(main(page).getByRole('button', { name: /^View: / })).toBeHidden();
    await expect(main(page).getByRole('button', { name: 'Columns' })).toBeHidden();
    await expect(main(page).locator('[data-slot="risk-table-column-menu-button"]:visible')).toHaveCount(0);
    await expect(main(page).getByRole('searchbox', { name: 'Search risks' })).toBeVisible();
    await expectNoHorizontalOverflow(page, '375 with the address narrowing the cards');
  });
});

/*
 * 18-15 (18-UI-SPEC §6; D-06, D-14, D-27; X-13; F-B19, F-W19): each risk's card opens as the table's detail sheet, from
 * Enter on its Risk number or the address `?risk={risk number}`, with every per-risk surface; it saves with its own Save
 * and the row follows; Alt+ArrowDown moves in the table's order; Close returns focus to the row's number cell. At 375
 * the sheet is full screen with no page overflow.
 */
test.describe('detail sheet', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 3, title: `Risk table sheet ${Date.now().toString(36)}` });
    } finally {
      await api.dispose();
    }
  });

  const statementCell = (page: Page, row = 0) => grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]').nth(row);
  const numberOf = async (page: Page, row = 0) => (await grid(page).locator('[data-grid-cell][data-column-id="riskNumber"]').nth(row).innerText()).trim();
  const sheet = (page: Page, riskNumber: string) => page.getByRole('dialog', { name: riskNumber, exact: true });
  /* The seeded released assessment's Risks route, read-only (never changed). */
  async function openReleasedRisks(page: Page): Promise<Locator> {
    await page.goto(`/app/review/assessments?q=${RELEASED_ASSESSMENT}`);
    const link = main(page).getByRole('link', { name: RELEASED_ASSESSMENT, exact: true }).filter({ visible: true }).first();
    await expect(link).toBeVisible();
    await page.goto(`${String(await link.getAttribute('href'))}/risks`);
    await expect(grid(page)).toHaveAttribute('aria-readonly', 'true');
    return main(page);
  }

  test('Enter on a Risk number opens its card, which saves with its own Save; Alt+ArrowDown moves on; Close returns focus to the number', async ({ page }) => {
    test.setTimeout(180_000);
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const first = await numberOf(page, 0);
    const second = await numberOf(page, 1);

    await focusBeforeGrid(page);
    expect(await press(page, 'Tab', 'Tab enters')).toMatchObject({ row: 2, columnId: 'riskNumber' });
    await page.keyboard.press('Enter');
    const opened = sheet(page, first);
    await expect(opened).toBeVisible();
    await expect(opened.getByRole('heading', { level: 2, name: first })).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`[?&]risk=${first}(&|#|$)`));
    // The card's sections, as on the Overview.
    await expect(opened.getByRole('heading', { name: 'Mitigation controls', level: 3 })).toBeVisible();
    await expect(opened.getByRole('button', { name: 'Add mitigation control' })).toBeVisible();

    const statement = `Saved from the detail sheet ${Date.now().toString(36)}.`;
    await opened.getByRole('textbox', { name: 'Risk statement' }).fill(statement);
    await opened.getByRole('button', { name: 'Save risk' }).click();
    await expect(opened.getByText(/Risk saved at/)).toBeVisible();

    await page.keyboard.press('Alt+ArrowDown');
    await expect(sheet(page, second)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`[?&]risk=${second}(&|#|$)`));

    await sheet(page, second).getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page, second)).toHaveCount(0);
    await expect.poll(() => focusedCell(page)).toMatchObject({ row: 3, columnId: 'riskNumber' });
    await expect(page).not.toHaveURL(/[?&]risk=/);
    // The sheet's save updated the row (the modal sheet hid the grid from the accessibility tree while open).
    const savedRow = grid(page).locator('tr', { has: page.getByRole('rowheader', { name: first }) });
    await expect(savedRow.locator('[data-column-id="riskStatement"]')).toContainText(statement);
    await page.reload();
    await expect(savedRow.locator('[data-column-id="riskStatement"]')).toContainText(statement);
  });

  /*
   * 16-UI-SPEC §5 and §6.3 on the Risks route (18-16): an act in the sheet, and its Undo, keep the page behind the sheet
   * where the analyst left it, so closing the sheet returns them to their place in the table. The sheet's address
   * (`?risk=`) moves in place; the act's refreshed page must not count as a new page and move the page to its top. The
   * window is made short, so the page scrolls and a move to its top shows. The withdrawal is undone, so the fixture keeps
   * its three active risks.
   */
  test('an act in the sheet, and its Undo, keep the page behind the sheet in place', async ({ page }) => {
    test.setTimeout(180_000);
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 1440, height: 400 });
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const third = await numberOf(page, 2);
    await focusBeforeGrid(page);
    expect(await press(page, 'Tab', 'Tab enters')).toMatchObject({ row: 2, columnId: 'riskNumber' });
    expect(await press(page, 'ArrowDown', 'ArrowDown')).toMatchObject({ row: 3, columnId: 'riskNumber' });
    expect(await press(page, 'ArrowDown', 'ArrowDown')).toMatchObject({ row: 4, columnId: 'riskNumber' });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.keyboard.press('Enter');
    const opened = sheet(page, third);
    await expect(opened).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`[?&]risk=${third}(&|#|$)`));
    const place = await page.evaluate(() => window.scrollY);
    expect(place, 'the page behind the sheet is scrolled from its top').toBeGreaterThan(0);
    // Every scroll of the page from here on is recorded.
    await page.evaluate(() => {
      const scrolls: number[] = [];
      (window as unknown as { __placeScrolls: number[] }).__placeScrolls = scrolls;
      addEventListener('scroll', () => scrolls.push(Math.round(scrollY)));
    });
    const scrolls = () => page.evaluate(() => (window as unknown as { __placeScrolls: number[] }).__placeScrolls);
    const kept = (text: string) => page.locator('[data-sonner-toast]:not([data-removed="true"])').filter({ hasText: text });

    await opened.getByRole('button', { name: `Withdraw risk ${third}`, exact: true }).click();
    const form = page.getByRole('form', { name: `Withdraw ${third}` });
    await form.getByRole('textbox', { name: 'Reason for withdrawing' }).fill('Withdrawn to check that the page keeps its place.');
    await form.getByRole('button', { name: 'Withdraw risk', exact: true }).click();
    const withdrawn = kept(`${third} withdrawn.`);
    await expect(withdrawn).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await scrolls(), 'the withdrawal’s refreshed page never moves the page behind the sheet to its top').not.toContain(0);
    expect(await page.evaluate(() => window.scrollY), 'the page behind the sheet stays where it was').toBe(place);

    await withdrawn.hover();
    await withdrawn.getByRole('button', { name: 'Undo' }).click();
    await page.mouse.move(0, 0);
    await expect(kept(`Withdrawal undone. ${third} is back in the assessment.`)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await scrolls(), 'the Undo’s refreshed page never moves the page behind the sheet to its top').not.toContain(0);
    expect(await page.evaluate(() => window.scrollY), 'the page behind the sheet stays where it was after Undo').toBe(place);

    await opened.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(opened).toHaveCount(0);
    await expect(grid(page).locator('tbody tr')).toHaveCount(3);
  });

  test('the address ?risk= opens the sheet on arrival, and a part hash lands inside it', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const first = await numberOf(page, 0);
    const documentId = await grid(page).locator('tr[data-row-id]').first().getAttribute('data-row-id');
    expect(documentId).toBeTruthy();

    await page.goto(`${risksPath(fixture.documentId)}?risk=${encodeURIComponent(first)}#risk-${documentId}`);
    const opened = sheet(page, first);
    await expect(opened).toBeVisible();
    const card = opened.locator(`[id="risk-${documentId}"]`);
    await expect(card).toBeVisible();
    await expect(card).toBeFocused();
  });

  /* 18-15 Task 4 (§2.2; D-06): the toolbar's assessment-wide acts, each opening its earlier sheet or form. */
  test('More risk actions holds the assessment-wide acts in editable mode, and none on a released assessment', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    await main(page).getByRole('button', { name: 'More risk actions' }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'Set one risk owner' })).toBeVisible();
    await expect(menu.getByRole('menuitem')).not.toHaveCount(0);
    await menu.getByRole('menuitem', { name: 'Set one risk owner' }).click();
    const nomination = page.getByRole('dialog');
    await expect(nomination).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(nomination).toHaveCount(0);

    const released = await openReleasedRisks(page);
    await expect(released.getByRole('button', { name: 'More risk actions' })).toHaveCount(0);
  });

  test('at 375 × 812 the address opens the sheet full screen with no horizontal page overflow', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${risksPath(fixture.documentId)}?risk=${encodeURIComponent(fixture.riskNumbers[0]!)}`);
    const opened = sheet(page, fixture.riskNumbers[0]!);
    await expect(opened).toBeVisible();
    await expect(opened.getByRole('heading', { name: 'Mitigation controls', level: 3 })).toBeVisible();
    const box = await opened.boundingBox();
    expect(box?.x).toBe(0);
    expect(box?.width).toBe(375);
    await expectNoHorizontalOverflow(page, 'the detail sheet at 375');
  });
});

/*
 * 18-17 (18-UI-SPEC §1.1, §1.2; D-06; X-58, X-10): the analyst's assessment as one record in two routes under one layout,
 * the page header and the local navigation shared, the unsaved change set kept between them with no warning.
 */
test.describe('overview and readiness', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 3, title: `Risk table overview ${Date.now().toString(36)}` });
    } finally {
      await api.dispose();
    }
  });

  const overviewPath = (documentId: string) => `/app/review/assessments/${encodeURIComponent(documentId)}`;
  const statementCell = (page: Page, row = 0) => grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]').nth(row);
  const bar = (page: Page) => main(page).locator('[data-slot="unsaved-changes-bar"]');
  const localNav = (page: Page) => main(page).getByRole('navigation', { name: fixture.assessmentNumber, exact: true });

  test('the local navigation moves between Overview and Risks, keeping the unsaved changes with no warning', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    await expect(page).toHaveTitle(`${fixture.assessmentNumber} risks | IdamBox CSRM`);
    const risksLink = localNav(page).getByRole('link', { name: /^Risks \(\d+\)$/ });
    const overviewLink = localNav(page).getByRole('link', { name: 'Overview', exact: true });
    await expect(risksLink).toHaveAttribute('aria-current', 'page');
    await expect(overviewLink).not.toHaveAttribute('aria-current');

    const typed = `Kept across the record ${Date.now().toString(36)}.`;
    await focusBeforeGrid(page);
    await page.keyboard.press('Tab');
    expect(await press(page, 'ArrowRight', 'to the Risk statement')).toMatchObject({ row: 2, columnId: 'riskStatement' });
    await page.keyboard.press('Enter');
    const editor = grid(page).getByRole('textbox');
    await expect(editor).toBeFocused();
    await editor.fill(typed);
    await page.keyboard.press('Enter');
    await expect(bar(page)).toContainText('1 unsaved change to 1 risk');

    // To the Overview by the local navigation: no warning, one page header, the current item follows the route.
    await overviewLink.click();
    await expect(page).toHaveURL(new RegExp(`/app/review/assessments/${fixture.documentId}$`));
    await expect(page).toHaveTitle(`${fixture.assessmentNumber} overview | IdamBox CSRM`);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(overviewLink).toHaveAttribute('aria-current', 'page');
    await expect(risksLink).not.toHaveAttribute('aria-current');
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(main(page).getByRole('heading', { level: 1, name: 'Risk assessment review' })).toBeVisible();

    // And back by `Risks ({n})`, where the change set is still there.
    await risksLink.click();
    await expect(page).toHaveURL(new RegExp(`/app/review/assessments/${fixture.documentId}/risks$`));
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(risksLink).toHaveAttribute('aria-current', 'page');
    await expect(overviewLink).not.toHaveAttribute('aria-current');
    await expect(statementCell(page)).toContainText(typed);
    await expect(bar(page)).toContainText('1 unsaved change to 1 risk');

    // The report keeps its own frame: no record header or local navigation around it (D-06; 19-12).
    page.once('dialog', (dialog) => void dialog.accept());
    await page.goto(`${overviewPath(fixture.documentId)}/report`);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: fixture.assessmentNumber, exact: true })).toHaveCount(0);
  });

  /* The Risks section's figures and the record's rows count the same risks (18-UI-SPEC §1.2; X-10; D-06). */
  const risksSection = (page: Page) => main(page).locator('#risks-summary');
  const footerCount = (page: Page) => main(page).locator('output').filter({ hasText: /^\d+ risks?$/ }).first();

  test('each figure opens Risks with the same total, and a readiness row opens Risks with its cell active', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(overviewPath(fixture.documentId));
    await expect(risksSection(page).getByRole('heading', { level: 2, name: 'Risks', exact: true })).toBeVisible();
    const figures = await risksSection(page).locator('a[data-slot="kpi-tile"]').evaluateAll((links) => links.map((link) => ({
      href: link.getAttribute('href') ?? '',
      count: Number(/\d+/.exec(link.textContent ?? '')?.[0] ?? Number.NaN),
      text: (link.textContent ?? '').trim(),
    })));
    expect(figures.length, 'the Overview links at least its Active risks figure').toBeGreaterThan(0);
    expect(figures.some((figure) => figure.href.endsWith('/risks?show=active') && figure.count === fixture.riskNumbers.length), 'Active risks counts the record’s active risks').toBe(true);
    for (const figure of figures) {
      expect(figure.href, `${figure.text} opens this record’s Risks route`).toMatch(new RegExp(`^${risksPath(fixture.documentId)}\\?`));
      await page.goto(figure.href);
      await expect(grid(page), `${figure.text} opens the table`).toBeVisible();
      await expect(footerCount(page), `${figure.text}: the table shows the figure’s total`).toHaveText(`${figure.count} ${figure.count === 1 ? 'risk' : 'risks'}`);
    }

    // A readiness row that names a risk opens Risks with the cell that needs work active, named by the cell line.
    await page.goto(overviewPath(fixture.documentId));
    const reviewAndSubmit = main(page).getByRole('region', { name: 'Review and submit', exact: true });
    const row = reviewAndSubmit.getByRole('link', { name: /^RSK-\S+: \d+ outstanding$/ }).first();
    await expect(row, 'the readiness lists a risk with work outstanding').toBeVisible();
    const href = (await row.getAttribute('href')) ?? '';
    expect(href, 'the row opens the Risks route at its cell').toMatch(new RegExp(`^${risksPath(fixture.documentId)}\\?cell=RSK-[^&#.]+\\.[A-Za-z]+$`));
    const riskNumber = /cell=(RSK-[^&#.]+)\./.exec(href)?.[1] ?? '';
    const column = /\.([A-Za-z]+)$/.exec(href)?.[1] ?? '';
    await row.click();
    await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === href);
    await expect(main(page).locator('[data-slot="risk-table-cell-line"]'), 'the cell line names the row’s cell').toContainText(`${riskNumber} · `);
    await expect(main(page).locator('[data-slot="data-grid-caption"]'), 'focus waits on the grid’s caption until the first key').toBeFocused();
    const entered = await press(page, 'ArrowDown', 'the first arrow key from the caption');
    expect(entered?.columnId === column || entered?.columnId === 'riskNumber', 'the first arrow key enters that cell').toBe(true);
  });

  test('the old addresses open Risks: ?risks=withdrawn its Withdrawn view and a card fragment the risk’s sheet', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${overviewPath(fixture.documentId)}?risks=withdrawn`);
    await expect(page).toHaveURL((url) => url.pathname === risksPath(fixture.documentId) && url.searchParams.get('show') === 'withdrawn');
    await expect(main(page).getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: /^Withdrawn \(\d+\)$/ })).toBeChecked();

    // The first active risk's documentId and number, read from the Risks route's rows.
    const [{ id: riskId, number: riskNumber }] = await riskRowsOf(page, fixture.documentId);
    await page.goto(`${overviewPath(fixture.documentId)}#risk-${encodeURIComponent(riskId!)}`);
    await expect(page).toHaveURL((url) => url.pathname === risksPath(fixture.documentId) && url.searchParams.get('risk') === riskNumber);
    const sheet = page.getByRole('dialog', { name: riskNumber!, exact: true });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-risk-card]')).toBeVisible();
  });

  test('at 1440 the Overview holds no risk card, and at 375 × 812 its figures are block links with no overflow', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(overviewPath(fixture.documentId));
    await expect(risksSection(page).getByRole('heading', { level: 2, name: 'Risks', exact: true })).toBeVisible();
    await expect(page.locator('main section[aria-labelledby="assessment-lifecycle-heading"]')).toBeVisible();
    await expect(main(page).locator('[data-risk-card]')).toHaveCount(0);
    await expect(main(page).getByRole('region', { name: 'Identified Risks' })).toHaveCount(0);
    // UI-03 (Phase 12 deferred-items :9): the Overview's height and its Tab stops at 1440, against Phase 12's 18,376 px and 457.
    const measured = await page.evaluate(() => {
      const tabbable = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
      const stops = [...document.querySelectorAll<HTMLElement>(tabbable)].filter((element) => {
        if (element.tabIndex < 0 || element.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
        const style = window.getComputedStyle(element);
        return style.visibility !== 'hidden' && style.display !== 'none' && element.getClientRects().length > 0;
      });
      return { height: document.documentElement.scrollHeight, tabStops: stops.length };
    });
    test.info().annotations.push({ type: 'overview-1440', description: `height ${measured.height}px; tab stops ${measured.tabStops}` });
    console.log(`UI03_OVERVIEW_1440 height=${measured.height} tabStops=${measured.tabStops}`);
    expect(measured.height, 'the Overview is shorter than Phase 12’s 18,376 px editor').toBeLessThan(18_376);
    expect(measured.tabStops, 'the Overview has fewer Tab stops than Phase 12’s 457').toBeLessThan(457);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(overviewPath(fixture.documentId));
    const list = risksSection(page).locator('[data-slot="risks-summary-list"]');
    await expect(list).toBeVisible();
    await expect(risksSection(page).locator('a[data-slot="kpi-tile"]').first()).toBeHidden();
    const active = list.getByRole('link', { name: /Active risks/ });
    await expect(active).toBeVisible();
    // A block link: its hit area (::after, inset 0) spans the figure's whole row, at least 44px tall.
    const afterPosition = await active.evaluate((link) => window.getComputedStyle(link, '::after').position);
    const rowBox = await active.locator('xpath=ancestor::div[1]').boundingBox();
    expect(afterPosition, 'the link’s hit area is positioned over its row').toBe('absolute');
    expect(rowBox?.height ?? 0, 'the figure’s row is a 44px target').toBeGreaterThanOrEqual(44);
    await expectNoHorizontalOverflow(page, 'the Overview at 375 × 812');
  });
});

/*
 * 18-18 (18-UI-SPEC §7, §8, pilot amendments 5 and 14; D-05, D-06, D-07, D-18; ruling 16): everyone else's table, on the
 * describe's own record (D-29). Bob adds three risks, names Riley the owner of the first and Jane of the others, and opens
 * response round 1, which opens the participant gate. Jane's page opens on the cards and loads the read-only grid on
 * request; Maya, an unrelated Requestor, gets nothing of it in the UI or the API.
 */
test.describe('read-only and participants', () => {
  test.describe.configure({ mode: 'serial' });
  let fixture: RiskTableAssessment;
  let riskIds: Map<string, string>;
  const participantPath = () => `/app/assessments/${encodeURIComponent(fixture.documentId)}`;
  const numberCell = (page: Page, riskNumber: string) => grid(page).locator('[data-grid-cell][data-column-id="riskNumber"]')
    .filter({ has: page.getByRole('link', { name: riskNumber, exact: true }) });
  const announcer = (page: Page) => main(page).locator('[data-slot="risk-table-announcer"]');

  test.beforeAll(async ({ request }) => {
    test.setTimeout(240_000);
    fixture = await createRiskTableAssessment(request, { risks: 3, add: 3, title: `Risk table read-only ${Date.now().toString(36)}`, withdrawDraftRisks: true });
    await nameRiskOwner(request, fixture, { riskNumber: fixture.riskNumbers[0]!, displayName: 'Riley Chen' });
    riskIds = await openResponseRoundOn(request, fixture);
  });

  // The round closes once the describe is done, so no later spec meets it awaiting a response (UX07).
  test.afterAll(async ({ request }) => {
    if (riskIds) await closeResponseRoundOn(request, fixture);
  });

  test('Jane’s page opens on the cards; Show as table loads the read-only grid she copies, and a Risk number lands on its card', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await grantClipboard(page.context());
    await signInAs(page, 'Requestor');
    await page.goto(participantPath());
    const [rileys, janes] = [fixture.riskNumbers[0]!, fixture.riskNumbers[1]!];
    await expect(main(page).getByRole('heading', { level: 3, name: janes, exact: true })).toBeVisible();
    await expect(grid(page), 'the page opens on the cards').toHaveCount(0);

    const toggle = main(page).getByRole('button', { name: 'Show as table' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(main(page).getByRole('button', { name: 'Show as cards' })).toHaveAttribute('aria-pressed', 'true');
    await expect(grid(page)).toHaveAttribute('aria-readonly', 'true');
    await expect(main(page).getByRole('region', { name: '3 risks' })).toBeVisible();
    await expect(main(page).locator('[data-slot="data-grid-caption"]'), 'focus moves to the grid’s caption').toBeFocused();
    await expect(grid(page).locator('tbody tr')).toHaveCount(3);
    await expect(main(page).getByRole('heading', { level: 3, name: janes, exact: true }), 'the cards never leave').toBeVisible();
    await expect(numberCell(page, janes)).toContainText('Your risk');
    await expect(numberCell(page, rileys)).not.toContainText('Your risk');
    for (const name of ['Save changes', 'Import', 'Add row', 'More risk actions']) await expect(main(page).getByRole('button', { name, exact: true })).toHaveCount(0);
    await expect(main(page).getByRole('button', { name: /^View:/ })).toHaveCount(0);

    // Copy (D-18): the whole grid, in both flavours, by names and labels and never an id.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Control+A');
    await page.keyboard.press('ControlOrMeta+C');
    await expect(announcer(page)).toHaveText(/^Copied 3 rows by \d+ columns\.$/);
    const { text } = await readCopiedFlavours(page);
    for (const riskNumber of fixture.riskNumbers) expect(text).toContain(riskNumber);
    expect(text).toContain('Jane Doe');
    expect(text).toContain('Riley Chen');
    for (const id of [fixture.documentId, ...riskIds.values()]) expect(text, 'the copy carries no id').not.toContain(id);

    // The Risk number links to the card below, which takes focus on its h3.
    await numberCell(page, janes).getByRole('link', { name: janes, exact: true }).click();
    await expect(main(page).getByRole('heading', { level: 3, name: janes, exact: true })).toBeFocused();
    await expectNoHorizontalOverflow(page, 'Jane’s participant page with the grid shown');
  });

  test('Maya gets the not-found on the participant page, the refused Risks route and Strapi’s 404, with nothing of the record', async ({ page, request }) => {
    test.setTimeout(120_000);
    const riskId = riskIds.get(fixture.riskNumbers[0]!)!;
    const records = { assessmentId: fixture.documentId, assessmentNumber: fixture.assessmentNumber, requestTitle: 'Risk table read-only', riskId, notRileysRiskId: riskIds.get(fixture.riskNumbers[1]!)! };
    await signInAs(page, 'Secondary Requestor');
    await expectNotFoundForMaya(page, records, '18-18');
    // The Risks route's gate refuses her before any read (D-23; pilot amendment 7): the permission state, no table.
    await page.goto(risksPath(fixture.documentId));
    await expect(main(page).getByRole('alert')).toContainText('You don’t have permission to review this assessment');
    await expect(grid(page)).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(fixture.assessmentNumber);
    await expectApiRefusals(request, records, 'released-for-response', '18-18');
  });

  test('the released record’s Risks says why it is read-only, keeps copy, and offers no edit control', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await grantClipboard(page.context());
    await signInAs(page, 'Security Analyst');
    await page.goto(`/app/review/assessments?q=${RELEASED_ASSESSMENT}`);
    const link = main(page).getByRole('link', { name: RELEASED_ASSESSMENT, exact: true }).filter({ visible: true }).first();
    await page.goto(`${String(await link.getAttribute('href'))}/risks`);
    const banner = main(page).locator('[data-slot="risk-table-banner"]');
    await expect(banner).toContainText(`${RELEASED_ASSESSMENT} is released, so its risks are read-only.`);
    await expect(banner).toContainText('You can still select, copy and export the risks.');
    for (const name of ['Add row', 'More risk actions', 'Import', 'Save changes']) await expect(main(page).getByRole('button', { name, exact: true })).toHaveCount(0);

    // Ctrl+C copies a range (D-18); the bar holds only Clear selection (§7.1).
    await main(page).locator('[data-slot="data-grid-caption"]').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('ControlOrMeta+C');
    await expect(announcer(page)).toHaveText(/^Copied 1 row by 2 columns\.$/);
    const bar = page.locator('[data-slot="unsaved-changes-selection"]');
    await expect(bar.getByRole('button')).toHaveText(['Clear selection']);
    await page.keyboard.press('Delete');
    await expect(announcer(page)).toHaveText('These risks are read-only, so nothing changed.');
  });

  test('with round 1 open, Bob’s Risks shows the pause line, no Add row and the Decision column; the skip link focuses its caption', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    const banner = main(page).locator('[data-slot="risk-table-banner"]');
    await expect(banner).toContainText('Editing is paused while round 1 is open. Close the round to edit, decide responses or ask the AI.');
    await expect(banner).toContainText('You can still select, copy and export the risks.');
    await expect(main(page).getByRole('button', { name: 'Add row', exact: true })).toHaveCount(0);
    const decisionHeader = grid(page).getByRole('columnheader', { name: /^Sort by Decision Decision/ });
    await expect(decisionHeader).toBeVisible();

    // `Skip to risks` is the first skip link here, and moves focus to the grid's caption (UAT-063).
    await page.locator('body').focus();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to risks' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(main(page).locator('[data-slot="data-grid-caption"]')).toBeFocused();

    // WR-02 (§7.1 :442): Standard chosen again from the views menu during the round keeps Decision (after the skip link,
    // whose check starts from the top of the page).
    const viewPill = main(page).getByRole('button', { name: /^View: / });
    await viewPill.click();
    await page.getByRole('menuitemradio', { name: 'Treatment plan' }).click();
    await expect(viewPill).toHaveText(/View: Treatment plan/);
    await expect(decisionHeader, 'Treatment plan has no Decision column').toHaveCount(0);
    await viewPill.click();
    await page.getByRole('menuitemradio', { name: 'Standard', exact: true }).click();
    await expect(viewPill).toHaveText(/View: Standard/);
    await expect(decisionHeader, 'Standard keeps Decision while the round is open').toBeVisible();
  });

  test('Sam, named the risk owner, reads the table with the named analyst’s line', async ({ page, request }) => {
    test.setTimeout(240_000);
    const named = await createRiskTableAssessment(request, { risks: 2, add: 2, title: `Risk table named analyst ${Date.now().toString(36)}`, withdrawDraftRisks: true });
    await nameRiskOwner(request, named, { riskNumber: named.riskNumbers[0]!, displayName: 'Sam Analyst' });
    await signInAs(page, 'Second Security Analyst');
    await page.goto(risksPath(named.documentId));
    await expect(main(page).locator('[data-slot="risk-table-banner"]')).toContainText('You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.');
    await expect(grid(page)).toHaveAttribute('aria-readonly', 'true');
    await expect(main(page).getByRole('button', { name: 'Add row', exact: true })).toHaveCount(0);
  });

  test('Sam, named the risk owner, opens a risk before release from My risks on the analyst page', async ({ page, request }) => {
    test.setTimeout(240_000);
    const named = await createRiskTableAssessment(request, { risks: 1, add: 1, title: `My risks named analyst ${Date.now().toString(36)}`, withdrawDraftRisks: true });
    await nameRiskOwner(request, named, { riskNumber: named.riskNumbers[0]!, displayName: 'Sam Analyst' });
    await openResponseRoundOn(request, named);
    try {
      await signInAs(page, 'Second Security Analyst');
      const risk = main(page).getByRole('link', { name: named.riskNumbers[0]!, exact: true });
      const analystPage = `/app/review/assessments/${named.documentId}`;
      await page.goto('/app/my-risks');
      await risk.click();
      await expect(page).toHaveURL((url) => url.pathname === analystPage && url.hash === '#your-decisions');
      await expect(main(page).getByText(named.assessmentNumber).first()).toBeVisible();
      await page.goto('/app/my-risks');
      await main(page).getByRole('link', { name: named.assessmentNumber, exact: true }).click();
      await expect(page).toHaveURL((url) => url.pathname === analystPage && url.hash === '');
      await expect(main(page).getByText(named.assessmentNumber).first()).toBeVisible();
    } finally {
      await closeResponseRoundOn(request, named);
    }
  });

  /* 17 D-28: My risk assessments is every actor's, so an analyst who takes part reaches it from the sidebar and quick find. */
  test('Sam, named the risk owner, finds the assessment from the sidebar and quick find, on the analyst page', async ({ page, request }) => {
    test.setTimeout(240_000);
    const named = await createRiskTableAssessment(request, { risks: 1, add: 1, title: `My assessments named analyst ${Date.now().toString(36)}`, withdrawDraftRisks: true });
    await nameRiskOwner(request, named, { riskNumber: named.riskNumbers[0]!, displayName: 'Sam Analyst' });
    await openResponseRoundOn(request, named);
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signInAs(page, 'Second Security Analyst');
      const analystPage = `/app/review/assessments/${named.documentId}`;
      const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
      const ownWork = navigation.getByRole('button', { name: /^My own work\b/ });
      // Straight after sign-in the sidebar may not have hydrated, so a lost press is pressed again (TE-04).
      await expect(async () => {
        if ((await ownWork.getAttribute('aria-expanded')) !== 'true') await ownWork.click({ timeout: 2_000 });
        await expect(ownWork).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
      // The count says Sam's response is awaited, and opens the list it counts.
      await navigation.getByRole('link', { name: /^My risk assessments, \d+ needs? you$/ }).click();
      await expect(page).toHaveURL(/\/app\/assessments\?awaiting=me$/);
      await main(page).getByRole('link', { name: named.assessmentNumber, exact: true }).click();
      await expect(page).toHaveURL((url) => url.pathname === analystPage);

      await page.goto('/app');
      const control = page.getByRole('banner', { includeHidden: true }).getByRole('button', { name: /^Search\b/, includeHidden: true });
      await expect(async () => {
        if ((await control.getAttribute('aria-expanded')) !== 'true') await control.click();
        await expect(control).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
      }).toPass();
      const dialog = page.getByRole('dialog', { name: 'Search' });
      await dialog.getByRole('combobox', { name: 'Search by number or title' }).pressSequentially(named.assessmentNumber);
      await dialog.getByRole('group', { name: /^My risk assessments\b/ }).getByRole('option', { name: new RegExp(`^${named.assessmentNumber} · `) }).click();
      await expect(page).toHaveURL((url) => url.pathname === analystPage);
      await expect(main(page).getByText(named.assessmentNumber).first()).toBeVisible();
    } finally {
      await closeResponseRoundOn(request, named);
    }
  });

  /* The v2.0 milestone audit (W6, W7): an analyst's own request opens its assessment where they can read it. */
  test('Sam, who raised the request, opens the assessment before release from My requests and from the request', async ({ page, request }) => {
    test.setTimeout(240_000);
    const title = `Raised by an analyst ${Date.now().toString(36)}`;
    const own = await createRiskTableAssessment(request, { risks: 1, add: 1, requestor: 'Sam', title, withdrawDraftRisks: true });
    await openResponseRoundOn(request, own);
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signInAs(page, 'Second Security Analyst');
      const analystPage = `/app/review/assessments/${own.documentId}`;
      const myRequests = `/app/requests?q=${encodeURIComponent(title)}`;
      await page.goto(myRequests);
      await main(page).getByRole('link', { name: 'Respond to round 1.' }).click();
      await expect(page).toHaveURL((url) => url.pathname === analystPage && url.hash === '#your-response');
      await expect(main(page).getByText(own.assessmentNumber).first()).toBeVisible();

      await page.goto(myRequests);
      await main(page).getByRole('link', { name: /^RAR-/ }).click();
      await expect(page).toHaveURL(/\/app\/requests\/[^/?]+$/);
      const requestPage = page.url();
      for (const name of [own.assessmentNumber, /^Open identified risks/, /^Open controls/]) {
        await page.goto(requestPage);
        await main(page).getByRole('link', { name }).click();
        await expect(page).toHaveURL((url) => url.pathname === analystPage);
        await expect(main(page).getByText(own.assessmentNumber).first()).toBeVisible();
      }
    } finally {
      await closeResponseRoundOn(request, own);
    }
  });

  test('Sam, who raised the request, opens the questionnaire in review and reads the next step as its Requestor', async ({ page, request }) => {
    test.setTimeout(180_000);
    const title = `Raised by an analyst, in review ${Date.now().toString(36)}`;
    const questionnaireId = await questionnaireInReview(request, title, 'Sam');
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Second Security Analyst');
    await page.goto(`/app/requests?q=${encodeURIComponent(title)}`);
    await main(page).getByRole('link', { name: /^RAR-/ }).click();
    await expect(page).toHaveURL(/\/app\/requests\/[^/?]+$/);
    await expect(main(page).getByText('Bob Doe is checking your questionnaire before sending it to you.').filter({ visible: true })).toHaveCount(1);
    await expect(main(page).getByText('Review and release the questionnaire.')).toHaveCount(0);
    await main(page).locator(`a[href$="/questionnaires/${questionnaireId}"]`).click();
    await expect(page).toHaveURL((url) => url.pathname === `/app/review/questionnaires/${questionnaireId}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('on Jane’s page, Skip to risks is the first skip link and focuses Identified risks', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, 'Requestor');
    await page.goto(participantPath());
    await expect(main(page).getByRole('heading', { level: 2, name: 'Identified risks' })).toBeVisible();
    await page.locator('body').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to risks' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(main(page).getByRole('heading', { level: 2, name: 'Identified risks' })).toBeFocused();
  });
});

/*
 * 18-18 (18-UI-SPEC §11; D-26; ruling 15): phones, in the desktop project at 375 × 812, on the describe's own record. The
 * Risks route lists cards with `Filters and sort`; a card opens its detail sheet full screen, where one risk saves with
 * its own Save; there is no grid and no paste. The participant page keeps only its cards, and Phase 10 D-04's in-place
 * question form has no horizontal scroll (UAT-039).
 */
test.describe('phones', () => {
  test.describe.configure({ mode: 'serial' });
  let fixture: RiskTableAssessment;
  let roundOpened = false;
  const toaster = (page: Page) => page.locator('[data-sonner-toaster]');
  const sheetOf = (page: Page, riskNumber: string) => page.getByRole('dialog', { name: riskNumber, exact: true });

  test.beforeAll(async ({ request }) => {
    test.setTimeout(240_000);
    fixture = await createRiskTableAssessment(request, { risks: 3, add: 3, title: `Risk table phones ${Date.now().toString(36)}`, withdrawDraftRisks: true });
  });

  test.afterAll(async ({ request }) => {
    if (roundOpened) await closeResponseRoundOn(request, fixture);
  });

  test('at 375 × 812 the Risks route shows cards and Filters and sort, and a card’s sheet saves one risk full screen', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    const cards = main(page).getByRole('list', { name: 'Risks' }).getByRole('listitem');
    await expect(cards).toHaveCount(3);
    await expect(main(page).getByRole('grid'), 'no grid on a phone').toHaveCount(0);
    await expect(main(page).getByRole('button', { name: 'Add row', exact: true })).toHaveCount(0);
    await expect(main(page).getByRole('button', { name: 'More', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'the Risks route at 375 × 812');

    await main(page).getByRole('button', { name: 'Filters and sort' }).click();
    const filters = page.getByRole('dialog', { name: 'Filters and sort' });
    await expect(filters.getByRole('radiogroup', { name: 'View' }).getByRole('radio', { name: 'Standard' })).toBeChecked();
    const box = await filters.boundingBox();
    expect(box?.width, 'the filters sheet is full screen').toBe(375);
    await filters.getByRole('radio', { name: 'Sort descending' }).check();
    await filters.getByRole('button', { name: 'Show 3 risks' }).click();
    await expect(filters).toHaveCount(0);
    await expect(cards.first().getByRole('button', { name: fixture.riskNumbers.at(-1)!, exact: true }), 'the cards follow the chosen sort').toBeVisible();
    await expectNoHorizontalOverflow(page, 'the cards after Filters and sort');

    const number = fixture.riskNumbers[0]!;
    await main(page).getByRole('button', { name: number, exact: true }).click();
    const opened = sheetOf(page, number);
    await expect(opened).toBeVisible();
    expect((await opened.boundingBox())?.width, 'the detail sheet is full screen').toBe(375);
    const statementField = opened.getByRole('textbox', { name: 'Risk statement' });
    const column = await statementField.evaluate((element) => Math.round((element.closest('form') ?? element).getBoundingClientRect().width));
    console.log(`UI-02: the sheet's form column at 375 is ${column}px (Phase 12: 229 of 360)`);
    test.info().annotations.push({ type: 'UI-02', description: `form column ${column}px at 375` });
    const statement = `Saved on a phone ${Date.now().toString(36)}.`;
    await statementField.fill(statement);
    await opened.getByRole('button', { name: 'Save risk' }).click();
    await expect(opened.getByText(/Risk saved at/)).toBeVisible();
    await expectNoHorizontalOverflow(page, 'the detail sheet at 375 × 812');
    await opened.getByRole('button', { name: 'Close' }).click();
    await expect(cards.filter({ hasText: statement }), 'the card reads the saved statement').toHaveCount(1);

    // §11: no paste on a phone. A pasted range, wherever focus is, opens no preview (TE-01; the preview's name is
    // `Paste {r} rows by {c} columns`, and the width gate is the unit case's).
    await pasteExcelRange(page, { text: 'Risk statement\r\nPasted on a phone.\r\n' });
    await page.waitForTimeout(1_000);
    await expect(page.getByRole('dialog', { name: /^Paste \d+ rows? by \d+ columns?$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Apply paste' })).toHaveCount(0);
  });

  test('at 375 × 812 Discard new risk closes the Add risk sheet, and its Undo brings back what was typed (16 D-17)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    const cards = main(page).getByRole('list', { name: 'Risks' }).getByRole('listitem');
    await expect(cards).toHaveCount(3);
    const more = main(page).getByRole('button', { name: 'More', exact: true });
    await more.click();
    await page.getByRole('menuitem', { name: 'Add risk' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add risk' });
    const typed = `Typed on a phone ${Date.now().toString(36)}.`;
    await sheet.getByRole('textbox', { name: 'Risk statement' }).fill(typed);
    await sheet.getByRole('button', { name: 'Discard new risk' }).click();

    await expect(sheet).toHaveCount(0);
    await expect(more).toBeFocused();
    const discarded = toaster(page).locator('[data-sonner-toast]').filter({ hasText: 'New risk discarded.' });
    await discarded.getByRole('button', { name: 'Undo' }).click();
    await expect(sheet.getByRole('textbox', { name: 'Risk statement' })).toHaveValue(typed);
    await expect(sheet.getByRole('textbox', { name: 'Issue statement' })).toBeFocused();
    await expect(discarded).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'the reopened Add risk sheet at 375 × 812');

    // An untouched form closes with no toast, and nothing was ever sent.
    await sheet.getByRole('textbox', { name: 'Risk statement' }).fill('');
    await sheet.getByRole('button', { name: 'Discard new risk' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(discarded).toHaveCount(0);
    await page.reload();
    await expect(cards).toHaveCount(3);
  });

  test('at 375 × 812 Jane’s participant page shows only its cards, with no Show as table', async ({ page, request }) => {
    test.setTimeout(180_000);
    await openResponseRoundOn(request, fixture);
    roundOpened = true;
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, 'Requestor');
    await page.goto(`/app/assessments/${encodeURIComponent(fixture.documentId)}`);
    await expect(main(page).getByRole('heading', { level: 3, name: fixture.riskNumbers[0]!, exact: true })).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Show as table' })).toHaveCount(0);
    await expect(main(page).getByRole('grid')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'the participant page at 375 × 812');
  });

  test('at 375 × 812 the questionnaire’s in-place question form has no horizontal scroll (UAT-039)', async ({ page, request }) => {
    test.setTimeout(180_000);
    const questionnaireId = await questionnaireInReview(request, `Risk table phones questionnaire ${Date.now().toString(36)}`);
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, 'Security Analyst');
    await page.goto(`/app/review/questionnaires/${encodeURIComponent(questionnaireId)}`);
    const governance = page.getByRole('region', { name: 'Questionnaire governance' });
    await governance.getByRole('button', { name: /^Edit question: / }).first().click();
    await expect(governance.getByRole('form', { name: 'Edit question' }).getByLabel('Question text')).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no horizontal scroll at 375').toBeLessThanOrEqual(375);
    await expectNoHorizontalOverflow(page, 'the in-place question form at 375 × 812');
  });
});

/*
 * 18-19 (SC4; 18-UI-SPEC §9; D-23, D-24; F-W19): the spreadsheet round trip. The current view exports to XLSX and CSV,
 * the workbook imports back with every row unchanged, and an exported CSV with two cells edited imports those two
 * changes through the five steps. The run's own assessment holds three risks and none of the draft's.
 */
test.describe('import and export', () => {
  let fixture: RiskTableAssessment;

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(300_000);
    const api = await playwright.request.newContext();
    try {
      fixture = await createRiskTableAssessment(api, { risks: 3, add: 3, title: `Risk table import and export ${Date.now().toString(36)}`, withdrawDraftRisks: true });
    } finally {
      await api.dispose();
    }
  });

  const importPath = (documentId: string) => `${risksPath(documentId)}/import`;
  const exportName = () => `Export ${fixture.assessmentNumber} risks`;
  const statementCells = (page: Page) => grid(page).locator('[data-grid-cell][data-column-id="riskStatement"]');

  async function openExport(page: Page): Promise<Locator> {
    await page.getByRole('button', { name: exportName(), exact: true }).click();
    const dialog = page.getByRole('dialog', { name: exportName() });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  /** Exports the open view in the format and returns the file's name and bytes. */
  async function exportAs(page: Page, format: 'xlsx' | 'csv'): Promise<{ name: string; bytes: Buffer }> {
    const dialog = await openExport(page);
    const option = format === 'xlsx' ? 'Excel workbook (.xlsx)' : 'CSV (.csv)';
    await dialog.getByRole('radio', { name: option }).click();
    await expect(dialog.getByRole('radio', { name: option })).toBeChecked();
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Export file' }).click();
    const file = await download;
    await expect(dialog).toBeHidden();
    return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
  }

  /** The import route's first two steps for a file: the table, then Validate and preview, to Review rows. */
  async function previewImport(page: Page, path: string, table: 'Risks' | 'Mitigation controls'): Promise<void> {
    await page.goto(importPath(fixture.documentId));
    await expect(main(page).getByRole('heading', { name: `Import risks into ${fixture.assessmentNumber}` })).toBeVisible();
    await main(page).getByRole('radio', { name: table, exact: true }).click();
    await expect(main(page).getByRole('radio', { name: table, exact: true })).toBeChecked();
    await main(page).getByRole('button', { name: 'Choose file', exact: true }).click();
    await expect(main(page).getByRole('heading', { name: 'Select file' })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(path);
    await main(page).getByRole('button', { name: 'Validate and preview' }).click();
    await expect(main(page).getByRole('heading', { name: 'Review rows' })).toBeVisible();
  }

  function writeImportFile(testInfo: TestInfo, name: string, bytes: Buffer): string {
    const path = testInfo.outputPath(name);
    writeFileSync(path, bytes);
    return path;
  }

  test('the view exports to XLSX and CSV, the workbook imports back unchanged, and an edited CSV imports its two changes', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    const slug = fixture.assessmentNumber.toLowerCase();

    const dialog = await openExport(page);
    await expect(dialog).toContainText('3 risks in the view “Standard”');
    await expect(dialog.locator('[data-export-note]')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    const workbook = await exportAs(page, 'xlsx');
    expect(workbook.name).toMatch(new RegExp(`^${slug}-risks-\\d{4}-\\d{2}-\\d{2}\\.xlsx$`));
    expect(workbookSheetNames(workbook.bytes), 'the workbook’s sheets').toEqual(['Risks', 'Mitigation controls', 'About this export']);
    const strings = readZipParts(workbook.bytes).get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
    for (const label of ['Risk number', 'Risk statement', ...fixture.riskNumbers]) expect(strings, `the workbook holds ${label}`).toContain(label);
    await expect(page.locator('[data-sonner-toast]:not([data-removed="true"])').filter({ hasText: `Exported ${workbook.name}` })).toBeVisible();

    const csv = await exportAs(page, 'csv');
    expect(csv.name).toMatch(new RegExp(`^${slug}-risks-\\d{4}-\\d{2}-\\d{2}\\.csv$`));
    expect([...csv.bytes.subarray(0, 3)], 'the CSV starts with the UTF-8 byte order mark').toEqual([0xef, 0xbb, 0xbf]);
    const rows = parseCsv(csv.bytes.toString('utf8'));
    const header = rows[0]!;
    expect(header[0], 'the view’s first column').toBe('Risk number');
    expect(header).toContain('Risk statement');
    expect(rows.slice(1).map((row) => row[0]).sort(), 'one row per risk in the view').toEqual([...fixture.riskNumbers].sort());

    // The workbook back as Risks: every row unchanged, so nothing is ready to import.
    await previewImport(page, writeImportFile(testInfo, workbook.name, workbook.bytes), 'Risks');
    const preview = main(page).getByRole('table', { name: 'Risk import preview' });
    await expect(preview.getByRole('row', { name: /^Row \d+ Unchanged / })).toHaveCount(3);
    await expect(main(page).getByText('No rows are ready to import.')).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Continue to confirmation' })).toBeDisabled();

    // The CSV with two statements edited: two updates, then the five steps to Open risks.
    const statement = header.indexOf('Risk statement');
    const token = Date.now().toString(36);
    const edited = rows.map((row, index) => (index === 1 || index === 2 ? row.map((cell, column) => (column === statement ? `Imported statement ${index} ${token}.` : cell)) : row));
    await previewImport(page, writeImportFile(testInfo, `edited-${csv.name}`, writeCsv(edited)), 'Risks');
    await expect(preview.getByRole('row', { name: /^Row \d+ Update / })).toHaveCount(2);
    await expect(preview).toContainText(`Risk statement: `);
    await expect(preview).toContainText(`→ Imported statement 1 ${token}.`);
    await main(page).getByRole('button', { name: 'Continue to confirmation' }).click();
    await expect(main(page).getByRole('heading', { name: 'Confirm import' })).toBeVisible();
    await expect(main(page).getByText('This import will create 0 and update 2 risks. 1 row will be skipped: 1 unchanged.')).toBeVisible();
    await main(page).getByRole('checkbox', { name: 'I have reviewed the rows to create and update.' }).click();
    await main(page).getByRole('button', { name: 'Confirm import' }).click();
    await expect(main(page).getByRole('heading', { name: 'Import complete' })).toBeVisible();
    await expect(main(page).getByText('Updated 2')).toBeVisible();
    await main(page).getByRole('link', { name: 'Open risks' }).click();
    await expect(page).toHaveURL(new RegExp(`${escapeForRegExp(risksPath(fixture.documentId))}$`));
    for (const index of [1, 2]) await expect(statementCells(page).filter({ hasText: `Imported statement ${index} ${token}.` })).toHaveCount(1);
  });

  test('with an unsaved change, the Export dialog says the file holds saved risks only', async ({ page }) => {
    await signInAs(page, 'Security Analyst');
    await page.goto(risksPath(fixture.documentId));
    await expect(grid(page)).toBeVisible();
    // Into the grid and across to the Risk statement, once the grid answers its keys.
    await expect(async () => {
      await focusBeforeGrid(page);
      await page.keyboard.press('Tab');
      expect(await press(page, 'ArrowRight', 'to the Risk statement')).toMatchObject({ row: 2, columnId: 'riskStatement' });
    }).toPass();
    await page.keyboard.press('Enter');
    const editor = grid(page).getByRole('textbox');
    await expect(editor).toBeFocused();
    await editor.fill(`Not exported ${Date.now().toString(36)}.`);
    await page.keyboard.press('Enter');
    await expect(statementCells(page).first().getByRole('img', { name: 'Unsaved change' })).toBeVisible();

    const dialog = await openExport(page);
    await expect(dialog.locator('[data-export-note]')).toHaveText('Your unsaved change isn’t in the file. Save it first to include it.');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: exportName(), exact: true })).toBeFocused();
    await main(page).locator('[data-slot="unsaved-changes-bar"]').getByRole('button', { name: 'Discard changes' }).click();
    await expect(grid(page).getByRole('img', { name: 'Unsaved change' })).toHaveCount(0);
  });

  test('a commit after someone else’s save returns to Review rows with Preview again, and a workbook’s Mitigation controls sheet adds a planned control', async ({ page, request }, testInfo) => {
    test.setTimeout(240_000);
    await signInAs(page, 'Security Analyst');
    const token = Date.now().toString(36);
    const [first, second] = fixture.riskNumbers;
    const comments = writeCsv([['Risk number', 'Comments'], [first!, `Imported comment ${token}.`]]);
    await previewImport(page, writeImportFile(testInfo, 'drift.csv', comments), 'Risks');
    const preview = main(page).getByRole('table', { name: 'Risk import preview' });
    await expect(preview.getByRole('row', { name: /^Row 2 Update / })).toHaveCount(1);
    await main(page).getByRole('button', { name: 'Continue to confirmation' }).click();
    await main(page).getByRole('checkbox', { name: 'I have reviewed the rows to create and update.' }).click();

    // Another analyst saves the same risk after the preview: the commit is refused whole and nothing is imported.
    await saveRiskComments(request, fixture, first!, `Saved meanwhile ${token}.`);
    await main(page).getByRole('button', { name: 'Confirm import' }).click();
    await expect(main(page).getByRole('heading', { name: 'Review rows' })).toBeVisible();
    await expect(main(page).getByText('Risks changed since your preview')).toBeFocused();
    await expect(main(page).getByText('1 risk was saved by someone else after you previewed. Nothing was imported.')).toBeVisible();
    await main(page).getByRole('button', { name: 'Preview again' }).click();
    await expect(main(page).getByText('Risks changed since your preview')).toHaveCount(0);
    await expect(preview).toContainText(`Comments: Saved meanwhile ${token}. → Imported comment ${token}.`);

    // A workbook with Risks and Mitigation controls sheets, imported as the controls table, adds one planned control.
    const workbook = writeXlsx({
      Risks: [['Risk number', 'Risk statement'], [second!, 'This sheet is not the one imported.']],
      'Mitigation controls': [['Risk number', 'Control number', 'Control status'], [second!, 'E8-PATCH_APPLICATIONS-003', 'Planned']],
    });
    await previewImport(page, writeImportFile(testInfo, `controls-${token}.xlsx`, workbook), 'Mitigation controls');
    const controls = main(page).getByRole('table', { name: 'Mitigation control import preview' });
    // Only the Mitigation controls sheet is read: its one row, and nothing of the Risks sheet.
    await expect(controls.getByRole('row', { name: /^Row \d+ / })).toHaveCount(1);
    await expect(controls.getByRole('row', { name: /^Row 2 Create / })).toHaveCount(1);
    await expect(controls).toContainText(`${second} · E8-PATCH_APPLICATIONS-003`);
    await main(page).getByRole('button', { name: 'Continue to confirmation' }).click();
    await expect(main(page).getByText('This import will create 1 and update 0 mitigation controls.')).toBeVisible();
    await main(page).getByRole('checkbox', { name: 'I have reviewed the rows to create and update.' }).click();
    await main(page).getByRole('button', { name: 'Confirm import' }).click();
    await expect(main(page).getByRole('heading', { name: 'Import complete' })).toBeVisible();
    await expect(main(page).getByText('Created 1')).toBeVisible();
    expect(await riskControlsOf(request, fixture, second!), 'the risk holds the planned control').toContainEqual({ controlNumber: 'E8-PATCH_APPLICATIONS-003', status: 'Planned' });
  });

  test('at 375 × 812 the import flow’s steps show no horizontal overflow', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, 'Security Analyst');
    await page.goto(importPath(fixture.documentId));
    await expect(main(page).getByRole('radio', { name: 'Risks', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'Guidance at 375 × 812');
    const file = writeCsv([['Risk number', 'Comments'], [fixture.riskNumbers[0]!, `Checked on a phone ${Date.now().toString(36)}.`]]);
    await main(page).getByRole('button', { name: 'Choose file', exact: true }).click();
    await expectNoHorizontalOverflow(page, 'Select file at 375 × 812');
    await page.locator('input[type="file"]').setInputFiles(writeImportFile(testInfo, 'phone-check.csv', file));
    await main(page).getByRole('button', { name: 'Validate and preview' }).click();
    await expect(main(page).getByRole('heading', { name: 'Review rows' })).toBeVisible();
    await expect(main(page).locator('[data-slot="risk-import-mobile"] article')).toHaveCount(1);
    await expectNoHorizontalOverflow(page, 'Review rows at 375 × 812');
    await main(page).getByRole('button', { name: 'Continue to confirmation' }).click();
    await expect(main(page).getByRole('heading', { name: 'Confirm import' })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'Confirm import at 375 × 812');
  });
});

function escapeForRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
