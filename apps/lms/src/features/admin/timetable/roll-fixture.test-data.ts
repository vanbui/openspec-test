import type { Roll } from '@/features/timetable/timetable-schema';
export const learnerId = 'd'.repeat(24), otherLearnerId = 'e'.repeat(24), rollSessionId = 'c'.repeat(24);
export const rollFixture: Roll = {
  session: { documentId: rollSessionId, class: { documentId: 'a'.repeat(24), name: 'Mathematics', subjectLevelName: 'Year 5' }, startsAt: '2020-01-05T22:00:00.000Z', endsAt: '2020-01-05T23:00:00.000Z', status: 'SCHEDULED', kind: 'REGULAR', campus: { documentId: 'b'.repeat(24), name: 'North' }, room: 'A', onlineLink: null, originalStartsAt: null, makeUpForStartsAt: null, changeNote: null },
  rollOpen: false, updatedAt: null, entries: [{ student: { documentId: learnerId, displayName: 'Avery' }, attendance: null }, { student: { documentId: otherLearnerId, displayName: 'Morgan' }, attendance: null }],
};
export const correctionFixture = { sessionId: rollSessionId, expectedUpdatedAt: null, requestId: '11111111-1111-4111-8111-111111111111', reason: 'Correct the historical roll.', entries: [{ studentId: learnerId, status: 'PRESENT' as const, absenceReason: null, note: null }, { studentId: otherLearnerId, status: 'LATE' as const, absenceReason: null, note: null }] };
