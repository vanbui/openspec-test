import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { keycloakTokenTransport } from './keycloak-token-client';

const url = 'http://localhost:8080/realms/idambox/protocol/openid-connect/token';
const init: RequestInit = {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: 'idambox-csrm',
    client_secret: 'sentinel-client-secret',
    refresh_token: 'sentinel-refresh-token',
  }),
  cache: 'no-store',
  signal: AbortSignal.timeout(5000),
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'debug').mockImplementation(() => {});
});

afterEach(() => {
  expect(console.error).not.toHaveBeenCalled();
  expect(console.warn).not.toHaveBeenCalled();
  expect(console.log).not.toHaveBeenCalled();
  expect(console.debug).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('keycloakTokenTransport', () => {
  it.each([
    ['success', 200, { access_token: 'new-access', expires_in: 300, refresh_token: 'new-refresh', id_token: 'new-id' }],
    ['no rotation', 200, { access_token: 'new-access', expires_in: 300 }],
    ['refusal', 400, { error: 'invalid_grant', error_description: 'sentinel-reason' }],
    ['malformed token set', 200, { access_token: 'new-access' }],
  ])('passes the request and %s response through without reading or logging the body', async (_name, status, body) => {
    const response = Response.json(body, { status });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);

    await expect(keycloakTokenTransport(url, init)).resolves.toBe(response);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(url, init);
    expect(fetchMock.mock.calls[0]?.[1]).toBe(init);
    expect(response.bodyUsed).toBe(false);
  });

  it('passes transport rejection through without logging its reason', async () => {
    const error = new Error('sentinel-network-reason');
    const fetchMock = vi.fn().mockRejectedValue(error);
    vi.stubGlobal('fetch', fetchMock);

    await expect(keycloakTokenTransport(url, init)).rejects.toBe(error);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(url, init);
  });
});
