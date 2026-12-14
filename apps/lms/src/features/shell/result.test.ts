import { createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/components/shell/account-menu', () => ({ SignOutControl: () => null }));
import { StatePanel } from './state-panel';
import { formatRetryTime, parseRetryAfter, responseFailure, suppliedText } from './result';

describe('safe section results', () => {
  const now = Date.UTC(2026, 10, 11, 0, 0);
  it.each([null, '', '-1', '1.5', 'Infinity', '1e3', 'private error', 'Wed, 31 Feb 2027 00:00:00 GMT', '9007199254740992', '9999999999999999999999999999999999999'])('rejects invalid Retry-After %s', value => {
    expect(parseRetryAfter(value, now)).toBeUndefined();
  });
  it('accepts bounded seconds and HTTP dates, treating past dates as already permitted', () => {
    expect(parseRetryAfter('60', now)).toBe(now + 60000);
    expect(parseRetryAfter('0', now)).toBe(now);
    expect(parseRetryAfter('Wed, 11 Nov 2026 00:01:00 GMT', now)).toBe(now + 60000);
    expect(parseRetryAfter('Tue, 10 Nov 2026 00:00:00 GMT', now)).toBe(now);
    expect(formatRetryTime(now)).toBe('11 Nov 2026, 11:00 am');
  });
  it.each([[401, 'expired'], [403, 'refused'], [404, 'not-found'], [429, 'rate-limited'], [503, 'unavailable'], [204, 'unavailable']])('preserves %s as %s with no response body', (status, expected) => {
    expect(responseFailure(new Response(null, { status }), now)?.status).toBe(expected);
  });
  it('retains safe Retry-After only and accepts exactly HTTP 200', () => {
    expect(responseFailure(new Response(null, { status: 200 }), now)).toBeUndefined();
    expect(responseFailure(new Response('private body', { status: 429, headers: { 'Retry-After': '60' } }), now)).toEqual({ status: 'rate-limited', retryAt: now + 60000 });
    expect(responseFailure(new Response(null, { status: 429 }), now)).toEqual({ status: 'rate-limited' });
  });
  it('distinguishes missing optional values from supplied zero and preserves text as text', () => {
    for (const value of [undefined, null, '', ' ']) expect(suppliedText(value)).toBe('Not provided');
    expect(suppliedText(0)).toBe('0');
    expect(suppliedText('<script>escaped by rendering</script>')).toBe('<script>escaped by rendering</script>');
  });
});

describe('manual section recovery', () => {
  it('waits until permitted without issuing any automatic request, then replaces only the failed section', async () => {
    vi.useFakeTimers();
    try {
      const now = Date.UTC(2026, 10, 11);
      vi.setSystemTime(now);
      const retry = vi.fn(async () => createElement('p', null, 'Recovered section'));
      render(createElement(StatePanel, { message: 'We couldn’t load your classes. Please try again.', retryLabel: 'Retry classes', retry, rateLimited: true, retryAt: now + 2000 }));
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Try again after');
      await act(async () => { vi.advanceTimersByTime(2000); });
      expect(retry).not.toHaveBeenCalled();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry page' })); });
      expect(retry).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Recovered section')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
  it('keeps safe recovery available after a retry transport failure without exposing the exception', async () => {
    const retry = vi.fn(async () => { throw Error('private transport detail'); });
    render(createElement(StatePanel, { message: 'We couldn’t load your learner details. Please try again.', retryLabel: 'Retry learner details', retry }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry learner details' })); });
    expect(screen.getByRole('button', { name: 'Retry learner details' })).toBeEnabled();
    expect(screen.queryByText('private transport detail')).not.toBeInTheDocument();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
