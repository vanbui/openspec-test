'use server';
import { revalidatePath } from 'next/cache';
import { createPlacementService, type PlacementWriteResult } from './service';
const service = () => createPlacementService({ baseUrl: process.env.LMS_API_BASE_URL });
function settled(result: PlacementWriteResult) {
  if (result.status === 'saved' || result.status === 'sent') {
    revalidatePath('/admin/placement', 'page'); revalidatePath('/admin/enrolments', 'page');
    revalidatePath('/admin/enrolments/[enrolmentId]', 'page');
  }
  return result;
}
export async function assignPlacement(input: unknown) { return settled(await service().assign(input)); }
export async function sendExamLink(input: unknown) { return settled(await service().send(input)); }
export async function revokePlacement(input: unknown) { return settled(await service().revoke(input)); }

export async function completePlacement(input: unknown) { return settled(await service().complete(input)); }
