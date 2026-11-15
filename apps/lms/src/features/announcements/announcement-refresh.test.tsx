import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AnnouncementRefresh } from './announcement-refresh';
afterEach(() => vi.useRealTimers());
it('uses explicit GET submission and disables retry until the supplied interval passes', async () => {
 vi.useFakeTimers(); const { container } = render(<AnnouncementRefresh classId={'a'.repeat(24)} label="Retry announcement" retryAt={Date.now() + 2000} />);
 const button = screen.getByRole('button', { name: 'Retry announcement' }); expect(button).toHaveAttribute('type', 'submit'); expect(button).toBeDisabled();
 expect(container.querySelector('form')).toHaveAttribute('method', 'get');
 await act(async () => vi.advanceTimersByTime(2000)); expect(button).toBeEnabled();
});
