import '@testing-library/jest-dom/vitest';

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Phase 22 (22-21; D-19, D-24, D-25; X-76, X-77; 22-UI-SPEC §2, §7.1, §7.2, §12 AA2 and orchestrator amendment 1): the
 * Admin keeps the division and business unit lists on their own page. The page checks configuration:manage before any
 * read; every act is offered as presentation only, and Strapi's Admin-only Function decides it (22-10).
 */

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  replace: vi.fn(),
  current: vi.fn(),
  granted: vi.fn(),
  listDivisions: vi.fn(),
  createDivision: vi.fn(),
  updateDivision: vi.fn(),
  successToast: vi.fn(),
  toastError: vi.fn(),
  createDivisionAction: vi.fn(),
  updateDivisionAction: vi.fn(),
  retireDivisionAction: vi.fn(),
  reinstateDivisionAction: vi.fn(),
  createBusinessUnitAction: vi.fn(),
  updateBusinessUnitAction: vi.fn(),
  retireBusinessUnitAction: vi.fn(),
  reinstateBusinessUnitAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/admin/divisions',
  useRouter: () => ({ push: vi.fn(), refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(''),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError, dismiss: vi.fn() } }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/lists/lists-service', () => ({ listDivisions: mocks.listDivisions, createDivision: mocks.createDivision, updateDivision: mocks.updateDivision }));
vi.mock('@/features/lists/lists-actions', () => ({
  createDivisionAction: mocks.createDivisionAction,
  updateDivisionAction: mocks.updateDivisionAction,
  retireDivisionAction: mocks.retireDivisionAction,
  reinstateDivisionAction: mocks.reinstateDivisionAction,
  createBusinessUnitAction: mocks.createBusinessUnitAction,
  updateBusinessUnitAction: mocks.updateBusinessUnitAction,
  retireBusinessUnitAction: mocks.retireBusinessUnitAction,
  reinstateBusinessUnitAction: mocks.reinstateBusinessUnitAction,
}));

import { listRefusal } from '@/lib/api/refusal-copy';
import { normalizeTransportError } from '@/lib/api/transport/server-client';

import { ListEditor } from './list-editor';
import { requestListDivisionResponseSchema, requestListsResponseSchema } from './lists-schema';
import type { ListDivision } from './lists-domain';
import DivisionsPage from '../../../app/(app)/app/admin/divisions/page';

const adminGrants = new Set(['assessment-request:create', 'assessment-request:read', 'reference-data:read', 'reference-data:manage', 'configuration:manage', 'access-review:read']);
const analystGrants = new Set(['assessment-request:create', 'assessment-request:read', 'assessment:review', 'reference-data:read']);

function division(overrides: Partial<ListDivision> & Pick<ListDivision, 'id' | 'label'>): ListDivision {
  return { position: 0, isActive: true, usedOn: 0, businessUnits: [], ...overrides };
}

function unit(id: string, label: string, overrides: Partial<ListDivision['businessUnits'][number]> = {}): ListDivision['businessUnits'][number] {
  return { id, label, position: 0, isActive: true, retiredWithDivision: false, usedOn: 0, ...overrides };
}

const technology = division({ id: 'division-technology', label: 'Technology' });

function card(name: string): HTMLElement {
  return screen.getByRole('listitem', { name });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.current.mockResolvedValue({ subject: 'admin' });
  mocks.granted.mockResolvedValue(adminGrants);
});

describe('the divisions page (D-19, D-24; 22-UI-SPEC §1.2, §2, §7.1)', () => {
  it('shows anyone without configuration:manage the configuration permission state and reads no list', async () => {
    mocks.granted.mockResolvedValue(analystGrants);
    render(await DivisionsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('heading', { level: 1, name: 'Divisions and business units' })).toBeInTheDocument();
    expect(screen.getByText('You don’t have permission to change configuration')).toBeInTheDocument();
    expect(screen.getByText('CSRM’s configuration is maintained by the Admin.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
    expect(mocks.listDivisions).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Add division' })).not.toBeInTheDocument();
  });

  it('shows the same state when Strapi refuses the read', async () => {
    mocks.listDivisions.mockResolvedValue({ data: null, error: { message: 'x', status: 403 } });
    render(await DivisionsPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText('You don’t have permission to change configuration')).toBeInTheDocument();
  });

  it('says when the divisions could not be read, with Try again', async () => {
    mocks.listDivisions.mockResolvedValue({ data: null, error: { message: 'x', status: 500 } });
    render(await DivisionsPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('heading', { name: 'We couldn’t load the divisions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/app/admin/divisions');
  });

  it('gives the Admin the heading, the description and the caption, then the divisions', async () => {
    mocks.listDivisions.mockResolvedValue({ data: { data: [technology] }, error: null });
    render(await DivisionsPage({ searchParams: Promise.resolve({}) }));

    expect(mocks.listDivisions).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Divisions and business units' })).toBeInTheDocument();
    expect(screen.getByText('The divisions and business units people choose from when they raise a request.')).toBeInTheDocument();
    expect(screen.getByText('A name in use on requests can’t be renamed, so requests keep what they recorded. Retire it and add the new name instead.')).toBeInTheDocument();
    expect(within(card('Technology')).getByRole('heading', { level: 2, name: 'Technology' })).toBeInTheDocument();
  });
});

describe('the list editor: first use and adding (X-76; 22-UI-SPEC §7.2)', () => {
  it('says what to do when no division is listed, then adds Technology and focuses it', async () => {
    const user = userEvent.setup();
    mocks.createDivisionAction.mockResolvedValue({ ok: true, data: technology });
    render(<ListEditor divisions={[]} show="active" />);

    expect(screen.getByRole('heading', { name: 'No divisions yet' })).toBeInTheDocument();
    expect(screen.getByText('Add the divisions people choose from when they raise a request.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add division' }).length).toBeGreaterThan(0);

    await user.click(screen.getAllByRole('button', { name: 'Add division' })[0]!);
    const field = screen.getByRole('textbox', { name: 'Division name' });
    expect(field).toHaveFocus();
    expect(screen.getByText('Shown on the request form.')).toBeInTheDocument();
    await user.type(field, '  Technology ');
    const form = screen.getByRole('form', { name: 'Add division' });
    await user.click(within(form).getByRole('button', { name: 'Add division' }));

    expect(mocks.createDivisionAction).toHaveBeenCalledWith({ label: 'Technology' });
    const added = card('Technology');
    expect(within(added).getByRole('heading', { level: 2, name: 'Technology' })).toHaveFocus();
    expect(within(added).getByText('Used on 0 requests')).toBeInTheDocument();
    expect(within(added).getByRole('button', { name: 'Rename Technology' })).toBeInTheDocument();
    expect(within(added).getByRole('button', { name: 'Retire Technology' })).toBeInTheDocument();
    expect(within(added).getByRole('button', { name: 'Add business unit' })).toBeInTheDocument();
    expect(within(added).getByText('No business units yet')).toBeInTheDocument();
    expect(mocks.successToast).toHaveBeenCalledWith('Added “Technology”.');
    expect(screen.queryByRole('heading', { name: 'No divisions yet' })).not.toBeInTheDocument();
  });

  it('refuses an empty name at the field and sends nothing', async () => {
    const user = userEvent.setup();
    render(<ListEditor divisions={[]} show="active" />);
    await user.click(screen.getAllByRole('button', { name: 'Add division' })[0]!);
    const form = screen.getByRole('form', { name: 'Add division' });
    await user.click(within(form).getByRole('button', { name: 'Add division' }));
    expect(mocks.createDivisionAction).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Division name' })).toHaveAttribute('aria-invalid', 'true');
  });

  /* 22 review UI 6: §6.2 and AA1's field-error pattern. */
  it('refuses a name over 100 characters in the field-error pattern', async () => {
    const user = userEvent.setup();
    render(<ListEditor divisions={[]} show="active" />);
    await user.click(screen.getAllByRole('button', { name: 'Add division' })[0]!);
    const form = screen.getByRole('form', { name: 'Add division' });
    const field = within(form).getByRole('textbox', { name: 'Division name' });
    await user.click(field);
    await user.paste('x'.repeat(101));
    await user.click(within(form).getByRole('button', { name: 'Add division' }));
    expect(mocks.createDivisionAction).not.toHaveBeenCalled();
    expect(within(form).getByText('Keep this to 100 characters or fewer.')).toBeInTheDocument();
  });

  it('cancels with Escape and returns focus to the control that opened the form', async () => {
    const user = userEvent.setup();
    render(<ListEditor divisions={[technology]} show="active" />);
    const opener = screen.getByRole('button', { name: 'Add division' });
    await user.click(opener);
    await user.type(screen.getByRole('textbox', { name: 'Division name' }), 'Fin{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Division name' })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('adds Security Operations to Technology inside its card', async () => {
    const user = userEvent.setup();
    const withUnit = { ...technology, businessUnits: [unit('unit-secops', 'Security Operations')] };
    mocks.createBusinessUnitAction.mockResolvedValue({ ok: true, data: withUnit });
    render(<ListEditor divisions={[technology]} show="active" />);

    expect(within(card('Technology')).getByText('No business units yet')).toBeInTheDocument();
    await user.click(within(card('Technology')).getByRole('button', { name: 'Add business unit' }));
    const field = screen.getByRole('textbox', { name: 'Business unit name' });
    expect(field).toHaveFocus();
    await user.type(field, 'Security Operations');
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(mocks.createBusinessUnitAction).toHaveBeenCalledWith({ divisionId: 'division-technology', label: 'Security Operations' });
    const units = within(card('Technology')).getByRole('list', { name: 'Business units in Technology' });
    expect(within(units).getByText('Security Operations')).toHaveFocus();
    expect(within(card('Technology')).queryByText('No business units yet')).not.toBeInTheDocument();
    expect(mocks.successToast).toHaveBeenCalledWith('Added “Security Operations”.');
  });

  it('offers Rename only while nothing uses an entry', () => {
    const used = division({ id: 'division-finance', label: 'Finance', usedOn: 3, businessUnits: [unit('unit-payroll', 'Payroll', { usedOn: 1 }), unit('unit-tax', 'Tax', { position: 1 })] });
    render(<ListEditor divisions={[used]} show="active" />);
    const finance = card('Finance');
    expect(within(finance).getByText('Used on 3 requests')).toBeInTheDocument();
    expect(within(finance).getByText('Used on 1 request')).toBeInTheDocument();
    expect(within(finance).queryByRole('button', { name: 'Rename Finance' })).not.toBeInTheDocument();
    expect(within(finance).queryByRole('button', { name: 'Rename Payroll' })).not.toBeInTheDocument();
    expect(within(finance).getByRole('button', { name: 'Rename Tax' })).toBeInTheDocument();
    expect(within(finance).getByRole('button', { name: 'Retire Payroll' })).toBeInTheDocument();
  });
});

describe('the list editor: moves, renames, retirement and reinstatement (X-76, X-77; 22-UI-SPEC §7.2; orchestrator amendment 1)', () => {
  const networks = unit('unit-networks', 'Networks');
  const secops = unit('unit-secops', 'Security Operations', { position: 1 });
  const withTwo = { ...technology, businessUnits: [networks, secops] };

  function unitNames(divisionLabel: string): string[] {
    const units = within(card(divisionLabel)).getByRole('list', { name: `Business units in ${divisionLabel}` });
    return within(units).getAllByRole('listitem').map((row) => row.querySelector('[tabindex="-1"]')?.textContent ?? '');
  }

  it('moves a unit at once, keeps focus on its move control and announces its new position', async () => {
    const user = userEvent.setup();
    mocks.updateBusinessUnitAction.mockResolvedValue({ ok: true, data: { ...technology, businessUnits: [{ ...secops, position: 0 }, { ...networks, position: 1 }] } });
    render(<ListEditor divisions={[withTwo]} show="active" />);

    expect(within(card('Technology')).queryByRole('button', { name: 'Move Networks up' })).not.toBeInTheDocument();
    expect(within(card('Technology')).queryByRole('button', { name: 'Move Security Operations down' })).not.toBeInTheDocument();
    await user.click(within(card('Technology')).getByRole('button', { name: 'Move Security Operations up' }));

    expect(mocks.updateBusinessUnitAction).toHaveBeenCalledWith({ id: 'unit-secops', position: 0 });
    expect(unitNames('Technology')).toEqual(['Security Operations', 'Networks']);
    expect(within(card('Technology')).getByRole('button', { name: 'Move Security Operations down' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Security Operations moved to position 1 of 2.');
  });

  it('keeps focus on the same control when the entry can still move that way', async () => {
    const user = userEvent.setup();
    const finance = division({ id: 'division-finance', label: 'Finance', position: 1 });
    const people = division({ id: 'division-people', label: 'People', position: 2 });
    mocks.updateDivisionAction.mockResolvedValue({ ok: true, data: { ...people, position: 1 } });
    render(<ListEditor divisions={[technology, finance, people]} show="active" />);

    await user.click(screen.getByRole('button', { name: 'Move People up' }));
    expect(mocks.updateDivisionAction).toHaveBeenCalledWith({ id: 'division-people', position: 1 });
    expect(within(screen.getByRole('list', { name: 'Divisions' })).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Technology', 'People', 'Finance']);
    expect(screen.getByRole('button', { name: 'Move People up' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('People moved to position 2 of 3.');
  });

  /* 22 review F LW-04: a move waits for the one before it, so a refusal never rolls back over a later stored move. */
  it('takes no second move while one is waiting for the server, and says so on the controls', async () => {
    const user = userEvent.setup();
    const finance = division({ id: 'division-finance', label: 'Finance', position: 1 });
    const people = division({ id: 'division-people', label: 'People', position: 2 });
    let settle: (value: unknown) => void = () => {};
    mocks.updateDivisionAction.mockReturnValueOnce(new Promise((resolve) => { settle = resolve; }));
    render(<ListEditor divisions={[technology, finance, people]} show="active" />);

    await user.click(screen.getByRole('button', { name: 'Move People up' }));
    const up = screen.getByRole('button', { name: 'Move People up' });
    expect(up).toHaveAttribute('aria-disabled', 'true');
    await user.click(up);
    await user.click(screen.getByRole('button', { name: 'Move Technology down' }));
    expect(mocks.updateDivisionAction).toHaveBeenCalledTimes(1);
    expect(within(screen.getByRole('list', { name: 'Divisions' })).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Technology', 'People', 'Finance']);

    await act(async () => { settle({ ok: true, data: { ...people, position: 1 } }); });
    expect(screen.getByRole('button', { name: 'Move People up' })).not.toHaveAttribute('aria-disabled');
  });

  it('rolls a failed move back and offers Try again', async () => {
    const user = userEvent.setup();
    mocks.updateBusinessUnitAction.mockResolvedValue({ ok: false });
    render(<ListEditor divisions={[withTwo]} show="active" />);

    await user.click(within(card('Technology')).getByRole('button', { name: 'Move Security Operations up' }));
    expect(unitNames('Technology')).toEqual(['Networks', 'Security Operations']);
    expect(mocks.toastError).toHaveBeenCalledWith('We couldn’t move “Security Operations”. It’s back where it was.', expect.objectContaining({ action: expect.objectContaining({ label: 'Try again' }) }));

    mocks.updateBusinessUnitAction.mockResolvedValue({ ok: true, data: { ...technology, businessUnits: [{ ...secops, position: 0 }, { ...networks, position: 1 }] } });
    const [, options] = mocks.toastError.mock.calls[0] as [string, { action: { onClick: (event: unknown) => void } }];
    await act(async () => options.action.onClick({}));
    expect(mocks.updateBusinessUnitAction).toHaveBeenCalledTimes(2);
    expect(unitNames('Technology')).toEqual(['Security Operations', 'Networks']);
  });

  it('renames an unused entry in place', async () => {
    const user = userEvent.setup();
    mocks.updateBusinessUnitAction.mockResolvedValue({ ok: true, data: { ...technology, businessUnits: [networks, { ...secops, label: 'Cyber Defence' }] } });
    render(<ListEditor divisions={[withTwo]} show="active" />);

    await user.click(within(card('Technology')).getByRole('button', { name: 'Rename Security Operations' }));
    const field = screen.getByRole('textbox', { name: 'Name' });
    expect(field).toHaveValue('Security Operations');
    expect(field).toHaveFocus();
    await user.clear(field);
    await user.type(field, 'Cyber Defence');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    expect(mocks.updateBusinessUnitAction).toHaveBeenCalledWith({ id: 'unit-secops', label: 'Cyber Defence' });
    expect(within(card('Technology')).getByText('Cyber Defence')).toHaveFocus();
    expect(mocks.successToast).toHaveBeenCalledWith('Renamed to “Cyber Defence”.');
  });

  it('retires a division with its units at once, and Undo reinstates it', async () => {
    const user = userEvent.setup();
    const retired = { ...withTwo, isActive: false, businessUnits: withTwo.businessUnits.map((entry) => ({ ...entry, isActive: false, retiredWithDivision: true })) };
    mocks.retireDivisionAction.mockResolvedValue({ ok: true, data: retired });
    mocks.reinstateDivisionAction.mockResolvedValue({ ok: true, data: withTwo });
    render(<ListEditor divisions={[withTwo]} show="active" />);

    expect(screen.getByRole('radio', { name: 'Active (3)' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Retire Technology' }));
    expect(mocks.retireDivisionAction).toHaveBeenCalledWith({ id: 'division-technology' });
    expect(screen.queryByRole('listitem', { name: 'Technology' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Retired (3)' })).toBeInTheDocument();
    expect(mocks.successToast).toHaveBeenCalledWith('Retired “Technology”. It and its business units are no longer offered on requests.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));

    const [, options] = mocks.successToast.mock.calls[0] as [string, { action: { onClick: (event: unknown) => void } }];
    await act(async () => options.action.onClick({}));
    expect(mocks.reinstateDivisionAction).toHaveBeenCalledWith({ id: 'division-technology' });
    expect(card('Technology')).toBeInTheDocument();
    expect(mocks.successToast).toHaveBeenLastCalledWith('Reinstated “Technology”.');
  });

  it('retires a business unit with its own toast', async () => {
    const user = userEvent.setup();
    mocks.retireBusinessUnitAction.mockResolvedValue({ ok: true, data: { ...technology, businessUnits: [networks, { ...secops, isActive: false }] } });
    render(<ListEditor divisions={[withTwo]} show="active" />);

    await user.click(within(card('Technology')).getByRole('button', { name: 'Retire Security Operations' }));
    expect(mocks.retireBusinessUnitAction).toHaveBeenCalledWith({ id: 'unit-secops' });
    expect(unitNames('Technology')).toEqual(['Networks']);
    expect(mocks.successToast).toHaveBeenCalledWith('Retired “Security Operations”. It’s no longer offered on requests.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
  });

  it('lists retired entries under their division with the Retired badge and Reinstate', async () => {
    const user = userEvent.setup();
    const finance = division({ id: 'division-finance', label: 'Finance', businessUnits: [unit('unit-tax', 'Tax'), unit('unit-payroll', 'Payroll', { isActive: false })] });
    const retired = { ...withTwo, isActive: false, businessUnits: withTwo.businessUnits.map((entry) => ({ ...entry, isActive: false, retiredWithDivision: true })) };
    mocks.reinstateBusinessUnitAction.mockResolvedValue({ ok: true, data: { ...finance, businessUnits: [unit('unit-tax', 'Tax'), unit('unit-payroll', 'Payroll', { position: 1 })] } });
    render(<ListEditor divisions={[finance, retired]} show="retired" />);

    expect(screen.getByRole('radio', { name: 'Retired (4)' })).toBeChecked();
    const technologyGroup = screen.getByRole('listitem', { name: 'Technology' });
    expect(within(technologyGroup).getAllByText('Retired')).toHaveLength(3);
    expect(within(technologyGroup).getByRole('button', { name: 'Reinstate Technology' })).toBeInTheDocument();
    expect(within(technologyGroup).getByRole('button', { name: 'Reinstate Networks' })).toBeInTheDocument();
    const financeGroup = screen.getByRole('listitem', { name: 'Finance' });
    expect(within(financeGroup).queryByRole('button', { name: 'Reinstate Finance' })).not.toBeInTheDocument();
    expect(within(financeGroup).queryByText('Tax')).not.toBeInTheDocument();

    await user.click(within(financeGroup).getByRole('button', { name: 'Reinstate Payroll' }));
    expect(mocks.reinstateBusinessUnitAction).toHaveBeenCalledWith({ id: 'unit-payroll' });
    expect(screen.queryByRole('listitem', { name: 'Finance' })).not.toBeInTheDocument();
    expect(mocks.successToast).toHaveBeenCalledWith('Reinstated “Payroll”.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
  });

  it('says when no entry is retired, and keeps Show in the address', async () => {
    const user = userEvent.setup();
    render(<ListEditor divisions={[withTwo]} show="retired" />);
    expect(screen.getByRole('heading', { name: 'No retired entries' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Active (3)' }));
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/divisions', { scroll: false });
  });

  /* 22 review F LW-05: a refused retirement says the served reason (family AA), not a generic failure a retry can't fix. */
  it('rolls a refused retirement back with the served reason and no Try again', async () => {
    const user = userEvent.setup();
    mocks.retireBusinessUnitAction.mockResolvedValue({ ok: false, status: 403 });
    render(<ListEditor divisions={[withTwo]} show="active" />);
    await user.click(within(card('Technology')).getByRole('button', { name: 'Retire Networks' }));
    expect(unitNames('Technology')).toEqual(['Networks', 'Security Operations']);
    expect(mocks.toastError).toHaveBeenCalledWith('CSRM’s configuration is maintained by the Admin. It’s back where it was.', expect.anything());
    expect(mocks.toastError.mock.calls.at(-1)![1]).not.toHaveProperty('action');
  });

  it('rolls a failed retirement back', async () => {
    const user = userEvent.setup();
    mocks.retireBusinessUnitAction.mockResolvedValue({ ok: false });
    render(<ListEditor divisions={[withTwo]} show="active" />);
    await user.click(within(card('Technology')).getByRole('button', { name: 'Retire Networks' }));
    expect(unitNames('Technology')).toEqual(['Networks', 'Security Operations']);
    expect(mocks.toastError).toHaveBeenCalledWith('We couldn’t retire “Networks”. It’s back where it was.', expect.objectContaining({ action: expect.objectContaining({ label: 'Try again' }) }));
  });

  it('keeps the move controls at the touch-target height below 768px', () => {
    render(<ListEditor divisions={[withTwo]} show="active" />);
    expect(within(card('Technology')).getByRole('button', { name: 'Move Networks down' })).toHaveClass('max-md:size-11');
  });
});

describe('family AA2: list refusals (22-UI-SPEC §12 AA2)', () => {
  const secops = unit('unit-secops', 'Security Operations');
  const withUnit = { ...technology, businessUnits: [secops] };

  it('says a name in use can’t be renamed, keeps the input and offers Refresh page', async () => {
    const user = userEvent.setup();
    mocks.updateDivisionAction.mockResolvedValue({ ok: false, status: 409, reason: 'LIST_LABEL_IN_USE', usedOn: 3 });
    render(<ListEditor divisions={[technology]} show="active" />);

    await user.click(screen.getByRole('button', { name: 'Rename Technology' }));
    const field = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(field);
    await user.type(field, 'Digital');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    expect(screen.getByRole('alert')).toHaveTextContent('“Technology” is used on 3 requests, so it can’t be renamed. Retire it and add the new name.');
    expect(field).toHaveValue('Digital');
    await user.click(screen.getByRole('button', { name: 'Refresh page' }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('words a duplicate division beside the field and keeps the input', async () => {
    const user = userEvent.setup();
    mocks.createDivisionAction.mockResolvedValue({ ok: false, status: 409, reason: 'LIST_LABEL_TAKEN' });
    render(<ListEditor divisions={[technology]} show="active" />);

    await user.click(screen.getByRole('button', { name: 'Add division' }));
    const field = screen.getByRole('textbox', { name: 'Division name' });
    await user.type(field, 'technology');
    await user.keyboard('{Enter}');

    expect(field).toHaveValue('technology');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Shown on the request form. “technology” is already a division.');
  });

  it('words a duplicate business unit in its division', async () => {
    const user = userEvent.setup();
    mocks.createBusinessUnitAction.mockResolvedValue({ ok: false, status: 409, reason: 'LIST_LABEL_TAKEN' });
    render(<ListEditor divisions={[withUnit]} show="active" />);

    await user.click(within(card('Technology')).getByRole('button', { name: 'Add business unit' }));
    const field = screen.getByRole('textbox', { name: 'Business unit name' });
    await user.type(field, 'Security Operations{Enter}');
    expect(screen.getByText('“Security Operations” is already a business unit in Technology.')).toBeInTheDocument();
    expect(field).toHaveValue('Security Operations');
  });

  it('keeps the input on a network failure', async () => {
    const user = userEvent.setup();
    mocks.createDivisionAction.mockResolvedValue({ ok: false });
    render(<ListEditor divisions={[technology]} show="active" />);

    await user.click(screen.getByRole('button', { name: 'Add division' }));
    const field = screen.getByRole('textbox', { name: 'Division name' });
    await user.type(field, 'Finance{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t save that. Your input is kept. Try again.');
    expect(screen.queryByRole('button', { name: 'Refresh page' })).not.toBeInTheDocument();
    expect(field).toHaveValue('Finance');
  });

  it('words each AA2 row from the served facts', () => {
    expect(listRefusal({ status: 409, reason: 'LIST_LABEL_IN_USE', usedOn: 1 }, { entry: 'unit', name: 'Cyber', currentName: 'Payroll', divisionName: 'Finance' })).toEqual({
      message: '“Payroll” is used on 1 request, so it can’t be renamed. Retire it and add the new name.', kind: 'blocked', refresh: true,
    });
    expect(listRefusal({ status: 409, reason: 'LIST_LABEL_TAKEN' }, { entry: 'division', name: 'Finance' })).toEqual({ message: '“Finance” is already a division.', kind: 'field' });
    expect(listRefusal({ status: 409, reason: 'LIST_LABEL_TAKEN' }, { entry: 'unit', name: 'Tax', divisionName: 'Finance' })).toEqual({ message: '“Tax” is already a business unit in Finance.', kind: 'field' });
    expect(listRefusal({ status: 403 }, { entry: 'division', name: 'Finance' })).toEqual({ message: 'CSRM’s configuration is maintained by the Admin.', kind: 'blocked' });
    expect(listRefusal({ status: 500 }, { entry: 'division', name: 'Finance' })).toEqual({ message: 'We couldn’t save that. Your input is kept. Try again.', kind: 'retryable' });
    expect(listRefusal({}, { entry: 'division', name: 'Finance' }).kind).toBe('retryable');
  });

  it('passes the served count of a name in use, and only beside that reason', async () => {
    const { updateDivisionAction, createDivisionAction } = await vi.importActual<typeof import('./lists-actions')>('./lists-actions');
    const refused = (details: unknown) => ({ data: null, error: { status: 409, name: 'ConflictError', message: 'x', details } });
    mocks.updateDivision.mockResolvedValue(normalizeTransportError(refused({ reason: 'LIST_LABEL_IN_USE', usedOn: 3 }), 409));
    await expect(updateDivisionAction({ id: 'division-technology', label: 'Digital' })).resolves.toEqual({ ok: false, status: 409, reason: 'LIST_LABEL_IN_USE', usedOn: 3 });
    expect(mocks.updateDivision).toHaveBeenCalledWith('division-technology', { label: 'Digital' });

    mocks.createDivision.mockResolvedValue(normalizeTransportError(refused({ reason: 'LIST_LABEL_TAKEN', usedOn: 3 }), 409));
    await expect(createDivisionAction({ label: '  Tech   Ops ' })).resolves.toEqual({ ok: false, status: 409, reason: 'LIST_LABEL_TAKEN' });
    expect(mocks.createDivision).toHaveBeenCalledWith('Tech Ops');
    await expect(createDivisionAction({ label: '   ' })).resolves.toEqual({ ok: false, status: 400 });
  });
});

describe('the lists service (22-10; contract-response-parity)', () => {
  it('parses a served division and refuses an unknown field', () => {
    const served = { ...technology, businessUnits: [unit('unit-secops', 'Security Operations')] };
    expect(requestListDivisionResponseSchema.parse({ data: served })).toEqual({ data: served });
    expect(requestListsResponseSchema.parse({ data: [served] })).toEqual({ data: [served] });
    expect(requestListDivisionResponseSchema.safeParse({ data: { ...served, colour: 'blue' } }).success).toBe(false);
    expect(requestListDivisionResponseSchema.safeParse({ data: { ...served, businessUnits: [{ ...served.businessUnits[0], extra: 1 }] } }).success).toBe(false);
  });

  it('registers each of the nine list operations for parity', async () => {
    vi.doUnmock('@/features/lists/lists-service');
    const { responseParserModule } = await vi.importActual<typeof import('./lists-service')>('./lists-service');
    expect(responseParserModule.modulePath).toBe('features/lists/lists-service.ts');
    expect(responseParserModule.parsers.map((entry) => [entry.label, entry.component])).toEqual([
      ['lists.listDivisions', 'RequestListsResponse'],
      ['lists.createDivision', 'RequestListDivisionResponse'],
      ['lists.updateDivision', 'RequestListDivisionResponse'],
      ['lists.retireDivision', 'RequestListDivisionResponse'],
      ['lists.reinstateDivision', 'RequestListDivisionResponse'],
      ['lists.createBusinessUnit', 'RequestListDivisionResponse'],
      ['lists.updateBusinessUnit', 'RequestListDivisionResponse'],
      ['lists.retireBusinessUnit', 'RequestListDivisionResponse'],
      ['lists.reinstateBusinessUnit', 'RequestListDivisionResponse'],
    ]);
  });
});
