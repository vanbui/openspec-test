
import { centreDateText } from '@/lib/format';
export type Failure =
  | { status: 'expired' }
  | { status: 'refused' }
  | { status: 'not-found' }
  | { status: 'rate-limited'; retryAt?: number }
  | { status: 'unavailable'; reason: 'malformed' | 'service' | 'network' };

export type Result<T> = { status: 'available'; data: T } | Failure;

/** Retry-After is a delay in seconds or an HTTP date, never arbitrary display text. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (value === null) return undefined;
  const trimmed = value.trim();
  const seconds = /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
  const at = seconds !== undefined
    ? Number.isSafeInteger(seconds) ? now + seconds * 1000 : NaN
    : /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(trimmed) ? Date.parse(trimmed) : NaN;
  if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) return undefined;
  if (seconds === undefined && new Date(at).toUTCString() !== trimmed) return undefined;
  return Math.max(now, at);
}

export function responseFailure(response: Response, now = Date.now()): Failure | undefined {
  switch (response.status) {
    case 200: return undefined;
    case 401: return { status: 'expired' };
    case 403: return { status: 'refused' };
    case 404: return { status: 'not-found' };
    case 429: {
      const retryAt = parseRetryAfter(response.headers.get('Retry-After'), now);
      return { status: 'rate-limited', ...(retryAt !== undefined ? { retryAt } : {}) };
    }
    default: return { status: 'unavailable', reason: 'service' };
  }
}

/**
 * P10-07: Retry only what repeating the same request can fix: network and service outages and rate limits.
 * Missing or malformed input, refusals, missing records and ended sessions need a different next step.
 */
export function canRetryFailure(failure: Failure): boolean {
  return failure.status === 'rate-limited' || (failure.status === 'unavailable' && failure.reason !== 'malformed');
}

/** Shared optional-field copy; zero is supplied data. */
export function suppliedText(value: string | number | null | undefined): string {
  return typeof value === 'number' ? String(value) : value?.trim() || 'Not provided';
}

export function formatRetryTime(at: number): string {
  return Number.isFinite(new Date(at).getTime()) ? centreDateText(new Date(at).toISOString()) ?? '' : '';
}
