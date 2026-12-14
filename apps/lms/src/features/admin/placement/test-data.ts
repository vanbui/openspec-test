import type { Assignment, AssignmentPage, TestPage, PlacementPermissions } from './schema';
import type { AdminEnrolmentDetail } from '../enrolments/schema';
export const id = 'a'.repeat(24), enrolmentId = 'b'.repeat(24), testId = 'c'.repeat(24), studentId = 'd'.repeat(24), levelId = 'e'.repeat(24);
export const stamp = '2026-12-10T01:00:00.000Z', requestId = '12345678-1234-4234-8234-123456789abc';
export const test = { documentId: testId, title: '<script>Entrance test</script>', subjectLevel: { documentId: levelId, name: 'Year 5 Maths' } };
export const assignment: Assignment = { documentId: id, enrolmentId, student: { documentId: studentId, displayName: 'Placement learner' }, test, purpose: 'PLACEMENT', assignedAt: stamp, sentAt: null, sendCount: 0, revokedAt: null, attempt: 'NONE', result: null, updatedAt: stamp };
export const query = { enrolmentId, page: 1, pageSize: 25 };
export const pagination = { page: 1, pageSize: 25, total: 1, hasMore: false };
export const assignments: AssignmentPage = { data: [assignment], pagination };
export const tests: TestPage = { data: [test], pagination };
export const can: PlacementPermissions = { assign: true, send: true, revoke: true, tests: true, enrolments: true, detail: true };
export const enrolment: AdminEnrolmentDetail = {
  documentId: enrolmentId, firstName: 'Placement', lastName: 'learner', campus: { documentId: 'f'.repeat(24), name: 'Second campus' },
  enrolmentStatus: 'APPROVED', lifecycleStatus: 'WAITLIST', academicPeriod: { documentId: 'g'.repeat(24), name: '2027 Term 1' }, subjectLevel: test.subjectLevel,
  lmsClass: null, provisionedUser: assignment.student, lifecycleChangedAt: stamp, updatedAt: stamp, contactPending: true, contactEmail: 'learner@example.test',
  contactPhone: null, guardianName: null, guardianEmail: null, guardianPhone: null, familyEnrolmentId: null, dateOfBirth: null, yearLevel: null, daySchool: null,
  requestedConsents: null, childHasOwnEmail: true, predecessorId: null, trial: null, placement: null, pendingContacts: [],
};
