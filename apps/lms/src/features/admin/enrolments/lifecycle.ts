import type { AdminEnrolmentDetail, ClassOption, LifecycleKind, SessionOption } from './schema';

export const lifecycleCopy: Record<LifecycleKind, { title: string; consequence: string; saved: string }> = {
  place: { title: 'Place in class', consequence: 'Class placement gives access to the selected class and academic period.', saved: 'Class placement saved.' },
  bookTrial: { title: 'Book trial', consequence: 'A trial does not give access to regular class work.', saved: 'Trial booked.' },
  completeTrial: { title: 'Record trial outcome', consequence: 'The learner returns to the waitlist. Class placement is a separate decision.', saved: 'Trial outcome recorded.' },
  withdraw: { title: 'Withdraw enrolment', consequence: 'Access from this enrolment will end. Outstanding placement links will be revoked. Work, attendance and results will be kept.', saved: 'Enrolment withdrawn.' },
  reenrol: { title: 'Create re-enrolment', consequence: 'This creates a new pending application for the same learner. It needs approval before class access begins.', saved: 'Re-enrolment application created.' },
  transfer: { title: 'Transfer enrolment', consequence: 'Access moves to the new class when the transfer is saved. Previous work and history will be kept.', saved: 'Enrolment transferred.' },
  passwordSetup: { title: 'Send password setup', consequence: 'This helps the learner set up sign-in. It does not tell the family an enrolment decision.', saved: 'Password setup requested.' },
};
export function lifecycleActions(row: AdminEnrolmentDetail): LifecycleKind[] {
  if (row.enrolmentStatus !== 'APPROVED' || !row.provisionedUser || !row.lifecycleStatus) return [];
  switch (row.lifecycleStatus) {
    case 'WAITLIST': return ['place', 'bookTrial', 'withdraw', 'passwordSetup'];
    case 'TRIAL': return ['completeTrial', 'withdraw', 'passwordSetup'];
    case 'PLACEMENT': return ['withdraw', 'passwordSetup'];
    case 'ENROLLED': return ['transfer', 'withdraw', 'reenrol', 'passwordSetup'];
    case 'WITHDRAWN': case 'TRANSFERRED': return ['reenrol'];
    default: return [];
  }
}
export function lifecycleClassChoices(kind: LifecycleKind, row: AdminEnrolmentDetail, classes: ClassOption[]): ClassOption[] {
  return classes.filter(cls => kind === 'place'
    ? cls.campus.documentId === row.campus?.documentId && cls.academicPeriod.documentId === row.academicPeriod?.documentId && cls.subjectLevel.documentId === row.subjectLevel?.documentId
    : kind === 'transfer' ? cls.documentId !== row.lmsClass?.documentId && cls.academicPeriod.documentId === row.academicPeriod?.documentId && cls.subjectLevel.documentId === row.subjectLevel?.documentId
      : kind === 'reenrol' && cls.academicPeriod.documentId !== row.academicPeriod?.documentId);
}
export function trialChoices(row: AdminEnrolmentDetail, classes: ClassOption[], sessions: SessionOption[], now = Date.now()): SessionOption[] {
  const ids = new Set(lifecycleClassChoices('place', row, classes).map(cls => cls.documentId));
  return sessions.filter(session => ids.has(session.class.documentId) && session.campus?.documentId === row.campus?.documentId && session.status === 'SCHEDULED' && Date.parse(session.startsAt) > now);
}
export function canRecordAttendance(row: AdminEnrolmentDetail, sessions: SessionOption[], now = Date.now()): boolean {
  return sessions.some(session => session.documentId === row.trial?.sessionId && session.status === 'SCHEDULED' && Date.parse(session.endsAt) <= now);
}
export function passwordOutcomeCopy(outcome: 'sent' | 'failed' | 'not-configured'): string {
  return outcome === 'sent' ? 'Password setup sent.' : 'Password setup was not sent. Check the account setup, then try again.';
}
