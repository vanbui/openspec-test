import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/theme/build-theme', () => ({ compiledTheme: () => 'edbright' }));
import { render, screen } from '@testing-library/react';
import { PublicFrame } from './public-frame';

describe('PublicFrame (UIX-08)', () => {
  it('owns one skip link, the lockup with the product name and one main target', () => {
    const { container } = render(<PublicFrame width="reading"><h1>Online test</h1></PublicFrame>);
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip.getAttribute('href')).toBe('#main-content');
    expect(container.querySelector('a')).toBe(skip);
    expect(container.querySelectorAll('main')).toHaveLength(1);
    const main = screen.getByRole('main');
    expect(main.id).toBe('main-content');
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(main.getAttribute('data-width')).toBe('reading');
    expect(screen.getByRole('banner').textContent).toMatch(/IdamBox LMS/);
  });
  it('defaults to the compact width', () => {
    render(<PublicFrame><p>x</p></PublicFrame>);
    expect(screen.getByRole('main').getAttribute('data-width')).toBe('compact');
  });
});
