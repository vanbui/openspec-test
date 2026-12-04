'use client';

import {
  BadgeX,
  BellRing,
  CalendarCheck2,
  CalendarClock,
  CalendarSync,
  CalendarX2,
  ChevronRight,
  Hourglass,
  UserRoundPen,
  ClipboardCheck,
  ClipboardList,
  CornerDownLeft,
  CornerUpLeft,
  Gavel,
  Inbox,
  ListChecks,
  MessageSquareQuote,
  MessageSquareReply,
  MessageSquareText,
  MessageSquareWarning,
  MessagesSquare,
  RotateCcw,
  ShieldCheck,
  Stamp,
  UserRoundCheck,
  UserRoundSearch,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type MouseEvent } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { useNavigationGuard } from '@/components/csrm/navigation-guard';
import { Button } from '@/components/ui/button';
import { UnreadDot } from '@/features/request-notes/unread-marker';
import { useNotificationCount } from './notification-count';
import { refuseNotificationAccess, refuseOpening, useMarkNotification } from './notification-marks';
import { markNotificationsAction } from './notifications-actions';
import type { NotificationKind, NotificationItem as NotificationRecord } from './notifications-domain';

/*
 * The notification item (Phase 19.1 X-34; UI-SPEC §3; D-16, D-17, D-19; research Pattern 8). One list item holding one
 * block link to the server's destination, which 19.1-04's closed parser has already confined to an in-app page
 * (T-19.1-24): the kind icon, the server's sentence as React text, never composed or rendered as markup (T-19.1-25),
 * and its time with, while unread, the New marker. Its name is its content, with visually hidden separators.
 *
 * Activating it opens the record in one step. Next's Link calls onClick, then onNavigate, and never onNavigate for a
 * Ctrl, Cmd, Shift or middle click, which opens a new tab or window: those mark the notification read and leave the
 * panel open. Otherwise, while the leave guard blocks, opening goes through guardLink, so Keep answering leaves it
 * unread and Leave questionnaire opens it; when nothing blocks, it opens at once. Opening shows it read and lowers the
 * count at once, closes the panel and sends the mark without waiting for it; a failed mark restores both and says so
 * (T5, or T7 with Refresh page for a 403, because the session's capabilities are stale), and a mark the server no longer
 * finds is silent, because the destination page explains (UI-D19). A read item marks nothing.
 *
 * On the Notifications page (`showMark`; UI-SPEC §5.3, §6.1), the item ends with its own Mark as read or Mark as unread,
 * a ghost small pill described by the sentence. From 768px the pill sits at the end of a column of one minimum width,
 * wider than the wider label, so every row's chevron lines up whichever label it shows (F1). The item and the header's
 * count change at once, the pill is at the
 * pending opacity and busy until the server answers, and a visually hidden polite status confirms. The item follows the
 * read state the list holds, so a mark, Mark all as read or its Undo shows at once and the item stays in place.
 *
 * This module loads only with the panel, on demand, and with the Notifications page (D-32).
 */

/** UI-SPEC §3.3, 17-UI-SPEC §12, 17.1-UI-SPEC §10 and 17.2-UI-SPEC §10: each kind's icon, matching the list it belongs to. */
export const NOTIFICATION_KIND_ICONS: Readonly<Record<NotificationKind, LucideIcon>> = {
  'request-assigned': UserRoundCheck,
  'questionnaire-released': ClipboardList,
  'questionnaire-submitted': ClipboardCheck,
  'assessment-released': ShieldCheck,
  'note-added': MessageSquareText,
  'response-requested': MessageSquareReply,
  'response-submitted': Inbox,
  'acceptance-requested': Gavel,
  'decision-voided': RotateCcw,
  'executive-approval-requested': Stamp,
  'decision-recorded': ListChecks,
  'acceptance-round-recalled': CornerUpLeft,
  'peer-approval-requested': UserRoundSearch,
  'peer-approval-given': UsersRound,
  'contest-point-raised': MessageSquareWarning,
  'contest-point-answered': MessageSquareQuote,
  'contest-point-replied': MessagesSquare,
  'assessment-returned': CornerDownLeft,
  // Phase 20 (20-UI-SPEC §13).
  'treatment-due-soon': CalendarClock,
  'treatment-overdue': CalendarX2,
  'treatment-overdue-escalated': BellRing,
  'decision-waiting': Hourglass,
  'decision-review-due': CalendarSync,
  'assessment-review-due': CalendarCheck2,
  'treatment-assigned': UserRoundPen,
  'decision-review-not-confirmed': BadgeX,
};

export type NotificationItemProps = {
  item: NotificationRecord;
  /** Runs when the item opens in this tab, once any leave guard lets it: the panel closes. */
  onOpened?: () => void;
  /** The page's mark control (UI-SPEC §5.3); the panel has none (UI-D11). */
  showMark?: boolean;
  /** Tells the list holding the item that it shows read or unread, at once and again when a change reverts. */
  onReadChange?: (id: string, read: boolean) => void;
  /** Takes the item out of the list when the server no longer finds it for the person (T6). */
  onRemoved?: (id: string) => void;
};

export function NotificationItem({ item, onOpened, showMark = false, onReadChange, onRemoved }: NotificationItemProps) {
  const guard = useNavigationGuard();
  const router = useRouter();
  const { beginOptimistic } = useNotificationCount();
  const stored = item.readAt !== null;
  const [read, setRead] = useState(stored);
  /* The item follows a change of the read state its list holds (a mark, Mark all as read or its Undo). */
  const [heldStored, setHeldStored] = useState(stored);
  if (stored !== heldStored) {
    setHeldStored(stored);
    setRead(stored);
  }
  const activated = useRef<HTMLAnchorElement | null>(null);
  const sentenceId = `${useId()}-sentence`;
  const Icon = NOTIFICATION_KIND_ICONS[item.kind];

  const showRead = (id: string, nextRead: boolean) => {
    setRead(nextRead);
    onReadChange?.(id, nextRead);
  };
  const marks = useMarkNotification({ onApplied: showRead, onRemoved });

  /** Shows it read and lowers the count at once, then sends the mark without blocking anything. */
  function markRead() {
    if (read) return;
    showRead(item.documentId, true);
    const change = beginOptimistic(-1);
    const restore = (status: number | null) => {
      change.rollback();
      showRead(item.documentId, false);
      if (status === 404) return;
      if (status === 403) {
        refuseNotificationAccess(() => router.refresh());
        return;
      }
      refuseOpening(item);
    };
    markNotificationsAction({ ids: [item.documentId], read: true }).then(
      (result) => (result.ok ? change.settle({ unread: result.data.unread, asOf: result.data.asOf }) : restore(result.status)),
      () => restore(null),
    );
  }

  function open() {
    markRead();
    onOpened?.();
  }

  return (
    <li
      className={showMark
        ? 'notification-item notification-item-card max-md:rounded-lg max-md:border max-md:border-border max-md:bg-surface md:flex md:items-center md:gap-4 md:pe-4'
        : 'notification-item'}
      data-unread={read ? undefined : ''}
    >
      <Link
        className={showMark ? 'notification-item-link md:min-w-0 md:flex-1' : 'notification-item-link'}
        href={item.destination}
        onAuxClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (event.button === 1) markRead();
        }}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          activated.current = event.currentTarget;
          if (event.ctrlKey || event.metaKey || event.shiftKey) markRead();
        }}
        onNavigate={(event) => {
          if (guard.blocking) guard.guardLink(event, { href: item.destination, trigger: activated.current, onLeave: open });
          else open();
        }}
        prefetch={false}
      >
        <Icon aria-hidden="true" className="notification-item-icon" size={16} />
        <span className="notification-item-text">
          <span className="notification-item-sentence text-sm text-foreground" id={sentenceId}>{item.sentence}</span>
          <span className="sr-only">, </span>
          <span className="notification-item-meta text-xs text-foreground-secondary">
            <LocalInstant style="date-time" value={item.notifiedAt} />
            {read ? null : (
              <>
                <span aria-hidden="true"> · </span>
                <span className="sr-only">, </span>
                <UnreadDot />
              </>
            )}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="notification-item-chevron" size={16} />
      </Link>
      {showMark ? (
        <div className="max-md:border-t max-md:border-border max-md:px-4 max-md:py-2 md:flex md:min-w-32 md:flex-none md:justify-end">
          <Button
            aria-busy={marks.isPending(item.documentId) || undefined}
            aria-describedby={sentenceId}
            className="transition-opacity duration-(--duration-base) ease-standard aria-busy:opacity-60 aria-busy:transition-none max-md:min-h-11 max-md:w-full"
            onClick={() => marks.mark(item, !read)}
            size="sm"
            type="button"
            variant="ghost"
          >
            {read ? 'Mark as unread' : 'Mark as read'}
          </Button>
          <span className="sr-only" role="status">{marks.status}</span>
        </div>
      ) : null}
    </li>
  );
}
