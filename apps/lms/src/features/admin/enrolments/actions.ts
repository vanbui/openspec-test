'use server';
import { revalidatePath } from 'next/cache';
import { createAdminEnrolmentService, type WriteResult } from './service';

const service = () => createAdminEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL });
function settled(result: WriteResult): WriteResult {
  // Only a saved decision changes what Home and the queue show; refusals and unknown outcomes leave cached reads alone.
  if (result.status === 'saved') { revalidatePath('/admin/enrolments', 'layout'); revalidatePath('/dashboard'); }
  return result;
}
export async function approveEnrolment(input: unknown) { return settled(await service().approve(input)); }
export async function rejectEnrolment(input: unknown) { return settled(await service().reject(input)); }
export async function recordFamilyContact(input: unknown) { return settled(await service().recordContact(input)); }
export async function placeEnrolment(input: unknown) { return settled(await service().place(input)); }
export async function bookTrial(input: unknown) { return settled(await service().bookTrial(input)); }
export async function completeTrial(input: unknown) { return settled(await service().completeTrial(input)); }
export async function withdrawEnrolment(input: unknown) { return settled(await service().withdraw(input)); }
export async function reenrolEnrolment(input: unknown) { return settled(await service().reenrol(input)); }
export async function transferEnrolment(input: unknown) { return settled(await service().transfer(input)); }
export async function sendPasswordSetup(input: unknown) { return settled(await service().passwordSetup(input)); }
