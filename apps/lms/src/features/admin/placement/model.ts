import type { Result } from '@/features/shell/result';
import type { AdminEnrolmentDetail } from '../enrolments/schema';
import type { Assignment, PlacementPermissions } from './schema';
export const SELF_REFUSAL = "You can't make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.";
export function canAssignPlacement(lead: AdminEnrolmentDetail) {
  return lead.enrolmentStatus === 'APPROVED' && lead.lifecycleStatus === 'WAITLIST' && !!lead.provisionedUser && !!lead.subjectLevel && lead.childHasOwnEmail !== false;
}
export function knownSelf(lead: AdminEnrolmentDetail, email?: string) {
  return !!email && lead.contactEmail.trim().toLowerCase() === email.trim().toLowerCase();
}
export function rowControls(row: Assignment, can: PlacementPermissions, self: boolean, enrolment?: Result<AdminEnrolmentDetail>) {
  return { send: can.send && !row.revokedAt && row.attempt !== 'SUBMITTED', revoke: can.revoke && !row.revokedAt,
    self: self && enrolment?.status === 'available' && (row.enrolmentId === enrolment.data.documentId || row.student.documentId === enrolment.data.provisionedUser?.documentId) };
}

export function canCompletePlacement(row: Assignment, lead?: Result<AdminEnrolmentDetail>) {
  return !row.revokedAt && row.attempt === 'SUBMITTED' && lead?.status === 'available'
    && row.enrolmentId === lead.data.documentId && lead.data.lifecycleStatus === 'PLACEMENT'
    && lead.data.placement?.assignmentId === row.documentId;
}
export function placementResultText(row: Assignment) {
  return row.result !== null ? `Score: ${row.result.score} / 100` : row.attempt === 'SUBMITTED' ? 'No score' : 'Not submitted';
}
