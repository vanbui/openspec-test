import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RiskChangesResult } from './risk-table-schema';

const saveRiskChanges = vi.hoisted(() => vi.fn());
// 18-19: the import's preview and commit, whose refusals the actions word.
const previewRiskImport = vi.hoisted(() => vi.fn());
const commitRiskImport = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock('./risk-table-service', () => ({ saveRiskChanges, previewRiskImport, commitRiskImport }));
vi.mock('next/cache', () => ({ revalidatePath }));
// 18-13: the paste lookups' typed reads, so the action module loads without the server-only transport (paged from 18-REVIEW WD-03).
const listRiskTypes = vi.fn();
const listAdministrationControls = vi.fn();
// 18-REVIEW WD-03: the paged list reads the paste matches exact names across.
const listInformationSystems = vi.fn();
const listInformationAssets = vi.fn();
// 18-15: the sheet's on-open reads (D-27), each per risk or per assessment.
const listControlImplementations = vi.fn();
const listRiskAiProposals = vi.fn();
const listResponseRounds = vi.fn();
const getMyResponse = vi.fn();
vi.mock('../assessments/assessment-service', () => ({ listRiskTypes, listControlImplementations }));
vi.mock('../risk-curation/risk-curation-service', () => ({ listRiskAiProposals }));
vi.mock('../responses/responses-service', () => ({ listResponseRounds, getMyResponse }));
vi.mock('../administration/administration-service', () => ({ listAdministrationControls, listInformationSystems, listInformationAssets }));
// 18-19: the import and export actions read the viewer's zone, a server-only module.
vi.mock('../../lib/time/viewer-time-zone', () => ({ readViewerTimeZone: async () => null }));

const { saveRiskChangesAction, resolvePasteValuesAction, loadRiskSheetAction, previewRiskImportAction, commitRiskImportAction } = await import('./risk-table-actions');

afterEach(() => {
  saveRiskChanges.mockReset();
  revalidatePath.mockReset();
});

const body = {
  updates: [{ riskId: 'risk-1', fields: { riskStatement: 'A sharper statement' }, bases: { riskStatement: 'Original statement 1' } }],
  creates: [],
  controls: [],
};

function result(overrides: Partial<RiskChangesResult> = {}): RiskChangesResult {
  return {
    batchId: '6f1d8a43-2f0e-4c8e-9a51-3f3f3f3f3f3f',
    changed: true,
    firstChangedRiskId: 'risk-1',
    updated: [{ riskId: 'risk-1', fields: ['riskStatement'] }],
    created: [],
    controls: [],
    overridesCleared: [],
    risks: [],
    ...overrides,
  };
}

describe('saveRiskChangesAction (18-UI-SPEC §3.4; D-13)', () => {
  it('validates its input before any call: the closed body, a duplicate risk and an empty save are refused', async () => {
    const invalid = [
      undefined,
      { assessmentId: '', body },
      { assessmentId: 'a1', body: { ...body, extra: true } },
      { assessmentId: 'a1', body: { updates: [{ riskId: 'risk-1', fields: { notAField: 'x' } }], creates: [], controls: [] } },
      { assessmentId: 'a1', body: { updates: [body.updates[0], body.updates[0]], creates: [], controls: [] } },
      { assessmentId: 'a1', body: { updates: [], creates: [], controls: [] } },
      { assessmentId: 'a1', body: { updates: Array.from({ length: 1_001 }, (_, index) => ({ riskId: `risk-${index}`, fields: { comments: 'x' } })), creates: [], controls: [] } },
      { assessmentId: 'a1', body, extra: 1 },
    ];
    for (const input of invalid) {
      await expect(saveRiskChangesAction(input)).resolves.toMatchObject({ ok: false, status: 400 });
    }
    expect(saveRiskChanges).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('saves once through the service and, when the save changed something, revalidates the record’s routes', async () => {
    saveRiskChanges.mockResolvedValue({ data: result(), error: null });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body })).resolves.toEqual({ ok: true, result: result() });
    expect(saveRiskChanges).toHaveBeenCalledTimes(1);
    expect(saveRiskChanges).toHaveBeenCalledWith('a1', body);
    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual([
      '/app/review/assessments/a1',
      '/app/review/assessments/a1/risks',
      '/app/review/assessments/a1/history',
      '/app/review/assessments',
      '/app/risks',
      '/app/risks/risk-1',
    ]);
  });

  it('returns a save answered `changed: false` as it is and revalidates nothing, because nothing was written', async () => {
    const unchanged = result({ changed: false, firstChangedRiskId: null, updated: [] });
    saveRiskChanges.mockResolvedValue({ data: unchanged, error: null });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body })).resolves.toEqual({ ok: true, result: unchanged });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('maps a refusal with its status and reason, never the served message, and revalidates nothing', async () => {
    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'CSRM assessment is not mutable.', status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' } });
    const refused = await saveRiskChangesAction({ assessmentId: 'a1', body });
    expect(refused).toMatchObject({ ok: false, status: 409, reason: 'ASSESSMENT_NOT_MUTABLE', kind: 'blocked' });
    expect(JSON.stringify(refused)).not.toContain('CSRM assessment is not mutable.');

    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body })).resolves.toEqual({
      ok: false,
      kind: 'retryable',
      message: 'We couldn’t save your changes. They’re kept. Try again.',
      action: 'Try again',
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe('saveRiskChangesAction’s refusals (18-UI-SPEC §12 X1; family X)', () => {
  const context = { assessmentNumber: 'RA-2026-0042', riskNumber: 'RSK-0001' };

  it('reads each refusal in family X with the context the table passes, never the served message', async () => {
    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'ACCEPTANCE_ROUND_OPEN' } });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context })).resolves.toEqual({
      ok: false,
      status: 409,
      reason: 'ACCEPTANCE_ROUND_OPEN',
      kind: 'blocked',
      message: 'A round opened for RA-2026-0042, so nothing was saved. Your changes are kept; save them once the round is closed or recalled.',
    });
    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' } });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context })).resolves.toMatchObject({
      kind: 'blocked',
      message: 'RA-2026-0042 was released, so nothing was saved. Your changes are kept in this tab until you discard them.',
      action: 'Refresh page',
    });
    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'RISK_WITHDRAWN' } });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context })).resolves.toMatchObject({
      message: 'RSK-0001 was withdrawn, so its changes can’t be saved. Discard them, or reinstate it first.',
    });
  });

  it('returns the conflicting cells beside RISK_CHANGES_CONFLICT and the invalid cells beside RISK_CHANGES_INVALID', async () => {
    const conflicts = [{ riskId: 'risk-1', field: 'riskStatement', base: 'Original statement 1', current: 'Theirs', changedBy: null, changedAt: null }];
    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'RISK_CHANGES_CONFLICT', conflicts } });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context })).resolves.toEqual({
      ok: false,
      status: 409,
      reason: 'RISK_CHANGES_CONFLICT',
      kind: 'conflict',
      title: '1 change conflicts with newer saves',
      message: 'Someone saved these cells after you started editing, so nothing was saved. For each one, keep yours or take theirs.',
      conflicts,
    });
    const cells = [{ riskId: 'risk-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' }, { riskId: 'risk-2', field: 'riskStatement', reason: 'VALUE_REQUIRED' }];
    saveRiskChanges.mockResolvedValue({ data: null, error: { message: 'x', status: 400, reason: 'RISK_CHANGES_INVALID', cells } });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context })).resolves.toEqual({
      ok: false,
      status: 400,
      reason: 'RISK_CHANGES_INVALID',
      kind: 'field',
      title: '2 cells need attention, so nothing was saved',
      message: 'Fix the marked cells, then save again.',
      cells,
    });
  });

  it('refuses a context outside its bounds before any call', async () => {
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context: { assessmentNumber: '' } })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(saveRiskChangesAction({ assessmentId: 'a1', body, context: { ...context, extra: 1 } })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(saveRiskChanges).not.toHaveBeenCalled();
  });
});

/*
 * 18-13 (D-19; T-18-39): the paste preview's lookups for linked records and controls. Each distinct value is read once
 * through the existing typed reads and matched exactly, case ignored; several matches are never guessed between; a
 * failed read answers `ok: false` so the preview guesses nothing.
 */
describe('resolvePasteValuesAction (18-13)', () => {

  afterEach(() => {
    listRiskTypes.mockReset();
    listInformationSystems.mockReset();
    listInformationAssets.mockReset();
    listAdministrationControls.mockReset();
  });
  const onePage = <T,>(data: T[]) => ({ data: { data, meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: data.length } } }, error: null });

  it('matches the served Risk Types by name, case ignored', async () => {
    listRiskTypes.mockResolvedValue({ data: [{ documentId: 'type1', name: 'Access' }, { documentId: 'type2', name: 'Access control' }], error: null });
    const result = await resolvePasteValuesAction({ kind: 'riskType', values: [' access ', 'Unknown type', 'ACCESS'] });
    expect(result).toEqual({ ok: true, results: { access: { kind: 'match', id: 'type1', label: 'Access' }, 'unknown type': { kind: 'none' } } });
    expect(listRiskTypes).toHaveBeenCalledTimes(1);
  });

  it('searches systems one distinct value at a time and never guesses between two of the same name', async () => {
    listInformationSystems.mockResolvedValue(onePage([{ documentId: 'sys1', name: 'Payroll' }, { documentId: 'sys2', name: 'Payroll' }, { documentId: 'sys3', name: 'Payroll archive' }]));
    const result = await resolvePasteValuesAction({ kind: 'system', values: ['Payroll', 'payroll'] });
    expect(result).toEqual({ ok: true, results: { payroll: { kind: 'many' } } });
    expect(listInformationSystems).toHaveBeenCalledTimes(1);
    expect(listInformationSystems).toHaveBeenCalledWith(expect.objectContaining({ q: 'Payroll', page: 1, pageSize: 100 }));
    expect(listInformationAssets).not.toHaveBeenCalled();
  });

  it('matches assets by name and controls by control number', async () => {
    listInformationAssets.mockResolvedValue(onePage([{ documentId: 'asset1', name: 'Employee records' }]));
    expect(await resolvePasteValuesAction({ kind: 'asset', values: ['employee records'] })).toEqual({ ok: true, results: { 'employee records': { kind: 'match', id: 'asset1', label: 'Employee records' } } });
    listAdministrationControls.mockResolvedValue(onePage([{ documentId: 'ctl1', controlNumber: 'CTL-01', name: 'Access reviews', framework: 'ISO 27001' }, { documentId: 'ctl2', controlNumber: 'CTL-010', name: 'Backups', framework: 'ISO 27001' }]));
    const controls = await resolvePasteValuesAction({ kind: 'control', values: ['ctl-01'] });
    expect(controls.ok).toBe(true);
    expect(controls.ok && controls.results['ctl-01']).toMatchObject({ kind: 'match', id: 'ctl1' });
  });

  it('answers ok: false for a failed read or an invalid request, and reads nothing for the latter', async () => {
    listInformationSystems.mockResolvedValue({ data: null, error: { status: 403 } });
    expect(await resolvePasteValuesAction({ kind: 'system', values: ['Payroll'] })).toEqual({ ok: false });
    expect(await resolvePasteValuesAction({ kind: 'person', values: ['Jane'] })).toEqual({ ok: false });
    expect(await resolvePasteValuesAction({ kind: 'riskType', values: [] })).toEqual({ ok: false });
    expect(listRiskTypes).not.toHaveBeenCalled();
  });
});

/*
 * 18-REVIEW WD-03 (R15: 18-13 decision 3 reversed): the paste matches a name or a control number exactly across every
 * page a `containsi` search returns, as the import matches the whole table, bounded at ten pages of 100 per value. An
 * exact record that sorts past the first page is a match, not `No … is called`.
 */
describe('resolvePasteValuesAction across pages (WD-03)', () => {
  afterEach(() => {
    listInformationSystems.mockReset();
    listInformationAssets.mockReset();
    listAdministrationControls.mockReset();
  });

  const pageOf = <T,>(data: T[], page: number, pageCount: number) => ({ data: { data, meta: { pagination: { page, pageSize: 100, pageCount, total: pageCount * 100 } } }, error: null });
  const systems = (count: number, from = 0) => Array.from({ length: count }, (_, index) => ({ documentId: `sys-${from + index}`, name: `Chrome ${from + index} HR tools` }));

  it('matches an exact system name on the second page', async () => {
    listInformationSystems.mockImplementation(async (query: { page: number }) => (query.page === 1 ? pageOf(systems(100), 1, 2) : pageOf([{ documentId: 'sys-hr', name: 'HR' }], 2, 2)));
    expect(await resolvePasteValuesAction({ kind: 'system', values: ['hr'] })).toEqual({ ok: true, results: { hr: { kind: 'match', id: 'sys-hr', label: 'HR' } } });
  });

  it('answers many for two exact names on different pages', async () => {
    listInformationSystems.mockImplementation(async (query: { page: number }) => (query.page === 1
      ? pageOf([{ documentId: 'sys-a', name: 'HR' }, ...systems(99)], 1, 2)
      : pageOf([{ documentId: 'sys-b', name: 'hr' }], 2, 2)));
    expect(await resolvePasteValuesAction({ kind: 'system', values: ['HR'] })).toEqual({ ok: true, results: { hr: { kind: 'many' } } });
  });

  it('matches an exact control number on the second page', async () => {
    const controls = (count: number) => Array.from({ length: count }, (_, index) => ({ documentId: `ctl-${index}`, controlNumber: `CTL-1${index}`, name: `Control ${index}`, framework: 'ISO 27001' }));
    listAdministrationControls.mockImplementation(async (query: { page: number }) => (query.page === 1
      ? pageOf(controls(25), 1, 2)
      : pageOf([{ documentId: 'ctl-exact', controlNumber: 'CTL-1', name: 'Access reviews', framework: 'ISO 27001' }], 2, 2)));
    const result = await resolvePasteValuesAction({ kind: 'control', values: ['ctl-1'] });
    expect(result.ok && result.results['ctl-1']).toMatchObject({ kind: 'match', id: 'ctl-exact' });
  });

  it('reads at most ten pages for one value', async () => {
    listInformationSystems.mockImplementation(async (query: { page: number }) => pageOf(systems(100, query.page * 100), query.page, 50));
    expect(await resolvePasteValuesAction({ kind: 'system', values: ['hr'] })).toEqual({ ok: true, results: { hr: { kind: 'none' } } });
    expect(listInformationSystems.mock.calls.length).toBeLessThanOrEqual(10);
  });
});

/* 18-15 Task 2 (D-27; F-W17; T-18-76): the sheet's on-open read returns only this risk's data. */
describe('loadRiskSheetAction', () => {
  const job = (riskId: string | null, jobId: string) => ({ jobId, operation: 'risk-rewrite', riskId, status: 'running', attempt: 1, queuedAt: '2026-11-20T01:00:00.000Z' });
  const proposals = {
    assessmentId: 'assessment-1', editable: true, openCount: 5,
    openByRisk: [{ riskId: 'risk-1', count: 2 }, { riskId: 'risk-2', count: 3 }],
    lastAskedAt: null,
    actions: { suggest: { allowed: true, reason: null }, rewrite: { allowed: true, reason: null }, decide: { allowed: true, reason: null } },
    runs: [
      { runId: 'run-1', operation: 'risk-rewrite', riskId: 'risk-1' },
      { runId: 'run-2', operation: 'risk-rewrite', riskId: 'risk-2' },
      { runId: 'run-3', operation: 'residual-reassessment', riskId: null },
      { runId: 'run-4', operation: 'risk-suggestions', riskId: null },
    ],
    items: [
      { runId: 'run-1', riskId: 'risk-1', kind: 'change', state: 'open' },
      { runId: 'run-2', riskId: 'risk-2', kind: 'change', state: 'open' },
      { runId: 'run-3', riskId: 'risk-1', kind: 'change', state: 'open' },
      { runId: 'run-3', riskId: 'risk-2', kind: 'change', state: 'open' },
      { runId: 'run-4', riskId: null, kind: 'risk', state: 'open' },
    ],
    jobs: [job('risk-1', 'job-1'), job('risk-2', 'job-2'), job(null, 'job-3')],
  };
  const response = (responder: string, riskIds: readonly string[]) => ({
    responder: { documentId: responder, displayName: responder }, parts: ['risk-owner'], former: false, submittedAt: '2026-11-20T01:00:00.000Z',
    items: riskIds.map((riskId, index) => ({ documentId: `${responder}-${index}`, riskId, kind: 'comment' })),
  });
  const rounds = { rounds: [{ round: { number: 1 }, responses: [response('bob', ['risk-1', 'risk-2']), response('cara', ['risk-2'])] }] };
  const mine = { round: { number: 1 }, status: 'submitted', draft: { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1' }, { riskId: 'risk-2' }] } };

  afterEach(() => {
    listControlImplementations.mockReset();
    listRiskAiProposals.mockReset();
    listResponseRounds.mockReset();
    getMyResponse.mockReset();
  });

  it('returns the risk’s implementations and only its proposals, jobs, runs and response entries', async () => {
    listControlImplementations.mockResolvedValue({ data: [{ documentId: 'implementation-1' }], error: null });
    listRiskAiProposals.mockResolvedValue({ data: proposals, error: null });
    listResponseRounds.mockResolvedValue({ data: rounds, error: null });
    getMyResponse.mockResolvedValue({ data: mine, error: null });
    const answer = await loadRiskSheetAction({ assessmentId: 'assessment-1', riskId: 'risk-1', rounds: true, ownResponse: true });
    expect(listControlImplementations).toHaveBeenCalledWith('risk-1');
    expect(listRiskAiProposals).toHaveBeenCalledWith('assessment-1');
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    const { data } = answer;
    expect(data.implementations).toEqual([{ documentId: 'implementation-1' }]);
    expect(data.proposals?.openByRisk).toEqual([{ riskId: 'risk-1', count: 2 }]);
    expect(data.proposals?.openCount).toBe(2);
    expect(data.proposals?.jobs.map((entry) => entry.jobId)).toEqual(['job-1']);
    expect(data.proposals?.items.every((item) => item.riskId === 'risk-1')).toBe(true);
    expect(data.proposals?.items).toHaveLength(2);
    expect(data.proposals?.runs.map((run) => run.runId)).toEqual(['run-1', 'run-3']);
    // Another risk's response entry never leaves the action; a response with nothing on this risk is dropped.
    const entries = data.rounds?.rounds.flatMap(({ responses }) => responses.flatMap((entry) => entry.items));
    expect(entries?.map((item) => item.riskId)).toEqual(['risk-1']);
    expect(data.rounds?.rounds[0]?.responses.map((entry) => entry.responder.documentId)).toEqual(['bob']);
    // The viewer's own response is their own record, returned whole so a save never erases their other risks.
    expect(data.myResponse).toEqual(mine);
    expect(JSON.stringify({ ...data, myResponse: null })).not.toMatch(/risk-2/);
  });

  /*
   * 18-REVIEW WD-09 (T-18-76): an assessment-wide run kept for its item on this risk carries the counts of what the sheet
   * holds, its kept items, and none of the run's left-out adjustments, which describe every risk of the run.
   */
  it('counts an assessment-wide run by its items on this risk and drops its run-wide adjustments (WD-09)', async () => {
    const wide = {
      ...proposals,
      runs: [
        { runId: 'run-1', operation: 'risk-rewrite', riskId: 'risk-1', counts: { items: 1, open: 1 }, adjustments: [{ code: 'duplicate', count: 1 }] },
        { runId: 'run-3', operation: 'residual-reassessment', riskId: null, counts: { items: 7, open: 5 }, adjustments: [{ code: 'not-cited', count: 4 }] },
      ],
      items: [
        { runId: 'run-1', riskId: 'risk-1', kind: 'change', state: 'open' },
        { runId: 'run-3', riskId: 'risk-1', kind: 'change', state: 'open' },
        { runId: 'run-3', riskId: 'risk-1', kind: 'change', state: 'accepted' },
        { runId: 'run-3', riskId: 'risk-2', kind: 'change', state: 'open' },
      ],
    };
    listControlImplementations.mockResolvedValue({ data: [], error: null });
    listRiskAiProposals.mockResolvedValue({ data: wide, error: null });
    const answer = await loadRiskSheetAction({ assessmentId: 'assessment-1', riskId: 'risk-1' });
    if (!answer.ok) throw new Error('the sheet read failed');
    const runs = answer.data.proposals?.runs ?? [];
    // The risk's own run is unchanged.
    expect(runs.find((run) => run.runId === 'run-1')).toMatchObject({ counts: { items: 1, open: 1 }, adjustments: [{ code: 'duplicate', count: 1 }] });
    expect(runs.find((run) => run.runId === 'run-3')).toMatchObject({ counts: { items: 2, open: 1 }, adjustments: [] });
  });

  it('reads the rounds and the own response only when asked, and leaves out what fails or is refused', async () => {
    listControlImplementations.mockResolvedValue({ data: [], error: null });
    listRiskAiProposals.mockResolvedValue({ data: undefined, error: { status: 403, reason: 'OWN_REQUEST' } });
    const answer = await loadRiskSheetAction({ assessmentId: 'assessment-1', riskId: 'risk-1' });
    expect(listResponseRounds).not.toHaveBeenCalled();
    expect(getMyResponse).not.toHaveBeenCalled();
    expect(answer).toEqual({ ok: true, data: { implementations: [], proposals: null, viewerRaisedRequest: true, rounds: null, myResponse: null } });
  });

  it('fails when the risk’s implementations cannot be read, and refuses an invalid input', async () => {
    listControlImplementations.mockResolvedValue({ data: undefined, error: { status: 403 } });
    listRiskAiProposals.mockResolvedValue({ data: proposals, error: null });
    expect(await loadRiskSheetAction({ assessmentId: 'assessment-1', riskId: 'risk-1' })).toEqual({ ok: false, status: 403 });
    expect(await loadRiskSheetAction({ assessmentId: 'assessment-1' })).toEqual({ ok: false, status: 400 });
  });
});

/*
 * 18-19 Task 2 (18-UI-SPEC §9.1, §12 X3; D-23): the import's actions word every refusal from family X3, S2 or X1 with
 * `imported`, never the served message, and a drifted commit names how many risks drifted.
 */
describe('the risk import actions (18-UI-SPEC §9.1, §12 X3; D-23)', () => {
  const file = () => new File(['Risk number,Risk statement\nRSK-1,A statement\n'], 'risks.csv', { type: 'text/csv' });
  const form = (fields: Record<string, string | File> = {}) => {
    const data = new FormData();
    for (const [name, value] of Object.entries({ assessmentId: 'asm1', assessmentNumber: 'ASM-2026-TEST01', table: 'risks', file: file(), ...fields })) data.set(name, value);
    return data;
  };
  const commitForm = () => form({ previewDigest: `sha256:${'b'.repeat(64)}`, confirmed: 'true' });

  afterEach(() => {
    previewRiskImport.mockReset();
    commitRiskImport.mockReset();
  });

  it('maps a drifted commit to X3’s alert with the drifted count and Preview again, and revalidates nothing', async () => {
    commitRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'RISK_IMPORT_DRIFTED', driftedRiskNumbers: ['RSK-1', 'RSK-2'] } });
    expect(await commitRiskImportAction(commitForm())).toEqual({
      ok: false,
      refusal: { family: 'risk', kind: 'blocked', title: 'Risks changed since your preview', body: '2 risks were saved by someone else after you previewed. Nothing was imported.', action: 'Preview again', reason: 'RISK_IMPORT_DRIFTED' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('words one drifted risk in the singular, and a drift without its list as one risk', async () => {
    commitRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'RISK_IMPORT_DRIFTED', driftedRiskNumbers: ['RSK-1'] } });
    const one = await commitRiskImportAction(commitForm());
    expect(one.ok === false && one.refusal.family === 'risk' ? one.refusal.body : null).toBe('1 risk was saved by someone else after you previewed. Nothing was imported.');
    commitRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'RISK_IMPORT_DRIFTED' } });
    const unlisted = await commitRiskImportAction(commitForm());
    expect(unlisted.ok === false && unlisted.refusal.family === 'risk' ? unlisted.refusal.body : null).toBe('1 risk was saved by someone else after you previewed. Nothing was imported.');
  });

  it.each([
    ['RESPONSE_ROUND_OPEN', 'A round opened for ASM-2026-TEST01, so nothing was imported. Your changes are kept; save them once the round is closed or recalled.'],
    ['ACCEPTANCE_ROUND_OPEN', 'A round opened for ASM-2026-TEST01, so nothing was imported. Your changes are kept; save them once the round is closed or recalled.'],
    ['ASSESSMENT_NOT_MUTABLE', 'ASM-2026-TEST01 was released, so nothing was imported. Your changes are kept in this tab until you discard them.'],
  ] as const)('maps %s on the preview and the commit to X3 with `imported`', async (reason, body) => {
    previewRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason } });
    commitRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason } });
    for (const outcome of [await previewRiskImportAction(form()), await commitRiskImportAction(commitForm())]) {
      expect(outcome.ok).toBe(false);
      expect(outcome.ok === false ? outcome.refusal : null).toMatchObject({ family: 'risk', kind: 'blocked', body, reason });
    }
  });

  it('maps a 403 to the permission sentence and a 404 to the assessment no longer available', async () => {
    previewRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 403 } });
    expect(await previewRiskImportAction(form())).toMatchObject({ ok: false, refusal: { family: 'risk', body: 'You do not have permission to change this assessment.' } });
    previewRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 404 } });
    expect(await previewRiskImportAction(form())).toMatchObject({ ok: false, refusal: { family: 'risk', body: 'ASM-2026-TEST01 is no longer available to you.' } });
  });

  it('maps a refused file to family S2 and an expired review to S3, and sends nothing for a wrong extension', async () => {
    previewRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 422, reason: 'IMPORT_NO_ROWS' } });
    expect(await previewRiskImportAction(form())).toMatchObject({ ok: false, refusal: { family: 'file', reason: 'IMPORT_NO_ROWS' } });
    commitRiskImport.mockResolvedValue({ data: null, error: { message: 'x', status: 409, reason: 'IMPORT_REVIEW_EXPIRED' } });
    expect(await commitRiskImportAction(commitForm())).toEqual({ ok: false, refusal: { family: 'step', message: 'This review has expired. Choose the file again to check it.', action: 'Choose file again' } });
    previewRiskImport.mockClear();
    expect(await previewRiskImportAction(form({ file: new File(['x'], 'risks.pdf') }))).toMatchObject({ ok: false, refusal: { family: 'file', reason: 'IMPORT_FILE_TYPE' } });
    expect(previewRiskImport).not.toHaveBeenCalled();
  });

  it('commits the reviewed file with its preview’s token and revalidates the record’s routes', async () => {
    commitRiskImport.mockResolvedValue({ data: { resultToken: `sha256:${'c'.repeat(64)}`, batchId: 'b1', counts: { created: 0, updated: 2, unchanged: 1, rejected: 0 } }, error: null });
    expect(await commitRiskImportAction(commitForm())).toMatchObject({ ok: true, data: { counts: { updated: 2 } } });
    expect(commitRiskImport).toHaveBeenCalledWith('asm1', 'risks', expect.any(File), `sha256:${'b'.repeat(64)}`);
    expect(revalidatePath).toHaveBeenCalledWith('/app/review/assessments/asm1/risks');
  });
});
