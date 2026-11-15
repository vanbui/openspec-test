import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy } from './csp';
describe('private document CSP', () => {
  it.each([false, true])('permits only self-hosted workers (development %s)', development => {
    const policy = buildContentSecurityPolicy({ nonce: 'testNonce', development, https: true });
    const directives = policy.split('; ');
    for (const required of ["worker-src 'self'", "object-src 'none'", "connect-src 'self'", "img-src 'self' data: blob:", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"]) expect(directives).toContain(required);
    expect(policy).toContain("'nonce-testNonce'");
    expect(directives).toContain("media-src https://vimeocdn.com https://*.vimeocdn.com https://player.vimeo.com/progressive_redirect/playback/");
    // The only wildcard is the provider CDN's subdomains, matching the hosts the backend admits; no bare or scheme-wide wildcard.
    expect(policy.split('; ').filter(directive => directive.includes('*'))).toEqual(["media-src https://vimeocdn.com https://*.vimeocdn.com https://player.vimeo.com/progressive_redirect/playback/"]);
    expect(policy).not.toMatch(/(?:^|[ ;])(?:\*|https?:\/\/\*|https?:)(?:[ ;]|$)/);
    expect(policy).not.toMatch(/worker-src[^;]*blob:|connect-src[^;]*blob:/);
  });
});
