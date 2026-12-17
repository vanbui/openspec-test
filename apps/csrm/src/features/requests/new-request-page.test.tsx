import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ current: vi.fn(), granted: vi.fn(), searchInformationSystems: vi.fn(), searchInformationAssets: vi.fn(), getRequestFormMetadata: vi.fn(), formProps: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/development-session-adapter', () => ({ getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }) }));
vi.mock('@/features/requests/request-service', () => ({ searchInformationSystems: mocks.searchInformationSystems, searchInformationAssets: mocks.searchInformationAssets, getRequestFormMetadata: mocks.getRequestFormMetadata }));
vi.mock('@/features/requests/request-form', () => ({ RequestForm: (props: unknown) => { mocks.formProps(props); return <form aria-label="New request form" />; } }));

import NewRequestPage from '../../../app/(app)/app/requests/new/page';

const lists = [{ id: 'div-tech', label: 'Technology', isActive: true, businessUnits: [{ id: 'bu-secops', label: 'Security Operations', isActive: true }] }];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.current.mockResolvedValue({ displayName: 'Read-only Requestor' });
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));
  mocks.searchInformationSystems.mockResolvedValue({ data: [], error: null });
  mocks.searchInformationAssets.mockResolvedValue({ data: [], error: null });
  mocks.getRequestFormMetadata.mockResolvedValue({ data: lists, error: null });
});

it('refuses creation before reading selectors or rendering the form for a read-only Requestor', async () => {
  render(await NewRequestPage());
  expect(screen.getByRole('heading', { level: 1, name: 'New request' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to create requests');
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
  expect(mocks.searchInformationSystems).not.toHaveBeenCalled();
  expect(mocks.searchInformationAssets).not.toHaveBeenCalled();
  expect(mocks.getRequestFormMetadata).not.toHaveBeenCalled();
});

it('keeps the create workflow available when the resolved session grants creation', async () => {
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'assessment-request:create']));
  render(await NewRequestPage());
  expect(screen.getByRole('form', { name: 'New request form' })).toBeInTheDocument();
});

/* Phase 22 (22-29; D-19; 22-UI-SPEC §7.3): the form offers the Admin's division and business unit lists. */
it('reads the Admin’s lists and passes them to the form', async () => {
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'assessment-request:create']));
  render(await NewRequestPage());
  expect(mocks.getRequestFormMetadata).toHaveBeenCalledTimes(1);
  expect(mocks.formProps).toHaveBeenCalledWith(expect.objectContaining({ divisions: lists, mode: 'create' }));
});

it('shows the error state, not a form without lists, when the lists can’t be read', async () => {
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'assessment-request:create']));
  mocks.getRequestFormMetadata.mockResolvedValue({ data: null, error: { status: 500, message: 'Internal Server Error' } });
  render(await NewRequestPage());
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveAttribute('data-state-kind', 'error');
});
