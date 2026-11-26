import { describe, expect, it } from 'vitest';

import { addNewRow, addPlannedControl, applyCellEdits, changedCellCount, changeSetToRequest, emptyChangeSet, type ChangeSet, type SaveOutcome, type StoredRow } from './risk-table-domain';
import { saveToastText, withoutSavedEdits } from './risk-table-save-outcome';

/*
 * 18-REVIEW WD-05: edits typed while a save is in flight. Once the save answers, an edit or a control kept on a new row
 * the save created moves to the created risk, and a kept edit of a cell the save sent takes the saved value as its base,
 * so the next save neither updates `new-1` (a 404 for the whole batch) nor conflicts with the person's own save.
 */

const storedRow = (documentId: string, fields: Record<string, unknown> = {}): StoredRow => ({ documentId, riskStatement: null, riskCause: null, comments: null, ...fields });

function outcome(fields: Partial<SaveOutcome> = {}): SaveOutcome {
  return { changed: true, updated: [], created: [], controls: [], risks: [], ...fields };
}

describe('withoutSavedEdits after a save that created a row (WD-05)', () => {
  function sentWithNewRow(): ChangeSet {
    const { set, key } = addNewRow(emptyChangeSet('a1'));
    expect(key).toBe('new-1');
    return applyCellEdits(set, [{ rowId: 'new-1', field: 'riskStatement', value: 'Vendor portal unpatched', current: null, label: null }]);
  }

  it('moves an edit and a control typed on the new row during the save to the created risk, as edits of a stored row', () => {
    const sent = sentWithNewRow();
    const later = addPlannedControl(
      applyCellEdits(sent, [{ rowId: 'new-1', field: 'riskCause', value: 'No patch window', current: null, label: null }]),
      { rowId: 'new-1', controlId: 'control-7', label: 'CTL-07 · Patching' },
    );
    const result = outcome({
      created: [{ key: 'new-1', riskId: 'risk-9', riskNumber: 'RSK-0009' }],
      risks: [storedRow('risk-9', { riskStatement: 'Vendor portal unpatched' })],
    });
    const after = withoutSavedEdits(later, sent, result);
    expect(after.newRows).toEqual([]);
    expect(Object.keys(after.edits)).toEqual(['risk-9']);
    expect(after.edits['risk-9']).toEqual({ riskCause: { value: 'No patch window', base: null, label: null } });
    expect(after.controls).toEqual([{ rowId: 'risk-9', controlId: 'control-7', label: 'CTL-07 · Patching' }]);
    const body = changeSetToRequest(after, result.risks);
    expect(body.updates).toEqual([{ riskId: 'risk-9', fields: { riskCause: 'No patch window' }, bases: { riskCause: null } }]);
    expect(body.creates).toEqual([]);
    expect(body.controls).toEqual([{ riskId: 'risk-9', controlId: 'control-7', fields: { controlStatus: 'Planned' } }]);
  });

  it('rebases a re-edit of the created row’s sent cell on the saved value', () => {
    const sent = sentWithNewRow();
    const later = applyCellEdits(sent, [{ rowId: 'new-1', field: 'riskStatement', value: 'Vendor portal unpatched for months', current: null, label: null }]);
    const result = outcome({
      created: [{ key: 'new-1', riskId: 'risk-9', riskNumber: 'RSK-0009' }],
      risks: [storedRow('risk-9', { riskStatement: 'Vendor portal unpatched' })],
    });
    expect(withoutSavedEdits(later, sent, result).edits).toEqual({
      'risk-9': { riskStatement: { value: 'Vendor portal unpatched for months', base: 'Vendor portal unpatched', label: null } },
    });
  });
});

describe('withoutSavedEdits after a save of an existing row (WD-05)', () => {
  const sent = applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'risk-1', field: 'riskStatement', value: 'A sharper statement', current: 'Original statement', label: null }]);
  const result = outcome({
    updated: [{ riskId: 'risk-1', fields: ['riskStatement'] }],
    risks: [storedRow('risk-1', { riskStatement: 'A sharper statement' })],
  });

  it('rebases a cell edited again during the save on the value the save stored, not the value before it', () => {
    const later = applyCellEdits(sent, [{ rowId: 'risk-1', field: 'riskStatement', value: 'The sharpest statement', current: 'Original statement', label: null }]);
    expect(withoutSavedEdits(later, sent, result).edits).toEqual({
      'risk-1': { riskStatement: { value: 'The sharpest statement', base: 'A sharper statement', label: null } },
    });
  });

  it('still drops what the save carried and keeps a different field typed during the save', () => {
    const later = applyCellEdits(sent, [{ rowId: 'risk-1', field: 'comments', value: 'Typed during the save', current: null, label: null }]);
    expect(withoutSavedEdits(later, sent, result).edits).toEqual({ 'risk-1': { comments: { value: 'Typed during the save', base: null, label: null } } });
  });
});

/*
 * 18-REVIEW WD-06 (R6; pilot amendment 20; D-15's "the toast says so"): a save that created mitigation controls says, in
 * the toast's second line, that Undo won't remove them. WD-11: a new row's controls are part of its one change, as the
 * bar counts them (changedCellCount; 18-12 decision 22), so the toast's count agrees with the bar's.
 */
describe('the save toast names the controls the batch created (WD-06, WD-11)', () => {
  const control = (riskId: string, id: string, created = true) => ({ riskId, controlImplementationId: id, controlNumber: null, created });
  const body = { updates: [], creates: [], controls: [] };

  it('reads amendment 20’s line for one created control and for several', () => {
    const one = saveToastText(outcome({ controls: [control('risk-1', 'ci-1')] }), body);
    expect(one.text).toBe('Saved 1 change to 1 risk.');
    expect(one.controlsDetail).toBe('Undo won’t remove the 1 new control. Remove it from its risk if needed.');
    const three = saveToastText(outcome({ controls: [control('risk-1', 'ci-1'), control('risk-1', 'ci-2'), control('risk-2', 'ci-3')] }), body);
    expect(three.text).toBe('Saved 3 changes to 2 risks.');
    expect(three.controlsDetail).toBe('Undo won’t remove the 3 new controls. Remove them from their risk if needed.');
  });

  it('has no control line when the batch created no control', () => {
    expect(saveToastText(outcome({ controls: [control('risk-1', 'ci-1', false)] }), body).controlsDetail).toBeNull();
    expect(saveToastText(outcome(), body).controlsDetail).toBeNull();
  });

  it('counts a new row with two controls as one change, as the bar does, and still names its controls', () => {
    const { set } = addNewRow(emptyChangeSet('a1'));
    const withControls = addPlannedControl(addPlannedControl(set, { rowId: 'new-1', controlId: 'c-1', label: 'CTL-01' }), { rowId: 'new-1', controlId: 'c-2', label: 'CTL-02' });
    expect(changedCellCount(withControls)).toBe(1);
    const toast = saveToastText(outcome({
      created: [{ key: 'new-1', riskId: 'risk-9', riskNumber: 'RSK-0009' }],
      controls: [control('risk-9', 'ci-1'), control('risk-9', 'ci-2')],
    }), body);
    expect(toast.text).toBe('Saved 1 change to 1 risk.');
    expect(toast.changes).toBe(1);
    expect(toast.detail).toBe('1 new risk stays if you undo. Withdraw it from its detail sheet if needed.');
    expect(toast.controlsDetail).toBe('Undo won’t remove the 2 new controls. Remove them from their risk if needed.');
  });
});

/*
 * 18-REVIEW WD-12: the save's Undo never writes the executive approver. The saved risk (RiskChangesResult's risks item)
 * carries no approver, so the inverse has no saved value to send as its base, and naming an approver is the sheet's, with
 * 17.1's eligibility. When the save cleared the approver with a residual rating below High, Undo restores the rating only.
 */
describe('the save’s Undo leaves the executive approver to the sheet (WD-12)', () => {
  it('inverts the rating the save changed and never the approver it cleared', async () => {
    const { inverseOfSavedBatch } = await import('./risk-table-save-outcome');
    const before = [storedRow('risk-1', { residualRating: 'High', executiveApprover: 'user-eve' })];
    const result = outcome({
      updated: [{ riskId: 'risk-1', fields: ['residualRating', 'executiveApprover'] }],
      risks: [storedRow('risk-1', { residualRating: 'Moderate' })],
    });
    expect(inverseOfSavedBatch(result, before)).toEqual({
      updates: [{ riskId: 'risk-1', fields: { residualRating: 'High' }, bases: { residualRating: 'Moderate' } }],
      creates: [],
      controls: [],
    });
    expect(inverseOfSavedBatch(outcome({ updated: [{ riskId: 'risk-1', fields: ['executiveApprover'] }], risks: result.risks }), before)).toBeNull();
  });
});
