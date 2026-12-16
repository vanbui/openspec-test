import { journey, progress, risksAwaiting, treatmentState, decisionState, residual } from './domain';
import type { Rating } from '@/components/ui/badge';
import type { DB, Person } from './types';

/*
  "What needs you": one list of next steps for the viewer, used by Home
  and the record pages' next-step panel. Each item names one action.
*/
export type WorkItem = {
  key: string;
  kind: 'request' | 'questionnaire' | 'assessment' | 'risk';
  number: string;
  title: string;
  action: string;
  detail?: string;
  href: string;
  due?: string | null;
  rating?: Rating | null;
};

export function workFor(db: DB, me: Person): WorkItem[] {
  const out: WorkItem[] = [];

  // Requestor side (everyone has it)
  for (const r of db.requests.filter((x) => x.requestorId === me.id)) {
    const j = journey(db, r);
    if (j.index === 0)
      out.push({
        key: `r-${r.id}`,
        kind: 'request',
        number: r.number,
        title: r.title,
        action: r.infoRequested ? 'Add the missing information' : 'Finish and submit',
        detail: r.infoRequested ?? 'Draft',
        href: `/app/requests/${r.id}`,
        due: r.dueDate,
      });
  }
  for (const q of db.questionnaires) {
    const r = db.requests.find((x) => x.id === q.requestId);
    if (!r || r.requestorId !== me.id || q.status !== 'RELEASED') continue;
    const p = progress(q);
    out.push({
      key: `q-${q.id}`,
      kind: 'questionnaire',
      number: q.number,
      title: r.title,
      action: p.answered ? 'Finish the questionnaire' : 'Answer the questionnaire',
      detail: `${p.answered} of ${p.total} answered`,
      href: `/app/questionnaires/${q.id}`,
      due: q.dueDate,
    });
  }
  const awaiting = risksAwaiting(db, me.id);
  const byAssessment = new Map<string, typeof awaiting>();
  awaiting.forEach((k) => byAssessment.set(k.assessmentId, [...(byAssessment.get(k.assessmentId) ?? []), k]));
  for (const [aid, ks] of byAssessment) {
    const a = db.assessments.find((x) => x.id === aid)!;
    const r = db.requests.find((x) => x.id === a.requestId)!;
    const approving = ks.filter((k) => decisionState(k, a) === 'awaiting-executive' && residual(k) === 'High').length;
    out.push({
      key: `a-${aid}`,
      kind: 'assessment',
      number: a.number,
      title: r.title,
      action: approving === ks.length ? `Approve ${ks.length} decision${ks.length > 1 ? 's' : ''}` : `Decide ${ks.length} risk${ks.length > 1 ? 's' : ''}`,
      detail: `Acceptance round ${a.round}`,
      href: `/app/assessments/${aid}?decide=1`,
      due: null,
    });
  }
  for (const k of db.risks.filter((x) => x.treatmentOwnerId === me.id && !x.closureDate)) {
    const s = treatmentState(k);
    if (s === 'OVERDUE' || s === 'NOT_STARTED' || (s === 'IN_PROGRESS' && k.treatmentResolveDate && new Date(k.treatmentResolveDate).getTime() - Date.parse('2026-12-05') < 8 * 864e5))
      out.push({
        key: `t-${k.id}`,
        kind: 'risk',
        number: k.number,
        title: k.title,
        action: s === 'OVERDUE' ? 'Update the overdue treatment' : s === 'NOT_STARTED' ? 'Start the treatment' : 'Update the treatment',
        detail: s === 'OVERDUE' ? 'Overdue' : 'Treatment',
        href: `/app/my-risks/${k.id}`,
        due: k.treatmentResolveDate,
        rating: residual(k),
      });
  }
  for (const k of db.risks.filter((x) => x.ownerId === me.id && x.decision?.action === 'ACCEPT' && x.reviewDate && !x.closureDate)) {
    const days = (new Date(k.reviewDate!).getTime() - Date.parse('2026-12-05')) / 864e5;
    if (days <= 14)
      out.push({
        key: `dr-${k.id}`,
        kind: 'risk',
        number: k.number,
        title: k.title,
        action: 'Review your acceptance',
        detail: 'Decision review',
        href: `/app/my-risks/${k.id}`,
        due: k.reviewDate,
        rating: residual(k),
      });
  }

  if (me.role === 'analyst') {
    for (const r of db.requests.filter((x) => x.analystId === me.id && x.status !== 'DRAFT')) {
      const j = journey(db, r);
      if (j.holder !== 'analyst') continue;
      const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : null;
      const a = r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : null;
      let action = 'Generate the questionnaire';
      let href = `/app/review/requests/${r.id}`;
      let number = r.number;
      let kind: WorkItem['kind'] = 'request';
      if (q?.status === 'DRAFTING') {
        action = 'Review and release the questionnaire';
        href = `/app/review/questionnaires/${q.id}`;
        number = q.number;
        kind = 'questionnaire';
      } else if (q?.status === 'SUBMITTED') {
        action = 'Review the answers';
        href = `/app/review/questionnaires/${q.id}`;
        number = q.number;
        kind = 'questionnaire';
      } else if (a) {
        const ai = db.risks.filter((k) => k.assessmentId === a.id && k.aiProposed && !k.withdrawn).length;
        action = ai ? `Confirm ${ai} AI-proposed risk${ai > 1 ? 's' : ''}` : a.reviewed ? 'Submit the final assessment' : 'Finish and mark reviewed';
        href = `/app/review/assessments/${a.id}`;
        number = a.number;
        kind = 'assessment';
      } else if (q?.status === 'REVIEWED') {
        action = 'Generate the assessment draft';
      }
      out.push({ key: `w-${r.id}`, kind, number, title: r.title, action, detail: j.step, href, due: r.dueDate });
    }
    // Acceptance rounds with open contest points or all decided
    for (const a of db.assessments.filter((x) => x.stage === 'ACCEPTANCE_ROUND')) {
      const r = db.requests.find((x) => x.id === a.requestId)!;
      if (r.analystId !== me.id) continue;
      const ks = db.risks.filter((k) => k.assessmentId === a.id && !k.withdrawn);
      const open = ks.flatMap((k) => k.contestPoints).filter((c) => c.status === 'OPEN').length;
      const undecided = ks.filter((k) => decisionState(k, a) !== 'decided').length;
      if (open)
        out.push({ key: `cp-${a.id}`, kind: 'assessment', number: a.number, title: r.title, action: `Answer ${open} contest point${open > 1 ? 's' : ''}`, detail: `Acceptance round ${a.round}`, href: `/app/review/assessments/${a.id}`, due: r.dueDate });
      else if (!undecided)
        out.push({ key: `rel-${a.id}`, kind: 'assessment', number: a.number, title: r.title, action: 'Release and close', detail: 'Every risk decided', href: `/app/review/assessments/${a.id}`, due: r.dueDate });
    }
  }

  return out.sort((x, y) => (x.due ?? '9999').localeCompare(y.due ?? '9999'));
}
