import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { WorkList } from './work-list';
import { ScrollableTable } from './scrollable-table';
import { Badge } from '@/components/ui/badge';

describe('WorkList (UIX-11)', () => {
  it('renders one link per item with the type in text, the class, the due date and status Badges', () => {
    render(<WorkList label="Homework" items={[
      { key: 'a', kind: 'homework', title: 'Persuasive essay', href: '/homework/a', actionLabel: 'Open homework', context: 'Year 7 English', due: 'Due 3 Dec 2026', statuses: [{ label: 'Not started' }, { label: 'Overdue', tone: 'warning' }] },
    ]} />);
    const list = screen.getByRole('list', { name: 'Homework' });
    const item = within(list).getByRole('listitem');
    expect(within(item).getAllByRole('link')).toHaveLength(1);
    expect(within(item).getByRole('link', { name: 'Open homework: Persuasive essay' }).getAttribute('href')).toBe('/homework/a');
    expect(within(item).getByRole('heading', { level: 2 }).textContent).toBe('Persuasive essay');
    expect(item.textContent).toContain('Writing homework · Year 7 English');
    expect(item.textContent).toContain('Due 3 Dec 2026');
    expect(within(item).getByText('Overdue').getAttribute('data-tone')).toBe('warning');
  });

  it('hides empty fields and renders a non-link item with its note', () => {
    render(<WorkList items={[{ key: 'b', kind: 'material', title: 'Reading pack', context: '  ', due: undefined, statuses: [], meta: ['', undefined], note: 'Available to Students.' }]} headingLevel={3} />);
    const item = screen.getByRole('listitem');
    expect(within(item).queryByRole('link')).toBeNull();
    expect(within(item).getByRole('heading', { level: 3 }).textContent).toBe('Reading pack');
    expect(item.textContent).toBe('Reading packMaterialAvailable to Students.');
    expect(item.querySelector('[data-slot="badge"]')).toBeNull();
  });
});

describe('Badge and ScrollableTable (P13-09)', () => {
  it('always carries its text and a tone', () => {
    render(<Badge tone="success">Feedback ready</Badge>);
    const badge = screen.getByText('Feedback ready');
    expect(badge.getAttribute('data-tone')).toBe('success');
  });
  it('wraps the table in a named, focusable region', () => {
    render(<ScrollableTable label="Submissions awaiting publish"><table><tbody><tr><td>x</td></tr></tbody></table></ScrollableTable>);
    const region = screen.getByRole('region', { name: 'Submissions awaiting publish' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.className).toContain('overflow-x-auto');
  });
});
