import { z } from 'zod';
import { ENROLMENT_LIFECYCLES, paginationSchema } from '../enrolments/schema';
import { personIdSchema as id, personSchema } from '../people/schema';
export const referenceSchema = z.strictObject({ documentId: id, name: z.string() });
export const referenceReadSchema = referenceSchema.extend({ startDate: z.iso.datetime({ offset: true }).nullable().optional(), endDate: z.iso.datetime({ offset: true }).nullable().optional() });
export const classSchema = z.strictObject({ documentId: id, className: z.string(), description: z.string().nullable(), startDate: z.string().nullable(), endDate: z.string().nullable(),
  academicPeriod: referenceSchema, subjectLevel: referenceSchema, campus: referenceSchema, classDayTime: z.string().nullable(), zoomLink: z.string().nullable(),
  tutors: z.array(personSchema), studentCount: z.number().int().nonnegative(), updatedAt: z.iso.datetime() });
export const classPageSchema = z.strictObject({ data: z.array(classSchema), pagination: paginationSchema });
export const classQuerySchema = z.strictObject({ q: z.string().trim().min(1).max(120).optional(), campusId: id.optional(), academicPeriodId: id.optional(), subjectLevelId: id.optional(),
  page: z.number().int().min(1).max(10000).default(1), pageSize: z.union([z.literal(25), z.literal(50), z.literal(100)]).default(25) });
export const classFieldsSchema = z.strictObject({ className: z.string().trim().min(1, 'Enter a class name.').max(120), campusId: id, academicPeriodId: id, subjectLevelId: id,
  description: z.string().max(500).optional(), startDate: z.iso.date().optional(), endDate: z.iso.date().optional(), classDayTime: z.string().max(120).optional(),
  zoomLink: z.url({ protocol: /^https$/ }).max(2048).optional() });
const range = (value: { startDate?: string; endDate?: string }) => !value.startDate || !value.endDate || value.endDate > value.startDate;
export const createClassSchema = classFieldsSchema.extend({ requestId: z.uuid() }).refine(range, { path: ['endDate'], message: 'End date must be after start date.' });
export const updateClassSchema = classFieldsSchema.partial().extend({ classId: id, expectedUpdatedAt: z.iso.datetime(), requestId: z.uuid() })
  .refine(value => Object.keys(value).some(key => !['classId', 'expectedUpdatedAt', 'requestId'].includes(key)), { message: 'Change a class field before saving.' })
  .refine(range, { path: ['endDate'], message: 'End date must be after start date.' });
export type AdminClass = z.infer<typeof classSchema>;
export type ClassPage = z.infer<typeof classPageSchema>;
export type ClassQuery = z.infer<typeof classQuerySchema>;
export type Reference = z.infer<typeof referenceReadSchema>;
export type ClassReferences = Record<'campuses' | 'academicPeriods' | 'subjectLevels', Reference[] | 'unavailable'>;
export type ClassPermissions = { create: boolean; update: boolean; detail: boolean };

export const classPageQuerySchema = classQuerySchema.pick({ page: true, pageSize: true });
export const tutorQuerySchema = classPageQuerySchema.extend({ q: z.string().trim().min(1).max(120).optional() });
export const referencePageSchema = z.strictObject({ data: z.array(referenceReadSchema), pagination: paginationSchema });
export const tutorAssignmentSchema = z.strictObject({ classId: id, expectedUpdatedAt: z.iso.datetime(), requestId: z.uuid(),
  tutorIds: z.array(id).max(20).refine(ids => new Set(ids).size === ids.length, 'Choose distinct Tutors.'), reason: z.string().trim().min(1, 'Enter a reason of 1 to 500 characters.').max(500) });
export const rosterRowSchema = z.strictObject({ studentId: id, displayName: z.string(), enrolmentId: id.nullable(), lifecycleStatus: z.enum(ENROLMENT_LIFECYCLES).nullable(), yearLevel: z.string().nullable(), campus: referenceSchema, period: referenceSchema });
export const rosterPageSchema = z.strictObject({ data: z.array(rosterRowSchema), pagination: paginationSchema });
export type ClassPageQuery = z.infer<typeof classPageQuerySchema>;
export type TutorQuery = z.infer<typeof tutorQuerySchema>;
export type ReferencePage = z.infer<typeof referencePageSchema>;
export type RosterPage = z.infer<typeof rosterPageSchema>;
