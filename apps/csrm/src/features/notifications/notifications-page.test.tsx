/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NotificationItem, NotificationListPage } from './notifications-domain';

/*
 * Phase 19.1 (D-14, D-15, D-27, D-29, D-37; UI-SPEC §5, §6; plan 19.1-10 Task 1): the Notifications page. The route checks
 * notification:read before any read, reads one page of the person's notifications through the closed URL query, and
 * renders the permission, error, first-use, cleared-Unread and populated states. The page's marks move the header's one
 * count at once, an item marked read stays in the Unread view until it is next loaded, a mark the server no longer finds
 * removes the item with T6, and Mark all as read moves focus to the page heading. The Server Actions, the service and the
 * toasts are mocked.
 */

const calls = vi.hoisted(() => [] as string[]);
const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  current: vi.fn(),
  granted: vi.fn(),
  listNotifications: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  resolveE2eUiState: vi.fn(),
  markNotificationsAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
  undoMarkAllNotificationsAction: vi.fn(),
  getNotificationSummaryAction: vi.fn(),
  listNotificationsAction: vi.fn(),
  successToast: vi.fn(),
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
const searchParams = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/notifications',
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace, push: vi.fn() }),
  useSearchParams: () => searchParams.current,
}));
vi.mock('@/lib/capabilities/capability-adapter', () => ({ can: mocks.can }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/notifications/notifications-service', () => ({ listNotifications: mocks.listNotifications }));
vi.mock('@/features/notifications/notifications-actions', () => ({
  markNotificationsAction: mocks.markNotificationsAction,
  markAllNotificationsReadAction: mocks.markAllNotificationsReadAction,
  undoMarkAllNotificationsAction: mocks.undoMarkAllNotificationsAction,
  getNotificationSummaryAction: mocks.getNotificationSummaryAction,
  listNotificationsAction: mocks.listNotificationsAction,
}));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/testing/e2e-ui-state', () => ({
  E2eUiStateBoundary: ({ children, state }: { children: ReactNode; state: string }) => <section data-ui-state={state}>{children}</section>,
  resolveE2eUiState: mocks.resolveE2eUiState,
}));

const { notificationCountStore } = await import('./notification-count');
const { notificationListUrlQuerySchema } = await import('./notifications-schema');
const { pageHeadings, routeTitle } = await import('@/config/navigation/page-headings');
const { default: NotificationsPage, NotificationsContent, metadata } = await import('../../../app/(app)/app/notifications/page');
const { default: NotificationsError } = await import('../../../app/(app)/app/notifications/error');
const { default: NotificationsLoading } = await import('../../../app/(app)/app/notifications/loading');
const { NotificationPageLoading } = await import('./notification-page-list');

const asOf = '2026-10-25T09:00:00.000Z';
const later = '2026-10-25T09:00:05.000Z';

function notification(index: number, readAt: string | null): NotificationItem {
  return {
    documentId: `n${index}`,
    kind: 'note-added',
    notifiedAt: `2026-10-25T08:5${index}:00.000Z`,
    readAt,
    sentence: `Bob Doe added a note to a request: RAR-2026-00${index} · Customer portal ${index}`,
    recordNumber: `RAR-2026-00${index}`,
    recordTitle: `Customer portal ${index}`,
    destination: `/app/requests/r${index}#note-x${index}`,
  };
}

function listPage(items: NotificationItem[], overrides: Partial<NotificationListPage> = {}): NotificationListPage {
  return {
    items,
    pagination: { page: 1, pageSize: 25, pageCount: items.length ? 1 : 0, total: items.length },
    unread: items.filter((item) => item.readAt === null).length,
    asOf,
    ...overrides,
  };
}

const twoUnreadOneRead = [notification(0, null), notification(1, null), notification(2, asOf)];

/** A promise the test settles when it chooses, to see what shows before the server answers. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

async function renderPage(params: Record<string, string> = {}) {
  render(await NotificationsContent({ searchParams: Promise.resolve(params) }));
}

const shownCount = () => {
  const { state } = notificationCountStore.getSnapshot();
  return state.unread === null ? null : Object.values(state.overlays).reduce((total, delta) => total + delta, state.unread);
};

beforeEach(() => {
  calls.length = 0;
  for (const mock of Object.values(mocks)) mock.mockReset();
  for (const mock of Object.values(toast)) mock.mockReset();
  searchParams.current = new URLSearchParams();
  act(() => notificationCountStore.dispatch({ type: 'reset' }));
  mocks.current.mockResolvedValue({ displayName: 'Jane Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'notification:read']));
  mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => {
    calls.push(`capability:${capability}`);
    return granted.has(capability);
  });
  /* The server answers the page and size it was asked for, with as many pages as that page needs. */
  mocks.listNotifications.mockImplementation(async (query: { page: number; pageSize: 10 | 25 | 50 }) => {
    calls.push('notifications');
    const pagination = { page: query.page, pageSize: query.pageSize, pageCount: query.page, total: twoUnreadOneRead.length };
    return { data: listPage(twoUnreadOneRead, { pagination }), error: null };
  });
  mocks.resolveE2eUiState.mockImplementation(() => {
    calls.push('fixture');
    return undefined;
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the Notifications URL query (T-19.1-31)', () => {
  it('reads view=unread as the Unread view, and the defaults otherwise', () => {
    expect(notificationListUrlQuerySchema.parse({ view: 'unread', page: '3', size: '50' })).toEqual({ view: 'unread', page: 3, size: 50 });
    expect(notificationListUrlQuerySchema.parse({})).toEqual({ view: 'all', page: 1, size: 25 });
  });

  it.each([
    [{ view: 'read' }, { view: 'all', page: 1, size: 25 }],
    [{ size: '20' }, { view: 'all', page: 1, size: 25 }],
    [{ page: '0' }, { view: 'all', page: 1, size: 25 }],
    [{ page: 'x' }, { view: 'all', page: 1, size: 25 }],
    [{ page: '2.5' }, { view: 'all', page: 1, size: 25 }],
    [{ page: '10001' }, { view: 'all', page: 1, size: 25 }],
    [{ view: ['unread', 'all'], page: ['2'], size: ['10'] }, { view: 'unread', page: 2, size: 10 }],
  ])('falls back to its default for an invalid value: %j', (params, expected) => {
    expect(notificationListUrlQuerySchema.parse(params)).toEqual(expected);
  });

  it('passes only the view, the page and its size to the service', async () => {
    await renderPage({ view: 'unread', page: '2', size: '10', recipient: 'maya', pageSize: '50', __e2eState: 'populated' });

    expect(mocks.listNotifications).toHaveBeenCalledTimes(1);
    expect(mocks.listNotifications).toHaveBeenCalledWith({ view: 'unread', page: 2, pageSize: 10 });
  });
});

describe('the Notifications route', () => {
  it('is headed and titled Notifications', () => {
    expect(pageHeadings.notifications).toBe('Notifications');
    expect(metadata.title).toBe(routeTitle(pageHeadings.notifications));
    expect(metadata.title).toBe('Notifications | IdamBox CSRM');
  });

  it('shows the permission state without notification:read, and reads nothing', async () => {
    mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));

    await renderPage({ __e2eState: 'populated' });

    expect(calls).toEqual(['capability:notification:read']);
    expect(mocks.listNotifications).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to notifications');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
  });

  it('shows the permission state when Strapi refuses the read', async () => {
    mocks.listNotifications.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });

    await renderPage({ __e2eState: 'populated' });

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to notifications');
    expect(screen.queryByRole('radiogroup', { name: 'Show' })).not.toBeInTheDocument();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
  });

  it('shows the error state with Try again for any other failure', async () => {
    const user = userEvent.setup();
    mocks.listNotifications.mockResolvedValue({ data: null, error: { status: 500, message: 'The CSRM service is unavailable. Please try again later.' } });

    await renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load notifications');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('shows the first-use state in All when the person has no notifications', async () => {
    mocks.listNotifications.mockResolvedValue({ data: listPage([], { unread: 0 }), error: null });

    await renderPage();

    expect(screen.getByRole('heading', { name: 'No notifications yet' })).toBeInTheDocument();
    expect(screen.getByText('You’ll be told here when a request, questionnaire or risk assessment needs you.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  it('shows the cleared state in an empty Unread view, with no action', async () => {
    mocks.listNotifications.mockResolvedValue({ data: listPage([], { unread: 0 }), error: null });

    await renderPage({ view: 'unread' });

    expect(screen.getByRole('heading', { name: 'No unread notifications' })).toBeInTheDocument();
    expect(screen.getByText('Notifications you’ve read stay in All.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to Home' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Unread' })).toBeChecked();
  });

  it('lists the notifications with the view control, each mark described by its sentence, and the pagination', async () => {
    await renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('Updates on the requests, questionnaires and risk assessments you work on. Open one to go to its record.')).toBeInTheDocument();
    const show = screen.getByRole('radiogroup', { name: 'Show' });
    expect(within(show).getByRole('radio', { name: 'All' })).toBeChecked();
    expect(within(show).getByRole('radio', { name: 'Unread' })).not.toBeChecked();
    const list = screen.getByRole('list', { name: 'All notifications' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    const marks = within(list).getAllByRole('button', { name: /^Mark as (read|unread)$/ });
    expect(marks.map((mark) => mark.textContent)).toEqual(['Mark as read', 'Mark as read', 'Mark as unread']);
    expect(marks[0]).toHaveAccessibleDescription(twoUnreadOneRead[0].sentence);
    expect(marks[2]).toHaveAccessibleDescription(twoUnreadOneRead[2].sentence);
    expect(within(list).getAllByRole('link')[0]).toHaveAttribute('href', twoUnreadOneRead[0].destination);
    expect(screen.getByText('3 results')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveValue('25');
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeInTheDocument();
  });

  /*
   * F1 (19.1-UI-REVIEW; X-34, UI-SPEC §5.3): from 768px each row ends with its mark control in a column of one width,
   * at least the wider label's, with the pill at its end, so the chevrons line up whether the pill says Mark as read or
   * Mark as unread. jsdom lays nothing out, so this reads the column's utilities; notification-centre.spec.ts measures
   * the chevrons in the browser at 1440 and 768.
   */
  it('puts every row’s mark in a column of one minimum width from 768px, with the pill at its end', async () => {
    await renderPage();
    const list = screen.getByRole('list', { name: 'All notifications' });
    const columns = within(list).getAllByRole('button', { name: /^Mark as (read|unread)$/ }).map((mark) => mark.parentElement);

    expect(columns).toHaveLength(3);
    for (const column of columns) {
      expect(column).toHaveClass('md:flex', 'md:flex-none', 'md:justify-end');
      expect([...(column?.classList ?? [])].filter((name) => /^md:min-w-\d+$/.test(name)), 'one minimum width from the spacing scale').toHaveLength(1);
    }
    expect(new Set(columns.map((column) => column?.className)).size, 'the same column on a read and an unread row').toBe(1);
  });

  /*
   * F6 (19.1-UI-REVIEW; UI-SPEC §5.3 below 768px, "one §4 card per notification … at 16px padding"): each phone card's
   * block link is padded 16px on every side, not the item's 12px by 16px. notification-centre.spec.ts measures it at 375.
   */
  it('pads each phone card’s link 16px on every side below 768px', async () => {
    await renderPage();
    const list = screen.getByRole('list', { name: 'All notifications' });
    const phoneBlocks = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8')
      .split('@media (max-width: 767px) {')
      .slice(1)
      .map((chunk) => chunk.slice(0, chunk.indexOf('\n}')))
      .join('\n');

    for (const item of within(list).getAllByRole('listitem')) expect(item).toHaveClass('notification-item-card');
    expect(phoneBlocks).toMatch(/\.notification-item-card \.notification-item-link,\s*\.notification-item-card \.notification-item-skeleton \{\s*padding-block: 16px;\s*\}/);
  });

  /*
   * UI-09 (UI-SPEC Spacing, "24px | Between the page's `Show` row and the list"; DataTable's 12px above its footer).
   * jsdom lays nothing out, so this reads the spacing utilities; the browser draws them.
   */
  it('sets 24px between Show and the list, and 12px between the list and the pagination', async () => {
    await renderPage();
    const show = screen.getByRole('radiogroup', { name: 'Show' });
    const list = screen.getByRole('list', { name: 'All notifications' });
    const pageReadout = screen.getByText('Page 1 of 1');

    const section = show.closest('.space-y-6');
    expect(section, 'Show and the list sit 24px apart').not.toBeNull();
    expect(section).toContainElement(list);
    const listAndFooter = list.closest('.space-y-3');
    expect(listAndFooter, 'the list and the pagination sit 12px apart').not.toBeNull();
    expect(listAndFooter).toContainElement(pageReadout);
    expect(listAndFooter).not.toContainElement(show);
  });

  it('names the list after the Unread view', async () => {
    await renderPage({ view: 'unread' });

    expect(screen.getByRole('list', { name: 'Unread notifications' })).toBeInTheDocument();
  });

  it('offers Mark all as read only while anything is unread', async () => {
    mocks.listNotifications.mockResolvedValue({ data: listPage([notification(2, asOf)], { unread: 0 }), error: null });

    await renderPage();

    expect(screen.getByRole('list', { name: 'All notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  it('takes the page’s unread count into the header’s one count', async () => {
    mocks.listNotifications.mockResolvedValue({ data: listPage(twoUnreadOneRead, { unread: 7 }), error: null });

    await renderPage();

    expect(shownCount()).toBe(7);
  });

  it('reads the last page again for a page beyond it', async () => {
    mocks.listNotifications
      .mockResolvedValueOnce({ data: listPage([], { pagination: { page: 9, pageSize: 25, pageCount: 2, total: 30 } }), error: null })
      .mockResolvedValueOnce({ data: listPage(twoUnreadOneRead, { pagination: { page: 2, pageSize: 25, pageCount: 2, total: 30 } }), error: null });

    await renderPage({ page: '9' });

    expect(mocks.listNotifications).toHaveBeenNthCalledWith(2, { view: 'all', page: 2, pageSize: 25 });
    expect(within(screen.getByRole('list', { name: 'All notifications' })).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });

  it('resolves the presentation fixture only after the authorised read', async () => {
    mocks.resolveE2eUiState.mockImplementation(() => {
      calls.push('fixture');
      return 'empty';
    });

    await renderPage({ __e2eState: 'empty', view: 'unread' });

    expect(calls.indexOf('fixture')).toBeGreaterThan(calls.indexOf('notifications'));
    expect(document.querySelector('[data-ui-state="empty"]')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'No unread notifications' })).toBeInTheDocument();
  });

  /* UI-07: the boundary itself, so the test fails if the route renders its content without one or with another fallback. */
  it('wraps the content in its own loading boundary', () => {
    const searchParams = Promise.resolve({});
    const page = NotificationsPage({ searchParams });
    expect(page.type, 'a Suspense boundary').toBe(Suspense);
    expect(page.props.fallback.type, 'whose fallback is the route’s loading layout').toBe(NotificationPageLoading);
    expect(page.props.children.type, 'around the content').toBe(NotificationsContent);
    expect(page.props.children.props.searchParams).toBe(searchParams);
  });
});

describe('the Notifications page’s views and pages', () => {
  it('opens the Unread view on page 1 from any page', async () => {
    const user = userEvent.setup();
    await renderPage({ page: '2', size: '10' });

    await user.click(screen.getByRole('radio', { name: 'Unread' }));

    expect(mocks.replace).toHaveBeenCalledWith('/app/notifications?view=unread&size=10', { scroll: false });
  });

  it('opens All without a view parameter', async () => {
    const user = userEvent.setup();
    await renderPage({ view: 'unread' });

    await user.click(screen.getByRole('radio', { name: 'All' }));

    expect(mocks.replace).toHaveBeenCalledWith('/app/notifications', { scroll: false });
  });

  /*
   * UI-02, UI-13 (UI-SPEC §5.3, §8; WCAG 2.4.3): the shared pagination's controls, as DataTable's footer has them, are
   * disabled only at the bounds, never while the next page loads, so the control a keyboard user activated keeps focus.
   */
  it('disables Previous and Next only at the bounds', async () => {
    const at = (page: number) => ({ data: listPage(twoUnreadOneRead, { pagination: { page, pageSize: 25, pageCount: 3, total: 60 } }), error: null });
    mocks.listNotifications.mockResolvedValueOnce(at(1));
    const first = render(await NotificationsContent({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    first.unmount();

    mocks.listNotifications.mockResolvedValueOnce(at(3));
    await renderPage({ page: '3' });
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('pages with Previous and Next, and keeps the control it activated enabled and focused while the next page loads', async () => {
    const user = userEvent.setup();
    mocks.listNotifications.mockResolvedValue({ data: listPage(twoUnreadOneRead, { pagination: { page: 2, pageSize: 25, pageCount: 3, total: 60 } }), error: null });
    /* The navigation never settles here, so the page stays in its pending state. */
    mocks.replace.mockReturnValue(new Promise(() => {}));
    await renderPage({ page: '2' });
    const next = screen.getByRole('button', { name: 'Next page' });

    await user.click(next);

    expect(mocks.replace).toHaveBeenCalledWith('/app/notifications?page=3', { scroll: false });
    await waitFor(() => expect(screen.getByRole('list', { name: 'All notifications' }).parentElement).toHaveAttribute('aria-busy', 'true'));
    expect(next, 'the activated control is not disabled while the next page loads').toBeEnabled();
    expect(next).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeEnabled();

    const previous = screen.getByRole('button', { name: 'Previous page' });
    await user.click(previous);
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/notifications', { scroll: false });
    expect(previous).toBeEnabled();
    expect(previous).toHaveFocus();
  });

  it('changes the rows per page from page 1', async () => {
    const user = userEvent.setup();
    await renderPage({ view: 'unread' });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Rows per page' }), '50');

    expect(mocks.replace).toHaveBeenCalledWith('/app/notifications?view=unread&size=50', { scroll: false });
  });
});

describe('the Notifications page’s marks (D-15, D-29; UI-SPEC §6.1)', () => {
  it('shows an item read and the count one lower at once, then confirms politely and keeps it in the Unread view', async () => {
    const user = userEvent.setup();
    const answer = deferred<unknown>();
    mocks.markNotificationsAction.mockReturnValue(answer.promise);
    await renderPage({ view: 'unread' });
    const list = screen.getByRole('list', { name: 'Unread notifications' });
    expect(shownCount()).toBe(2);

    await user.click(within(list).getAllByRole('button', { name: 'Mark as read' })[0]);

    expect(mocks.markNotificationsAction).toHaveBeenCalledWith({ ids: ['n0'], read: true });
    expect(shownCount()).toBe(1);
    const toggled = within(list).getAllByRole('button', { name: /^Mark as (read|unread)$/ })[0];
    expect(toggled).toHaveTextContent('Mark as unread');
    expect(toggled).toHaveAttribute('aria-busy', 'true');
    await act(async () => answer.resolve({ ok: true, data: { changed: 1, markedAt: null, unread: 1, asOf: later } }));
    expect(toggled).not.toHaveAttribute('aria-busy');
    expect(within(list).getAllByRole('status').some((status) => status.textContent === 'Marked as read')).toBe(true);
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(toast.error).not.toHaveBeenCalled();
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('marks a read item unread in place', async () => {
    const user = userEvent.setup();
    mocks.markNotificationsAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt: null, unread: 3, asOf: later } });
    await renderPage();

    await user.click(screen.getByRole('button', { name: 'Mark as unread' }));

    expect(mocks.markNotificationsAction).toHaveBeenCalledWith({ ids: ['n2'], read: false });
    expect(screen.getAllByRole('button', { name: 'Mark as read' })).toHaveLength(3);
    expect(shownCount()).toBe(3);
  });

  it('removes an item the server no longer finds with T6 and reads the count again', async () => {
    const user = userEvent.setup();
    mocks.markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    mocks.getNotificationSummaryAction.mockResolvedValue({ ok: true, data: { unread: 1, asOf: later } });
    await renderPage();

    await user.click(screen.getAllByRole('button', { name: 'Mark as read' })[0]);

    const list = screen.getByRole('list', { name: 'All notifications' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByText(twoUnreadOneRead[0].sentence)).not.toBeInTheDocument();
    expect(toast.info).toHaveBeenCalledWith('This notification is no longer available', {
      description: 'You can no longer open its record, so it has left your notifications.',
    });
    await waitFor(() => expect(shownCount()).toBe(1));
    expect(mocks.getNotificationSummaryAction).toHaveBeenCalledTimes(1);
  });

  /*
   * UI-03, UI-13 (UI-SPEC §6.1, §6.2 T6; WCAG 2.4.3): when the item a T6 removal takes holds focus, focus moves to the
   * next item's link, or the previous one's when it was last, or the page's heading when none is left.
   */
  describe('focus after a T6 removal (UI-03)', () => {
    const linkOf = (index: number) => screen.getByText(twoUnreadOneRead[index].sentence).closest('a');

    beforeEach(() => {
      mocks.markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
      mocks.getNotificationSummaryAction.mockResolvedValue({ ok: true, data: { unread: 1, asOf: later } });
    });

    it('moves to the next item’s link', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(screen.getAllByRole('button', { name: 'Mark as read' })[1]);

      await waitFor(() => expect(screen.queryByText(twoUnreadOneRead[1].sentence)).not.toBeInTheDocument());
      expect(linkOf(2)).toHaveFocus();
    });

    it('moves to the previous item’s link when the last one leaves', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(screen.getByRole('button', { name: 'Mark as unread' }));

      await waitFor(() => expect(screen.queryByText(twoUnreadOneRead[2].sentence)).not.toBeInTheDocument());
      expect(linkOf(1)).toHaveFocus();
    });

    it('moves to the page heading when none is left', async () => {
      const user = userEvent.setup();
      mocks.listNotifications.mockResolvedValue({ data: listPage([twoUnreadOneRead[0]]), error: null });
      await renderPage();

      await user.click(screen.getByRole('button', { name: 'Mark as read' }));

      await waitFor(() => expect(screen.queryByText(twoUnreadOneRead[0].sentence)).not.toBeInTheDocument());
      expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toHaveFocus();
    });
  });

  /*
   * UI-04 (UI-SPEC §5.4; 19.1-10 decision 5): a later page that removals empty reads its address again, and the server
   * answers with the last page, so the person never sees the first-use or cleared state while other pages hold some.
   */
  it.each([
    ['all', 'No notifications yet'],
    ['unread', 'No unread notifications'],
  ] as const)('reads its address again when removals empty page 2 of the %s view, and shows no empty state', async (view, emptyHeading) => {
    const user = userEvent.setup();
    const only = notification(0, null);
    mocks.listNotifications.mockResolvedValue({ data: listPage([only], { pagination: { page: 2, pageSize: 25, pageCount: 2, total: 26 } }), error: null });
    mocks.markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    mocks.getNotificationSummaryAction.mockResolvedValue({ ok: true, data: { unread: 1, asOf: later } });
    await renderPage(view === 'unread' ? { view, page: '2' } : { page: '2' });

    await user.click(screen.getByRole('button', { name: 'Mark as read' }));

    await waitFor(() => expect(screen.queryByText(only.sentence)).not.toBeInTheDocument());
    expect(mocks.refresh, 'the page reads its address again').toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: emptyHeading })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to Home' })).not.toBeInTheDocument();
    expect(screen.getByText('25 results')).toBeInTheDocument();
  });

  /* UI-10, UI-13: the page count follows the total, as DataTable's does, so a removal never leaves an empty page to go to. */
  it('derives the page count from the total after a removal', async () => {
    const user = userEvent.setup();
    mocks.listNotifications.mockResolvedValue({ data: listPage(twoUnreadOneRead, { pagination: { page: 1, pageSize: 25, pageCount: 2, total: 26 } }), error: null });
    mocks.markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    mocks.getNotificationSummaryAction.mockResolvedValue({ ok: true, data: { unread: 1, asOf: later } });
    await renderPage();
    expect(screen.getByText('26 results')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Mark as read' })[0]);

    await waitFor(() => expect(screen.getByText('25 results')).toBeInTheDocument());
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('re-reads the visible list after a successful Undo, so an item read again by itself stays read (WD-08)', async () => {
    const user = userEvent.setup();
    const marked = '2026-10-25T09:00:07.000Z';
    mocks.markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 2, markedAt: marked, unread: 0, asOf: marked } });
    mocks.markNotificationsAction
      .mockResolvedValueOnce({ ok: true, data: { changed: 1, markedAt: null, unread: 1, asOf: '2026-10-25T09:00:08.000Z' } })
      .mockResolvedValueOnce({ ok: true, data: { changed: 1, markedAt: null, unread: 0, asOf: '2026-10-25T09:00:09.000Z' } });
    mocks.undoMarkAllNotificationsAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt: null, unread: 1, asOf: '2026-10-25T09:00:10.000Z' } });
    /* The server keeps n0 read with its own later time, and Undo cleared only n1. */
    const served = [notification(0, '2026-10-25T09:00:09.000Z'), notification(1, null), notification(2, asOf)];
    mocks.listNotificationsAction.mockResolvedValue({ ok: true, data: listPage(served, { asOf: '2026-10-25T09:00:11.000Z' }) });
    await renderPage();
    const first = () => within(screen.getByRole('list', { name: 'All notifications' })).getAllByRole('listitem')[0];

    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await user.click(within(first()).getByRole('button', { name: 'Mark as unread' }));
    await user.click(within(first()).getByRole('button', { name: 'Mark as read' }));
    expect(within(first()).getByRole('button', { name: 'Mark as unread' })).toBeInTheDocument();
    await act(async () => mocks.successToast.mock.calls[0]?.[1]?.action?.onClick(new MouseEvent('click')));

    await waitFor(() => expect(mocks.listNotificationsAction).toHaveBeenCalledWith({ view: 'all', page: 1, pageSize: 25 }));
    await waitFor(() => expect(within(first()).getByRole('button', { name: 'Mark as unread' })).toBeInTheDocument());
    const list = screen.getByRole('list', { name: 'All notifications' });
    expect(within(list).getAllByRole('button', { name: 'Mark as read' })).toHaveLength(1);
    expect(shownCount()).toBe(1);
  });

  it('marks all read in place and moves focus to the page heading', async () => {
    const user = userEvent.setup();
    mocks.markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 2, markedAt: later, unread: 0, asOf: later } });
    await renderPage({ view: 'unread' });

    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));

    expect(mocks.markAllNotificationsReadAction).toHaveBeenCalledWith({ asOf });
    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toHaveFocus();
    const list = screen.getByRole('list', { name: 'Unread notifications' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
    expect(mocks.successToast).toHaveBeenCalledWith('Marked 2 notifications as read', expect.objectContaining({ action: expect.anything() }));
  });
});

describe('the Notifications route boundaries', () => {
  it('shows the real heading at once and eight skeleton items after 300ms while loading', () => {
    vi.useFakeTimers();
    render(<NotificationsLoading />);

    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-notification-skeleton]')).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelectorAll('[data-notification-skeleton]')).toHaveLength(8);
  });

  it('shows the error boundary with Try again', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    render(<NotificationsError error={new Error('boom')} retry={retry} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load notifications');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
