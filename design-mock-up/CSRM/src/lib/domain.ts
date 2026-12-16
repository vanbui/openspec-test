import type { Rating, Tone } from '@/components/ui/badge';
import type {
  Assessment,
  AssessmentRequest,
  DB,
  Effectiveness,
  Level,
  Person,
  Questionnaire,
  Question,
  Risk,
  TreatmentStatus,
} from './types';
import { daysFromToday } from './format';

/* ---------- Rating scale (from apps/backend/src/csrm/risk-scale.ts) ---------- */

export const likelihoodLabels = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const;
export const consequenceLabels = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'] as const;

export function ratingFor(l: Level, c: Level): Rating {
  const s = l * c;
  if (s >= 20) return 'Critical';
  if (s >= 10) return 'High';
  if (s >= 5) return 'Moderate';
  return 'Low';
}

export const residual = (r: Risk) => ratingFor(r.residualL, r.residualC);
export const inherent = (r: Risk) => ratingFor(r.inherentL, r.inherentC);

/* ---------- Labels ---------- */

export const typeLabel = { BAU: 'BAU', PROJECT: 'Project', OTHER: 'Other' } as const;
export const critLabel = { LOW: 'Low', MODERATE: 'Moderate', HIGH: 'High', CRITICAL: 'Critical' } as const;
export const classLabel = {
  PUBLIC: 'Public',
  INTERNAL: 'Internal',
  RESTRICTED: 'Restricted',
  CRITICAL_INFRASTRUCTURE_SENSITIVE: 'Critical infrastructure sensitive',
} as const;
export const effLabel: Record<Effectiveness, string> = {
  EFFECTIVE: 'Effective',
  PARTIALLY_EFFECTIVE: 'Partly effective',
  INEFFECTIVE: 'Ineffective',
  NOT_ASSESSED: 'Not assessed',
};
export const treatmentLabel: Record<TreatmentStatus, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  OVERDUE: 'Overdue',
  COMPLETE: 'Complete',
};
export const treatmentTone: Record<TreatmentStatus, Tone> = {
  NOT_STARTED: 'neutral',
  IN_PROGRESS: 'info',
  OVERDUE: 'danger',
  COMPLETE: 'success',
};
export const velocityLabel = { LOW: 'Low', MODERATE: 'Moderate', HIGH: 'High', VERY_HIGH: 'Very high' } as const;
export const controlStatusLabel = {
  EXISTING: 'Existing',
  PLANNED: 'Planned',
  IMPLEMENTED: 'Implemented',
  RETIRED: 'Retired',
} as const;

export function personName(db: DB, id: string | null | undefined) {
  if (!id) return '—';
  return db.people.find((p) => p.id === id)?.name ?? '—';
}
export function person(db: DB, id: string | null | undefined): Person | undefined {
  return id ? db.people.find((p) => p.id === id) : undefined;
}

/* ---------- One journey for every request ----------
   Today the product shows a 7-value request status, a 10-step lifecycle,
   an 8-value queue stage and a 4+5 assessment status/stage. The redesign
   shows one six-step journey everywhere, plus who holds the work now.        */

export const journeySteps = ['Draft', 'Intake', 'Questionnaire', 'Assessment', 'Acceptance', 'Closed'] as const;
export type JourneyStep = (typeof journeySteps)[number];
export type Holder = 'requestor' | 'analyst' | 'participants' | 'none';

export type Journey = {
  index: number;
  step: JourneyStep;
  /** Short phrase for what is happening inside the step */
  detail: string;
  holder: Holder;
  tone: Tone;
};

export function journey(db: DB, r: AssessmentRequest): Journey {
  const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined;
  const a = r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : undefined;
  const mk = (index: number, detail: string, holder: Holder): Journey => ({
    index,
    step: journeySteps[index],
    detail,
    holder,
    tone: holder === 'analyst' ? 'warning' : holder === 'none' ? (index === 5 ? 'success' : 'neutral') : 'info',
  });

  if (r.status === 'DRAFT') return mk(0, r.infoRequested ? 'Returned for more information' : 'Not submitted', 'requestor');
  if (r.status === 'CLOSED' || r.status === 'APPROVED' || a?.stage === 'RELEASED') return mk(5, 'Assessment released', 'none');
  if (a) {
    if (a.stage === 'ACCEPTANCE_ROUND') return mk(4, `Round ${a.round} open`, 'participants');
    if (a.stage === 'RESPONSE_ROUND') return mk(3, `Response round ${a.round}`, 'participants');
    return mk(3, a.reviewed ? 'Reviewed, ready to submit' : 'Being drafted', 'analyst');
  }
  if (q) {
    if (q.status === 'DRAFTING') return mk(2, 'Being prepared', 'analyst');
    if (q.status === 'RELEASED') return mk(2, 'Waiting for answers', 'requestor');
    if (q.status === 'SUBMITTED') return mk(2, 'Answers in review', 'analyst');
    return mk(3, 'Draft to be generated', 'analyst');
  }
  if (r.generating) return mk(1, 'Questionnaire generating', 'analyst');
  return mk(1, r.analystId ? 'Picked up' : 'Waiting for pick-up', 'analyst');
}

export function holderLabel(h: Holder, viewerIsHolder: boolean) {
  if (viewerIsHolder) return 'With you';
  return {
    requestor: 'With the requestor',
    analyst: 'With security',
    participants: 'With risk owners',
    none: 'Done',
  }[h];
}

/* ---------- Risk decisions ---------- */

export type DecisionState = 'awaiting-owner' | 'awaiting-executive' | 'decided' | 'not-asked';

/** Low/Moderate: owner decides. High: owner, then executive approves. Critical: executive decides. */
export function decisionState(r: Risk, a: Assessment | undefined): DecisionState {
  if (!a || a.stage === 'DRAFTING' || a.stage === 'RESPONSE_ROUND') return 'not-asked';
  const rating = residual(r);
  if (rating === 'Critical') return r.decision ? 'decided' : 'awaiting-executive';
  if (!r.decision) return 'awaiting-owner';
  if (rating === 'High' && !r.executiveDecision) return 'awaiting-executive';
  return 'decided';
}

export function decider(r: Risk): 'owner' | 'executive' {
  return residual(r) === 'Critical' ? 'executive' : 'owner';
}

/** Which risks on an acceptance round wait for this person */
export function risksAwaiting(db: DB, personId: string) {
  return db.risks.filter((r) => {
    if (r.withdrawn) return false;
    const a = db.assessments.find((x) => x.id === r.assessmentId);
    const s = decisionState(r, a);
    if (s === 'awaiting-owner') return r.ownerId === personId;
    if (s === 'awaiting-executive') return r.executiveId === personId;
    return false;
  });
}

/* ---------- Treatments ---------- */

export function treatmentState(r: Risk): TreatmentStatus | null {
  if (!r.treatmentStatus) return null;
  if (r.treatmentStatus !== 'COMPLETE' && r.treatmentResolveDate && daysFromToday(r.treatmentResolveDate) < 0) return 'OVERDUE';
  return r.treatmentStatus;
}

export function isReleasedRisk(db: DB, r: Risk) {
  const a = db.assessments.find((x) => x.id === r.assessmentId);
  return !!a && a.stage === 'RELEASED' && !r.withdrawn;
}

/** Risks where this person has a part: owner, executive or treatment owner */
export function myRisks(db: DB, personId: string) {
  return db.risks.filter(
    (r) =>
      !r.withdrawn &&
      (r.ownerId === personId || r.executiveId === personId || r.treatmentOwnerId === personId) &&
      db.assessments.find((a) => a.id === r.assessmentId)?.stage !== 'DRAFTING',
  );
}

export function partsOn(r: Risk, personId: string) {
  const parts: string[] = [];
  if (r.ownerId === personId) parts.push('Risk owner');
  if (r.executiveId === personId) parts.push('Executive approver');
  if (r.treatmentOwnerId === personId) parts.push('Treatment owner');
  return parts;
}

/* ---------- Questionnaires ---------- */

export function visibleQuestions(q: Questionnaire): Question[] {
  return q.questions.filter((qq) => {
    if (!qq.showIf) return true;
    const dep = q.questions.find((x) => x.id === qq.showIf!.questionId);
    return dep?.answer === qq.showIf.equals;
  });
}

export function isAnswered(q: Question) {
  if (Array.isArray(q.answer)) return q.answer.length > 0;
  return q.answer !== null && q.answer !== undefined && String(q.answer).trim() !== '';
}

export function progress(q: Questionnaire) {
  const vis = visibleQuestions(q);
  const req = vis.filter((x) => x.required);
  return {
    answered: vis.filter(isAnswered).length,
    total: vis.length,
    requiredLeft: req.filter((x) => !isAnswered(x)).length,
  };
}

export const questionnaireStatus: Record<Questionnaire['status'], { label: string; tone: Tone }> = {
  DRAFTING: { label: 'Being prepared', tone: 'warning' },
  RELEASED: { label: 'To answer', tone: 'info' },
  SUBMITTED: { label: 'In review', tone: 'warning' },
  REVIEWED: { label: 'Reviewed', tone: 'success' },
};

/* ---------- Assessments ---------- */

export const stageInfo: Record<Assessment['stage'], { label: string; tone: Tone }> = {
  DRAFTING: { label: 'Drafting', tone: 'warning' },
  RESPONSE_ROUND: { label: 'Response round', tone: 'info' },
  ACCEPTANCE_ROUND: { label: 'Acceptance round', tone: 'info' },
  RELEASED: { label: 'Released', tone: 'success' },
};

export function assessmentRisks(db: DB, assessmentId: string, includeWithdrawn = false) {
  return db.risks.filter((r) => r.assessmentId === assessmentId && (includeWithdrawn || !r.withdrawn));
}

export function highestRating(risks: Risk[]): Rating | null {
  const order: Rating[] = ['Low', 'Moderate', 'High', 'Critical'];
  let best = -1;
  for (const r of risks) best = Math.max(best, order.indexOf(residual(r)));
  return best >= 0 ? order[best] : null;
}

/** What still blocks submitting the final assessment */
export function readiness(db: DB, a: Assessment) {
  const rs = assessmentRisks(db, a.id);
  const items = [
    { key: 'ai', label: 'Every AI-proposed risk confirmed or withdrawn', done: rs.every((r) => !r.aiProposed), count: rs.filter((r) => r.aiProposed).length },
    { key: 'owner', label: 'Every risk has a risk owner', done: rs.every((r) => !!r.ownerId), count: rs.filter((r) => !r.ownerId).length },
    {
      key: 'exec',
      label: 'High and Critical risks have an executive approver',
      done: rs.every((r) => !['High', 'Critical'].includes(residual(r)) || !!r.executiveId),
      count: rs.filter((r) => ['High', 'Critical'].includes(residual(r)) && !r.executiveId).length,
    },
    { key: 'summary', label: 'Summary and recommendations written', done: !!a.summary.trim() && !!a.recommendationsSummary.trim(), count: 0 },
  ];
  return { items, ready: items.every((i) => i.done), risks: rs };
}

/* ---------- Alerts (derived) ---------- */

export type Alert = {
  id: string;
  kind: 'Treatment overdue' | 'Treatment due soon' | 'Request overdue' | 'Request due soon' | 'Decision review due' | 'Critical risk not treated' | 'Ineffective control';
  urgency: 'Overdue' | 'Due soon' | 'Needs attention';
  rating: Rating | null;
  record: string;
  recordTitle: string;
  href: string;
  date: string | null;
};

export function deriveAlerts(db: DB): Alert[] {
  const out: Alert[] = [];
  for (const r of db.risks) {
    if (!isReleasedRisk(db, r) || r.closureDate) continue;
    const t = treatmentState(r);
    if (t === 'OVERDUE') out.push({ id: `a-to-${r.id}`, kind: 'Treatment overdue', urgency: 'Overdue', rating: residual(r), record: r.number, recordTitle: r.title, href: `/app/risks/${r.id}`, date: r.treatmentResolveDate });
    else if ((t === 'IN_PROGRESS' || t === 'NOT_STARTED') && r.treatmentResolveDate && daysFromToday(r.treatmentResolveDate) <= 14)
      out.push({ id: `a-ts-${r.id}`, kind: 'Treatment due soon', urgency: 'Due soon', rating: residual(r), record: r.number, recordTitle: r.title, href: `/app/risks/${r.id}`, date: r.treatmentResolveDate });
    if (r.decision?.action === 'ACCEPT' && r.reviewDate && daysFromToday(r.reviewDate) <= 14)
      out.push({ id: `a-dr-${r.id}`, kind: 'Decision review due', urgency: daysFromToday(r.reviewDate) < 0 ? 'Overdue' : 'Due soon', rating: residual(r), record: r.number, recordTitle: r.title, href: `/app/risks/${r.id}`, date: r.reviewDate });
    if (residual(r) === 'Critical' && t !== 'COMPLETE' && t !== 'IN_PROGRESS')
      out.push({ id: `a-ct-${r.id}`, kind: 'Critical risk not treated', urgency: 'Needs attention', rating: 'Critical', record: r.number, recordTitle: r.title, href: `/app/risks/${r.id}`, date: null });
    if (r.controls.some((c) => c.effectiveness === 'INEFFECTIVE'))
      out.push({ id: `a-ic-${r.id}`, kind: 'Ineffective control', urgency: 'Needs attention', rating: residual(r), record: r.number, recordTitle: r.title, href: `/app/risks/${r.id}`, date: null });
  }
  for (const r of db.requests) {
    if (!r.dueDate || ['DRAFT', 'CLOSED', 'APPROVED'].includes(r.status)) continue;
    const n = daysFromToday(r.dueDate);
    if (n < 0) out.push({ id: `a-ro-${r.id}`, kind: 'Request overdue', urgency: 'Overdue', rating: null, record: r.number, recordTitle: r.title, href: `/app/review/requests/${r.id}`, date: r.dueDate });
    else if (n <= 7) out.push({ id: `a-rs-${r.id}`, kind: 'Request due soon', urgency: 'Due soon', rating: null, record: r.number, recordTitle: r.title, href: `/app/review/requests/${r.id}`, date: r.dueDate });
  }
  const rank = { Overdue: 0, 'Due soon': 1, 'Needs attention': 2 };
  return out.sort((x, y) => rank[x.urgency] - rank[y.urgency] || (x.date ?? '9').localeCompare(y.date ?? '9'));
}

/* ---------- Analyst queue ---------- */

export function analystQueue(db: DB) {
  return db.requests
    .filter((r) => r.status !== 'DRAFT')
    .map((r) => ({ r, j: journey(db, r) }));
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toFixed(1)} MB`;
}
