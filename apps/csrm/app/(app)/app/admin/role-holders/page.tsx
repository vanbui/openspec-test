import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/csrm/page-header';
import { ROLE_HOLDERS_DESCRIPTION, ROLE_HOLDERS_HEADING, readRoleHoldersQuery, roleHoldersChips, roleHoldersFilters } from '@/features/access-review/access-review-domain';
import { listRoleHolders } from '@/features/access-review/access-review-service';
import { AccessReviewPermissionState } from '@/features/access-review/change-log';
import { RoleHolders } from '@/features/access-review/role-holders';
import { exportRoleHoldersAction } from '@/features/exports/export-actions';
import { ListExportButton } from '@/features/exports/list-export-button';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

export const metadata: Metadata = { title: `${ROLE_HOLDERS_HEADING} | IdamBox CSRM` };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function RoleHoldersHeader({ action }: { action?: ReactNode }) {
  return <PageHeader action={action} description={ROLE_HOLDERS_DESCRIPTION} title={ROLE_HOLDERS_HEADING} />;
}

/**
 * Role holders (22-19; D-07, D-09; X-79; 22-UI-SPEC §9). access-review:read is checked before any read, so anyone else
 * sees §2's access review state and the page reads nothing (SC4); Strapi refuses the read itself, and its 403 renders
 * the same. Export follows the read, with the page's filters and its own total.
 */
export default async function RoleHoldersPage({ searchParams }: Props) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('access-review:read', granted)) return <><RoleHoldersHeader /><AccessReviewPermissionState /></>;

  const query = readRoleHoldersQuery(await searchParams);
  const result = await listRoleHolders(query);
  if (result.error?.status === 403) return <><RoleHoldersHeader /><AccessReviewPermissionState /></>;
  if (result.error) {
    return <><RoleHoldersHeader /><RoleHolders data={null} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} query={query} state="error" /></>;
  }
  const { data, meta } = result.data;
  const exportButton = (
    <ListExportButton
      action={exportRoleHoldersAction}
      chips={roleHoldersChips(query, data.people)}
      heading={ROLE_HOLDERS_HEADING}
      pagination={meta.pagination}
      query={roleHoldersFilters(query)}
      view="role-holders"
    />
  );
  return <><RoleHoldersHeader action={exportButton} /><RoleHolders data={data} pagination={meta.pagination} query={query} /></>;
}
