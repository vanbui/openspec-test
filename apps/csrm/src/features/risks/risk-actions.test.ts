import { afterEach, describe, expect, it, vi } from 'vitest';

import * as actions from './risk-actions';

const updateRisk = vi.hoisted(() => vi.fn());
const createControlImplementation = vi.hoisted(() => vi.fn());
const updateControlImplementation = vi.hoisted(() => vi.fn());
const deleteControlImplementation = vi.hoisted(() => vi.fn());
const getRiskDetail = vi.hoisted(() => vi.fn());
const listRiskRegisterAssessments = vi.hoisted(() => vi.fn());
const searchRiskRegisterOwners = vi.hoisted(() => vi.fn());
const searchRiskRegisterSystems = vi.hoisted(() => vi.fn());
const searchRiskRegisterAssets = vi.hoisted(() => vi.fn());
const listRiskRegisterControls = vi.hoisted(() => vi.fn());
const listRiskRegisterRiskTypes = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock('../assessments/assessment-service', () => ({
  updateRisk,
  createControlImplementation,
  updateControlImplementation,
  deleteControlImplementation,
}));
vi.mock('./risk-service', () => ({
  getRiskDetail, listRiskRegisterAssessments, searchRiskRegisterOwners, searchRiskRegisterSystems, searchRiskRegisterAssets,
  listRiskRegisterControls, listRiskRegisterRiskTypes,
}));
vi.mock('next/cache', () => ({ revalidatePath }));

afterEach(() => {
  for (const mock of [
    updateRisk, createControlImplementation, updateControlImplementation,
    deleteControlImplementation, getRiskDetail, revalidatePath,
    listRiskRegisterAssessments, searchRiskRegisterOwners, searchRiskRegisterSystems, searchRiskRegisterAssets,
    listRiskRegisterControls, listRiskRegisterRiskTypes,
  ]) mock.mockReset();
});

const success = (data: unknown = { documentId: 'result-1' }) => ({ data, error: null });
const failure = (status: number) => ({ data: null, error: { message: 'private failure detail', status } });
const authoritativeDetail = { documentId: 'risk/1', riskNumber: 'RSK-0001', parentLock: 'released' };

describe('Risk detail Server Action boundary', () => {
  it('rejects unknown and server-owned fields while preserving submitted values and field errors', async () => {
    const input = {
      riskId: 'risk-1',
      values: { riskStatement: 'Keep this value', assessment: 'forged', parentLock: 'released', createdBy: 'forged' },
    };

    await expect(actions.updateRiskDetailAction(input)).resolves.toMatchObject({
      ok: false,
      values: input.values,
      fieldErrors: {
        assessment: expect.any(Array), parentLock: expect.any(Array), createdBy: expect.any(Array),
      },
    });
    expect(updateRisk).not.toHaveBeenCalled();
    expect(getRiskDetail).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('rejects forged mitigation ancestry, workflow, identity, and outer fields', async () => {
    const createInput = {
      riskId: 'risk-1',
      values: { control: 'control-1', assessment: 'forged', parentLock: 'mutable', createdBy: 'forged' },
    };
    const updateInput = {
      riskId: 'risk-1', implementationId: 'implementation-1', forgedOuter: true,
      values: { evidence: 'Keep this value' },
    };
    await expect(actions.createMitigationControlAction(createInput)).resolves.toMatchObject({
      ok: false,
      values: createInput.values,
      fieldErrors: { assessment: expect.any(Array), parentLock: expect.any(Array), createdBy: expect.any(Array) },
    });
    await expect(actions.updateMitigationControlAction(updateInput)).resolves.toMatchObject({
      ok: false,
      values: updateInput.values,
      fieldErrors: { forgedOuter: expect.any(Array) },
    });
    expect(createControlImplementation).not.toHaveBeenCalled();
    expect(updateControlImplementation).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('routes delta-only Risk and mitigation values through existing services and revalidates exact paths on success', async () => {
    updateRisk.mockResolvedValueOnce(success());
    createControlImplementation.mockResolvedValueOnce(success());
    updateControlImplementation.mockResolvedValueOnce(success());
    deleteControlImplementation.mockResolvedValueOnce(success(undefined));

    const riskResult = await actions.updateRiskDetailAction({ riskId: 'risk/1', values: { riskStatement: 'Changed only' } });
    await actions.createMitigationControlAction({ riskId: 'risk/1', values: { control: 'control-1', controlStatus: 'Planned' } });
    await actions.updateMitigationControlAction({
      riskId: 'risk/1', implementationId: 'implementation-1', values: { evidence: 'Changed evidence' },
    });
    await actions.deleteMitigationControlAction({ riskId: 'risk/1', implementationId: 'implementation-1' });

    expect(updateRisk).toHaveBeenCalledWith('risk/1', { riskStatement: 'Changed only' });
    expect(riskResult).toEqual({ ok: true, data: { documentId: 'result-1' } });
    expect(createControlImplementation).toHaveBeenCalledWith('risk/1', { control: 'control-1', controlStatus: 'Planned' });
    expect(updateControlImplementation).toHaveBeenCalledWith('implementation-1', { evidence: 'Changed evidence' });
    expect(deleteControlImplementation).toHaveBeenCalledWith('implementation-1');
    expect(revalidatePath.mock.calls).toEqual(Array.from({ length: 4 }, () => [
      ['/app/risks'], ['/app/risks/risk%2F1'],
    ]).flat());
    expect(getRiskDetail).not.toHaveBeenCalled();
  });

  it('does not call mutations for empty update deltas', async () => {
    await expect(actions.updateRiskDetailAction({ riskId: 'risk-1', values: {} })).resolves.toMatchObject({ ok: false });
    await expect(actions.updateMitigationControlAction({
      riskId: 'risk-1', implementationId: 'implementation-1', values: {},
    })).resolves.toMatchObject({ ok: false });
    expect(updateRisk).not.toHaveBeenCalled();
    expect(updateControlImplementation).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ['update Risk', () => actions.updateRiskDetailAction({ riskId: 'risk/1', values: { comments: 'changed' } }), updateRisk],
    ['create mitigation', () => actions.createMitigationControlAction({ riskId: 'risk/1', values: { control: 'control-1' } }), createControlImplementation],
    ['update mitigation', () => actions.updateMitigationControlAction({ riskId: 'risk/1', implementationId: 'implementation-1', values: { evidence: 'changed' } }), updateControlImplementation],
    ['delete mitigation', () => actions.deleteMitigationControlAction({ riskId: 'risk/1', implementationId: 'implementation-1' }), deleteControlImplementation],
  ])('performs one authoritative detail read after a 409 from %s', async (_name, invoke, mutation) => {
    mutation.mockResolvedValueOnce(failure(409));
    getRiskDetail.mockResolvedValueOnce(success(authoritativeDetail));

    await expect(invoke()).resolves.toEqual({
      ok: false,
      conflict: true,
      authoritativeDetail,
      formError: 'This Risk changed. Your edits were not saved.',
    });
    expect(getRiskDetail).toHaveBeenCalledTimes(1);
    expect(getRiskDetail).toHaveBeenCalledWith('risk/1');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('returns a safe not-available conflict with no Risk projection when authoritative refresh fails', async () => {
    updateRisk.mockResolvedValueOnce(failure(409));
    getRiskDetail.mockResolvedValueOnce(failure(404));
    const input = { riskId: 'risk-1', values: { comments: 'must not leak' } };

    const result = await actions.updateRiskDetailAction(input);
    expect(result).toEqual({
      ok: false,
      conflict: true,
      notAvailable: true,
      formError: 'This Risk is no longer available.',
    });
    expect(JSON.stringify(result)).not.toContain('must not leak');
    expect(getRiskDetail).toHaveBeenCalledTimes(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([400, 403, 404, 503])('normalizes %s safely, preserves values, and does not reload or invalidate', async (status) => {
    const input = { riskId: 'risk-1', values: { comments: 'Keep this value' } };
    updateRisk.mockResolvedValueOnce(failure(status));
    const result = await actions.updateRiskDetailAction(input);
    expect(result).toMatchObject({ ok: false, values: input.values, formError: expect.any(String) });
    expect(JSON.stringify(result)).not.toContain('private failure detail');
    expect(getRiskDetail).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

/*
 * D-32 and UAT-048: the Risk register's Related assessment picker searches on the server, which matches the number,
 * the summary or the request title, beyond the first page. The action passes the term through and keeps the
 * server's order, so an assessment found by its request title is never dropped for a label that does not contain it.
 */
describe('the Risk register relation search', () => {
  const option = (index: number) => ({ documentId: `assessment-${index}`, label: `ASM-2026-${String(index).padStart(5, '0')} · UAT-A: Brightwage People cloud HR` });

  it('passes the term to the server assessment search once and returns its first 20 options unfiltered', async () => {
    const options = Array.from({ length: 25 }, (_, index) => option(index));
    listRiskRegisterAssessments.mockResolvedValue({ data: options, error: null });

    const result = await actions.searchRiskRegisterRelationsAction({ kind: 'assessments', search: '  payroll ' });

    expect(listRiskRegisterAssessments).toHaveBeenCalledTimes(1);
    expect(listRiskRegisterAssessments).toHaveBeenCalledWith('payroll');
    expect(result).toEqual({ ok: true, data: options.slice(0, 20) });
  });

  it('keeps searching the other relations as before', async () => {
    searchRiskRegisterOwners.mockResolvedValue({ data: [{ documentId: 'bob', label: 'Bob Doe' }, { documentId: 'alice', label: 'Alice Analyst' }], error: null });

    await expect(actions.searchRiskRegisterRelationsAction({ kind: 'owners', search: 'bob' })).resolves.toEqual({ ok: true, data: [{ documentId: 'bob', label: 'Bob Doe' }] });
    expect(searchRiskRegisterOwners).toHaveBeenCalledWith('bob');
    expect(listRiskRegisterAssessments).not.toHaveBeenCalled();
  });

  /* Phase 17 (D-52, D-55): the owners branch searches people, so it needs two letters; the other kinds keep one. */
  it('refuses a one-letter owner search without a service call, and keeps one letter for the other relations', async () => {
    await expect(actions.searchRiskRegisterRelationsAction({ kind: 'owners', search: 'a' })).resolves.toEqual({ ok: false, formError: 'Enter a valid relation search.' });
    await expect(actions.searchRiskRegisterRelationsAction({ kind: 'owners', search: ' a ' })).resolves.toMatchObject({ ok: false });
    expect(searchRiskRegisterOwners).not.toHaveBeenCalled();

    searchRiskRegisterSystems.mockResolvedValue({ data: [{ documentId: 'system-a', label: 'Accounts' }], error: null });
    await expect(actions.searchRiskRegisterRelationsAction({ kind: 'systems', search: 'a' })).resolves.toEqual({ ok: true, data: [{ documentId: 'system-a', label: 'Accounts' }] });
    expect(searchRiskRegisterSystems).toHaveBeenCalledWith('a');
    searchRiskRegisterAssets.mockResolvedValue({ data: [], error: null });
    await actions.searchRiskRegisterRelationsAction({ kind: 'assets', search: 'a' });
    expect(searchRiskRegisterAssets).toHaveBeenCalledWith('a');
    listRiskRegisterAssessments.mockResolvedValue({ data: [], error: null });
    await actions.searchRiskRegisterRelationsAction({ kind: 'assessments', search: 'a' });
    expect(listRiskRegisterAssessments).toHaveBeenCalledWith('a');

    searchRiskRegisterOwners.mockResolvedValue({ data: [], error: null });
    await actions.searchRiskRegisterRelationsAction({ kind: 'owners', search: 'al' });
    expect(searchRiskRegisterOwners).toHaveBeenCalledWith('al');
  });

  /* 20-REVIEW WT-09 / WC-02 (§6.2; X-2): Control and Risk Type search the whole library on the server, past its first page. */
  it('sends the Control and Risk Type terms to the server and keeps its matches, past the first page', async () => {
    const controls = Array.from({ length: 25 }, (_, index) => ({ documentId: `control-${index}`, label: `CTL-${String(index + 100).padStart(3, '0')} — Control ${index}` }));
    listRiskRegisterControls.mockResolvedValue({ data: controls, error: null });
    const result = await actions.searchRiskRegisterRelationsAction({ kind: 'controls', search: '  encryption ' });
    expect(listRiskRegisterControls).toHaveBeenCalledWith('encryption');
    // The server matched them (by number, name or description), so none is dropped for a label without the term.
    expect(result).toEqual({ ok: true, data: controls.slice(0, 20) });

    listRiskRegisterRiskTypes.mockResolvedValue({ data: [{ documentId: 'type-9', label: 'Supplier access' }], error: null });
    await expect(actions.searchRiskRegisterRelationsAction({ kind: 'riskTypes', search: 'vendor' })).resolves.toEqual({ ok: true, data: [{ documentId: 'type-9', label: 'Supplier access' }] });
    expect(listRiskRegisterRiskTypes).toHaveBeenCalledWith('vendor');
  });

  it('reports an unavailable assessment search without its detail', async () => {
    listRiskRegisterAssessments.mockResolvedValue(failure(503));

    const result = await actions.searchRiskRegisterRelationsAction({ kind: 'assessments', search: 'payroll' });
    expect(result).toEqual({ ok: false, formError: 'Relation search is unavailable. Try again.' });
  });
});

/* 18-15 Task 4 (D-14; X-56): the Risk Register's form sends bases, and a stale field returns its conflicts. */
describe('updateRiskDetailAction with bases (18-15)', () => {
  const conflict = { riskId: 'risk-1', field: 'riskStatement', base: 'Old statement', current: 'Newer statement', changedBy: { documentId: 'cara-id', displayName: 'Cara Lee' }, changedAt: '2026-11-21T03:15:00.000Z' };

  it('sends the bases for the changed fields', async () => {
    updateRisk.mockResolvedValueOnce(success());
    await actions.updateRiskDetailAction({ riskId: 'risk-1', values: { riskStatement: 'Mine' }, bases: { riskStatement: 'Old statement' } });
    expect(updateRisk).toHaveBeenCalledWith('risk-1', { riskStatement: 'Mine' }, { riskStatement: 'Old statement' });
  });

  it('returns each stale field on 409 RISK_CHANGES_CONFLICT, and reads the risk again only to name its people and records (WR-08)', async () => {
    const owner = { ...conflict, field: 'riskOwner', base: 'user-alice', current: 'user-carol' };
    const system = { ...conflict, field: 'informationSystemImpacted', base: null, current: 'system-new' };
    updateRisk.mockResolvedValueOnce({ data: undefined, error: { status: 409, reason: 'RISK_CHANGES_CONFLICT', conflicts: [conflict, owner, system] } });
    getRiskDetail.mockResolvedValueOnce(success({
      documentId: 'risk-1',
      riskOwner: { documentId: 'user-carol', displayName: 'Carol New' },
      treatmentOwner: { documentId: 'user-bob', displayName: 'Bob Doe' },
      informationSystemImpacted: { documentId: 'system-new', name: 'New ledger' },
      informationAssetImpacted: null,
    }));
    const result = await actions.updateRiskDetailAction({ riskId: 'risk-1', values: { riskStatement: 'Mine' }, bases: { riskStatement: 'Old statement' } });
    expect(result).toMatchObject({ ok: false, reason: 'RISK_CHANGES_CONFLICT', conflicts: [conflict, owner, system], formError: '3 changes conflict with newer saves' });
    expect(result).toMatchObject({ conflictNames: { 'user-carol': 'Carol New', 'system-new': 'New ledger' } });
    expect(Object.keys((result as { conflictNames: object }).conflictNames)).toHaveLength(2);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('keeps the conflict when the re-read for names fails, with no names', async () => {
    updateRisk.mockResolvedValueOnce({ data: undefined, error: { status: 409, reason: 'RISK_CHANGES_CONFLICT', conflicts: [conflict] } });
    getRiskDetail.mockResolvedValueOnce({ data: undefined, error: { status: 503 } });
    const result = await actions.updateRiskDetailAction({ riskId: 'risk-1', values: { riskStatement: 'Mine' }, bases: { riskStatement: 'Old statement' } });
    expect(result).toMatchObject({ ok: false, reason: 'RISK_CHANGES_CONFLICT', conflicts: [conflict], conflictNames: {} });
  });

  it('refuses a base for a field the save does not send', async () => {
    const result = await actions.updateRiskDetailAction({ riskId: 'risk-1', values: { riskStatement: 'Mine' }, bases: { riskCause: 'Old cause' } });
    expect(result).toMatchObject({ ok: false });
    expect(updateRisk).not.toHaveBeenCalled();
  });
});

/* 18-REVIEW WD-01: a base is the stored value, bounded as the field is (65,535 characters), never at 10,000. */
describe('updateRiskDetailAction bases bound (WD-01)', () => {
  it('sends a 12,000-character base for a long stored statement', async () => {
    const stored = 'S'.repeat(12_000);
    updateRisk.mockResolvedValueOnce(success());
    const result = await actions.updateRiskDetailAction({ riskId: 'risk-1', values: { riskStatement: 'Mine' }, bases: { riskStatement: stored } });
    expect(result).toMatchObject({ ok: true });
    expect(updateRisk).toHaveBeenCalledWith('risk-1', { riskStatement: 'Mine' }, { riskStatement: stored });
  });

  it('refuses a base over the fields’ 65,535 characters', async () => {
    const result = await actions.updateRiskDetailAction({ riskId: 'risk-1', values: { riskStatement: 'Mine' }, bases: { riskStatement: 'S'.repeat(65_536) } });
    expect(result).toMatchObject({ ok: false });
    expect(updateRisk).not.toHaveBeenCalled();
  });
});
