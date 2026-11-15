import { Suspense } from 'react';

import { PermissionDeniedState } from '@/components/states/states';
import { pageHeadings, routeTitle } from '@/config/navigation/page-headings';
import { NotificationPageList, NotificationPageLoading, NotificationsPageHeader } from '@/features/notifications/notification-page-list';
import { notificationListUrlQuerySchema } from '@/features/notifications/notifications-schema';
import { listNotifications } from '@/features/notifications/notifications-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { E2eUiStateBoundary, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';

export const metadata = { title: routeTitle(pageHeadings.notifications) };

type NotificationsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Every notification the person has (Phase 19.1 D-27; UI-SPEC §5). The capability check comes before any read, so a
 * person without notification:read sees the permission state and issues no read (D-37). The check is presentation only:
 * Strapi scopes the read to the resolved IdamBox User and authorises it itself, and its 403 renders the same state.
 *
 * The closed URL query passes only the view, the page and its size to the service; a page beyond the last reads the
 * last page again. The guarded presentation fixture resolves only after a successful, authorised read.
 */
export async function NotificationsContent({ searchParams }: NotificationsPageProps) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('notification:read', granted)) return <><NotificationsPageHeader /><PermissionDeniedState area="notifications" /></>;

  const params = await searchParams;
  const query = notificationListUrlQuerySchema.parse(params);
  let result = await listNotifications({ view: query.view, page: query.page, pageSize: query.size });
  const lastPage = result.data?.pagination.pageCount ?? 0;
  if (result.data && lastPage > 0 && query.page > lastPage) {
    result = await listNotifications({ view: query.view, page: lastPage, pageSize: query.size });
  }
  if (result.error?.status === 403) return <><NotificationsPageHeader /><PermissionDeniedState area="notifications" /></>;

  const emptyPagination = { page: query.page, pageSize: query.size, pageCount: 0, total: 0 };
  if (result.error) {
    return <NotificationPageList asOf="" items={[]} pagination={emptyPagination} state="error" unread={0} view={query.view} />;
  }

  const fixtureState = resolveE2eUiState(params);
  const { items, pagination, unread, asOf } = result.data;
  if (fixtureState && fixtureState !== 'populated') {
    return (
      <E2eUiStateBoundary state={fixtureState}>
        <NotificationPageList
          adoptCount={false}
          asOf={asOf}
          items={[]}
          pagination={emptyPagination}
          state={fixtureState === 'empty' ? undefined : fixtureState}
          unread={0}
          view={query.view}
        />
      </E2eUiStateBoundary>
    );
  }

  const list = <NotificationPageList asOf={asOf} items={items} pagination={pagination} unread={unread} view={query.view} />;
  return fixtureState ? <E2eUiStateBoundary state={fixtureState}>{list}</E2eUiStateBoundary> : list;
}

export default function NotificationsPage({ searchParams }: NotificationsPageProps) {
  return (
    <Suspense fallback={<NotificationPageLoading />}>
      <NotificationsContent searchParams={searchParams} />
    </Suspense>
  );
}
