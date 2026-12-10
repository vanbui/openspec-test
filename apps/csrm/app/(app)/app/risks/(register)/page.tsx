import { Suspense, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/app-shell';
import { ExportButton } from '@/components/csrm/export/export-button';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { exportRiskRegisterAction } from '@/features/exports/export-actions';
import { RiskRegisterAccessDenied, RiskRegisterInvalidFilterState, RiskRegisterTable } from '@/features/risks/risk-register';
import { riskRegisterFilterChips, type RiskRegisterFilterChip } from '@/features/risks/risk-register-chips';
import { controlPickerLabel, mergeSelectedRiskPickerOption, riskRegisterQuerySchema, type RiskPickerOption, type RiskRegisterPayload, type RiskRegisterQuery } from '@/features/risks/risk-schema';
import { getRiskHeatMap, listRiskRegister } from '@/features/risks/risk-service';
import { parseRegisterDisplay, registerDisplayHref, registerHeatMapClearedHref } from '@/features/risks/risk-domain';
import { RiskRegisterHeatMap, RiskRegisterHeatMapSkeleton } from '@/features/risks/risk-heat-map';
import { ErrorState } from '@/components/states/states';
import { listFilterRefusal } from '@/lib/api/report-refusal-copy';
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

type PickerLabels = Partial<Record<'control' | 'riskType', string>>;

/* The chips for the parsed query, named by the register read's selected labels and the control and Risk Type records (20-21). */
function registerChips(query: RiskRegisterQuery, labels: RiskRegisterPayload['meta']['selectedLabels'], pickerLabels: PickerLabels): RiskRegisterFilterChip[] {
  return riskRegisterFilterChips(query, (key) => (key === 'control' || key === 'riskType' ? undefined : labels[key]?.label) ?? (key === 'control' || key === 'riskType' ? pickerLabels[key] : undefined) ?? query[key] ?? '');
}

/*
 * 21-13 (D-15, D-25; F-W14; UI-SPEC §6, §11 Z1): the heat map of the register's own filters, read in its own Suspense
 * boundary. The typed layer sends the filters, search and sort, never `display`, a page or a page size. Strapi decides
 * who may read it: a 403 is the register's permission state, a 400 LIST_FILTER_INVALID the filtered error with Clear
 * filters, anything else the locked error with Try again, which reads this address again.
 */
async function RiskRegisterHeatMapRead({ chips, query }: { chips: readonly RiskRegisterFilterChip[]; query: RiskRegisterQuery }) {
  const { page: _page, pageSize: _pageSize, ...heatMapQuery } = query;
  const result = await getRiskHeatMap(heatMapQuery);
  if (!result.error) return <RiskRegisterHeatMap chips={chips} heatMap={result.data} query={query} />;
  if (result.error.status === 403) return <RiskRegisterAccessDenied />;
  const refusal = listFilterRefusal(result.error.status, result.error.reason);
  return refusal.kind === 'blocked'
    ? <ErrorState action={{ label: 'Clear filters', href: registerHeatMapClearedHref }} description={refusal.message} noun="the Risk register" />
    : <ErrorState action={{ label: 'Try again', href: registerDisplayHref(query, 'heat-map') }} noun="the Risk register" />;
}

/*
 * The header's Export (Phase 19 X-30; the pilot's export placement ruling of 2026-10-16): the export's dialog is told the
 * register read's own total, search and filter chips, so no second read counts the rows, and it sends the parsed query
 * without its page and page size, because an export is every page (D-13).
 */
function RiskRegisterExport({ payload, pickerLabels, query }: { payload: RiskRegisterPayload; pickerLabels: PickerLabels; query: RiskRegisterQuery }) {
  const { page: _page, pageSize: _pageSize, ...exportQuery } = query;
  const chips = registerChips(query, payload.meta.selectedLabels, pickerLabels).filter((chip) => chip.id !== 'q');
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
  // 21-13 (UI-D17): `display` is the web's own value; the heat map reads the register's first page for its chips' labels.
  const display = parseRegisterDisplay(address.display);
  const query = display === 'heat-map' ? { ...parsedQuery.data, page: 1 } : parsedQuery.data;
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
  const pickerLabels = { control: chosenControl[0]?.label, riskType: chosenRiskType[0]?.label };
  const exportAction = can('risk-register:export', granted) && result.data ? <RiskRegisterExport payload={result.data} pickerLabels={pickerLabels} query={query} /> : undefined;
  const labels = result.data?.meta.selectedLabels ?? {};
  // The rendered heat map reaches the client register as a slot, never as an import (form 15).
  const heatMap = display === 'heat-map'
    ? <Suspense fallback={<RiskRegisterHeatMapSkeleton />}><RiskRegisterHeatMapRead chips={registerChips(query, labels, pickerLabels)} query={query} /></Suspense>
    : undefined;
  const pagination = result.data?.meta.pagination ?? { page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 };
  const table = <RiskRegisterTable risks={result.data?.data ?? []} query={query} pagination={pagination} selectedLabels={labels} pickerOptions={{ owners: mergeSelectedRiskPickerOption(mergeSelectedRiskPickerOption([], labels.riskOwner), labels.treatmentOwner), assessments: mergeSelectedRiskPickerOption([], labels.assessment), systems: mergeSelectedRiskPickerOption([], labels.system), assets: mergeSelectedRiskPickerOption([], labels.asset), controls: chosenControl, riskTypes: chosenRiskType, scale: result.data?.meta.scale }} searchRelations={searchRiskRegisterRelationsAction} savedViews={savedViews} today={new Date().toISOString().slice(0, 10)} addressEmpty={Object.keys(address).length === 0} densityUserId={session?.displayName ?? 'security-analyst'} display={display} heatMap={heatMap} state={result.error ? result.error.status === 403 ? 'permission' : 'error' : undefined} />;
  return <><RiskRegisterHeader action={exportAction} />{presentationFixtureState ? <E2eUiStateBoundary state={presentationFixtureState}>{table}</E2eUiStateBoundary> : table}</>;
}

export default function RisksPage({ searchParams }: RisksPageProps) {
  return <Suspense fallback={<><PageHeader title={pageHeadings.riskRegister} description={description} /><RiskRegisterLoading /></>}><RiskRegisterContent searchParams={searchParams} /></Suspense>;
}
