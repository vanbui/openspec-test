import { classFieldsSchema, type AdminClass, type ClassReferences } from './schema';
export const classLabels = { className: 'Class name', campusId: 'Campus', subjectLevelId: 'Subject level', academicPeriodId: 'Academic period', description: 'Description', startDate: 'Start date', endDate: 'End date', classDayTime: 'Usual class time', zoomLink: 'Online link' } as const;
export const referenceKinds = { campusId: 'campuses', subjectLevelId: 'subjectLevels', academicPeriodId: 'academicPeriods' } as const;
export type ClassValues = Record<keyof typeof classLabels, string>;
export function initialClassValues(row?: AdminClass): ClassValues {
  return { className: row?.className ?? '', campusId: row?.campus.documentId ?? '', subjectLevelId: row?.subjectLevel.documentId ?? '', academicPeriodId: row?.academicPeriod.documentId ?? '',
    description: row?.description ?? '', startDate: row?.startDate ?? '', endDate: row?.endDate ?? '', classDayTime: row?.classDayTime ?? '', zoomLink: row?.zoomLink ?? '' };
}
export function classDraft(values: ClassValues, row?: AdminClass): { data?: Record<string, unknown>; errors: Record<string, string> } {
  const original = initialClassValues(row);
  // Submit changed fields only. Legacy values must not break an unrelated edit.
  const fields = Object.fromEntries(Object.entries(values).filter(([key, value]) => row ? value !== original[key as keyof ClassValues] : value !== ''));
  const parsed = (row ? classFieldsSchema.partial() : classFieldsSchema).safeParse(fields);
  const errors = parsed.success ? {} : Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message]));
  if (!Object.keys(fields).length) errors.form = 'Change a class field before saving.';
  if (values.startDate && values.endDate && values.endDate <= values.startDate && (!row || fields.startDate !== undefined || fields.endDate !== undefined)) errors.endDate = 'End date must be after start date.';
  return Object.keys(errors).length ? { errors } : { errors, data: parsed.success ? parsed.data : undefined };
}
export function missingClassReferences(refs: ClassReferences, row?: AdminClass) {
  // An edit can still change independent scalar fields while reference reads are unavailable.
  return !row && Object.values(refs).some(rows => rows === 'unavailable' || !rows.length);
}
