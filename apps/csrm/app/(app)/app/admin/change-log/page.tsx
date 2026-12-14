import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/csrm/page-header';
import { CHANGE_LOG_DESCRIPTION, CHANGE_LOG_HEADING, changeLogChipNames, changeLogChips, changeLogFilters, readChangeLogQuery } from '@/features/access-review/access-review-domain';
import { listConfigurationChanges } from '@/features/access-review/access-review-service';
import { AccessReviewPermissionState, ChangeLog } from '@/features/access-review/change-log';
import { searchActiveUsersAction } from '@/features/assessments/assessment-actions';
import { exportChangeLogAction } from '@/features/exports/export-actions';
import { ListExportButton } from '@/features/exports/list-export-button';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

export const metadata: Metadata = { title: `${CHANGE_LOG_HEADING} | IdamBox CSRM` };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function ChangeLogHeader({ action }: { action?: ReactNode }) {
  return <PageHeader action={action} description={CHANGE_LOG_DESCRIPTION} title={CHANGE_LOG_HEADING} />;
}

/**
 * The change log (22-19; D-12; SC3; 22-UI-SPEC §10). access-review:read is checked before any read, so anyone else sees
 * §2's access review state and the page reads nothing (SC4); Strapi refuses the read itself, and its 403 renders the same.
 */
export default async function ChangeLogPage({ searchParams }: Props) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('access-review:read', granted)) return <><ChangeLogHeader /><AccessReviewPermissionState /></>;

  const query = readChangeLogQuery(await searchParams);
  const result = await listConfigurationChanges(query);
  if (result.error?.status === 403) return <><ChangeLogHeader /><AccessReviewPermissionState /></>;
  if (result.error) {
    return <><ChangeLogHeader /><ChangeLog changes={[]} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} query={query} state="error" unreadable={0} /></>;
  }
  const { data, meta } = result.data;
  const exportButton = (
    <ListExportButton
      action={exportChangeLogAction}
      chips={changeLogChips(query, changeLogChipNames(data, query))}
      heading={CHANGE_LOG_HEADING}
      pagination={meta.pagination}
      query={changeLogFilters(query)}
      view="change-log"
    />
  );
  return <><ChangeLogHeader action={exportButton} /><ChangeLog changes={data} pagination={meta.pagination} query={query} searchPeople={searchActiveUsersAction} unreadable={meta.unreadable} /></>;
}
