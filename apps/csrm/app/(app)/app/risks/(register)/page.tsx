import { Suspense, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/app-shell';
import { ExportButton } from '@/components/csrm/export/export-button';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { exportRiskRegisterAction } from '@/features/exports/export-actions';
import { RiskRegisterAccessDenied, RiskRegisterInvalidFilterState, RiskRegisterTable } from '@/features/risks/risk-register';
import { riskRegisterFilterChips } from '@/features/risks/risk-register-chips';
import { controlPickerLabel, mergeSelectedRiskPickerOption, riskRegisterQuerySchema, type RiskPickerOption, type RiskRegisterPayload, type RiskRegisterQuery } from '@/features/risks/risk-schema';
import { listRiskRegister } from '@/features/risks/risk-service';
import { getAdministrationControl, getRiskType } from '@/features/administration/administration-service';
import { searchRiskRegisterRelationsAction } from '@/features/risks/risk-actions';
import { RiskRegisterLoading } from '@/features/risks/risk-register-loading';
import { E2eUiStateBoundary, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';
import { pageHeadings, routeTitle } from '@/config/navigation/page-headings';
import { REGISTER_OFFERED_KEYS, REGISTER_VIEW_KEY } from '@/features/risks/register-views';
import { savedViewSummary } from '@/features/risk-table/risk-table-view';
import { listSavedViews } from '@/features/saved-views/saved-views-service';

export const metadata = { title: routeTitle(pageHeadings.riskRegister) };
const description = 'Search and manage Risks from released risk assessments and from those still under assessment.';
type RisksPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function RiskRegisterHeader({ action }: { action?: ReactNode }) {
  return <PageHeader action={action} description={description} title={pageHeadings.riskRegister} />;
}

/*
 * The header's Export (Phase 19 X-30; the pilot's export placement ruling of 2026-10-16): the export's dialog is told the
 * register read's own total, search and filter chips, so no second read counts the rows, and it sends the parsed query
 * without its page and page size, because an export is every page (D-13).
 */
function RiskRegisterExport({ payload, pickerLabels, query }: { payload: RiskRegisterPayload; pickerLabels: Partial<Record<'control' | 'riskType', string>>; query: RiskRegisterQuery }) {
  const { page: _page, pageSize: _pageSize, ...exportQuery } = query;
  const labels = payload.meta.selectedLabels;
  const chips = riskRegisterFilterChips(query, (key) => (key === 'control' || key === 'riskType' ? undefined : labels[key]?.label) ?? (key === 'control' || key === 'riskType' ? pickerLabels[key] : undefined) ?? query[key] ?? '').filter((chip) => chip.id !== 'q');
  return (
    <ExportButton
      action={exportRiskRegisterAction}
      chips={chips.map(({ label, value }) => ({ label, value }))}
      heading={pageHeadings.riskRegister}
      multiplePages={payload.meta.pagination.pageCount > 1}
      query={exportQuery}
      search={query.q}
      searchActive={query.q.length > 0}
      total={payload.meta.pagination.total}
      view="risk-register"
    />
  );
}

export async function RiskRegisterContent({ searchParams }: RisksPageProps) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('risk:manage', granted)) return <><RiskRegisterHeader /><RiskRegisterAccessDenied /></>;

  const address = await searchParams;
  const parsedQuery = riskRegisterQuerySchema.safeParse(address);
  if (!parsedQuery.success) return <><RiskRegisterHeader /><RiskRegisterInvalidFilterState /></>;
  const query = parsedQuery.data;
  // The register and the analyst's views under `risk-register` (20-21; D-23) read together; a views read that fails leaves the built-ins.
  /*
   * 20-21 (20-UI-SPEC §6.2): the register read labels no control or Risk Type, so a set one is named by reading that
   * record (WT-09 / WC-02), wherever it sits in the library; a record that can't be read leaves the chip on its id.
   */
  const [result, savedViewsResult, controlRecord, riskTypeRecord] = await Promise.all([
    listRiskRegister(query),
    listSavedViews(REGISTER_VIEW_KEY),
    query.control ? getAdministrationControl(query.control).catch(() => null) : null,
    query.riskType ? getRiskType(query.riskType).catch(() => null) : null,
  ]);
  const chosenControl: RiskPickerOption[] = controlRecord?.data ? [{ documentId: controlRecord.data.documentId, label: controlPickerLabel(controlRecord.data.controlNumber, controlRecord.data.name) }] : [];
  const chosenRiskType: RiskPickerOption[] = riskTypeRecord?.data ? [{ documentId: riskTypeRecord.data.documentId, label: riskTypeRecord.data.name }] : [];
  const savedViews = (savedViewsResult.data ?? []).map((view) => savedViewSummary(view, REGISTER_OFFERED_KEYS));
  const fixtureState = resolveE2eUiState(await searchParams);
  const presentationFixtureState = result.error ? undefined : fixtureState;
  if (presentationFixtureState === 'loading') return <><RiskRegisterHeader /><E2eUiStateBoundary state={presentationFixtureState}><RiskRegisterLoading /></E2eUiStateBoundary></>;
  if (presentationFixtureState && presentationFixtureState !== 'populated') {
    return <><RiskRegisterHeader /><E2eUiStateBoundary state={presentationFixtureState}><RiskRegisterTable risks={[]} query={query} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={{ owners: [], assessments: [], systems: [], assets: [], controls: [], riskTypes: [] }} densityUserId={session?.displayName ?? 'security-analyst'} state={presentationFixtureState === 'empty' ? undefined : presentationFixtureState} /></E2eUiStateBoundary></>;
  }

  // Export shows only for a session granted it and a read that returned data; the server refuses every other export (D-16).
  const exportAction = can('risk-register:export', granted) && result.data ? <RiskRegisterExport payload={result.data} pickerLabels={{ control: chosenControl[0]?.label, riskType: chosenRiskType[0]?.label }} query={query} /> : undefined;
  const labels = result.data?.meta.selectedLabels ?? {};
  const pagination = result.data?.meta.pagination ?? { page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 };
  const table = <RiskRegisterTable risks={result.data?.data ?? []} query={query} pagination={pagination} selectedLabels={labels} pickerOptions={{ owners: mergeSelectedRiskPickerOption(mergeSelectedRiskPickerOption([], labels.riskOwner), labels.treatmentOwner), assessments: mergeSelectedRiskPickerOption([], labels.assessment), systems: mergeSelectedRiskPickerOption([], labels.system), assets: mergeSelectedRiskPickerOption([], labels.asset), controls: chosenControl, riskTypes: chosenRiskType }} searchRelations={searchRiskRegisterRelationsAction} savedViews={savedViews} today={new Date().toISOString().slice(0, 10)} addressEmpty={Object.keys(address).length === 0} densityUserId={session?.displayName ?? 'security-analyst'} state={result.error ? result.error.status === 403 ? 'permission' : 'error' : undefined} />;
  return <><RiskRegisterHeader action={exportAction} />{presentationFixtureState ? <E2eUiStateBoundary state={presentationFixtureState}>{table}</E2eUiStateBoundary> : table}</>;
}

export default function RisksPage({ searchParams }: RisksPageProps) {
  return <Suspense fallback={<><PageHeader title={pageHeadings.riskRegister} description={description} /><RiskRegisterLoading /></>}><RiskRegisterContent searchParams={searchParams} /></Suspense>;
}
