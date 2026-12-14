import type { AdminClass, ClassReferences } from './schema';
export const id = 'a'.repeat(24), other = 'b'.repeat(24), stamp = '2026-12-01T01:00:00.000Z';
export const row: AdminClass = { documentId: id, className: '<script>Class</script>', description: null, startDate: null, endDate: null, classDayTime: null, zoomLink: null,
  campus: { documentId: other, name: 'Second campus' }, academicPeriod: { documentId: 'c'.repeat(24), name: '2027 Term 1' }, subjectLevel: { documentId: 'd'.repeat(24), name: 'Year 5 Mathematics' }, tutors: [], studentCount: 0, updatedAt: stamp };
export const references: ClassReferences = { campuses: [row.campus], academicPeriods: [row.academicPeriod], subjectLevels: [row.subjectLevel] };
export const fields = { className: 'Class', campusId: row.campus.documentId, academicPeriodId: row.academicPeriod.documentId, subjectLevelId: row.subjectLevel.documentId };
export const requestId = '12345678-1234-4234-8234-123456789abc';
