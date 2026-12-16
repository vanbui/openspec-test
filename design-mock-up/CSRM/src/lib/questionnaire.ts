import { TODAY } from './format';
import { nextSeq } from './store';
import { log, notify } from './actions';
import type { DB, HistoryItem, Question, Questionnaire } from './types';

/*
  Questionnaire actions the shared actions file doesn't cover yet, in the same
  draft-mutation style: take a released questionnaire back for analyst review,
  remind the requestor, and ask the AI for follow-up questions.
*/

const now = () => new Date(TODAY.getTime() + (Date.now() % 3_600_000)).toISOString();
const qst = (d: DB, id: string) => d.questionnaires.find((q) => q.id === id)!;
const reqOf = (d: DB, q: Questionnaire) => d.requests.find((r) => r.id === q.requestId)!;

/** Released → back to analyst review, so questions can change. Answers so far are kept. */
export function takeBackQuestionnaire(d: DB, qid: string, me: string, reason: string) {
  const q = qst(d, qid);
  const r = reqOf(d, q);
  q.status = 'DRAFTING';
  q.dueDate = null;
  r.updatedAt = now();
  notify(d, r.requestorId, 'returned', `${q.number} was taken back by security: ${reason}`, `/app/questionnaires/${qid}`);
  log(d, me, `took ${q.number} back for analyst review`, `/app/review/questionnaires/${qid}`);
}

export function remindRequestor(d: DB, qid: string, me: string) {
  const q = qst(d, qid);
  const r = reqOf(d, q);
  notify(d, r.requestorId, 'reminder', `Reminder: ${q.number} is waiting for your answers.`, `/app/questionnaires/${qid}`);
  log(d, me, `reminded the requestor about ${q.number}`, `/app/review/questionnaires/${qid}`);
}

/* Follow-up questions the mock AI proposes, picked from a small bank by what is missing */
const bank: Omit<Question, 'id'>[] = [
  { section: 'Supplier', text: 'Where does the supplier store backups, and who can restore them?', answerType: 'LONG_TEXT', required: true, proposal: 'add' },
  { section: 'Access', text: 'How quickly is a leaver’s access removed?', answerType: 'SINGLE_SELECT', options: ['Same day', 'Within 3 days', 'Within a week', 'No set time'], required: true, proposal: 'add' },
  { section: 'Data and privacy', text: 'Will any data be used to train the supplier’s AI models?', answerType: 'BOOLEAN', required: true, proposal: 'add' },
  { section: 'Resilience', text: 'Is there a tested way to keep working if the service is down?', answerType: 'BOOLEAN', required: false, proposal: 'add' },
  { section: 'Logging', text: 'Which events are logged, and how long are logs kept?', help: 'For example: sign-ins, admin changes, data exports.', answerType: 'LONG_TEXT', required: true, proposal: 'add' },
];

export function suggestQuestions(d: DB, qid: string, me: string, instruction: string) {
  const q = qst(d, qid);
  const have = new Set(q.questions.map((x) => x.text));
  const picks = bank.filter((b) => !have.has(b.text)).slice(0, 2);
  for (const p of picks) q.questions.push({ ...p, id: `${qid}-s${nextSeq(d)}` });
  log(
    d,
    me,
    `asked the AI for follow-up questions on ${q.number}${instruction ? `: “${instruction}”` : ''}`,
    `/app/review/questionnaires/${qid}`,
  );
  return picks.length;
}

/** A readable history for the questionnaire, newest first: lifecycle dates plus logged actions */
export function questionnaireHistory(d: DB, q: Questionnaire): HistoryItem[] {
  const r = d.requests.find((x) => x.id === q.requestId);
  const analyst = r?.analystId ?? 'p-sam';
  const items: HistoryItem[] = [{ at: q.generatedDate, actorId: analyst, text: 'Generated with AI from the request and its files' }];
  if (q.releasedDate) items.push({ at: q.releasedDate, actorId: analyst, text: 'Released to the requestor' });
  if (q.submittedDate) items.push({ at: q.submittedDate, actorId: r?.requestorId ?? '', text: 'Answers submitted' });
  for (const a of d.activity) {
    if (!a.href.endsWith(`/questionnaires/${q.id}`)) continue;
    if (/^(generated a questionnaire|released|submitted)/.test(a.text)) continue;
    items.push({ at: a.at, actorId: a.actorId, text: a.text.charAt(0).toUpperCase() + a.text.slice(1) });
  }
  return items.sort((x, y) => y.at.localeCompare(x.at));
}
