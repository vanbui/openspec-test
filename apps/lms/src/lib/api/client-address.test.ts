// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
import { clientAddressFrom, forwardClientAddress } from './client-address';

const from = (value: string) => clientAddressFrom(new Headers({ 'x-forwarded-for': value }));

describe('client address', () => {
  it('accepts exactly one IPv4 or IPv6 hop', () => {
    expect(from('203.0.113.7')).toBe('203.0.113.7');
    expect(from(' 203.0.113.7 ')).toBe('203.0.113.7');
    expect(from('2001:db8::1')).toBe('2001:db8::1');
    expect(from('::ffff:127.0.0.1')).toBe('::ffff:127.0.0.1');
  });
  it.each(['198.51.100.1, 203.0.113.3', '', '   ', 'fe80::1%eth0', 'lms.example.test', 'garbage', '203.0.113.7:443'])('forwards nothing for %j', value => {
    expect(from(value)).toBeUndefined();
  });
  it('forwards nothing without the header', () => expect(clientAddressFrom(new Headers())).toBeUndefined());
  it('replaces every incoming forwarded header with one re-validated value', () => {
    const target = new Headers({ 'x-forwarded-for': '198.51.100.1', forwarded: 'for=198.51.100.2', 'x-real-ip': '198.51.100.3' });
    forwardClientAddress(target, '203.0.113.7');
    expect([...target.keys()].filter(name => /forward|real-ip/.test(name))).toEqual(['x-forwarded-for']);
    expect(target.get('x-forwarded-for')).toBe('203.0.113.7');
    const refused = new Headers({ 'x-forwarded-for': '198.51.100.1' });
    forwardClientAddress(refused, '198.51.100.1, 203.0.113.3');
    expect(refused.has('x-forwarded-for')).toBe(false);
    const none = new Headers({ 'x-real-ip': '198.51.100.3' });
    forwardClientAddress(none, undefined);
    expect([...none.keys()]).toEqual([]);
  });
});
