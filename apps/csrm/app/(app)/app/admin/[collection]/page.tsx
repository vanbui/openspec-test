import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdministrationAccessDenied, AdministrationBreadcrumbs, AdministrationWorkspace, type RiskTypeShow } from '@/features/administration/administration-workspace';
import { administrationKinds, getAdministrationConfig, type AdministrationKind } from '@/features/administration/administration-config';
import { administrationFilterChips } from '@/features/administration/administration-domain';
import { parseAdministrationQuery } from '@/features/administration/administration-schema';
import { listAdministrationControls, listInformationAssets, listInformationSystems, listRiskTypes } from '@/features/administration/administration-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { E2eUiStateBoundary, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';
import { keyLabel } from '@/features/administration/import-flow-rules';
import { exportReferenceListAction } from '@/features/exports/export-actions';
import { exportViewColumns } from '@/features/exports/export-vocabulary';
import { ListExportButton } from '@/features/exports/list-export-button';

/*
 * Each reference list's own export capability (19-15, D-33): the list read and the collection's export, held as Strapi
 * grants them. reference-data:read (the list reads) never decides Export.
 */
const exportCapabilities = {
  'risk-types': 'risk-types:export',
  controls: 'controls:export',
  'information-systems': 'information-systems:export',
  'information-assets': 'information-assets:export',
} as const satisfies Record<AdministrationKind, Capability>;

type Props = {
  params: Promise<{ collection: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const collection = (await params).collection;
  if (!administrationKinds.includes(collection as AdministrationKind)) notFound();
  return { title: `${getAdministrationConfig(collection as AdministrationKind).pluralLabel} | IdamBox CSRM` };
}

export default async function AdministrationCollectionPage({ params, searchParams }: Props) {
  const collection = (await params).collection;
  if (!administrationKinds.includes(collection as AdministrationKind)) notFound();
  const kind = collection as 'risk-types' | 'controls' | 'information-systems' | 'information-assets';
  getAdministrationConfig(kind);
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  // Phase 22 (22-18; D-24, D-06): Security Analysts and the Admin read; only reference-data:manage draws the write controls.
  if (!can('reference-data:read', granted)) return <AdministrationAccessDenied kind={kind} />;
  const canManage = can('reference-data:manage', granted);
  const paramsValue = await searchParams;
  const query = parseAdministrationQuery(kind, paramsValue);
  // Phase 22 (22-22; 22-UI-SPEC §4.2; X-77): the Risk Types list's Show, Active unless the address names Retired.
  const show: RiskTypeShow = paramsValue.show === 'retired' ? 'retired' : 'active';
  const result = kind === 'controls' ? await listAdministrationControls(query) : kind === 'information-systems' ? await listInformationSystems(query) : kind === 'information-assets' ? await listInformationAssets(query) : await listRiskTypes(query, show);
  if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
  if (result.error) return <><AdministrationBreadcrumbs kind={kind} /><AdministrationWorkspace canManage={canManage} densityUserId={session?.displayName} items={[]} kind={kind} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} query={query} state="error" /></>;
  const fixtureState = resolveE2eUiState(paramsValue);
  if (fixtureState === 'permission') return <E2eUiStateBoundary state={fixtureState}><AdministrationAccessDenied kind={kind} /></E2eUiStateBoundary>;
  if (fixtureState && fixtureState !== 'populated') {
    return <><AdministrationBreadcrumbs kind={kind} /><E2eUiStateBoundary state={fixtureState}><AdministrationWorkspace canManage={canManage} densityUserId={session?.displayName} items={[]} kind={kind} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} query={query} state={fixtureState === 'empty' ? 'empty' : fixtureState} /></E2eUiStateBoundary></>;
  }
  const pagination = result.data?.meta.pagination ?? { page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 };
  /*
   * The Export placement pattern (19-06, 19-11): Export renders only when the read succeeded (no error and no presentation
   * fixture replaced it) and the session holds this collection's export. Every column is checked, with the round-trip hint
   * (19-UI-SPEC §2.4), so the file imports back.
   */
  // 22 review R MD-01: the Risk Types file holds what the list shows, Active or Retired, named as the dialog's Show chip.
  const exportQuery = kind === 'risk-types' ? { ...query, status: show } : query;
  const exportButton = result.data && can(exportCapabilities[kind], granted)
    ? <ListExportButton
        action={exportReferenceListAction.bind(null, kind)}
        chips={administrationFilterChips(exportQuery)}
        columnsHint={`To edit this file and import it again, keep ${keyLabel(kind)} and every required column.`}
        heading={getAdministrationConfig(kind).pluralLabel}
        pagination={pagination}
        query={exportQuery}
        view={kind}
        visibleColumns={exportViewColumns(kind).map((column) => column.key)}
      />
    : undefined;
  const statusCounts = kind === 'risk-types' ? result.data?.meta.statusCounts : undefined;
  const workspace = <AdministrationWorkspace canManage={canManage} densityUserId={session?.displayName} exportButton={exportButton} items={result.data?.data ?? []} kind={kind} pagination={pagination} query={query} show={show} state={result.error ? 'error' : result.data?.data.length ? 'ready' : 'empty'} statusCounts={statusCounts} />;
  return <><AdministrationBreadcrumbs kind={kind} />{fixtureState ? <E2eUiStateBoundary state={fixtureState}>{workspace}</E2eUiStateBoundary> : workspace}</>;
}
