'use server';
import { revalidatePath } from 'next/cache';
import { createPeopleService, type PeopleWriteResult } from './service';
const service = () => createPeopleService({ baseUrl: process.env.LMS_API_BASE_URL });
function settled(result: PeopleWriteResult) {
  if (result.status === 'saved') { revalidatePath('/admin/people', 'page'); if ('student' in result.data) revalidatePath(`/admin/people/${result.data.student.documentId}`, 'layout'); }
  return result;
}
export async function saveLearnerProfile(input: unknown) { return settled(await service().profile(input)); }
export async function grantTutor(input: unknown) { return settled(await service().grant(input)); }
export async function revokeTutor(input: unknown) { return settled(await service().revoke(input)); }

export async function linkGuardian(input: unknown) { return settled(await service().linkGuardian(input)); }
export async function revokeGuardian(input: unknown) { return settled(await service().revokeGuardian(input)); }
export async function recordConsent(input: unknown) { return settled(await service().recordConsent(input)); }
