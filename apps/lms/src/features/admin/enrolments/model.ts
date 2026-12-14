import type { AdminEnrolment } from './schema';
import type { WriteConflict } from './service';
import { CENTRE_TIME_ZONE } from '@/lib/format';

/** UI-SPEC "Enrolments and family contact" labels. A null lifecycle is never shown as Applicant. */
export const decisionLabels: Record<AdminEnrolment['enrolmentStatus'], string> = { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' };
export const lifecycleLabels: Record<NonNullable<AdminEnrolment['lifecycleStatus']>, string> = {
  APPLICANT: 'Applicant', WAITLIST: 'Waitlist', TRIAL: 'Trial', PLACEMENT: 'Placement', ENROLLED: 'Enrolled', WITHDRAWN: 'Withdrawn', TRANSFERRED: 'Transferred', REJECTED: 'Rejected',
};
export const REVIEW_NEEDED = 'Placement needs review';
export function lifecycleLabel(row: Pick<AdminEnrolment, 'lifecycleStatus'>): string {
  return row.lifecycleStatus ? lifecycleLabels[row.lifecycleStatus] : REVIEW_NEEDED;
}
export function contactLabel(row: Pick<AdminEnrolment, 'contactPending'>): string {
  return row.contactPending ? 'Family contact needed' : 'No contact outstanding';
}
export const learnerName = (row: Pick<AdminEnrolment, 'firstName' | 'lastName'>) => `${row.firstName} ${row.lastName}`.trim();
/** Campus, then term and subject-level when known. */
export function enrolmentContext(row: AdminEnrolment): string {
  return [row.campus?.name, row.academicPeriod?.name, row.subjectLevel?.name].filter(Boolean).join(' · ');
}

export const REVIEW_NEEDED_DETAIL = 'Historical placement needs review. Ask the centre to verify the records before making a lifecycle change.';
export const STALE = 'This enrolment changed while you were reviewing it. Reload it and check the latest state before trying again.';
export const UNCERTAIN = 'We couldn’t confirm whether this change was saved. Retry the same change to check its outcome.';
export const OWN_EMAIL = 'This learner needs their own email before approval. Ask the family to use the existing enrolment process or contact the centre for help.';
export const IDENTITY_CHECK = 'This enrolment needs an identity check. Ask the person who manages accounts to resolve it before approval.';
export const RECIPIENT_CHANGED = 'The family contact has changed. Reload the enrolment and check who to contact.';
/** Exact UI-SPEC copy for each safe refusal code, with the one recovery it offers. */
export function conflictCopy(code: WriteConflict): { message: string; recovery: 'reload' | 'home' | 'contact' | 'none' } {
  switch (code) {
    case 'PASSWORD_SETUP_UNAVAILABLE': return { message: 'A password setup email cannot be sent for this enrolment.', recovery: 'none' };
    case 'PASSWORD_SETUP_THROTTLED': return { message: 'A password setup email was sent less than a minute ago. Try again shortly.', recovery: 'none' };
    case 'TRIAL_NOT_FINISHED': return { message: 'Record attendance after the trial has ended.', recovery: 'reload' };
    case 'SELF_ADMINISTRATION_REFUSED': return { message: 'You can’t make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.', recovery: 'home' };
    case 'CONTACT_BACKLOG_FULL': return { message: 'This enrolment has too many outstanding family contacts. Record successful contact for earlier decisions, then try this change again.', recovery: 'contact' };
    case 'LMS_ENROLMENT_SIGN_IN_REQUIRED': return { message: OWN_EMAIL, recovery: 'none' };
    case 'LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED': return { message: IDENTITY_CHECK, recovery: 'none' };
    case 'CONTACT_RECIPIENT_CHANGED': case 'CONTACT_RECIPIENT_UNAVAILABLE': return { message: RECIPIENT_CHANGED, recovery: 'reload' };
    case 'CONTACT_TIME_INVALID': return { message: 'Choose a contact time on or after the decision and no later than now.', recovery: 'none' };
    case 'CONTACT_SEND_NOT_VERIFIED': return { message: 'A completed decision email is required. Record a successful phone or in-person contact instead.', recovery: 'none' };
    case 'LIFECYCLE_REVIEW_REQUIRED': return { message: REVIEW_NEEDED_DETAIL, recovery: 'none' };
    default: return { message: STALE, recovery: 'reload' };
  }
}
/** Pending is the only state this plan decides; later lifecycle controls arrive with 21-08. */
export function canDecide(row: Pick<AdminEnrolment, 'enrolmentStatus' | 'lifecycleStatus'>): boolean {
  return row.enrolmentStatus === 'PENDING' && row.lifecycleStatus === 'APPLICANT';
}
/** A centre wall-clock date and time ("2026-12-07", "14:30") as a UTC instant, daylight saving included; invalid input has none. */
export function centreInstant(date: string, time: string, zone = CENTRE_TIME_ZONE): string | undefined {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return undefined;
  const wall = Date.UTC(+d[1]!, +d[2]! - 1, +d[3]!, +t[1]!, +t[2]!);
  if (new Date(wall).toISOString().slice(0, 16) !== `${date}T${time}`) return undefined;
  const offset = (at: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(at)).map(part => [part.type, part.value]));
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!) - Math.floor(at / 60000) * 60000;
  };
  let at = wall - offset(wall);
  at = wall - offset(at);
  return new Date(at).toISOString();
}
export const contactChannelLabels ={ PHONE: 'Phone', IN_PERSON: 'In person', EMAIL: 'Email' } as const;

export type AdminQueueKind = 'pending' | 'contact';
export const HOME_QUEUE_SIZE = 5;
export const adminQueues: Record<AdminQueueKind, { title: string; link: string; href: string; empty: string; query: { status?: 'PENDING'; contactPending?: true } }> = {
  pending: { title: 'Pending enrolments', link: 'Review pending enrolments', href: '/admin/enrolments?status=PENDING', empty: 'No enrolments are waiting for a decision.', query: { status: 'PENDING' } },
  contact: { title: 'Family contact needed', link: 'Review family contact', href: '/admin/enrolments?contactPending=true', empty: 'No family contact is outstanding.', query: { contactPending: true } },
};
/** Each queue states its own server total; the two are never added together (UI-SPEC). */
export function queueTotal(kind: AdminQueueKind, total: number): string {
  if (kind === 'contact') return total === 1 ? '1 enrolment needs family contact' : `${total} enrolments need family contact`;
  return total === 1 ? '1 pending enrolment' : `${total} pending enrolments`;
}
