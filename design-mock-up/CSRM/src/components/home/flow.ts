import type { Rating } from '@/components/ui/badge';
import { isReleasedRisk, journey, person, risksAwaiting, treatmentState, type Journey } from '@/lib/domain';
import { daysFromToday } from '@/lib/format';
import type { WorkItem } from '@/lib/work';
import type { Assessment, AssessmentRequest, DB, Person, Questionnaire, Risk } from '@/lib/types';

/*
  Home's view of the pipeline. Everything here is derived from the journey
  (domain.ts) and the viewer's work list (work.ts); nothing is stored.
*/

/** The four live stages: journey steps 1 to 4. Draft is private, Closed is finished. */
export const lanes = ['Intake', 'Questionnaire', 'Assessment', 'Acceptance'] as const;
export type LaneName = (typeof lanes)[number];

const firstName = (p?: Person) => p?.name.split(' ')[0] ?? 'someone';

function parts(db: DB, r: AssessmentRequest): { q?: Questionnaire; a?: Assessment } {
  return {
    q: r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined,
    a: r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : undefined,
  };
}

/** When the acceptance round opened, read from the assessment's own history */
function roundOpened(a: Assessment | undefined) {
  const hits = (a?.history ?? []).filter((h) => /acceptance round \d+ opened/i.test(h.text)).map((h) => h.at);
  return hits.sort().at(-1) ?? null;
}

/** When the request entered its current journey step */
export function stepSince(db: DB, r: AssessmentRequest, j: Journey): string | null {
  const { q, a } = parts(db, r);
  if (j.index === 0) return r.createdAt;
  if (j.index === 1) return r.submittedDate;
  if (j.index === 2) return q?.generatedDate ?? r.updatedAt;
  if (j.index === 3) return a?.generatedDate ?? q?.submittedDate ?? r.updatedAt;
  if (j.index === 4) return roundOpened(a) ?? r.updatedAt;
  return a?.approvalDate ?? r.updatedAt;
}

/** When whoever holds it now received it */
export function holderSince(db: DB, r: AssessmentRequest, j: Journey): string | null {
  const { q } = parts(db, r);
  if (j.index === 0) return r.updatedAt;
  if (j.index === 2 && q) {
    if (q.status === 'RELEASED') return q.releasedDate ?? q.generatedDate;
    if (q.status === 'SUBMITTED') return q.submittedDate ?? q.generatedDate;
  }
  return stepSince(db, r, j);
}

/** Whole days since a date, never negative */
export function daysSince(iso: string | null) {
  return iso ? Math.max(0, -daysFromToday(iso)) : null;
}

/** Record numbers that belong to one request: its own, its questionnaire's, its assessment's */
function numbersOf(db: DB, r: AssessmentRequest) {
  const { q, a } = parts(db, r);
  return [r.number, q?.number, a?.number].filter(Boolean) as string[];
}

/** Deciding happens on the focused decision desk */
export function withDecideLinks(work: WorkItem[]): WorkItem[] {
  return work.map((w) => (w.key.startsWith('a-') ? { ...w, href: `${w.href}?decide=1` } : w));
}

/* ---------- Analyst: the Flow board ---------- */

export type FlowCard = {
  id: string;
  r: AssessmentRequest;
  j: Journey;
  /** 0 Intake, 1 Questionnaire, 2 Assessment, 3 Acceptance */
  lane: number;
  requestor: string;
  /** "With you", "With Priya", "With the owners", "Unassigned" */
  holder: string;
  /** Waits on the signed-in analyst */
  mine: boolean;
  unassigned: boolean;
  since: string | null;
  work: WorkItem | null;
  /** Null until an assessment exists */
  assessment: Assessment | null;
  rating: Rating | null;
  href: string;
};

export function flowCards(db: DB, me: Person, work: WorkItem[]): FlowCard[] {
  const out: FlowCard[] = [];
  for (const r of db.requests) {
    const j = journey(db, r);
    if (j.index < 1 || j.index > 4) continue;
    const { a } = parts(db, r);
    const nums = numbersOf(db, r);
    const w = work.find((x) => nums.includes(x.number)) ?? null;
    const unassigned = !r.analystId;
    const mine = !!w || (j.holder === 'analyst' && r.analystId === me.id);
    const holder = mine
      ? 'With you'
      : j.holder === 'analyst'
        ? unassigned
          ? 'Unassigned'
          : `With ${firstName(person(db, r.analystId))}`
        : j.holder === 'requestor'
          ? `With ${firstName(person(db, r.requestorId))}`
          : 'With the owners';
    out.push({
      id: r.id,
      r,
      j,
      lane: j.index - 1,
      requestor: person(db, r.requestorId)?.name ?? 'Unknown',
      holder,
      mine,
      unassigned,
      since: stepSince(db, r, j),
      work: w,
      assessment: a ?? null,
      rating: a?.overallRating ?? null,
      href: `/app/review/requests/${r.id}`,
    });
  }
  const due = (c: FlowCard) => c.r.dueDate ?? '9999';
  return out.sort((x, y) => Number(y.mine) - Number(x.mine) || due(x).localeCompare(due(y)));
}

/** Work that is not a card on the board (the analyst's own drafts, risks and treatments) */
export function offBoardWork(db: DB, cards: FlowCard[], work: WorkItem[]) {
  const onBoard = new Set(cards.map((c) => c.work?.key).filter(Boolean));
  return work.filter((w) => !onBoard.has(w.key));
}

/* ---------- Requestor, risk owner, executive approver: the Tracker ---------- */

export type Tracked = {
  r: AssessmentRequest;
  j: Journey;
  mine: boolean;
  work: WorkItem | null;
  holder: string;
  since: string | null;
  next: string;
};

function nextFor(db: DB, r: AssessmentRequest, j: Journey): string {
  const { q, a } = parts(db, r);
  if (j.index === 0) return r.infoRequested ? 'Add what security asked for' : 'Submit it to security';
  if (j.index === 1) return r.analystId ? 'Security prepares your questionnaire' : 'An analyst picks it up';
  if (j.index === 2) {
    if (q?.status === 'DRAFTING') return 'You answer the questionnaire';
    if (q?.status === 'RELEASED') return 'Security reviews your answers';
    return 'Security drafts the assessment';
  }
  if (j.index === 3) {
    if (!a) return 'Security drafts the assessment';
    return a.stage === 'RESPONSE_ROUND' ? 'Security finalises the assessment' : 'Risk owners decide each risk';
  }
  if (j.index === 4) return 'Security releases the assessment';
  return 'Nothing more to do';
}

export type Tracker = {
  /** The one thing that needs the viewer most */
  hero: WorkItem | null;
  /** Risks to decide, when the hero is an acceptance round */
  heroRisks: Risk[];
  heroAssessment: Assessment | null;
  others: WorkItem[];
  requests: Tracked[];
  released: { a: Assessment; r: AssessmentRequest }[];
  treatments: Risk[];
};

export function trackerFor(db: DB, me: Person, rawWork: WorkItem[]): Tracker {
  const work = withDecideLinks(rawWork);
  // Decisions lead: other people are waiting on them
  const hero = work.find((w) => w.key.startsWith('a-')) ?? work[0] ?? null;
  const heroAssessment = hero?.key.startsWith('a-') ? (db.assessments.find((a) => a.id === hero.key.slice(2)) ?? null) : null;
  const heroRisks = heroAssessment ? risksAwaiting(db, me.id).filter((k) => k.assessmentId === heroAssessment.id) : [];

  const awaitingIds = new Set(risksAwaiting(db, me.id).map((k) => k.assessmentId));
  const requests: Tracked[] = db.requests
    .filter((r) => r.requestorId === me.id)
    .map((r) => ({ r, j: journey(db, r) }))
    .filter(({ j }) => j.index < 5)
    .map(({ r, j }) => {
      const nums = numbersOf(db, r);
      const w = work.find((x) => nums.includes(x.number)) ?? null;
      const mine = !!w || j.holder === 'requestor' || (!!r.assessmentId && awaitingIds.has(r.assessmentId));
      const holder = mine
        ? 'With you'
        : j.holder === 'analyst'
          ? r.analystId
            ? `With ${firstName(person(db, r.analystId))} in security`
            : 'With security'
          : 'With the risk owners';
      return { r, j, mine, work: w, holder, since: holderSince(db, r, j), next: nextFor(db, r, j) };
    })
    .sort((x, y) => Number(y.mine) - Number(x.mine) || y.j.index - x.j.index);

  const released = db.assessments
    .filter((a) => a.stage === 'RELEASED')
    .map((a) => ({ a, r: db.requests.find((x) => x.id === a.requestId)! }))
    .filter(
      ({ a, r }) =>
        r.requestorId === me.id ||
        db.risks.some((k) => k.assessmentId === a.id && [k.ownerId, k.executiveId, k.treatmentOwnerId].includes(me.id)),
    )
    .sort((x, y) => (y.a.approvalDate ?? '').localeCompare(x.a.approvalDate ?? ''))
    .slice(0, 6);

  const treatments = db.risks
    .filter((k) => k.treatmentOwnerId === me.id && isReleasedRisk(db, k) && !k.closureDate && treatmentState(k) && treatmentState(k) !== 'COMPLETE')
    .sort((x, y) => (x.treatmentResolveDate ?? '9999').localeCompare(y.treatmentResolveDate ?? '9999'));

  return { hero, heroRisks, heroAssessment, others: work.filter((w) => w !== hero), requests, released, treatments };
}
