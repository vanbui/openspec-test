import { vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ClassDetailView, ModulesView } from './class-detail-view';

const retry = async () => null;

describe('ModulesView resources (P10-01/02)', () => {
  it('renders Student-only items as labelled text with no link or Retry, and keeps links', () => {
    render(<ModulesView dashboardAllowed retry={retry} result={{ status: 'available', data: { stale: false, modules: [{ id: 'm', title: 'Week 1', description: 'd', type: 'Lesson', start: 's', end: 'e', resources: [
      { kind: 'link', type: 'preview', key: 'preview:t', title: 'Preview: Quiz', href: '/tests/t/preview' },
      { kind: 'note', type: 'material', key: 'material:a', title: 'Reading guide', note: 'Students open this from the class page.' },
      { kind: 'note', type: 'material', key: 'material:b', title: 'Reading guide', note: 'Students open this from the class page.' },
    ] }] } }} />);
    expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/tests/t/preview']);
    expect(screen.getAllByText('Reading guide')).toHaveLength(2);
    expect(screen.getAllByText('Students open this from the class page.')).toHaveLength(2);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('gives every item its type in text and hides empty module fields (P13-13)', () => {
    render(<ModulesView dashboardAllowed retry={retry} result={{ status: 'available', data: { stale: false, modules: [{ id: 'm', title: 'Week 2', description: 'd', type: '', start: '', end: '', resources: [
      { kind: 'link', type: 'recording', key: 'recording:r', title: 'Lesson recording', href: '/recordings/r' },
    ] }] } }} />);
    expect(screen.getByRole('list', { name: 'Week 2: items' }).textContent).toContain('Class recording');
    expect(document.body.textContent).not.toContain('Not provided');
    expect(screen.queryByText('Starts')).toBeNull();
  });
});


describe('module presentation and collection failure', () => {
  it('keeps the class summary and provides one retry for an unprovable collection', () => {
    render(<ClassDetailView dashboardAllowed retry={retry} model={{ summary: { title: 'Admitted class', subjectLevel: '', period: '', schedule: '' }, description: '   ', modules: { status: 'unavailable', reason: 'malformed' } }} />);
    expect(screen.getByRole('heading', { name: 'Admitted class' })).toBeVisible();
    expect(screen.getByText("We couldn't load your modules. Try again.")).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Retry modules' })).toHaveLength(1);
    expect(document.querySelector('.whitespace-pre-wrap')).toBeNull();
  });
  it('omits whitespace descriptions and shows date-only centre days with the original dateTime', () => {
    const view = render(<ModulesView dashboardAllowed retry={retry} result={{ status: 'available', data: { stale: false, modules: [{ id: 'm', title: 'Week 2', description: '  ', type: '', start: '2026-12-03T23:00:00Z', end: '2026-12-05', resources: [] }] } }} />);
    expect(view.container.querySelector('.whitespace-pre-wrap')).toBeNull();
    expect(screen.getByText('4 Dec 2026')).toHaveAttribute('dateTime', '2026-12-03T23:00:00Z');
    expect(screen.getByText('5 Dec 2026')).toHaveAttribute('dateTime', '2026-12-05');
  });
});
