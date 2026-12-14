import { randomUUID } from 'node:crypto';
import { IMPORT_TEMPLATES, type ImportKind } from '../../src/features/admin/imports/templates';
import type { PreparedAdminEnrolments } from '../real-backend';

/** Synthetic jobs use the same exact headers as the downloaded templates. Never print file bytes. */
export function adminImportJob(kind: ImportKind, fixture: PreparedAdminEnrolments, studentCount: 1 | 50 = 1) {
  const unique = randomUUID();
  const headers = [...IMPORT_TEMPLATES[kind].required, ...IMPORT_TEMPLATES[kind].optional];
  let rows: Record<string, string>[];
  if (kind === 'FAMILIES') rows = [1, 2].map(n => ({
    familyKey: 'group-one', childKey: `child-${n}`, guardianFirstName: 'Synthetic', guardianLastName: 'Guardian',
    guardianEmail: `guardian.${unique}@example.test`, relationship: 'PARENT', campusId: fixture.secondCampusId,
    privacyNoticeVersion: '2026-11-28', childFirstName: `Synthetic Child ${n}`, childLastName: 'Preview',
    dateOfBirth: `2016-01-0${n}`, yearLevel: 'Y5', AI_MARKING: 'true', MEDIA: 'false', COMMUNICATION: 'true',
  }));
  else if (kind === 'CLASSES') rows = [{
    classKey: 'class-one', className: `Synthetic preview ${unique}`, subjectLevelId: fixture.subjectLevelId,
    academicPeriodId: fixture.academicPeriodId, campusId: fixture.secondCampusId,
    tutorIds: fixture.tutorId,
    description: 'Synthetic description, with a quoted newline.\nSecond line remains visible.',
  }];
  else rows = Array.from({ length: studentCount }, (_, index) => ({
    studentKey: `student-${index + 1}`, firstName: `Synthetic ${index + 1}`, lastName: 'Preview',
    email: `student.${unique}.${index + 1}@example.test`, campusId: fixture.secondCampusId,
  }));
  const cell = (value: string) => /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  return { name: `${kind.toLowerCase()}.csv`, mimeType: 'text/csv', buffer: Buffer.from([
    headers.join(','), ...rows.map(row => headers.map(key => cell(row[key] ?? '')).join(',')),
  ].join('\r\n') + '\r\n') };
}
