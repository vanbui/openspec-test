import { z } from 'zod';

export const documentIdSchema = z.string().regex(/^[a-z0-9]{24}$/);
export const classesQuerySchema = z.strictObject({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
});

const named = z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional() });
const instant = z.iso.datetime({ offset: true });
const calendarOrInstant = z.union([z.iso.date(), instant]);
const subjectLevel = z.strictObject({
  documentId: documentIdSchema.optional(), displayName: z.string().optional(),
  subject: named.extend({ displayOrder: z.number().int().optional() }).optional(),
  level: named.extend({ value: z.number().int().optional() }).optional(),
});

/** Validate the list's display projection; explicitly discard non-shell payloads. */
export const classSummarySchema = z.strictObject({
  documentId: documentIdSchema.optional(), className: z.string().optional(),
  classDayTime: z.string().optional(), subjectLevel: subjectLevel.optional(),
  academicPeriod: named.extend({
    year: z.number().int().optional(), periodType: z.string().optional(), sequence: z.number().int().optional(),
    startDate: instant.optional(), endDate: instant.optional(),
  }).optional(),
  description: z.string().optional(), startDate: instant.optional(), endDate: instant.optional(),
  zoomLink: z.string().optional(),
  students: z.array(z.unknown()).optional().transform(() => undefined),
  modules: z.array(z.unknown()).optional().transform(() => undefined),
  coverImage: z.record(z.string(), z.unknown()).optional().transform(() => undefined),
});
export const paginationSchema = z.strictObject({
  page: z.number().int().min(0), pageSize: z.number().int().min(0),
  pageCount: z.number().int().min(0), total: z.number().int().min(0),
});
export const classesResponseSchema = z.strictObject({
  data: z.array(classSummarySchema).max(100),
  meta: z.strictObject({ pagination: paginationSchema.optional() }).optional(),
});
export type ClassSummary = z.infer<typeof classSummarySchema>;

export const modulesQuerySchema = classesQuerySchema.extend({ classId: documentIdSchema.optional() });
export const classResponseSchema = z.strictObject({ data: classSummarySchema });
// The contract (LmsModuleSafe) bounds no resource list, so neither may the client: a module with more than 100 tests
// would otherwise fail the whole class page (found by the 09-03 baseline on real Strapi). The module list stays paginated.
const resourceSummaries = z.array(z.object({ documentId: documentIdSchema.optional(), title: z.string().optional() })).optional();
export const moduleSummarySchema = z.strictObject({
  documentId: documentIdSchema.optional(), title: z.string().optional(), description: z.string().optional(),
  moduleType: z.enum(['LESSON', 'TEST']).optional(), assessmentType: z.enum(['PRACTICE', 'TERM', 'MOCK']).optional(),
  orderIndex: z.number().int().optional(), startDate: calendarOrInstant.optional(), endDate: calendarOrInstant.optional(),
  materials: resourceSummaries, classRecordings: resourceSummaries, homeworkVideos: resourceSummaries, writingHomeworks: resourceSummaries, onlineTests: resourceSummaries,
});
export const modulesResponseSchema = z.strictObject({
  data: z.array(moduleSummarySchema).max(100),
  meta: z.strictObject({ pagination: paginationSchema.optional() }).optional(),
});

// URL query strings are external input. Repeated, fractional and unsafe integers fail closed.
const queryInteger = z.union([z.number().int().safe(), z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().safe())]);
export const routeQuerySchema = z.object({ page: queryInteger.optional(), pageSize: queryInteger.optional() })
  .pipe(classesQuerySchema);
