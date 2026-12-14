import { calendarDateText } from '@/lib/format';
import type { Family, FamilyPermissions, GuardianLink } from './schema';
export const consentLabels = { AI_MARKING: 'Assisted marking', MEDIA: 'Photos and recordings', COMMUNICATION: 'Messages from the centre' } as const;
export const relationshipLabels = { PARENT: 'Parent', GUARDIAN: 'Guardian', CARER: 'Carer' } as const;
export function consentText(row: Family['consents'][number]) {
  return row.status === 'NOT_GIVEN' || !row.recordedAt ? 'Not recorded' : `${row.status === 'GIVEN' ? 'Given' : 'Withdrawn'} ${calendarDateText(row.recordedAt)}`;
}
export const isSelfParty = (email: string, can: FamilyPermissions) => Boolean(can.selfEmail && email.toLowerCase() === can.selfEmail.toLowerCase());
export function familyControls(family: Family, can: FamilyPermissions, link?: GuardianLink) {
  const learnerSelf = isSelfParty(family.student.email, can);
  return { linkSelf: learnerSelf, revokeSelf: learnerSelf || Boolean(link && isSelfParty(link.guardian.email, can)),
    consentSelf: learnerSelf || family.links.some(row => row.status === 'ACTIVE' && isSelfParty(row.guardian.email, can)) };
}
