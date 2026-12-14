import { PageHeader } from '@/components/csrm/page-header';
import { PermissionDeniedState } from '@/components/states/states';
import { pageDescriptions } from '@/config/navigation/page-descriptions';
import { pageHeadings, routeTitle } from '@/config/navigation/page-headings';
import { exportMyRisksAction } from '@/features/exports/export-actions';
import { buildMyRisksQuery } from '@/features/my-risks/my-risks-domain';
import { MyRisksList } from '@/features/my-risks/my-risks-list';
import { listMyRisks } from '@/features/my-risks/my-risks-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

export const metadata = { title: routeTitle(pageHeadings.myRisks) };

type MyRisksPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/*
 * Phase 20 (20-18; D-20, D-21; 20-UI-SPEC §2): "My risks and treatments" for every signed-in person. The capability check
 * comes before any read, so a person without my-risks:read sees the permission state and issues no read; it is
 * presentation only. Strapi scopes every row to the viewer's parts and authorises the read itself, and its 403 renders
 * the same state. The URL's query is closed before it reaches the service (buildMyRisksQuery).
 */
export default async function MyRisksPage({ searchParams }: MyRisksPageProps) {
  const header = <PageHeader description={pageDescriptions.myRisks} title={pageHeadings.myRisks} />;
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('my-risks:read', granted)) return <>{header}<PermissionDeniedState area="your risks" /></>;

  const query = buildMyRisksQuery(await searchParams);
  const result = await listMyRisks(query);
  // The server's UTC calendar date, the day the due states were derived on (D-09).
  const today = new Date().toISOString().slice(0, 10);
  const pagination = result.data?.pagination ?? { page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 };
  const state = result.error ? (result.error.status === 403 ? 'permission' : 'error') : undefined;
  return (
    <>
      {header}
      <MyRisksList
        exportAction={exportMyRisksAction}
        items={result.data?.items ?? []}
        opensAnalystPage={can('assessment:review', granted)}
        pagination={pagination}
        query={query}
        today={today}
        {...(state ? { state } : {})}
      />
    </>
  );
}
