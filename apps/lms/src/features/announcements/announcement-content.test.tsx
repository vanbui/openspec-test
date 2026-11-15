import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { AnnouncementContent } from './announcement-content';
it('renders supplied body as escaped text and creates no executable markup or links', () => {
 const body = '<script>alert(1)</script><img src=x onerror=alert(1)> [unsafe](javascript:alert(1)) https://example.com mailto:tutor@example.com';
 const { container } = render(<AnnouncementContent><div role="region" aria-label="Announcement body">{body}</div></AnnouncementContent>);
 expect(screen.getByRole('region', { name: 'Announcement body' })).toHaveTextContent(body);
 expect(container.querySelector('script,img,a,iframe')).toBeNull();
});
