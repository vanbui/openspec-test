import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Breadcrumb } from './breadcrumb';

it('defaults to My Classes and marks the current page', () => {
  render(<Breadcrumb current="Class A" />);
  const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
  expect(within(nav).getByRole('link', { name: 'My Classes' })).toHaveAttribute('href', '/classes');
  expect(within(nav).getByText('Class A')).toHaveAttribute('aria-current', 'page');
  expect(within(nav).getAllByRole('link')).toHaveLength(1);
});

it('renders a custom trail in order', () => {
  render(<Breadcrumb current="Result" trail={[{ href: '/tests', label: 'Online tests' }, { href: '/tests/t1', label: 'Quiz' }]} />);
  expect(screen.getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')])).toEqual([['Online tests', '/tests'], ['Quiz', '/tests/t1']]);
  expect(screen.getByText('Result')).toHaveAttribute('aria-current', 'page');
});

it('uses plain anchors for a full navigation', () => {
  const { container } = render(<Breadcrumb current="Essay" trail={[{ href: '/marking', label: 'Marking' }]} fullNavigation />);
  const anchor = container.querySelector('a');
  expect(anchor).toHaveAttribute('href', '/marking');
  expect(anchor?.textContent).toBe('Marking');
});
