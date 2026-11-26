import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RiskImportPreview } from './risk-table-schema';

/*
 * 18-19 Task 2 (18-UI-SPEC §9.1, §12 X3; D-23): the risk import's states and refusals in the browser. The actions are
 * mocked; their wording of each refusal is proved in risk-table-actions.test.ts.
 */
const previewRiskImportAction = vi.hoisted(() => vi.fn());
const commitRiskImportAction = vi.hoisted(() => vi.fn());
const downloadRiskImportTemplateAction = vi.hoisted(() => vi.fn());
const downloadRiskImportErrorReportAction = vi.hoisted(() => vi.fn());
vi.mock('./risk-table-actions', () => ({ previewRiskImportAction, commitRiskImportAction, downloadRiskImportTemplateAction, downloadRiskImportErrorReportAction }));
vi.mock('@/lib/files/save-file', () => ({ saveFile: vi.fn() }));
/* WR-09: a committed import reads the page again, so the record layout's `Risks ({n})` and header are current. */
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/link', () => ({ default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a> }));

const { RiskImportFlow } = await import('./risk-import-flow');

const DIGEST = `sha256:${'a'.repeat(64)}`;
const assessment = { documentId: 'asm1', assessmentNumber: 'ASM-2026-TEST01' };
const column = (label: string) => ({ field: label.toLowerCase().replace(/ /g, ''), label, also: label, required: 'Optional', format: 'Text' });
const guidance = { risks: [column('Risk number'), column('Risk statement')], mitigation_controls: [column('Risk number'), column('Control number')] };

function preview(overrides: Partial<RiskImportPreview> = {}): RiskImportPreview {
  return {
    previewDigest: DIGEST,
    fileName: 'risks.csv',
    table: 'risks',
    summary: { create: 0, update: 1, unchanged: 0, rejected: 1 },
    rows: [
      { rowNumber: 2, state: 'update', riskId: 'r1', riskNumber: 'RSK-1', controlNumber: null, changes: [{ field: 'residualLikelihood', label: 'Residual likelihood', old: 'Possible', new: 'Likely' }], issues: [] },
      { rowNumber: 3, state: 'rejected', riskId: null, riskNumber: 'RSK-404', controlNumber: null, changes: [], issues: [{ column: 'Risk number', code: 'RISK_NOT_ACTIVE', message: 'Strapi’s own words.' }] },
    ],
    warnings: [],
    notes: [],
    limits: { maxBytes: 5_242_880, maxRows: 5_000 },
    ...overrides,
  };
}

function renderFlow({ reviewStands = false } = {}) {
  return render(<RiskImportFlow assessment={assessment} guidance={guidance} reviewStands={reviewStands} risksHref="/app/review/assessments/asm1/risks" />);
}

async function toReview(user: ReturnType<typeof userEvent.setup>, table: 'Risks' | 'Mitigation controls' = 'Risks') {
  await user.click(screen.getByRole('radio', { name: table }));
  await user.click(screen.getByRole('button', { name: 'Choose file' }));
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  await user.upload(input, new File(['Risk number,Residual likelihood\nRSK-1,Likely\n'], 'risks.csv', { type: 'text/csv' }));
  await user.click(screen.getByRole('button', { name: 'Validate and preview' }));
  await screen.findByRole('heading', { name: 'Review rows' });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('RiskImportFlow', () => {
  it('switches the hints and the template downloads with the Table choice', async () => {
    const user = userEvent.setup();
    downloadRiskImportTemplateAction.mockResolvedValue({ ok: false, refusal: { message: 'We couldn’t download the template.', action: 'Try again' } });
    renderFlow();
    expect(screen.getByRole('radio', { name: 'Risks' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Risks' })).toHaveAccessibleDescription('Matched by risk number. A blank risk number creates a risk.');
    expect(screen.getByRole('radio', { name: 'Mitigation controls' })).toHaveAccessibleDescription('Matched by risk number and control number. Rows add or update controls and never remove one.');
    expect(screen.getByRole('table', { name: 'Risk columns in the file' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Mitigation controls' }));
    expect(screen.getByRole('table', { name: 'Mitigation control columns in the file' })).toHaveTextContent('Control number');
    await user.click(screen.getByRole('button', { name: 'Download Excel template' }));
    expect(downloadRiskImportTemplateAction).toHaveBeenCalledWith({ assessmentId: 'asm1', table: 'mitigation_controls', format: 'xlsx' });
  });

  it('shows each update as `{field}: {old} → {new}` and a rejected unknown risk in X3’s words', async () => {
    const user = userEvent.setup();
    previewRiskImportAction.mockResolvedValue({ ok: true, data: preview() });
    renderFlow();
    await toReview(user);
    const rows = screen.getByRole('table', { name: 'Risk import preview' });
    expect(within(rows).getByRole('row', { name: /^Row 2 Update RSK-1/ })).toHaveTextContent('Residual likelihood: Possible → Likely');
    expect(within(rows).getByRole('row', { name: /^Row 3 Rejected RSK-404/ })).toHaveTextContent('RSK-404 isn’t an active risk in ASM-2026-TEST01.');
    expect(rows).not.toHaveTextContent('Strapi’s own words.');
    const sent = previewRiskImportAction.mock.calls[0]![0] as FormData;
    expect([sent.get('assessmentId'), sent.get('assessmentNumber'), sent.get('table')]).toEqual(['asm1', 'ASM-2026-TEST01', 'risks']);
  });

  it('says at Confirm that imported rows save together and withdraw a standing review', async () => {
    const user = userEvent.setup();
    previewRiskImportAction.mockResolvedValue({ ok: true, data: preview() });
    renderFlow({ reviewStands: true });
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Continue to confirmation' }));
    expect(screen.getByText('This import will create 0 and update 1 risks. 1 row will be skipped: 1 rejected. Imported rows save together and withdraw any current review.')).toBeInTheDocument();
  });

  it('keeps the confirm sentence to the rows while no review stands', async () => {
    const user = userEvent.setup();
    previewRiskImportAction.mockResolvedValue({ ok: true, data: preview() });
    renderFlow();
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Continue to confirmation' }));
    expect(screen.getByText('This import will create 0 and update 1 risks. 1 row will be skipped: 1 rejected.')).toBeInTheDocument();
  });

  it('returns a drifted commit to Review rows with X3’s alert, and Preview again previews the same file', async () => {
    const user = userEvent.setup();
    previewRiskImportAction.mockResolvedValue({ ok: true, data: preview() });
    commitRiskImportAction.mockResolvedValue({
      ok: false,
      refusal: { family: 'risk', kind: 'blocked', title: 'Risks changed since your preview', body: '2 risks were saved by someone else after you previewed. Nothing was imported.', action: 'Preview again', reason: 'RISK_IMPORT_DRIFTED' },
    });
    renderFlow();
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Continue to confirmation' }));
    await user.click(screen.getByRole('checkbox', { name: 'I have reviewed the rows to create and update.' }));
    await user.click(screen.getByRole('button', { name: 'Confirm import' }));
    expect(await screen.findByRole('heading', { name: 'Review rows' })).toBeInTheDocument();
    expect(screen.getByText('Risks changed since your preview')).toHaveFocus();
    expect(screen.getByText('2 risks were saved by someone else after you previewed. Nothing was imported.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preview again' }));
    expect(previewRiskImportAction).toHaveBeenCalledTimes(2);
    expect((previewRiskImportAction.mock.calls[1]![0] as FormData).get('file')).toBeInstanceOf(File);
    expect(screen.queryByText('Risks changed since your preview')).not.toBeInTheDocument();
  });

  it('shows a round’s refusal in X3’s imported words and keeps the file chosen', async () => {
    const user = userEvent.setup();
    previewRiskImportAction.mockResolvedValue({ ok: true, data: preview() });
    commitRiskImportAction.mockResolvedValue({
      ok: false,
      refusal: { family: 'risk', kind: 'blocked', body: 'A round opened for ASM-2026-TEST01, so nothing was imported. Your changes are kept; save them once the round is closed or recalled.', reason: 'RESPONSE_ROUND_OPEN' },
    });
    renderFlow();
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Continue to confirmation' }));
    await user.click(screen.getByRole('checkbox', { name: 'I have reviewed the rows to create and update.' }));
    await user.click(screen.getByRole('button', { name: 'Confirm import' }));
    expect(await screen.findByText('A round opened for ASM-2026-TEST01, so nothing was imported. Your changes are kept; save them once the round is closed or recalled.')).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Confirm import' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to review rows' }));
    await user.click(screen.getByRole('button', { name: 'Back to file selection' }));
    expect(screen.getByText(/^risks\.csv · /)).toBeInTheDocument();
  });

  it('imports the mitigation controls table and opens the risks from Results', async () => {
    const user = userEvent.setup();
    previewRiskImportAction.mockResolvedValue({ ok: true, data: preview({
      table: 'mitigation_controls',
      summary: { create: 1, update: 0, unchanged: 0, rejected: 0 },
      rows: [{ rowNumber: 2, state: 'create', riskId: 'r1', riskNumber: 'RSK-1', controlNumber: 'CTL-1', changes: [{ field: 'controlStatus', label: 'Control status', old: null, new: 'Planned' }], issues: [] }],
    }) });
    commitRiskImportAction.mockResolvedValue({ ok: true, data: { resultToken: DIGEST, batchId: 'b1', counts: { created: 1, updated: 0, unchanged: 0, rejected: 0 } } });
    renderFlow();
    await toReview(user, 'Mitigation controls');
    expect(screen.getByRole('table', { name: 'Mitigation control import preview' })).toHaveTextContent('RSK-1 · CTL-1');
    await user.click(screen.getByRole('button', { name: 'Continue to confirmation' }));
    expect(screen.getByText('This import will create 1 and update 0 mitigation controls.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'I have reviewed the rows to create and update.' }));
    await user.click(screen.getByRole('button', { name: 'Confirm import' }));
    expect(await screen.findByRole('heading', { name: 'Import complete' })).toBeInTheDocument();
    // §9.1: Results gain `Open risks` (primary) before `Import another file`.
    const openRisks = screen.getByRole('link', { name: 'Open risks' });
    expect(openRisks).toHaveAttribute('href', '/app/review/assessments/asm1/risks');
    expect(openRisks.compareDocumentPosition(screen.getByRole('button', { name: 'Import another file' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((commitRiskImportAction.mock.calls[0]![0] as FormData).get('table')).toBe('mitigation_controls');
    expect(router.refresh, 'the record layout keeps its stale Risks ({n}) after the import').toHaveBeenCalledTimes(1);
  });
});
