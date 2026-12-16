import type { Assessment, DB, Person } from '@/lib/types';

/** Participants see an assessment once security has submitted it: the requestor, and anyone with a part on one of its risks */
export function participantRole(db: DB, a: Assessment, me: Person) {
  const r = db.requests.find((x) => x.id === a.requestId);
  const risks = db.risks.filter((k) => k.assessmentId === a.id && !k.withdrawn);
  const parts: string[] = [];
  if (r?.requestorId === me.id) parts.push('Requestor');
  const own = risks.filter((k) => k.ownerId === me.id).length;
  const ex = risks.filter((k) => k.executiveId === me.id).length;
  const tr = risks.filter((k) => k.treatmentOwnerId === me.id).length;
  if (own) parts.push(`Risk owner (${own})`);
  if (ex) parts.push(`Executive approver (${ex})`);
  if (tr) parts.push(`Treatment owner (${tr})`);
  return parts;
}

export function canSee(db: DB, a: Assessment, me: Person) {
  if (me.role === 'analyst') return true;
  return a.stage !== 'DRAFTING' && participantRole(db, a, me).length > 0;
}
