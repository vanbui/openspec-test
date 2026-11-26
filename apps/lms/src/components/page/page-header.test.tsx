import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from './page-header';
import { DescriptionList } from './description-list';

describe('PageHeader (UIX-04)', () => {
  it('renders one h1 with the page title class, the lead, the actions and a back link', () => {
    const { container } = render(<PageHeader title="Marking" lead="Submissions waiting for you." back={{ href: '/dashboard', label: 'Dashboard' }} actions={<button type="button">Refresh</button>} />);
    const headings = container.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].className).toBe('lms-page-title');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Marking');
    expect(screen.getByText('Submissions waiting for you.').className).toBe('lms-lead');
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });
  it('prefers a breadcrumb over the back link', () => {
    render(<PageHeader title="Class" breadcrumb={<nav aria-label="Breadcrumb">crumbs</nav>} back={{ href: '/classes', label: 'Classes' }} />);
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Classes' })).toBeNull();
  });
});

describe('DescriptionList (UIX-05)', () => {
  it('hides empty and unavailable values and uses one label style', () => {
    const { container } = render(<DescriptionList items={[{ term: 'Class', value: 'Year 7 English' }, { term: 'Tutor', value: 'Unavailable' }, { term: 'Due', value: '' }, { term: 'Room', value: null }]} />);
    expect(container.querySelectorAll('dt')).toHaveLength(1);
    expect(container.querySelector('dt')!.className).toBe('lms-metadata');
    expect(container.textContent).not.toMatch(/unavailable/i);
  });
  it('renders nothing when every value is empty', () => {
    const { container } = render(<DescriptionList items={[{ term: 'Tutor', value: undefined }]} />);
    expect(container.innerHTML).toBe('');
  });
});
