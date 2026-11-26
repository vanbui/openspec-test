import 'server-only';
import { z } from 'zod';
import { getShellAccess } from '@/features/access/access-service';
import { announcementCapability, isTutorWithoutEnrolment, studentCapabilityEligible } from '@/features/access/route-registry';
import { privateFileIdentity, type PrivateIdentity } from '@/features/media/private-file-service';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { documentIdSchema, paginationSchema } from '@/features/classes/classes-schema';
import { responseFailure, type Result } from '@/features/shell/result';
const page = z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).default(1);
export const announcementQuerySchema = z.strictObject({ page });
export const classAnnouncementQuerySchema = z.strictObject({ page: z.string().regex(/^[1-9]\d{0,3}$/).optional(), pageSize: z.string().regex(/^(?:[1-9]\d?|100)$/).optional(), materialPage: z.string().regex(/^[1-9]\d{0,3}$/).optional(), announcementPage: z.string().regex(/^[1-9]\d{0,3}$/).optional() });
export const announcementDetailQuerySchema = z.strictObject({ classId: documentIdSchema });
const fileSchema = z.strictObject({ documentId: documentIdSchema, name: z.string().optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).transform(({ downloadUrl: _url, ...file }) => file);
export const announcementSchema = z.strictObject({
  documentId: documentIdSchema, title: z.string().optional(), body: z.string().optional(),
  startDate: z.iso.datetime({ offset: true }).optional(), endDate: z.iso.datetime({ offset: true }).optional(),
  targetAudience: z.enum(['STUDENTS', 'ALL']), image: fileSchema.optional(),
});
const listSchema = z.strictObject({ data: z.array(announcementSchema).max(25), meta: z.strictObject({ pagination: paginationSchema }).optional() });
const detailSchema = z.strictObject({ data: announcementSchema });
/** Supplied instants are shown in UTC; nothing is inferred when a date is absent. */
export function announcementDate(value: string): string {
  return new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value)) + ' UTC';
}
export type Announcement = z.infer<typeof announcementSchema>;
export type AnnouncementPage = { rows: Announcement[]; page: number; pageCount?: number };
export async function announcementIdentity(): Promise<PrivateIdentity | undefined> {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !studentCapabilityEligible(shell.access, shell.membership, announcementCapability)) return undefined;
  return privateFileIdentity();
}
export function createAnnouncementService(options: LmsServerClientOptions, identity: () => Promise<PrivateIdentity | undefined> = announcementIdentity) {
  return {
    async list(classId: string, rawQuery: unknown = {}): Promise<Result<AnnouncementPage>> {
      const query = announcementQuerySchema.safeParse(rawQuery);
      if (!documentIdSchema.safeParse(classId).success || !query.success) return { status: 'refused' };
      const actor = await identity();
      if (!actor || !actor.operations.includes(announcementCapability.operation)) return { status: 'refused' };
      try {
        const result = await createLmsServerClient(options).GET('/v1/lms/announcements', { params: { query: { classId, page: query.data.page, pageSize: 25 } } });
        const failure = responseFailure(result.response);
        if (failure) return failure;
        const parsed = listSchema.safeParse(result.data);
        if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
        const { data: rows, meta } = parsed.data, p = meta?.pagination;
        if (new Set(rows.map(row => row.documentId)).size !== rows.length || (p && (p.page !== query.data.page || p.pageSize !== 25 || p.pageCount !== Math.ceil(p.total / 25) || rows.length !== Math.min(25, Math.max(0, p.total - (p.page - 1) * 25)))) || (query.data.page > 1 && rows.length === 0)) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: { rows, page: query.data.page, ...(p ? { pageCount: p.pageCount } : {}) } };
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    },
    async detail(announcementId: string, classId: string): Promise<Result<{ announcement: Announcement; classId: string; scope: string }>> {
      if (!documentIdSchema.safeParse(announcementId).success || !documentIdSchema.safeParse(classId).success) return { status: 'refused' };
      const actor = await identity();
      if (!actor || !actor.operations.includes('GET:/api/v1/lms/announcements/{announcementId}')) return { status: 'refused' };
      try {
        const result = await createLmsServerClient(options).GET('/v1/lms/announcements/{announcementId}', { params: { path: { announcementId }, query: { classId } } });
        const failure = responseFailure(result.response);
        if (failure) return failure;
        const parsed = detailSchema.safeParse(result.data);
        if (!parsed.success || parsed.data.data.documentId !== announcementId) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: { announcement: parsed.data.data, classId, scope: actor.scope } };
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    },
  };
}

/** Preserve the distinction between an unavailable membership check and confirmed no enrolment. */
export async function announcementAdmissionNotice() {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return undefined;
  if (isTutorWithoutEnrolment(shell.access, shell.membership)) return { message: 'This announcement opens for Students from their class page.', tutor: true };
  if (shell.membership.status === 'unavailable') return { message: 'We could not check your class access.', label: 'Retry class access' };
  if (shell.membership.status === 'available' && !shell.membership.hasStudentEnrolment) return { message: 'You are not enrolled in a class yet. Your learning work will appear after enrolment.', profile: true };
  return undefined;
}
