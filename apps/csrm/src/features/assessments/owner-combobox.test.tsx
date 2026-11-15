import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OwnerCombobox, RelationMultiSelect } from './owner-combobox';

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', TestResizeObserver);
Element.prototype.scrollIntoView ??= () => {};

const alex = { documentId: 'user-alex', displayName: 'Alex Analyst' };
const casey = { documentId: 'user-casey', displayName: 'Casey Custodian' };

afterEach(() => vi.useRealTimers());

describe('OwnerCombobox', () => {
  /* WR-204, UI-SPEC §13.1: Enter never submits the surrounding form, whatever the field holds. */
  it('never lets Enter submit the surrounding form, including when the field is empty or blank', () => {
    const submit = vi.fn();
    render(<form onSubmit={submit}><OwnerCombobox label="Control owner" value={null} onValueChange={vi.fn()} searchOwners={vi.fn().mockResolvedValue({ ok: true, data: [] })} /></form>);
    const input = screen.getByRole('combobox', { name: 'Control owner' });

    // fireEvent returns false when the handler prevented the browser's default (here, the implicit submit).
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
    fireEvent.change(input, { target: { value: '   ' } });
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });

  it('debounces arbitrary non-empty names and never searches empty input', async () => {
    vi.useFakeTimers();
    const searchOwners = vi.fn().mockResolvedValue({ ok: true, data: [alex] });
    render(<OwnerCombobox label="Risk owner" value={null} onValueChange={vi.fn()} searchOwners={searchOwners} />);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });

    fireEvent.change(input, { target: { value: 'Alex' } });
    expect(screen.getByRole('status')).toHaveTextContent('Searching owners');
    await act(async () => { await vi.advanceTimersByTimeAsync(299); });
    expect(searchOwners).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(searchOwners).toHaveBeenCalledWith({ search: 'Alex' });

    fireEvent.change(input, { target: { value: '' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(searchOwners).toHaveBeenCalledTimes(1);
  });

  it('selects with pointer and keyboard, clears optional values, and preserves persisted selection', async () => {
    vi.useFakeTimers();
    const change = vi.fn();
    const searchOwners = vi.fn().mockResolvedValue({ ok: true, data: [alex] });
    const { rerender } = render(<OwnerCombobox label="Risk owner" value={casey} onValueChange={change} searchOwners={searchOwners} />);
    expect(screen.getByText('Selected owner: Casey Custodian')).toBeInTheDocument();
    const input = screen.getByRole('combobox', { name: 'Risk owner' });

    fireEvent.change(input, { target: { value: 'Alex' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const option = screen.getByRole('option', { name: 'Alex Analyst' });
    expect(option).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', option.id);
    expect(option.className).toContain('bg-muted');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(change).toHaveBeenCalledWith(alex);

    rerender(<OwnerCombobox label="Risk owner" value={alex} onValueChange={change} searchOwners={searchOwners} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Risk owner' }));
    expect(change).toHaveBeenCalledWith(null);
  });

  it('prevents implicit submit, selects the first result, and dismisses on Tab', async () => {
    vi.useFakeTimers();
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const change = vi.fn();
    const searchOwners = vi.fn().mockResolvedValue({ ok: true, data: [alex, casey] });
    render(<form onSubmit={submit}><OwnerCombobox label="Risk owner" value={null} onValueChange={change} searchOwners={searchOwners} /><button type="submit">Save</button></form>);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });
    fireEvent.change(input, { target: { value: 'Al' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(submit).not.toHaveBeenCalled();
    expect(change).toHaveBeenCalledWith(alex);

    fireEvent.change(input, { target: { value: 'Al' } });
    expect(input).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  /* Phase 17 (D-55; 17-UI-SPEC §11): a person search needs two letters, so one letter sends nothing and says why. */
  it('sends nothing below two letters and says so, then searches once from two', async () => {
    vi.useFakeTimers();
    const searchOwners = vi.fn().mockResolvedValue({ ok: true, data: [alex] });
    render(<OwnerCombobox label="Risk owner" value={null} onValueChange={vi.fn()} searchOwners={searchOwners} />);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });

    fireEvent.change(input, { target: { value: 'a' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(searchOwners).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Type at least 2 letters of a name.');
    expect(screen.getByRole('status')).not.toHaveTextContent('No matching active owners.');

    fireEvent.change(input, { target: { value: ' a ' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(searchOwners).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'al' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});
    expect(searchOwners).toHaveBeenCalledTimes(1);
    expect(searchOwners).toHaveBeenCalledWith({ search: 'al' });
    expect(screen.getByRole('option', { name: 'Alex Analyst' })).toBeInTheDocument();

    // Back to one letter: the status line again, and no stale result to list or choose.
    fireEvent.change(input, { target: { value: 'a' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(searchOwners).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('option', { name: 'Alex Analyst' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Type at least 2 letters of a name.');
  });

  it('suppresses stale responses and exposes safe errors with retry', async () => {
    vi.useFakeTimers();
    let resolveFirst!: (value: { ok: true; data: readonly typeof alex[] }) => void;
    const searchOwners = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce({ ok: false, formError: 'The assessment service is unavailable. Please try again later.' })
      .mockResolvedValueOnce({ ok: true, data: [casey] });
    render(<OwnerCombobox label="Risk owner" value={null} onValueChange={vi.fn()} searchOwners={searchOwners} />);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });

    fireEvent.change(input, { target: { value: 'Alex' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    fireEvent.change(input, { target: { value: 'Casey' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => { resolveFirst({ ok: true, data: [alex] }); });

    expect(screen.queryByRole('option', { name: 'Alex Analyst' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry owner search' }));
    await act(async () => {});
    expect(screen.getByRole('option', { name: 'Casey Custodian' })).toBeInTheDocument();
  });
});

describe('RelationMultiSelect', () => {
  it('debounces a bounded search, selects with keyboard, retains selected summaries, and removes by named control', async () => {
    vi.useFakeTimers();
    const change = vi.fn();
    const searchRelations = vi.fn().mockResolvedValue({ ok: true, data: [{ documentId: 'system-2', name: 'Identity platform' }] });
    render(<RelationMultiSelect label="Information systems" value={[{ documentId: 'system-1', name: 'Customer portal' }]} onValueChange={change} searchRelations={searchRelations} />);
    const input = screen.getByRole('combobox', { name: 'Information systems' });
    expect(screen.getByText('Customer portal')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'identity' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(searchRelations).toHaveBeenCalledWith({ search: 'identity' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(change).toHaveBeenCalledWith([
      { documentId: 'system-1', name: 'Customer portal' },
      { documentId: 'system-2', name: 'Identity platform' },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Customer portal' }));
    expect(change).toHaveBeenLastCalledWith([]);
  });
});

/*
 * 10-23 walkthrough fix 8 (axe aria-dialog-name): both comboboxes keep focus in the input and reach their
 * options through aria-activedescendant, so each popup is a listbox (ARIA APG combobox, listbox popup), never
 * an unnamed dialog. The combobox controls the listbox while it is shown.
 */
describe('combobox popups (APG combobox with a listbox popup)', () => {
  it('OwnerCombobox opens a listbox popup it controls, with focus kept in the input and no dialog', async () => {
    vi.useFakeTimers();
    const searchOwners = vi.fn().mockResolvedValue({ ok: true, data: [alex] });
    render(<OwnerCombobox label="Control owner" value={null} onValueChange={vi.fn()} searchOwners={searchOwners} />);
    const input = screen.getByRole('combobox', { name: 'Control owner' });
    expect(input).toHaveAttribute('aria-haspopup', 'listbox');
    input.focus();

    fireEvent.change(input, { target: { value: 'Alex' } });
    expect(screen.getByRole('status')).toHaveTextContent('Searching owners…');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-controls');
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});

    const listbox = screen.getByRole('listbox', { name: 'Control owner results' });
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="popover-content"]')).not.toHaveAttribute('role');
  });

  /* UR-17 (17-UI-SPEC accessibility contract 2.5.8): below 768px the X-40 picker's input and options are 44px targets. */
  it('OwnerCombobox sizes its input and options as touch targets below 768px (UR-17)', async () => {
    vi.useFakeTimers();
    render(<OwnerCombobox label="Risk owner" value={null} onValueChange={vi.fn()} searchOwners={vi.fn().mockResolvedValue({ ok: true, data: [alex, casey] })} />);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });
    expect(input).toHaveClass('max-md:min-h-11');
    input.focus();
    fireEvent.change(input, { target: { value: 'Al' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});
    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) expect(option).toHaveClass('max-md:min-h-11');
    vi.useRealTimers();
  });

  it('OwnerCombobox announces a failed search with Retry owner search, without a dialog', async () => {
    vi.useFakeTimers();
    const searchOwners = vi.fn().mockResolvedValue({ ok: false, formError: 'The owner search is unavailable.' });
    render(<OwnerCombobox label="Risk owner" value={null} onValueChange={vi.fn()} searchOwners={searchOwners} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Risk owner' }), { target: { value: 'Alex' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});

    expect(screen.getByRole('alert')).toHaveTextContent('The owner search is unavailable.');
    expect(screen.getByRole('button', { name: 'Retry owner search' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('RelationMultiSelect opens a listbox popup it controls, with focus kept in the input and no dialog', async () => {
    vi.useFakeTimers();
    const searchRelations = vi.fn().mockResolvedValue({ ok: true, data: [{ documentId: 'system-2', name: 'Identity platform' }] });
    render(<RelationMultiSelect label="Information systems" value={[]} onValueChange={vi.fn()} searchRelations={searchRelations} />);
    const input = screen.getByRole('combobox', { name: 'Information systems' });
    expect(input).toHaveAttribute('aria-haspopup', 'listbox');
    input.focus();

    fireEvent.change(input, { target: { value: 'identity' } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-controls');
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});

    const listbox = screen.getByRole('listbox', { name: 'Information systems results' });
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="popover-content"]')).not.toHaveAttribute('role');
  });
});

/*
 * 17-UI-SPEC §11 (X-40; D-52, D-55): the person picker. It sends nothing below two letters (17-04), lists the people on
 * the request first, shows display names only, lists the request's assigned Security Analyst as not eligible, and says
 * when a page of 20 is full.
 */
describe('the person picker (X-40; 17-UI-SPEC §11)', () => {
  const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
  const suggested = { label: 'On this request', people: [{ ...jane, part: 'Requestor' }, { ...riley, part: 'Risk owner' }] };
  const notEligible = (person: { documentId: string }) => (person.documentId === 'bob-id' ? 'Assigned Security Analyst - can’t own a risk' : null);

  it('lists the people on the request first, before anything is typed, with their part', () => {
    render(<OwnerCombobox hint="Type at least 2 letters of a name. People on this request are listed first." label="Risk owner" notEligible={notEligible} onValueChange={vi.fn()} searchOwners={vi.fn()} selectedLabel="risk owner" suggested={suggested} value={null} />);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });
    expect(input).toHaveAccessibleDescription('Type at least 2 letters of a name. People on this request are listed first.');
    fireEvent.focus(input);
    const group = screen.getByRole('group', { name: 'On this request' });
    expect(group).toHaveTextContent('Jane Doe · Requestor');
    expect(group).toHaveTextContent('Riley Chen · Risk owner');
  });

  it('lists the assigned analyst as not eligible, aria-disabled with the caption, and choosing them does nothing', async () => {
    vi.useFakeTimers();
    const change = vi.fn();
    render(<OwnerCombobox label="Risk owner" notEligible={notEligible} onValueChange={change} searchOwners={vi.fn().mockResolvedValue({ ok: true, data: [bob, jane] })} suggested={suggested} value={null} />);
    const input = screen.getByRole('combobox', { name: 'Risk owner' });
    fireEvent.change(input, { target: { value: 'Do' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    const bobOption = screen.getByRole('option', { name: /^Bob Doe/ });
    expect(bobOption).toHaveAttribute('aria-disabled', 'true');
    expect(bobOption).toHaveTextContent('Assigned Security Analyst - can’t own a risk');
    // A suggested person the server also returns is listed once, in the suggested group.
    expect(screen.getAllByRole('option', { name: /^Jane Doe/ })).toHaveLength(1);
    fireEvent.click(bobOption);
    expect(change).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(change).not.toHaveBeenCalled();
  });

  it('says a full page of 20 is the first 20 and asks for more letters', async () => {
    vi.useFakeTimers();
    const people = Array.from({ length: 20 }, (_, index) => ({ documentId: `p${index}`, displayName: `Person ${index}` }));
    render(<OwnerCombobox label="Risk owner" onValueChange={vi.fn()} searchOwners={vi.fn().mockResolvedValue({ ok: true, data: people })} value={null} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Risk owner' }), { target: { value: 'Pe' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(screen.getByText('Showing the first 20 matches. Keep typing to narrow the list.')).toBeInTheDocument();
  });

  it('names the selected person with the field’s noun, and shows display names only', async () => {
    vi.useFakeTimers();
    render(<OwnerCombobox label="Risk owner" onValueChange={vi.fn()} searchOwners={vi.fn().mockResolvedValue({ ok: true, data: [riley] })} selectedLabel="risk owner" value={jane} />);
    expect(screen.getByText('Selected risk owner: Jane Doe')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Risk owner' }), { target: { value: 'Ri' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(screen.getByRole('option', { name: 'Riley Chen' })).toHaveTextContent(/^Riley Chen$/);
  });
});
