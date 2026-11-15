'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition, type RefObject } from 'react';

import { PageHeader } from '@/components/csrm/page-header';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { pageHeadings } from '@/config/navigation/page-headings';
import { useNotificationCount } from './notification-count';
import { NotificationItem } from './notification-item';
import { useMarkAllWithUndo } from './notification-marks';
import { useLate } from './notification-panel-skeleton';
import {
  NOTIFICATION_PAGE_SIZES,
  type NotificationItem as NotificationRecord,
  type NotificationListPage,
  type NotificationPageSize,
  type NotificationPagination,
  type NotificationView,
} from './notifications-domain';

/*
 * The Notifications page's body (Phase 19.1 D-27, D-29; UI-SPEC §5, §6.1). The route reads one page of the person's
 * notifications on the server through the closed URL query and hands it here; this module renders the page header with
 * Mark all as read while anything is unread, the `Show` view control, the list and the shared pagination's controls.
 *
 * The view, the page and its size live in the URL: All has no `view` parameter, page 1 and 25 rows are left out, and
 * choosing a view or a size returns to page 1. While the next view or page loads, the current list stays at the pending
 * opacity, and after 300ms a skeleton takes its place. Every mark moves the header's one count, which first takes this
 * read's exact unread count and asOf: a marked item stays in place, shown in its new state, until the view is next
 * loaded; a mark the server no longer finds removes the item (T6), and focus it held moves to a neighbour or the
 * heading (UI-03); and after Mark all as read focus moves to the page heading, because the button leaves (UI-D13).
 *
 * Zod-free, and loaded only on /app/notifications, so nothing here ships on another route's first load (D-32).
 */

const DESCRIPTION = 'Updates on the requests, questionnaires and risk assessments you work on. Open one to go to its record.';

/** What the list shows for a state the route already knows; otherwise the notifications decide. */
export type NotificationPageState = 'loading' | 'error' | 'permission';

export type NotificationPageListProps = {
  items: readonly NotificationRecord[];
  pagination: NotificationPagination;
  /** The person's exact unread count at `asOf`, which the header's one count adopts. */
  unread: number;
  /** The server's time of the read: Mark all as read clears nothing notified after it. */
  asOf: string;
  view: NotificationView;
  state?: NotificationPageState;
  /** False for a presentation fixture, whose figures are not the person's: the header's count keeps its own. */
  adoptCount?: boolean;
};

type Location = { view: NotificationView; page: number; size: NotificationPageSize };

/** The canonical URL of a view: `view=unread` for Unread, then the page and its size where they are not the defaults. */
function locationSearch({ view, page, size }: Location): string {
  const params = new URLSearchParams();
  if (view === 'unread') params.set('view', 'unread');
  if (page > 1) params.set('page', String(page));
  if (size !== 25) params.set('size', String(size));
  const search = params.toString();
  return search ? `?${search}` : '';
}

function pageSizeFor(value: number): NotificationPageSize {
  return NOTIFICATION_PAGE_SIZES.find((size) => size === value) ?? 25;
}

const VIEW_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
] as const satisfies readonly { value: NotificationView; label: string }[];

function ShowControl({ view, onChange, readOnly = false }: { view: NotificationView; onChange: (view: NotificationView) => void; readOnly?: boolean }) {
  return <SegmentedControl label="Show" onValueChange={onChange} options={VIEW_OPTIONS} readOnly={readOnly} value={view} />;
}

/** UI-SPEC §5.4: eight skeleton items mirroring the list, the mark as a 32px block, in one busy list. */
function NotificationListSkeleton() {
  return (
    <div className="md:rounded-lg md:border md:border-border md:bg-surface">
      <ul aria-busy="true" aria-label="Loading notifications" className="max-md:space-y-3">
        {Array.from({ length: 8 }, (_, index) => (
          <li
            aria-hidden="true"
            className="notification-item notification-item-card max-md:rounded-lg max-md:border max-md:border-border max-md:bg-surface md:flex md:items-center md:gap-4 md:pe-4"
            data-notification-skeleton=""
            key={index}
          >
            <span className="notification-item-skeleton md:min-w-0 md:flex-1">
              <Skeleton className="size-4 shrink-0" />
              <span className="notification-item-text">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </span>
            </span>
            <span className="block max-md:border-t max-md:border-border max-md:px-4 max-md:py-2 md:flex md:min-w-32 md:flex-none md:justify-end">
              <Skeleton className="h-8 w-full rounded-full md:w-28" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/*
 * The shared pagination's controls, as DataTable's footer has them (its reference; the duplication is accepted, and
 * data-table.tsx is unchanged): the total, Rows per page, the page and its neighbours. As there, the page count follows
 * the total and the page size (UI-10), and Previous and Next are disabled only at the bounds, never while the next page
 * loads, so the control a keyboard user activated keeps focus (UI-02); the list's pending opacity shows the wait.
 */
function NotificationPaginationControls({ pagination, onPage, onSize }: {
  pagination: NotificationPagination;
  onPage: (page: number) => void;
  onSize: (size: NotificationPageSize) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(pagination.total / pagination.pageSize));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-3">
        <output className="tabular-nums">{new Intl.NumberFormat('en-AU').format(pagination.total)} {pagination.total === 1 ? 'result' : 'results'}</output>
        <label className="flex items-center gap-2" data-print="hidden">
          Rows per page
          <select
            aria-label="Rows per page"
            className="h-11 rounded-md border border-input bg-surface px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-8"
            onChange={(event) => onSize(pageSizeFor(Number(event.target.value)))}
            value={pagination.pageSize}
          >
            {NOTIFICATION_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <output className="tabular-nums">Page {pagination.page} of {pageCount}</output>
        <Button
          aria-label="Previous page"
          className="max-md:size-11"
          data-print="hidden"
          disabled={pagination.page <= 1}
          onClick={() => onPage(pagination.page - 1)}
          size="icon-xs"
          type="button"
          variant="outline"
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          aria-label="Next page"
          className="max-md:size-11"
          data-print="hidden"
          disabled={pagination.page >= pageCount}
          onClick={() => onPage(pagination.page + 1)}
          size="icon-xs"
          type="button"
          variant="outline"
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

/** The page header with its one action, Mark all as read, while anything is unread (UI-SPEC §5.1; UI-D17). */
export function NotificationsPageHeader({ onMarkAll, headingRef }: { onMarkAll?: () => void; headingRef?: RefObject<HTMLDivElement | null> }) {
  const action = onMarkAll
    ? <Button onClick={onMarkAll} type="button" variant="outline">Mark all as read</Button>
    : undefined;
  return (
    <div className="contents" ref={headingRef}>
      <PageHeader action={action} description={DESCRIPTION} title={pageHeadings.notifications} />
    </div>
  );
}

/** The list's empty states: first use in All, cleared in Unread (UI-SPEC §5.4). */
function NotificationsEmpty({ view }: { view: NotificationView }) {
  if (view === 'unread') return <EmptyState description="Notifications you’ve read stay in All." kind="cleared" noun="unread notifications" />;
  return (
    <EmptyState
      action={{ label: 'Go to Home', href: '/app' }}
      description="You’ll be told here when a request, questionnaire or risk assessment needs you."
      noun="notifications"
    />
  );
}

export function NotificationPageList({ items, pagination, unread, asOf, view, state, adoptCount = true }: NotificationPageListProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [navigating, startNavigation] = useTransition();
  const late = useLate(navigating);
  const { shown, adopt } = useNotificationCount();
  const header = useRef<HTMLDivElement | null>(null);

  /*
   * The list held here follows each new read, and every mark changes it in place until the view is next loaded. After a
   * successful Undo the visible view is read again, and the list, its total and its asOf take the server's word (WD-08).
   */
  const [source, setSource] = useState(items);
  const [held, setHeld] = useState<readonly NotificationRecord[]>(items);
  const [total, setTotal] = useState(pagination.total);
  const [heldAsOf, setHeldAsOf] = useState(asOf);
  if (items !== source) {
    setSource(items);
    setHeld(items);
    setTotal(pagination.total);
    setHeldAsOf(asOf);
  }

  /* The header's one count takes this read's exact count, under its asOf rule (D-14). */
  useEffect(() => {
    if (state === undefined && adoptCount) adopt({ unread, asOf });
  }, [adopt, adoptCount, asOf, state, unread]);

  const applyRead = useCallback((ids: readonly string[], read: boolean) => {
    setHeld((current) => current.map((item) => {
      if (!ids.includes(item.documentId)) return item;
      return { ...item, readAt: read ? item.readAt ?? heldAsOf : null };
    }));
  }, [heldAsOf]);
  const applyOne = useCallback((id: string, read: boolean) => applyRead([id], read), [applyRead]);

  /* Focus that would be lost goes to the page heading, made focusable (UI-D13). */
  const focusHeading = useCallback(() => {
    const heading = header.current?.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus();
    }
  }, []);

  const list = useRef<HTMLUListElement | null>(null);
  const remove = useCallback((id: string) => {
    /*
     * UI-03: when the item leaving holds focus, focus moves first to the next item's link, or the previous one's when it
     * was last, or the page heading when none is left, so it is never lost with the item.
     */
    const rows = list.current ? [...list.current.children] : [];
    const index = held.findIndex((item) => item.documentId === id);
    if (index >= 0 && rows[index]?.contains(document.activeElement)) {
      const neighbour = (rows[index + 1] ?? rows[index - 1])?.querySelector<HTMLElement>('a[href]');
      if (neighbour) neighbour.focus();
      else focusHeading();
    }
    setHeld((current) => current.filter((item) => item.documentId !== id));
    setTotal((current) => Math.max(0, current - 1));
    /*
     * UI-04: a page that removals empty while other pages still hold notifications reads its address again; the server
     * answers with what the page now holds, or the last page for a page past the end (19.1-10 decision 5).
     */
    if (index >= 0 && held.length === 1 && (pagination.page >= 2 || total > 1)) startNavigation(() => router.refresh());
  }, [focusHeading, held, pagination.page, router, total]);

  const showServed = useCallback((page: NotificationListPage) => {
    setHeld(page.items);
    setTotal(page.pagination.total);
    setHeldAsOf(page.asOf);
  }, []);

  const { markAll } = useMarkAllWithUndo({
    items: held,
    asOf: heldAsOf,
    query: { view, page: pagination.page, pageSize: pagination.pageSize },
    onApplied: applyRead,
    onReread: showServed,
  });
  const markAllRead = () => {
    markAll();
    /* UI-D13: the button leaves, so focus moves to the page heading rather than being lost. */
    focusHeading();
  };

  /*
   * UI-04: emptiness is the total's, not this page's: while a page that removals emptied is read again, other pages still
   * hold notifications, so neither the first-use nor the cleared state shows, the pagination stays, and the skeleton
   * follows after 300ms.
   */
  const awaitingPage = state === undefined && held.length === 0 && total > 0;
  const awaitingLate = useLate(awaitingPage);

  const go = (next: Location) => {
    startNavigation(() => router.replace(`${pathname}${locationSearch(next)}`, { scroll: false }));
  };
  const size = pagination.pageSize;
  const anyUnread = state === undefined && (adoptCount ? shown ?? unread : unread) > 0;

  if (state === 'permission') return <><NotificationsPageHeader /><PermissionDeniedState area="notifications" /></>;
  if (state === 'error') return <><NotificationsPageHeader /><ErrorState noun="notifications" retry={() => router.refresh()} /></>;

  const listName = view === 'unread' ? 'Unread notifications' : 'All notifications';
  let body;
  if (state === 'loading' || late || awaitingLate) body = <NotificationListSkeleton />;
  else if (awaitingPage) body = null;
  else if (held.length === 0) body = <NotificationsEmpty view={view} />;
  else {
    body = (
      <div
        aria-busy={navigating || undefined}
        className="transition-opacity duration-(--duration-base) ease-standard data-[pending=true]:opacity-60 data-[pending=true]:transition-none md:rounded-lg md:border md:border-border md:bg-surface"
        data-pending={navigating || undefined}
      >
        <ul aria-label={listName} className="max-md:space-y-3" ref={list}>
          {held.map((item) => (
            <NotificationItem item={item} key={item.documentId} onReadChange={applyOne} onRemoved={remove} showMark />
          ))}
        </ul>
      </div>
    );
  }

  return (
    <>
      <NotificationsPageHeader headingRef={header} onMarkAll={anyUnread ? markAllRead : undefined} />
      {/* UI-SPEC Spacing: 24px between Show and the list (§3.9 section rhythm), and DataTable's 12px above the pagination (UI-09). */}
      <div className="space-y-6">
        <ShowControl onChange={(next) => go({ view: next, page: 1, size })} readOnly={state === 'loading'} view={view} />
        <div className="space-y-3">
          {body}
          {state === undefined && total > 0 ? (
            <NotificationPaginationControls
              onPage={(page) => go({ view, page, size })}
              onSize={(nextSize) => go({ view, page: 1, size: nextSize })}
              pagination={{ ...pagination, total }}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}

/** The route's loading layout under the current URL's view: the real heading and `Show`, then the skeleton after 300ms. */
export function NotificationPageLoading() {
  const searchParams = useSearchParams();
  const view: NotificationView = searchParams.get('view') === 'unread' ? 'unread' : 'all';
  const late = useLate(true);
  return (
    <>
      <NotificationsPageHeader />
      <div className="space-y-6">
        <ShowControl onChange={() => undefined} readOnly view={view} />
        {late ? <NotificationListSkeleton /> : null}
      </div>
    </>
  );
}
