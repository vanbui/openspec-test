import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { REFRESH_TOKEN_ERROR, usableAccessToken } from './session-token';

describe('usableAccessToken', () => {
  afterEach(() => vi.useRealTimers());

  it('gives the token until the second it expires', () => {
    const token = { accessToken: 'fixture-access', accessTokenExpiresAt: 200 };
    expect(usableAccessToken(token, 199.9)).toBe('fixture-access');
    expect(usableAccessToken(token, 200)).toBeNull();
    expect(usableAccessToken(token, 201)).toBeNull();
  });

  it('uses the clock when no time is given', () => {
    vi.useFakeTimers({ now: 100_000 });
    const token = { accessToken: 'fixture-access', accessTokenExpiresAt: 101 };
    expect(usableAccessToken(token)).toBe('fixture-access');
    vi.setSystemTime(101_000);
    expect(usableAccessToken(token)).toBeNull();
  });

  it('gives nothing after a failed refresh, even with a token that has time left', () => {
    expect(usableAccessToken({ accessToken: 'fixture-access', accessTokenExpiresAt: 200, error: REFRESH_TOKEN_ERROR }, 100)).toBeNull();
  });

  it('gives nothing without a session, a token or a numeric expiry', () => {
    expect(usableAccessToken(null, 100)).toBeNull();
    expect(usableAccessToken({ accessTokenExpiresAt: 200 }, 100)).toBeNull();
    expect(usableAccessToken({ accessToken: 'fixture-access' }, 100)).toBeNull();
    expect(usableAccessToken({ accessToken: 'fixture-access', accessTokenExpiresAt: '200' }, 100)).toBeNull();
  });
});
