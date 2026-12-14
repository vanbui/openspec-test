import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { IMPORT_MAX_BYTES } from './templates';
export const importKindSchema = z.enum(['STUDENTS', 'FAMILIES', 'CLASSES']);
export const importInputSchema = z.strictObject({ kind: importKindSchema, requestId: z.uuid() });
export const importIdSchema = z.string().regex(/^[a-z0-9]{24}$/);
const text = z.string().max(1000);
const valuesSchema = z.strictObject({
  studentKey: text.optional(), firstName: text.optional(), lastName: text.optional(), email: text.optional(), campusId: text.optional(),
  dateOfBirth: z.iso.date().optional(), yearLevel: z.enum(['Y1','Y2','Y3','Y4','Y5','Y6','Y7','Y8','Y9','Y10','Y11','Y12']).optional(),
  daySchool: text.optional(), contactPhone: text.optional(), guardianName: text.optional(), guardianEmail: text.optional(), guardianPhone: text.optional(), subjectIds: z.array(text).optional(),
  familyKey: text.optional(), childKey: text.optional(), guardianFirstName: text.optional(), guardianLastName: text.optional(),
  relationship: z.enum(['PARENT','GUARDIAN','CARER']).optional(), privacyNoticeVersion: text.optional(), childFirstName: text.optional(), childLastName: text.optional(), childEmail: text.optional(),
  AI_MARKING: z.boolean().optional(), MEDIA: z.boolean().optional(), COMMUNICATION: z.boolean().optional(),
  classKey: text.optional(), className: text.optional(), subjectLevelId: text.optional(), academicPeriodId: text.optional(), description: text.optional(),
  startDate: z.iso.date().optional(), endDate: z.iso.date().optional(), classDayTime: text.optional(), zoomLink: text.optional(), tutorIds: z.array(text).optional(),
});
export const importPreviewSchema = z.strictObject({
  documentId: importIdSchema, kind: importKindSchema, digest: z.string().regex(/^[a-f0-9]{64}$/),
  status: z.enum(['READY','INVALID','COMMITTED','EXPIRED']), expiresAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  counts: z.strictObject({ rows: z.number().int().min(1).max(500), creates: z.number().int().min(0), errors: z.number().int().min(0).max(500) }),
  rows: z.array(z.strictObject({ rowNumber: z.number().int().min(1).max(500), key: text, action: z.enum(['CREATE','ERROR']), values: valuesSchema,
    errors: z.array(z.strictObject({ column: text, code: text, message: text })) })).min(1).max(100),
}) satisfies z.ZodType<components['schemas']['LmsAdminImportPreview']>;
export function fileError(file: unknown): string | undefined {
  if (!(file instanceof File) || !file.name || file.size === 0) return 'Choose a CSV file.';
  if (file.size > IMPORT_MAX_BYTES) return 'The file is too large. Choose a CSV file up to 2 MiB.';
  return undefined;
}
export function importHref(id: string): string { return `/admin/data/import/${importIdSchema.parse(id)}`; }

export const previewQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().pipe(z.union([z.literal(25), z.literal(50), z.literal(100)])).default(25),
});
export type PreviewQuery = z.infer<typeof previewQuerySchema>;
export function parsePreviewQuery(input: Record<string, unknown>): PreviewQuery | undefined {
  if (Object.values(input).some(Array.isArray)) return undefined;
  const parsed = previewQuerySchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}
export function previewHref(id: string, query: PreviewQuery): string {
  const safe = previewQuerySchema.parse({ page: query.page, pageSize: query.pageSize });
  return `${importHref(id)}?${new URLSearchParams({ page: String(safe.page), pageSize: String(safe.pageSize) })}`;
}
export const importPreviewPageSchema = importPreviewSchema.extend({
  rows: z.array(importPreviewSchema.shape.rows.element).max(100),
  pagination: z.strictObject({ page: z.number().int().min(1).max(100000), pageSize: z.union([z.literal(25), z.literal(50), z.literal(100)]),
    total: z.number().int().min(1).max(500), hasMore: z.boolean() }),
}).superRefine((value, context) => {
  const { page, pageSize, total, hasMore } = value.pagination;
  const start = (page - 1) * pageSize;
  if (value.counts.errors > value.counts.rows
    || (value.rows.length === total && value.counts.errors !== value.rows.filter(row => row.action === 'ERROR').length)
    || total !== value.counts.rows || hasMore !== (page * pageSize < total)
    || value.rows.length !== Math.max(0, Math.min(pageSize, total - start))
    || value.rows.some((row, index) => row.rowNumber !== start + index + 1
      || (row.action === 'ERROR') !== (row.errors.length > 0))
    || value.counts.errors < value.rows.filter(row => row.action === 'ERROR').length
    || (value.status === 'READY' && value.counts.errors !== 0)
    || (value.status === 'INVALID' && value.counts.errors === 0)) {
    context.addIssue({ code: 'custom', message: 'Inconsistent preview page.' });
  }
}) satisfies z.ZodType<components['schemas']['LmsAdminImportPreviewPage']>;
export type ImportPreviewPage = z.infer<typeof importPreviewPageSchema>;

export const commitCapability = { menuPath: 'Admin:Data:Import', operation: 'POST:/api/v1/lms/admin/imports/{previewId}/commit' } as const;
export const commitInputSchema = z.strictObject({ previewId: importIdSchema, expectedUpdatedAt: z.iso.datetime(), requestId: z.uuid(), digest: z.string().regex(/^[a-f0-9]{64}$/), confirmed: z.literal(true), consentEvidence: z.boolean() });
export const importCommitSchema = z.strictObject({ previewId: importIdSchema, kind: importKindSchema, created: z.number().int().min(1).max(1000), documentIds: z.array(importIdSchema).min(1).max(1000), eventId: importIdSchema }).superRefine((value, ctx) => {
  if (value.created !== value.documentIds.length || new Set(value.documentIds).size !== value.created) ctx.addIssue({ code: 'custom', message: 'Inconsistent import result.' });
}) satisfies z.ZodType<components['schemas']['LmsAdminImportCommit']>;
export type ImportCommit = z.infer<typeof importCommitSchema>;
export function commitReady(preview: ImportPreviewPage, now = Date.now()): boolean {
  return preview.status === 'READY' && preview.counts.errors === 0 && preview.counts.creates === preview.counts.rows && Date.parse(preview.expiresAt) > now;
}
export type CommitReview = { creates: number; canCommit: boolean };
