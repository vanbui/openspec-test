import { ratingOrder, type Rating, type Tone } from '@/components/ui/badge';
import {
  effLabel,
  isReleasedRisk,
  journey,
  journeySteps,
  personName,
  residual,
  treatmentLabel,
  treatmentState,
  typeLabel,
  type Journey,
} from './domain';
import { daysFromToday, TODAY } from './format';
import type { AssessmentRequest, Control, ControlLink, DB, Effectiveness, Risk, TreatmentStatus } from './types';

/*
  Reports, computed in the browser from the mock store. The seven keys and
  their URLs follow the product (apps/csrm/src/features/reports/report-copy.json).
  Each report is a set of rows plus filters; the report page summarises the
  filtered rows and the records page lists them, so a count on a report and
  the list behind it can never disagree.
*/

export type ReportKey =
  | 'risk-exposure'
  | 'treatment-performance'
  | 'assessment-throughput'
  | 'control-effectiveness'
  | 'risk-trend'
  | 'cycle-times'
  | 'ai-assistance';

export type ReportDef = {
  key: ReportKey;
  title: string;
  /** The one question the report answers, in plain words */
  question: string;
  description: string;
  /** What the records page lists */
  records: string;
};

export const reportDefs: ReportDef[] = [
  {
    key: 'risk-exposure',
    title: 'Risk exposure',
    question: 'Where are we exposed today, and is it being treated?',
    description: 'Open, released risks by residual rating and treatment status, and the systems that carry the most.',
    records: 'risks',
  },
  {
    key: 'treatment-performance',
    title: 'Treatment performance',
    question: 'Are treatments landing on time?',
    description: 'Risk treatments by due state and status, including risks still under assessment, and the most overdue.',
    records: 'treatments',
  },
  {
    key: 'assessment-throughput',
    title: 'Assessment throughput',
    question: 'Is work leaving as fast as it arrives?',
    description: 'Requests submitted and assessments released each month, where open requests sit, and time from submission to release.',
    records: 'requests',
  },
  {
    key: 'control-effectiveness',
    title: 'Control effectiveness',
    question: 'Are the controls we rely on working?',
    description: 'Controls linked to open risks by implementation status and effectiveness rating.',
    records: 'control links',
  },
  {
    key: 'risk-trend',
    title: 'Risk trend',
    question: 'Is exposure rising or falling?',
    description: 'Open, released risks by residual rating at the end of each month.',
    records: 'risks',
  },
  {
    key: 'cycle-times',
    title: 'Cycle times',
    question: 'Where do requests wait?',
    description: 'How long requests spend in each step, how long open requests have waited, and the slowest.',
    records: 'requests',
  },
  {
    key: 'ai-assistance',
    title: 'AI assistance',
    question: 'Is the AI helping analysts?',
    description: 'AI runs by outcome, failed runs, and how analysts used what the AI proposed.',
    records: 'AI runs',
  },
];

export const isReportKey = (k: string): k is ReportKey => reportDefs.some((r) => r.key === k);
export const reportDef = (k: ReportKey) => reportDefs.find((r) => r.key === k)!;

/* ---------- Filters shared by a report and its records ---------- */

export type Opt = { value: string; label: string };

export type RowFilter<Row> = {
  key: string;
  label: string;
  options: Opt[];
  test: (row: Row, value: string) => boolean;
  /** Shown as a control on the report page (the rest only arrive from a figure's link) */
  onReport?: boolean;
};

export function applyFilters<Row>(rows: Row[], filters: RowFilter<Row>[], values: Record<string, string | undefined>) {
  return filters.reduce((acc, f) => {
    const v = values[f.key];
    return v ? acc.filter((r) => f.test(r, v)) : acc;
  }, rows);
}

export function qs(values: Record<string, string | number | undefined | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function recordsHref(key: ReportKey, values: Record<string, string | number | undefined | null>) {
  return `/app/reports/${key}/records${qs(values)}`;
}

const ratingOpts: Opt[] = [...ratingOrder].reverse().map((r) => ({ value: r, label: r }));

/* ---------- Months ---------- */

export type Month = { key: string; label: string; year: string; end: Date; showYear: boolean };

export function monthKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** The last n months, oldest first; the current month ends today */
export function lastMonths(n: number): Month[] {
  const out: Month[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const first = new Date(TODAY.getFullYear(), TODAY.getMonth() - i, 1);
    const end = i === 0 ? TODAY : new Date(first.getFullYear(), first.getMonth() + 1, 0, 23, 59, 59);
    out.push({
      key: `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`,
      label: first.toLocaleString('en-AU', { month: 'short' }).replace('.', ''),
      year: String(first.getFullYear()),
      end,
      showYear: i === n - 1 || first.getMonth() === 0,
    });
  }
  return out;
}

export function monthLabel(key: string) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-AU', { month: 'long', year: 'numeric' });
}

function monthOpts(n = 12): Opt[] {
  return lastMonths(n)
    .reverse()
    .map((m) => ({ value: m.key, label: monthLabel(m.key) }));
}

/* ---------- Risk rows ---------- */

export type ExposureBucket = TreatmentStatus | 'ACCEPTED' | 'UNDECIDED';
export const exposureBuckets: { key: ExposureBucket; label: string; color: string }[] = [
  { key: 'OVERDUE', label: 'Treatment overdue', color: 'var(--danger-fg)' },
  { key: 'NOT_STARTED', label: 'Not started', color: 'var(--warning-fg)' },
  { key: 'IN_PROGRESS', label: 'In progress', color: 'var(--info-fg)' },
  { key: 'COMPLETE', label: 'Treated', color: 'var(--success-fg)' },
  { key: 'ACCEPTED', label: 'Accepted', color: 'var(--accent)' },
  { key: 'UNDECIDED', label: 'No decision', color: 'var(--muted)' },
];

export type DueState = 'OVERDUE' | 'DUE_SOON' | 'LATER' | 'NO_DATE' | 'COMPLETE';
export const dueStates: { key: DueState; label: string; color: string; tone: Tone }[] = [
  { key: 'OVERDUE', label: 'Overdue', color: 'var(--danger-fg)', tone: 'danger' },
  { key: 'DUE_SOON', label: 'Due in 14 days', color: 'var(--warning-fg)', tone: 'warning' },
  { key: 'LATER', label: 'Due later', color: 'var(--info-fg)', tone: 'info' },
  { key: 'NO_DATE', label: 'No due date', color: 'var(--muted)', tone: 'neutral' },
  { key: 'COMPLETE', label: 'Complete', color: 'var(--success-fg)', tone: 'success' },
];

export type TreatStatus = TreatmentStatus | 'NOT_TRACKED';
export const treatStatusLabel: Record<TreatStatus, string> = { ...treatmentLabel, NOT_TRACKED: 'Not tracked yet' };

export type RiskRow = {
  id: string;
  r: Risk;
  rating: Rating;
  released: boolean;
  open: boolean;
  bucket: ExposureBucket;
  due: DueState;
  tstatus: TreatStatus;
  assessmentNumber: string;
  systemName: string;
  typeName: string;
  owner: string;
  treatmentOwner: string;
  /** Released date of the risk's assessment */
  releasedAt: string | null;
};

function riskRow(db: DB, r: Risk): RiskRow {
  const a = db.assessments.find((x) => x.id === r.assessmentId);
  const t = treatmentState(r);
  const rd = r.treatmentResolveDate;
  const due: DueState =
    t === 'COMPLETE' ? 'COMPLETE' : !rd ? 'NO_DATE' : daysFromToday(rd) < 0 ? 'OVERDUE' : daysFromToday(rd) <= 14 ? 'DUE_SOON' : 'LATER';
  return {
    id: r.id,
    r,
    rating: residual(r),
    released: isReleasedRisk(db, r),
    open: !r.closureDate,
    bucket: t ?? (r.decision?.action === 'ACCEPT' ? 'ACCEPTED' : 'UNDECIDED'),
    due,
    tstatus: t ?? 'NOT_TRACKED',
    assessmentNumber: a?.number ?? '—',
    systemName: db.systems.find((s) => s.id === r.systemId)?.name ?? '—',
    typeName: db.riskTypes.find((t) => t.id === r.riskTypeId)?.name ?? '—',
    owner: personName(db, r.ownerId),
    treatmentOwner: personName(db, r.treatmentOwnerId),
    releasedAt: a?.stage === 'RELEASED' ? a.approvalDate : null,
  };
}

/** Open at the end of a month: released by then, not closed by then */
export function openAt(row: RiskRow, end: Date) {
  if (!row.releasedAt || row.r.withdrawn) return false;
  if (new Date(row.releasedAt) > end) return false;
  return !row.r.closureDate || new Date(row.r.closureDate) > end;
}

function riskFilters(db: DB, rows: RiskRow[]) {
  const used = <K extends keyof RiskRow>(k: K) => Array.from(new Set(rows.map((r) => String(r[k])))).filter((v) => v !== '—').sort();
  return {
    rating: { key: 'rating', label: 'Rating', options: ratingOpts, test: (x: RiskRow, v: string) => x.rating === v } as RowFilter<RiskRow>,
    type: {
      key: 'type',
      label: 'Risk type',
      options: db.riskTypes.filter((t) => rows.some((r) => r.r.riskTypeId === t.id)).map((t) => ({ value: t.id, label: t.name })),
      test: (x: RiskRow, v: string) => x.r.riskTypeId === v,
    } as RowFilter<RiskRow>,
    system: {
      key: 'system',
      label: 'System',
      options: db.systems.filter((s) => rows.some((r) => r.r.systemId === s.id)).map((s) => ({ value: s.id, label: s.name })),
      test: (x: RiskRow, v: string) => x.r.systemId === v,
    } as RowFilter<RiskRow>,
    owner: {
      key: 'owner',
      label: 'Risk owner',
      options: used('owner').map((n) => ({ value: n, label: n })),
      test: (x: RiskRow, v: string) => x.owner === v,
    } as RowFilter<RiskRow>,
    towner: {
      key: 'towner',
      label: 'Treatment owner',
      options: used('treatmentOwner').map((n) => ({ value: n, label: n })),
      test: (x: RiskRow, v: string) => x.treatmentOwner === v,
    } as RowFilter<RiskRow>,
  };
}

/* ---------- Request rows (throughput, cycle times) ---------- */

export const cycleStages = ['Intake', 'Questionnaire', 'Assessment'] as const;
export type CycleStage = (typeof cycleStages)[number];
export const cycleStageHelp: Record<CycleStage, string> = {
  Intake: 'Submitted until the questionnaire is released',
  Questionnaire: 'Released until the requestor submits answers',
  Assessment: 'Answers submitted until the assessment is released',
};

export type Span = { stage: CycleStage; start: string; end: string | null; days: number };

export const ageBands = [
  { key: '0-7', label: '0–7 days', min: 0, max: 7 },
  { key: '8-14', label: '8–14 days', min: 8, max: 14 },
  { key: '15-30', label: '15–30 days', min: 15, max: 30 },
  { key: '31+', label: '31 days or more', min: 31, max: Infinity },
] as const;
export const bandFor = (days: number) => ageBands.find((b) => days >= b.min && days <= b.max)!.key;

export type RequestRow = {
  id: string;
  r: AssessmentRequest;
  j: Journey;
  spans: Span[];
  current: Span | null;
  releasedAt: string | null;
  totalDays: number | null;
};

const between = (a: string, b: string | null) => Math.max(0, -daysFromToday(a) - (b ? -daysFromToday(b) : 0));

function requestRow(db: DB, r: AssessmentRequest): RequestRow {
  const q = db.questionnaires.find((x) => x.id === r.questionnaireId);
  const a = db.assessments.find((x) => x.id === r.assessmentId);
  const released = a?.stage === 'RELEASED' ? a.approvalDate : null;
  const spans: Span[] = [];
  if (r.submittedDate) {
    const qRel = q?.releasedDate ?? null;
    spans.push({ stage: 'Intake', start: r.submittedDate, end: qRel, days: between(r.submittedDate, qRel) });
    if (qRel) {
      const qSub = q?.submittedDate ?? null;
      spans.push({ stage: 'Questionnaire', start: qRel, end: qSub, days: between(qRel, qSub) });
      if (qSub) spans.push({ stage: 'Assessment', start: qSub, end: released, days: between(qSub, released) });
    }
  }
  const last = spans[spans.length - 1];
  return {
    id: r.id,
    r,
    j: journey(db, r),
    spans,
    current: last && !last.end && !released ? last : null,
    releasedAt: released,
    totalDays: released && r.submittedDate ? between(r.submittedDate, released) : null,
  };
}

/* ---------- Control rows ---------- */

export type ControlRow = {
  id: string;
  link: ControlLink;
  control: Control;
  risk: Risk;
  rating: Rating;
  released: boolean;
};

export const effectivenessSeries: { key: Effectiveness; label: string; color: string }[] = [
  { key: 'EFFECTIVE', label: effLabel.EFFECTIVE, color: 'var(--success-fg)' },
  { key: 'PARTIALLY_EFFECTIVE', label: effLabel.PARTIALLY_EFFECTIVE, color: 'var(--warning-fg)' },
  { key: 'INEFFECTIVE', label: effLabel.INEFFECTIVE, color: 'var(--danger-fg)' },
  { key: 'NOT_ASSESSED', label: effLabel.NOT_ASSESSED, color: 'var(--muted)' },
];
export const controlStatuses = [
  { key: 'EXISTING', label: 'Existing' },
  { key: 'IMPLEMENTED', label: 'Implemented' },
  { key: 'PLANNED', label: 'Planned' },
  { key: 'RETIRED', label: 'Retired' },
] as const;
export const controlTypeLabel = { PREVENTIVE: 'Preventive', DETECTIVE: 'Detective', CORRECTIVE: 'Corrective', COMPENSATING: 'Compensating' } as const;

/* ---------- AI runs (invented history for the mock) ---------- */

export type AiOperation = 'Generate questionnaire' | 'Draft assessment';
export type AiOutcome = 'Completed' | 'Failed' | 'Interrupted';
export type AiRun = {
  id: string;
  operation: AiOperation;
  subject: string;
  subjectTitle: string;
  href: string;
  at: string;
  outcome: AiOutcome;
  analyst: string;
  failure?: string;
  proposals: { accepted: number; edited: number; rejected: number; pending: number };
};

export const proposalSeries = [
  { key: 'accepted', label: 'Kept as proposed', color: 'var(--success-fg)' },
  { key: 'edited', label: 'Edited, then kept', color: 'var(--info-fg)' },
  { key: 'rejected', label: 'Rejected', color: 'var(--danger-fg)' },
  { key: 'pending', label: 'Waiting for review', color: 'var(--muted)' },
] as const;

const hash = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const hoursBefore = (iso: string, h: number) => new Date(new Date(iso).getTime() - h * 3600000).toISOString();

export function aiRuns(db: DB): AiRun[] {
  const runs: AiRun[] = [];
  for (const q of db.questionnaires) {
    const r = db.requests.find((x) => x.id === q.requestId);
    const pending = q.status === 'DRAFTING' ? q.questions.filter((x) => x.proposal).length : 0;
    const h = hash(q.id);
    runs.push({
      id: `run-${q.id}`,
      operation: 'Generate questionnaire',
      subject: q.number,
      subjectTitle: q.title,
      href: `/app/review/questionnaires/${q.id}`,
      at: q.generatedDate,
      outcome: 'Completed',
      analyst: personName(db, r?.analystId),
      proposals:
        q.status === 'DRAFTING'
          ? { accepted: 0, edited: 0, rejected: 0, pending }
          : { accepted: 5 + (h % 4), edited: h % 3, rejected: (h >> 3) % 3, pending: 0 },
    });
  }
  for (const a of db.assessments) {
    const r = db.requests.find((x) => x.id === a.requestId);
    const proposed = db.risks.filter((k) => k.assessmentId === a.id && k.aiProposed && !k.withdrawn).length;
    const h = hash(a.id);
    runs.push({
      id: `run-${a.id}`,
      operation: 'Draft assessment',
      subject: a.number,
      subjectTitle: r?.title ?? a.number,
      href: `/app/review/assessments/${a.id}`,
      at: a.generatedDate,
      outcome: 'Completed',
      analyst: personName(db, r?.analystId),
      proposals:
        a.stage === 'DRAFTING'
          ? { accepted: 1, edited: 1, rejected: 0, pending: proposed }
          : { accepted: 2 + (h % 3), edited: 1 + (h % 2), rejected: (h >> 2) % 2, pending: 0 },
    });
  }
  /* Invented failures so the failure list has something true-to-life to show */
  const q146 = db.questionnaires.find((x) => x.id === 'q-146');
  const as135 = db.assessments.find((x) => x.id === 'as-135');
  const q129 = db.questionnaires.find((x) => x.id === 'q-129');
  const none = { accepted: 0, edited: 0, rejected: 0, pending: 0 };
  if (q146)
    runs.push({ id: 'run-f1', operation: 'Generate questionnaire', subject: q146.number, subjectTitle: q146.title, href: `/app/review/questionnaires/${q146.id}`, at: hoursBefore(q146.generatedDate, 0.15), outcome: 'Failed', analyst: 'Sam Okafor', failure: 'The model did not answer within 90 seconds. Sam ran it again and it completed.', proposals: none });
  if (as135)
    runs.push({ id: 'run-f2', operation: 'Draft assessment', subject: as135.number, subjectTitle: 'HR data warehouse consolidation', href: `/app/review/assessments/${as135.id}`, at: hoursBefore(as135.generatedDate, 2), outcome: 'Interrupted', analyst: 'Sam Okafor', failure: 'Stopped because the questionnaire was reopened while the draft was being written.', proposals: none });
  if (q129)
    runs.push({ id: 'run-f3', operation: 'Generate questionnaire', subject: q129.number, subjectTitle: q129.title, href: `/app/review/questionnaires/${q129.id}`, at: hoursBefore(q129.generatedDate, 3), outcome: 'Failed', analyst: 'Mia Chen', failure: 'An attached PDF was password-protected, so it could not be read.', proposals: none });
  return runs.sort((a, b) => b.at.localeCompare(a.at));
}

export const periodOpts: Opt[] = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
];

/* ---------- One spec per report ---------- */

export type Spec =
  | { kind: 'risk'; rows: RiskRow[]; filters: RowFilter<RiskRow>[] }
  | { kind: 'request'; rows: RequestRow[]; filters: RowFilter<RequestRow>[] }
  | { kind: 'control'; rows: ControlRow[]; filters: RowFilter<ControlRow>[] }
  | { kind: 'run'; rows: AiRun[]; filters: RowFilter<AiRun>[] };

export function reportSpec(db: DB, key: ReportKey): Spec {
  switch (key) {
    case 'risk-exposure': {
      const rows = db.risks.map((r) => riskRow(db, r)).filter((x) => x.released && x.open);
      const f = riskFilters(db, rows);
      return {
        kind: 'risk',
        rows,
        filters: [
          { ...f.rating, onReport: true },
          { ...f.type, onReport: true },
          { ...f.system, onReport: true },
          {
            key: 'treatment',
            label: 'Treatment',
            options: exposureBuckets.map((b) => ({ value: b.key, label: b.label })),
            test: (x, v) => x.bucket === v,
          },
          f.owner,
        ],
      };
    }
    case 'treatment-performance': {
      const rows = db.risks
        .filter((r) => !r.withdrawn && !!r.treatmentPlan.trim() && (r.decision?.action ?? r.treatmentAction) === 'TREAT')
        .map((r) => riskRow(db, r))
        .filter((x) => x.open);
      const f = riskFilters(db, rows);
      return {
        kind: 'risk',
        rows,
        filters: [
          {
            key: 'stage',
            label: 'Assessment',
            options: [
              { value: 'released', label: 'Released' },
              { value: 'assessing', label: 'Under assessment' },
            ],
            test: (x, v) => (v === 'released' ? x.released : !x.released),
            onReport: true,
          },
          { ...f.rating, onReport: true },
          { ...f.towner, onReport: true },
          { key: 'due', label: 'Due', options: dueStates.map((d) => ({ value: d.key, label: d.label })), test: (x, v) => x.due === v },
          {
            key: 'status',
            label: 'Status',
            options: (Object.keys(treatStatusLabel) as TreatStatus[]).map((k) => ({ value: k, label: treatStatusLabel[k] })),
            test: (x, v) => x.tstatus === v,
          },
        ],
      };
    }
    case 'risk-trend': {
      const rows = db.risks.map((r) => riskRow(db, r)).filter((x) => !!x.releasedAt && !x.r.withdrawn);
      const f = riskFilters(db, rows);
      const months = lastMonths(12);
      return {
        kind: 'risk',
        rows,
        filters: [
          { ...f.type, onReport: true },
          { ...f.system, onReport: true },
          { ...f.rating },
          {
            key: 'month',
            label: 'Open at end of',
            options: monthOpts(12),
            test: (x, v) => {
              const m = months.find((mm) => mm.key === v);
              return m ? openAt(x, m.end) : false;
            },
          },
        ],
      };
    }
    case 'control-effectiveness': {
      const rows: ControlRow[] = [];
      for (const r of db.risks) {
        const a = db.assessments.find((x) => x.id === r.assessmentId);
        if (r.withdrawn || r.closureDate || !a) continue;
        r.controls.forEach((l, i) => {
          const c = db.controls.find((x) => x.id === l.controlId);
          if (c) rows.push({ id: `${r.id}-${l.controlId}-${i}`, link: l, control: c, risk: r, rating: residual(r), released: a.stage === 'RELEASED' });
        });
      }
      return {
        kind: 'control',
        rows,
        filters: [
          {
            key: 'stage',
            label: 'Assessment',
            options: [
              { value: 'released', label: 'Released' },
              { value: 'assessing', label: 'Under assessment' },
            ],
            test: (x, v) => (v === 'released' ? x.released : !x.released),
            onReport: true,
          },
          {
            key: 'ctype',
            label: 'Control type',
            options: (Object.keys(controlTypeLabel) as (keyof typeof controlTypeLabel)[]).map((k) => ({ value: k, label: controlTypeLabel[k] })),
            test: (x, v) => x.control.controlType === v,
            onReport: true,
          },
          { key: 'rating', label: 'Risk rating', options: ratingOpts, test: (x, v) => x.rating === v, onReport: true },
          { key: 'status', label: 'Status', options: controlStatuses.map((s) => ({ value: s.key, label: s.label })), test: (x, v) => x.link.status === v },
          { key: 'eff', label: 'Effectiveness', options: effectivenessSeries.map((s) => ({ value: s.key, label: s.label })), test: (x, v) => x.link.effectiveness === v },
        ],
      };
    }
    case 'assessment-throughput':
    case 'cycle-times': {
      const rows = db.requests.filter((r) => r.status !== 'DRAFT').map((r) => requestRow(db, r));
      const type: RowFilter<RequestRow> = {
        key: 'type',
        label: 'Assessment type',
        options: (Object.keys(typeLabel) as (keyof typeof typeLabel)[]).map((k) => ({ value: k, label: typeLabel[k] })),
        test: (x, v) => x.r.assessmentType === v,
        onReport: true,
      };
      if (key === 'assessment-throughput')
        return {
          kind: 'request',
          rows,
          filters: [
            type,
            { key: 'step', label: 'Journey step', options: journeySteps.slice(1).map((s) => ({ value: s, label: s })), test: (x, v) => x.j.step === v },
            { key: 'submitted', label: 'Submitted in', options: monthOpts(12), test: (x, v) => !!x.r.submittedDate && monthKey(x.r.submittedDate) === v },
            { key: 'released', label: 'Released in', options: monthOpts(12), test: (x, v) => !!x.releasedAt && monthKey(x.releasedAt) === v },
          ],
        };
      return {
        kind: 'request',
        rows,
        filters: [
          type,
          { key: 'waiting', label: 'Waiting in', options: cycleStages.map((s) => ({ value: s, label: s })), test: (x, v) => x.current?.stage === v },
          { key: 'band', label: 'Waiting for', options: ageBands.map((b) => ({ value: b.key, label: b.label })), test: (x, v) => !!x.current && bandFor(x.current.days) === v },
          { key: 'passed', label: 'Finished step', options: cycleStages.map((s) => ({ value: s, label: s })), test: (x, v) => x.spans.some((s) => s.stage === v && !!s.end) },
        ],
      };
    }
    case 'ai-assistance': {
      const rows = aiRuns(db);
      return {
        kind: 'run',
        rows,
        filters: [
          {
            key: 'operation',
            label: 'Operation',
            options: [
              { value: 'Generate questionnaire', label: 'Generate questionnaire' },
              { value: 'Draft assessment', label: 'Draft assessment' },
            ],
            test: (x, v) => x.operation === v,
            onReport: true,
          },
          { key: 'period', label: 'Period', options: periodOpts, test: (x, v) => -daysFromToday(x.at) <= Number(v), onReport: true },
          {
            key: 'outcome',
            label: 'Outcome',
            options: ['Completed', 'Failed', 'Interrupted'].map((o) => ({ value: o, label: o })),
            test: (x, v) => x.outcome === v,
          },
        ],
      };
    }
  }
}

/* ---------- Small statistics ---------- */

export function median(ns: number[]) {
  if (!ns.length) return null;
  const s = [...ns].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export const ratingsHighFirst: Rating[] = [...ratingOrder].reverse();
export const ratingColor: Record<Rating, string> = {
  Low: 'var(--risk-low-fg)',
  Moderate: 'var(--risk-moderate-fg)',
  High: 'var(--risk-high-fg)',
  Critical: 'var(--risk-critical-fg)',
};
