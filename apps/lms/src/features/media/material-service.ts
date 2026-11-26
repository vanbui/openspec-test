import 'server-only';
import { z } from 'zod';
import { documentIdSchema, paginationSchema } from '@/features/classes/classes-schema';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { getShellAccess } from '@/features/access/access-service';
import { isTutorWithoutEnrolment, studentCapabilityEligible } from '@/features/access/route-registry';
import { privateFileIdentity, type PrivateIdentity } from './private-file-service';
const fileSchema = z.strictObject({ documentId: documentIdSchema, name: z.string().optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).transform(({ downloadUrl: _url, ...file }) => file);
export const materialSchema = z.strictObject({ documentId: documentIdSchema, title: z.string().optional(), description: z.string().optional(), pdf: fileSchema.optional() });
export const materialQuerySchema = z.strictObject({ classId: documentIdSchema, moduleId: documentIdSchema.optional() });
const listSchema = z.strictObject({ data: z.array(materialSchema).max(25), meta: z.strictObject({ pagination: paginationSchema }).optional() });
const detailSchema = z.strictObject({ data: materialSchema });
export type Material = z.infer<typeof materialSchema>;
async function materialIdentity() {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !studentCapabilityEligible(shell.access, shell.membership, { menuPath: 'Classes:Materials', operation: 'GET:/api/v1/lms/materials' })) return undefined;
  return privateFileIdentity();
}
/** Material pages are Student views; a Tutor without enrolment is sent back to the class page instead of a refusal. */
export async function materialAudience(): Promise<'tutor' | 'student'> {
  const shell = await getShellAccess();
  return shell.status === 'available' && isTutorWithoutEnrolment(shell.access, shell.membership) ? 'tutor' : 'student';
}
export function createMaterialService(options: LmsServerClientOptions, identity: () => Promise<PrivateIdentity | undefined> = materialIdentity) {
  return {
    async list(classId: string, page = 1): Promise<Result<{ rows: Material[]; page: number; pageCount?: number }>> {
      if (!documentIdSchema.safeParse(classId).success || !Number.isSafeInteger(page) || page < 1 || page > 9999) return { status: 'refused' };
      const actor = await identity();
      if (!actor?.operations.includes('GET:/api/v1/lms/materials')) return { status: 'refused' };
      try {
        const result = await createLmsServerClient(options).GET('/v1/lms/materials', { params: { query: { classId, page, pageSize: 25 } } });
        const failure = responseFailure(result.response); if (failure) return failure;
        const parsed = listSchema.safeParse(result.data);
        if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
        const { data: rows, meta } = parsed.data, p = meta?.pagination;
        if (new Set(rows.map(row => row.documentId)).size !== rows.length || (p && (p.page !== page || p.pageSize !== 25 || p.pageCount !== Math.ceil(p.total / 25) || rows.length !== Math.min(25, Math.max(0, p.total - (page - 1) * 25)))) || (page > 1 && !rows.length)) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: { rows, page, pageCount: p?.pageCount } };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async detail(materialId: string): Promise<Result<{ material: Material; scope: string }>> {
      if (!documentIdSchema.safeParse(materialId).success) return { status: 'refused' };
      const actor = await identity();
      if (!actor?.operations.includes('GET:/api/v1/lms/materials/{materialId}')) return { status: 'refused' };
      try {
        const result = await createLmsServerClient(options).GET('/v1/lms/materials/{materialId}', { params: { path: { materialId } } });
        const failure = responseFailure(result.response); if (failure) return failure;
        const parsed = detailSchema.safeParse(result.data);
        if (!parsed.success || parsed.data.data.documentId !== materialId) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: { material: parsed.data.data, scope: actor.scope } };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
