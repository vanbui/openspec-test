import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { actionReloadPath, currentSession } from '@/lib/auth/session-adapter';
import { accessSchema, type AccessResult } from './access-schema';
import { getMembership } from './membership-service';
import { navigationFor } from './route-registry';

/** One closure per request; neither credentials nor results live in module state. */
export function createAccessService(options: LmsServerClientOptions): () => Promise<AccessResult> {
  let pending: Promise<AccessResult> | undefined;
  async function read(): Promise<AccessResult> {
    try {
      const { data, response } = await createLmsServerClient(options).GET('/v1/me/access', { params: { query: { application: 'lms' } } });
      if (response.status === 401) return { status: 'expired' };
      if (response.status === 403) return { status: 'refused' };
      if (response.status === 429) {
        const value = response.headers.get('Retry-After');
        const seconds = value !== null && /^\d+$/.test(value) ? Number(value) : NaN;
        const retryAt = Date.now() + seconds * 1000;
        return { status: 'rate-limited', ...(Number.isSafeInteger(seconds) && seconds >= 0 && Number.isFinite(new Date(retryAt).getTime()) ? { retryAt } : {}) };
      }
      if (response.status !== 200) return { status: 'unavailable' };
      const parsed = accessSchema.safeParse(data);
      return parsed.success ? { status: 'available', access: parsed.data.data } : { status: 'unavailable' };
    } catch {
      return { status: 'unavailable' };
    }
  }
  return () => pending ??= read();
}

export const getAccess = cache(async () => createAccessService({ baseUrl: process.env.LMS_API_BASE_URL })());

export const MEMBERSHIP_OPERATION = 'GET:/api/v1/lms/me/membership';

/**
 * A server action skips the proxy's token refresh, so an expired access token with a live refresh token reloads
 * the page through the proxy instead of ending the session. Every other case ends the session.
 */
async function endedOrReloaded(): Promise<never> {
  const reload = await actionReloadPath();
  redirect(reload ?? '/sign-in?reason=session-ended');
}

/** Resolve before the layout includes children. React cache lasts one server render. */
export const getShellAccess = cache(async () => {
  const session = await currentSession();
  if (!session) return endedOrReloaded();
  const result = await getAccess();
  if (result.status === 'expired') return endedOrReloaded();
  if (result.status !== 'available') return result;
  // The membership read is granted separately (through Profile); without its operation it is not applicable.
  const membership = result.access.operations.includes(MEMBERSHIP_OPERATION) ? await getMembership() : { status: 'refused' as const };
  if (membership.status === 'expired') return endedOrReloaded();
  return { status: 'available' as const, session, access: result.access, navigation: navigationFor(result.access, membership), membership };
});
