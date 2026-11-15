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
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock('../assessments/assessment-service', () => ({
  updateRisk,
  createControlImplementation,
  updateControlImplementation,
  deleteControlImplementation,
}));
vi.mock('./risk-service', () => ({
  getRiskDetail, listRiskRegisterAssessments, searchRiskRegisterOwners, searchRiskRegisterSystems, searchRiskRegisterAssets,
}));
vi.mock('next/cache', () => ({ revalidatePath }));

afterEach(() => {
  for (const mock of [
    updateRisk, createControlImplementation, updateControlImplementation,
    deleteControlImplementation, getRiskDetail, revalidatePath,
    listRiskRegisterAssessments, searchRiskRegisterOwners, searchRiskRegisterSystems, searchRiskRegisterAssets,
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

  it('reports an unavailable assessment search without its detail', async () => {
    listRiskRegisterAssessments.mockResolvedValue(failure(503));

    const result = await actions.searchRiskRegisterRelationsAction({ kind: 'assessments', search: 'payroll' });
    expect(result).toEqual({ ok: false, formError: 'Relation search is unavailable. Try again.' });
  });
});
