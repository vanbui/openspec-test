'use client';

import { ErrorState } from '@/components/states/states';
import { NotificationsPageHeader } from '@/features/notifications/notification-page-list';

/* retry re-fetches and re-renders the segment (Next.js 16.3), so Try again reloads the notifications (UI-SPEC §5.4). */
export default function NotificationsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <>
      <NotificationsPageHeader />
      <ErrorState noun="notifications" retry={retry} />
    </>
  );
}
