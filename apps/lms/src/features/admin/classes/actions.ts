'use server';
import { revalidatePath } from 'next/cache';
import { createClassService, type ClassWriteResult } from './service';
const service = () => createClassService({ baseUrl: process.env.LMS_API_BASE_URL });
function settled(result: ClassWriteResult) {
  if (result.status === 'saved') { revalidatePath('/admin/classes', 'page'); revalidatePath(`/admin/classes/${result.data.documentId}`, 'page'); }
  return result;
}
export async function createClass(input: unknown) { return settled(await service().create(input)); }
export async function updateClass(input: unknown) { return settled(await service().update(input)); }

export async function setClassTutors(input: unknown) { return settled(await service().setTutors(input)); }
export async function getTutorCandidates(input: unknown) {
  const { tutorQuerySchema } = await import('./schema');
  const parsed = tutorQuerySchema.safeParse(input);
  if (!parsed.success) return { status: 'not-found' as const };
  return service().tutorCandidates(parsed.data);
}
