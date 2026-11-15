'use client';

import { Bell, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Dialog } from 'radix-ui';
import { Component, createContext, lazy, Suspense, use, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '@/components/ui/button';
import { NotificationCount } from '@/features/notifications/notification-count';
import type { NotificationPanelFrameProps } from '@/features/notifications/notification-panel';
import { NotificationPanelSkeleton, useLate } from '@/features/notifications/notification-panel-skeleton';
import type { NotificationSummary } from '@/features/notifications/notifications-domain';

/*
 * The header's notification control (Phase 19.1, D-24, D-25, D-26, D-32; UI-SPEC §1.1, §4.6; X-33): an icon-only
 * outline circle with a 16px bell. Its name is the visually hidden `Notifications`, then `, {n} unread` with the exact
 * count; its capsule shows 1 to 99, then `99+`, and is hidden from assistive technology. A zero, a failed or refused
 * read and a read still pending show no capsule, and nothing here is a live region, so a changed count is not announced.
 *
 * The layout starts the summary read without awaiting it (D-25), and the bell's count (NotificationCount, the header's
 * one count store) reads it in two parts, each inside its own Suspense boundary with no fallback, so the button, its
 * name and the page never wait. The suffix sits inside the label's own visually hidden element, because a second
 * visually hidden element is a block whose name gains a space on each side ("Notifications , 3 unread"; UI-SPEC §1.3).
 *
 * While closed it is a plain button with its count. Activating it opens the latest notifications; the frame and the
 * panel load through next/dynamic when it first opens, and pointer enter or focus starts loading them early, so no
 * route's first load grows (C-B5). Until they arrive, nothing shows for 300ms, then the panel's title row and skeleton
 * items under the control (below 768px, the full-screen sheet's title row with Close, modal as the sheet is); if they
 * cannot load, the panel's error state shows the same way, and Try again loads them again.
 *
 * The shell renders it only for a viewer who holds notification:read; Strapi still authorises every read behind it.
 */

type SummarySource = { summary: Promise<NotificationSummary | null> };

type NotificationPanelModule = { NotificationPanelFrame: ComponentType<NotificationPanelFrameProps> };
export type NotificationPanelLoader = () => Promise<NotificationPanelModule>;

/** Starts loading the frame and the panel; a failed early load is retried when the control opens. */
const loadNotificationPanel: NotificationPanelLoader = () => import('@/features/notifications/notification-panel');

/* What the frames shown before the code arrives need: whether it is open, the panel's id, and how to close or load again. */
type PendingFrame = { open: boolean; panelId: string; close: () => void; reload: () => void };
const PendingFrameContext = createContext<PendingFrame | null>(null);

const WIDE = '(min-width: 768px)';

/**
 * UI-SPEC §4.1, §4.4 (UI-01): a frame shown before the code arrives carries the panel's title row, and below 768px,
 * where it fills the screen, the touch-target Close; there the title names the modal frame. Focus moves to the title
 * when the frame first shows.
 */
function PendingTitleRow({ close, phone }: { close: () => void; phone: boolean }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  const heading = <h2 className="notification-panel-title text-heading-sm text-foreground" ref={title} tabIndex={-1}>Notifications</h2>;
  return (
    <div className="notification-panel-title-row">
      {phone ? <Dialog.Title asChild>{heading}</Dialog.Title> : heading}
      {phone ? (
        <Button className="notification-panel-close" onClick={close} size="icon" type="button" variant="outline">
          <X aria-hidden="true" size={16} />
          <span className="sr-only">Close</span>
        </Button>
      ) : null}
    </div>
  );
}

/** Escape closes a frame shown before the code arrives, as it closes the panel (UI-SPEC §4.4). */
function useEscapeCloses(frame: PendingFrame | null): void {
  const open = frame?.open ?? false;
  const close = frame?.close;
  useEffect(() => {
    if (!open || !close) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, close]);
}

/**
 * A frame shown before the code arrives, with its title row (UI-SPEC §4.1, §4.4; 19.1-UI-REVIEW F7). From 768px it hangs
 * under the control, non-modal like the popover. Below 768px, where it fills the screen, it is modal as the sheet is,
 * through the same Radix Dialog parts the shell already ships: the page behind is hidden from assistive technology and
 * takes no pointer or scroll, and focus stays inside. The width is read when the frame shows. The title row takes focus
 * itself, and Close and Escape return focus to the control through the frame's close; when the panel's code arrives,
 * the sheet takes focus to its own title, so the frame's own close focus is not used.
 */
function PendingFrameShell({ frame, children }: { frame: PendingFrame; children: ReactNode }) {
  const [phone] = useState(() => !window.matchMedia(WIDE).matches);
  const contents = (
    <>
      <PendingTitleRow close={frame.close} phone={phone} />
      {children}
    </>
  );
  if (!phone) {
    return (
      <div aria-label="Notifications" className="notification-panel notification-panel-pending" id={frame.panelId} role="dialog">
        {contents}
      </div>
    );
  }
  return (
    <Dialog.Root
      onOpenChange={(next) => {
        if (!next) frame.close();
      }}
      open
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className="notification-panel notification-panel-pending outline-none"
          id={frame.panelId}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          {contents}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** UI-SPEC §4.3, §4.6: nothing for 300ms, then four skeleton items under the control while the code arrives. */
function NotificationPanelPending() {
  const frame = use(PendingFrameContext);
  const late = useLate(true);
  useEscapeCloses(frame);

  if (!frame?.open || !late) return null;
  return (
    <PendingFrameShell frame={frame}>
      <NotificationPanelSkeleton />
    </PendingFrameShell>
  );
}

/** UI-SPEC §4.6: the code could not load, so the panel's error state shows as an alert, and Try again loads it again. */
function NotificationPanelLoadFailed() {
  const frame = use(PendingFrameContext);
  useEscapeCloses(frame);
  if (!frame?.open) return null;
  return (
    <PendingFrameShell frame={frame}>
      <div className="notification-panel-state" role="alert">
        <h3 className="text-heading-sm text-foreground">We couldn’t load notifications</h3>
        <Button onClick={frame.reload} size="sm" type="button" variant="ghost">Try again</Button>
      </div>
    </PendingFrameShell>
  );
}

/*
 * The frame and the panel, loaded on demand (UI-08): one next/dynamic at the module's top level, with the import inside
 * the call, as the Next guide requires for preloading; its loading option gives them a Suspense boundary of their own.
 */
const NotificationPanelOnDemand = dynamic(
  () => import('@/features/notifications/notification-panel').then((module) => module.NotificationPanelFrame),
  { ssr: false, loading: NotificationPanelPending },
);

type NotificationPanelFrameComponent = ComponentType<NotificationPanelFrameProps>;

/** A load after a failure, or through the tests' seam: a new lazy component each time, because a failed one stays failed. */
function lazyNotificationPanelFrame(load: NotificationPanelLoader): NotificationPanelFrameComponent {
  return lazy(() => load().then((module) => ({ default: module.NotificationPanelFrame })));
}

/** Shows the failed frame when the code cannot load; Try again gives it a new key, so the next load starts afresh. */
class NotificationPanelLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <NotificationPanelLoadFailed /> : this.props.children;
  }
}

export function NotificationTrigger({ summary, loadPanel }: SummarySource & { loadPanel?: NotificationPanelLoader }) {
  const [open, setOpen] = useState(false);
  /* Mounted from the first open on, so the panel's code is fetched only once someone asks for it. */
  const [opened, setOpened] = useState(false);
  /* Each load of the frame and the panel: the module's own until one fails; Try again makes a new one under a new key. */
  const [panelLoad, setPanelLoad] = useState<{ attempt: number; Frame: NotificationPanelFrameComponent }>(() => ({
    attempt: 0,
    Frame: loadPanel ? lazyNotificationPanelFrame(loadPanel) : NotificationPanelOnDemand,
  }));
  const control = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const prefetch = () => {
    (loadPanel ?? loadNotificationPanel)().catch(() => undefined);
  };

  const frame: PendingFrame = {
    open,
    panelId,
    /*
     * Close and Escape return focus to the control, as the panel's own close does (UI-SPEC §4.4). The close is committed
     * first, so a modal frame's focus trap has gone before focus leaves it (F7).
     */
    close: () => {
      flushSync(() => setOpen(false));
      control.current?.focus();
    },
    reload: () => setPanelLoad(({ attempt }) => ({ attempt: attempt + 1, Frame: lazyNotificationPanelFrame(loadPanel ?? loadNotificationPanel) })),
  };

  return (
    <>
      <Button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="header-notifications"
        onClick={() => {
          setOpened(true);
          setOpen((wasOpen) => !wasOpen);
        }}
        onFocus={prefetch}
        onPointerEnter={prefetch}
        ref={control}
        size="icon"
        type="button"
        variant="outline"
      >
        <Bell aria-hidden="true" size={16} />
        <span className="sr-only">
          Notifications
          <Suspense fallback={null}><NotificationCount part="name" summary={summary} /></Suspense>
        </span>
        <Suspense fallback={null}><NotificationCount part="capsule" summary={summary} /></Suspense>
      </Button>
      {opened ? (
        <PendingFrameContext value={frame}>
          <NotificationPanelLoadBoundary key={panelLoad.attempt}>
            <Suspense fallback={<NotificationPanelPending />}>
              <panelLoad.Frame anchorRef={control} onOpenChange={setOpen} open={open} panelId={panelId} />
            </Suspense>
          </NotificationPanelLoadBoundary>
        </PendingFrameContext>
      ) : null}
    </>
  );
}
