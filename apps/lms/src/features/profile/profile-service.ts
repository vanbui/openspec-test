import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import type { LmsSession } from '@/lib/auth/session-adapter';
import { responseFailure, suppliedText, type Result } from '@/features/shell/result';
import { profileResponseSchema } from './profile-schema';
import type { EffectiveAccess } from '@/features/access/access-schema';
import type { MembershipResult } from '@/features/access/membership-schema';
import { isTutorWithoutEnrolment } from '@/features/access/route-registry';

/**
 * P10-04: a Tutor without Student enrolment sees their account only, with no learner read or learner wording.
 * Everyone else keeps the learner section, including a Student whose learner profile is not linked yet.
 */
export function showsLearnerDetails(access: EffectiveAccess, membership: MembershipResult): boolean {
  return !isTutorWithoutEnrolment(access, membership);
}

export type ProfileField = { label: string; value: string };
export type ProfileResult = Result<ProfileField[]> | { status: 'absent' };
const genderLabels = { MALE: 'Male', FEMALE: 'Female', NON_BINARY: 'Non-binary', PREFER_NOT_TO_SAY: 'Prefer not to say' } as const;

export function profileIdentity(session: LmsSession, displayName: string): ProfileField[] {
  return [
    { label: 'Signed in as', value: suppliedText(session.displayName) },
    { label: 'Email', value: suppliedText(session.email) },
    { label: 'Display name', value: suppliedText(displayName) },
  ];
}

export function createProfileService(options: LmsServerClientOptions): () => Promise<ProfileResult> {
  let pending: Promise<ProfileResult> | undefined;
  const read = async (): Promise<ProfileResult> => {
    try {
      const { data, response } = await createLmsServerClient(options).GET('/v1/lms/me/profile');
      // This self-only operation documents missing learner profiles as 404, not null/{}.
      if (response.status === 404) return { status: 'absent' };
      const failure = responseFailure(response);
      if (failure) return failure;
      const parsed = profileResponseSchema.safeParse(data);
      if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
      const row = parsed.data.data;
      const birthDate = row.dateOfBirth
        ? new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(row.dateOfBirth + 'T00:00:00Z'))
        : undefined;
      return { status: 'available', data: [
        { label: 'Phone', value: suppliedText(row.contactPhone) },
        { label: 'Gender', value: suppliedText(row.gender ? genderLabels[row.gender] : undefined) },
        { label: 'Date of birth', value: suppliedText(birthDate) },
        { label: 'Address', value: suppliedText(row.homeAddress) },
        { label: 'School', value: suppliedText(row.daySchool) },
        { label: 'School year', value: suppliedText(row.daySchoolLevel ? `Year ${row.daySchoolLevel.slice(1)}` : undefined) },
        { label: 'Campus', value: suppliedText(row.campus?.name) },
        { label: 'Points', value: suppliedText(row.points) },
      ] };
    } catch (error) {
      return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' };
    }
  };
  return () => pending ??= read();
}

export const getProfile = cache(async () => {
  const result = await createProfileService({ baseUrl: process.env.LMS_API_BASE_URL })();
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended');
  return result;
});
