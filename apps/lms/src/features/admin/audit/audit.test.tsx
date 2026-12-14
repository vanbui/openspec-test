import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AuditView } from './audit-view';
import { auditActions, auditHref, type SafeEvent } from './schema';
const boundary = vi.hoisted(() => ({ list: vi.fn(), choices: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('./service', () => ({ createAuditService: () => boundary }));
vi.mock('@/components/shell/account-menu', () => ({ SignOutControl: () => <button>Sign out</button> }));
import Page from '@/app/(protected)/admin/audit/page';
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const filters = { page: 1, pageSize: 25, from: '2026-11-13', to: '2026-12-12' };
const correlationId = '12345678-1234-4234-8234-123456789abc';
const event: SafeEvent = { documentId: 'a'.repeat(24), occurredAt: '2026-12-01T01:00:00.000Z', actor: { documentId: null, displayName: 'Strapi admin #7', role: 'System' }, action: 'CLASS_CREATED',
  target: { type: 'class', documentId: 'b'.repeat(24), label: 'Archived class' }, student: null, reason: null, summary: 'Class created', changes: [{ field: 'status', before: null, after: '<script>text only</script>' }], correlationId };
it('renders every action label and safe historical/subjectless details without editing or fabricated target links', () => {
  const { container } = render(<AuditView filters={filters} page={{ data: [event, { ...event, documentId: 'c'.repeat(24), actor: { ...event.actor, displayName: 'System' }, reason: 'Long reason '.repeat(40) }], pagination: { page: 1, pageSize: 25, total: 30, hasMore: true } }} />);
  expect(screen.getByText('Strapi admin #7')).toBeVisible(); expect(screen.getAllByText('Not applicable')).toHaveLength(2);
  expect(screen.getByText('No reason recorded')).toBeVisible(); expect(screen.getAllByText(/Related events may/)).toHaveLength(3);
  expect(screen.getAllByText('Archived class')).toHaveLength(2); expect(container.querySelector('a[href*="/admin/classes/"]')).toBeNull();
  expect(container.querySelector('script')).toBeNull(); expect(container.textContent).toContain('<script>text only</script>');
  expect(screen.queryByRole('button', { name: /edit|delete|download/i })).toBeNull();
  expect(screen.getByText('30 events · Page 1')).toBeVisible(); expect(screen.getAllByRole('link', { name: 'Next page' })[0]).toHaveAttribute('href', auditHref({ ...filters, page: 2 }));
  expect(screen.getByLabelText('Action').querySelectorAll('option')).toHaveLength(auditActions.length + 1);
});
it('provides labelled GET controls, complete selected references and no stale hidden page', () => {
  const { container } = render(<AuditView filters={{ ...filters, actorId: event.documentId }} choicesUnavailable />);
  expect(screen.getByRole('form')).toHaveAttribute('method', 'get'); expect(screen.getByRole('form')).toHaveAttribute('autoComplete', 'off');
  expect(['Actor', 'Action', 'Target type', 'Target reference', 'Learner', 'From date', 'To date', 'Rows per page'].filter(label => !screen.getByLabelText(label).id)).toEqual([]);
  expect(screen.getByLabelText('Actor')).toHaveValue(event.documentId); expect(container.querySelector('[name="page"]')).toBeNull();
  expect(screen.getByText(/People choices are unavailable/)).toBeVisible(); expect(screen.getByRole('link', { name: 'Clear audit filters' })).toHaveAttribute('href', '/admin/audit');
});
it('renders empty and validation states without leaking null or stale events', () => {
  render(<AuditView filters={filters} error="Choose an end date on or after the start date." page={{ data: [], pagination: { page: 1, pageSize: 25, total: 0, hasMore: false } }} />);
  expect(screen.getByText('No administrative events in this date range.')).toBeVisible();
  expect(screen.getByText('Choose an end date on or after the start date.')).toHaveAttribute('role', 'alert');
});

it('keeps events when People choices are refused and avoids secondary reads after audit refusal', async () => {
  boundary.list.mockResolvedValue({ status: 'available', data: { data: [event], pagination: { page: 1, pageSize: 25, total: 1, hasMore: false } } });
  boundary.choices.mockResolvedValue({ status: 'refused' });
  render(await Page({ searchParams: Promise.resolve({}) }));
  expect(screen.getByText('Archived class')).toBeVisible(); expect(screen.getByText(/People choices are unavailable/)).toBeVisible();
  cleanup(); boundary.choices.mockClear(); boundary.list.mockResolvedValue({ status: 'refused' });
  render(await Page({ searchParams: Promise.resolve({}) }));
  expect(screen.getByRole('heading', { level: 1, name: 'Access unavailable' })).toBeVisible();
  expect(screen.queryByRole('table')).toBeNull(); expect(boundary.choices).not.toHaveBeenCalled();
});
it('retries the whole failed view once without duplicating headings or filter forms', async () => {
  boundary.list.mockResolvedValueOnce({ status: 'unavailable', reason: 'network' }).mockResolvedValue({ status: 'available', data: { data: [], pagination: { page: 1, pageSize: 25, total: 0, hasMore: false } } });
  boundary.choices.mockResolvedValue({ status: 'available', data: [] });
  render(await Page({ searchParams: Promise.resolve({ action: 'CLASS_CREATED' }) }));
  expect(screen.getByLabelText('Action')).toHaveValue('CLASS_CREATED');
  fireEvent.click(screen.getByRole('button', { name: 'Retry audit events' }));
  await waitFor(() => expect(screen.getByText('No administrative events in this date range.')).toBeVisible());
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1); expect(screen.getAllByRole('form')).toHaveLength(1);
});
it('does not read events for invalid filter input', async () => {
  render(await Page({ searchParams: Promise.resolve({ q: 'unsupported' }) }));
  expect(screen.getByText('Check the audit filters.')).toHaveAttribute('role', 'alert');
  expect(boundary.list).not.toHaveBeenCalled(); expect(boundary.choices).not.toHaveBeenCalled();
});
