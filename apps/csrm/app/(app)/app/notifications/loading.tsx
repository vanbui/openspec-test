import { NotificationPageLoading } from '@/features/notifications/notification-page-list';

/* The route's own boundary: the real heading and Show, then eight skeleton items after 300ms (UI-SPEC §5.4). */
export default function NotificationsLoading() {
  return <NotificationPageLoading />;
}
