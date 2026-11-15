'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type MouseEvent, type RefObject } from 'react';

import { useNavigationGuard } from '@/components/csrm/navigation-guard';
import { EmptyState } from '@/components/states/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Sheet, SheetTitle } from '@/components/ui/sheet';
import { bottomSheetMotion, sheetOverlayMotion } from '@/features/attachments/sheet-motion';
import { cn } from '@/lib/utils';
import { useNotificationCount } from './notification-count';
import { NotificationItem } from './notification-item';
import { useMarkAllWithUndo } from './notification-marks';
import { NotificationPanelSkeleton, useLate } from './notification-panel-skeleton';
import { notificationRefusal } from './notification-refusal-copy';
import { listNotificationsAction } from './notifications-actions';
import type { NotificationListPage } from './notifications-domain';

/*
 * The notification panel (Phase 19.1 X-35; UI-SPEC §4; D-26, D-29, D-32). The header control loads this module through
 * next/dynamic the first time it opens, so neither the Popover nor the Sheet primitive, nor the panel, ships on any
 * route's first load.
 *
 * The frame is chosen when the panel opens (UI-SPEC §4.1): from 768px a non-modal popover anchored below the control's
 * end edge, which a click or focus outside closes, except a press on the control itself (its own toggle) and the leave
 * warning opening above it; below 768px a full-screen modal sheet with a title row and Close, which traps focus. If the
 * width crosses 768px while it is open, it closes. Focus moves to the title on open and returns to the control on close,
 * unless the person moved it elsewhere.
 *
 * The panel reads the latest ten, read and unread, newest first, and adopts the returned unread count and asOf into the
 * header's one count (research Pattern 7). While anything is unread, Mark all as read sits in the status row; it marks
 * read what the person saw, bounded by the list's asOf, shows every item read at once, and moves focus to the title,
 * because the button leaves (UI-D13); below 768px it closes the sheet first and focus returns to the control, so the
 * toast is not behind the modal sheet (UI-SPEC §4.4, Review amendment R1). Its Undo toast shows them unread again (D-19,
 * D-29), and once the server answers it the latest ten are read again, so each item shows the server's read state. An
 * item opened in a new tab tells the list it is read, so Mark all as read and its Undo leave it as the server keeps it
 * (WD-08, UI-05).
 */

export type NotificationPanelFrameProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The header control the popover hangs from and focus returns to. */
  anchorRef: RefObject<HTMLElement | null>;
  panelId: string;
};

type Frame = 'popover' | 'sheet';

const WIDE = '(min-width: 768px)';
const frameForWidth = (): Frame => (window.matchMedia(WIDE).matches ? 'popover' : 'sheet');

/** The latest ten the panel shows (UI-D10). */
const LATEST = { view: 'all', page: 1, pageSize: 10 } as const;

/** Whether the node sits in another dialog layered above, such as the leave warning (UI-SPEC §4.5). */
function inAnotherDialog(node: Node | null, content: HTMLElement | null): boolean {
  const element = node instanceof Element ? node : node?.parentElement ?? null;
  const dialog = element?.closest('[role="dialog"], [role="alertdialog"]');
  return Boolean(dialog && dialog !== content && !content?.contains(dialog));
}

export function NotificationPanelFrame({ open, onOpenChange, anchorRef, panelId }: NotificationPanelFrameProps) {
  const [frame, setFrame] = useState<Frame>(frameForWidth);
  const [wasOpen, setWasOpen] = useState(open);
  const content = useRef<HTMLDivElement | null>(null);
  /* Set when a click or focus outside closed the popover, so closing leaves focus where the person put it. */
  const movedOutside = useRef(false);
  const titleId = useId();

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFrame(frameForWidth());
  }

  useEffect(() => {
    if (!open) return undefined;
    const query = window.matchMedia(WIDE);
    const close = () => onOpenChange(false);
    query.addEventListener('change', close);
    return () => query.removeEventListener('change', close);
  }, [open, onOpenChange]);

  const close = () => onOpenChange(false);
  const focusTitle = (event: Event) => {
    event.preventDefault();
    content.current?.querySelector<HTMLElement>('[data-notification-panel-title]')?.focus();
  };
  const returnFocus = (event: Event) => {
    event.preventDefault();
    if (!movedOutside.current) anchorRef.current?.focus();
    movedOutside.current = false;
  };

  if (frame === 'sheet') {
    /*
     * UI-06: the direction's drawer motion through sheet-motion.ts, a short slide up with a fade and back down on close,
     * with the overlay's fade; under reduced motion only the fade, which the global rule shortens. The shared Sheet
     * primitive's own classes are app-wide and are left as they are, so the frame is composed from its parts, as the
     * attachments' text sheet is.
     */
    return (
      <Sheet onOpenChange={onOpenChange} open={open}>
        <SheetPrimitive.Portal>
          <SheetPrimitive.Overlay className={cn('fixed inset-0 z-50 bg-overlay', sheetOverlayMotion)} data-slot="sheet-overlay" />
          <SheetPrimitive.Content
            aria-describedby={undefined}
            className={cn('notification-panel notification-panel-sheet fixed z-50 bg-surface shadow-overlay outline-none', bottomSheetMotion)}
            data-slot="sheet-content"
            id={panelId}
            onCloseAutoFocus={returnFocus}
            onOpenAutoFocus={focusTitle}
            ref={content}
          >
            <NotificationPanel frame="sheet" onClose={close} />
          </SheetPrimitive.Content>
        </SheetPrimitive.Portal>
      </Sheet>
    );
  }

  return (
    <Popover onOpenChange={onOpenChange} open={open}>
      <PopoverAnchor virtualRef={anchorRef as RefObject<HTMLElement>} />
      <PopoverContent
        align="end"
        aria-labelledby={titleId}
        /* UI-06: the popover's own motion, a fade and 4px, in app/globals.css behind motion-safe. */
        className="notification-panel notification-panel-popover"
        id={panelId}
        onCloseAutoFocus={returnFocus}
        onInteractOutside={(event) => {
          const target = event.target instanceof Node ? event.target : null;
          if ((target && anchorRef.current?.contains(target)) || inAnotherDialog(target, content.current)) {
            event.preventDefault();
            return;
          }
          movedOutside.current = true;
        }}
        onOpenAutoFocus={focusTitle}
        ref={content}
        sideOffset={8}
      >
        <NotificationPanel frame="popover" onClose={close} titleId={titleId} />
      </PopoverContent>
    </Popover>
  );
}

type PanelLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'onClick' | 'onNavigate'> & { href: string; onClose: () => void };

/** A link in the panel that closes it as it opens, and asks first while the page has unsaved answers. */
function PanelLink({ href, onClose, ...props }: PanelLinkProps) {
  const guard = useNavigationGuard();
  const activated = useRef<HTMLAnchorElement | null>(null);
  return (
    <Link
      {...props}
      href={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        activated.current = event.currentTarget;
      }}
      onNavigate={(event) => {
        if (guard.blocking) guard.guardLink(event, { href, trigger: activated.current, onLeave: onClose });
        else onClose();
      }}
      prefetch={false}
    />
  );
}

type PanelRead = { status: 'loading' } | { status: 'ready'; page: NotificationListPage } | { status: 'failed'; refused: boolean };

export type NotificationPanelProps = {
  onClose: () => void;
  frame: Frame;
  /** The popover's title id, which names it; the sheet's title names it through the dialog itself. */
  titleId?: string;
};

export function NotificationPanel({ onClose, frame, titleId }: NotificationPanelProps) {
  const { shown, adopt, fail } = useNotificationCount();
  const router = useRouter();
  const [read, setRead] = useState<PanelRead>({ status: 'loading' });
  /* Each Try again reads the list, and with it the count, once more. */
  const [attempt, setAttempt] = useState(0);
  const tryAgain = () => {
    setRead({ status: 'loading' });
    setAttempt((count) => count + 1);
  };

  useEffect(() => {
    let current = true;
    listNotificationsAction(LATEST).then(
      (result) => {
        if (!current) return;
        if (result.ok) {
          adopt({ unread: result.data.unread, asOf: result.data.asOf });
          setRead({ status: 'ready', page: result.data });
        } else {
          fail();
          setRead({ status: 'failed', refused: result.status === 403 });
        }
      },
      () => {
        if (!current) return;
        fail();
        setRead({ status: 'failed', refused: false });
      },
    );
    return () => {
      current = false;
    };
  }, [adopt, attempt, fail]);

  /* The items shown read or unread at once by Mark all as read, its Undo, or a revert of either. */
  const applyRead = useCallback((ids: readonly string[], markedRead: boolean) => {
    setRead((current) => {
      if (current.status !== 'ready') return current;
      const items = current.page.items.map((item) => {
        if (!ids.includes(item.documentId)) return item;
        return { ...item, readAt: markedRead ? item.readAt ?? current.page.asOf : null };
      });
      return { status: 'ready', page: { ...current.page, items } };
    });
  }, []);
  const applyOne = useCallback((id: string, markedRead: boolean) => applyRead([id], markedRead), [applyRead]);
  const showServed = useCallback((page: NotificationListPage) => setRead({ status: 'ready', page }), []);
  const ready = read.status === 'ready' ? read.page : null;
  /* UI-SPEC §4.3: nothing for 300ms, then the skeleton, while the list is read. */
  const late = useLate(read.status === 'loading');
  const { markAll } = useMarkAllWithUndo({ items: ready?.items ?? [], asOf: ready?.asOf ?? '', query: LATEST, onApplied: applyRead, onReread: showServed });
  const title = useRef<HTMLHeadingElement | null>(null);
  const markAllRead = () => {
    if (frame === 'sheet') {
      /*
       * Below 768px the modal sheet makes the toaster inert, so the sheet closes first and focus returns to the control;
       * then the X-14 toast's Undo is reachable (19.1-09 decision 5; UI-SPEC §4.4, Review amendment R1 part 2).
       */
      onClose();
      markAll();
      return;
    }
    markAll();
    /* UI-D13: the button leaves, so focus moves to the panel title rather than being lost. */
    title.current?.focus();
  };

  const titleProps = { className: 'notification-panel-title text-heading-sm text-foreground', 'data-notification-panel-title': '', tabIndex: -1, ref: title };

  return (
    <>
      <div className="notification-panel-title-row">
        {frame === 'sheet' ? <SheetTitle {...titleProps}>Notifications</SheetTitle> : <h2 {...titleProps} id={titleId}>Notifications</h2>}
        {frame === 'sheet' ? (
          <Button className="notification-panel-close" onClick={onClose} size="icon" type="button" variant="outline">
            <X aria-hidden="true" size={16} />
            <span className="sr-only">Close</span>
          </Button>
        ) : null}
      </div>
      {read.status === 'loading' && late ? <NotificationPanelSkeleton /> : null}
      {read.status === 'failed' && read.refused ? <PanelRefused onRefresh={() => router.refresh()} /> : null}
      {read.status === 'failed' && !read.refused ? (
        <div className="notification-panel-state" role="alert">
          <h3 className="text-heading-sm text-foreground">We couldn’t load notifications</h3>
          <Button onClick={tryAgain} size="sm" type="button" variant="ghost">Try again</Button>
        </div>
      ) : null}
      {/* UI-SPEC §4.3 First use: the compact shared state, with no action and no footer (UI-D22; 19.1-08 decision 7). */}
      {read.status === 'ready' && read.page.items.length === 0 ? (
        <div className="p-4">
          <EmptyState
            density="compact"
            description="You’ll be told here when a request, questionnaire or risk assessment needs you."
            headingLevel="h3"
            noun="notifications"
          />
        </div>
      ) : null}
      {read.status === 'ready' && read.page.items.length > 0 ? (
        <PanelContents onClose={onClose} onMarkAll={markAllRead} onReadChange={applyOne} page={read.page} unread={shown ?? read.page.unread} />
      ) : null}
    </>
  );
}

/** UI-SPEC §4.3 and §6.2: a 403 here shows T7 with Refresh page. */
function PanelRefused({ onRefresh }: { onRefresh: () => void }) {
  const refusal = notificationRefusal('T7');
  return (
    <div className="notification-panel-state" role="alert">
      <h3 className="text-heading-sm text-foreground">{refusal.title}</h3>
      <p className="text-sm text-foreground-secondary">{refusal.description}</p>
      <Button onClick={onRefresh} size="sm" type="button" variant="ghost">{refusal.action}</Button>
    </div>
  );
}

type PanelContentsProps = {
  page: NotificationListPage;
  unread: number;
  onClose: () => void;
  onMarkAll: () => void;
  onReadChange: (id: string, read: boolean) => void;
};

function PanelContents({ page, unread, onClose, onMarkAll, onReadChange }: PanelContentsProps) {
  return (
    <>
      <div className="notification-panel-status">
        {unread > 0 ? (
          <>
            <PanelLink aria-label={`${unread} unread notifications`} className="record-link text-xs font-medium tabular-nums" href="/app/notifications?view=unread" onClose={onClose}>
              {`${unread} unread`}
            </PanelLink>
            <Button className="max-md:min-h-11" onClick={onMarkAll} size="sm" type="button" variant="ghost">Mark all as read</Button>
          </>
        ) : (
          <p className="text-xs text-foreground-secondary">No unread notifications</p>
        )}
      </div>
      <ul aria-label="Latest notifications" className="notification-panel-list">
        {/*
          * An item follows the read state this list holds, so it keeps its key, and with it the focus, when an opening in
          * a new tab tells the list it is read (UI-05).
          */}
        {page.items.map((item) => (
          <NotificationItem
            item={item}
            key={item.documentId}
            onOpened={onClose}
            onReadChange={onReadChange}
          />
        ))}
      </ul>
      {/* The contents show only while the person has notifications, so the footer always has somewhere to go (UI-D22). */}
      <div className="notification-panel-footer">
        <PanelLink className={cn(buttonVariants({ variant: 'outline' }), 'notification-panel-view-all')} href="/app/notifications" onClose={onClose}>
          View all notifications
        </PanelLink>
      </div>
    </>
  );
}
