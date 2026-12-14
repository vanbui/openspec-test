import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';

export const exportKindSchema = z.enum(['roster', 'gradebook', 'results']);
export type ExportKind = z.infer<typeof exportKindSchema>;
export const exportInputSchema = z.strictObject({
  requestId: z.uuid(),
  classId: z.string().regex(/^[a-z0-9]{24}$/),
  format: z.enum(['CSV', 'XLSX']),
  academicPeriodId: z.string().regex(/^[a-z0-9]{24}$/).optional(),
}) satisfies z.ZodType<components['schemas']['LmsAdminPortalExportRosterRequest']['data']>;
export type ExportInput = z.infer<typeof exportInputSchema>;
export const exportTooLargeSchema = z.object({ code: z.literal('EXPORT_TOO_LARGE') });
export const exportMimes = {
  CSV: 'text/csv; charset=utf-8',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
} as const;
export type ExportMetadata = {
  filename: string;
  mime: typeof exportMimes[keyof typeof exportMimes];
  contentLength?: number;
};

/** Match the generated name exactly; never decode or forward an arbitrary attachment value. */
export function exportMetadata(headers: Headers, kind: ExportKind, input: ExportInput): ExportMetadata | undefined {
  const mime = exportMimes[input.format];
  const filename = `lms-${kind}-${input.requestId.toLowerCase()}.${input.format.toLowerCase()}`;
  const cache = headers.get('Cache-Control')?.toLowerCase().split(',').map(value => value.trim());
  const rawLength = headers.get('Content-Length');
  const length = rawLength !== null && /^(0|[1-9][0-9]*)$/.test(rawLength) ? Number(rawLength) : undefined;
  if (headers.get('Content-Type') !== mime
    || headers.get('Content-Disposition') !== `attachment; filename="${filename}"`
    || !cache?.includes('private') || !cache.includes('no-store')
    || cache.some(value => value !== 'private' && value !== 'no-store')
    || (rawLength !== null && (length === undefined || !Number.isSafeInteger(length) || length < 1))) return undefined;
  return { filename, mime, ...(length !== undefined ? { contentLength: length } : {}) };
}

export const exportRequestSchema = z.strictObject({ kind: exportKindSchema, input: exportInputSchema })
  .refine(value => value.kind !== 'results' || !!value.input.academicPeriodId, { message: 'Choose the class academic period.' });
export type ExportRequest = z.infer<typeof exportRequestSchema>;
export const exportContextSchema = z.strictObject({
  classId: z.string().regex(/^[a-z0-9]{24}$/).optional(),
  kind: exportKindSchema.optional(),
});
export const exportColumns: Record<ExportKind, string[]> = {
  roster: ['studentId', 'studentName', 'yearLevel', 'campus', 'classId', 'className', 'academicPeriod', 'enrolmentId', 'lifecycleStatus'],
  gradebook: ['studentId', 'studentName', 'classId', 'className', 'academicPeriod', 'workId', 'workTitle', 'workType', 'dueAt', 'submissionStatus', 'releaseStatus', 'score', 'maxScore', 'publishedAt', 'feedback'],
  results: ['studentId', 'studentName', 'classId', 'className', 'academicPeriod', 'workId', 'workTitle', 'workType', 'attemptId', 'submittedAt', 'releaseStatus', 'score', 'maxScore', 'publishedAt', 'feedback'],
};
export const exportOrder: Record<ExportKind, string> = {
  roster: 'Student name, then Student identifier.',
  gradebook: 'Student name and identifier, then due date and work identifier.',
  results: 'Submission time, then Student and work identifiers.',
};
