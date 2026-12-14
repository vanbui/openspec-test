import type { Metadata } from 'next';

import { PageHeader } from '@/components/csrm/page-header';
import { PermissionDeniedState } from '@/components/states/states';
import { CONFIGURATION_PERMISSION_DESCRIPTION, CONFIGURATION_PERMISSION_TITLE } from '@/features/configuration/configuration-domain';
import { SharedViews } from '@/features/shared-views/shared-views';
import { SHARED_VIEWS_DESCRIPTION, SHARED_VIEWS_HEADING, readSharedViewsQuery } from '@/features/shared-views/shared-views-domain';
import { asSharedView } from '@/features/shared-views/shared-views-schema';
import { listActiveSecurityAnalystIds, listSharedViews } from '@/features/shared-views/shared-views-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

export const metadata: Metadata = { title: `${SHARED_VIEWS_HEADING} | IdamBox CSRM` };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function SharedViewsHeader() {
  return <PageHeader description={SHARED_VIEWS_DESCRIPTION} title={SHARED_VIEWS_HEADING} />;
}

function SharedViewsPermissionState() {
  return <PermissionDeniedState description={CONFIGURATION_PERMISSION_DESCRIPTION} title={CONFIGURATION_PERMISSION_TITLE} />;
}

/**
 * Shared views (22-23; D-20, D-24; UI-D13; 22-UI-SPEC §1.2, §2, §8). configuration:manage is checked before any read, so
 * anyone else sees §2's configuration state and the page reads nothing (SC4); Strapi refuses the read itself (22-13), and
 * its 403 renders the same. The page reads view metadata only and never the register.
 */
export default async function SharedViewsPage({ searchParams }: Props) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('configuration:manage', granted)) return <><SharedViewsHeader /><SharedViewsPermissionState /></>;

  const query = readSharedViewsQuery(await searchParams);
  const result = await listSharedViews(query);
  if (result.error?.status === 403) return <><SharedViewsHeader /><SharedViewsPermissionState /></>;
  if (result.error) {
    return (
      <>
        <SharedViewsHeader />
        <SharedViews eligibleOwnerIds={null} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} query={query} state="error" views={null} />
      </>
    );
  }
  const eligibleOwnerIds = await listActiveSecurityAnalystIds();
  return (
    <>
      <SharedViewsHeader />
      <SharedViews
        eligibleOwnerIds={eligibleOwnerIds}
        pagination={result.data.meta.pagination}
        query={query}
        views={result.data.data.map(asSharedView)}
      />
    </>
  );
}
