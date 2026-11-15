/** @vitest-environment jsdom */

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { notificationCountStore } from '@/features/notifications/notification-count';
import type { NotificationSummary } from '@/features/notifications/notifications-domain';
import { installTestResizeObserver } from '@/test/layout-stubs';
import { NotificationTrigger, type NotificationPanelLoader } from './notification-trigger';

/*
 * The panel loads through the trigger's own next/dynamic import, so the lazy path is exercised; only its Server Actions
 * are mocked, because nothing here reads Strapi. notification-panel.test.tsx proves the panel itself.
 */
const listNotificationsAction = vi.hoisted(() => vi.fn());
const markNotificationsAction = vi.hoisted(() => vi.fn());
vi.mock('@/features/notifications/notifications-actions', () => ({ listNotificationsAction, markNotificationsAction, getNotificationSummaryAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/app' }));

/* The width the panel chooses its frame by: from 768px a popover, below it a sheet (UI-SPEC §4.1). */
function stubWidth(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 768px') ? width >= 768 : false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  installTestResizeObserver();
  stubWidth(1440);
  act(() => notificationCountStore.dispatch({ type: 'reset' }));
  listNotificationsAction.mockResolvedValue({
    ok: true,
    data: { items: [], pagination: { page: 1, pageSize: 10, pageCount: 0, total: 0 }, unread: 0, asOf: '2026-10-25T09:00:00.000Z' },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  listNotificationsAction.mockReset();
  markNotificationsAction.mockReset();
});

/*
 * Phase 19.1 (D-24, D-25; UI-SPEC §1.1; X-33): the header's notification control. Its name is `Notifications`, then
 * `, {n} unread` with the exact count; its capsule shows 1 to 99, then `99+`, and is hidden from assistive technology.
 * A zero, a failed or refused read (null) and a read still pending show no capsule and no placeholder, and nothing in
 * the control is a live region.
 */
const summaryOf = (unread: number): Promise<NotificationSummary | null> => Promise.resolve({ unread, asOf: '2026-10-25T09:00:00.000Z' });

async function renderTrigger(summary: Promise<NotificationSummary | null>) {
  await act(async () => {
    render(<NotificationTrigger summary={summary} />);
  });
  return screen.getByRole('button', { name: /^Notifications/ });
}

function capsuleOf(control: HTMLElement) {
  return control.querySelector('.notification-count');
}

function expectNoLiveRegion(control: HTMLElement) {
  for (let node: HTMLElement | null = control; node; node = node.parentElement) {
    expect(node).not.toHaveAttribute('aria-live');
    expect(node.getAttribute('role')).not.toBe('status');
  }
  for (const node of control.querySelectorAll('*')) {
    expect(node).not.toHaveAttribute('aria-live');
    expect(node.getAttribute('role')).not.toBe('status');
  }
}

describe('NotificationTrigger', () => {
  it('names the exact unread count and shows it in the capsule', async () => {
    const control = await renderTrigger(summaryOf(3));

    expect(control).toHaveAccessibleName('Notifications, 3 unread');
    expect(control).toHaveClass('header-notifications');
    expect(capsuleOf(control)).toHaveTextContent(/^3$/);
    expect(capsuleOf(control)).toHaveAttribute('aria-hidden', 'true');
    expectNoLiveRegion(control);
  });

  it('shows 99 in the capsule at 99', async () => {
    const control = await renderTrigger(summaryOf(99));

    expect(control).toHaveAccessibleName('Notifications, 99 unread');
    expect(capsuleOf(control)).toHaveTextContent(/^99$/);
  });

  it('caps the capsule at 99+ above 99 and keeps the exact count in the name', async () => {
    const control = await renderTrigger(summaryOf(120));

    expect(control).toHaveAccessibleName('Notifications, 120 unread');
    expect(capsuleOf(control)).toHaveTextContent(/^99\+$/);
    expect(capsuleOf(control)).toHaveAttribute('aria-hidden', 'true');
    expectNoLiveRegion(control);
  });

  it('shows no capsule and no count in the name at zero', async () => {
    const control = await renderTrigger(summaryOf(0));

    expect(control).toHaveAccessibleName('Notifications');
    expect(capsuleOf(control)).toBeNull();
    expect(control).not.toHaveTextContent('0');
  });

  it('shows no capsule and no error when the read failed or was refused', async () => {
    const control = await renderTrigger(Promise.resolve(null));

    expect(control).toHaveAccessibleName('Notifications');
    expect(capsuleOf(control)).toBeNull();
    expect(control.textContent?.trim()).toBe('Notifications');
  });

  it('is named Notifications with no capsule while the read is pending', async () => {
    const control = await renderTrigger(new Promise<NotificationSummary | null>(() => {}));

    expect(control).toHaveAccessibleName('Notifications');
    expect(capsuleOf(control)).toBeNull();
    expectNoLiveRegion(control);
  });

  it('is an icon-only button with a 16px bell hidden from assistive technology', async () => {
    const control = await renderTrigger(summaryOf(1));

    expect(control.tagName).toBe('BUTTON');
    expect(control).toHaveAttribute('type', 'button');
    const icon = control.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('width', '16');
    expect(icon).toHaveAttribute('height', '16');
    // The visible word is never shown: only the capsule's figure is visible text.
    expect(control.querySelector('.sr-only')).toHaveTextContent(/^Notifications, 1 unread$/);
  });
});

/*
 * Phase 19.1 (D-24, D-26, D-32; UI-SPEC §1.1, §4.6; pilot ruling 2026-10-18, C-B5, C-W3): the control opens the panel.
 * While closed it is a plain button with its count; the frame and the panel load on demand when it first opens.
 */
describe('NotificationTrigger opens the notification panel', () => {
  it('announces a dialog popup, collapsed, with no controlled element while closed', async () => {
    const control = await renderTrigger(summaryOf(3));

    expect(control).toHaveAttribute('aria-haspopup', 'dialog');
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(control).not.toHaveAttribute('aria-controls');
  });

  it('renders nothing of the frame or the panel before the first open', async () => {
    await renderTrigger(summaryOf(3));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.notification-panel')).toBeNull();
    expect(listNotificationsAction).not.toHaveBeenCalled();
  });

  it('renders at once and opens its panel while the count is still pending (C-W3)', async () => {
    const user = userEvent.setup();
    const control = await renderTrigger(new Promise<NotificationSummary | null>(() => {}));
    expect(control).toHaveAccessibleName('Notifications');

    await user.click(control);

    /*
     * While the panel's code is still arriving, the pending frame is also a dialog named Notifications (after 300ms), so
     * finding the dialog alone can match that frame. Wait for the panel itself: it reads the latest list when it mounts.
     */
    await vi.waitFor(() => expect(listNotificationsAction).toHaveBeenCalledWith({ view: 'all', page: 1, pageSize: 10 }));
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(panel).not.toHaveClass('notification-panel-pending');
    expect(control).toHaveAttribute('aria-expanded', 'true');
    expect(control).toHaveAttribute('aria-controls', panel.id);
    expect(control).toHaveAccessibleName('Notifications');
  });

  it('closes on a second press of the control and on Escape, and returns focus to the control', async () => {
    const user = userEvent.setup();
    const control = await renderTrigger(summaryOf(2));

    await user.click(control);
    await screen.findByRole('dialog', { name: 'Notifications' });
    await user.click(control);
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(control).toHaveAttribute('aria-expanded', 'false');

    await user.click(control);
    await screen.findByRole('dialog', { name: 'Notifications' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(control).toHaveFocus();
  });
});

/* Phase 19.1 (D-26, D-29, D-32; UI-SPEC §4.4, §4.6): the keyboard path and the on-demand code's own states. */
describe('NotificationTrigger by keyboard and while the panel’s code loads', () => {
  it('opens on Enter and moves focus to the panel’s title', async () => {
    const user = userEvent.setup();
    const control = await renderTrigger(summaryOf(1));

    control.focus();
    await user.keyboard('{Enter}');

    const panel = await screen.findByRole('dialog', { name: 'Notifications' });
    await vi.waitFor(() => expect(panel.querySelector('h2')).toHaveFocus());
  });

  it('shows skeleton items under the control after 300ms while the code arrives, and Escape closes them', async () => {
    const user = userEvent.setup();
    await act(async () => {
      render(<NotificationTrigger loadPanel={() => new Promise(() => {})} summary={summaryOf(1)} />);
    });
    const control = screen.getByRole('button', { name: /^Notifications/ });

    await user.click(control);
    expect(screen.queryByRole('list', { name: 'Latest notifications' })).toBeNull();
    const skeleton = await screen.findByRole('list', { name: 'Latest notifications' });
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
    expect(skeleton.querySelectorAll('.notification-item-skeleton')).toHaveLength(4);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('list', { name: 'Latest notifications' })).toBeNull();
    expect(control).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the error state when the code cannot load, and Try again loads it again', async () => {
    let available = false;
    const loadPanel = vi.fn(() => (available ? import('@/features/notifications/notification-panel') : Promise.reject(new Error('ChunkLoadError'))));
    const user = userEvent.setup();
    await act(async () => {
      render(<NotificationTrigger loadPanel={loadPanel} summary={summaryOf(1)} />);
    });

    await user.click(screen.getByRole('button', { name: /^Notifications/ }));
    const failed = await screen.findByRole('heading', { name: 'We couldn’t load notifications' });
    expect(failed).toBeInTheDocument();

    available = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // The panel itself now reads the list: with no notifications yet, its first-use state.
    expect(await screen.findByRole('heading', { name: 'No notifications yet' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'We couldn’t load notifications' })).toBeNull();
    expect(loadPanel.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

/*
 * UI-01, UI-13 (UI-SPEC §4.1, §4.4, §4.6; X-35): the frames shown before the panel's code arrives carry the panel's own
 * title row, so below 768px, where they cover the whole screen, a touch user always has Close. Focus moves to the title
 * when a frame first shows; the failed load says so as an alert; Close and Escape close it and return focus to the
 * control.
 */
describe('the frames shown before the panel’s code arrives (UI-01)', () => {
  async function renderWithLoader(loadPanel: () => Promise<never>) {
    await act(async () => {
      render(<NotificationTrigger loadPanel={loadPanel} summary={summaryOf(1)} />);
    });
    return screen.getByRole('button', { name: /^Notifications/ });
  }

  it('below 768px the waiting frame has the title row with focus on its title, and Close returns focus to the control', async () => {
    stubWidth(375);
    const user = userEvent.setup();
    const control = await renderWithLoader(() => new Promise(() => {}));

    await user.click(control);

    const frame = await screen.findByRole('dialog', { name: 'Notifications' });
    const title = within(frame).getByRole('heading', { level: 2, name: 'Notifications' });
    expect(title).toHaveAttribute('tabindex', '-1');
    await vi.waitFor(() => expect(title).toHaveFocus());
    expect(within(frame).getByRole('list', { name: 'Latest notifications' })).toHaveAttribute('aria-busy', 'true');

    await user.click(within(frame).getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(control).toHaveFocus();
  });

  it('below 768px the failed frame has the title row, says so as an alert, and Close and Escape return focus to the control', async () => {
    stubWidth(375);
    const user = userEvent.setup();
    const control = await renderWithLoader(() => Promise.reject(new Error('ChunkLoadError')));

    await user.click(control);

    const frame = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(await within(frame).findByRole('alert')).toHaveTextContent('We couldn’t load notifications');
    const title = within(frame).getByRole('heading', { level: 2, name: 'Notifications' });
    await vi.waitFor(() => expect(title).toHaveFocus());

    await user.click(within(frame).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(control).toHaveFocus();

    await user.click(control);
    const reopened = await screen.findByRole('dialog', { name: 'Notifications' });
    await vi.waitFor(() => expect(within(reopened).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(control).toHaveFocus();
  });

  it('from 768px the failed frame has the title and no Close, and Escape returns focus to the control', async () => {
    const user = userEvent.setup();
    const control = await renderWithLoader(() => Promise.reject(new Error('ChunkLoadError')));

    await user.click(control);

    const frame = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(await within(frame).findByRole('alert')).toHaveTextContent('We couldn’t load notifications');
    const title = within(frame).getByRole('heading', { level: 2, name: 'Notifications' });
    await vi.waitFor(() => expect(title).toHaveFocus());
    expect(within(frame).queryByRole('button', { name: 'Close' })).toBeNull();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(control).toHaveFocus();
  });
});

/*
 * F7 (19.1-UI-REVIEW; UI-SPEC §4.1 "a full-screen modal sheet", §4.4 "focus is trapped in the sheet"; WCAG 2.4.3):
 * below 768px the frames shown before the panel's code arrives fill the screen, so they are modal as the sheet is: the
 * page behind is hidden from assistive technology and Tab stays inside the frame, and Close still returns focus to the
 * control. From 768px they stay non-modal, like the popover. When the code arrives, the sheet takes over with focus on
 * its own title.
 */
describe('the frames shown before the panel’s code arrives are modal below 768px (F7)', () => {
  async function renderBehindPage(loadPanel: NotificationPanelLoader) {
    await act(async () => {
      render(
        <>
          <a href="/app/requests">Behind the frame</a>
          <NotificationTrigger loadPanel={loadPanel} summary={summaryOf(1)} />
        </>,
      );
    });
    return screen.getByRole('button', { name: /^Notifications/ });
  }

  it.each([
    ['waiting', () => new Promise<never>(() => {})],
    ['failed', () => Promise.reject(new Error('ChunkLoadError'))],
  ] as const)('below 768px the %s frame hides the page behind and keeps Tab inside', async (_state, loadPanel) => {
    stubWidth(375);
    const user = userEvent.setup();
    const control = await renderBehindPage(loadPanel);

    await user.click(control);
    const frame = await screen.findByRole('dialog', { name: 'Notifications' });
    await vi.waitFor(() => expect(within(frame).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveFocus());

    expect(screen.queryByRole('link', { name: 'Behind the frame' }), 'the page behind is hidden from assistive technology').toBeNull();
    expect(screen.queryByRole('button', { name: /^Notifications/ }), 'so is the control behind the frame').toBeNull();
    for (let step = 1; step <= 4; step += 1) {
      await user.tab();
      expect(frame.contains(document.activeElement), `Tab ${step} stays inside the frame`).toBe(true);
    }

    await user.click(within(frame).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Behind the frame' })).toBeInTheDocument();
    expect(control).toHaveFocus();
  });

  it('from 768px the waiting frame stays non-modal, like the popover, so the page behind stays reachable', async () => {
    const user = userEvent.setup();
    const control = await renderBehindPage(() => new Promise<never>(() => {}));

    await user.click(control);
    const frame = await screen.findByRole('dialog', { name: 'Notifications' });
    await vi.waitFor(() => expect(within(frame).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveFocus());

    expect(screen.getByRole('link', { name: 'Behind the frame' })).toBeInTheDocument();
    expect(control).toHaveAttribute('aria-expanded', 'true');
  });

  it('below 768px the waiting frame hands over to the sheet when the code arrives, and closing it shows the page again', async () => {
    stubWidth(375);
    let arrive: () => void = () => undefined;
    const arrived = new Promise<void>((resolveArrival) => {
      arrive = resolveArrival;
    });
    const user = userEvent.setup();
    const control = await renderBehindPage(() => arrived.then(() => import('@/features/notifications/notification-panel')));

    await user.click(control);
    const waiting = await screen.findByRole('dialog', { name: 'Notifications' });
    await vi.waitFor(() => expect(within(waiting).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveFocus());

    await act(async () => arrive());
    expect(await screen.findByRole('heading', { name: 'No notifications yet' })).toBeInTheDocument();
    const sheet = screen.getByRole('dialog', { name: 'Notifications' });
    await vi.waitFor(() => expect(within(sheet).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveFocus());
    expect(screen.queryByRole('link', { name: 'Behind the frame' })).toBeNull();

    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(screen.getByRole('link', { name: 'Behind the frame' })).toBeInTheDocument();
    expect(control).toHaveFocus();
  });
});
