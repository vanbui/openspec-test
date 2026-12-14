import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { AnnouncementBody, AnnouncementContent } from './announcement-content';
it('renders supplied body as escaped text; only safe http(s) links become links (R10)', () => {
  const body = '<script>alert(1)</script><img src=x onerror=alert(1)> [unsafe](javascript:alert(1)) https://example.com mailto:tutor@example.com [timetable](https://example.com/term).';
  const { container } = render(<AnnouncementContent><AnnouncementBody body={body} /></AnnouncementContent>);
  expect(screen.getByRole('region', { name: 'Announcement body' })).toHaveTextContent('<script>alert(1)</script><img src=x onerror=alert(1)> [unsafe](javascript:alert(1)) https://example.com mailto:tutor@example.com timetable.');
  expect(container.querySelector('script,img,iframe')).toBeNull();
  const links = screen.getAllByRole('link');
  expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([['https://example.com', 'https://example.com/'], ['timetable', 'https://example.com/term']]);
  // Same-tab by default: no new-tab target, so no new-tab notice is owed.
  for (const link of links) expect(link).not.toHaveAttribute('target');
});
it('keeps line breaks in the body', () => {
  render(<AnnouncementBody body={'First line\nSecond line'} />);
  expect(screen.getByRole('region', { name: 'Announcement body' }).textContent).toBe('First line\nSecond line');
});
