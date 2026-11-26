import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ColumnFilterPopover } from './column-filter-popover';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

/*
 * 18-REVIEW WG-13 (§5.1; 18-14 decision 13: one filter per column, `Is empty` replaces it): the fields on screen are always
 * the filter applied. Unchecking `Is empty` applies again what the fields still hold, and the checklist holds at most the
 * 50 values a filter carries, so a 51st check never shows as checked without filtering.
 */
describe('the filter popover applies what it shows (WG-13)', () => {
  it('unchecking Is empty applies the Contains text the field still holds', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const popover = (filter: Parameters<typeof ColumnFilterPopover>[0]['filter']) => (
      <ColumnFilterPopover at={null} columnKey="riskStatement" filter={filter} header="Risk statement" kind="contains" onChange={onChange} onClose={vi.fn()} options={[]} />
    );
    const { rerender } = render(popover(null));
    await user.type(screen.getByRole('textbox', { name: 'Contains' }), 'vendor');
    await user.click(screen.getByRole('checkbox', { name: 'Is empty' }));
    expect(onChange).toHaveBeenLastCalledWith({ key: 'riskStatement', kind: 'isEmpty' });
    // The parent applies the filter and hands it back, as the table does.
    rerender(popover({ key: 'riskStatement', kind: 'isEmpty' }));
    expect(screen.getByRole('checkbox', { name: 'Is empty' })).toBeChecked();
    onChange.mockClear();
    await user.click(screen.getByRole('checkbox', { name: 'Is empty' }));
    expect(onChange).toHaveBeenLastCalledWith({ key: 'riskStatement', kind: 'contains', value: 'vendor' });
  });

  it('holds at most 50 checks, as the filter carries', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const options = Array.from({ length: 51 }, (_, index) => ({ value: `Value ${index + 1}`, label: `Value ${index + 1}` }));
    render(<ColumnFilterPopover at={null} columnKey="riskCategory" filter={null} header="Risk category" kind="oneOf" onChange={onChange} onClose={vi.fn()} options={options} />);
    for (const option of options) await user.click(screen.getByRole('checkbox', { name: option.label }));
    expect(screen.getByRole('checkbox', { name: 'Value 51' })).not.toBeChecked();
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(50);
    expect(onChange.mock.lastCall![0].value).toHaveLength(50);
  });
});
