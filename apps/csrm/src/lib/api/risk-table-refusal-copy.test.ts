import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  ALL_CONFLICTS_RESOLVED,
  conflictCellLine,
  conflictsAlert,
  invalidCellsAlert,
  overrideClearedLine,
  riskCellReasonCopy,
  riskImportRefusal,
  riskTablePasteCopy,
  riskTableSaveRefusal,
  savedViewRefusal,
  UNDO_CONFLICT,
} from './risk-table-refusal-copy';

/*
 * 18-UI-SPEC §12, family X, row by row, verbatim (with §3.4's and §3.5's alert, Undo and cell-line sentences), and the
 * module's place (F-B20; pilot amendment 10): zod-free, no directive, no value from refusal-copy.ts, which gains nothing.
 */
const context = { assessmentNumber: 'RA-2026-0042' };

describe('X1: saving changes', () => {
  it('reads §3.5 for RISK_CHANGES_CONFLICT and §3.4 for invalid cells, with written plurals', () => {
    expect(riskTableSaveRefusal({ status: 409, reason: 'RISK_CHANGES_CONFLICT' }, { ...context, cells: 1 })).toEqual({
      kind: 'conflict',
      title: '1 change conflicts with newer saves',
      body: 'Someone saved these cells after you started editing, so nothing was saved. For each one, keep yours or take theirs.',
    });
    expect(conflictsAlert(3).title).toBe('3 changes conflict with newer saves');
    expect(riskTableSaveRefusal({ status: 400, reason: 'RISK_CHANGES_INVALID' }, { ...context, cells: 3 })).toEqual({
      kind: 'field',
      title: '3 cells need attention, so nothing was saved',
      body: 'Fix the marked cells, then save again.',
    });
    expect(invalidCellsAlert(1).title).toBe('1 cell needs attention, so nothing was saved');
    expect(ALL_CONFLICTS_RESOLVED).toBe('All conflicts resolved. Save changes when ready.');
    expect(UNDO_CONFLICT).toBe('Some changes were saved by someone else since. Choose what to keep.');
  });

  it.each([
    [{ status: 409, reason: 'RISK_WITHDRAWN' }, { riskNumber: 'RSK-0007' }, { kind: 'blocked', body: 'RSK-0007 was withdrawn, so its changes can’t be saved. Discard them, or reinstate it first.' }],
    [{ status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' }, {}, { kind: 'blocked', body: 'RA-2026-0042 was released, so nothing was saved. Your changes are kept in this tab until you discard them.', action: 'Refresh page' }],
    [{ status: 409, reason: 'RESPONSE_ROUND_OPEN' }, {}, { kind: 'blocked', body: 'A round opened for RA-2026-0042, so nothing was saved. Your changes are kept; save them once the round is closed or recalled.' }],
    [{ status: 409, reason: 'ACCEPTANCE_ROUND_OPEN' }, {}, { kind: 'blocked', body: 'A round opened for RA-2026-0042, so nothing was saved. Your changes are kept; save them once the round is closed or recalled.' }],
    [{ status: 409, reason: 'ACTOR_IS_RISK_OWNER' }, {}, { kind: 'blocked', body: 'You’re named on a risk in this assessment, so you can’t edit it. Another Security Analyst can.' }],
    [{ status: 409, reason: 'ACTOR_IS_EXECUTIVE_APPROVER' }, {}, { kind: 'blocked', body: 'You’re named on a risk in this assessment, so you can’t edit it. Another Security Analyst can.' }],
    [{ status: 409, reason: 'ASSESSMENT_RISK_LIMIT' }, { excessRows: 2 }, { kind: 'blocked', body: 'An assessment holds at most 1,000 risks. Remove 2 new rows to save.' }],
    [{ status: 409, reason: 'ASSESSMENT_RISK_LIMIT' }, { excessRows: 1 }, { kind: 'blocked', body: 'An assessment holds at most 1,000 risks. Remove 1 new row to save.' }],
    [{ status: 404 }, {}, { kind: 'blocked', body: 'RA-2026-0042 is no longer available to you.', action: 'Refresh page' }],
    [{ status: 403 }, {}, { kind: 'blocked', body: 'You do not have permission to change this assessment.' }],
    [{}, {}, { kind: 'retryable', body: 'We couldn’t save your changes. They’re kept. Try again.', action: 'Try again' }],
    [{ status: 503 }, {}, { kind: 'retryable', body: 'We couldn’t save your changes. They’re kept. Try again.', action: 'Try again' }],
  ] as const)('reads %o as its X1 row', (failure, extra, expected) => {
    expect(riskTableSaveRefusal(failure, { ...context, ...extra })).toEqual(expected);
  });

  it('never names a risk it cannot know, and reads a refusal X1 has no row for as the current-state fallback', () => {
    const fallback = { kind: 'blocked', body: 'This change can’t be made in the assessment’s current state.' };
    expect(riskTableSaveRefusal({ status: 409, reason: 'RISK_WITHDRAWN' }, context)).toEqual(fallback);
    expect(riskTableSaveRefusal({ status: 400, reason: 'RISK_CHANGES_TOO_LARGE' }, context)).toEqual(fallback);
    expect(riskTableSaveRefusal({ status: 413 }, context)).toEqual(fallback);
    expect(riskTableSaveRefusal({ status: 409 }, context)).toEqual(fallback);
  });

  it.each([
    ['SCALE_VALUE_INVALID', {}, 'Choose a level from the scale.'],
    ['RATING_SCALE_VALUES_REQUIRED', {}, 'Set likelihood and consequence first.'],
    ['RATING_OVERRIDE_REASON_REQUIRED', { field: 'inherentRating', derived: 'High' }, 'Give a reason for overriding the derived rating (High).'],
    ['DATE_INVALID', { field: 'targetDate', label: 'Target date' }, 'Enter a date as dd/mm/yyyy, for example 30/11/2026.'],
    ['VALUE_REQUIRED', { field: 'riskStatement', label: 'Risk statement' }, 'Enter the risk statement.'],
    ['VALUE_REQUIRED', { field: 'riskCategory', label: 'Category' }, 'Enter a category.'],
    ['VALUE_TOO_LONG', { field: 'riskStatement' }, 'Use 65,535 characters or fewer.'],
    ['VALUE_TOO_LONG', { field: 'inherentRatingOverrideReason' }, 'Use 500 characters or fewer.'],
    // 18-REVIEW BB-02 (R2): the two category fields are stored at 255 characters, and the bulk save bounds them there.
    ['VALUE_TOO_LONG', { field: 'riskCategory' }, 'Use 255 characters or fewer.'],
    ['VALUE_TOO_LONG', { field: 'riskSubCategory' }, 'Use 255 characters or fewer.'],
    ['VALUE_NOT_ALLOWED', { field: 'treatmentStatus', label: 'Treatment status' }, 'Choose a treatment status.'],
    ['RECORD_NOT_FOUND', { field: 'informationSystemImpacted', label: 'Impacted system' }, 'Choose an impacted system.'],
    ['OWNER_NOT_ELIGIBLE', { field: 'riskOwner', personName: 'Jane Smith' }, 'Jane Smith can’t be named here. Choose someone else.'],
    ['OWNER_NOT_ELIGIBLE', { field: 'riskOwner' }, 'That person can’t be named here. Choose someone else.'],
    ['OWNER_IS_ASSIGNED_ANALYST', { field: 'riskOwner', personName: 'Ava Analyst' }, 'Ava Analyst is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.'],
    ['EXECUTIVE_APPROVER_NOT_ELIGIBLE', { field: 'executiveApprover' }, 'That person can’t be named here. Choose someone else.'],
    ['EXECUTIVE_APPROVER_NOT_NEEDED', { field: 'executiveApprover', riskNumber: 'RSK-0003' }, 'RSK-0003 is no longer High or Critical, so it doesn’t need an executive approver. Refresh the page.'],
    ['DECISION_FIELD_NOT_WRITABLE', { field: 'isExempted' }, 'The exemption is recorded from the executive approver’s decision at release, so it can’t be set here.'],
  ] as const)('reads the cell reason %s as its X1 field sentence', (reason, extra, body) => {
    expect(riskCellReasonCopy(reason, { field: 'riskStatement', label: 'Risk statement', ...extra })).toEqual({ kind: 'field', body });
  });

  it('writes §3.5’s cell line and the override line before a save clears it', () => {
    expect(conflictCellLine({ yours: 'Likely', theirs: 'Possible', changedBy: 'Bob Doe', at: '21 Nov 2026, 2:15 pm' }))
      .toBe('Yours: Likely · Theirs: Possible, saved by Bob Doe 21 Nov 2026, 2:15 pm');
    expect(conflictCellLine({ yours: 'Likely', theirs: 'Possible', changedBy: null, at: null })).toBe('Yours: Likely · Theirs: Possible');
    expect(overrideClearedLine('Board accepted the exposure')).toBe('Changing likelihood or consequence clears the override “Board accepted the exposure”.');
  });
});

describe('X2: paste and copy', () => {
  it.each([
    [{ case: 'nothing-to-paste' }, 'The clipboard holds no cells to paste.'],
    [{ case: 'too-many-risks', total: 1_012 }, 'This paste would make 1,012 risks, more than the 1,000 an assessment holds.'],
    [{ case: 'unknown-risk', value: 'RSK-9999' }, 'RSK-9999 isn’t a risk in this assessment.'],
    [{ case: 'no-person', value: 'Pat' }, 'No one eligible is called “Pat”.'],
    [{ case: 'several-people', value: 'Pat' }, 'More than one person is called “Pat”. Choose in the cell after pasting.'],
    [{ case: 'unknown-control', value: 'CTL-9' }, 'CTL-9 isn’t a control in the library.'],
    [{ case: 'no-record', kind: 'information system', value: 'Payroll' }, 'No information system is called “Payroll”.'],
    [{ case: 'several-records', kind: 'information system', value: 'Payroll' }, 'More than one information system is called “Payroll”. Choose in the cell after pasting.'],
    [{ case: 'clipboard-blocked' }, 'Your browser blocked the clipboard. Use Ctrl+C or Ctrl+V.'],
  ] as const)('reads %o verbatim', (paste, body) => {
    expect(riskTablePasteCopy(paste).body).toBe(body);
  });
});

describe('X3: import', () => {
  it('reads each addition to family S verbatim, X1’s round and release rows with imported for saved', () => {
    expect(riskImportRefusal({ case: 'not-an-active-risk', value: 'RSK-0099', assessmentNumber: 'RA-2026-0042' }))
      .toEqual({ kind: 'row', body: 'RSK-0099 isn’t an active risk in RA-2026-0042.' });
    expect(riskImportRefusal({ case: 'drifted', risks: 2 })).toEqual({
      kind: 'blocked',
      title: 'Risks changed since your preview',
      body: '2 risks were saved by someone else after you previewed. Nothing was imported.',
      action: 'Preview again',
    });
    expect(riskImportRefusal({ case: 'drifted', risks: 1 }).body).toBe('1 risk was saved by someone else after you previewed. Nothing was imported.');
    expect(riskImportRefusal({ case: 'paused-or-released', reason: 'ACCEPTANCE_ROUND_OPEN', assessmentNumber: 'RA-2026-0042' }))
      .toEqual({ kind: 'blocked', body: 'A round opened for RA-2026-0042, so nothing was imported. Your changes are kept; save them once the round is closed or recalled.' });
    expect(riskImportRefusal({ case: 'paused-or-released', reason: 'ASSESSMENT_NOT_MUTABLE', assessmentNumber: 'RA-2026-0042' }))
      .toEqual({ kind: 'blocked', body: 'RA-2026-0042 was released, so nothing was imported. Your changes are kept in this tab until you discard them.', action: 'Refresh page' });
    expect(riskImportRefusal({ case: 'several-records', kind: 'information asset', value: 'Ledger' }).body)
      .toBe('More than one information asset is called “Ledger”. Choose in the risk table after the import.');
  });
});

describe('X4: views', () => {
  it('reads each row verbatim with its kind', () => {
    expect(savedViewRefusal({ case: 'name-taken', name: 'My open risks' })).toEqual({ kind: 'field', body: 'You already have a view called “My open risks”.' });
    expect(savedViewRefusal({ case: 'not-view-owner', owner: 'Bob Doe' })).toEqual({ kind: 'blocked', body: 'Only Bob Doe can change this view. Save it as your own view instead.' });
    expect(savedViewRefusal({ case: 'not-found' })).toEqual({ kind: 'blocked', body: 'That view is no longer available. Showing Standard.' });
    expect(savedViewRefusal({ case: 'network' })).toEqual({ kind: 'retryable', body: 'We couldn’t save the view. Try again.', action: 'Try again' });
  });
});

describe('the module’s place (F-B20; pilot amendment 10)', () => {
  const source = readFileSync(resolve(__dirname, 'risk-table-refusal-copy.ts'), 'utf8');
  const shared = readFileSync(resolve(__dirname, 'refusal-copy.ts'), 'utf8');

  it('is zod-free, has no directive and imports no value from refusal-copy.ts', () => {
    expect(source).not.toMatch(/^['"]use (client|server)['"]/m);
    expect(source).not.toMatch(/from 'zod'/);
    expect(source).not.toMatch(/^import (?!type )[^\n]*refusal-copy'/m);
  });

  it('leaves refusal-copy.ts without family X', () => {
    for (const name of ['riskTableSaveRefusal', 'riskCellReasonCopy', 'riskTablePasteCopy', 'riskImportRefusal', 'savedViewRefusal']) {
      expect(shared).not.toContain(name);
    }
  });
});
