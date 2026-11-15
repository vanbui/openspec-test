import 'server-only';
import { cache } from 'react';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { membershipSchema, type MembershipResult } from './membership-schema';

/** Create once per server request. The closure shares one read only inside that request. */
export function createMembershipService(options: LmsServerClientOptions): () => Promise<MembershipResult> {
  let pending: Promise<MembershipResult> | undefined;
  const read = async (): Promise<MembershipResult> => {
    try {
      const client = createLmsServerClient(options);
      const { data, response } = await client.GET('/v1/lms/me/membership');
      // An expired session ends the session; only a refusal means the read is not granted.
      if (response.status === 401) return { status: 'expired' };
      if (response.status === 403) return { status: 'refused' };
      if (response.status !== 200) return { status: 'unavailable' };
      const parsed = membershipSchema.safeParse(data);
      return parsed.success
        ? { status: 'available', hasStudentEnrolment: parsed.data.data.hasStudentEnrolment }
        : { status: 'unavailable' };
    } catch {
      return { status: 'unavailable' };
    }
  };
  return () => pending ??= read();
}

/** React cache is scoped to the current server render; no result or credentials cross requests. */
export const getMembership = cache(async (): Promise<MembershipResult> =>
  createMembershipService({ baseUrl: process.env.LMS_API_BASE_URL })());
