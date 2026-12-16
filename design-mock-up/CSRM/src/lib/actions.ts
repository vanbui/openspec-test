import { TODAY } from './format';
import { nextSeq } from './store';
import { residual } from './domain';
import type { AssessmentRequest, DB, Level, NotificationKind, Question, Risk, TreatmentStatus } from './types';

/*
  Workflow actions. Each takes a draft copy of the data (see store.mutate)
  and changes it the way the real backend would, including notifications.
*/

const now = () => new Date(TODAY.getTime() + (Date.now() % 3_600_000)).toISOString();
const iso = (days: number) => {
  const x = new Date(TODAY);
  x.setDate(x.getDate() + days);
  return x.toISOString();
};

export function notify(d: DB, personId: string | null | undefined, kind: NotificationKind, text: string, href: string) {
  if (!personId) return;
  d.notifications.unshift({ id: `nt-${nextSeq(d)}`, personId, at: now(), kind, text, href, read: false });
}

export function log(d: DB, actorId: string, text: string, href: string) {
  d.activity.unshift({ id: `ac-${nextSeq(d)}`, at: now(), actorId, text, href });
}

const req = (d: DB, id: string) => d.requests.find((r) => r.id === id)!;
const rsk = (d: DB, id: string) => d.risks.find((r) => r.id === id)!;
const asm = (d: DB, id: string) => d.assessments.find((a) => a.id === id)!;
const qst = (d: DB, id: string) => d.questionnaires.find((q) => q.id === id)!;
const analysts = (d: DB) => d.people.filter((p) => p.role === 'analyst');

/* ---------- Requests ---------- */

export type RequestFields = Pick<
  AssessmentRequest,
  | 'title'
  | 'description'
  | 'assessmentType'
  | 'division'
  | 'businessUnit'
  | 'businessPurpose'
  | 'businessCriticality'
  | 'thirdPartyInvolvement'
  | 'thirdPartyDetails'
  | 'regulatoryRequirements'
  | 'systemIds'
  | 'assetIds'
  | 'dueDate'
>;

export function createRequest(d: DB, me: string, f: RequestFields, submit: boolean) {
  const n = nextSeq(d);
  const id = `r-${n}`;
  const number = `REQ-0${151 + d.requests.filter((r) => Number(r.number.slice(4)) > 150).length}`;
  d.requests.unshift({
    ...f,
    id,
    number,
    requestorId: me,
    analystId: null,
    createdAt: now(),
    updatedAt: now(),
    submittedDate: null,
    status: 'DRAFT',
    notes: [],
    files: [],
    questionnaireId: null,
    assessmentId: null,
  });
  if (submit) submitRequest(d, id, me);
  else log(d, me, `saved ${number} as a draft`, `/app/requests/${id}`);
  return id;
}

export function updateRequest(d: DB, id: string, f: Partial<RequestFields>) {
  Object.assign(req(d, id), f, { updatedAt: now() });
}

export function submitRequest(d: DB, id: string, me: string) {
  const r = req(d, id);
  r.status = 'SUBMITTED';
  r.submittedDate = now();
  r.updatedAt = now();
  r.infoRequested = null;
  log(d, me, `submitted ${r.number}`, `/app/review/requests/${id}`);
  const target = r.analystId ? [r.analystId] : analysts(d).map((a) => a.id);
  target.forEach((a) => notify(d, a, 'submitted', `${r.number} was submitted and is waiting for pick-up.`, `/app/review/requests/${id}`));
}

export function returnToDraft(d: DB, id: string, me: string, reason: string) {
  const r = req(d, id);
  r.status = 'DRAFT';
  r.updatedAt = now();
  r.infoRequested = reason;
  r.notes.push({ id: `n-${nextSeq(d)}`, authorId: me, at: now(), body: `Returned to draft: ${reason}` });
  if (me !== r.requestorId)
    notify(d, r.requestorId, 'returned', `${r.number} was returned to you for more information.`, `/app/requests/${id}`);
  log(d, me, `returned ${r.number} to draft`, `/app/requests/${id}`);
}

export function addNote(d: DB, id: string, me: string, body: string) {
  const r = req(d, id);
  r.notes.push({ id: `n-${nextSeq(d)}`, authorId: me, at: now(), body });
  r.updatedAt = now();
  const to = me === r.requestorId ? r.analystId : r.requestorId;
  notify(d, to, 'note', `New note on ${r.number}.`, me === r.requestorId ? `/app/review/requests/${id}` : `/app/requests/${id}`);
}

export function addFiles(d: DB, id: string, me: string, files: { name: string; size: number }[]) {
  const r = req(d, id);
  for (const f of files) r.files.push({ id: `f-${nextSeq(d)}`, name: f.name, size: f.size, addedBy: me, at: now() });
}

export function pickUp(d: DB, id: string, analystId: string, me: string) {
  const r = req(d, id);
  r.analystId = analystId;
  r.updatedAt = now();
  log(d, me, analystId === me ? `picked up ${r.number}` : `assigned ${r.number}`, `/app/review/requests/${id}`);
  if (analystId !== me) notify(d, analystId, 'assigned', `${r.number} was assigned to you.`, `/app/review/requests/${id}`);
}

export function returnToQueue(d: DB, id: string, me: string) {
  const r = req(d, id);
  r.analystId = null;
  log(d, me, `returned ${r.number} to the queue`, `/app/review/requests/${id}`);
}

/* ---------- Questionnaires ---------- */

const generatedQuestions = (prefix: string): Question[] => [
  { id: `${prefix}-1`, section: 'Data and privacy', text: 'What information will the change collect, store or share?', help: 'Categories, not records.', answerType: 'LONG_TEXT', required: true, proposal: 'add' },
  { id: `${prefix}-2`, section: 'Data and privacy', text: 'Where will the data be stored and processed?', answerType: 'SINGLE_SELECT', options: ['Australia only', 'Australia and overseas', 'Overseas only', 'Not sure yet'], required: true, proposal: 'add' },
  { id: `${prefix}-3`, section: 'Data and privacy', text: 'Which overseas locations?', answerType: 'TEXT', required: true, showIf: { questionId: `${prefix}-2`, equals: 'Overseas only' }, proposal: 'add' },
  { id: `${prefix}-4`, section: 'Access', text: 'How will people and the supplier sign in?', answerType: 'MULTI_SELECT', options: ['Corporate single sign-on', 'Supplier accounts', 'Multi-factor authentication', 'Shared accounts'], required: true, proposal: 'add' },
  { id: `${prefix}-5`, section: 'Access', text: 'Does the supplier need remote access to our network?', answerType: 'BOOLEAN', required: true, proposal: 'add' },
  { id: `${prefix}-6`, section: 'Resilience', text: 'What is the longest outage the business can tolerate?', answerType: 'SINGLE_SELECT', options: ['Under 1 hour', '1 to 4 hours', '4 to 24 hours', 'More than a day'], required: true, proposal: 'add' },
];

export function generateQuestionnaire(d: DB, requestId: string, me: string) {
  const r = req(d, requestId);
  const n = nextSeq(d);
  const id = `q-${n}`;
  d.questionnaires.unshift({
    id,
    number: r.number.replace('REQ', 'QST'),
    title: r.title,
    requestId,
    status: 'DRAFTING',
    generatedDate: now(),
    releasedDate: null,
    submittedDate: null,
    dueDate: null,
    questions: generatedQuestions(`g${n}`),
  });
  r.questionnaireId = id;
  r.analystId = r.analystId ?? me;
  r.generating = null;
  r.updatedAt = now();
  log(d, me, `generated a questionnaire for ${r.number}`, `/app/review/questionnaires/${id}`);
  return id;
}

export function confirmQuestion(d: DB, qid: string, questionId: string) {
  const q = qst(d, qid).questions.find((x) => x.id === questionId)!;
  q.proposal = null;
}

export function rejectQuestion(d: DB, qid: string, questionId: string) {
  const q = qst(d, qid);
  q.questions = q.questions.filter((x) => x.id !== questionId && x.showIf?.questionId !== questionId);
}

export function upsertQuestion(d: DB, qid: string, question: Question) {
  const q = qst(d, qid);
  const i = q.questions.findIndex((x) => x.id === question.id);
  if (i >= 0) q.questions[i] = question;
  else q.questions.push(question);
}

export function releaseQuestionnaire(d: DB, qid: string, me: string, dueInDays: number) {
  const q = qst(d, qid);
  const r = req(d, q.requestId);
  q.status = 'RELEASED';
  q.releasedDate = now();
  q.dueDate = iso(dueInDays);
  q.revertReason = null;
  r.status = 'QUESTIONNAIRE_IN_PROGRESS';
  r.updatedAt = now();
  notify(d, r.requestorId, 'questionnaire', `${q.number} is ready for you to answer.`, `/app/questionnaires/${qid}`);
  log(d, me, `released ${q.number}`, `/app/review/questionnaires/${qid}`);
}

export function answerQuestion(d: DB, qid: string, questionId: string, value: string | string[] | null) {
  const q = qst(d, qid).questions.find((x) => x.id === questionId)!;
  q.answer = value;
}

export function submitQuestionnaire(d: DB, qid: string, me: string) {
  const q = qst(d, qid);
  const r = req(d, q.requestId);
  q.status = 'SUBMITTED';
  q.submittedDate = now();
  r.updatedAt = now();
  notify(d, r.analystId, 'submitted', `${q.number} was submitted and is ready to review.`, `/app/review/questionnaires/${qid}`);
  log(d, me, `submitted ${q.number}`, `/app/review/questionnaires/${qid}`);
}

export function returnQuestionnaire(d: DB, qid: string, me: string, reason: string) {
  const q = qst(d, qid);
  const r = req(d, q.requestId);
  q.status = 'RELEASED';
  q.revertReason = reason;
  notify(d, r.requestorId, 'returned', `${q.number} was returned to you: ${reason}`, `/app/questionnaires/${qid}`);
  log(d, me, `returned ${q.number} to the requestor`, `/app/review/questionnaires/${qid}`);
}

/* ---------- Assessments ---------- */

export function generateAssessment(d: DB, requestId: string, me: string) {
  const r = req(d, requestId);
  const q = r.questionnaireId ? qst(d, r.questionnaireId) : null;
  if (q) q.status = 'REVIEWED';
  const n = nextSeq(d);
  const id = `as-${n}`;
  d.assessments.unshift({
    id,
    number: r.number.replace('REQ', 'RA'),
    requestId,
    status: 'DRAFT',
    stage: 'DRAFTING',
    round: 0,
    generatedDate: now(),
    approvalDate: null,
    nextReviewDate: null,
    summary: `AI draft: ${r.title} changes how ${r.systemIds.length ? 'an existing system' : 'the business'} handles ${r.assetIds.length ? 'sensitive data' : 'its information'}. Review each proposed risk before relying on this summary.`,
    overallRating: null,
    overallControlEffectiveness: 'NOT_ASSESSED',
    recommendationsSummary: '',
    reviewed: false,
    history: [{ at: now(), actorId: me, text: 'Generated an assessment draft with AI from the questionnaire answers' }],
  });
  const sys = r.systemIds[0] ?? null;
  const asset = r.assetIds[0] ?? null;
  const base = (k: number, title: string, type: string, l: Level, c: Level, rl: Level, rc: Level, statement: string): Risk => ({
    id: `k-${n}-${k}`,
    number: `RSK-${400 + n % 100 + k}`,
    assessmentId: id,
    title,
    riskStatement: statement,
    riskCause: '',
    potentialImpact: '',
    riskTypeId: type,
    systemId: sys,
    assetId: asset,
    inherentL: l,
    inherentC: c,
    residualL: rl,
    residualC: rc,
    residualRationale: '',
    velocity: 'MODERATE',
    ownerId: null,
    executiveId: null,
    identifiedDate: now(),
    targetDate: null,
    closureDate: null,
    treatmentAction: null,
    decision: null,
    executiveDecision: null,
    reviewDate: null,
    treatmentPlan: '',
    treatmentOwnerId: null,
    treatmentResolveDate: null,
    treatmentStatus: null,
    progressNotes: [],
    controls: [],
    contestPoints: [],
    aiProposed: true,
    withdrawn: false,
    history: [{ at: now(), actorId: me, text: 'Proposed by AI' }],
  });
  d.risks.push(
    base(1, 'Offline data on lost devices', 'rt-leak', 3, 4, 2, 4, 'Jobs and photos cached on a lost or stolen device could be read by whoever finds it.'),
    base(2, 'Stale job data causes unsafe work', 'rt-outage', 2, 4, 2, 3, 'Crews working offline could act on a job that was changed or cancelled.'),
    base(3, 'Sync conflicts overwrite safety checks', 'rt-config', 2, 3, 2, 2, 'Two devices editing one job could overwrite a completed safety check.'),
  );
  r.assessmentId = id;
  r.status = 'RISK_ASSESSMENT_DRAFTED';
  r.generating = null;
  r.updatedAt = now();
  log(d, me, `generated an assessment draft for ${r.number}`, `/app/review/assessments/${id}`);
  return id;
}

export function updateAssessment(d: DB, id: string, f: Partial<Pick<import('./types').Assessment, 'summary' | 'recommendationsSummary' | 'overallRating' | 'overallControlEffectiveness' | 'nextReviewDate'>>) {
  const a = asm(d, id);
  Object.assign(a, f);
  if (a.status === 'DRAFT') a.status = 'IN_REVIEW';
  a.reviewed = false;
}

export function confirmRisk(d: DB, riskId: string, me: string) {
  const r = rsk(d, riskId);
  r.aiProposed = false;
  r.history.unshift({ at: now(), actorId: me, text: 'Confirmed the AI-proposed risk' });
  asm(d, r.assessmentId).reviewed = false;
}

export function withdrawRisk(d: DB, riskId: string, me: string, reason: string) {
  const r = rsk(d, riskId);
  r.withdrawn = true;
  r.aiProposed = false;
  r.history.unshift({ at: now(), actorId: me, text: `Withdrew the risk: ${reason}` });
}

export function reinstateRisk(d: DB, riskId: string, me: string) {
  const r = rsk(d, riskId);
  r.withdrawn = false;
  r.history.unshift({ at: now(), actorId: me, text: 'Reinstated the risk' });
}

export function updateRisk(d: DB, riskId: string, me: string, f: Partial<Risk>, what = 'Edited the risk') {
  const r = rsk(d, riskId);
  Object.assign(r, f);
  r.history.unshift({ at: now(), actorId: me, text: what });
  const a = asm(d, r.assessmentId);
  if (a.stage === 'DRAFTING') a.reviewed = false;
}

export function addRisk(d: DB, assessmentId: string, me: string, f: Partial<Risk> & Pick<Risk, 'title' | 'riskStatement' | 'riskTypeId'>) {
  const n = nextSeq(d);
  const id = `k-${n}`;
  d.risks.push({
    id,
    number: `RSK-${n}`,
    assessmentId,
    riskCause: '',
    potentialImpact: '',
    systemId: null,
    assetId: null,
    inherentL: 3,
    inherentC: 3,
    residualL: 2,
    residualC: 3,
    residualRationale: '',
    velocity: 'MODERATE',
    ownerId: null,
    executiveId: null,
    identifiedDate: now(),
    targetDate: null,
    closureDate: null,
    treatmentAction: null,
    decision: null,
    executiveDecision: null,
    reviewDate: null,
    treatmentPlan: '',
    treatmentOwnerId: null,
    treatmentResolveDate: null,
    treatmentStatus: null,
    progressNotes: [],
    controls: [],
    contestPoints: [],
    aiProposed: false,
    withdrawn: false,
    history: [{ at: now(), actorId: me, text: 'Added the risk' }],
    ...f,
  });
  asm(d, assessmentId).reviewed = false;
  return id;
}

export function markReviewed(d: DB, id: string, me: string) {
  const a = asm(d, id);
  a.reviewed = true;
  a.status = 'IN_REVIEW';
  a.history.unshift({ at: now(), actorId: me, text: 'Marked the assessment reviewed' });
}

export function submitFinal(d: DB, id: string, me: string) {
  const a = asm(d, id);
  const r = req(d, a.requestId);
  a.stage = 'ACCEPTANCE_ROUND';
  a.round += 1;
  a.history.unshift({ at: now(), actorId: me, text: `Submitted the final assessment: acceptance round ${a.round} opened` });
  r.status = 'UNDER_REVIEW';
  r.updatedAt = now();
  const risks = d.risks.filter((k) => k.assessmentId === id && !k.withdrawn);
  const owners = new Set(risks.map((k) => (residual(k) === 'Critical' ? k.executiveId : k.ownerId)).filter(Boolean) as string[]);
  owners.forEach((p) => notify(d, p, 'decision', `${a.number} needs your decision.`, `/app/assessments/${id}?decide=1`));
  const execs = new Set(risks.filter((k) => residual(k) === 'High').map((k) => k.executiveId).filter(Boolean) as string[]);
  execs.forEach((p) => !owners.has(p) && notify(d, p, 'decision', `${a.number} needs your approval on High risks.`, `/app/assessments/${id}?decide=1`));
  log(d, me, `opened acceptance round ${a.round} on ${a.number}`, `/app/review/assessments/${id}`);
}

export function recallRound(d: DB, id: string, me: string, reason: string) {
  const a = asm(d, id);
  a.stage = 'DRAFTING';
  a.reviewed = false;
  a.history.unshift({ at: now(), actorId: me, text: `Recalled acceptance round ${a.round}: ${reason}` });
  log(d, me, `recalled acceptance round ${a.round} on ${a.number}`, `/app/review/assessments/${id}`);
}

export function recordDecision(
  d: DB,
  riskId: string,
  me: string,
  action: 'ACCEPT' | 'TREAT',
  rationale: string,
  plan?: { treatmentPlan: string; treatmentOwnerId: string; treatmentResolveDate: string },
) {
  const r = rsk(d, riskId);
  r.decision = { by: me, at: now(), action, rationale };
  // A fresh decision after a send-back starts the approval again
  r.executiveDecision = null;
  if (action === 'TREAT' && plan) Object.assign(r, plan);
  if (action === 'ACCEPT') r.reviewDate = iso(365);
  r.history.unshift({ at: now(), actorId: me, text: `${action === 'ACCEPT' ? 'Accepted' : 'Chose to treat'} the risk` });
  const a = asm(d, r.assessmentId);
  log(d, me, `${action === 'ACCEPT' ? 'accepted' : 'chose to treat'} ${r.number} on ${a.number}`, `/app/review/assessments/${a.id}`);
}

export function approveDecision(d: DB, riskId: string, me: string, approved: boolean, rationale: string) {
  const r = rsk(d, riskId);
  r.executiveDecision = { by: me, at: now(), approved, rationale };
  if (!approved) {
    r.decision = null;
    notify(d, r.ownerId, 'decision', `${r.number}: the executive approver asked you to decide again.`, `/app/assessments/${r.assessmentId}?decide=1&risk=${r.id}`);
  }
  r.history.unshift({ at: now(), actorId: me, text: approved ? 'Approved the decision' : 'Asked the risk owner to decide again' });
}

export function raiseContest(d: DB, riskId: string, me: string, field: string, reason: string) {
  const r = rsk(d, riskId);
  r.contestPoints.push({ id: `cp-${nextSeq(d)}`, raisedBy: me, at: now(), field, reason, status: 'OPEN' });
  const a = asm(d, r.assessmentId);
  const rq = req(d, a.requestId);
  notify(d, rq.analystId, 'returned', `A contest point was raised on ${r.number}.`, `/app/review/assessments/${a.id}`);
}

export function answerContest(d: DB, riskId: string, cpId: string, me: string, reply: string, resolve: boolean) {
  const r = rsk(d, riskId);
  const cp = r.contestPoints.find((c) => c.id === cpId)!;
  cp.reply = reply;
  cp.status = resolve ? 'RESOLVED' : 'ANSWERED';
  notify(d, cp.raisedBy, 'note', `Your contest point on ${r.number} was ${resolve ? 'resolved' : 'answered'}.`, `/app/assessments/${r.assessmentId}`);
}

export function releaseAndClose(d: DB, id: string, me: string) {
  const a = asm(d, id);
  const r = req(d, a.requestId);
  a.stage = 'RELEASED';
  a.status = 'APPROVED';
  a.approvalDate = now();
  a.nextReviewDate = iso(365);
  a.history.unshift({ at: now(), actorId: me, text: 'Released the assessment and closed the request' });
  r.status = 'CLOSED';
  r.updatedAt = now();
  for (const k of d.risks.filter((x) => x.assessmentId === id && !x.withdrawn)) {
    if (k.decision?.action === 'TREAT' && !k.treatmentStatus) k.treatmentStatus = 'NOT_STARTED';
  }
  const people = new Set([r.requestorId, ...d.risks.filter((k) => k.assessmentId === id).flatMap((k) => [k.ownerId, k.executiveId, k.treatmentOwnerId])].filter(Boolean) as string[]);
  people.forEach((p) => notify(d, p, 'released', `${a.number} has been released.`, `/app/assessments/${id}`));
  log(d, me, `released ${a.number} and closed ${r.number}`, `/app/review/assessments/${id}`);
}

/* ---------- After release ---------- */

export function setTreatment(d: DB, riskId: string, me: string, status: TreatmentStatus, note?: string) {
  const r = rsk(d, riskId);
  r.treatmentStatus = status;
  if (note) r.progressNotes.push({ id: `pn-${nextSeq(d)}`, authorId: me, at: now(), body: note });
  r.history.unshift({ at: now(), actorId: me, text: `Set the treatment to ${status.replace('_', ' ').toLowerCase()}` });
  log(d, me, `updated the treatment on ${r.number}`, `/app/risks/${riskId}`);
}

export function addProgressNote(d: DB, riskId: string, me: string, body: string) {
  rsk(d, riskId).progressNotes.push({ id: `pn-${nextSeq(d)}`, authorId: me, at: now(), body });
}

export function closeRisk(d: DB, riskId: string, me: string, reason: string) {
  const r = rsk(d, riskId);
  r.closureDate = now();
  r.history.unshift({ at: now(), actorId: me, text: `Closed the risk: ${reason}` });
}

export function reopenRisk(d: DB, riskId: string, me: string, reason: string) {
  const r = rsk(d, riskId);
  r.closureDate = null;
  r.history.unshift({ at: now(), actorId: me, text: `Reopened the risk: ${reason}` });
}

export function confirmReview(d: DB, riskId: string, me: string) {
  const r = rsk(d, riskId);
  r.reviewDate = iso(365);
  r.history.unshift({ at: now(), actorId: me, text: 'Confirmed the accepted decision for another year' });
}

/* ---------- Notifications ---------- */

export function markRead(d: DB, id: string) {
  const n = d.notifications.find((x) => x.id === id);
  if (n) n.read = true;
}

export function markAllRead(d: DB, personId: string) {
  d.notifications.forEach((n) => n.personId === personId && (n.read = true));
}
