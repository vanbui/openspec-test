import 'server-only';
import { isIP } from 'node:net';
import { headers } from 'next/headers';

const forwardedHeaders = ['x-forwarded-for', 'forwarded', 'x-real-ip'] as const;

/**
 * The single client address of the incoming request, from a one-hop X-Forwarded-For.
 * Next sets the header from the socket when it is absent, and a deployment edge replaces it,
 * so a chain, zone id or anything that is not an IP address forwards nothing. Never logged.
 */
export function clientAddressFrom(source: Headers): string | undefined {
  const value = source.get('x-forwarded-for')?.trim();
  if (!value || value.includes(',') || value.includes('%')) return undefined;
  return isIP(value) === 0 ? undefined : value;
}

export async function requestClientAddress(): Promise<string | undefined> {
  return clientAddressFrom(await headers());
}

/** Removes every forwarded-address header, then sets one re-validated client address (a trust boundary). */
export function forwardClientAddress(target: Headers, clientAddress: string | undefined): void {
  for (const name of forwardedHeaders) target.delete(name);
  const address = clientAddress === undefined ? undefined : clientAddressFrom(new Headers({ 'x-forwarded-for': clientAddress }));
  if (address) target.set('x-forwarded-for', address);
}
