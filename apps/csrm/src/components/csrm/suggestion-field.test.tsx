import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { SuggestionField } from './suggestion-field';

/*
 * Phase 20 (20-20; X-67; D-22; 20-UI-SPEC §11.2): a free-text field that, after one typed letter, offers up to eight
 * values in use under `In use`, alphabetically and without counts. It keeps whatever is typed; the values come from the
 * caller's suggest function (a Server Action), so the field never reads anything itself.
 */
function Harness({ onChoose, suggest, initial = '' }: { onChoose?: (value: string) => void; suggest: (input: { field: 'division' | 'businessUnit'; q: string }) => Promise<readonly string[]>; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <SuggestionField field="division" id="division" label="Division" onChange={setValue} {...(onChoose ? { onChoose } : {})} suggest={suggest} value={value} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('SuggestionField (X-67)', () => {
  it('asks once with the field and the text after one letter, and lists the values under In use without counts', async () => {
    const user = userEvent.setup();
    const suggest = vi.fn().mockResolvedValue(['Finance', 'Facilities']);
    render(<Harness suggest={suggest} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    await user.type(input, 'f');
    const list = await screen.findByRole('listbox', { name: 'In use' });
    expect(suggest).toHaveBeenCalledWith({ field: 'division', q: 'f' });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Finance', 'Facilities']);
    expect(list.textContent).not.toMatch(/\d/);
    expect(input).toHaveAttribute('aria-controls', list.id);
  });

  it('moves with the arrows and chooses with Enter, filling the field', async () => {
    const user = userEvent.setup();
    render(<Harness suggest={vi.fn().mockResolvedValue(['Facilities', 'Finance'])} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.type(input, 'f');
    await screen.findByRole('listbox', { name: 'In use' });
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Finance' }).id);
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('value')).toHaveTextContent('Finance');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('closes with Escape and keeps what was typed', async () => {
    const user = userEvent.setup();
    render(<Harness suggest={vi.fn().mockResolvedValue(['Finance'])} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.type(input, 'fi');
    await screen.findByRole('listbox', { name: 'In use' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input).toHaveValue('fi');
    expect(screen.getByTestId('value')).toHaveTextContent('fi');
  });

  it('shows no list on a refusal or no values, and keeps the text', async () => {
    const user = userEvent.setup();
    const suggest = vi.fn().mockResolvedValue([]);
    render(<Harness suggest={suggest} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'zz');
    await waitFor(() => expect(suggest).toHaveBeenCalled());
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByTestId('value')).toHaveTextContent('zz');
  });

  it('shows at most eight values', async () => {
    const user = userEvent.setup();
    render(<Harness suggest={vi.fn().mockResolvedValue(Array.from({ length: 10 }, (_, index) => `Unit ${index}`))} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'u');
    expect(within(await screen.findByRole('listbox', { name: 'In use' })).getAllByRole('option')).toHaveLength(8);
  });

  it('carries the suggestion hint and never fetches itself', () => {
    render(<Harness suggest={vi.fn().mockResolvedValue([])} />);
    expect(screen.getByText('Choose a value in use, or type a new one.')).toBeInTheDocument();
    const source = readFileSync(resolve(process.cwd(), 'src/components/csrm/suggestion-field.tsx'), 'utf8');
    expect(source).not.toMatch(/\bfetch\(/);
    expect(source).toContain('aria-autocomplete="list"');
  });
});

/* Phase 20 review WC-08: the debounce and last-request-wins rule, and no request once the field has closed. */
describe('SuggestionField requests (WC-08)', () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('asks once for quick typing, with the whole text', async () => {
    const user = userEvent.setup();
    const suggest = vi.fn().mockResolvedValue(['Finance']);
    render(<Harness suggest={suggest} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'fin');
    await screen.findByRole('listbox', { name: 'In use' });
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith({ field: 'division', q: 'fin' });
  });

  it('sends no request when focus leaves before the debounce ends', async () => {
    const user = userEvent.setup();
    const suggest = vi.fn().mockResolvedValue(['Finance']);
    render(<Harness suggest={suggest} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'f');
    await user.tab();
    await wait(300);
    expect(suggest).not.toHaveBeenCalled();
  });

  it('shows the newer answer when an older one arrives after it', async () => {
    const user = userEvent.setup();
    const answers: ((values: readonly string[]) => void)[] = [];
    const suggest = vi.fn(() => new Promise<readonly string[]>((resolve) => { answers.push(resolve); }));
    render(<Harness suggest={suggest} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.type(input, 'f');
    await waitFor(() => expect(suggest).toHaveBeenCalledTimes(1));
    await user.type(input, 'i');
    await waitFor(() => expect(suggest).toHaveBeenCalledTimes(2));
    answers[1]!(['Finance']);
    await screen.findByRole('option', { name: 'Finance' });
    answers[0]!(['Facilities']);
    await wait(20);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Finance']);
  });
});

/* Phase 20 review WC-03 (X-67): Escape closes the list, never the popover or sheet that holds the field. */
describe('SuggestionField inside a dismissable layer (WC-03)', () => {
  it('closes only its list on Escape, keeping the popover open and the text', async () => {
    const user = userEvent.setup();
    render(
      <Popover defaultOpen>
        <PopoverTrigger>More filters</PopoverTrigger>
        <PopoverContent>
          <Harness suggest={vi.fn().mockResolvedValue(['Finance'])} />
        </PopoverContent>
      </Popover>,
    );
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.type(input, 'fi');
    await screen.findByRole('listbox', { name: 'In use' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Division' })).toHaveValue('fi');
    // With the list closed, Escape is the layer's again.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Division' })).toBeNull();
  });
});

/* Phase 20 review WA-12: a chosen value is reported, so a filter row can apply it at once. */
describe('SuggestionField choice (WA-12)', () => {
  it('reports the value chosen with the pointer or with Enter', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    render(<Harness onChoose={onChoose} suggest={vi.fn().mockResolvedValue(['Facilities', 'Finance'])} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.type(input, 'f');
    await user.click(await screen.findByRole('option', { name: 'Finance' }));
    expect(onChoose).toHaveBeenLastCalledWith('Finance');
    await user.clear(input);
    await user.type(input, 'f');
    await screen.findByRole('listbox', { name: 'In use' });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChoose).toHaveBeenLastCalledWith('Facilities');
    expect(onChoose).toHaveBeenCalledTimes(2);
  });
});

/*
 * Phase 22 (22-30; D-19; 22-UI-SPEC §7.4; rulings 26 and 33): with the Admin's lists, the field opens on the list's
 * entries, active then retired, and typing adds the recorded values not on the list. The filter keeps one value.
 */
describe('SuggestionField with the Admin’s lists (22-30)', () => {
  const divisions = [
    { label: 'Technology', isActive: true, businessUnits: [{ label: 'Platforms', isActive: true }, { label: 'Mainframe', isActive: false }] },
    { label: 'Finance', isActive: true, businessUnits: [{ label: 'Payroll', isActive: true }] },
    { label: 'Legacy', isActive: false, businessUnits: [] },
  ];

  function ListsHarness({ division, field = 'division', initial = '', load, onChoose, suggest }: {
    division?: string;
    field?: 'division' | 'businessUnit';
    initial?: string;
    load: () => Promise<typeof divisions | null>;
    onChoose?: (value: string) => void;
    suggest: (input: { field: 'division' | 'businessUnit'; q: string }) => Promise<readonly string[]>;
  }) {
    const [value, setValue] = useState(initial);
    const label = field === 'division' ? 'Division' : 'Business unit';
    return (
      <>
        <SuggestionField field={field} id={field} label={label} lists={{ load, division }} onChange={setValue} {...(onChoose ? { onChoose } : {})} suggest={suggest} value={value} />
        <output data-testid="value">{value}</output>
      </>
    );
  }

  it('opens empty on the active entries, then the retired ones, loading the lists once', async () => {
    const user = userEvent.setup();
    const load = vi.fn().mockResolvedValue(divisions);
    const suggest = vi.fn().mockResolvedValue([]);
    render(<ListsHarness load={load} suggest={suggest} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.click(input);
    const list = await screen.findByRole('listbox', { name: 'Division' });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Technology', 'Finance', 'Legacy (retired)']);
    expect(screen.queryByText('Not on the list')).toBeNull();
    expect(suggest).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await user.click(input);
    await screen.findByRole('listbox', { name: 'Division' });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('narrows on typing and adds the recorded values not on the list, then commits one value', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    const suggest = vi.fn().mockResolvedValue(['Technology', 'Old Ops']);
    render(<ListsHarness load={vi.fn().mockResolvedValue(divisions)} onChoose={onChoose} suggest={suggest} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.click(input);
    await screen.findByRole('listbox', { name: 'Division' });
    await user.type(input, 'o');
    const group = await screen.findByRole('group', { name: 'Not on the list' });
    expect(suggest).toHaveBeenCalledWith({ field: 'division', q: 'o' });
    expect(within(group).getAllByRole('option').map((option) => option.textContent)).toEqual(['Old Ops']);
    const list = screen.getByRole('listbox', { name: 'Division' });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Technology', 'Old Ops']);
    await user.click(within(group).getByRole('option', { name: 'Old Ops' }));
    expect(onChoose).toHaveBeenLastCalledWith('Old Ops');
    expect(screen.getByTestId('value')).toHaveTextContent('Old Ops');
    expect(screen.queryByRole('listbox', { name: 'Division' })).toBeNull();
  });

  it('commits a retired entry by its own name, with the arrows and Enter', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    render(<ListsHarness load={vi.fn().mockResolvedValue(divisions)} onChoose={onChoose} suggest={vi.fn().mockResolvedValue([])} />);
    await user.click(screen.getByRole('textbox', { name: 'Division' }));
    await screen.findByRole('listbox', { name: 'Division' });
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
    expect(onChoose).toHaveBeenLastCalledWith('Legacy');
  });

  it('shows a committed value from the address that no entry names under Not on the list', async () => {
    const user = userEvent.setup();
    render(<ListsHarness initial="Old Ops" load={vi.fn().mockResolvedValue(divisions)} suggest={vi.fn().mockResolvedValue([])} />);
    await user.click(screen.getByRole('textbox', { name: 'Division' }));
    const group = await screen.findByRole('group', { name: 'Not on the list' });
    expect(within(group).getAllByRole('option').map((option) => option.textContent)).toEqual(['Old Ops']);
  });

  it('lists the chosen division’s units, else every division’s units under its label', async () => {
    const user = userEvent.setup();
    const view = render(<ListsHarness division="Technology" field="businessUnit" load={vi.fn().mockResolvedValue(divisions)} suggest={vi.fn().mockResolvedValue([])} />);
    await user.click(screen.getByRole('textbox', { name: 'Business unit' }));
    const chosen = await screen.findByRole('listbox', { name: 'Business unit' });
    expect(within(chosen).getAllByRole('option').map((option) => option.textContent)).toEqual(['Platforms', 'Mainframe (retired)']);
    view.unmount();

    render(<ListsHarness field="businessUnit" load={vi.fn().mockResolvedValue(divisions)} suggest={vi.fn().mockResolvedValue([])} />);
    await user.click(screen.getByRole('textbox', { name: 'Business unit' }));
    await screen.findByRole('listbox', { name: 'Business unit' });
    expect(within(screen.getByRole('group', { name: 'Technology' })).getAllByRole('option').map((option) => option.textContent)).toEqual(['Platforms', 'Mainframe (retired)']);
    expect(within(screen.getByRole('group', { name: 'Finance' })).getAllByRole('option').map((option) => option.textContent)).toEqual(['Payroll']);
  });

  it('behaves as before when the lists cannot be read', async () => {
    const user = userEvent.setup();
    render(<ListsHarness load={vi.fn().mockResolvedValue(null)} suggest={vi.fn().mockResolvedValue(['Finance'])} />);
    const input = screen.getByRole('textbox', { name: 'Division' });
    await user.click(input);
    await user.type(input, 'f');
    const list = await screen.findByRole('listbox', { name: 'In use' });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Finance']);
  });
});
